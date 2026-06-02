import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function CustomersPage() {
  const customers = await prisma.customer.findMany({
    orderBy: { fullName: "asc" },
    include: { _count: { select: { loans: true } } },
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">Customers</h1>
        <Button variant="gold" asChild>
          <Link href="/customers/new">+ New Customer</Link>
        </Button>
      </div>
      <Card>
        <CardContent className="pt-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Name</th>
                <th className="pb-2">Phone</th>
                <th className="pb-2">ID</th>
                <th className="pb-2">DOB</th>
                <th className="pb-2">Loans</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-zinc-50">
                  <td className="py-2 font-medium">{c.fullName}</td>
                  <td className="py-2">{c.phone}</td>
                  <td className="py-2">{c.idType}: {c.idNumber}</td>
                  <td className="py-2">{formatDate(c.dob)}</td>
                  <td className="py-2">{c._count.loans}</td>
                  <td className="py-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/customers/${c.id}`}>View</Link>
                    </Button>
                  </td>
                </tr>
              ))}
              {customers.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-zinc-400">No customers yet</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
