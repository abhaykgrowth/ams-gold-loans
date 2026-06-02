// Fetch gold spot price in AUD per troy ounce.
// Falls back to manual override stored in session/env if the API fails.
export async function fetchGoldSpotAUD(): Promise<{
  price: number;
  source: "api" | "fallback";
  timestamp: string;
}> {
  try {
    const apiKey = process.env.GOLD_SPOT_API_KEY;
    if (!apiKey) throw new Error("No API key");

    // metals-api.com format
    const res = await fetch(
      `https://metals-api.com/api/latest?access_key=${apiKey}&base=AUD&symbols=XAU`,
      { next: { revalidate: 300 } }
    );
    if (!res.ok) throw new Error("API error");
    const data = await res.json();
    // metals-api returns rates relative to base; XAU rate = 1/price_per_oz
    const pricePerOz = 1 / data.rates.XAU;
    return {
      price: parseFloat(pricePerOz.toFixed(2)),
      source: "api",
      timestamp: new Date().toISOString(),
    };
  } catch {
    // Return null price — UI must prompt manual entry
    return {
      price: 0,
      source: "fallback",
      timestamp: new Date().toISOString(),
    };
  }
}
