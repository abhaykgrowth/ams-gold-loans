import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { storageFee } from "@/lib/loan-calc";
import { z } from "zod";

const DAY = 86_400_000;

const schema = z.object({ apply: z.boolean() });

// Apply (or clear) the calculated storage fee on a loan.
// Storage = higher of 1% of principal OR $10/day (total, from day 0).
// Calculated but only applied when staff/admin choose. Managers/admins only.
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as any)?.role;
  if (!["MANAGER", "ADMIN"].includes(role))
    return NextResponse.json({ error: "Manager or admin required" }, { status: 403 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const loan = await prisma.loan.findUnique({ where: { id: params.id } });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (loan.status === "ACQUIRED")
    return NextResponse.json(
      { error: "Storage on acquired loans is set by the acquisition (balancing figure)." },
      { status: 400 }
    );

  let fee = 0;
  if (parsed.data.apply) {
    const start = new Date(loan.startDate).getTime();
    const expiry = new Date(loan.expiryDate).getTime();
    const accrualEnd = Math.min(Date.now(), expiry);
    const daysElapsed = Math.max(0, (accrualEnd - start) / DAY);
    fee = storageFee(Number(loan.loanAmount), daysElapsed);
  }

  const updated = await prisma.loan.update({
    where: { id: params.id },
    data: {
      storageApplied: parsed.data.apply,
      storageFeeAmount: parsed.data.apply ? fee : null,
    },
  });

  await auditLog({
    entityType: "Loan",
    entityId: loan.id,
    loanId: loan.id,
    action: parsed.data.apply ? "STORAGE_FEE_APPLIED" : "STORAGE_FEE_CLEARED",
    userId: (session.user as any)?.id,
    diff: { storageApplied: parsed.data.apply, storageFeeAmount: parsed.data.apply ? fee : null },
  });

  return NextResponse.json({
    ok: true,
    storageApplied: updated.storageApplied,
    storageFeeAmount: fee,
  });
}
