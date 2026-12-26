import Link from "next/link";
import { buildMeta } from "@/lib/seo";
import { db, dbConfigured } from "@/lib/db";
import { readRescheduleToken } from "@/lib/booking";
import { fmtDateLong, fmtTime } from "@/lib/fmt";
import { RescheduleForm } from "@/components/site/RescheduleForm";

export const dynamic = "force-dynamic";

export const metadata = buildMeta({
  title: "Reschedule Consultation | Dr. Sharmistha Bhattacharyya",
  description: "Move your existing online consultation to a new date and time.",
  path: "/reschedule",
  noindex: true,
});

export default async function ReschedulePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const apptId = await readRescheduleToken(token);

  if (!apptId || !dbConfigured()) {
    return (
      <section className="wrap max-w-xl py-20 text-center space-y-4">
        <h1 className="h-display text-4xl text-forest">Link expired or invalid</h1>
        <p className="text-stone">
          This personal reschedule link is no longer active. You can book a fresh consultation below or contact our desk on WhatsApp.
        </p>
        <Link href="/book-consultation" className="btn btn-forest inline-flex">
          Book a Consultation
        </Link>
      </section>
    );
  }

  const { data: a } = await db()
    .from("appointments")
    .select("id,ref,service,starts_at,meet_link,status,patients(full_name)")
    .eq("id", apptId)
    .in("status", ["confirmed", "held"])
    .maybeSingle();

  if (!a) {
    return (
      <section className="wrap max-w-xl py-20 text-center space-y-4">
        <h1 className="h-display text-4xl text-forest">Appointment cannot be moved</h1>
        <p className="text-stone">
          This consultation has already been completed or cancelled. You can schedule a new visit anytime below.
        </p>
        <Link href="/book-consultation" className="btn btn-forest inline-flex">
          Book a New Consultation
        </Link>
      </section>
    );
  }

  const rawPatient = Array.isArray(a.patients)
    ? (a.patients[0] as { full_name?: string } | undefined)?.full_name
    : (a.patients as { full_name?: string } | null)?.full_name;

  return (
    <section className="wrap max-w-2xl py-14 md:py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-deep">
        Instant Self-Service Reschedule
      </p>
      <h1 className="h-display mt-3 text-4xl text-forest md:text-5xl">
        Pick a new time for your consultation
      </h1>
      <p className="mb-8 mt-4 text-base text-stone">
        Your booking details are pre-filled automatically. Choose any open slot (Mon–Sat, 10:00 AM – 10:00 PM IST, with 30-minute evening slots after 8:00 PM).
      </p>
      <RescheduleForm
        token={token}
        appt={{
          ref: a.ref,
          patientName: rawPatient || "Patient",
          service: a.service,
          currentDate: fmtDateLong(a.starts_at),
          currentTime: fmtTime(a.starts_at),
          meetLink: a.meet_link ?? null,
        }}
      />
    </section>
  );
}
