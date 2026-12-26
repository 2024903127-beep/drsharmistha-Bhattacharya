"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, CheckCircle2, Info, MessageCircle, Video, X } from "lucide-react";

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
  feeNotice?: boolean;
};

export function BookingForm({
  options,
  feeInr,
  defaultService = "",
  onlinePaymentEnabled = false,
  whatsappHref = "https://wa.me/917838756141",
  whatsappNumber = "+91 78387 56141",
}: {
  options: Opt[];
  feeInr: number;
  defaultService?: string;
  onlinePaymentEnabled?: boolean;
  whatsappHref?: string;
  whatsappNumber?: string;
}) {
  const today = useMemo(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), []);
  const [f, setF] = useState({ name: "", phone: "", email: "", service: defaultService, date: "", time: "", message: "", website_hp: "" });
  const [slots, setSlots] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<BookingDone | null>(null);
  const [showFeePopup, setShowFeePopup] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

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

      const bookedInfo: BookingDone = {
        ref: o.bookingRef,
        date: f.date,
        time: f.time,
        service: f.service,
        feeNotice: Boolean(o.feeNotice || o.direct),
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
        description: "Online consultation fee", prefill: { name: f.name, email: f.email, contact: f.phone }, theme: { color: "#16263b" },
        handler: (resp: Record<string, string>) => verify(resp).catch((x) => setErr(x.message)).finally(() => setBusy(false)),
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (x) { setErr((x as Error).message); }
    finally { if (!waitForGateway) setBusy(false); }
  }

  return (
    <>
      {done ? (
        <div role="status" className="rounded-2xl border border-forest/20 bg-white p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3">
            <CalendarCheck className="size-6 shrink-0 text-gold-deep" aria-hidden />
            <h2 className="font-display text-3xl text-forest">Your consultation is booked</h2>
          </div>
          <p className="mt-3 text-stone">
            Booking reference <strong className="text-ink">{done.ref}</strong> for{" "}
            <strong className="text-ink">{done.service}</strong> on{" "}
            <strong className="text-ink">{formatDateLabel(done.date)}</strong> at{" "}
            <strong className="text-ink">{formatSlotTime(done.time)} IST</strong>. We have sent your confirmation on WhatsApp and email.
          </p>
          {done.feeNotice && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-gold/40 bg-ivory p-4 text-sm text-forest">
              <Info className="mt-0.5 size-5 shrink-0 text-gold-deep" aria-hidden />
              <div>
                <p className="font-semibold">Consultation fee charges applicable: Rs. {feeInr.toLocaleString("en-IN")}</p>
                <p className="mt-1 text-stone">
                  Online checkout is temporarily offline, so no amount was charged here. Our clinic team will share payment options (UPI / link) on WhatsApp ({whatsappNumber}) before your session.
                </p>
              </div>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-forest"
            >
              <MessageCircle size={18} aria-hidden /> Message on WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6 rounded-2xl border border-forest/15 bg-white p-6 shadow-sm md:p-8" noValidate>
          <div className="flex items-start gap-3 rounded-xl bg-sage p-4 text-sm text-forest">
            <Video size={20} className="mt-0.5 shrink-0" aria-hidden />
            <p>
              Online video consultation with Dr. Sharmistha on Google Meet. Consultation fee{" "}
              <strong>Rs. {feeInr.toLocaleString("en-IN")}</strong>{" "}
              {onlinePaymentEnabled
                ? "paid securely online to confirm your slot."
                : "is applicable — no online payment is required right now to reserve your slot; our team will share payment details before your consultation."}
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
              : onlinePaymentEnabled
                ? `Pay Rs. ${feeInr.toLocaleString("en-IN")} and confirm`
                : "Book consultation"}
          </button>
          <p className="text-xs text-stone">
            {onlinePaymentEnabled
              ? "This fee is for the online consultation only. Surgery fees are never collected online; they are quoted in writing after examination."
              : `Consultation fee charges of Rs. ${feeInr.toLocaleString("en-IN")} apply (coordinated prior to the session). Surgery fees are never collected online; they are quoted individually after examination.`}
          </p>
        </form>
      )}

      {/* Fee charges applicable confirmation pop-up when booked without instant online payment */}
      {showFeePopup && done && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-fee-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setShowFeePopup(false)}
        >
          <div
            className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-gold/40 bg-white p-6 shadow-2xl sm:p-7"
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

            <div className="inline-flex size-12 items-center justify-center rounded-full bg-sage text-forest">
              <CheckCircle2 className="size-6 text-p-primary" aria-hidden />
            </div>

            <h2 id="booking-fee-popup-title" className="mt-4 font-display text-2xl font-normal text-forest sm:text-3xl">
              Consultation booked
            </h2>
            <p className="mt-2 text-sm text-stone">
              Reference <strong className="text-ink">{done.ref}</strong> · {formatDateLabel(done.date)} at {formatSlotTime(done.time)} IST
            </p>

            <div className="mt-4 rounded-xl border border-gold/45 bg-ivory p-4 text-sm text-ink">
              <p className="font-semibold text-forest">
                Consultation fee charges applicable: Rs. {feeInr.toLocaleString("en-IN")}
              </p>
              <p className="mt-1.5 leading-relaxed text-stone">
                Your slot is reserved. Our clinic team will send your confirmation and share the consultation fee payment details (UPI / link) on WhatsApp ({whatsappNumber}) prior to your session.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-line min-h-11 px-4 text-sm"
              >
                <MessageCircle className="size-4" aria-hidden />
                <span>WhatsApp clinic</span>
              </a>
              <button
                type="button"
                onClick={() => setShowFeePopup(false)}
                className="btn btn-forest min-h-11 px-6 text-sm"
              >
                OK, Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
