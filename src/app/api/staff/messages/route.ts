import { NextResponse } from "next/server";
import { z } from "zod";
import { apiSession } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fmtDateLong, fmtTime } from "@/lib/fmt";
import {
  sendCtaUrlMessage,
  sendTemplate,
  sendTextMessage,
  whatsappConfigured,
} from "@/lib/integrations/whatsapp";
import { resolveApptPaymentInfo } from "@/lib/payment-tiers";
import { normalizePhone, waDigits } from "@/lib/phone";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

type WaThreadMessage = {
  id: string;
  direction: "inbound" | "outbound" | "template";
  template: string;
  label?: string;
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
  booking_confirmation_v4: "Booking Confirmation · Slip PDF",
  payment_instructions: "Payment Instructions",
  payment_instructions_v4: "Payment Instructions",
  payment_receipt: "Payment Receipt",
  payment_receipt_v4: "Payment Receipt · PDF",
  appointment_reminder: "Appointment Reminder",
  appointment_reminder_v4: "Appointment Reminder",
  appointment_rescheduled: "Appointment Rescheduled",
  appointment_rescheduled_v4: "Appointment Rescheduled",
  appointment_cancelled: "Appointment Cancelled",
  appointment_cancelled_v4: "Appointment Cancelled",
  prescription_ready: "Prescription Sent",
  prescription_ready_v4: "Prescription Sent · PDF",
  report_ready: "Clinical Report Sent",
  report_ready_v4: "Clinical Report Sent · PDF",
  followup_checkin: "Post-Consult Check-In",
  followup_checkin_v4: "Post-Consult Check-In",
  start_conversation: "Hello Opener Template",
  start_conversation_v1: "Hello Opener Template",
};

type LinkedAppt = {
  ref?: string | null;
  service?: string | null;
  mode?: string | null;
  starts_at?: string | null;
  meet_link?: string | null;
  fee_paise?: number | null;
  attribution?: Record<string, unknown> | null;
};

/** Reconstruct readable message preview for historical rows that predate "MSG:" preview logging. */
function fallbackTemplateText(
  tpl: string,
  patientName: string,
  appt: LinkedAppt | null,
): string {
  const friendly = TEMPLATE_LABELS[tpl] ?? tpl.replace(/_/g, " ");
  const dateStr = appt?.starts_at ? fmtDateLong(appt.starts_at) : "";
  const timeStr = appt?.starts_at ? `${fmtTime(appt.starts_at)} IST` : "";
  const isInPerson = appt?.mode === "in_person";
  const slotLine = dateStr ? `\n📅 ${dateStr} · ${timeStr}` : "";
  const meetLine = appt
    ? isInPerson
      ? "\n📍 In-Person Clinic Visit (Delhi & NCR)"
      : appt.meet_link
        ? `\n💻 ${appt.meet_link}`
        : ""
    : "";

  if (tpl.startsWith("booking_confirmation")) {
    const refLine = appt?.ref ? ` (${appt.ref})` : "";
    const svcLine = appt?.service ? ` for ${appt.service}` : "";
    return `Hello ${patientName}! Consultation confirmed${refLine}${svcLine}.${slotLine}${meetLine}`;
  }
  if (tpl.startsWith("appointment_rescheduled")) {
    return `Hello ${patientName}! Your consultation has been rescheduled.${slotLine}${meetLine}`;
  }
  if (tpl.startsWith("appointment_cancelled")) {
    return `Hello ${patientName}, your consultation${dateStr ? ` on ${dateStr}` : ""} has been cancelled. Contact us anytime to book a fresh slot.`;
  }
  if (tpl.startsWith("appointment_reminder")) {
    return `Hello ${patientName}! Friendly reminder for your upcoming consultation.${slotLine}${meetLine}`;
  }
  if (tpl.startsWith("payment_instructions") && appt) {
    const info = resolveApptPaymentInfo(appt.fee_paise, appt.attribution, appt.mode);
    return `Hello ${patientName}! Payment details sent for ${appt.ref ?? "your booking"} (${info.display}).`;
  }
  if (tpl.startsWith("payment_receipt")) {
    const info = appt ? resolveApptPaymentInfo(appt.fee_paise, appt.attribution, appt.mode) : null;
    return `Hello ${patientName}! Payment received${info ? ` (${info.display})` : ""}. Official Paid Receipt PDF attached.`;
  }
  if (tpl.startsWith("prescription_ready")) {
    return `Hello ${patientName}! Your prescription & care summary PDF has been sent.`;
  }
  if (tpl.startsWith("report_ready")) {
    return `Hello ${patientName}! Your clinical report PDF has been sent.`;
  }
  if (tpl.startsWith("followup_checkin")) {
    return `Hello ${patientName}! Post-consultation check-in message sent. Reply anytime with questions.`;
  }
  if (tpl.startsWith("start_conversation")) {
    return `Hello ${patientName}! Dr. Sharmistha Bhattacharyya's Clinic team would like to connect. Tap the *Hello* button to start chatting.`;
  }
  return friendly;
}

function describeLog(
  m: { template: string; error?: string | null; status: string },
  patientName: string,
  appt: LinkedAppt | null,
): {
  direction: "inbound" | "outbound" | "template";
  label?: string;
  text: string;
} {
  if (m.template.startsWith("inbound_")) {
    const lbl = m.template.replace(/^inbound_/, "").replace(/_/g, " ");
    return { direction: "inbound", text: m.error?.trim() || `[${lbl}]` };
  }
  if (m.template === "staff_reply") {
    return { direction: "outbound", text: m.error?.replace(/^MSG:/, "").trim() || "(Sent WhatsApp reply)" };
  }
  const friendly = TEMPLATE_LABELS[m.template] ?? m.template.replace(/_/g, " ");
  const hasStoredMsg = Boolean(m.error?.startsWith("MSG:"));
  const body = hasStoredMsg
    ? m.error!.slice(4).trim()
    : fallbackTemplateText(m.template, patientName, appt);
  const extra = m.error && !hasStoredMsg && /fallback/i.test(m.error) ? " · 24h fallback" : "";
  return {
    direction: "template",
    label: `${friendly}${extra}`,
    text: body,
  };
}

export async function GET() {
  const s = await apiSession("messages", "leads", "appointments", "consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!dbConfigured()) return NextResponse.json({ ok: true, threads: [], configured: whatsappConfigured() });

  const [{ data: logs }, { data: patients }] = await Promise.all([
    db()
      .from("message_log")
      .select("id,patient_id,appointment_id,channel,template,recipient,status,error,created_at,appointments(ref,service,mode,starts_at,meet_link,fee_paise,attribution)")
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
    const apptRaw = (m as { appointments?: LinkedAppt | LinkedAppt[] | null }).appointments;
    const appt = Array.isArray(apptRaw) ? (apptRaw[0] ?? null) : (apptRaw ?? null);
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

    const { direction, label, text } = describeLog(m, t.name, appt);
    if (direction === "inbound" && (!t.lastInboundAt || m.created_at > t.lastInboundAt)) {
      t.lastInboundAt = m.created_at;
    }
    t.messages.push({
      id: m.id,
      direction,
      template: m.template,
      label,
      text,
      status: m.status,
      at: m.created_at,
    });
  }

  const threads = Array.from(map.values()).map((t) => {
    t.messages.sort((a, b) => a.at.localeCompare(b.at));
    const last = t.messages[t.messages.length - 1];
    t.lastMessage = (last?.text ?? "").replace(/\s+/g, " ").trim();
    t.lastAt = last?.at ?? t.lastAt;
    t.windowOpen = Boolean(t.lastInboundAt && now - new Date(t.lastInboundAt).getTime() < 24 * 3600_000);
    return t;
  });

  threads.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return NextResponse.json({ ok: true, threads, configured: whatsappConfigured() });
}

const sendSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start_conversation"),
    to: z.string().trim().min(8).max(25),
    name: z.string().trim().max(80).optional(),
  }),
  z.object({
    action: z.literal("reply").optional(),
    to: z.string().trim().min(8).max(25),
    text: z.string().trim().min(1).max(1000),
    includeBookButton: z.boolean().optional(),
  }),
]);

export async function POST(req: Request) {
  const s = await apiSession("messages", "leads", "appointments", "consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!whatsappConfigured()) {
    return NextResponse.json({ ok: false, error: "WhatsApp API is not configured." }, { status: 503 });
  }

  const raw = await req.json().catch(() => null);
  const normalizedBody = raw && typeof raw === "object" && !("action" in raw) ? { action: "reply", ...raw } : raw;
  const parsed = sendSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 });
  }

  const normalized = normalizePhone(parsed.data.to);

  // Action: Send start_conversation_v1 ("Tap Hello to start chatting") — works 24/7 outside the 24h window!
  if (parsed.data.action === "start_conversation") {
    let patientId: string | null = null;
    let patientName = parsed.data.name?.trim() || "there";
    if (dbConfigured()) {
      const { data: pt } = await db().from("patients").select("id,full_name").eq("phone", normalized).maybeSingle();
      if (pt) {
        patientId = pt.id;
        patientName = pt.full_name || patientName;
      }
    }

    const previewText =
      `Hello ${patientName}! 👋\n\n` +
      `Dr. Sharmistha Bhattacharyya's Clinic coordination team would like to share an update and speak with you regarding your consultation.\n\n` +
      `To start the conversation, please tap the *Hello* button below.`;

    const res = await sendTemplate({
      to: normalized,
      name: "start_conversation",
      params: [patientName],
      allowFallback: false,
    });

    if (dbConfigured()) {
      await db().from("message_log").insert({
        patient_id: patientId,
        channel: "whatsapp",
        template: res.templateUsed ?? "start_conversation_v1",
        recipient: normalized,
        status: res.ok ? "sent" : "failed",
        provider_id: res.id ?? null,
        error: res.ok ? `MSG:${previewText}` : res.error ?? "failed",
      });
      await audit(s, "sent_whatsapp_hello_template", "whatsapp", normalized, { ok: res.ok });
    }

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || "Could not send Hello template (it may still be pending Meta review)." },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, id: res.id, via: res.via });
  }

  // Action: Standard free-form reply (inside 24h customer window)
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
