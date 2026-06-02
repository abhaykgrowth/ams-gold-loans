import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";

// Tab definitions: client-facing label + underlying status value.
// NOTE: enum still uses REDEEMED; displayed as "Completed" per client terminology.
const TABS = [
  { key: "ACTIVE", label: "Current" },
  { key: "DEFAULT", label: "Default" },
  { key: "EXPIRED", label: "Expired" },
  { key: "ACQUIRED", label: "Acquisitions" },
  { key: "REDEEMED", label: "Completed" },
] as const;

const SEARCH_FIELDS = [
  { key: "loanNo", label: "Loan Number" },
  { key: "surname", label: "Customer Surname" },
  { key: "photoId", label: "Photo ID Number" },
  { key: "phone", label: "Phone Number" },
] as const;

export default async function LoansPage({
  searchParams,
}: {
  searchParams: { status?: string; field?: string; q?: string };
}) {
  const session = await getServerSession(authOptions);
  const branchId = (session?.user as any)?.branchId;
  const role = (session?.user as any)?.role;

  const baseWhere: any = role === "STAFF" ? { branchId } : {};

  // Apply search filter
  const q = (searchParams.q || "").trim();
  const field = searchParams.field || "";
  const searchWhere: any = {};
  if (q) {
    if (field === "loanNo") {
      const n = parseInt(q.replace(/\D/g, ""), 10);
      searchWhere.pledgeNumber = Number.isNaN(n) ? -1 : n;
    } else if (field === "surname") {
      searchWhere.customer = { fullName: { contains: q, mode: "insensitive" } };
    } else if (field === "photoId") {
      searchWhere.customer = { idNumber: { contains: q, mode: "insensitive" } };
    } else if (field === "phone") {
      searchWhere.customer = { phone: { contains: q } };
    }
  }

  const where: any = { ...baseWhere, ...searchWhere };
  if (searchParams.status) where.status = searchParams.status;

  // Counts per status (respect branch scope + any active search)
  const countWhere = { ...baseWhere, ...searchWhere };
  const grouped = await prisma.loan.groupBy({
    by: ["status"],
    where: countWhere,
    _count: { _all: true },
  });
  const countFor = (s: string) =>
    grouped.find((g: any) => g.status === s)?._count._all ?? 0;
  const totalCount = grouped.reduce((sum: number, g: any) => sum + g._count._all, 0);

  const loans = await prisma.loan.findMany({
    where,
    include: { customer: true, branch: true },
    orderBy: { createdAt: "desc" },
  });

  const tabClass = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-sm border transition ${
      active
        ? "bg-zinc-900 text-white border-zinc-900"
        : "border-zinc-200 hover:bg-zinc-50 text-zinc-700"
    }`;

  const keep = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    if (field) p.set("field", field);
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(extra)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    return s ? `/loans?${s}` : "/loans";
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">Loan Management</h1>
        <Button variant="gold" asChild>
          <Link href="/loans/new">+ Create New Customer Loan</Link>
        </Button>
      </div>

      {/* Search row — Loan #, Surname, Photo ID, Phone */}
      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SEARCH_FIELDS.map((f) => (
              <form key={f.key} method="GET" action="/loans" className="space-y-1">
                <label className="text-xs text-zinc-500">Search {f.label}</label>
                <div className="flex gap-1">
                  <input type="hidden" name="field" value={f.key} />
                  {searchParams.status && (
                    <input type="hidden" name="status" value={searchParams.status} />
                  )}
                  <input
                    name="q"
                    defaultValue={field === f.key ? q : ""}
                    className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 py-1 text-sm"
                    placeholder={f.label}
                  />
                  <Button type="submit" size="sm" variant="outline">
                    Search
                  </Button>
                </div>
              </form>
            ))}
          </div>
          {q && (
            <div className="mt-3 text-sm text-zinc-500">
              Filtering by{" "}
              <span className="font-medium text-zinc-700">
                {SEARCH_FIELDS.find((f) => f.key === field)?.label}: “{q}”
              </span>{" "}
              <Link href={searchParams.status ? `/loans?status=${searchParams.status}` : "/loans"} className="text-amber-600 hover:underline ml-1">
                clear
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Status tabs with counts */}
      <div className="flex gap-2 flex-wrap items-center">
        <Link href={keep({ status: undefined })} className={tabClass(!searchParams.status)}>
          All <span className="opacity-60">({totalCount})</span>
        </Link>
        {TABS.map((t) => (
          <Link key={t.key} href={keep({ status: t.key })} className={tabClass(searchParams.status === t.key)}>
            {t.label} <span className="opacity-60">({countFor(t.key)})</span>
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="pt-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Loan #</th>
                <th className="pb-2">Customer</th>
                <th className="pb-2">Phone</th>
                {role !== "STAFF" && <th className="pb-2">Branch</th>}
                <th className="pb-2">Loan Amt</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Start</th>
                <th className="pb-2">Expiry</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => (
                <tr
                  key={loan.id}
                  className={`border-b last:border-0 hover:bg-zinc-50 ${
                    loan.status === "DEFAULT" ? "bg-amber-50" : ""
                  }`}
                >
                  <td className="py-2 font-mono">#{loan.pledgeNumber}</td>
                  <td className="py-2">{loan.customer.fullName}</td>
                  <td className="py-2 text-zinc-500">{loan.customer.phone}</td>
                  {role !== "STAFF" && <td className="py-2">{loan.branch.name}</td>}
                  <td className="py-2 font-medium">{formatCurrency(Number(loan.loanAmount))}</td>
                  <td className="py-2">
                    <StatusBadge status={loan.status} />
                  </td>
                  <td className="py-2">{formatDate(loan.startDate)}</td>
                  <td className="py-2">{formatDate(loan.expiryDate)}</td>
                  <td className="py-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/loans/${loan.id}`}>View</Link>
                    </Button>
                  </td>
                </tr>
              ))}
              {loans.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-zinc-400">
                    No loans found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
