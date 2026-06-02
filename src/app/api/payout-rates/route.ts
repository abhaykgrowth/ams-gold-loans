import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const RateSchema = z.object({
  carat: z.number().int().positive(),
  purityPercent: z.number().min(0).max(100),
  ratePerGram: z.number().min(0),
});
const BodySchema = z.object({ rates: z.array(RateSchema).min(1) });

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rates = await prisma.payoutRate.findMany({ orderBy: { carat: "desc" } });
  return NextResponse.json(rates);
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if ((session.user as any).role !== "ADMIN")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = BodySchema.safeParse(await req.json());
  if (!parsed.success)
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  await prisma.$transaction(
    parsed.data.rates.map((r) =>
      prisma.payoutRate.upsert({
        where: { carat: r.carat },
        update: r,
        create: r,
      })
    )
  );

  await auditLog({
    entityType: "PayoutRate",
    entityId: "all",
    action: "UPDATED",
    userId: (session.user as any).id,
    diff: parsed.data.rates as any,
  });

  const rates = await prisma.payoutRate.findMany({ orderBy: { carat: "desc" } });
  return NextResponse.json(rates);
}
