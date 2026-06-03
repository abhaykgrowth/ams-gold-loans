import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { addDays } from "@/lib/utils";
import { z } from "zod";

const Schema = z.object({
  amount: z.number().positive(),
  method: z.enum(["CASH", "EFT"]),
});

// Records an interest payment: marks the oldest unpaid interest charge paid,
// creates the next period's charge, extends the expiry, and (if the loan had
// rolled to DEFAULT/EXPIRED) brings it back to ACTIVE. This is the "client pays
// the interest to keep the pledge alive" flow.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: { interestCharges: { where: { paidAt: null }, orderBy: { periodEnd: "asc" } } },
  });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["ACTIVE", "DEFAULT", "EXPIRED"].includes(loan.status)) {
    return NextResponse.json({ error: "Loan cannot take a payment in current status." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const oldest = loan.interestCharges[0];
  if (!oldest) {
    return NextResponse.json({ error: "No unpaid interest charge to settle." }, { status: 400 });
  }

  const due = Number(oldest.amount);
  if (parsed.data.amount + 0.01 < due) {
    return NextResponse.json(
      { error: `Amount $${parsed.data.amount.toFixed(2)} is less than the interest due of $${due.toFixed(2)}.`, due },
      { status: 400 }
    );
  }

  const staffId = (session.user as any).id;
  const now = new Date();
  // Paying interest buys another full period of runway from the payment date
  // (resets the clock — important when the loan was already overdue/defaulted).
  const nextStart = now;
  const nextEnd = addDays(now, loan.periodDays);
  // Expiry extends by a period, but never earlier than the existing expiry.
  const candidateExpiry = addDays(now, loan.periodDays);
  const newExpiry = candidateExpiry > loan.expiryDate ? candidateExpiry : loan.expiryDate;
  const interestAmount = parseFloat((Number(loan.loanAmount) * Number(loan.interestRate)).toFixed(2));

  await prisma.$transaction([
    prisma.repayment.create({
      data: { loanId: params.id, amount: parsed.data.amount, method: parsed.data.method, staffId },
    }),
    prisma.interestCharge.update({
      where: { id: oldest.id },
      data: { paidAt: now },
    }),
    prisma.interestCharge.create({
      data: {
        loanId: params.id,
        amount: interestAmount,
        periodStart: nextStart,
        periodEnd: nextEnd,
      },
    }),
    prisma.loan.update({
      where: { id: params.id },
      data: { status: "ACTIVE", expiryDate: newExpiry },
    }),
  ]);

  await auditLog({
    entityType: "Loan",
    entityId: params.id,
    action: "INTEREST_PAID",
    userId: staffId,
    loanId: params.id,
    diff: { amount: parsed.data.amount, method: parsed.data.method, newExpiry },
  });

  return NextResponse.json({ ok: true, status: "ACTIVE" });
}
