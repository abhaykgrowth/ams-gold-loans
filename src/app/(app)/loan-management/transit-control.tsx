"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Advances an ACQUIRED loan through the melt / transit pipeline:
 *   PENDING -> SENT -> SOLD
 * "Melt" = the item is being sold to a different entity at live scrap rate.
 * Managers/admins step it forward; an optional consignment note can be
 * recorded when sending for processing.
 */
const FLOW: Record<string, { next: string | null; label: string }> = {
  PENDING: { next: "SENT", label: "Send for processing" },
  SENT: { next: "SOLD", label: "Mark as sold" },
  SOLD: { next: null, label: "" },
};

const BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  SENT: "bg-sky-100 text-sky-800",
  SOLD: "bg-emerald-100 text-emerald-800",
};

export function TransitControl({
  loanId,
  status,
  consignmentNote,
}: {
  loanId: string;
  status: string;
  consignmentNote?: string | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState(consignmentNote ?? "");

  const current = status || "PENDING";
  const step = FLOW[current] ?? FLOW.PENDING;

  async function advance() {
    if (!step.next) return;
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loanId}/transit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transitStatus: step.next,
        ...(step.next === "SENT" && note ? { consignmentNote: note } : {}),
      }),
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
      <span
        className={`self-start rounded px-2 py-0.5 font-medium ${
          BADGE[current] ?? "bg-zinc-100 text-zinc-700"
        }`}
      >
        {current}
      </span>

      {current === "PENDING" && (
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Consignment note (optional)"
          className="w-44 rounded border border-zinc-300 px-1.5 py-0.5 text-[11px]"
        />
      )}

      {current === "SENT" && note && (
        <span className="text-[10px] text-zinc-500">Note: {note}</span>
      )}

      {step.next && (
        <button
          disabled={loading}
          onClick={advance}
          className="self-start rounded border border-amber-300 px-2 py-0.5 text-amber-700 hover:bg-amber-50 disabled:opacity-50"
        >
          {loading ? "…" : step.label}
        </button>
      )}

      {error && <span className="text-[10px] text-red-600">{error}</span>}
    </div>
  );
}
