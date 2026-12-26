"use client";
import { useEffect, useMemo, useState } from "react";
import { Building2, CalendarCheck, Check, CheckCircle2, Copy, Globe2, MessageCircle, Video, X } from "lucide-react";
import {
  CONSULT_TIERS,
  CONSULT_TYPE_LIST,
  PAYPAL_QR_PUBLIC_PATH,
  UPI_QR_PUBLIC_PATH,
  type ClinicBankDetails,
  type ConsultType,
  type CurrencyCode,
} from "@/lib/payment-tiers";

type Opt = { group: string; items: string[] };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void } } }

const field = "mt-1.5 min-h-12 w-full rounded-xl border border-forest/25 bg-white px-4 text-base text-ink focus:border-forest";

function loadRazorpay() {
  return new Promise<boolean>((res) => {
    if (window.Razorpay) return res(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res(true); s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

function formatSlotTime(t: string) {
  return new Date(`2000-01-01T${t}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

function formatDateLabel(dateStr: string) {
  return new Date(`${dateStr}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

type BookingDone = {
  ref: string;
  date: string;
  time: string;
  service: string;
  consultType: ConsultType;
  consultTypeLabel: string;
  isInPerson: boolean;
  currency: CurrencyCode;
  feeDisplay: string;
  feeNotice?: boolean;
  bankDetails?: ClinicBankDetails | null;
  upiId?: string | null;
  paypalUrl?: string | null;
  qrImageUrl: string;
};

function CopyBtn({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      aria-label={`Copy ${label}`}
      className="inline-flex items-center gap-1 rounded-md border border-forest/20 bg-white px-2 py-0.5 text-[11px] font-medium text-forest hover:bg-ivory"
    >
      {copied ? <Check className="size-3 text-emerald-700" aria-hidden /> : <Copy className="size-3" aria-hidden />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

function PaymentInstructionsCard({
  done,
  whatsappNumber,
  compact = false,
}: {
  done: BookingDone;
  whatsappNumber: string;
  compact?: boolean;
}) {
  const isUsd = done.currency === "USD";
  const waText = encodeURIComponent(
    `Hello Dr. Sharmistha Bhattacharyya's Clinic, I have booked ${done.consultTypeLabel} (Ref: ${done.ref}, Fee: ${done.feeDisplay}) and am sharing my payment confirmation.`,
  );
  const waDigits = whatsappNumber.replace(/\D+/g, "");
  const waConfirmHref = `https://wa.me/${waDigits}?text=${waText}`;

  return (
    <div className="rounded-xl border border-gold/45 bg-ivory p-4 text-sm text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/30 pb-2.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone">
            {isUsd ? "Pay via PayPal" : "Pay via UPI or HDFC Bank"}
          </p>
          <p className="text-base font-bold text-forest">
            Consultation fee: {done.feeDisplay}
          </p>
        </div>
        <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
          Payment Pending
        </span>
      </div>

      <div className={`mt-3 grid gap-4 ${compact ? "sm:grid-cols-[1fr_140px]" : "sm:grid-cols-[1fr_180px]"} items-start`}>
        <div className="space-y-2.5">
          {isUsd ? (
            <>
              <p className="text-xs leading-relaxed text-stone">
                Scan the PayPal QR code using the PayPal app or camera. Include booking reference{" "}
                <strong className="text-forest">{done.ref}</strong> in the payment note.
              </p>
              {done.paypalUrl && (
                <a
                  href={done.paypalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-forest px-4 text-xs font-semibold text-ivory hover:bg-forest/90"
                >
                  Open PayPal Link →
                </a>
              )}
            </>
          ) : (
            <>
              {done.bankDetails && (
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-stone">Account Name</dt>
                    <dd className="font-semibold text-forest text-right">{done.bankDetails.holder}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-stone">Bank</dt>
                    <dd className="font-semibold text-forest">{done.bankDetails.bankName}</dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="text-stone">Account No.</dt>
                    <dd className="flex items-center gap-1.5 font-mono font-semibold text-forest">
                      <span>{done.bankDetails.accountNo}</span>
                      <CopyBtn value={done.bankDetails.accountNo} label="account number" />
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="text-stone">IFSC Code</dt>
                    <dd className="flex items-center gap-1.5 font-mono font-semibold text-forest">
                      <span>{done.bankDetails.ifsc}</span>
                      <CopyBtn value={done.bankDetails.ifsc} label="IFSC code" />
                    </dd>
                  </div>
                </dl>
              )}
              {done.upiId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest/15 bg-white px-2.5 py-2 text-xs">
                  <span className="text-stone">UPI ID</span>
                  <span className="flex items-center gap-1.5 font-mono font-semibold text-forest">
                    <span>{done.upiId}</span>
                    <CopyBtn value={done.upiId} label="UPI ID" />
                  </span>
                </div>
              )}
            </>
          )}

          <p className="text-[11px] leading-relaxed text-stone">
            After payment, please share the screenshot on WhatsApp ({whatsappNumber}) so our desk can confirm and send your official Paid Receipt PDF.
          </p>
          <a
            href={waConfirmHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <MessageCircle className="size-3.5" aria-hidden />
            Share payment screenshot
          </a>
        </div>

        <div className="mx-auto flex flex-col items-center rounded-xl border border-forest/15 bg-white p-2.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={done.qrImageUrl}
            alt={isUsd ? "PayPal QR code for Dr. Sharmistha Bhattacharyya" : "UPI QR code for Dr. Sharmistha Bhattacharyya"}
            className={isUsd ? "size-32 rounded-lg object-contain" : "w-32 rounded-lg object-contain"}
          />
          <p className="mt-1.5 text-center text-[11px] font-semibold text-forest">
            {isUsd ? "Scan with PayPal" : "Scan with any UPI app"}
          </p>
          <p className="text-[10px] text-stone">{done.feeDisplay}</p>
        </div>
      </div>
    </div>
  );
}

const TIER_ICONS: Record<ConsultType, typeof Video> = {
  video: Video,
  in_person: Building2,
  international: Globe2,
};

export function BookingForm({
  options,
  defaultService = "",
  defaultConsultType = "video",
  onlinePaymentEnabled = false,
  bankDetails,
  upiId,
  paypalUrl,
  whatsappHref = "https://wa.me/917838756141",
  whatsappNumber = "+91 78387 56141",
}: {
  options: Opt[];
  defaultService?: string;
  defaultConsultType?: ConsultType;
  onlinePaymentEnabled?: boolean;
  bankDetails: ClinicBankDetails;
  upiId: string;
  paypalUrl?: string | null;
  whatsappHref?: string;
  whatsappNumber?: string;
}) {
  const today = useMemo(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), []);
  const [f, setF] = useState({
    name: "",
    phone: "",
    email: "",
    service: defaultService,
    consultType: defaultConsultType,
    date: "",
    time: "",
    message: "",
    website_hp: "",
  });
  const [slots, setSlots] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<BookingDone | null>(null);
  const [showFeePopup, setShowFeePopup] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const tier = CONSULT_TIERS[f.consultType];
  const usesRazorpay = onlinePaymentEnabled && tier.currency === "INR";

  const refreshSlots = (date: string) => {
    if (!date) return;
    setSlots(null);
    fetch(`/api/slots?date=${date}`)
      .then((r) => r.json())
      .then((d) => setSlots(d.slots ?? []))
      .catch(() => setSlots([]));
  };

  useEffect(() => {
    if (!f.date) return;
    setF((p) => ({ ...p, time: "" }));
    refreshSlots(f.date);
  }, [f.date]);

  useEffect(() => {
    if (!showFeePopup) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowFeePopup(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showFeePopup]);

  const isSunday = useMemo(
    () => Boolean(f.date) && new Date(`${f.date}T12:00:00+05:30`).getUTCDay() === 0,
    [f.date],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    let waitForGateway = false;
    try {
      const q = new URLSearchParams(location.search);
      const attribution: Record<string, string> = { landing_page: location.href, referrer: document.referrer, captured_at: new Date().toISOString() };
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((k) => q.get(k) && (attribution[k] = q.get(k)!));
      const r = await fetch("/api/booking/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, attribution }) });
      const o = await r.json();
      if (!o.ok) {
        if (r.status === 409) {
          setF((p) => ({ ...p, time: "" }));
          refreshSlots(f.date);
        }
        throw new Error(o.error || "Could not complete booking.");
      }

      const isUsd = (o.currency ?? tier.currency) === "USD";
      const bookedInfo: BookingDone = {
        ref: o.bookingRef,
        date: f.date,
        time: f.time,
        service: f.service,
        consultType: o.consultType ?? f.consultType,
        consultTypeLabel: o.consultTypeLabel ?? tier.label,
        isInPerson: Boolean(o.isInPerson ?? tier.mode === "in_person"),
        currency: isUsd ? "USD" : "INR",
        feeDisplay: o.feeDisplay ?? tier.display,
        feeNotice: Boolean(o.feeNotice || o.direct),
        bankDetails: isUsd ? null : (o.bankDetails ?? bankDetails),
        upiId: isUsd ? null : (o.upiId ?? upiId),
        paypalUrl: isUsd ? (o.paypalUrl ?? paypalUrl ?? null) : null,
        qrImageUrl: o.qrImageUrl ?? (isUsd ? PAYPAL_QR_PUBLIC_PATH : UPI_QR_PUBLIC_PATH),
      };

      if (o.direct) {
        setDone(bookedInfo);
        setShowFeePopup(true);
        return;
      }

      const verify = async (extra: object) => {
        const v = await (await fetch("/api/booking/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingRef: o.bookingRef, ...extra }) })).json();
        if (!v.ok) throw new Error(v.error || "Payment could not be verified. If money was deducted, call us.");
        setDone(bookedInfo);
        if (o.feeNotice) setShowFeePopup(true);
      };
      if (o.demo) return await verify({ demo: true });
      if (!(await loadRazorpay())) throw new Error("Could not load the payment window. Check your connection.");
      waitForGateway = true;
      new window.Razorpay!({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: "Dr. Sharmistha Bhattacharyya",
        description: tier.label, prefill: { name: f.name, email: f.email, contact: f.phone }, theme: { color: "#16263b" },
        handler: (resp: Record<string, string>) => verify(resp).catch((x) => setErr(x.message)).finally(() => setBusy(false)),
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (x) { setErr((x as Error).message); }
    finally { if (!waitForGateway) setBusy(false); }
  }

  return (
    <>
      {done ? (
        <div role="status" className="space-y-5 rounded-2xl border border-forest/20 bg-white p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3">
            <CalendarCheck className="size-6 shrink-0 text-gold-deep" aria-hidden />
            <h2 className="font-display text-3xl text-forest">Your consultation is booked</h2>
          </div>
          <p className="text-stone">
            Booking reference <strong className="text-ink">{done.ref}</strong> ({done.consultTypeLabel}) for{" "}
            <strong className="text-ink">{done.service}</strong> on{" "}
            <strong className="text-ink">{formatDateLabel(done.date)}</strong> at{" "}
            <strong className="text-ink">{formatSlotTime(done.time)} IST</strong>. Your Consultation Slip PDF and confirmation have been sent on WhatsApp and email.
          </p>
          {done.feeNotice && <PaymentInstructionsCard done={done} whatsappNumber={whatsappNumber} />}
          <div className="flex flex-wrap gap-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-forest"
            >
              <MessageCircle size={18} aria-hidden /> Message clinic on WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6 rounded-2xl border border-forest/15 bg-white p-6 shadow-sm md:p-8" noValidate>
          {/* 3-Tier Consultation Type Selector */}
          <fieldset>
            <legend className="text-sm font-semibold text-forest">Choose consultation type</legend>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              {CONSULT_TYPE_LIST.map((opt) => {
                const Icon = TIER_ICONS[opt.key];
                const active = f.consultType === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setF((p) => ({ ...p, consultType: opt.key }))}
                    className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? "border-forest bg-forest text-ivory shadow-md"
                        : "border-forest/20 bg-ivory/60 text-forest hover:border-forest/50 hover:bg-ivory"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Icon className={`size-5 ${active ? "text-gold" : "text-forest/75"}`} aria-hidden />
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          active ? "bg-gold text-forest" : "bg-forest/10 text-forest"
                        }`}
                      >
                        {opt.display}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-semibold leading-snug">{opt.shortLabel}</p>
                    <p className={`mt-1 text-xs leading-snug ${active ? "text-ivory/80" : "text-stone"}`}>
                      {opt.subLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-start gap-3 rounded-xl bg-sage p-4 text-sm text-forest">
            {tier.mode === "in_person" ? (
              <Building2 size={20} className="mt-0.5 shrink-0" aria-hidden />
            ) : tier.currency === "USD" ? (
              <Globe2 size={20} className="mt-0.5 shrink-0" aria-hidden />
            ) : (
              <Video size={20} className="mt-0.5 shrink-0" aria-hidden />
            )}
            <p>
              <strong>{tier.label}</strong> — fee <strong>{tier.display}</strong>.{" "}
              {tier.currency === "USD"
                ? "Reserve your Google Meet slot now; PayPal QR & payment instructions appear instantly after booking and inside your Consultation Slip PDF."
                : usesRazorpay
                  ? "Paid securely online to confirm your slot."
                  : "Reserve your slot now — HDFC Bank details, UPI ID, and scan-to-pay QR appear immediately after booking and inside your Consultation Slip PDF."}
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="block text-sm font-medium">Full name<input className={field} value={f.name} onChange={set("name")} autoComplete="name" required /></label>
            <label className="block text-sm font-medium">Mobile / WhatsApp number<input className={field} placeholder="+91 98765 43210 or +1 779 597 0565" value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" required /></label>
            <label className="block text-sm font-medium">Email (for your confirmation)<input className={field} type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
            <label className="block text-sm font-medium">Procedure of interest
              <select className={field} value={f.service} onChange={set("service")} required>
                <option value="">Choose</option><option>General consultation</option>
                {options.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((i) => <option key={i}>{i}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="block text-sm font-medium">Preferred date<input className={field} type="date" min={today} value={f.date} onChange={set("date")} required /></label>
          </div>
          {f.date && (
            <fieldset>
              <legend className="text-sm font-medium">Available times (IST)</legend>
              {slots === null ? (
                <p className="mt-2 text-sm text-stone">Checking availability...</p>
              ) : slots.length === 0 ? (
                <p className="mt-2 text-sm text-stone">
                  {isSunday
                    ? "The clinic is closed on Sundays. Please pick Monday to Saturday."
                    : "No remaining slots on this date (slots close 30 minutes prior). Please pick another date."}
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {slots.map((t) => (
                    <button type="button" key={t} aria-pressed={f.time === t} onClick={() => setF((p) => ({ ...p, time: t }))}
                      className={`min-h-12 min-w-24 rounded-xl border px-4 text-sm font-medium transition-colors ${f.time === t ? "border-forest bg-forest text-ivory" : "border-forest/25 bg-white text-forest hover:border-forest"}`}>
                      {formatSlotTime(t)}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>
          )}
          <label className="block text-sm font-medium">Your goals or questions (optional)<textarea className={`${field} py-3`} rows={4} value={f.message} onChange={set("message")} maxLength={1000} /></label>
          <input type="text" name="website_hp" value={f.website_hp} onChange={set("website_hp")} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
          {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
          <button className="btn btn-forest w-full disabled:opacity-60 md:w-auto" disabled={busy || !f.time}>
            {busy
              ? "Please wait..."
              : usesRazorpay
                ? `Pay ${tier.display} and confirm`
                : `Book ${tier.shortLabel} (${tier.display})`}
          </button>
          <p className="text-xs text-stone">
            This fee ({tier.display}) is for the consultation only. Surgery fees are never collected online; they are quoted individually in writing after examination.
          </p>
        </form>
      )}

      {/* Confirmation popup showing dynamic fee + HDFC bank details + UPI QR or PayPal QR */}
      {showFeePopup && done && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-fee-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowFeePopup(false)}
        >
          <div
            className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-gold/40 bg-white p-5 shadow-2xl sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowFeePopup(false)}
              aria-label="Close popup"
              className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-stone transition-colors hover:bg-ivory hover:text-forest"
            >
              <X className="size-4" aria-hidden />
            </button>

            <div className="inline-flex size-11 items-center justify-center rounded-full bg-sage text-forest">
              <CheckCircle2 className="size-6 text-p-primary" aria-hidden />
            </div>

            <h2 id="booking-fee-popup-title" className="mt-3 font-display text-2xl font-normal text-forest sm:text-3xl">
              Consultation reserved
            </h2>
            <p className="mt-1 text-sm text-stone">
              <strong className="text-ink">{done.ref}</strong> · {done.consultTypeLabel} · {formatDateLabel(done.date)} at {formatSlotTime(done.time)} IST
            </p>

            <div className="mt-4">
              <PaymentInstructionsCard done={done} whatsappNumber={whatsappNumber} compact />
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFeePopup(false)}
                className="btn btn-forest min-h-11 px-6 text-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
