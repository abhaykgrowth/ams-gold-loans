import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default async function ReportsPage() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role === "STAFF") redirect("/dashboard");

  const [loanStats, acquisitions, branches] = await Promise.all([
    prisma.loan.groupBy({
      by: ["status", "branchId"],
      _count: true,
      _sum: { loanAmount: true, interestAmount: true },
    }),
    prisma.loan.findMany({
      where: { status: "ACQUIRED" },
      include: { branch: true },
      orderBy: { acquisitionDate: "desc" },
    }),
    prisma.branch.findMany(),
  ]);

  const totalBook = loanStats
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => sum + Number(s._sum.loanAmount ?? 0), 0);

  const totalInterestProjected = loanStats
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => sum + Number(s._sum.interestAmount ?? 0), 0);

  const totalLoans = loanStats.reduce((s, r) => s + r._count, 0);
  const redeemed = loanStats.find((s) => s.status === "REDEEMED")?._count ?? 0;
  const acquired = loanStats.find((s) => s.status === "ACQUIRED")?._count ?? 0;
  const defaulted = loanStats.find((s) => s.status === "DEFAULT")?._count ?? 0;
  const redemptionRate = totalLoans > 0 ? ((redeemed / totalLoans) * 100).toFixed(1) : "—";
  const defaultRate = totalLoans > 0 ? ((defaulted / totalLoans) * 100).toFixed(1) : "—";

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">Reports & ROI</h1>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/reports/loan-data?view=current">Current Loans Data</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/reports/loan-data?view=expired">Expired Loans Data</Link>
          </Button>
          <Button variant="outline" asChild>
            <a href="/api/reports/csv" download>Export CSV</a>
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-zinc-500 font-normal">Active Book Value</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-amber-600">{formatCurrency(totalBook)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-zinc-500 font-normal">Projected Interest Income</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(totalInterestProjected)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-zinc-500 font-normal">Redemption Rate</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{redemptionRate}%</div><div className="text-xs text-zinc-400">{redeemed} of {totalLoans} loans</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-zinc-500 font-normal">Default Rate</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-red-600">{defaultRate}%</div><div className="text-xs text-zinc-400">{defaulted} of {totalLoans} loans</div></CardContent>
        </Card>
      </div>

      {/* By branch */}
      <Card>
        <CardHeader><CardTitle className="text-base">Loan Book by Branch & Status</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Branch</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Count</th>
                <th className="pb-2">Loan Value</th>
                <th className="pb-2">Interest</th>
              </tr>
            </thead>
            <tbody>
              {loanStats.map((s, i) => {
                const branch = branches.find((b) => b.id === s.branchId);
                return (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-2">{branch?.name ?? "—"}</td>
                    <td className="py-2">{s.status}</td>
                    <td className="py-2">{s._count}</td>
                    <td className="py-2">{formatCurrency(Number(s._sum.loanAmount ?? 0))}</td>
                    <td className="py-2">{formatCurrency(Number(s._sum.interestAmount ?? 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Acquisitions P&L */}
      <Card>
        <CardHeader><CardTitle className="text-base">Acquired Items — P&L</CardTitle></CardHeader>
        <CardContent>
          {acquisitions.length === 0 ? (
            <p className="text-zinc-400 text-sm py-4 text-center">No acquisitions yet</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500 border-b">
                  <th className="pb-2">Pledge #</th>
                  <th className="pb-2">Branch</th>
                  <th className="pb-2">Loan Amt</th>
                  <th className="pb-2">Surplus (Trust)</th>
                  <th className="pb-2">Acquired</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {acquisitions.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-2 font-mono">#{l.pledgeNumber}</td>
                    <td className="py-2">{l.branch.name}</td>
                    <td className="py-2">{formatCurrency(Number(l.loanAmount))}</td>
                    <td className="py-2 text-amber-600">{l.surplusAmount ? formatCurrency(Number(l.surplusAmount)) : "—"}</td>
                    <td className="py-2">{l.acquisitionDate ? new Date(l.acquisitionDate).toLocaleDateString("en-AU") : "—"}</td>
                    <td className="py-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/loans/${l.id}`}>View</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
