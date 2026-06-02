import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { formatCurrency, formatDate, addDays } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, TrendingUp, Clock, CheckCircle } from "lucide-react";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const branchId = (session?.user as any)?.branchId;
  const role = (session?.user as any)?.role;

  const where = role === "STAFF" ? { branchId } : {};

  const [activeLoans, defaultLoans, expiringLoans, stats] = await Promise.all([
    prisma.loan.findMany({
      where: { ...where, status: "ACTIVE" },
      include: { customer: true, branch: true },
      orderBy: { expiryDate: "asc" },
      take: 10,
    }),
    prisma.loan.findMany({
      where: { ...where, status: "DEFAULT" },
      include: { customer: true, branch: true },
      orderBy: { expiryDate: "asc" },
    }),
    prisma.loan.findMany({
      where: {
        ...where,
        status: "ACTIVE",
        expiryDate: { lte: addDays(new Date(), 14) },
      },
      include: { customer: true, branch: true },
      orderBy: { expiryDate: "asc" },
    }),
    prisma.loan.groupBy({
      by: ["status"],
      where,
      _count: true,
      _sum: { loanAmount: true },
    }),
  ]);

  const totalActive = stats.find((s) => s.status === "ACTIVE");
  const totalDefault = stats.find((s) => s.status === "DEFAULT");

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Dashboard</h1>
          <p className="text-zinc-500 text-sm">
            {role === "STAFF" ? (session?.user as any)?.branchName : "All Branches"}
          </p>
        </div>
        <Button variant="gold" asChild>
          <Link href="/loans/new">+ New Loan</Link>
        </Button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-zinc-500 font-normal flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-green-500" /> Active Loans
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalActive?._count ?? 0}</div>
            <div className="text-sm text-zinc-500">
              {formatCurrency(Number(totalActive?._sum.loanAmount ?? 0))} book value
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-zinc-500 font-normal flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" /> In Default
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{totalDefault?._count ?? 0}</div>
            <div className="text-sm text-zinc-500">
              {formatCurrency(Number(totalDefault?._sum.loanAmount ?? 0))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-zinc-500 font-normal flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" /> Expiring &lt; 14 days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{expiringLoans.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-zinc-500 font-normal flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-zinc-400" /> Total Loans
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.reduce((a, s) => a + s._count, 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Default loans alert */}
      {defaultLoans.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> Loans in Default — Action Required
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500 border-b">
                  <th className="pb-2">Pledge #</th>
                  <th className="pb-2">Customer</th>
                  <th className="pb-2">Branch</th>
                  <th className="pb-2">Loan Amt</th>
                  <th className="pb-2">Expires</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {defaultLoans.map((loan) => (
                  <tr key={loan.id} className="border-b last:border-0">
                    <td className="py-2 font-mono">#{loan.pledgeNumber}</td>
                    <td className="py-2">{loan.customer.fullName}</td>
                    <td className="py-2">{loan.branch.name}</td>
                    <td className="py-2">{formatCurrency(Number(loan.loanAmount))}</td>
                    <td className="py-2 text-red-600">{formatDate(loan.expiryDate)}</td>
                    <td className="py-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/loans/${loan.id}`}>View</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Active loans table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Active Loans</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Pledge #</th>
                <th className="pb-2">Customer</th>
                {role !== "STAFF" && <th className="pb-2">Branch</th>}
                <th className="pb-2">Loan Amount</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Expires</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {activeLoans.map((loan) => (
                <tr key={loan.id} className="border-b last:border-0 hover:bg-zinc-50">
                  <td className="py-2 font-mono">#{loan.pledgeNumber}</td>
                  <td className="py-2">{loan.customer.fullName}</td>
                  {role !== "STAFF" && <td className="py-2">{loan.branch.name}</td>}
                  <td className="py-2 font-medium">{formatCurrency(Number(loan.loanAmount))}</td>
                  <td className="py-2"><StatusBadge status={loan.status} /></td>
                  <td className="py-2">{formatDate(loan.expiryDate)}</td>
                  <td className="py-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/loans/${loan.id}`}>View</Link>
                    </Button>
                  </td>
                </tr>
              ))}
              {activeLoans.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-zinc-400">No active loans</td></tr>
              )}
            </tbody>
          </table>
          <div className="mt-3 text-right">
            <Link href="/loans" className="text-sm text-amber-600 hover:underline">View all loans →</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
