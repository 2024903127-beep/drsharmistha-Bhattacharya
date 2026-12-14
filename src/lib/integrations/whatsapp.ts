import { normalizePhone, waDigits } from "../phone";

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
    | "payment_receipt"
    | "appointment_reminder"
    | "appointment_rescheduled"
    | "appointment_cancelled"
    | "prescription_ready"
    | "report_ready"
    | "followup_checkin";
  envVar: string;
  defaultName: string;
  trigger: string;
  paramLabels: string[];
  hasUrlButton?: boolean;
};

export const WHATSAPP_TEMPLATE_SLOTS: readonly WaTemplateSlot[] = [
  {
    key: "booking_confirmation",
    envVar: "WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION",
    defaultName: "booking_confirmation",
    trigger: "Payment confirmed (with Meet link)",
    paramLabels: ["Patient name", "Service", "Date", "Time", "Meet link"],
  },
  {
    key: "payment_receipt",
    envVar: "WHATSAPP_TEMPLATE_PAYMENT_RECEIPT",
    defaultName: "payment_receipt",
    trigger: "Payment confirmed (receipt attachment)",
    paramLabels: ["Patient name", "Amount (INR)", "Receipt no."],
    hasUrlButton: true,
  },
  {
    key: "appointment_reminder",
    envVar: "WHATSAPP_TEMPLATE_REMINDER",
    defaultName: "appointment_reminder",
    trigger: "24 hours and 1 hour before consultation",
    paramLabels: ["Patient name", "Date", "Time", "Meet link"],
  },
  {
    key: "appointment_rescheduled",
    envVar: "WHATSAPP_TEMPLATE_RESCHEDULED",
    defaultName: "appointment_rescheduled",
    trigger: "Appointment rescheduled",
    paramLabels: ["Patient name", "New date", "New time", "Meet link"],
  },
  {
    key: "appointment_cancelled",
    envVar: "WHATSAPP_TEMPLATE_CANCELLED",
    defaultName: "appointment_cancelled",
    trigger: "Appointment cancelled",
    paramLabels: ["Patient name", "Original date"],
  },
  {
    key: "prescription_ready",
    envVar: "WHATSAPP_TEMPLATE_PRESCRIPTION_READY",
    defaultName: "prescription_ready",
    trigger: "Prescription sent by staff",
    paramLabels: ["Patient name"],
    hasUrlButton: true,
  },
  {
    key: "report_ready",
    envVar: "WHATSAPP_TEMPLATE_REPORT_READY",
    defaultName: "report_ready",
    trigger: "Report sent by staff",
    paramLabels: ["Patient name"],
    hasUrlButton: true,
  },
  {
    key: "followup_checkin",
    envVar: "WHATSAPP_TEMPLATE_FOLLOWUP",
    defaultName: "followup_checkin",
    trigger: "2 hours after consultation completed",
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

// ─── Low-level sender ────────────────────────────────────────────────────────
async function _send(to: string, payload: object): Promise<RawSendResult> {
  if (!whatsappConfigured()) return { ok: false, skipped: true, error: "WhatsApp is not configured" };
  const digits = waDigits(normalizePhone(to));
  if (!digits || digits.length < 10) return { ok: false, error: "Invalid phone number" };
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

// ─── Template sender (Media-header aware + direct PDF/polite fallback) ────────
export async function sendTemplate(o: {
  to: string;
  name: string;
  params: string[];
  /** Dynamic part of URL button (used only if Meta template includes a URL button) */
  buttonToken?: string;
  /** Uploaded media attachment to attach directly in template Header (works 24/7 outside 24h) */
  mediaHeader?: WaMediaAttachment;
  /** Uploaded media attachment to send directly if template rejects (works cleanly inside 24h) */
  fallbackMedia?: WaMediaAttachment;
  /** Polite fallback wording if template fails and no media fallback applies */
  fallbackText?: string;
  /** Optional Meta language code override (defaults to WHATSAPP_LANG or "en") */
  language?: string;
  /** Set false to disallow fallback when template fails */
  allowFallback?: boolean;
}): Promise<Sent> {
  const templateUsed = resolveTemplateName(o.name);

  const sendAttempt = (lang: string, components: object[]) =>
    _send(o.to, {
      type: "template",
      template: {
        name: templateUsed,
        language: { code: lang },
        ...(components.length > 0 ? { components } : {}),
      },
    });

  // Prefer attaching PDF in header directly; fall back to button-URL layout if user's template uses a URL button instead of media header.
  const primaryComponents = buildTemplateComponents({
    params: o.params,
    buttonToken: o.mediaHeader ? undefined : o.buttonToken,
    mediaHeader: o.mediaHeader,
  });

  let languageUsed = o.language?.trim() || defaultWaLang();
  let r = await sendAttempt(languageUsed, primaryComponents);

  if (!r.ok && !o.language?.trim() && isTranslationError(r)) {
    const alt = alternateEnglishCode(languageUsed);
    if (alt) {
      const retry = await sendAttempt(alt, primaryComponents);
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
    const retryBtn = await sendAttempt(languageUsed, urlBtnComponents);
    if (retryBtn.ok) r = retryBtn;
  }

  if (r.ok) {
    return { ok: true, id: r.id, via: "template", templateUsed, languageUsed };
  }

  if (r.skipped) {
    return { ok: false, skipped: true, error: r.error, templateUsed, languageUsed };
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

  // 2. Clean polite plain-text fallback
  const fallback =
    o.fallbackText?.trim() ||
    (o.params.length
      ? `Hello from Dr. Sharmistha Bhattacharyya's Clinic:\n${o.params.join(" · ")}${o.buttonToken ? `\n\nDocument link: https://drsharmisthabhattacharyya.com/d/${o.buttonToken}` : ""}`
      : "Update from Dr. Sharmistha Bhattacharyya's clinic.");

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

// ─── Plain text (works only within 24h customer-initiated window) ─────────────
export async function sendTextMessage(to: string, text: string): Promise<Sent> {
  const r = await _send(to, {
    recipient_type: "individual",
    type: "text",
    text: { body: text },
  });
  return { ...r, via: "text" };
}
