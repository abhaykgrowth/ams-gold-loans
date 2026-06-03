"use client";
import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERIOD_OPTIONS, rateForAmount, payoutForItem, type PeriodDays, type DbTier, type DbRate } from "@/lib/loan-calc";
import { formatCurrency } from "@/lib/utils";
import { AlertTriangle, Plus, Trash2, RefreshCw } from "lucide-react";

interface Item {
  description: string;
  carat: number;
  weightGrams: number;
  brand: string;
  serial: string;
  engravings: string;
}

const emptyItem = (): Item => ({
  description: "", carat: 22, weightGrams: 0, brand: "", serial: "", engravings: "",
});

function NewLoanForm() {
  const router = useRouter();
  const params = useSearchParams();
  const preCustomerId = params.get("customerId") ?? "";

  const [customerId, setCustomerId] = useState(preCustomerId);
  const [customerName, setCustomerName] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [lvrPercent, setLvrPercent] = useState(70);
  const [maxLvr, setMaxLvr] = useState(80);
  const [spotPrice, setSpotPrice] = useState(0);
  const [spotSource, setSpotSource] = useState<"api" | "fallback" | "manual">("fallback");
  const [payoutRates, setPayoutRates] = useState<DbRate[]>([]);
  const [tiers, setTiers] = useState<DbTier[]>([]);
  const [periodDays, setPeriodDays] = useState<PeriodDays>(30);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "EFT">("CASH");
  const [items, setItems] = useState<Item[]>([emptyItem()]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Fetch spot price on mount
  useEffect(() => {
    fetch("/api/spot-price")
      .then((r) => r.json())
      .then((d) => {
        if (d.price > 0) {
          setSpotPrice(d.price);
          setSpotSource(d.source);
        }
      });
  }, []);

  // Fetch admin-managed payout rates, interest tiers, LVR settings on mount
  useEffect(() => {
    fetch("/api/payout-rates").then((r) => r.json()).then((d) =>
      setPayoutRates(
        (d as any[]).map((r) => ({
          carat: r.carat,
          purityPercent: Number(r.purityPercent),
          ratePerGram: Number(r.ratePerGram),
        }))
      )
    );
    fetch("/api/interest-tiers").then((r) => r.json()).then((d) =>
      setTiers(
        (d as any[]).map((t) => ({
          minAmount: t.minAmount,
          rate7: Number(t.rate7),
          rate14: Number(t.rate14),
          rate30: Number(t.rate30),
          rate60: Number(t.rate60),
          rate90: Number(t.rate90),
          rate365: Number(t.rate365),
        }))
      )
    );
    fetch("/api/settings").then((r) => r.json()).then((d) => {
      const def = (d as any[]).find((s) => s.key === "defaultLvr");
      const max = (d as any[]).find((s) => s.key === "maxLvr");
      if (def) setLvrPercent(Number(def.value));
      if (max) setMaxLvr(Number(max.value));
    });
  }, []);

  // Load customer name if pre-selected
  useEffect(() => {
    if (preCustomerId) {
      fetch(`/api/customers/${preCustomerId}`)
        .then((r) => r.json())
        .then((d) => setCustomerName(d.fullName));
    }
  }, [preCustomerId]);

  async function searchCustomers(q: string) {
    setCustomerSearch(q);
    if (q.length < 2) return setSearchResults([]);
    const res = await fetch(`/api/customers?q=${encodeURIComponent(q)}`);
    setSearchResults(await res.json());
  }

  function setItemField(i: number, field: keyof Item, value: string | number) {
    setItems((prev) => prev.map((item, idx) => idx === i ? { ...item, [field]: value } : item));
  }

  const totalWeight = items.reduce((s, it) => s + it.weightGrams, 0);

  // Per-item breakdown using admin-managed per-gram payout rates.
  const itemBreakdown = items.map((it) => {
    if (!it.weightGrams || !it.carat || payoutRates.length === 0) return null;
    try {
      return payoutForItem(payoutRates, it.carat, it.weightGrams, lvrPercent);
    } catch {
      return null;
    }
  });

  const loanAmount = parseFloat(
    itemBreakdown.reduce((sum, b) => sum + (b?.payout ?? 0), 0).toFixed(2)
  );

  let interestRate = 0;
  let interestAmount = 0;
  if (loanAmount >= 200 && tiers.length > 0) {
    try {
      interestRate = rateForAmount(tiers, loanAmount, periodDays);
      interestAmount = parseFloat((loanAmount * interestRate).toFixed(2));
    } catch {
      /* below minimum tier */
    }
  }

  // Suggest EFT if >= $10k
  useEffect(() => {
    if (loanAmount >= 10000) setPaymentMethod("EFT");
  }, [loanAmount]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) return setError("Please select a customer.");
    if (!spotPrice) return setError("Enter a valid spot price.");
    if (lvrPercent > maxLvr) return setError(`LVR exceeds maximum ${maxLvr}%.`);
    if (loanAmount < 200) return setError("Minimum loan amount is $200.");
    setLoading(true);
    setError("");

    const res = await fetch("/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId,
        loanAmount: Math.round(loanAmount * 100) / 100,
        spotPriceUsed: spotPrice,
        lvrPercent,
        interestRate,
        interestAmount,
        periodDays,
        paymentMethod,
        items,
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error?.formErrors?.[0] ?? data.error ?? "Failed to create loan.");
      return;
    }
    router.push(`/loans/${data.id}?created=1`);
  }

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">New Pawn Loan</h1>
        <span className="text-xs text-zinc-400 bg-zinc-100 px-2 py-1 rounded">Loan type: PAWN (fixed)</span>
      </div>

      {/* Lawyer compliance banners */}
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="pt-4 text-sm text-amber-800 space-y-1">
          <p className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <strong>Legal Note:</strong> Interest rates below must be confirmed by lawyer against the prescribed maximum under the Second-hand Dealers and Pawnbrokers Regulation 2004 (Qld).
          </p>
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Customer selection */}
        <Card>
          <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
          <CardContent>
            {customerId && customerName ? (
              <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-md px-4 py-3">
                <div>
                  <div className="font-medium text-green-800">{customerName}</div>
                  <div className="text-xs text-green-600">Customer selected</div>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => { setCustomerId(""); setCustomerName(""); }}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Input
                  placeholder="Search by name, phone, or ID number..."
                  value={customerSearch}
                  onChange={(e) => searchCustomers(e.target.value)}
                />
                {searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 bg-white border border-zinc-200 rounded-md shadow-lg z-10 mt-1">
                    {searchResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="w-full text-left px-4 py-2 hover:bg-zinc-50 text-sm"
                        onClick={() => { setCustomerId(c.id); setCustomerName(c.fullName); setSearchResults([]); setCustomerSearch(""); }}
                      >
                        <span className="font-medium">{c.fullName}</span>
                        <span className="text-zinc-400 ml-2">{c.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-2 text-sm text-zinc-500">
                  New customer?{" "}
                  <a href="/customers/new" className="text-amber-600 hover:underline">Register first</a>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Spot price */}
        <Card>
          <CardHeader><CardTitle className="text-base">Gold Spot Price (AUD/troy oz)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {spotSource === "fallback" && (
              <p className="text-sm text-red-600 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Spot price could not be fetched automatically. Enter manually.
              </p>
            )}
            <div className="flex items-center gap-3">
              <Input
                type="number"
                step="0.01"
                value={spotPrice || ""}
                onChange={(e) => { setSpotPrice(parseFloat(e.target.value)); setSpotSource("manual"); }}
                placeholder="e.g. 3850.00"
                className="max-w-xs"
                required
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetch("/api/spot-price").then(r=>r.json()).then(d => { if(d.price>0){setSpotPrice(d.price);setSpotSource(d.source);}})}
              >
                <RefreshCw className="h-3 w-3 mr-1" /> Refresh
              </Button>
              {spotSource !== "manual" && spotPrice > 0 && (
                <span className="text-xs text-green-600">Auto-fetched</span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Items */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Items to be Pawned</CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={() => setItems((p) => [...p, emptyItem()])}>
                <Plus className="h-3 w-3 mr-1" /> Add Item
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {items.map((item, i) => (
              <div key={i} className="border border-zinc-200 rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-700">Item {i + 1}</span>
                  {items.length > 1 && (
                    <Button type="button" size="icon" variant="ghost" onClick={() => setItems((p) => p.filter((_, idx) => idx !== i))}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs">Description *</Label>
                    <Input value={item.description} onChange={(e) => setItemField(i, "description", e.target.value)} placeholder="e.g. 9x7 NECKLACES 2x EARRING" required />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Carat (karat) *</Label>
                    <select
                      value={item.carat}
                      onChange={(e) => setItemField(i, "carat", Number(e.target.value))}
                      className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                    >
                      {[9, 10, 14, 18, 21, 22, 24].map((c) => <option key={c} value={c}>{c}ct</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Weight (grams) *</Label>
                    <Input type="number" step="0.001" value={item.weightGrams || ""} onChange={(e) => setItemField(i, "weightGrams", parseFloat(e.target.value))} placeholder="0.000" required />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Brand / Model</Label>
                    <Input value={item.brand} onChange={(e) => setItemField(i, "brand", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Serial Number</Label>
                    <Input value={item.serial} onChange={(e) => setItemField(i, "serial", e.target.value)} />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">Engravings / Inscriptions / Unique Marks</Label>
                    <Input value={item.engravings} onChange={(e) => setItemField(i, "engravings", e.target.value)} placeholder="N/A if none" />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Loan terms */}
        <Card>
          <CardHeader><CardTitle className="text-base">Loan Terms</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">LVR % <span className="text-zinc-400">(editable; max {maxLvr}%)</span></Label>
                <Input type="number" min={1} max={maxLvr} value={lvrPercent} onChange={(e) => setLvrPercent(Number(e.target.value))} />
                {lvrPercent > maxLvr && (
                  <p className="text-red-600 text-xs">⚠ LVR exceeds maximum {maxLvr}%.</p>
                )}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Repayment Period *</Label>
                <select
                  value={periodDays}
                  onChange={(e) => setPeriodDays(Number(e.target.value) as PeriodDays)}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  {PERIOD_OPTIONS.map((p) => <option key={p} value={p}>{p} days</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Payment Method *</Label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as "CASH" | "EFT")}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="CASH">Cash (loans under $10,000)</option>
                  <option value="EFT">EFT (all loans; required for $10,000+)</option>
                </select>
                {paymentMethod === "CASH" && loanAmount >= 10000 && (
                  <p className="text-red-600 text-xs">⚠ Loans of $10,000+ must be paid via EFT per SOP.</p>
                )}
              </div>
            </div>

            {/* Per-item payout breakdown */}
            {itemBreakdown.some((b) => b) && (
              <div className="border border-zinc-200 rounded-lg p-4 mt-4 bg-zinc-50">
                <div className="text-xs text-zinc-500 mb-2">PAYOUT BREAKDOWN (admin-managed per-gram rates)</div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-zinc-400 border-b">
                      <th className="pb-1">Item</th>
                      <th className="pb-1">Carat</th>
                      <th className="pb-1">Weight</th>
                      <th className="pb-1">Rate/g</th>
                      <th className="pb-1">Gross (rate × g)</th>
                      <th className="pb-1">@ {lvrPercent}% LVR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, i) => {
                      const b = itemBreakdown[i];
                      return (
                        <tr key={i} className="border-b last:border-0">
                          <td className="py-1">{i + 1}</td>
                          <td className="py-1">{it.carat}ct</td>
                          <td className="py-1">{it.weightGrams || 0}g</td>
                          <td className="py-1">{b ? formatCurrency(b.ratePerGram) : "—"}</td>
                          <td className="py-1">{b ? formatCurrency(b.grossValue) : "—"}</td>
                          <td className="py-1 font-medium">{b ? formatCurrency(b.payout) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Live calculation summary */}
            {loanAmount > 0 && (
              <div className="bg-zinc-900 rounded-lg p-4 text-white mt-4">
                <div className="text-xs text-zinc-400 mb-3">LOAN SUMMARY</div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-zinc-400 text-xs">Total Weight</div>
                    <div className="font-medium">{totalWeight.toFixed(3)}g</div>
                  </div>
                  <div>
                    <div className="text-zinc-400 text-xs">Spot Price</div>
                    <div className="font-medium">{formatCurrency(spotPrice)}/oz</div>
                  </div>
                  <div>
                    <div className="text-zinc-400 text-xs">LVR</div>
                    <div className="font-medium">{lvrPercent}%</div>
                  </div>
                  <div>
                    <div className="text-zinc-400 text-xs">Loan Amount</div>
                    <div className="font-bold text-amber-400 text-lg">{formatCurrency(loanAmount)}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400 text-xs">Interest Rate ({periodDays}d)</div>
                    <div className="font-medium">{(interestRate * 100).toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-zinc-400 text-xs">Interest Amount</div>
                    <div className="font-medium text-amber-300">{formatCurrency(interestAmount)}</div>
                  </div>
                </div>
                <div className="border-t border-zinc-700 mt-3 pt-3 text-xs text-zinc-400">
                  Redemption period: 90 days. Loan value = Σ (payout rate per gram × weight) × {lvrPercent}% LVR.
                  Per-gram rates are set per carat in Admin → Gold Purity Live Payout Rate.
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {error && <p className="text-red-600 text-sm">{error}</p>}
        <div className="flex gap-3">
          <Button type="submit" variant="gold" disabled={loading || loanAmount < 200}>
            {loading ? "Creating Loan..." : "Create Loan & Generate Documents"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}

export default function NewLoanPage() {
  return (
    <Suspense>
      <NewLoanForm />
    </Suspense>
  );
}
