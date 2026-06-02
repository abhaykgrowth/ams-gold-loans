"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Tier = { minAmount: number; rate7: number; rate14: number; rate30: number; rate60: number; rate90: number; rate365: number };
type Rate = { carat: number; purityPercent: number; ratePerGram: number };

export function RateManager({
  initialTiers,
  initialRates,
  initialDefaultLvr,
  initialMaxLvr,
}: {
  initialTiers: Tier[];
  initialRates: Rate[];
  initialDefaultLvr: number;
  initialMaxLvr: number;
}) {
  const [tiers, setTiers] = useState<Tier[]>(initialTiers);
  const [rates, setRates] = useState<Rate[]>(initialRates);
  const [defaultLvr, setDefaultLvr] = useState(String(initialDefaultLvr));
  const [maxLvr, setMaxLvr] = useState(String(initialMaxLvr));
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(url: string, body: object, label: string) {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error ? JSON.stringify(e.error) : `HTTP ${res.status}`);
      }
      setMsg(`${label} saved`);
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  const pct = (v: number) => (v * 100).toFixed(2);
  const fromPct = (s: string) => parseFloat(s) / 100;

  function updTier(i: number, key: keyof Tier, val: number) {
    setTiers((t) => t.map((row, idx) => (idx === i ? { ...row, [key]: val } : row)));
  }
  function updRate(i: number, key: keyof Rate, val: number) {
    setRates((r) => r.map((row, idx) => (idx === i ? { ...row, [key]: val } : row)));
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="text-sm px-3 py-2 rounded bg-zinc-100 text-zinc-800">{msg}</div>
      )}

      {/* Interest Rate Structure */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Interest Rate Structure</CardTitle>
          <Button
            size="sm"
            disabled={saving}
            onClick={() => save("/api/interest-tiers", { tiers }, "Interest tiers")}
          >
            Save tiers
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-zinc-500 mb-3">
            Rate applied to the loan amount for each repayment period. Entered as a percentage.
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Loan amount from (A$)</th>
                <th className="pb-2">7 days %</th>
                <th className="pb-2">14 days %</th>
                <th className="pb-2">30 days %</th>
                <th className="pb-2">60 days %</th>
                <th className="pb-2">90 days %</th>
                <th className="pb-2">365 days %</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-1 pr-2">
                    <Input
                      type="number"
                      className="h-8 w-28"
                      value={t.minAmount}
                      onChange={(e) => updTier(i, "minAmount", parseInt(e.target.value || "0"))}
                    />
                  </td>
                  {(["rate7", "rate14", "rate30", "rate60", "rate90", "rate365"] as const).map((k) => (
                    <td key={k} className="py-1 pr-2">
                      <Input
                        type="number"
                        step="0.01"
                        className="h-8 w-20"
                        value={pct(t[k])}
                        onChange={(e) => updTier(i, k, fromPct(e.target.value || "0"))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Gold Purity Live Payout Rate */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Gold Purity Live Payout Rate</CardTitle>
          <Button
            size="sm"
            disabled={saving}
            onClick={() => save("/api/payout-rates", { rates }, "Payout rates")}
          >
            Save rates
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-zinc-500 mb-3">
            Payout per gram by carat. The loan value is rate/gram × weight(g) × LVR%.
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Carat</th>
                <th className="pb-2">Purity %</th>
                <th className="pb-2">Rate per gram (A$)</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-1 pr-2">
                    <Input
                      type="number"
                      className="h-8 w-20"
                      value={r.carat}
                      onChange={(e) => updRate(i, "carat", parseInt(e.target.value || "0"))}
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <Input
                      type="number"
                      step="0.01"
                      className="h-8 w-24"
                      value={r.purityPercent}
                      onChange={(e) => updRate(i, "purityPercent", parseFloat(e.target.value || "0"))}
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <Input
                      type="number"
                      step="0.01"
                      className="h-8 w-28"
                      value={r.ratePerGram}
                      onChange={(e) => updRate(i, "ratePerGram", parseFloat(e.target.value || "0"))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* LVR settings */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Loan-to-Value Ratio (LVR)</CardTitle>
          <Button
            size="sm"
            disabled={saving}
            onClick={() =>
              save(
                "/api/settings",
                { settings: [
                  { key: "defaultLvr", value: defaultLvr },
                  { key: "maxLvr", value: maxLvr },
                ] },
                "LVR settings"
              )
            }
          >
            Save LVR
          </Button>
        </CardHeader>
        <CardContent className="flex gap-6">
          <div>
            <label className="text-xs text-zinc-500 block mb-1">Default LVR %</label>
            <Input
              type="number"
              className="h-8 w-24"
              value={defaultLvr}
              onChange={(e) => setDefaultLvr(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 block mb-1">Maximum LVR %</label>
            <Input
              type="number"
              className="h-8 w-24"
              value={maxLvr}
              onChange={(e) => setMaxLvr(e.target.value)}
            />
            <p className="text-xs text-zinc-400 mt-1">Staff may raise LVR up to this max per loan.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
