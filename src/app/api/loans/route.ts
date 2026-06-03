import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { addDays } from "@/lib/utils";
import { getInterestTiers, getPayoutRates, getMaxLvr, rateForAmount, payoutForItem } from "@/lib/settings";
import { z } from "zod";

const ItemSchema = z.object({
  description: z.string().min(1),
  carat: z.number().min(1).max(24),
  weightGrams: z.number().positive(),
  brand: z.string().optional(),
  serial: z.string().optional(),
  engravings: z.string().optional(),
});

const LoanSchema = z.object({
  customerId: z.string(),
  loanAmount: z.number().positive(),
  spotPriceUsed: z.number().positive(),
  lvrPercent: z.number().min(1).max(80),
  interestRate: z.number().positive(),
  interestAmount: z.number().positive(),
  periodDays: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60), z.literal(90), z.literal(365)]),
  paymentMethod: z.enum(["CASH", "EFT"]),
  items: z.array(ItemSchema).min(1),
});

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = (session.user as any).branchId;
  const role = (session.user as any).role;
  const status = req.nextUrl.searchParams.get("status");
  const where: any = role === "STAFF" ? { branchId } : {};
  if (status) where.status = status;

  const loans = await prisma.loan.findMany({
    where,
    include: { customer: true, branch: true, items: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json(loans);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = LoanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { items, ...loanData } = parsed.data;
  const branchId = (session.user as any).branchId;
  const staffId = (session.user as any).id;
  const startDate = new Date();
  const expiryDate = addDays(startDate, 90);

  // Recompute authoritative values server-side from admin-managed rates.
  const [tiers, payoutRates, maxLvr] = await Promise.all([
    getInterestTiers(),
    getPayoutRates(),
    getMaxLvr(),
  ]);

  if (loanData.lvrPercent > maxLvr) {
    return NextResponse.json(
      { error: `LVR ${loanData.lvrPercent}% exceeds maximum ${maxLvr}%` },
      { status: 400 }
    );
  }

  let loanAmount = 0;
  try {
    for (const item of items) {
      loanAmount += payoutForItem(
        payoutRates,
        item.carat,
        item.weightGrams,
        loanData.lvrPercent
      ).payout;
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
  loanAmount = parseFloat(loanAmount.toFixed(2));

  let interestRate: number;
  try {
    interestRate = rateForAmount(tiers, loanAmount, loanData.periodDays);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
  const interestAmount = parseFloat((loanAmount * interestRate).toFixed(2));

  const computed = { ...loanData, loanAmount, interestRate, interestAmount };

  const loan = await prisma.$transaction(async (tx) => {
    const l = await tx.loan.create({
      data: {
        ...computed,
        branchId,
        staffId,
        startDate,
        expiryDate,
        items: { create: items },
      },
      include: { customer: true, items: true, branch: true, staff: true },
    });

    await tx.interestCharge.create({
      data: {
        loanId: l.id,
        amount: interestAmount,
        periodStart: startDate,
        periodEnd: addDays(startDate, loanData.periodDays),
      },
    });

    await tx.customer.update({
      where: { id: loanData.customerId },
      data: { loanCount: { increment: 1 } },
    });

    return l;
  });

  await auditLog({
    entityType: "Loan",
    entityId: loan.id,
    action: "CREATED",
    userId: staffId,
    loanId: loan.id,
  });

  return NextResponse.json(loan, { status: 201 });
}
