"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const OPTIONS: Record<string, { value: string; label: string }[]> = {
  ACTIVE: [
    { value: "DEFAULT", label: "Mark Default" },
    { value: "EXPIRED", label: "Mark Expired" },
  ],
  DEFAULT: [
    { value: "ACTIVE", label: "Back to Current" },
    { value: "EXPIRED", label: "Mark Expired" },
  ],
  EXPIRED: [{ value: "DEFAULT", label: "Back to Default" }],
};

export function StatusControl({ loanId, status }: { loanId: string; status: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const opts = OPTIONS[status] ?? [];

  if (opts.length === 0) {
    return <span className="text-xs text-zinc-400">—</span>;
  }

  async function change(next: string) {
    if (!next) return;
    setLoading(true);
    setError("");
    const res = await fetch(`/api/loans/${loanId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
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
    <div className="flex flex-col gap-1">
      <select
        disabled={loading}
        defaultValue=""
        onChange={(e) => change(e.target.value)}
        className="h-8 rounded border border-zinc-300 bg-white px-2 text-xs"
      >
        <option value="" disabled>
          {loading ? "Saving…" : "Update status…"}
        </option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <span className="text-[10px] text-red-600">{error}</span>}
    </div>
  );
}
