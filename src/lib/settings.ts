import { prisma } from "@/lib/prisma";
import { DEFAULT_SMS_STAGES, type SmsStageConfig } from "@/lib/sms";

export { rateForAmount, payoutForItem } from "@/lib/loan-calc";

export async function getInterestTiers() {
  const tiers = await prisma.interestTier.findMany({ orderBy: { minAmount: "asc" } });
  return tiers.map((t: any) => ({
    minAmount: t.minAmount,
    rate7: Number(t.rate7),
    rate14: Number(t.rate14),
    rate30: Number(t.rate30),
    rate60: Number(t.rate60),
    rate90: Number(t.rate90),
    rate365: Number(t.rate365),
  }));
}

export async function getPayoutRates() {
  const rates = await prisma.payoutRate.findMany({ orderBy: { carat: "desc" } });
  return rates.map((r: any) => ({
    carat: r.carat,
    purityPercent: Number(r.purityPercent),
    ratePerGram: Number(r.ratePerGram),
  }));
}

export async function getSetting(key: string): Promise<string | null> {
  const s = await prisma.setting.findUnique({ where: { key } });
  return s?.value ?? null;
}

export async function getDefaultLvr(): Promise<number> {
  const v = await getSetting("defaultLvr");
  return v ? Number(v) : 70;
}

export async function getMaxLvr(): Promise<number> {
  const v = await getSetting("maxLvr");
  return v ? Number(v) : 80;
}

/**
 * SMS escalation stages. Defaults are fixed constants (DEFAULT_SMS_STAGES);
 * an admin may override offsetDays/template/enabled via Setting `smsStages`.
 * Stored overrides are keyed by stage `key` and merged onto the defaults so
 * the canonical 5-stage set (and any future additions) always survives.
 */
export async function getSmsStages(): Promise<SmsStageConfig[]> {
  const raw = await getSetting("smsStages");
  if (!raw) return DEFAULT_SMS_STAGES;
  let overrides: Partial<SmsStageConfig>[] = [];
  try {
    overrides = JSON.parse(raw);
  } catch {
    return DEFAULT_SMS_STAGES;
  }
  const byKey = new Map(overrides.map((o) => [o.key, o]));
  return DEFAULT_SMS_STAGES.map((d) => {
    const o = byKey.get(d.key);
    if (!o) return d;
    return {
      ...d,
      offsetDays: typeof o.offsetDays === "number" ? o.offsetDays : d.offsetDays,
      enabled: typeof o.enabled === "boolean" ? o.enabled : d.enabled,
      template: typeof o.template === "string" && o.template.trim() ? o.template : d.template,
    };
  });
}

