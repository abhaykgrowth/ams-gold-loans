import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";
import { formatCurrency, formatDateTime, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import { AlertTriangle, Printer } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { LoanActions } from "./loan-actions";

export default async function LoanDetailPage({ params, searchParams }: { params: { id: string }; searchParams: { created?: string } }) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      branch: true,
      staff: true,
      items: true,
      interestCharges: true,
      repayments: { include: { staff: true } },
      smsLogs: { orderBy: { sentAt: "desc" }, take: 10 },
      auditLogs: { include: { user: true }, orderBy: { timestamp: "desc" }, take: 20 },
    },
  });

  if (!loan) notFound();

  const totalInterest = loan.interestCharges.reduce((s, c) => s + Number(c.amount), 0);
  const totalRepaid = loan.repayments.reduce((s, r) => s + Number(r.amount), 0);
  const totalOwing = Number(loan.loanAmount) + totalInterest - totalRepaid;

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      {searchParams.created === "1" && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
          <div className="flex-1">
            <div className="font-semibold text-green-800">Loan created successfully</div>
            <p className="text-sm text-green-700 mt-1">
              Print and file the <strong>Pawn Ticket</strong> and <strong>Property Register Entry</strong> now (SOP Steps 8 & 16). Both documents must be stored together in the physical folder.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" asChild>
              <a href={`/api/pdf/pawn-ticket/${loan.id}`} target="_blank"><Printer className="h-3 w-3 mr-1" />Pawn Ticket</a>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={`/api/pdf/property-register/${loan.id}`} target="_blank"><Printer className="h-3 w-3 mr-1" />Register Entry</a>
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Pledge #{loan.pledgeNumber}</h1>
          <p className="text-zinc-500 text-sm">Entry #{loan.entryNumber} · {loan.branch.name} · Created {formatDateTime(loan.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={loan.status} />
          <Button size="sm" variant="outline" asChild>
            <a href={`/api/pdf/pawn-ticket/${loan.id}`} target="_blank"><Printer className="h-3 w-3 mr-1" />Pawn Ticket</a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={`/api/pdf/property-register/${loan.id}`} target="_blank"><Printer className="h-3 w-3 mr-1" />Register</a>
          </Button>
        </div>
      </div>

      {/* Intercompany warning for acquired loans */}
      {loan.status === "ACQUIRED" && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-4 text-sm text-red-800 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Legal Notice:</strong> AMS and GK Gold are separate legal entities. No formal intercompany contract currently exists.
              A lawyer must draft the contract before this acquired item sale can be completed. Surplus of {formatCurrency(Number(loan.surplusAmount ?? 0))} must be held in trust for 12 months (s64 Act).
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Customer */}
        <Card>
          <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            <div className="font-semibold">{loan.customer.fullName}</div>
            <div className="text-zinc-500">{loan.customer.address}</div>
            <div>{loan.customer.phone}</div>
            <div className="text-zinc-500">{loan.customer.idType}: {loan.customer.idNumber}</div>
            <Link href={`/customers/${loan.customer.id}`} className="text-amber-600 text-xs hover:underline">View customer history →</Link>
          </CardContent>
        </Card>

        {/* Loan summary */}
        <Card>
          <CardHeader><CardTitle className="text-base">Loan Summary</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-zinc-500">Loan Amount</span>
              <span className="font-semibold">{formatCurrency(Number(loan.loanAmount))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">LVR</span>
              <span>{Number(loan.lvrPercent)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Interest Rate</span>
              <span>{(Number(loan.interestRate) * 100).toFixed(1)}% / {loan.periodDays}d</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Interest Amount</span>
              <span>{formatCurrency(Number(loan.interestAmount))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Start Date</span>
              <span>{formatDate(loan.startDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Expiry Date</span>
              <span className="font-semibold">{formatDate(loan.expiryDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Payment Method</span>
              <span>{loan.paymentMethod}</span>
            </div>
            <div className="border-t pt-2 flex justify-between">
              <span className="font-semibold">Total Owing</span>
              <span className="font-bold text-amber-600">{formatCurrency(totalOwing)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Items */}
      <Card>
        <CardHeader><CardTitle className="text-base">Pawned Items</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Description</th>
                <th className="pb-2">Carat</th>
                <th className="pb-2">Weight</th>
                <th className="pb-2">Brand/Serial</th>
                <th className="pb-2">Engravings</th>
                {loan.status === "ACQUIRED" && <th className="pb-2">Actual (retest)</th>}
              </tr>
            </thead>
            <tbody>
              {loan.items.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="py-2">{item.description}</td>
                  <td className="py-2">{Number(item.carat)}ct</td>
                  <td className="py-2">{Number(item.weightGrams).toFixed(3)}g</td>
                  <td className="py-2">{[item.brand, item.serial].filter(Boolean).join(" / ") || "—"}</td>
                  <td className="py-2">{item.engravings || "N/A"}</td>
                  {loan.status === "ACQUIRED" && (
                    <td className="py-2 text-zinc-500">
                      {item.actualCarat ? `${Number(item.actualCarat)}ct / ${Number(item.actualWeightGrams).toFixed(3)}g` : "—"}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Interest charges */}
      <Card>
        <CardHeader><CardTitle className="text-base">Interest Charges</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Period</th>
                <th className="pb-2">Amount</th>
                <th className="pb-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {loan.interestCharges.map((charge) => (
                <tr key={charge.id} className="border-b last:border-0">
                  <td className="py-2">{formatDate(charge.periodStart)} — {formatDate(charge.periodEnd)}</td>
                  <td className="py-2">{formatCurrency(Number(charge.amount))}</td>
                  <td className="py-2">
                    {charge.paidAt
                      ? <Badge variant="success">Paid {formatDate(charge.paidAt)}</Badge>
                      : <Badge variant="warning">Unpaid</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Actions */}
      <LoanActions loan={loan as any} role={role} />

      {/* SMS log */}
      {loan.smsLogs.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base text-zinc-600">SMS Log</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-400 border-b">
                  <th className="pb-1">Type</th><th className="pb-1">Sent</th><th className="pb-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {loan.smsLogs.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="py-1">{s.type}</td>
                    <td className="py-1">{formatDateTime(s.sentAt)}</td>
                    <td className="py-1">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Audit log */}
      <Card>
        <CardHeader><CardTitle className="text-base text-zinc-600">Audit Trail</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-zinc-400 border-b">
                <th className="pb-1">Action</th><th className="pb-1">By</th><th className="pb-1">Time</th>
              </tr>
            </thead>
            <tbody>
              {loan.auditLogs.map((a) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className="py-1 font-medium">{a.action}</td>
                  <td className="py-1">{a.user?.name ?? "system"}</td>
                  <td className="py-1">{formatDateTime(a.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
