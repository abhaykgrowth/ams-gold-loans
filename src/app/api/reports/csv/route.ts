import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (!session || role === "STAFF") return new NextResponse("Forbidden", { status: 403 });

  const loans = await prisma.loan.findMany({
    include: { customer: true, branch: true, staff: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  const rows = [
    ["Pledge#", "Entry#", "Branch", "Customer", "Staff", "Status", "LoanAmount", "InterestRate", "InterestAmount", "PeriodDays", "LVR", "SpotPrice", "StartDate", "ExpiryDate", "RedemptionDate", "AcquisitionDate", "PaymentMethod", "Surplus"],
    ...loans.map((l) => [
      l.pledgeNumber,
      l.entryNumber,
      l.branch.name,
      l.customer.fullName,
      l.staff.name,
      l.status,
      l.loanAmount,
      l.interestRate,
      l.interestAmount,
      l.periodDays,
      l.lvrPercent,
      l.spotPriceUsed,
      l.startDate.toISOString().split("T")[0],
      l.expiryDate.toISOString().split("T")[0],
      l.redemptionDate?.toISOString().split("T")[0] ?? "",
      l.acquisitionDate?.toISOString().split("T")[0] ?? "",
      l.paymentMethod,
      l.surplusAmount ?? "",
    ]),
  ];

  const csv = rows.map((r) => r.join(",")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="ams-loans-${new Date().toISOString().split("T")[0]}.csv"`,
    },
  });
}
