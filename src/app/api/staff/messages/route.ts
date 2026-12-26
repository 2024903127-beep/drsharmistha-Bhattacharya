import { NextResponse } from "next/server";
import { z } from "zod";
import { apiSession } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sendCtaUrlMessage, sendTextMessage, whatsappConfigured } from "@/lib/integrations/whatsapp";
import { normalizePhone, waDigits } from "@/lib/phone";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

type WaThreadMessage = {
  id: string;
  direction: "inbound" | "outbound" | "template";
  template: string;
  text: string;
  status: string;
  at: string;
};

type WaThread = {
  phone: string;
  waKey: string;
  name: string;
  patientId: string | null;
  lastMessage: string;
  lastAt: string;
  lastInboundAt: string | null;
  windowOpen: boolean;
  messages: WaThreadMessage[];
};

const TEMPLATE_LABELS: Record<string, string> = {
  booking_confirmation: "Booking Confirmation",
  booking_confirmation_v4: "Booking Confirmation (Slip PDF)",
  payment_receipt: "Payment Receipt",
  payment_receipt_v4: "Payment Receipt (PDF)",
  appointment_reminder: "Appointment Reminder",
  appointment_reminder_v4: "Appointment Reminder",
  appointment_rescheduled: "Appointment Rescheduled",
  appointment_rescheduled_v4: "Appointment Rescheduled",
  appointment_cancelled: "Appointment Cancelled",
  appointment_cancelled_v4: "Appointment Cancelled",
  prescription_ready: "Prescription Sent",
  prescription_ready_v4: "Prescription Sent (PDF)",
  report_ready: "Clinical Report Sent",
  report_ready_v4: "Clinical Report Sent (PDF)",
  followup_checkin: "Post-Consult Check-In",
  followup_checkin_v4: "Post-Consult Check-In",
};

function describeLog(m: { template: string; error?: string | null; status: string }): {
  direction: "inbound" | "outbound" | "template";
  text: string;
} {
  if (m.template.startsWith("inbound_")) {
    const label = m.template.replace(/^inbound_/, "").replace(/_/g, " ");
    return { direction: "inbound", text: m.error?.trim() || `[${label}]` };
  }
  if (m.template === "staff_reply") {
    return { direction: "outbound", text: m.error?.trim() || "(Sent WhatsApp reply)" };
  }
  const friendly = TEMPLATE_LABELS[m.template] ?? m.template.replace(/_/g, " ");
  const extra = m.error && /fallback/i.test(m.error) ? " (24h fallback)" : "";
  return { direction: "template", text: `Sent template: ${friendly}${extra}` };
}

export async function GET() {
  const s = await apiSession("messages", "leads", "appointments", "consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!dbConfigured()) return NextResponse.json({ ok: true, threads: [], configured: whatsappConfigured() });

  const [{ data: logs }, { data: patients }] = await Promise.all([
    db()
      .from("message_log")
      .select("id,patient_id,channel,template,recipient,status,error,created_at")
      .eq("channel", "whatsapp")
      .order("created_at", { ascending: false })
      .limit(500),
    db().from("patients").select("id,full_name,phone").limit(500),
  ]);

  const patientByKey = new Map<string, { id: string; name: string; phone: string }>();
  for (const p of patients ?? []) {
    const k = waDigits(p.phone);
    if (k) patientByKey.set(k, { id: p.id, name: p.full_name, phone: p.phone });
  }

  const map = new Map<string, WaThread>();
  const now = Date.now();

  for (const m of logs ?? []) {
    const k = waDigits(m.recipient);
    if (!k) continue;
    const p = patientByKey.get(k);
    let t = map.get(k);
    if (!t) {
      t = {
        phone: p?.phone || m.recipient,
        waKey: k,
        name: p?.name || m.recipient,
        patientId: p?.id ?? m.patient_id ?? null,
        lastMessage: "",
        lastAt: m.created_at,
        lastInboundAt: null,
        windowOpen: false,
        messages: [],
      };
      map.set(k, t);
    }

    const { direction, text } = describeLog(m);
    if (direction === "inbound" && (!t.lastInboundAt || m.created_at > t.lastInboundAt)) {
      t.lastInboundAt = m.created_at;
    }
    t.messages.push({
      id: m.id,
      direction,
      template: m.template,
      text,
      status: m.status,
      at: m.created_at,
    });
  }

  const threads = Array.from(map.values()).map((t) => {
    t.messages.sort((a, b) => a.at.localeCompare(b.at));
    const last = t.messages[t.messages.length - 1];
    t.lastMessage = last?.text ?? "";
    t.lastAt = last?.at ?? t.lastAt;
    t.windowOpen = Boolean(t.lastInboundAt && now - new Date(t.lastInboundAt).getTime() < 24 * 3600_000);
    return t;
  });

  threads.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return NextResponse.json({ ok: true, threads, configured: whatsappConfigured() });
}

const sendSchema = z.object({
  to: z.string().trim().min(8).max(25),
  text: z.string().trim().min(1).max(1000),
  includeBookButton: z.boolean().optional(),
});

export async function POST(req: Request) {
  const s = await apiSession("messages", "leads", "appointments", "consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!whatsappConfigured()) {
    return NextResponse.json({ ok: false, error: "WhatsApp API is not configured." }, { status: 503 });
  }
  const parsed = sendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 });
  }

  const normalized = normalizePhone(parsed.data.to);
  const res = parsed.data.includeBookButton
    ? await sendCtaUrlMessage(normalized, {
        body: parsed.data.text,
        footer: "Dr. Sharmistha Bhattacharyya · Delhi & NCR",
        buttonText: "Book Consultation",
        url: `${site.url}/book-consultation`,
      })
    : await sendTextMessage(normalized, parsed.data.text);

  if (dbConfigured()) {
    const { data: pt } = await db().from("patients").select("id").eq("phone", normalized).maybeSingle();
    await db().from("message_log").insert({
      patient_id: pt?.id ?? null,
      channel: "whatsapp",
      template: "staff_reply",
      recipient: normalized,
      status: res.ok ? "sent" : "failed",
      provider_id: res.id ?? null,
      error: res.ok ? parsed.data.text : `${parsed.data.text} | ERROR: ${res.error ?? "failed"}`,
    });
    await audit(s, "sent_whatsapp_reply", "whatsapp", normalized, { ok: res.ok });
  }

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error || "Could not send (check if patient messaged in the last 24h)." },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true, id: res.id });
}
