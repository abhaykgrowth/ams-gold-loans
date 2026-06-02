import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      branch: true,
      staff: true,
      items: true,
      interestCharges: true,
      repayments: { include: { staff: true } },
      smsLogs: true,
      auditLogs: { include: { user: true }, orderBy: { timestamp: "desc" } },
    },
  });
  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(loan);
}
