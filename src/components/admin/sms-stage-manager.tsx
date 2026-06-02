"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { SmsStageConfig } from "@/lib/sms";

const PREVIEW = {
  pledgeNumber: 5372,
  branch: "Brisbane Gold Company",
  phone: "(07) 3123 6677",
  date: "8th March",
};

function preview(template: string) {
  return template
    .replaceAll("{loan}", String(PREVIEW.pledgeNumber))
    .replaceAll("{branch}", PREVIEW.branch)
    .replaceAll("{phone}", PREVIEW.phone)
    .replaceAll("{date}", PREVIEW.date);
}

function offsetLabel(d: number) {
  if (d === 0) return "on due date";
  return d < 0 ? `${-d} days before due` : `${d} days after due`;
}

export function SmsStageManager({ initialStages }: { initialStages: SmsStageConfig[] }) {
  const [stages, setStages] = useState(initialStages);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  function update(i: number, patch: Partial<SmsStageConfig>) {
    setStages((s) => s.map((st, idx) => (idx === i ? { ...st, ...patch } : st)));
  }

  async function save() {
    setSaving(true);
    setMsg("");
    const res = await fetch("/api/sms-stages", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stages: stages.map((s) => ({
          key: s.key,
          offsetDays: s.offsetDays,
          enabled: s.enabled,
          template: s.template,
        })),
      }),
    });
    setSaving(false);
    setMsg(res.ok ? "Saved." : "Save failed — check values.");
    if (res.ok) {
      const data = await res.json();
      setStages(data);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Customer SMS Reminders — 5-Stage Escalation</CardTitle>
        <p className="text-xs text-zinc-500">
          All stages fire relative to the loan&apos;s repay-or-extend due date (negative = before,
          positive = after). Placeholders: <code>{"{loan}"}</code> <code>{"{branch}"}</code>{" "}
          <code>{"{phone}"}</code> <code>{"{date}"}</code>.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {stages.map((s, i) => (
          <div key={s.key} className="border border-zinc-200 rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="font-medium text-sm text-zinc-800">{s.label}</div>
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-1">
                  <span className="text-zinc-500">Offset (days)</span>
                  <input
                    type="number"
                    value={s.offsetDays}
                    onChange={(e) => update(i, { offsetDays: parseInt(e.target.value || "0", 10) })}
                    className="h-8 w-20 rounded border border-zinc-300 px-2"
                  />
                  <span className="text-xs text-zinc-400">{offsetLabel(s.offsetDays)}</span>
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    onChange={(e) => update(i, { enabled: e.target.checked })}
                  />
                  <span className="text-zinc-500">Enabled</span>
                </label>
              </div>
            </div>
            <textarea
              value={s.template}
              onChange={(e) => update(i, { template: e.target.value })}
              rows={2}
              className="w-full rounded border border-zinc-300 px-2 py-1 text-sm"
            />
            <p className="text-xs text-zinc-500">
              Preview: <span className="italic">{preview(s.template)}</span>
            </p>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={saving} variant="gold">
            {saving ? "Saving…" : "Save SMS Settings"}
          </Button>
          {msg && <span className="text-sm text-zinc-600">{msg}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
