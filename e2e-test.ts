/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * End-to-end lifecycle test harness.
 * Drives the REAL API routes over HTTP (with NextAuth auth) and uses Prisma to
 * backdate dates + assert DB state. Run against a LOCAL dev server with Twilio
 * disabled (mock SMS). Creates clearly-labelled E2E test data and cleans it up.
 *
 *   TWILIO_ACCOUNT_SID= TWILIO_AUTH_TOKEN= nohup npm run dev &   # mock SMS
 *   npx ts-node --compiler-options '{"module":"CommonJS"}' e2e-test.ts
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const prisma = new PrismaClient();

// ---- tiny cookie jar + fetch wrapper ----
const jar: Record<string, string> = {};
function cookieHeader() {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
}
function storeCookies(res: Response) {
  const raw = (res.headers as any).getSetCookie?.() ?? [];
  for (const c of raw) {
    const [pair] = c.split(";");
    const idx = pair.indexOf("=");
    jar[pair.slice(0, idx)] = pair.slice(idx + 1);
  }
}
async function http(method: string, path: string, body?: any) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      cookie: cookieHeader(),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  storeCookies(res);
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text };
}

// ---- results ----
type Result = { name: string; pass: boolean; detail: string };
const results: Result[] = [];
const bugs: string[] = [];
function check(name: string, pass: boolean, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function bug(s: string) { bugs.push(s); console.log("BUG/GAP  " + s); }

const created = { customers: [] as string[], loans: [] as string[] };

async function login(email: string, password: string) {
  const csrfRes = await http("GET", "/api/auth/csrf");
  const csrfToken = csrfRes.json?.csrfToken;
  const params = new URLSearchParams({
    csrfToken, email, password,
    callbackUrl: BASE + "/dashboard", json: "true",
  });
  const res = await fetch(BASE + "/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", cookie: cookieHeader() },
    body: params.toString(),
    redirect: "manual",
  });
  storeCookies(res);
  return res.status;
}
function logout() { for (const k of Object.keys(jar)) delete jar[k]; }

async function makeCustomer(tag: string) {
  const r = await http("POST", "/api/customers", {
    fullName: `E2E ${tag} ${Date.now()}`,
    address: "1 Test Street, Testville",
    phone: "+15005550006", // Twilio magic test number (mock mode anyway)
    dob: "1990-01-01",
    idType: "Drivers Licence",
    idNumber: "TEST" + Math.floor(Math.random() * 1e6),
    idExpiry: "2030-01-01",
  });
  if (r.status === 201) created.customers.push(r.json.id);
  return r;
}

async function makeLoan(customerId: string, periodDays: number, lvr = 70) {
  const r = await http("POST", "/api/loans", {
    customerId,
    loanAmount: 1000, spotPriceUsed: 3000, lvrPercent: lvr,
    interestRate: 0.1, interestAmount: 100,
    periodDays, paymentMethod: "CASH",
    items: [{ description: "Test ring", carat: 18, weightGrams: 10 }],
  });
  if (r.status === 201) created.loans.push(r.json.id);
  return r;
}

// Backdate a loan + its interest charge to simulate elapsed time.
async function backdate(loanId: string, startDaysAgo: number, periodDays: number) {
  const now = Date.now();
  const start = new Date(now - startDaysAgo * 86400000);
  const expiry = new Date(start.getTime() + 90 * 86400000);
  const periodEnd = new Date(start.getTime() + periodDays * 86400000);
  await prisma.loan.update({ where: { id: loanId }, data: { startDate: start, expiryDate: expiry } });
  await prisma.interestCharge.updateMany({
    where: { loanId },
    data: { periodStart: start, periodEnd },
  });
}

async function status(loanId: string) {
  const l = await prisma.loan.findUnique({ where: { id: loanId } });
  return l;
}

async function runCron() {
  const res = await fetch(BASE + "/api/cron/daily", {
    method: "GET",
    headers: { "x-cron-secret": process.env.CRON_SECRET || "" },
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  console.log(`\n=== E2E against ${BASE} ===\n`);

  // ---------- AUTH ----------
  const adminLogin = await login("admin@ams.com.au", "admin123");
  check("admin can log in", adminLogin === 200, `status ${adminLogin}`);

  // ---------- KYC GUARDS ----------
  const under17 = await http("POST", "/api/customers", {
    fullName: "E2E Minor", address: "1 Test St, Town", phone: "+15005550006",
    dob: "2015-01-01", idType: "Passport", idNumber: "MINOR1", idExpiry: "2030-01-01",
  });
  check("customer under 17 rejected", under17.status === 400, `status ${under17.status}`);

  // ---------- SCENARIO 1: ACTIVE -> DEFAULT -> (SMS) -> paid -> ACTIVE ----------
  const c1 = await makeCustomer("S1");
  check("S1 create customer", c1.status === 201, `status ${c1.status}`);
  const l1 = await makeLoan(c1.json.id, 30);
  check("S1 create loan (ACTIVE)", l1.status === 201 && l1.json.status === "ACTIVE", `status ${l1.status}/${l1.json?.status}`);

  // Backdate so the 30-day interest period ended 31 days ago -> DEFAULT trigger
  await backdate(l1.json.id, 61, 30); // start 61d ago, periodEnd = start+30 = 31d ago
  let cron = await runCron();
  check("S1 cron runs", cron.status === 200, `status ${cron.status}`);
  let s1 = await status(l1.json.id);
  check("S1 ACTIVE -> DEFAULT after 30d overdue", s1?.status === "DEFAULT", `got ${s1?.status}`);

  // SMS: stages relative to dueDate (periodEnd, 31 days ago). offset +10 (TEN_DAYS_AFTER)
  // is the only one whose day < 31; daysSinceDue=31 matches no stage exactly (max +10).
  const smsLogs1 = await prisma.smsLog.findMany({ where: { loanId: l1.json.id } });
  check("S1 SMS staging executed without error", cron.json?.errors?.length === 0, JSON.stringify(cron.json?.errors));
  console.log(`     (S1 sms sent this run: ${cron.json?.smsSent}, logs on loan: ${smsLogs1.length})`);

  // Client pays the interest via the new payment/extend endpoint -> ACTIVE.
  const interestDue = Number(l1.json.interestAmount);
  const pay = await http("POST", `/api/loans/${l1.json.id}/payment`, { amount: interestDue, method: "CASH" });
  check("S1 interest-payment endpoint succeeds", pay.status === 200, `status ${pay.status} ${JSON.stringify(pay.json)}`);
  s1 = await status(l1.json.id);
  check("S1 DEFAULT -> ACTIVE after interest paid", s1?.status === "ACTIVE", `got ${s1?.status}`);
  // The previously-due charge must now be marked paid, and a fresh future period opened.
  const oldUnpaid = await prisma.interestCharge.findFirst({
    where: { loanId: l1.json.id, paidAt: null },
    orderBy: { periodEnd: "asc" },
  });
  check("S1 a new unpaid period exists with future due date", !!oldUnpaid && oldUnpaid.periodEnd.getTime() > Date.now(), `nextDue ${oldUnpaid?.periodEnd?.toISOString()}`);
  // Next cron must NOT re-default the loan (the new period is not yet due).
  cron = await runCron();
  const s1b = await status(l1.json.id);
  check("S1 stays ACTIVE on next cron (no re-default)", s1b?.status === "ACTIVE", `got ${s1b?.status}`);

  // ---------- SCENARIO 2: redeem semantics ----------
  const c2 = await makeCustomer("S2");
  const l2 = await makeLoan(c2.json.id, 30);
  // Underpayment must now be REJECTED (no closing the loan for $1).
  const partial = await http("POST", `/api/loans/${l2.json.id}/redeem`, { amount: 1, method: "CASH" });
  check("S2 underpaid redeem rejected", partial.status === 400, `status ${partial.status}`);
  let s2 = await status(l2.json.id);
  check("S2 loan stays open after rejected redeem", s2?.status === "ACTIVE", `got ${s2?.status}`);
  // Full payoff = principal + accrued interest (fresh loan: ~0 days, so principal + tiny interest).
  const payoff = Number(partial.json?.payoff ?? (Number(l2.json.loanAmount) + Number(l2.json.interestAmount)));
  const full = await http("POST", `/api/loans/${l2.json.id}/redeem`, { amount: payoff, method: "CASH" });
  check("S2 full payoff redeem succeeds", full.status === 200, `status ${full.status} ${JSON.stringify(full.json)}`);
  s2 = await status(l2.json.id);
  check("S2 redeem set status REDEEMED", s2?.status === "REDEEMED", `got ${s2?.status}`);
  // Interest charges must be marked paid on redemption.
  const unpaidAfterRedeem = await prisma.interestCharge.count({ where: { loanId: l2.json.id, paidAt: null } });
  check("S2 interest charges marked paid on redeem", unpaidAfterRedeem === 0, `unpaid ${unpaidAfterRedeem}`);
  // Redeeming an already-redeemed loan should fail.
  const reRedeem = await http("POST", `/api/loans/${l2.json.id}/redeem`, { amount: payoff, method: "CASH" });
  check("S2 cannot redeem a REDEEMED loan", reRedeem.status === 400, `status ${reRedeem.status}`);

  // ---------- SCENARIO 3: ACTIVE -> EXPIRED -> ACQUIRED via cron ----------
  const c3 = await makeCustomer("S3");
  const l3 = await makeLoan(c3.json.id, 30);
  await backdate(l3.json.id, 91, 30); // expiry = start+90 = 1 day ago
  await runCron();
  let s3 = await status(l3.json.id);
  check("S3 -> EXPIRED at day 90", s3?.status === "EXPIRED", `got ${s3?.status}`);
  await backdate(l3.json.id, 98, 30); // expiry 8 days ago -> day 97+ -> ACQUIRED
  await runCron();
  s3 = await status(l3.json.id);
  check("S3 EXPIRED -> ACQUIRED at day 97", s3?.status === "ACQUIRED", `got ${s3?.status}`);

  // ---------- SCENARIO 4: acquire via API + melt/transit pipeline ----------
  const c4 = await makeCustomer("S4");
  const l4 = await makeLoan(c4.json.id, 30);
  await backdate(l4.json.id, 91, 30);
  await prisma.loan.update({ where: { id: l4.json.id }, data: { status: "EXPIRED" } });
  const itemId = (await prisma.loanItem.findFirst({ where: { loanId: l4.json.id } }))!.id;
  const acq = await http("POST", `/api/loans/${l4.json.id}/acquire`, {
    salePrice: 1500, actualCarat: 18, actualWeightGrams: 10, itemId,
  });
  check("S4 acquire succeeds", acq.status === 200, `status ${acq.status} ${JSON.stringify(acq.json)}`);
  const s4 = await status(l4.json.id);
  check("S4 loan ACQUIRED + transit PENDING", s4?.status === "ACQUIRED" && s4?.transitStatus === "PENDING", `${s4?.status}/${s4?.transitStatus}`);
  check("S4 saleValue recorded", Number(s4?.saleValue) === 1500, `saleValue ${s4?.saleValue}`);
  check("S4 storage fee applied (no-surplus)", s4?.storageApplied === true && Number(s4?.storageFeeAmount) >= 0, `storage ${s4?.storageFeeAmount}`);
  check("S4 no customer surplus", Number(s4?.surplusAmount) === 0 && s4?.surplusInTrust === false, `surplus ${s4?.surplusAmount}`);

  // Illegal transit jump PENDING -> SOLD
  const badJump = await http("PATCH", `/api/loans/${l4.json.id}/transit`, { transitStatus: "SOLD" });
  check("S4 illegal transit PENDING->SOLD rejected", badJump.status === 400, `status ${badJump.status}`);
  // Proper progression
  const toSent = await http("PATCH", `/api/loans/${l4.json.id}/transit`, { transitStatus: "SENT", consignmentNote: "JOB-TEST-1" });
  check("S4 transit PENDING->SENT", toSent.status === 200, `status ${toSent.status}`);
  const toSold = await http("PATCH", `/api/loans/${l4.json.id}/transit`, { transitStatus: "SOLD" });
  check("S4 transit SENT->SOLD", toSold.status === 200, `status ${toSold.status}`);
  // Redeem an acquired loan should be blocked
  const redeemAcq = await http("POST", `/api/loans/${l4.json.id}/redeem`, { amount: 1, method: "CASH" });
  check("S4 cannot redeem ACQUIRED loan", redeemAcq.status === 400, `status ${redeemAcq.status}`);

  // ---------- SCENARIO 5: storage apply/remove on DEFAULT ----------
  const c5 = await makeCustomer("S5");
  const l5 = await makeLoan(c5.json.id, 30);
  await backdate(l5.json.id, 61, 30);
  await prisma.loan.update({ where: { id: l5.json.id }, data: { status: "DEFAULT" } });
  const applyFee = await http("PATCH", `/api/loans/${l5.json.id}/storage`, { apply: true });
  check("S5 storage apply", applyFee.status === 200, `status ${applyFee.status}`);
  let s5 = await status(l5.json.id);
  check("S5 storageApplied true + amount > 0", s5?.storageApplied === true && Number(s5?.storageFeeAmount) > 0, `${s5?.storageApplied}/${s5?.storageFeeAmount}`);
  const removeFee = await http("PATCH", `/api/loans/${l5.json.id}/storage`, { apply: false });
  check("S5 storage remove", removeFee.status === 200, `status ${removeFee.status}`);
  s5 = await status(l5.json.id);
  check("S5 storageApplied false after remove", s5?.storageApplied === false, `${s5?.storageApplied}`);

  // ---------- SCENARIO 6: period 60 / 365 via create API ----------
  const c6 = await makeCustomer("S6");
  const l60 = await makeLoan(c6.json.id, 60);
  const l365 = await makeLoan(c6.json.id, 365);
  if (l60.status !== 201 || l365.status !== 201) {
    bug(`S6: Loan create API rejects periodDays 60 and/or 365 (60->${l60.status}, 365->${l365.status}) even though the UI and interest tiers support 7/14/30/60/90/365. LoanSchema in /api/loans only allows 7/14/30/90.`);
  }
  check("S6 period 60 accepted", l60.status === 201, `status ${l60.status}`);
  check("S6 period 365 accepted", l365.status === 201, `status ${l365.status}`);

  // ---------- SCENARIO 7: illegal status transition ----------
  const c7 = await makeCustomer("S7");
  const l7 = await makeLoan(c7.json.id, 30);
  const illegal = await http("PATCH", `/api/loans/${l7.json.id}/status`, { status: "ACQUIRED" });
  check("S7 ACTIVE->ACQUIRED via status route rejected", illegal.status === 400, `status ${illegal.status}`);

  // ---------- SCENARIO 8: role enforcement (staff cannot acquire/transit) ----------
  logout();
  const staffLogin = await login("staff@ams.com.au", "staff123");
  check("staff can log in", staffLogin === 200, `status ${staffLogin}`);
  const staffAcquire = await http("POST", `/api/loans/${l7.json.id}/acquire`, {
    salePrice: 1500, actualCarat: 18, actualWeightGrams: 10, itemId: "x",
  });
  check("S8 staff blocked from acquire", staffAcquire.status === 403, `status ${staffAcquire.status}`);
  const staffStatus = await http("PATCH", `/api/loans/${l7.json.id}/status`, { status: "DEFAULT" });
  check("S8 staff blocked from status change", staffStatus.status === 403, `status ${staffStatus.status}`);

  // ---------- SUMMARY ----------
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n=== RESULTS: ${passed}/${results.length} checks passed ===`);
  const fails = results.filter((r) => !r.pass);
  if (fails.length) {
    console.log("\nFAILED CHECKS:");
    fails.forEach((f) => console.log(`  - ${f.name} (${f.detail})`));
  }
  console.log(`\n=== BUGS / GAPS FOUND: ${bugs.length} ===`);
  bugs.forEach((b, i) => console.log(`  ${i + 1}. ${b}`));
}

main()
  .catch((e) => { console.error("HARNESS ERROR:", e); process.exitCode = 1; })
  .finally(async () => {
    // cleanup test data (children first)
    try {
      for (const id of created.loans) {
        await prisma.smsLog.deleteMany({ where: { loanId: id } });
        await prisma.repayment.deleteMany({ where: { loanId: id } });
        await prisma.interestCharge.deleteMany({ where: { loanId: id } });
        await prisma.auditLog.deleteMany({ where: { loanId: id } });
        await prisma.loanItem.deleteMany({ where: { loanId: id } });
        await prisma.loan.deleteMany({ where: { id } });
      }
      for (const id of created.customers) {
        await prisma.loan.deleteMany({ where: { customerId: id } });
        await prisma.customer.deleteMany({ where: { id } });
      }
      console.log(`\nCleaned up ${created.loans.length} loans, ${created.customers.length} customers.`);
    } catch (e) { console.error("cleanup error:", e); }
    await prisma.$disconnect();
  });
