import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const TierSchema = z.object({
  minAmount: z.number().int().positive(),
  rate7: z.number().min(0).max(1),
  rate14: z.number().min(0).max(1),
  rate30: z.number().min(0).max(1),
  rate60: z.number().min(0).max(1),
  rate90: z.number().min(0).max(1),
  rate365: z.number().min(0).max(1),
});
const BodySchema = z.object({ tiers: z.array(TierSchema).min(1) });

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tiers = await prisma.interestTier.findMany({ orderBy: { minAmount: "asc" } });
  return NextResponse.json(tiers);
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
    parsed.data.tiers.map((t) =>
      prisma.interestTier.upsert({
        where: { minAmount: t.minAmount },
        update: t,
        create: t,
      })
    )
  );

  await auditLog({
    entityType: "InterestTier",
    entityId: "all",
    action: "UPDATED",
    userId: (session.user as any).id,
    diff: parsed.data.tiers as any,
  });

  const tiers = await prisma.interestTier.findMany({ orderBy: { minAmount: "asc" } });
  return NextResponse.json(tiers);
}
