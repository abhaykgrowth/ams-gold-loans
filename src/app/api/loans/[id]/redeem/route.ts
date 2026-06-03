import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { accruedInterest, storageFee } from "@/lib/loan-calc";
import { daysBetween } from "@/lib/utils";
import { z } from "zod";

const Schema = z.object({
  amount: z.number().positive(),
  method: z.enum(["CASH", "EFT"]),
});

// Allow a tiny rounding tolerance on the payoff comparison.
const TOLERANCE = 0.01;

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: { repayments: true },
  });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["ACTIVE", "DEFAULT", "EXPIRED"].includes(loan.status)) {
    return NextResponse.json({ error: "Loan cannot be redeemed in current status." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const staffId = (session.user as any).id;
  const now = new Date();

  // ---- Compute full payoff: principal + accrued interest + applied storage - prior payments ----
  const principal = Number(loan.loanAmount);
  const periodRate = Number(loan.interestRate);
  // Accrual is capped at the loan term (no interest after expiry).
  const daysElapsed = Math.min(
    daysBetween(loan.startDate, now),
    daysBetween(loan.startDate, loan.expiryDate)
  );
  const interest = accruedInterest(principal, periodRate, loan.periodDays, daysElapsed);
  const storage = loan.storageApplied
    ? Number(loan.storageFeeAmount ?? storageFee(principal, daysBetween(loan.startDate, now)))
    : 0;
  const priorPaid = loan.repayments.reduce((s, r) => s + Number(r.amount), 0);
  const payoff = parseFloat((principal + interest + storage - priorPaid).toFixed(2));

  if (parsed.data.amount + TOLERANCE < payoff) {
    return NextResponse.json(
      {
        error: `Amount $${parsed.data.amount.toFixed(2)} is less than the full payoff of $${payoff.toFixed(2)}. Use the interest-payment flow for partial payments.`,
        payoff,
        breakdown: { principal, interest, storage, priorPaid },
      },
      { status: 400 }
    );
  }

  await prisma.$transaction([
    prisma.repayment.create({
      data: { loanId: params.id, amount: parsed.data.amount, method: parsed.data.method, staffId },
    }),
    prisma.interestCharge.updateMany({
      where: { loanId: params.id, paidAt: null },
      data: { paidAt: now },
    }),
    prisma.loan.update({
      where: { id: params.id },
      data: { status: "REDEEMED", redemptionDate: now },
    }),
  ]);

  await auditLog({
    entityType: "Loan",
    entityId: params.id,
    action: "REDEEMED",
    userId: staffId,
    loanId: params.id,
    diff: { amount: parsed.data.amount, method: parsed.data.method, payoff },
  });

  return NextResponse.json({ ok: true, payoff });
}
