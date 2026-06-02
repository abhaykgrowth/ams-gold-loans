import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { getSmsStages } from "@/lib/settings";
import { DEFAULT_SMS_STAGES } from "@/lib/sms";
import { z } from "zod";

const VALID_KEYS = DEFAULT_SMS_STAGES.map((s) => s.key) as [string, ...string[]];

const schema = z.object({
  stages: z
    .array(
      z.object({
        key: z.enum(VALID_KEYS),
        offsetDays: z.number().int().min(-60).max(60),
        enabled: z.boolean(),
        template: z.string().min(1).max(320),
      })
    )
    .min(1),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getSmsStages());
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if ((session.user as any).role !== "ADMIN")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success)
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  await prisma.setting.upsert({
    where: { key: "smsStages" },
    update: { value: JSON.stringify(parsed.data.stages) },
    create: { key: "smsStages", value: JSON.stringify(parsed.data.stages) },
  });

  await auditLog({
    entityType: "Setting",
    entityId: "smsStages",
    action: "UPDATED",
    userId: (session.user as any).id,
    diff: parsed.data.stages as any,
  });

  return NextResponse.json(await getSmsStages());
}
