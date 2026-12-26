"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoneyShort, type CurrencyCode } from "@/lib/payment-tiers";

type Method = "upi" | "bank" | "cash" | "card" | "paypal";

interface Props {
  appointmentId: string;
  amount: number;
  currency?: CurrencyCode;
}

export function MarkPaidButton({ appointmentId, amount, currency = "INR" }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [method, setMethod] = useState<Method>(currency === "USD" ? "paypal" : "upi");
  const [msg, setMsg] = useState("");
  const label = formatMoneyShort(amount, currency);

  async function handleMarkPaid() {
    if (!confirm(`Mark payment of ${label} (${method.toUpperCase()}) as Paid? This will generate and send the official Paid Receipt PDF.`)) return;
    setLoading(true);
    setMsg("");
    try {
      const res = await fetch(`/api/staff/appointments/${appointmentId}/mark-paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setMsg(data.summary || `Marked Paid (${label}).`);
        router.refresh();
      } else {
        setMsg(data.error || "Failed to mark as paid.");
      }
    } catch {
      setMsg("Network error.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1">
      <div className="inline-flex flex-wrap items-center gap-1">
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as Method)}
          disabled={loading}
          aria-label="Payment method"
          className="rounded-lg border border-p-border bg-white px-2 py-1 text-[11px] font-medium text-p-text"
        >
          {currency === "USD" ? (
            <>
              <option value="paypal">PayPal</option>
              <option value="bank">Wire / Bank</option>
              <option value="card">Card</option>
            </>
          ) : (
            <>
              <option value="upi">UPI</option>
              <option value="bank">HDFC Bank</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
            </>
          )}
        </select>
        <button
          type="button"
          onClick={handleMarkPaid}
          disabled={loading}
          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
        >
          {loading ? "Saving…" : `Mark Paid (${label})`}
        </button>
      </div>
      {msg && <p role="status" className="text-[11px] text-p-muted">{msg}</p>}
    </div>
  );
}
