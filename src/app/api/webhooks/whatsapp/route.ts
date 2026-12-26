import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db, dbConfigured } from "@/lib/db";
import { audit } from "@/lib/audit";
import { rescheduleUrl } from "@/lib/booking";
import { getChatReply } from "@/lib/chatbot";
import { fmtDateLong, fmtTime } from "@/lib/fmt";
import { esc } from "@/lib/integrations/brevo";
import {
  sendCtaUrlMessage,
  sendInteractiveButtons,
  sendTextMessage,
} from "@/lib/integrations/whatsapp";
import { notifyClinic } from "@/lib/notify";
import { normalizePhone } from "@/lib/phone";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FOOTER = "Dr. Sharmistha Bhattacharyya · Delhi & NCR";
const BOOK_URL = `${site.url}/book-consultation`;

function safeEq(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

function verifySignature(rawBody: string, headerSig: string): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret) return true; // Optional until WHATSAPP_APP_SECRET is set in Vercel
  if (!headerSig.startsWith("sha256=")) return false;
  const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEq(headerSig, expected);
}

/** Meta Webhook Verification (GET) */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() ?? "";

  if (mode === "subscribe" && expected && safeEq(token, expected)) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

type InboundMsg = {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  button?: { payload?: string; text?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
  };
};

async function findPatientAndUpcomingAppt(phone: string) {
  if (!dbConfigured()) return { patient: null, appt: null };
  const normalized = normalizePhone(phone);
  const { data: patient } = await db()
    .from("patients")
    .select("id,full_name,phone,email")
    .eq("phone", normalized)
    .maybeSingle();

  if (!patient) return { patient: null, appt: null };

  const { data: appt } = await db()
    .from("appointments")
    .select("id,ref,service,starts_at,meet_link,status")
    .eq("patient_id", patient.id)
    .in("status", ["confirmed", "held"])
    .order("starts_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return { patient, appt };
}

async function createPortalEnquiry(o: {
  name: string;
  phone: string;
  service: string;
  message: string;
  source: string;
  button?: string;
}) {
  if (!dbConfigured()) return;
  await db().from("leads").insert({
    name: o.name,
    phone: normalizePhone(o.phone),
    service: o.service,
    message: o.message,
    status: "New",
    attribution: {
      utm_source: o.source,
      ...(o.button ? { button: o.button } : {}),
    },
  });
}

async function logInbound(o: {
  msgId?: string;
  patientId?: string | null;
  apptId?: string | null;
  phone: string;
  kind: string;
  summary?: string;
}) {
  if (!dbConfigured()) return;
  try {
    await db().from("message_log").insert({
      patient_id: o.patientId ?? null,
      appointment_id: o.apptId ?? null,
      channel: "whatsapp",
      template: o.kind,
      recipient: o.phone,
      status: "sent",
      provider_id: o.msgId ?? null,
      error: o.summary ? o.summary.slice(0, 1000) : null,
    });
  } catch {
    /* logging must never break webhook ack */
  }
}

async function handleInboundMessage(msg: InboundMsg, profileName?: string) {
  const from = msg.from ? `+${msg.from.replace(/\D+/g, "")}` : "";
  if (!from) return;

  // Deduplicate Meta webhook retries by message ID
  if (dbConfigured() && msg.id) {
    const { data: seen } = await db()
      .from("message_log")
      .select("id")
      .eq("provider_id", msg.id)
      .maybeSingle();
    if (seen) return;
  }

  const { patient, appt } = await findPatientAndUpcomingAppt(from);
  const displayName = patient?.full_name || profileName || "Patient";
  const apptLabel = appt ? `${appt.ref} (${fmtDateLong(appt.starts_at)}, ${fmtTime(appt.starts_at)} IST)` : "";

  // Extract either Quick Reply button tap (template or interactive) OR free-text message
  const buttonId =
    msg.type === "interactive"
      ? (msg.interactive?.button_reply?.id ?? "").toLowerCase()
      : "";
  const buttonTitle =
    msg.type === "interactive"
      ? (msg.interactive?.button_reply?.title ?? "").trim()
      : msg.type === "button"
        ? (msg.button?.text || msg.button?.payload || "").trim()
        : "";
  const freeText = msg.type === "text" ? (msg.text?.body ?? "").trim() : "";

  const btnKey = `${buttonId} ${buttonTitle}`.toLowerCase();

  // -1) Quick Reply: Hello / Start Chat (from start_conversation_v1 — opens 24h free-form window)
  if (buttonTitle && /^(say\s*)?hello$|start\s*(chat|conversation)/i.test(buttonTitle.trim())) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_hello",
      summary: `${buttonTitle} (24h chat opened)`,
    });
    await sendTextMessage(
      from,
      `Hello *${displayName}*! 👋\n\n` +
        `Thank you for connecting with *Dr. Sharmistha Bhattacharyya's Clinic*. Our team can now message you directly here — feel free to reply anytime.\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`,
    );
    return;
  }

  // 0) Quick Reply: Payment Sent (from payment_instructions_v4)
  if (buttonTitle && /payment\s*sent|i\s*paid|paid/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_payment_claim",
      summary: buttonTitle,
    });
    await createPortalEnquiry({
      name: displayName,
      phone: from,
      service: appt ? `Payment Sent (${appt.ref})` : "Payment Sent Confirmation",
      message: `Patient tapped "${buttonTitle}" on WhatsApp.${apptLabel ? ` Booking: ${apptLabel}` : ""} Please verify receipt in HDFC Bank / UPI / PayPal and click Mark Paid in the Staff Portal.`,
      source: "whatsapp_button",
      button: buttonTitle,
    });
    if (appt?.id) {
      await audit(null, "patient_claimed_payment_sent", "appointment", appt.id, { phone: from, via: "whatsapp_button" });
    }
    await notifyClinic(
      `Payment verification needed${appt ? ` · ${appt.ref}` : ""}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) tapped <b>${esc(buttonTitle)}</b> on WhatsApp.${apptLabel ? `<br/>Appointment: ${esc(apptLabel)}` : ""}<br/>Please verify the transfer in HDFC Bank / UPI / PayPal and click <b>Mark Paid</b> in the Staff Portal (Appointments / Schedule / Billing).</p>`,
    );

    await sendCtaUrlMessage(from, {
      headerText: "Payment Update Received 🧾",
      body:
        `Thank you, *${displayName}*! 🧾\n\n` +
        `Our clinic desk has been notified to verify your payment${appt ? ` for *${appt.ref}*` : ""}.\n\n` +
        `If you haven't already, feel free to *send your payment screenshot* right here in this chat so we can issue your official Paid Receipt PDF promptly.`,
      footer: FOOTER,
      buttonText: "Visit Clinic Website",
      url: site.url,
    });
    return;
  }

  // 1) Quick Reply: Confirm Attendance / Confirm New Slot
  if (buttonTitle && /confirm/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_confirm",
      summary: buttonTitle,
    });
    if (appt?.id) {
      await audit(null, "patient_confirmed_attendance", "appointment", appt.id, { phone: from, via: "whatsapp_button" });
    }
    await notifyClinic(
      `Patient confirmed attendance${appt ? ` · ${appt.ref}` : ""}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) tapped <b>${esc(buttonTitle)}</b> on WhatsApp.${apptLabel ? `<br/>Appointment: ${esc(apptLabel)}` : ""}</p>`,
    );

    const meetLine = appt?.meet_link ? `\n💻 *Google Meet:* ${appt.meet_link}` : "";
    await sendCtaUrlMessage(from, {
      headerText: "Attendance Confirmed ✅",
      body:
        `Thank you, *${displayName}*! ✅\n\n` +
        `We have noted your confirmation${appt ? ` for *${appt.service}* on *${fmtDateLong(appt.starts_at)}* at *${fmtTime(appt.starts_at)} IST*` : ""}.` +
        `${meetLine}\n\n` +
        `Please join 5 minutes early. Call us at ${site.phone} if anything changes.`,
      footer: FOOTER,
      buttonText: "View Clinic Website",
      url: site.url,
    });
    return;
  }

  // 2) Quick Reply: Need to Reschedule
  if (buttonTitle && /reschedule/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_reschedule",
      summary: buttonTitle,
    });
    await createPortalEnquiry({
      name: displayName,
      phone: from,
      service: appt ? `Reschedule Request (${appt.ref})` : "Reschedule Request",
      message: `Patient tapped "${buttonTitle}" on WhatsApp.${apptLabel ? ` Current slot: ${apptLabel}` : ""}`,
      source: "whatsapp_button",
      button: buttonTitle,
    });
    if (appt?.id) {
      await audit(null, "patient_requested_reschedule", "appointment", appt.id, { phone: from, via: "whatsapp_button" });
    }
    await notifyClinic(
      `Reschedule requested${appt ? ` · ${appt.ref}` : ""}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) tapped <b>${esc(buttonTitle)}</b> on WhatsApp.${apptLabel ? `<br/>Current appointment: ${esc(apptLabel)}` : ""}<br/>Added to Staff Portal → Enquiries.</p>`,
    );

    const targetUrl = appt?.id ? await rescheduleUrl(appt.id) : BOOK_URL;
    await sendCtaUrlMessage(from, {
      headerText: "Reschedule Request Received 🔄",
      body:
        `No problem, *${displayName}*! 🔄\n\n` +
        `We have alerted Dr. Sharmistha's coordination team, and your request is now in our queue.\n\n` +
        `📅 *Hours:* Mon–Sat, 10:00 AM – 10:00 PM IST\n` +
        `⏰ *Evening slots:* 30-min slots after 8:00 PM\n\n` +
        (appt
          ? `Tap below to move *${appt.ref}* to a new slot instantly — your details are pre-filled automatically:`
          : `Reply with your preferred date & time, call *${site.phone}*, or tap below to pick a new slot online.`),
      footer: FOOTER,
      buttonText: appt ? "Move My Slot" : "Pick New Slot",
      url: targetUrl,
    });
    return;
  }

  // 3) Quick Reply: Book Follow-Up / Book Review / Book Next Visit
  if (buttonTitle && /follow|review|next visit|book/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_book_followup",
      summary: buttonTitle,
    });
    await createPortalEnquiry({
      name: displayName,
      phone: from,
      service: "Follow-Up Booking Request",
      message: `Patient tapped "${buttonTitle}" on WhatsApp.`,
      source: "whatsapp_button",
      button: buttonTitle,
    });
    await notifyClinic(
      `Follow-up request · ${displayName}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) tapped <b>${esc(buttonTitle)}</b> on WhatsApp. Added to Staff Portal → Enquiries.</p>`,
    );

    await sendCtaUrlMessage(from, {
      headerText: "Book Your Follow-Up 📅",
      body:
        `We'd be glad to see you again, *${displayName}*! 📅\n\n` +
        `Choose a convenient date & time online (Google Meet link is sent instantly).\n\n` +
        `🕒 *Mon–Sat:* 10:00 AM – 10:00 PM IST (30-min slots after 8:00 PM)\n` +
        `📞 *Desk:* ${site.phone}`,
      footer: FOOTER,
      buttonText: "Book Follow-Up",
      url: BOOK_URL,
    });
    return;
  }

  // 4) Quick Reply: Everything is Clear
  if (buttonTitle && /clear/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_followup_clear",
      summary: buttonTitle,
    });
    if (appt?.id) {
      await audit(null, "patient_followup_clear", "appointment", appt.id, { phone: from });
    }
    await sendCtaUrlMessage(from, {
      headerText: "Glad Everything Is Clear 💙",
      body:
        `Thank you for letting us know, *${displayName}*! 💙\n\n` +
        `Dr. Sharmistha and her team are here whenever you need us. Reply anytime with a question or call *${site.phone}*.`,
      footer: FOOTER,
      buttonText: "Visit Clinic Website",
      url: site.url,
    });
    return;
  }

  // 5) Quick Reply: Have a Question / I Have a Question
  if (buttonTitle && /question|help|ask/.test(btnKey)) {
    await logInbound({
      msgId: msg.id,
      patientId: patient?.id,
      apptId: appt?.id,
      phone: from,
      kind: "inbound_question_prompt",
      summary: buttonTitle,
    });
    await createPortalEnquiry({
      name: displayName,
      phone: from,
      service: "WhatsApp Patient Question",
      message: `Patient tapped "${buttonTitle}" on WhatsApp and is ready to ask a question.`,
      source: "whatsapp_button",
      button: buttonTitle,
    });
    await notifyClinic(
      `WhatsApp question · ${displayName}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) tapped <b>${esc(buttonTitle)}</b> on WhatsApp. Added to Staff Portal → Enquiries.</p>`,
    );

    await sendInteractiveButtons(from, {
      headerText: "How Can We Help? 💬",
      body:
        `Of course, *${displayName}*! 💬\n\n` +
        `Please *type your question right here* — you'll get an instant helpful reply, and Dr. Sharmistha's coordination team has also been notified.\n\n` +
        `Or tap a quick topic below:`,
      footer: FOOTER,
      buttons: [
        { id: "topic_recovery", title: "Recovery & Aftercare" },
        { id: "topic_hours", title: "Hours & Locations" },
        { id: "topic_book", title: "Book Follow-Up" },
      ],
    });
    return;
  }

  // 6) Quick Reply Topic Shortcuts or Free-Text Question -> Grounded Clinical Concierge!
  const query = freeText || buttonTitle;
  if (!query) return;

  const reply = getChatReply(query);
  await logInbound({
    msgId: msg.id,
    patientId: patient?.id,
    apptId: appt?.id,
    phone: from,
    kind: reply.urgent ? "inbound_urgent" : "inbound_chat",
    summary: query,
  });

  if (reply.urgent || reply.showCallbackForm) {
    await createPortalEnquiry({
      name: displayName,
      phone: from,
      service: reply.urgent ? "URGENT WhatsApp Red Flag" : "WhatsApp Callback Request",
      message: query,
      source: "whatsapp_chat",
    });
    await notifyClinic(
      reply.urgent ? `URGENT patient WhatsApp alert · ${displayName}` : `WhatsApp enquiry · ${displayName}`,
      `<p><b>${esc(displayName)}</b> (${esc(from)}) sent on WhatsApp:</p><p>${esc(query)}</p>`,
    );
  }

  const lines = [reply.text];
  if (reply.highlights?.length) {
    lines.push("", ...reply.highlights.map((h) => `• ${h}`));
  }
  lines.push("", `— *Dr. Sharmistha Bhattacharyya Clinic*`);
  const body = lines.join("\n").slice(0, 1020);

  const primaryUrlAction = reply.actions?.find((a) => a.href && !a.external);
  if (primaryUrlAction?.href) {
    const absUrl = primaryUrlAction.href.startsWith("http")
      ? primaryUrlAction.href
      : `${site.url}${primaryUrlAction.href}`;
    await sendCtaUrlMessage(from, {
      body,
      footer: FOOTER,
      buttonText: primaryUrlAction.label.slice(0, 20),
      url: absUrl,
    });
  } else {
    await sendTextMessage(from, body);
  }
}

/** Meta Webhook Event Receiver (POST) */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256") ?? "")) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 403 });
  }

  try {
    const payload = JSON.parse(raw);
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const val = change?.value;
        const contacts = Array.isArray(val?.contacts) ? val.contacts : [];
        const profileName = contacts[0]?.profile?.name as string | undefined;
        const messages = Array.isArray(val?.messages) ? (val.messages as InboundMsg[]) : [];
        for (const msg of messages) {
          await handleInboundMessage(msg, profileName);
        }
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("whatsapp webhook error", e);
    // Return 200 to prevent Meta retry storm on malformed payload while logging error
    return NextResponse.json({ ok: true });
  }
}
