import { NextResponse } from "next/server";
import { z } from "zod";
import { apiSession } from "@/lib/session";
import { dbConfigured } from "@/lib/db";
import { availableSlots, confirmDirectBooking } from "@/lib/booking";
import { audit } from "@/lib/audit";
import { CONSULT_TIERS, resolveConsultType } from "@/lib/payment-tiers";
import { isValidPhone, normalizePhone } from "@/lib/phone";

const schema = z.object({
  name: z.string().trim().min(2, "Enter patient name"),
  phone: z
    .string()
    .trim()
    .refine(isValidPhone, "Enter a valid phone number")
    .transform(normalizePhone),
  email: z.union([z.literal(""), z.email("Enter a valid email")]).optional(),
  service: z.string().trim().min(2, "Choose a procedure"),
  consultType: z.enum(["video", "in_person", "international"]).default("video"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Invalid time"),
  message: z.string().max(1000).optional(),
});

export async function POST(req: Request) {
  const s = await apiSession("schedule", "appointments", "consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!dbConfigured()) return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Check details." }, { status: 400 });
  }

  const b = parsed.data;
  if (!(await availableSlots(b.date, 0)).includes(b.time)) {
    return NextResponse.json({ ok: false, error: "That time slot is already taken or unavailable." }, { status: 409 });
  }

  const tier = CONSULT_TIERS[resolveConsultType(b.consultType)];
  const created = await confirmDirectBooking({ ...b, attribution: { utm_source: "staff_schedule" } }, tier.unitAmount);
  if (!("appt" in created)) {
    return NextResponse.json(
      { ok: false, error: created.taken ? "That slot was just taken." : "Could not create appointment." },
      { status: created.taken ? 409 : 500 },
    );
  }

  await audit(s, "staff_booked_appointment", "appointment", created.appt.id, {
    ref: created.appt.ref,
    date: b.date,
    time: b.time,
    consultType: tier.key,
    fee: tier.display,
  });

  return NextResponse.json({
    ok: true,
    id: created.appt.id,
    ref: created.appt.ref,
    feeDisplay: tier.display,
  });
}
