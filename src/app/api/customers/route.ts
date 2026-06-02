import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { getAgeYears } from "@/lib/utils";

const CustomerSchema = z.object({
  fullName: z.string().min(2),
  address: z.string().min(5),
  phone: z.string().min(8),
  dob: z.string().refine((d) => !isNaN(Date.parse(d)), "Invalid date"),
  idType: z.string().min(1),
  idNumber: z.string().min(1),
  idExpiry: z.string().refine((d) => !isNaN(Date.parse(d)), "Invalid date"),
});

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = req.nextUrl.searchParams.get("q") ?? "";
  const customers = await prisma.customer.findMany({
    where: q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { idNumber: { contains: q } },
          ],
        }
      : {},
    orderBy: { fullName: "asc" },
    take: 20,
  });
  return NextResponse.json(customers);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = CustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const dob = new Date(parsed.data.dob);
  if (getAgeYears(dob) < 17) {
    return NextResponse.json({ error: "Customer must be 17 or older for pawn services." }, { status: 400 });
  }

  const customer = await prisma.customer.create({
    data: {
      ...parsed.data,
      dob,
      idExpiry: new Date(parsed.data.idExpiry),
    },
  });
  return NextResponse.json(customer, { status: 201 });
}
