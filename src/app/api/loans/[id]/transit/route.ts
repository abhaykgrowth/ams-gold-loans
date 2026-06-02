import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

// Melt / transit lifecycle for ACQUIRED loans.
// "Melt" = the item is being sold to a different entity at live scrap rate.
//   PENDING -> SENT -> SOLD  (one-way; no going back)
const TRANSIT = ["PENDING", "SENT", "SOLD"] as const;
type Transit = (typeof TRANSIT)[number];

const schema = z.object({
  transitStatus: z.enum(TRANSIT),
  consignmentNote: z.string().max(500).optional(),
});

// Allowed forward steps in the melt pipeline.
const NEXT: Record<Transit, Transit[]> = {
  PENDING: ["SENT"],
  SENT: ["SOLD"],
  SOLD: [],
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
    return NextResponse.json({ error: "Invalid transit status" }, { status: 400 });
  }

  const loan = await prisma.loan.findUnique({ where: { id: params.id } });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (loan.status !== "ACQUIRED") {
    return NextResponse.json(
      { error: "Only acquired loans enter the melt/transit pipeline." },
      { status: 400 }
    );
  }

  const from = (loan.transitStatus as Transit | null) ?? "PENDING";
  const to = parsed.data.transitStatus;

  if (from !== to && !NEXT[from]?.includes(to)) {
    return NextResponse.json(
      { error: `Cannot move melt status ${from} → ${to}. Steps are PENDING → SENT → SOLD.` },
      { status: 400 }
    );
  }

  const updated = await prisma.loan.update({
    where: { id: params.id },
    data: {
      transitStatus: to,
      ...(parsed.data.consignmentNote !== undefined
        ? { consignmentNote: parsed.data.consignmentNote }
        : {}),
    },
  });

  await auditLog({
    entityType: "Loan",
    entityId: loan.id,
    loanId: loan.id,
    action: "TRANSIT_CHANGE",
    userId: (session.user as any)?.id,
    diff: {
      transitStatus: { from, to },
      ...(parsed.data.consignmentNote !== undefined
        ? { consignmentNote: parsed.data.consignmentNote }
        : {}),
      note: "Melt pipeline: item sold to a different entity at live scrap rate.",
    },
  });

  return NextResponse.json({
    ok: true,
    transitStatus: updated.transitStatus,
    consignmentNote: updated.consignmentNote,
  });
}
