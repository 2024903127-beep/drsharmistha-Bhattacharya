import { waDigits } from "../phone";

export type Sent = {
  ok: boolean;
  skipped?: boolean;
  id?: string;
  error?: string;
  via?: "template" | "media_fallback" | "text_fallback" | "text";
  templateUsed?: string;
  languageUsed?: string;
};

export type WaTemplateSlot = {
  key:
    | "booking_confirmation"
    | "payment_instructions"
    | "payment_receipt"
    | "appointment_reminder"
    | "appointment_rescheduled"
    | "appointment_cancelled"
    | "prescription_ready"
    | "report_ready"
    | "followup_checkin"
    | "start_conversation";
  envVar: string;
  defaultName: string;
  legacyName: string;
  trigger: string;
  paramLabels: string[];
  hasUrlButton?: boolean;
  hasDocumentHeader?: boolean;
};

export const WHATSAPP_TEMPLATE_SLOTS: readonly WaTemplateSlot[] = [
  {
    key: "booking_confirmation",
    envVar: "WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION",
    defaultName: "booking_confirmation_v4",
    legacyName: "booking_confirmation",
    trigger: "Booking confirmed (with Meet link & Consultation Slip PDF)",
    paramLabels: ["Patient name", "Service", "Date", "Time", "Booking ref", "Meet link"],
    hasDocumentHeader: true,
  },
  {
    key: "payment_instructions",
    envVar: "WHATSAPP_TEMPLATE_PAYMENT_INSTRUCTIONS",
    defaultName: "payment_instructions_v4",
    legacyName: "",
    trigger: "Payment instructions sent right after unpaid booking confirmation",
    paramLabels: ["Patient name", "Booking ref", "Consultation type", "Fee amount", "Payment details"],
  },
  {
    key: "payment_receipt",
    envVar: "WHATSAPP_TEMPLATE_PAYMENT_RECEIPT",
    defaultName: "payment_receipt_v4",
    legacyName: "payment_receipt",
    trigger: "Payment confirmed (receipt PDF attachment)",
    paramLabels: ["Patient name", "Amount (INR)", "Receipt no."],
    hasDocumentHeader: true,
  },
  {
    key: "appointment_reminder",
    envVar: "WHATSAPP_TEMPLATE_REMINDER",
    defaultName: "appointment_reminder_v4",
    legacyName: "appointment_reminder",
    trigger: "24 hours and 1 hour before consultation",
    paramLabels: ["Patient name", "Date", "Time", "Meet link"],
  },
  {
    key: "appointment_rescheduled",
    envVar: "WHATSAPP_TEMPLATE_RESCHEDULED",
    defaultName: "appointment_rescheduled_v4",
    legacyName: "appointment_rescheduled",
    trigger: "Appointment rescheduled",
    paramLabels: ["Patient name", "New date", "New time", "Meet link"],
  },
  {
    key: "appointment_cancelled",
    envVar: "WHATSAPP_TEMPLATE_CANCELLED",
    defaultName: "appointment_cancelled_v4",
    legacyName: "appointment_cancelled",
    trigger: "Appointment cancelled",
    paramLabels: ["Patient name", "Original date"],
  },
  {
    key: "prescription_ready",
    envVar: "WHATSAPP_TEMPLATE_PRESCRIPTION_READY",
    defaultName: "prescription_ready_v4",
    legacyName: "prescription_ready",
    trigger: "Prescription / combined visit PDF sent by staff",
    paramLabels: ["Patient name"],
    hasDocumentHeader: true,
  },
  {
    key: "report_ready",
    envVar: "WHATSAPP_TEMPLATE_REPORT_READY",
    defaultName: "report_ready_v4",
    legacyName: "report_ready",
    trigger: "Clinical report PDF sent by staff",
    paramLabels: ["Patient name"],
    hasDocumentHeader: true,
  },
  {
    key: "followup_checkin",
    envVar: "WHATSAPP_TEMPLATE_FOLLOWUP",
    defaultName: "followup_checkin_v4",
    legacyName: "followup_checkin",
    trigger: "2 hours after consultation completed",
    paramLabels: ["Patient name"],
  },
  {
    key: "start_conversation",
    envVar: "WHATSAPP_TEMPLATE_START_CONVERSATION",
    defaultName: "start_conversation_v1",
    legacyName: "",
    trigger: "Open 24h chat window from WhatsApp Inbox (patient taps Hello button)",
    paramLabels: ["Patient name"],
  },
] as const;

export type WaMediaAttachment = {
  mediaId: string;
  filename: string;
  mime: string;
  caption?: string;
};

export const whatsappConfigured = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 900);
const safeWaFilename = (name: string) => (name || "document.pdf").replace(/[^\w.-]+/g, "_").slice(-100);
const isWaImageMime = (mime: string) => /^image\/(jpeg|jpg|png|webp)$/i.test(mime);
export const isWaSupportedMedia = (mime: string) => mime === "application/pdf" || isWaImageMime(mime);

export function defaultWaLang(): string {
  return process.env.WHATSAPP_LANG?.trim() || "en";
}

/** Resolve logical clinic template slot to the Meta template name (supports Vercel env overrides). */
export function resolveTemplateName(keyOrCustomName: string): string {
  const slot = WHATSAPP_TEMPLATE_SLOTS.find((s) => s.key === keyOrCustomName);
  if (!slot) return keyOrCustomName.trim();
  const override = process.env[slot.envVar]?.trim();
  return override || slot.defaultName;
}

export const WA_TEMPLATES = {
  get bookingConfirmed() {
    return resolveTemplateName("booking_confirmation");
  },
  get reminder24h() {
    return resolveTemplateName("appointment_reminder");
  },
  get documentReady() {
    return resolveTemplateName("prescription_ready");
  },
  get postConsultFollowup() {
    return resolveTemplateName("followup_checkin");
  },
  get bookingCancelled() {
    return resolveTemplateName("appointment_cancelled");
  },
  get paymentConfirmed() {
    return resolveTemplateName("payment_receipt");
  },
};

type RawSendResult = Sent & { code?: number };

// Low-level sender
async function _send(to: string, payload: object): Promise<RawSendResult> {
  if (!whatsappConfigured()) return { ok: false, skipped: true, error: "WhatsApp is not configured" };
  const digits = waDigits(to);
  if (!digits || digits.length < 8 || digits.length > 15) return { ok: false, error: "Invalid phone number" };
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload, to: digits }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok
    ? { ok: true, id: j.messages?.[0]?.id }
    : { ok: false, code: j.error?.code, error: j.error?.message ?? `HTTP ${r.status}` };
}

function alternateEnglishCode(code: string): string | null {
  if (code === "en") return "en_US";
  if (code === "en_US") return "en";
  return null;
}

function isTranslationError(r: RawSendResult): boolean {
  return r.code === 132001 || /translation/i.test(r.error ?? "");
}

function isParamMismatchError(r: RawSendResult): boolean {
  return r.code === 132000 || r.code === 132012 || /parameter/i.test(r.error ?? "");
}

/** Upload a PDF or image to Meta Cloud API (/media) so it can be attached directly without sharing a link. */
export async function uploadMedia(file: {
  filename: string;
  mime: string;
  bytes: Buffer;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!whatsappConfigured()) return { ok: false, error: "WhatsApp is not configured" };
  if (!isWaSupportedMedia(file.mime)) return { ok: false, error: `Unsupported WhatsApp media type: ${file.mime}` };

  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", file.mime);
  const name = safeWaFilename(file.filename);
  form.append("file", new Blob([new Uint8Array(file.bytes)], { type: file.mime }), name);

  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
    body: form,
  });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.id ? { ok: true, id: String(j.id) } : { ok: false, error: j.error?.message ?? `HTTP ${r.status}` };
}

/** Send a direct PDF document or image attachment inside the 24-hour customer window (no URL pasted in chat). */
export async function sendMediaMessage(to: string, media: WaMediaAttachment): Promise<Sent> {
  const filename = safeWaFilename(media.filename);
  if (isWaImageMime(media.mime)) {
    const r = await _send(to, {
      recipient_type: "individual",
      type: "image",
      image: {
        id: media.mediaId,
        ...(media.caption ? { caption: clean(media.caption) } : {}),
      },
    });
    return { ...r, via: "media_fallback" };
  }

  const r = await _send(to, {
    recipient_type: "individual",
    type: "document",
    document: {
      id: media.mediaId,
      filename,
      ...(media.caption ? { caption: clean(media.caption) } : {}),
    },
  });
  return { ...r, via: "media_fallback" };
}

function buildTemplateComponents(o: {
  params: string[];
  buttonToken?: string;
  mediaHeader?: WaMediaAttachment;
}): object[] {
  const components: object[] = [];
  if (o.mediaHeader) {
    components.push({
      type: "header",
      parameters: [
        isWaImageMime(o.mediaHeader.mime)
          ? { type: "image", image: { id: o.mediaHeader.mediaId } }
          : {
              type: "document",
              document: {
                id: o.mediaHeader.mediaId,
                filename: safeWaFilename(o.mediaHeader.filename),
              },
            },
      ],
    });
  }
  if (o.params.length > 0) {
    components.push({
      type: "body",
      parameters: o.params.map((t) => ({ type: "text", text: clean(t) || "-" })),
    });
  }
  if (o.buttonToken) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: o.buttonToken }],
    });
  }
  return components;
}

// Template sender (v4 rich template primary -> approved v1 legacy fallback -> direct PDF / interactive fallback)
export async function sendTemplate(o: {
  to: string;
  name: string;
  params: string[];
  /** Legacy v1 param list (used automatically while a v4 template is still pending Meta review) */
  legacyParams?: string[];
  /** Whether legacy v1 template accepts a Document header */
  legacySupportsMedia?: boolean;
  /** Dynamic part of URL button (used only if Meta template includes a URL button) */
  buttonToken?: string;
  /** Uploaded media attachment to attach directly in template Header (works 24/7 outside 24h) */
  mediaHeader?: WaMediaAttachment;
  /** Uploaded media attachment to send directly if template rejects (works cleanly inside 24h) */
  fallbackMedia?: WaMediaAttachment;
  /** Rich fallback wording (emojis + spacing) if template fails */
  fallbackText?: string;
  /** Optional Meta language code override (defaults to WHATSAPP_LANG or "en") */
  language?: string;
  /** Set false to disallow fallback when template fails */
  allowFallback?: boolean;
}): Promise<Sent> {
  const slot = WHATSAPP_TEMPLATE_SLOTS.find((s) => s.key === o.name);
  const templateUsed = resolveTemplateName(o.name);

  const sendAttempt = (tplName: string, lang: string, components: object[]) =>
    _send(o.to, {
      type: "template",
      template: {
        name: tplName,
        language: { code: lang },
        ...(components.length > 0 ? { components } : {}),
      },
    });

  // Prefer attaching PDF in header directly; fall back to button-URL layout if template uses URL button instead.
  const primaryComponents = buildTemplateComponents({
    params: o.params,
    buttonToken: o.mediaHeader ? undefined : o.buttonToken,
    mediaHeader: o.mediaHeader,
  });

  let languageUsed = o.language?.trim() || defaultWaLang();
  let r = await sendAttempt(templateUsed, languageUsed, primaryComponents);

  if (!r.ok && !o.language?.trim() && isTranslationError(r)) {
    const alt = alternateEnglishCode(languageUsed);
    if (alt) {
      const retry = await sendAttempt(templateUsed, alt, primaryComponents);
      if (retry.ok) {
        r = retry;
        languageUsed = alt;
      }
    }
  }

  // If template in Meta has URL button instead of Media header, retry automatically once.
  if (!r.ok && o.mediaHeader && o.buttonToken && isParamMismatchError(r)) {
    const urlBtnComponents = buildTemplateComponents({
      params: o.params,
      buttonToken: o.buttonToken,
    });
    const retryBtn = await sendAttempt(templateUsed, languageUsed, urlBtnComponents);
    if (retryBtn.ok) r = retryBtn;
  }

  if (r.ok) {
    return { ok: true, id: r.id, via: "template", templateUsed, languageUsed };
  }

  if (r.skipped) {
    return { ok: false, skipped: true, error: r.error, templateUsed, languageUsed };
  }

  // Zero-downtime fallback: if v4 template is still pending Meta review, send the approved v1 template (when one exists)
  if (slot && slot.legacyName && templateUsed !== slot.legacyName && (isTranslationError(r) || isParamMismatchError(r) || r.code === 132005 || /does not exist|not approved|paused/i.test(r.error ?? ""))) {
    const useLegacyMedia = o.legacySupportsMedia !== false && Boolean(o.mediaHeader) && slot.legacyName !== "booking_confirmation";
    const legacyComps = buildTemplateComponents({
      params: o.legacyParams ?? o.params,
      mediaHeader: useLegacyMedia ? o.mediaHeader : undefined,
    });
    const lr = await sendAttempt(slot.legacyName, "en", legacyComps);
    if (lr.ok) {
      return { ok: true, id: lr.id, via: "template", templateUsed: slot.legacyName, languageUsed: "en" };
    }
  }

  const tplErr = `Template "${templateUsed}" (${languageUsed}) rejected: ${r.error ?? "Unknown Meta error"}`;
  const allowFallback = o.allowFallback !== false && process.env.WHATSAPP_ALLOW_TEXT_FALLBACK !== "false";

  if (!allowFallback) {
    return { ok: false, error: tplErr, templateUsed, languageUsed };
  }

  // 1. Direct PDF / image file attachment inside 24h window (no raw URL shown in chat!)
  if (o.fallbackMedia) {
    const mf = await sendMediaMessage(o.to, o.fallbackMedia);
    if (mf.ok) {
      return {
        ok: true,
        id: mf.id,
        via: "media_fallback",
        templateUsed,
        languageUsed,
        error: `${tplErr}. Sent direct file attachment (24h window fallback).`,
      };
    }
  }

  // 2. Clean formatted fallback message
  const fallback =
    o.fallbackText?.trim() ||
    (o.params.length
      ? `Hello from *Dr. Sharmistha Bhattacharyya's Clinic* ✨\n\n${o.params.join(" · ")}${o.buttonToken ? `\n\n📄 Secure Link: https://www.drsharmisthabhattacharyya.com/d/${o.buttonToken}` : ""}`
      : "Update from *Dr. Sharmistha Bhattacharyya's Clinic*.");

  const fb = await sendTextMessage(o.to, fallback);

  if (fb.ok) {
    return {
      ok: true,
      id: fb.id,
      via: "text_fallback",
      templateUsed,
      languageUsed,
      error: `${tplErr}. Used 24h text fallback (only delivers if patient messaged in last 24h).`,
    };
  }

  return {
    ok: false,
    error: `${tplErr}; fallback also failed: ${fb.error}`,
    templateUsed,
    languageUsed,
  };
}

// Plain text (works only within 24h customer-initiated window)
export async function sendTextMessage(to: string, text: string): Promise<Sent> {
  const r = await _send(to, {
    recipient_type: "individual",
    type: "text",
    text: { preview_url: true, body: text },
  });
  return { ...r, via: "text" };
}

/** Interactive quick-reply buttons (up to 3 buttons, optional Document header — works inside 24h window). */
export async function sendInteractiveButtons(
  to: string,
  o: {
    body: string;
    footer?: string;
    buttons: { id: string; title: string }[];
    headerText?: string;
    headerMedia?: WaMediaAttachment;
  },
): Promise<Sent> {
  const header = o.headerMedia
    ? isWaImageMime(o.headerMedia.mime)
      ? { type: "image", image: { id: o.headerMedia.mediaId } }
      : { type: "document", document: { id: o.headerMedia.mediaId, filename: safeWaFilename(o.headerMedia.filename) } }
    : o.headerText
      ? { type: "text", text: o.headerText.slice(0, 60) }
      : undefined;

  const r = await _send(to, {
    recipient_type: "individual",
    type: "interactive",
    interactive: {
      type: "button",
      ...(header ? { header } : {}),
      body: { text: o.body.slice(0, 1024) },
      ...(o.footer ? { footer: { text: o.footer.slice(0, 60) } } : {}),
      action: {
        buttons: o.buttons.slice(0, 3).map((b) => ({
          type: "reply",
          reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) },
        })),
      },
    },
  });
  return { ...r, via: "media_fallback" };
}

/** Interactive CTA URL button message (tap-to-open website / Meet link — works inside 24h window). */
export async function sendCtaUrlMessage(
  to: string,
  o: {
    body: string;
    footer?: string;
    buttonText: string;
    url: string;
    headerText?: string;
    headerMedia?: WaMediaAttachment;
  },
): Promise<Sent> {
  const header = o.headerMedia
    ? isWaImageMime(o.headerMedia.mime)
      ? { type: "image", image: { id: o.headerMedia.mediaId } }
      : { type: "document", document: { id: o.headerMedia.mediaId, filename: safeWaFilename(o.headerMedia.filename) } }
    : o.headerText
      ? { type: "text", text: o.headerText.slice(0, 60) }
      : undefined;

  const r = await _send(to, {
    recipient_type: "individual",
    type: "interactive",
    interactive: {
      type: "cta_url",
      ...(header ? { header } : {}),
      body: { text: o.body.slice(0, 1024) },
      ...(o.footer ? { footer: { text: o.footer.slice(0, 60) } } : {}),
      action: {
        name: "cta_url",
        parameters: {
          display_text: o.buttonText.slice(0, 20),
          url: o.url,
        },
      },
    },
  });
  return { ...r, via: "media_fallback" };
}
