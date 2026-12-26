"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Clock, Video, ArrowRight } from "lucide-react";

type ExistingAppt = {
  ref: string;
  patientName: string;
  service: string;
  currentDate: string;
  currentTime: string;
  meetLink: string | null;
};

const formatSlot = (t: string) =>
  new Date(`2000-01-01T${t}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export function RescheduleForm({ token, appt }: { token: string; appt: ExistingAppt }) {
  const today = useMemo(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), []);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ date: string; time: string } | null>(null);

  const isSunday = useMemo(
    () => Boolean(date) && new Date(`${date}T12:00:00+05:30`).getUTCDay() === 0,
    [date],
  );

  useEffect(() => {
    if (!date) return;
    setTime("");
    setSlots(null);
    fetch(`/api/slots?date=${date}`)
      .then((r) => r.json())
      .then((d) => setSlots(d.slots ?? []))
      .catch(() => setSlots([]));
  }, [date]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !time) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/booking/reschedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, date, time }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) {
        setErr(data.error || "Could not reschedule this slot. Please try another time.");
        return;
      }
      setDone({ date, time });
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const niceDate = new Date(`${done.date}T12:00:00+05:30`).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return (
      <div className="rounded-2xl border border-forest/15 bg-white p-6 shadow-sm md:p-8 space-y-4">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="size-7 text-emerald-600 shrink-0" aria-hidden />
          <h2 className="font-display text-3xl text-forest">Slot rescheduled</h2>
        </div>
        <p className="text-stone leading-relaxed">
          Your consultation (<strong className="text-ink">{appt.ref}</strong>) for{" "}
          <strong className="text-ink">{appt.service}</strong> has been moved to{" "}
          <strong className="text-ink">{niceDate}</strong> at{" "}
          <strong className="text-ink">{formatSlot(done.time)} IST</strong>.
        </p>
        <p className="text-sm text-stone">
          Your Google Calendar invite has been updated automatically, and we&rsquo;ve sent your confirmation on WhatsApp and email.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          {appt.meetLink && (
            <a href={appt.meetLink} target="_blank" rel="noopener noreferrer" className="btn btn-forest">
              <Video size={16} aria-hidden /> Save Google Meet Link
            </a>
          )}
          <Link href="/" className="btn btn-line">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border border-forest/15 bg-white p-6 shadow-sm md:p-8">
      <div className="rounded-xl border border-gold/40 bg-sage/70 p-4 space-y-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold-deep">
            <CalendarCheck size={14} aria-hidden /> Existing Consultation · {appt.ref}
          </span>
        </div>
        <p className="font-display text-xl text-forest">{appt.patientName}</p>
        <p className="text-stone">
          <strong className="text-ink">Procedure:</strong> {appt.service}
        </p>
        <p className="inline-flex items-center gap-1.5 text-stone">
          <Clock size={14} aria-hidden />
          Current slot: <strong className="text-ink">{appt.currentDate}, {appt.currentTime} IST</strong>
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-ink">
          Choose a new date
          <input
            type="date"
            required
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1.5 min-h-12 w-full rounded-xl border border-forest/25 bg-white px-4 text-base text-ink focus:border-forest"
          />
        </label>
      </div>

      {date && (
        <fieldset>
          <legend className="text-sm font-medium text-ink">Available times (IST)</legend>
          {slots === null ? (
            <p className="mt-2 text-sm text-stone">Checking open slots…</p>
          ) : slots.length === 0 ? (
            <p className="mt-2 text-sm text-stone">
              {isSunday
                ? "The clinic is closed on Sundays. Please pick Monday to Saturday."
                : "No remaining slots on this date. Please pick another day."}
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {slots.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={time === t}
                  onClick={() => setTime(t)}
                  className={`min-h-12 min-w-24 rounded-xl border px-4 text-sm font-medium transition-colors ${
                    time === t
                      ? "border-forest bg-forest text-ivory"
                      : "border-forest/25 bg-white text-forest hover:border-forest"
                  }`}
                >
                  {formatSlot(t)}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {err && <p role="alert" className="text-sm font-medium text-rose-700">{err}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy || !date || !time}
          className="btn btn-forest w-full sm:w-auto disabled:opacity-55"
        >
          {busy ? "Updating slot…" : "Confirm new time"}
          <ArrowRight size={16} aria-hidden />
        </button>
        <p className="text-xs text-stone">
          No extra charge — your existing details and Google Meet link move automatically.
        </p>
      </div>
    </form>
  );
}
