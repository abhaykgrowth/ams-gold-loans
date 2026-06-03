import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendSms, renderSmsTemplate } from "@/lib/sms";
import { getSmsStages } from "@/lib/settings";
import { addDays, daysBetween } from "@/lib/utils";

// Called daily by Vercel cron or external scheduler: GET /api/cron/daily
// Secured by CRON_SECRET header.
export async function GET(req: NextRequest) {
  const secret = req.headers.get("x-cron-secret");
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const results = { transitions: 0, smsSent: 0, errors: [] as string[] };

  // 1. Status transitions
  await prisma.$transaction([
    // ACTIVE → DEFAULT: an interest period has come due unpaid (storage fees begin).
    prisma.loan.updateMany({
      where: {
        status: "ACTIVE",
        interestCharges: {
          some: {
            paidAt: null,
            periodEnd: { lte: now },
          },
        },
      },
      data: { status: "DEFAULT" },
    }),
    // ACTIVE/DEFAULT → EXPIRED at day 90
    prisma.loan.updateMany({
      where: { status: { in: ["ACTIVE", "DEFAULT"] }, expiryDate: { lte: now } },
      data: { status: "EXPIRED" },
    }),
    // EXPIRED → ACQUIRED at day 97
    prisma.loan.updateMany({
      where: {
        status: "EXPIRED",
        expiryDate: { lte: addDays(now, -7) },
      },
      data: { status: "ACQUIRED", acquisitionDate: now },
    }),
  ]);

  // 2. SMS reminders
  const activeLoans = await prisma.loan.findMany({
    where: { status: { in: ["ACTIVE", "DEFAULT"] } },
    include: {
      customer: true,
      branch: true,
      interestCharges: { where: { paidAt: null }, orderBy: { periodEnd: "asc" }, take: 1 },
      smsLogs: true,
    },
  });

  // Admin-configurable 5-stage escalation (defaults are fixed constants).
  const stages = await getSmsStages();

  for (const loan of activeLoans) {
    const charge = loan.interestCharges[0];
    if (!charge) continue;

    // Repay-or-extend due date = first unpaid period end.
    const dueDate = charge.periodEnd;
    // Whole days from due date to now (negative = before due, positive = after).
    const daysSinceDue = daysBetween(dueDate, now);

    const alreadySent = (key: string) => loan.smsLogs.some((s) => s.type === key);

    // Robust staging: a stage is "eligible" once its offset day has been reached
    // (daysSinceDue >= offset). If the cron skipped a day we don't miss it. To
    // avoid backfill spam we actually *send* only the latest eligible stage; any
    // earlier eligible stages that were never sent are logged as "skipped".
    const eligible = stages
      .filter((st) => st.enabled && daysSinceDue >= st.offsetDays && !alreadySent(st.key))
      .sort((a, b) => a.offsetDays - b.offsetDays);

    if (eligible.length === 0) continue;

    const toSend = eligible[eligible.length - 1];
    const toSkip = eligible.slice(0, eligible.length - 1);

    // Mark missed earlier stages as skipped so they don't re-fire later.
    for (const stage of toSkip) {
      try {
        await prisma.smsLog.create({
          data: { loanId: loan.id, type: stage.key as any, status: "skipped", twilioSid: "missed" },
        });
      } catch (err: any) {
        results.errors.push(`Loan ${loan.pledgeNumber} (skip ${stage.key}): ${err.message}`);
      }
    }

    try {
      const body = renderSmsTemplate(toSend.template, {
        pledgeNumber: loan.pledgeNumber,
        dueDate,
        branchName: loan.branch.name,
        branchPhone: loan.branch.phone,
      });
      const { sid, status } = await sendSms(loan.customer.phone, body);
      await prisma.smsLog.create({
        data: { loanId: loan.id, type: toSend.key as any, status, twilioSid: sid },
      });
      results.smsSent++;
    } catch (err: any) {
      results.errors.push(`Loan ${loan.pledgeNumber}: ${err.message}`);
    }
  }

  return NextResponse.json({ ok: true, ...results, timestamp: now.toISOString() });
}
