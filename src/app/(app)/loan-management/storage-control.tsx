"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/utils";

/**
 * Shows the CALCULATED storage fee (higher of 1% or $10/day) and lets a
 * manager/admin toggle whether it is APPLIED. Calculated-but-not-applied
 * is the default per client rule.
 */
export function StorageControl({
  loanId,
  calculated,
  applied,
}: {
  loanId: string;
  calculated: number;
  applied: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function toggle(apply: boolean) {
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loanId}/storage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apply }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Failed");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1 text-xs">
      <span className={applied ? "font-medium text-zinc-800" : "text-zinc-500"}>
        {formatCurrency(calculated)}{" "}
        {applied ? (
          <span className="text-emerald-700">(applied)</span>
        ) : (
          <span className="text-zinc-400">(not applied)</span>
        )}
      </span>
      <button
        disabled={loading}
        onClick={() => toggle(!applied)}
        className={`self-start rounded border px-2 py-0.5 ${
          applied
            ? "border-zinc-300 text-zinc-600 hover:bg-zinc-50"
            : "border-amber-300 text-amber-700 hover:bg-amber-50"
        }`}
      >
        {loading ? "…" : applied ? "Remove fee" : "Apply fee"}
      </button>
      {error && <span className="text-[10px] text-red-600">{error}</span>}
    </div>
  );
}
