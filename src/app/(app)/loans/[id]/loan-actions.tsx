"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

interface LoanActionsProps {
  loan: {
    id: string;
    status: string;
    loanAmount: any;
    interestAmount: any;
    items: { id: string; description: string }[];
  };
  role: string;
}

export function LoanActions({ loan, role }: LoanActionsProps) {
  const router = useRouter();
  const [redeemAmount, setRedeemAmount] = useState("");
  const [redeemMethod, setRedeemMethod] = useState<"CASH" | "EFT">("CASH");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"CASH" | "EFT">("CASH");
  const [salePrice, setSalePrice] = useState("");
  const [actualCarat, setActualCarat] = useState("");
  const [actualWeight, setActualWeight] = useState("");
  const [selectedItem, setSelectedItem] = useState(loan.items[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canRedeem = ["ACTIVE", "DEFAULT", "EXPIRED"].includes(loan.status);
  const canPayInterest = ["ACTIVE", "DEFAULT", "EXPIRED"].includes(loan.status);
  const canAcquire = ["EXPIRED", "DEFAULT"].includes(loan.status) && ["MANAGER", "ADMIN"].includes(role);

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loan.id}/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: parseFloat(redeemAmount), method: redeemMethod }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error ?? "Failed");
    router.refresh();
  }

  async function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loan.id}/payment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: parseFloat(payAmount), method: payMethod }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error?.formErrors?.[0] ?? data.error ?? "Failed");
    router.refresh();
  }

  async function handleAcquire(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loan.id}/acquire`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        salePrice: parseFloat(salePrice),
        actualCarat: parseFloat(actualCarat),
        actualWeightGrams: parseFloat(actualWeight),
        itemId: selectedItem,
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error ?? "Failed");
    router.refresh();
  }

  if (!canRedeem && !canAcquire && !canPayInterest) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {canRedeem && (
        <Card className="border-green-200">
          <CardHeader><CardTitle className="text-base text-green-800">Redeem Loan</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleRedeem} className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Amount Received *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={redeemAmount}
                  onChange={(e) => setRedeemAmount(e.target.value)}
                  placeholder={formatCurrency(Number(loan.loanAmount) + Number(loan.interestAmount))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Payment Method *</Label>
                <select
                  value={redeemMethod}
                  onChange={(e) => setRedeemMethod(e.target.value as "CASH" | "EFT")}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="CASH">Cash</option>
                  <option value="EFT">EFT</option>
                </select>
              </div>
              {error && <p className="text-red-600 text-xs">{error}</p>}
              <Button type="submit" size="sm" className="bg-green-600 hover:bg-green-700 text-white" disabled={loading}>
                {loading ? "Processing..." : "Confirm Redemption"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {canPayInterest && (
        <Card className="border-amber-200">
          <CardHeader><CardTitle className="text-base text-amber-800">Pay Interest / Extend</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handlePayment} className="space-y-3">
              <p className="text-xs text-zinc-500">
                Records an interest payment, opens the next period, and extends the expiry. Brings a defaulted/expired loan back to ACTIVE.
              </p>
              <div className="space-y-1">
                <Label className="text-xs">Amount Received *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={formatCurrency(Number(loan.interestAmount))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Payment Method *</Label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as "CASH" | "EFT")}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="CASH">Cash</option>
                  <option value="EFT">EFT</option>
                </select>
              </div>
              {error && <p className="text-red-600 text-xs">{error}</p>}
              <Button type="submit" size="sm" className="bg-amber-600 hover:bg-amber-700 text-white" disabled={loading}>
                {loading ? "Processing..." : "Record Interest Payment"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {canAcquire && (
        <Card className="border-red-200">
          <CardHeader><CardTitle className="text-base text-red-800">Acquire (Day 97+)</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleAcquire} className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Item *</Label>
                <select
                  value={selectedItem}
                  onChange={(e) => setSelectedItem(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  {loan.items.map((item) => (
                    <option key={item.id} value={item.id}>{item.description}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Actual Carat (retest)</Label>
                  <Input type="number" step="0.1" value={actualCarat} onChange={(e) => setActualCarat(e.target.value)} placeholder="e.g. 21.5" required />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Actual Weight (g)</Label>
                  <Input type="number" step="0.001" value={actualWeight} onChange={(e) => setActualWeight(e.target.value)} required />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">GK Gold Sale Price (AUD) *</Label>
                <Input type="number" step="0.01" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} required />
              </div>
              {error && <p className="text-red-600 text-xs">{error}</p>}
              <Button type="submit" size="sm" variant="destructive" disabled={loading}>
                {loading ? "Processing..." : "Confirm Acquisition"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
