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
    // ACTIVE → DEFAULT: unpaid interest 30+ days overdue
    prisma.loan.updateMany({
      where: {
        status: "ACTIVE",
        interestCharges: {
          some: {
            paidAt: null,
            periodEnd: { lte: addDays(now, -30) },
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

    // A stage fires once, on the day its offset matches (offset is relative to due date).
    const toSend = stages.filter(
      (st) => st.enabled && daysSinceDue === st.offsetDays && !alreadySent(st.key)
    );

    for (const stage of toSend) {
      try {
        const body = renderSmsTemplate(stage.template, {
          pledgeNumber: loan.pledgeNumber,
          dueDate,
          branchName: loan.branch.name,
          branchPhone: loan.branch.phone,
        });
        const { sid, status } = await sendSms(loan.customer.phone, body);
        await prisma.smsLog.create({
          data: { loanId: loan.id, type: stage.key as any, status, twilioSid: sid },
        });
        results.smsSent++;
      } catch (err: any) {
        results.errors.push(`Loan ${loan.pledgeNumber}: ${err.message}`);
      }
    }
  }

  return NextResponse.json({ ok: true, ...results, timestamp: now.toISOString() });
}
