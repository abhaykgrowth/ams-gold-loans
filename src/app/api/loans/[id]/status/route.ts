import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const STATUSES = ["ACTIVE", "DEFAULT", "EXPIRED", "ACQUIRED", "REDEEMED"] as const;

const schema = z.object({
  status: z.enum(STATUSES),
});

// Allowed manual transitions for the loan-management dashboard.
// Redemption (-> REDEEMED) and acquisition (-> ACQUIRED) have dedicated
// money-handling flows and are intentionally NOT permitted here.
const ALLOWED: Record<string, string[]> = {
  ACTIVE: ["DEFAULT", "EXPIRED"],
  DEFAULT: ["ACTIVE", "EXPIRED"],
  EXPIRED: ["DEFAULT"],
};

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as any)?.role;
  if (!["MANAGER", "ADMIN"].includes(role)) {
    return NextResponse.json({ error: "Manager or admin required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const loan = await prisma.loan.findUnique({ where: { id: params.id } });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const from = loan.status;
  const to = parsed.data.status;

  if (from === to) {
    return NextResponse.json({ ok: true, status: to });
  }
  if (!ALLOWED[from]?.includes(to)) {
    return NextResponse.json(
      {
        error: `Cannot move ${from} → ${to} here. Use the redeem/acquire flow on the loan detail page for those transitions.`,
      },
      { status: 400 }
    );
  }

  const updated = await prisma.loan.update({
    where: { id: params.id },
    data: { status: to as any },
  });

  await auditLog({
    entityType: "Loan",
    entityId: loan.id,
    loanId: loan.id,
    action: "STATUS_CHANGE",
    userId: (session.user as any)?.id,
    diff: { status: { from, to } },
  });

  return NextResponse.json({ ok: true, status: updated.status });
}
