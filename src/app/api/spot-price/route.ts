import { NextResponse } from "next/server";
import { fetchGoldSpotAUD } from "@/lib/spot-price";

export async function GET() {
  const data = await fetchGoldSpotAUD();
  return NextResponse.json(data);
}
