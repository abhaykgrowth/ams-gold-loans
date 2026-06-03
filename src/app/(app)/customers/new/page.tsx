"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";

const ID_TYPES = ["DRIVERS_LICENCE", "PASSPORT", "PROOF_OF_AGE_CARD", "MEDICARE"];

export default function NewCustomerPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "", address: "", phone: "", dob: "",
    idType: "DRIVERS_LICENCE", idNumber: "", idExpiry: "",
  });
  const [sobrietyOk, setSobrietyOk] = useState(false);
  const [stolenOk, setStolenOk] = useState(false);
  const [stolenNote, setStolenNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sobrietyOk) return setError("You must confirm the customer is sober.");
    if (!stolenOk) return setError("You must assess items for stolen property.");
    setLoading(true);
    setError("");
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error?.formErrors?.[0] ?? data.error ?? "Failed to create customer.");
      return;
    }
    router.push(`/loans/new?customerId=${data.id}`);
  }

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-2xl font-bold text-zinc-900 mb-6">New Customer (KYC)</h1>

      {/* SOP compliance checks */}
      <Card className="mb-6 border-amber-200 bg-amber-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-amber-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Mandatory Pre-Service Checks (SOP Steps 1–2)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={sobrietyOk}
              onChange={(e) => setSobrietyOk(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span className="text-sm text-amber-900">
              I confirm the customer is <strong>17 years or older</strong> and is <strong>not visibly under the influence</strong> of alcohol or drugs. (s69 Act — refusing service if not met.)
            </span>
          </label>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={stolenOk}
              onChange={(e) => setStolenOk(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span className="text-sm text-amber-900">
              I have assessed items for signs of <strong>theft or suspicious origin</strong>. Items appear legitimately owned. (s71 Act — advise police if suspected stolen.)
            </span>
          </label>
          <div>
            <Label className="text-xs text-amber-800">Notes (required if any concerns)</Label>
            <Input
              value={stolenNote}
              onChange={(e) => setStolenNote(e.target.value)}
              placeholder="e.g. Customer provided proof of purchase"
              className="mt-1 bg-white border-amber-200 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer Information (s70 Act)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="fullName">Full Name *</Label>
                <Input id="fullName" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} required />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="address">Address *</Label>
                <Input id="address" value={form.address} onChange={(e) => set("address", e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dob">Date of Birth * <span className="text-zinc-400 font-normal text-xs">(must be 17+)</span></Label>
                <Input id="dob" type="date" value={form.dob} onChange={(e) => set("dob", e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="idType">ID Type *</Label>
                <select
                  id="idType"
                  value={form.idType}
                  onChange={(e) => set("idType", e.target.value)}
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm"
                >
                  {ID_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="idNumber">ID Number *</Label>
                <Input id="idNumber" value={form.idNumber} onChange={(e) => set("idNumber", e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="idExpiry">ID Expiry *</Label>
                <Input id="idExpiry" type="date" value={form.idExpiry} onChange={(e) => set("idExpiry", e.target.value)} required />
              </div>
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <div className="flex gap-3 pt-2">
              <Button type="submit" variant="gold" disabled={loading}>
                {loading ? "Saving..." : "Save & Continue to Loan"}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
