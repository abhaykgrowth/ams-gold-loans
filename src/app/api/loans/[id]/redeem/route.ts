import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const Schema = z.object({
  amount: z.number().positive(),
  method: z.enum(["CASH", "EFT"]),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const loan = await prisma.loan.findUnique({ where: { id: params.id } });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["ACTIVE", "DEFAULT", "EXPIRED"].includes(loan.status)) {
    return NextResponse.json({ error: "Loan cannot be redeemed in current status." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const staffId = (session.user as any).id;
  const now = new Date();

  await prisma.$transaction([
    prisma.repayment.create({
      data: { loanId: params.id, amount: parsed.data.amount, method: parsed.data.method, staffId },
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
    diff: { amount: parsed.data.amount, method: parsed.data.method },
  });

  return NextResponse.json({ ok: true });
}
