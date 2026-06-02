import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { accruedInterest } from "@/lib/loan-calc";
import Link from "next/link";

/**
 * Grouped loan report matching the legacy AGC "Current/Expired Loans Data" layout:
 *   Branch -> Interest-rate group -> per-rate totals -> overall totals.
 *
 * Calculation basis (MVP — see LOAN_FLOW.md §13 open question on averages):
 *   monthlyRate          = interestRate normalised to 30 days = rate * 30 / periodDays
 *   monthlyInterest      = principal * monthlyRate
 *   totalInterestToDate  = monthlyInterest * monthsElapsed
 *     monthsElapsed = daysFromStart(to now, or to expiry once expired) / 30  (no interest after expiry)
 *   Per Loan Average     = unweighted mean of monthlyRate across loans
 *   Per Dollar Average   = totalMonthlyInterest / totalPrincipal  (weighted)
 */

type Row = {
  pledgeNumber: number;
  status: string;
  monthlyRate: number; // decimal, e.g. 0.04
  principal: number;
  totalInterestToDate: number;
  monthlyInterest: number;
};

const DAY = 86_400_000;

function monthlyRateOf(interestRate: number, periodDays: number) {
  if (!periodDays) return 0;
  return interestRate * (30 / periodDays);
}

function buildRow(loan: any): Row {
  const principal = Number(loan.loanAmount);
  const rate = Number(loan.interestRate);
  const periodDays = loan.periodDays || 30;
  const monthlyRate = monthlyRateOf(rate, periodDays);
  const start = new Date(loan.startDate).getTime();
  const expiry = new Date(loan.expiryDate).getTime();
  const stopAtExpiry = loan.status === "EXPIRED" || loan.status === "ACQUIRED";
  const accrualEnd = stopAtExpiry ? expiry : Math.min(Date.now(), expiry);
  const daysElapsed = Math.max(0, (accrualEnd - start) / DAY);
  const monthlyInterest = principal * monthlyRate;
  // Pro-rata daily accrual (client-confirmed): principal × rate × days/period.
  return {
    pledgeNumber: loan.pledgeNumber,
    status: loan.status,
    monthlyRate,
    principal,
    monthlyInterest,
    totalInterestToDate: accruedInterest(principal, rate, periodDays, daysElapsed),
  };
}

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const rateKey = (v: number) => (v * 100).toFixed(2); // group key string

export default async function LoanDataReport({
  searchParams,
}: {
  searchParams: { view?: string };
}) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role === "STAFF") redirect("/dashboard");

  const view = searchParams.view === "expired" ? "expired" : "current";
  const statuses =
    view === "expired" ? ["EXPIRED"] : ["ACTIVE", "DEFAULT"];

  const [loans, branches] = await Promise.all([
    prisma.loan.findMany({
      where: { status: { in: statuses as any } },
      include: { branch: true },
      orderBy: { pledgeNumber: "desc" },
    }),
    prisma.branch.findMany({ orderBy: { name: "asc" } }),
  ]);

  const title = view === "expired" ? "Expired Loans Data" : "Current Loans Data";
  const subtitle =
    view === "expired"
      ? "Expired loans grouped by interest rate, per branch"
      : "Live data for the current day and time (active + default)";

  return (
    <div className="p-6 space-y-6">
      {/* View switch */}
      <div className="flex items-center justify-center gap-8 text-sm">
        <Link
          href="/reports/loan-data?view=current"
          className={view === "current" ? "font-semibold text-amber-700 underline" : "text-blue-600 hover:underline"}
        >
          View Current Loans Data
        </Link>
        <Link
          href="/reports/loan-data?view=expired"
          className={view === "expired" ? "font-semibold text-amber-700 underline" : "text-blue-600 hover:underline"}
        >
          View Expired Loans Data
        </Link>
        <Link href="/reports" className="text-blue-600 hover:underline">
          ROI Dashboard
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-zinc-900">{title}</h1>
        <p className="text-sm text-zinc-500">{subtitle}</p>
      </div>

      {branches.map((branch) => {
        const branchLoans = loans.filter((l) => l.branchId === branch.id);
        if (branchLoans.length === 0) return null;
        const rows = branchLoans.map(buildRow);

        // group by monthly rate
        const groupsMap = new Map<string, Row[]>();
        for (const r of rows) {
          const k = rateKey(r.monthlyRate);
          if (!groupsMap.has(k)) groupsMap.set(k, []);
          groupsMap.get(k)!.push(r);
        }
        const groups = Array.from(groupsMap.entries()).sort(
          (a, b) => parseFloat(a[0]) - parseFloat(b[0])
        );

        const allPrincipal = rows.reduce((s, r) => s + r.principal, 0);
        const allInterestToDate = rows.reduce((s, r) => s + r.totalInterestToDate, 0);
        const allMonthly = rows.reduce((s, r) => s + r.monthlyInterest, 0);
        const perLoanAvg = rows.length
          ? rows.reduce((s, r) => s + r.monthlyRate, 0) / rows.length
          : 0;
        const perDollarAvg = allPrincipal ? allMonthly / allPrincipal : 0;
        const activeCount = rows.filter((r) => r.status === "ACTIVE").length;
        const defaultCount = rows.filter((r) => r.status === "DEFAULT").length;
        const expiredCount = rows.filter((r) => r.status === "EXPIRED").length;

        return (
          <div key={branch.id} className="space-y-1">
            <h2 className="text-lg font-semibold text-zinc-800 mt-4">
              {branch.name} {view === "expired" ? "Expired Loans" : "Loans"} Data:
            </h2>
            <div className="overflow-x-auto border border-zinc-300 rounded">
              <table className="w-full text-sm border-collapse">
                {groups.map(([k, grp]) => {
                  const gP = grp.reduce((s, r) => s + r.principal, 0);
                  const gI = grp.reduce((s, r) => s + r.totalInterestToDate, 0);
                  const gM = grp.reduce((s, r) => s + r.monthlyInterest, 0);
                  return (
                    <tbody key={k} className="[&>tr>td]:border [&>tr>td]:border-zinc-300 [&>tr>td]:px-3 [&>tr>td]:py-2 [&>tr>th]:border [&>tr>th]:border-zinc-300 [&>tr>th]:px-3 [&>tr>th]:py-2">
                      <tr className="bg-blue-100 text-left">
                        <th>Loan #</th>
                        <th>Interest Rate</th>
                        <th>Principal</th>
                        <th>Total Interest To Date</th>
                        <th>Monthly Interest</th>
                      </tr>
                      {grp.map((r) => (
                        <tr key={r.pledgeNumber} className="bg-white">
                          <td>
                            <Link href={`/loans?field=loanNo&q=${r.pledgeNumber}`} className="underline">
                              {r.pledgeNumber}
                            </Link>{" "}
                            <span className="text-zinc-500">
                              ({r.status.charAt(0) + r.status.slice(1).toLowerCase()})
                            </span>
                          </td>
                          <td>{pct(r.monthlyRate)}</td>
                          <td>{formatCurrency(r.principal)}</td>
                          <td>{formatCurrency(r.totalInterestToDate)}</td>
                          <td>{formatCurrency(r.monthlyInterest)}</td>
                        </tr>
                      ))}
                      <tr className="bg-emerald-200 font-medium">
                        <td colSpan={2}>Totals For {pct(parseFloat(k) / 100)}</td>
                        <td>{formatCurrency(gP)}</td>
                        <td>{formatCurrency(gI)}</td>
                        <td>{formatCurrency(gM)}</td>
                      </tr>
                    </tbody>
                  );
                })}
                {/* Overall */}
                <tbody className="[&>tr>td]:border [&>tr>td]:border-zinc-300 [&>tr>td]:px-3 [&>tr>td]:py-2">
                  <tr className="bg-emerald-100 font-semibold">
                    <td>
                      Overall Totals:
                      <br />
                      <span className="font-normal text-zinc-600">
                        {view === "expired"
                          ? `${expiredCount} Expired`
                          : `${activeCount} Active / ${defaultCount} Default`}
                      </span>
                    </td>
                    <td>
                      {pct(perLoanAvg)} Per Loan Average
                      <br />
                      {pct(perDollarAvg)} Per Dollar Average
                    </td>
                    <td>{formatCurrency(allPrincipal)}</td>
                    <td>{formatCurrency(allInterestToDate)}</td>
                    <td>{formatCurrency(allMonthly)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {loans.length === 0 && (
        <p className="text-zinc-400 text-center py-10">
          No {view === "expired" ? "expired" : "current"} loans found.
        </p>
      )}

      <p className="text-xs text-zinc-400 mt-4">
        Total Interest To Date accrues <strong>pro-rata daily</strong> (principal × rate × days ÷ period)
        from loan start to today, stopping at expiry (no interest accrues after expiry). The rate
        column / grouping is normalised to a 30-day basis for display. Per-Dollar Average =
        total monthly interest ÷ total principal; Per-Loan Average = mean of loan monthly rates.
      </p>
    </div>
  );
}
