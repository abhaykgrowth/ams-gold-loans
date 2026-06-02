import twilio from "twilio";

const client =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;

export async function sendSms(
  to: string,
  body: string
): Promise<{ sid: string; status: string }> {
  if (!client) {
    console.warn("Twilio not configured — SMS skipped:", body);
    return { sid: "mock", status: "skipped" };
  }
  const msg = await client.messages.create({
    body,
    from: process.env.TWILIO_FROM_NUMBER!,
    to,
  });
  return { sid: msg.sid, status: msg.status };
}

export type SmsStageKey =
  | "SEVEN_DAYS_BEFORE"
  | "THREE_DAYS_BEFORE"
  | "TWO_DAYS_AFTER"
  | "FIVE_DAYS_AFTER"
  | "TEN_DAYS_AFTER";

export type SmsStageConfig = {
  key: SmsStageKey;
  label: string;
  /** Days relative to the repay-or-extend due date. Negative = before, positive = after. */
  offsetDays: number;
  enabled: boolean;
  /** Template with placeholders {loan} {branch} {phone} {date}. */
  template: string;
};

/**
 * 5-stage customer collection / repayment SMS escalation — DEFAULTS.
 * All stages are keyed off the loan's repay-or-extend DUE DATE (the chosen
 * redemption-period end, after which the loan tips into DEFAULT). Wording
 * mirrors the legacy AGC cadence (heads-up -> friendly -> overdue ->
 * DEFAULT -> WARNING). These are fixed defaults; an admin may override the
 * offsets, templates and enabled flags (stored in Setting `smsStages`).
 */
export const DEFAULT_SMS_STAGES: SmsStageConfig[] = [
  {
    key: "SEVEN_DAYS_BEFORE",
    label: "Heads-up (7 days before)",
    offsetDays: -7,
    enabled: true,
    template:
      "Heads up: Gold Loan #{loan} from {branch} is due to be repaid or extended on {date} (7 days away). For queries call {phone}",
  },
  {
    key: "THREE_DAYS_BEFORE",
    label: "Friendly reminder (3 days before)",
    offsetDays: -3,
    enabled: true,
    template:
      "Friendly reminder regarding Gold Loan #{loan} from {branch} is due to be repaid or extended on {date}, for queries call {phone}",
  },
  {
    key: "TWO_DAYS_AFTER",
    label: "Overdue reminder (2 days after)",
    offsetDays: 2,
    enabled: true,
    template:
      "Reminder {branch} Gold Loan #{loan} is overdue and was to be repaid or extended on {date}, please call us on {phone} to discuss",
  },
  {
    key: "FIVE_DAYS_AFTER",
    label: "DEFAULT notice (5 days after)",
    offsetDays: 5,
    enabled: true,
    template:
      "{branch} Gold Loan #{loan} is in DEFAULT and due for full repayment or extension 5 days ago on {date}, please call {phone} ASAP",
  },
  {
    key: "TEN_DAYS_AFTER",
    label: "Final warning (10 days after)",
    offsetDays: 10,
    enabled: true,
    template:
      "WARNING {branch} Gold Loan #{loan} in DEFAULT full repayment or extension due 10 days ago on {date}, call {phone} urgently",
  },
];

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Render a stage template, substituting {loan} {branch} {phone} {date}. */
export function renderSmsTemplate(
  template: string,
  vars: { pledgeNumber: number; dueDate: Date; branchName: string; branchPhone: string }
): string {
  const d = new Date(vars.dueDate);
  const dueLabel = `${ordinal(d.getDate())} ${d.toLocaleDateString("en-AU", { month: "long" })}`;
  return template
    .replaceAll("{loan}", String(vars.pledgeNumber))
    .replaceAll("{branch}", vars.branchName)
    .replaceAll("{phone}", vars.branchPhone)
    .replaceAll("{date}", dueLabel);
}
