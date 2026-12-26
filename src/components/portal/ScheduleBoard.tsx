"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  Mail,
  Video,
  Plus,
  X,
  Stethoscope,
  MessageCircle,
  CalendarClock,
} from "lucide-react";
import { slotDurationMs, slotsFor } from "@/lib/slots";
import { CONSULT_TIERS, CONSULT_TYPE_LIST, type ConsultType, type CurrencyCode } from "@/lib/payment-tiers";
import { call } from "./Actions";
import { MarkPaidButton } from "./MarkPaidButton";

export type ScheduleAppt = {
  id: string;
  ref: string;
  patientId: string;
  patient: string;
  phone: string;
  email: string;
  service: string;
  dateKey: string; // YYYY-MM-DD in IST
  timeKey: string; // HH:mm in IST
  mode: string;
  consultType: ConsultType;
  consultTypeLabel: string;
  status: string;
  fee: number;
  currency: CurrencyCode;
  feeDisplay: string;
  paid: boolean;
  paidMethod: string | null;
  meetLink: string | null;
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function fmt12(hhmm: string): string {
  return new Date(`2000-01-01T${hhmm}`).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function fmtRange(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const startMin = h * 60 + m;
  const durMin = Math.round(slotDurationMs(hhmm) / 60_000);
  const endMin = startMin + durMin;
  const eh = String(Math.floor(endMin / 60)).padStart(2, "0");
  const em = String(endMin % 60).padStart(2, "0");
  return `${fmt12(hhmm)} – ${fmt12(`${eh}:${em}`)}`;
}

function fmtDateHeading(dateStr: string) {
  return new Date(`${dateStr}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isoDate(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function ScheduleBoard({
  appts,
  todayKey,
  services,
}: {
  appts: ScheduleAppt[];
  todayKey: string;
  services: string[];
}) {
  const router = useRouter();
  const [selDate, setSelDate] = useState(todayKey);
  const [ty, tm] = todayKey.split("-").map(Number);
  const [viewYear, setViewYear] = useState(ty);
  const [viewMonth, setViewMonth] = useState(tm - 1); // 0-indexed

  const [bookingSlot, setBookingSlot] = useState<string | null>(null);
  const [form, setForm] = useState<{
    name: string;
    phone: string;
    email: string;
    service: string;
    consultType: ConsultType;
    message: string;
  }>({ name: "", phone: "", email: "", service: "General consultation", consultType: "video", message: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const activeAppts = useMemo(
    () => appts.filter((a) => /Confirmed|Pending payment|Completed/.test(a.status)),
    [appts],
  );

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of activeAppts) {
      map.set(a.dateKey, (map.get(a.dateKey) ?? 0) + 1);
    }
    return map;
  }, [activeAppts]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = Array(firstDow).fill(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const daySlots = useMemo(() => slotsFor(selDate), [selDate]);
  const dayAppts = useMemo(
    () => activeAppts.filter((a) => a.dateKey === selDate),
    [activeAppts, selDate],
  );

  const apptBySlot = useMemo(() => {
    const map = new Map<string, ScheduleAppt>();
    for (const a of dayAppts) map.set(a.timeKey, a);
    return map;
  }, [dayAppts]);

  const bookedCount = daySlots.filter((t) => apptBySlot.has(t)).length;
  const availableCount = Math.max(0, daySlots.length - bookedCount);
  const occupancyPct = daySlots.length ? Math.round((bookedCount / daySlots.length) * 100) : 0;
  const estInr = dayAppts.filter((a) => a.currency === "INR").reduce((sum, a) => sum + a.fee, 0);
  const estUsd = dayAppts.filter((a) => a.currency === "USD").reduce((sum, a) => sum + a.fee, 0);

  const isSunday = daySlots.length === 0;

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  }

  async function submitBookSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingSlot) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/staff/appointments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, date: selDate, time: bookingSlot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Could not book this slot.");
        return;
      }
      setToast(`Booked ${data.ref} for ${fmt12(bookingSlot)} — Slip PDF & payment details sent.`);
      setBookingSlot(null);
      setForm({ name: "", phone: "", email: "", service: "General consultation", consultType: "video", message: "" });
      router.refresh();
    } catch {
      setErr("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(a: ScheduleAppt) {
    if (!confirm(`Cancel ${a.patient}'s consultation (${a.ref}) at ${fmt12(a.timeKey)}? They will be notified.`)) return;
    setCancellingId(a.id);
    const r = await call(`/api/staff/appointments/${a.id}`, "PATCH", { action: "cancel" });
    setCancellingId(null);
    setToast(r.ok ? `Cancelled ${a.ref}. Slot is open again.` : r.error ?? "Could not cancel.");
    if (r.ok) router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Summary Header Card */}
      <div className="solid flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-p-mint text-p-primary border border-p-border">
            <CalendarClock size={22} aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted">
              Consultation Calendar · Delhi &amp; NCR
            </p>
            <p className="truncate font-portal text-base sm:text-lg font-semibold text-p-primary">
              Mon–Sat · 10:00 AM – 10:00 PM IST (30-min evening slots after 8 PM)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-p-bg px-4 py-2.5 border border-p-border">
          <div className="text-right">
            <p className="text-[11px] text-p-muted">Day Occupancy</p>
            <p className="text-sm font-bold text-p-primary">
              {bookedCount} / {daySlots.length} slots
            </p>
          </div>
          <span className="grid size-11 place-items-center rounded-xl bg-p-primary text-xs font-bold text-white">
            {occupancyPct}%
          </span>
        </div>
      </div>

      {toast && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
          {toast}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[22rem_1fr]">
        {/* Left Column: Monthly Calendar + Day Breakdown */}
        <div className="space-y-4">
          <div className="solid p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="grid size-9 place-items-center rounded-xl border border-p-border hover:bg-p-mint"
              >
                <ChevronLeft size={17} />
              </button>
              <h2 className="font-portal text-base font-semibold text-p-primary">{monthLabel}</h2>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="grid size-9 place-items-center rounded-xl border border-p-border hover:bg-p-mint"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-p-muted mb-2">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((day, idx) => {
                if (!day) return <div key={`e-${idx}`} />;
                const dKey = isoDate(viewYear, viewMonth, day);
                const cnt = countByDate.get(dKey) ?? 0;
                const isSel = dKey === selDate;
                const isSun = new Date(viewYear, viewMonth, day).getDay() === 0;
                const isToday = dKey === todayKey;

                return (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => setSelDate(dKey)}
                    className={`relative flex min-h-12 flex-col items-center justify-center rounded-xl text-xs font-medium transition-all ${
                      isSel
                        ? "bg-p-primary text-white shadow-sm"
                        : isToday
                          ? "border border-p-primary/50 bg-p-mint/60 text-p-primary hover:bg-p-mint"
                          : isSun
                            ? "text-p-muted/50 hover:bg-p-bg"
                            : "text-p-text hover:bg-p-mint/50"
                    }`}
                  >
                    <span className="leading-none">{day}</span>
                    {cnt > 0 && (
                      <span
                        className={`mt-1 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-4 ${
                          isSel ? "bg-gold text-p-primary" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {cnt}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-p-border pt-3 text-[11px] text-p-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-500" /> Has Bookings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-p-primary" /> Selected Date
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" /> Available
              </span>
            </div>
          </div>

          <div className="solid p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted mb-3">
              Day Breakdown
            </p>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-amber-50 border border-amber-200/70 px-2 py-3">
                <p className="text-[10px] font-medium text-amber-800">Booked</p>
                <p className="mt-1 font-portal text-xl font-bold text-amber-900">{bookedCount}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 px-2 py-3">
                <p className="text-[10px] font-medium text-emerald-800">Available</p>
                <p className="mt-1 font-portal text-xl font-bold text-emerald-900">{availableCount}</p>
              </div>
              <div className="rounded-xl bg-p-mint border border-p-border px-2 py-3">
                <p className="text-[10px] font-medium text-p-muted">Est. Fee</p>
                <p className="mt-1 font-portal text-base font-bold text-p-primary">
                  ₹{estInr.toLocaleString("en-IN")}
                  {estUsd > 0 && <span className="block text-[11px] font-semibold">+ ${estUsd} USD</span>}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Daily Time Slots */}
        <div className="solid p-4 sm:p-6">
          <div className="mb-4 border-b border-p-border pb-3">
            <h2 className="font-portal text-lg font-semibold text-p-primary">Daily Time Slots</h2>
            <p className="text-xs text-p-muted mt-0.5">{fmtDateHeading(selDate)}</p>
          </div>

          {isSunday ? (
            <div className="rounded-2xl border border-dashed border-p-border bg-p-bg p-10 text-center">
              <p className="font-portal text-lg text-p-primary">Sunday — Clinic Closed</p>
              <p className="mt-1 text-xs text-p-muted">Pick Monday to Saturday to view or book slots.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {daySlots.map((slot) => {
                const a = apptBySlot.get(slot);
                const durMin = Math.round(slotDurationMs(slot) / 60_000);
                const durLabel = durMin === 30 ? "30 min" : "1 hr";

                if (!a) {
                  return (
                    <div
                      key={slot}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-p-border bg-p-bg/50 px-4 py-3.5 transition-colors hover:border-p-primary/35 hover:bg-white"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="size-2.5 rounded-full bg-emerald-500 shrink-0" />
                        <span className="text-sm font-bold text-p-text">{fmtRange(slot)}</span>
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Available
                        </span>
                        <span className="rounded-full bg-white border border-p-border px-2 py-0.5 text-[10px] font-medium text-p-muted">
                          {durLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingSlot(slot);
                          setErr("");
                        }}
                        className="p-btn !min-h-9 px-3.5 text-xs"
                      >
                        <Plus size={14} aria-hidden /> Book Slot
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={slot}
                    className="rounded-2xl border border-amber-300/80 bg-amber-50/45 px-4 py-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="size-2.5 rounded-full bg-amber-500 shrink-0" />
                          <span className="text-sm font-bold text-p-text">{fmtRange(slot)}</span>
                          <span className="rounded-full bg-white border border-p-border px-2 py-0.5 text-[10px] font-medium text-p-muted">
                            {durLabel}
                          </span>
                          <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            {a.status}
                          </span>
                          <span className="rounded-full bg-p-mint px-2.5 py-0.5 text-[10px] font-semibold text-p-primary">
                            {a.ref}
                          </span>
                          <span className="rounded-full bg-white border border-p-border px-2 py-0.5 text-[10px] font-semibold text-p-text">
                            {a.consultType === "in_person" ? "In-Person" : a.consultType === "international" ? "Intl" : "Video"} · {a.feeDisplay}
                          </span>
                          {a.paid && (
                            <span className="rounded-full bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Paid{a.paidMethod ? ` (${a.paidMethod.toUpperCase()})` : ""}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-p-primary">
                          {a.patient}{" "}
                          <span className="font-normal text-xs text-p-muted">· {a.service}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-p-muted">
                          <a href={`tel:${a.phone}`} className="inline-flex items-center gap-1 hover:text-p-primary">
                            <Phone size={12} aria-hidden /> {a.phone}
                          </a>
                          {a.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail size={12} aria-hidden /> {a.email}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-start sm:items-end gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {a.meetLink && (
                            <a
                              href={a.meetLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                            >
                              <Video size={13} aria-hidden /> Meet
                            </a>
                          )}
                          <Link href={`/staff/consultation/${a.id}`} className="p-btn !min-h-9 px-3 text-xs">
                            <Stethoscope size={13} aria-hidden /> Open
                          </Link>
                          <Link
                            href={`/staff/messages?phone=${encodeURIComponent(a.phone)}`}
                            className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                          >
                            <MessageCircle size={13} aria-hidden /> Chat
                          </Link>
                          <button
                            type="button"
                            disabled={cancellingId === a.id}
                            onClick={() => void handleCancel(a)}
                            className="inline-flex min-h-9 items-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {cancellingId === a.id ? "…" : "Cancel"}
                          </button>
                        </div>
                        {!a.paid && (
                          <MarkPaidButton appointmentId={a.id} amount={a.fee} currency={a.currency} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Book Slot Modal */}
      {bookingSlot && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setBookingSlot(null)}
        >
          <form
            onSubmit={submitBookSlot}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-portal text-xl font-semibold text-p-primary">Book Slot</h3>
                <p className="text-xs text-p-muted mt-0.5">
                  {fmtDateHeading(selDate)} · {fmtRange(bookingSlot)} (Fee: {CONSULT_TIERS[form.consultType].display})
                </p>
              </div>
              <button type="button" onClick={() => setBookingSlot(null)} aria-label="Close" className="p-1 text-p-muted hover:text-p-text">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="p-label">Consultation Type *</label>
                <select
                  className="p-input"
                  value={form.consultType}
                  onChange={(e) => setForm((p) => ({ ...p, consultType: e.target.value as ConsultType }))}
                >
                  {CONSULT_TYPE_LIST.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label} — {t.display}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="p-label">Patient Name *</label>
                <input
                  required
                  minLength={2}
                  className="p-input"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label className="p-label">WhatsApp / Phone *</label>
                <input
                  required
                  inputMode="tel"
                  className="p-input"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div>
                <label className="p-label">Email (for Calendar invite)</label>
                <input
                  type="email"
                  className="p-input"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="patient@gmail.com"
                />
              </div>
              <div>
                <label className="p-label">Procedure / Consultation *</label>
                <select
                  className="p-input"
                  value={form.service}
                  onChange={(e) => setForm((p) => ({ ...p, service: e.target.value }))}
                >
                  <option>General consultation</option>
                  {services.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="p-label">Notes (optional)</label>
                <textarea
                  rows={2}
                  className="p-input"
                  value={form.message}
                  onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                />
              </div>
            </div>

            {err && <p className="text-xs font-medium text-rose-700">{err}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookingSlot(null)} className="p-btn p-btn-ghost text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="p-btn text-xs">
                {busy ? "Booking & sending slip…" : "Confirm & Send Meet Link"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
