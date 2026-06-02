// Gold loan value: 70% × (spot AUD/troy oz ÷ 31.1035) × purity% × weight(g)
export function calcLoanValue(
  spotAud: number,
  caratPurity: number,
  weightGrams: number,
  lvrPercent = 70
): number {
  const pricePerGram = spotAud / 31.1035;
  const purityFraction = caratPurity / 24;
  return parseFloat(
    ((lvrPercent / 100) * pricePerGram * purityFraction * weightGrams).toFixed(2)
  );
}

// Interest tiers from SOP-RO-006 Step 7 (rate as decimal, e.g. 0.10).
// Periods: 7 / 14 / 30 / 60 / 90 / 365 (client-confirmed June 2026).
// 60 and 365 columns are interpolated/extended defaults — admin-editable.
const INTEREST_TIERS = [
  { minAmount: 30000, rates: { 7: 0.015, 14: 0.02,  30: 0.03, 60: 0.03, 90: 0.03, 365: 0.03 } },
  { minAmount: 20000, rates: { 7: 0.015, 14: 0.025, 30: 0.04, 60: 0.04, 90: 0.04, 365: 0.04 } },
  { minAmount: 10000, rates: { 7: 0.025, 14: 0.03,  30: 0.05, 60: 0.05, 90: 0.05, 365: 0.05 } },
  { minAmount: 7000,  rates: { 7: 0.03,  14: 0.04,  30: 0.06, 60: 0.06, 90: 0.06, 365: 0.06 } },
  { minAmount: 4000,  rates: { 7: 0.035, 14: 0.04,  30: 0.07, 60: 0.07, 90: 0.07, 365: 0.07 } },
  { minAmount: 1000,  rates: { 7: 0.04,  14: 0.05,  30: 0.08, 60: 0.08, 90: 0.08, 365: 0.08 } },
  { minAmount: 200,   rates: { 7: 0.05,  14: 0.06,  30: 0.10, 60: 0.10, 90: 0.10, 365: 0.10 } },
] as const;

export type PeriodDays = 7 | 14 | 30 | 60 | 90 | 365;

export function getInterestRate(loanAmount: number, periodDays: PeriodDays): number {
  const tier = INTEREST_TIERS.find((t) => loanAmount >= t.minAmount);
  if (!tier) throw new Error(`Loan amount $${loanAmount} below minimum $200`);
  return tier.rates[periodDays];
}

export function calcInterestAmount(
  loanAmount: number,
  periodDays: PeriodDays
): number {
  const rate = getInterestRate(loanAmount, periodDays);
  return parseFloat((loanAmount * rate).toFixed(2));
}

export function annualRateFromPeriodRate(rate: number, periodDays: number): number {
  return parseFloat(((rate * 365) / periodDays).toFixed(4));
}

export const PERIOD_OPTIONS: PeriodDays[] = [7, 14, 30, 60, 90, 365];

export const INTEREST_TIER_TABLE = INTEREST_TIERS;

// ---- Pro-rata daily interest accrual (client-confirmed June 2026) ----
// interest = principal × periodRate × (daysElapsed ÷ periodDays).
// daysElapsed is capped at the loan term — no interest accrues after expiry.
export function accruedInterest(
  principal: number,
  periodRate: number,
  periodDays: number,
  daysElapsed: number
): number {
  if (periodDays <= 0) return 0;
  const days = Math.max(0, daysElapsed);
  return parseFloat((principal * periodRate * (days / periodDays)).toFixed(2));
}

// ---- Storage fee (client-confirmed June 2026) ----
// Higher of 1% of principal OR $10/day, on a TOTAL basis, counted from day 0.
// Calculated everywhere but only APPLIED when staff/admin choose (or on acquisition).
export const STORAGE_PER_DAY = 10;
export const STORAGE_PERCENT = 0.01;

export function storageFee(principal: number, daysElapsed: number): number {
  const days = Math.max(0, daysElapsed);
  const onePercent = principal * STORAGE_PERCENT;
  const perDay = STORAGE_PER_DAY * days;
  return parseFloat(Math.max(onePercent, perDay).toFixed(2));
}

// ---- DB-managed rate helpers (pure; safe for client + server) ----

export type DbTier = {
  minAmount: number;
  rate7: number;
  rate14: number;
  rate30: number;
  rate60: number;
  rate90: number;
  rate365: number;
};
export type DbRate = { carat: number; purityPercent: number; ratePerGram: number };

type RateKey = "rate7" | "rate14" | "rate30" | "rate60" | "rate90" | "rate365";

// Pick interest rate from tiers (ascending by minAmount) for amount + period.
export function rateForAmount(
  tiers: DbTier[],
  loanAmount: number,
  periodDays: PeriodDays
): number {
  const eligible = tiers.filter((t) => loanAmount >= t.minAmount);
  if (eligible.length === 0)
    throw new Error(`Loan amount $${loanAmount} below minimum tier`);
  const tier = eligible[eligible.length - 1];
  const key = `rate${periodDays}` as RateKey;
  return tier[key];
}

// Payout for one item: ratePerGram(carat) × weight × (LVR / 100).
export function payoutForItem(
  rates: DbRate[],
  carat: number,
  weightGrams: number,
  lvrPercent: number
): { ratePerGram: number; grossValue: number; payout: number } {
  const match = rates.find((r) => r.carat === Math.round(carat));
  if (!match) throw new Error(`No payout rate configured for ${carat}ct`);
  const grossValue = match.ratePerGram * weightGrams;
  const payout = parseFloat(((grossValue * lvrPercent) / 100).toFixed(2));
  return {
    ratePerGram: match.ratePerGram,
    grossValue: parseFloat(grossValue.toFixed(2)),
    payout,
  };
}
