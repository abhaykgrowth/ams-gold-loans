import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { renderToBuffer } from "@react-pdf/renderer";
import { PropertyRegisterDocument } from "@/components/pdf/property-register";
import React from "react";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("Unauthorized", { status: 401 });

  const loan = await prisma.loan.findUnique({
    where: { id: params.id },
    include: { customer: true, branch: true, staff: true, items: true, interestCharges: true },
  });
  if (!loan) return new NextResponse("Not found", { status: 404 });

  const buffer = await renderToBuffer(React.createElement(PropertyRegisterDocument as any, { loan: loan as any }) as any);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="property-register-${loan.pledgeNumber}.pdf"`,
    },
  });
}
