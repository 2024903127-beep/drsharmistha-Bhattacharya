import { NextResponse } from "next/server";
import { z } from "zod";
import { readRescheduleToken, rescheduleAppointment } from "@/lib/booking";
import { dbConfigured } from "@/lib/db";
import { allow, clientIp } from "@/lib/ratelimit";

const schema = z.object({
  token: z.string().min(10),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a valid time"),
});

export async function POST(req: Request) {
  if (!(await allow(`resched:${clientIp(req)}`, 12, 600))) {
    return NextResponse.json({ ok: false, error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  if (!dbConfigured()) {
    return NextResponse.json({ ok: false, error: "Booking service is temporarily unavailable." }, { status: 503 });
  }

  const apptId = await readRescheduleToken(parsed.data.token);
  if (!apptId) {
    return NextResponse.json({ ok: false, error: "This reschedule link has expired or is invalid." }, { status: 403 });
  }

  const result = await rescheduleAppointment(apptId, parsed.data.date, parsed.data.time, {
    name: "Patient (WhatsApp self-reschedule)",
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 409 });
}
