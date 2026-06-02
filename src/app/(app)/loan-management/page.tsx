import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { accruedInterest, storageFee } from "@/lib/loan-calc";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusControl } from "./status-control";
import { StorageControl } from "./storage-control";
import { TransitControl } from "./transit-control";

/**
 * Loan Management dashboard — mirrors the legacy AGC operations screen.
 * Per branch:
 *   - Current Customer Loans (ACTIVE)        — still eligible for collection/extension
 *   - Default Customer Loans (DEFAULT)       — missed due date, eligible for early melt
 *   - Expired Customer Loans (EXPIRED)       — ready to melt
 *   - Loan Acquisitions (ACQUIRED)           — melt pipeline PENDING→SENT→SOLD
 *
 * Interest math reuses the same basis as /reports/loan-data (pro-rata daily
 * accrual, stopping at expiry). Confirmed — see LOAN_FLOW.md §6.3/§8/§16.
 */

const DAY = 86_400_000;

type LoanCalc = {
  principal: number;
  totalInterest: number;
  interestPaid: number;
  principalPaid: number;
  principalRemaining: number;
  interestRemaining: number;
  ageDays: number;
  storageCalculated: number;
  storageApplied: boolean;
};

function computeLoan(loan: any): LoanCalc {
  const principal = Number(loan.loanAmount);
  const rate = Number(loan.interestRate);
  const periodDays = loan.periodDays || 30;
  const start = new Date(loan.startDate).getTime();
  const expiry = new Date(loan.expiryDate).getTime();
  const stopAtExpiry = loan.status === "EXPIRED" || loan.status === "ACQUIRED";
  const now = Date.now();
  const accrualEnd = stopAtExpiry ? expiry : Math.min(now, expiry);
  const daysElapsed = Math.max(0, (accrualEnd - start) / DAY);
  // Pro-rata daily accrual (client-confirmed): principal × rate × days/period.
  const totalInterest = accruedInterest(principal, rate, periodDays, daysElapsed);

  // Payments: interest-first, overflow to principal (per LOAN_FLOW §7).
  const paid = (loan.repayments ?? []).reduce(
    (s: number, r: any) => s + Number(r.amount),
    0
  );
  const interestPaid = Math.min(paid, totalInterest);
  const principalPaid = Math.max(0, paid - totalInterest);

  return {
    principal,
    totalInterest,
    interestPaid,
    principalPaid,
    principalRemaining: Math.max(0, principal - principalPaid),
    interestRemaining: Math.max(0, totalInterest - interestPaid),
    ageDays: Math.max(0, Math.floor((now - start) / DAY)),
    // Calculated but not applied unless storageApplied (or acquisition forces it).
    storageCalculated: storageFee(principal, daysElapsed),
    storageApplied: Boolean(loan.storageApplied),
  };
}

const dt = (d: Date | string) =>
  new Date(d).toLocaleString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function SectionTable({
  title,
  subtitle,
  accent,
  children,
  count,
}: {
  title: string;
  subtitle: string;
  accent: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h3 className={`text-base font-semibold ${accent}`}>
        {title} <span className="text-zinc-400 font-normal">({count})</span>
      </h3>
      <p className="text-xs text-zinc-500">{subtitle}</p>
      <div className="overflow-x-auto border border-zinc-300 rounded mt-1">
        {children}
      </div>
    </div>
  );
}

export default async function LoanManagementPage() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  const sessionBranch = (session?.user as any)?.branchId;
  if (!session) redirect("/login");

  // STAFF are scoped to their own branch; managers/admins see all branches.
  const branchWhere = role === "STAFF" ? { id: sessionBranch } : {};

  const [branches, loans] = await Promise.all([
    prisma.branch.findMany({ where: branchWhere as any, orderBy: { name: "asc" } }),
    prisma.loan.findMany({
      where: role === "STAFF" ? { branchId: sessionBranch } : {},
      include: { customer: true, staff: true, repayments: true },
      orderBy: { pledgeNumber: "desc" },
    }),
  ]);

  const canManage = ["MANAGER", "ADMIN"].includes(role);

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Loan Management</h1>
          <p className="text-sm text-zinc-500">
            Operational view of the loan book by branch and lifecycle stage.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/reports/loan-data?view=current">Current Loans Data</Link>
          </Button>
          <Button variant="gold" asChild>
            <Link href="/loans/new">+ New Loan</Link>
          </Button>
        </div>
      </div>

      {branches.map((branch) => {
        const bl = loans.filter((l) => l.branchId === branch.id);
        const current = bl.filter((l) => l.status === "ACTIVE");
        const defaulted = bl.filter((l) => l.status === "DEFAULT");
        const expired = bl.filter((l) => l.status === "EXPIRED");
        const acquired = bl.filter((l) => l.status === "ACQUIRED");

        if (bl.length === 0) return null;

        return (
          <section key={branch.id} className="space-y-5">
            <h2 className="text-xl font-bold text-amber-700 border-b border-amber-200 pb-1">
              {branch.name}
            </h2>

            {/* CURRENT */}
            <SectionTable
              title="Current Customer Loans"
              subtitle="Active loans — still eligible for collection or extension."
              accent="text-emerald-700"
              count={current.length}
            >
              <table className="w-full text-sm border-collapse [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_td]:border-t [&_td]:border-zinc-200">
                <thead className="bg-emerald-50 text-left text-zinc-600">
                  <tr>
                    <th>#</th>
                    <th>Customer</th>
                    <th>Start / Expiry</th>
                    <th className="text-right">Principal</th>
                    <th className="text-right">Total Interest</th>
                    <th className="text-right">Principal Rem.</th>
                    <th className="text-right">Interest Rem.</th>
                    <th className="text-right">Age</th>
                    {canManage && <th>Update Status</th>}
                  </tr>
                </thead>
                <tbody>
                  {current.map((l) => {
                    const c = computeLoan(l);
                    return (
                      <tr key={l.id} className="bg-white hover:bg-zinc-50">
                        <td className="font-mono">
                          <Link href={`/loans/${l.id}`} className="underline">
                            #{l.pledgeNumber}
                          </Link>
                        </td>
                        <td>{l.customer.fullName}</td>
                        <td className="text-xs text-zinc-500">
                          {dt(l.startDate)}
                          <br />→ {dt(l.expiryDate)}
                        </td>
                        <td className="text-right">{formatCurrency(c.principal)}</td>
                        <td className="text-right">{formatCurrency(c.totalInterest)}</td>
                        <td className="text-right">{formatCurrency(c.principalRemaining)}</td>
                        <td className="text-right">{formatCurrency(c.interestRemaining)}</td>
                        <td className="text-right">{c.ageDays}d</td>
                        {canManage && (
                          <td>
                            <StatusControl loanId={l.id} status={l.status} />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {current.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 9 : 8} className="text-center text-zinc-400 py-4">
                        No current loans.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionTable>

            {/* DEFAULT */}
            <SectionTable
              title="Default Customer Loans"
              subtitle="Customer did not collect before the due date — eligible for early melt."
              accent="text-amber-700"
              count={defaulted.length}
            >
              <table className="w-full text-sm border-collapse [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_td]:border-t [&_td]:border-zinc-200">
                <thead className="bg-amber-50 text-left text-zinc-600">
                  <tr>
                    <th>#</th>
                    <th>Customer</th>
                    <th>Start / Expiry</th>
                    <th className="text-right">Loaned Amount</th>
                    <th className="text-right">Interest Rem.</th>
                    <th>Storage Fee</th>
                    <th>Staff</th>
                    <th className="text-right">Age</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {defaulted.map((l) => {
                    const c = computeLoan(l);
                    return (
                      <tr key={l.id} className="bg-amber-50/40 hover:bg-amber-50">
                        <td className="font-mono">
                          <Link href={`/loans/${l.id}`} className="underline">
                            #{l.pledgeNumber}
                          </Link>
                        </td>
                        <td>{l.customer.fullName}</td>
                        <td className="text-xs text-zinc-500">
                          {dt(l.startDate)}
                          <br />→ {dt(l.expiryDate)}
                        </td>
                        <td className="text-right">{formatCurrency(c.principal)}</td>
                        <td className="text-right">{formatCurrency(c.interestRemaining)}</td>
                        <td>
                          {canManage ? (
                            <StorageControl
                              loanId={l.id}
                              calculated={c.storageCalculated}
                              applied={c.storageApplied}
                            />
                          ) : (
                            <span className="text-xs text-zinc-500">
                              {formatCurrency(c.storageCalculated)}{" "}
                              {c.storageApplied ? "(applied)" : "(not applied)"}
                            </span>
                          )}
                        </td>
                        <td className="text-xs">{l.staff?.name ?? "—"}</td>
                        <td className="text-right">{c.ageDays}d</td>
                        <td className="flex gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/loans/${l.id}`}>View</Link>
                          </Button>
                          {canManage && (
                            <Button size="sm" variant="destructive" asChild>
                              <Link href={`/loans/${l.id}#acquire`}>Assign For Early Melt</Link>
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {defaulted.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center text-zinc-400 py-4">
                        No default loans.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionTable>

            {/* EXPIRED */}
            <SectionTable
              title="Expired Customer Loans"
              subtitle="Past 90-day validity — ready to melt / send for processing."
              accent="text-orange-700"
              count={expired.length}
            >
              <table className="w-full text-sm border-collapse [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_td]:border-t [&_td]:border-zinc-200">
                <thead className="bg-orange-50 text-left text-zinc-600">
                  <tr>
                    <th>#</th>
                    <th>Customer</th>
                    <th>Expired</th>
                    <th className="text-right">Loaned Amount</th>
                    <th>Staff</th>
                    <th>Transit Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {expired.map((l) => {
                    const c = computeLoan(l);
                    return (
                      <tr key={l.id} className="bg-orange-50/40 hover:bg-orange-50">
                        <td className="font-mono">
                          <Link href={`/loans/${l.id}`} className="underline">
                            #{l.pledgeNumber}
                          </Link>
                        </td>
                        <td>{l.customer.fullName}</td>
                        <td className="text-xs text-zinc-500">{dt(l.expiryDate)}</td>
                        <td className="text-right">{formatCurrency(c.principal)}</td>
                        <td className="text-xs">{l.staff?.name ?? "—"}</td>
                        <td>
                          <span className="text-xs rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">
                            Ready to melt
                          </span>
                        </td>
                        <td className="flex gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/loans/${l.id}`}>View</Link>
                          </Button>
                          {canManage && (
                            <Button size="sm" variant="destructive" asChild>
                              <Link href={`/loans/${l.id}#acquire`}>Sent For Processing</Link>
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {expired.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center text-zinc-400 py-4">
                        No expired loans.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionTable>

            {/* ACQUISITIONS */}
            <SectionTable
              title="Loan Acquisitions"
              subtitle="Acquired items in the melt pipeline — sold to a different entity at live scrap rate (PENDING → SENT → SOLD)."
              accent="text-blue-700"
              count={acquired.length}
            >
              <table className="w-full text-sm border-collapse [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_td]:border-t [&_td]:border-zinc-200">
                <thead className="bg-blue-50 text-left text-zinc-600">
                  <tr>
                    <th>Job ID</th>
                    <th>Customer</th>
                    <th>Acquired</th>
                    <th className="text-right">Loaned</th>
                    <th className="text-right">Storage Fee</th>
                    <th className="text-right">Sale Value</th>
                    <th>Melt / Transit</th>
                  </tr>
                </thead>
                <tbody>
                  {acquired.map((l) => {
                    const jobId = l.consignmentNote || `LOAN-${l.pledgeNumber}`;
                    const sale = l.saleValue != null ? Number(l.saleValue) : null;
                    const storage =
                      l.storageFeeAmount != null ? Number(l.storageFeeAmount) : null;
                    return (
                      <tr key={l.id} className="bg-white hover:bg-zinc-50">
                        <td className="font-mono text-xs">
                          <Link href={`/loans/${l.id}`} className="underline">
                            {jobId}
                          </Link>
                        </td>
                        <td>{l.customer.fullName}</td>
                        <td className="text-xs text-zinc-500">
                          {l.acquisitionDate ? dt(l.acquisitionDate as any) : "—"}
                        </td>
                        <td className="text-right">{formatCurrency(Number(l.loanAmount))}</td>
                        <td className="text-right">
                          {storage != null ? formatCurrency(storage) : "—"}
                        </td>
                        <td className="text-right">
                          {sale != null ? formatCurrency(sale) : "—"}
                        </td>
                        <td>
                          {canManage ? (
                            <TransitControl
                              loanId={l.id}
                              status={l.transitStatus ?? "PENDING"}
                              consignmentNote={l.consignmentNote}
                            />
                          ) : (
                            <span className="text-xs rounded-full bg-blue-100 px-2 py-0.5 text-blue-700">
                              {l.transitStatus ?? "PENDING"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {acquired.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center text-zinc-400 py-4">
                        No acquisitions.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionTable>
          </section>
        );
      })}

      {loans.length === 0 && (
        <p className="text-zinc-400 text-center py-10">No loans on file.</p>
      )}

      <p className="text-xs text-zinc-400 mt-4">
        Interest accrues pro-rata daily from loan start, stopping at expiry. Payments are
        applied interest-first then to principal. Storage fees (higher of 1% or $10/day) are
        calculated but not applied unless a manager applies them, and are applied automatically
        on acquisition as sale value − (principal + interest). Acquired items move through the
        melt pipeline (PENDING → SENT → SOLD) — see LOAN_FLOW.md §8, §10 &amp; §16.
      </p>
    </div>
  );
}
