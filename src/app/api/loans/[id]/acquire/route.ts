import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { accruedInterest } from "@/lib/loan-calc";
import { z } from "zod";

const DAY = 86_400_000;

const Schema = z.object({
  salePrice: z.number().positive(),
  actualCarat: z.number().min(1).max(24),
  actualWeightGrams: z.number().positive(),
  itemId: z.string(),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as any).role;
  if (role === "STAFF") return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: { interestCharges: true },
  });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["EXPIRED", "DEFAULT"].includes(loan.status)) {
    return NextResponse.json({ error: "Only expired or default loans can be acquired." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  // Pro-rata daily interest, accrued from start to expiry (no interest after expiry).
  const principal = Number(loan.loanAmount);
  const start = new Date(loan.startDate).getTime();
  const expiry = new Date(loan.expiryDate).getTime();
  const daysElapsed = Math.max(0, (expiry - start) / DAY);
  const totalInterest = accruedInterest(
    principal,
    Number(loan.interestRate),
    loan.periodDays || 30,
    daysElapsed
  );

  // NO-SURPLUS rule (client-confirmed): the remainder of the sale above
  // (principal + interest) is booked as a STORAGE FEE — never a customer surplus.
  // storageFee = saleValue − (principal + accruedInterest).  Auto-applied here.
  const storageFee = parseFloat(
    Math.max(0, parsed.data.salePrice - (principal + totalInterest)).toFixed(2)
  );
  const staffId = (session.user as any).id;

  await prisma.$transaction([
    prisma.loanItem.update({
      where: { id: parsed.data.itemId },
      data: {
        actualCarat: parsed.data.actualCarat,
        actualWeightGrams: parsed.data.actualWeightGrams,
      },
    }),
    prisma.loan.update({
      where: { id: params.id },
      data: {
        status: "ACQUIRED",
        acquisitionDate: new Date(),
        storageApplied: true,
        storageFeeAmount: storageFee,
        saleValue: parsed.data.salePrice,
        // Enters the melt/transit pipeline awaiting consignment.
        transitStatus: "PENDING",
        // No surplus / trust under the confirmed model.
        surplusAmount: 0,
        surplusInTrust: false,
      },
    }),
  ]);

  await auditLog({
    entityType: "Loan",
    entityId: params.id,
    action: "ACQUIRED",
    userId: staffId,
    loanId: params.id,
    diff: {
      salePrice: parsed.data.salePrice,
      principal,
      accruedInterest: totalInterest,
      storageFee,
      rule: "no-surplus: storage = sale − (principal + interest); sold to different entity",
      note: "AMS sells to a different entity at live scrap rate — intercompany contract required before completion",
    },
  });

  return NextResponse.json({ ok: true, storageFee, accruedInterest: totalInterest });
}
