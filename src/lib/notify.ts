import "server-only";
import { db, dbConfigured } from "./db";
import {
  isWaSupportedMedia,
  sendTemplate,
  uploadMedia,
  whatsappConfigured,
  type Sent,
  type WaMediaAttachment,
} from "./integrations/whatsapp";
import { EmailService } from "./integrations/brevo";
import { docToken, getDocumentBytes } from "./documents";
import { fmtDateLong, fmtTime } from "./fmt";
import { buildPaymentDetailsParam, getClinicBankDetails, getClinicPaypalUrl, getClinicUpiId } from "./payment-qr";
import { formatMoney, type ClinicBankDetails, type CurrencyCode } from "./payment-tiers";
import { site } from "./site";

export type P = { id: string; full_name: string; phone: string; email?: string | null };
export type A = { id: string; ref: string; service: string; starts_at: string; meet_link?: string | null; mode?: string | null };
type Ctx = { a?: string; p?: string };

// Logging helper (stores readable outbound preview prefixed with "MSG:" so WhatsApp Inbox displays exact sent text)
async function record(c: Ctx, channel: "whatsapp" | "email", template: string, to: string, r: Sent, preview?: string) {
  if (!dbConfigured()) return;
  try {
    const errCol = r.error
      ? r.error
      : r.ok && channel === "whatsapp" && preview
        ? `MSG:${preview.slice(0, 1400)}`
        : null;
    await db().from("message_log").insert({
      appointment_id: c.a ?? null,
      patient_id: c.p ?? null,
      channel, template, recipient: to,
      status: r.ok ? "sent" : r.skipped ? "skipped" : "failed",
      provider_id: r.id ?? null,
      error: errCol,
    });
  } catch { /* logging must never break sending */ }
}

async function wa(
  c: Ctx,
  to: string,
  template: string,
  params: string[],
  opts?: {
    legacyParams?: string[];
    legacySupportsMedia?: boolean;
    buttonToken?: string;
    mediaHeader?: WaMediaAttachment;
    fallbackMedia?: WaMediaAttachment;
    fallbackText?: string;
  },
) {
  const r = await sendTemplate({
    to,
    name: template,
    params,
    legacyParams: opts?.legacyParams,
    legacySupportsMedia: opts?.legacySupportsMedia,
    buttonToken: opts?.buttonToken,
    mediaHeader: opts?.mediaHeader,
    fallbackMedia: opts?.fallbackMedia,
    fallbackText: opts?.fallbackText,
  }).catch((e): Sent => ({ ok: false, error: String(e) }));
  await record(c, "whatsapp", r.templateUsed ?? template, to, r, opts?.fallbackText);
  return r;
}

async function logEmail(c: Ctx, to: string | null | undefined, template: string, r: Sent) {
  if (!to) return;
  await record(c, "email", template, to, r);
}

const slot = (a: A) => [fmtDateLong(a.starts_at), fmtTime(a.starts_at)] as const;
const meet = (a: A) => a.mode === "in_person" ? "In-Person Clinic Visit (Delhi & NCR)" : a.meet_link || "Shared before your consultation";

/** Shared helper to send Payment Receipt PDF via WhatsApp + Email (used by both online checkout and manual Mark Paid). */
export async function notifyPaymentReceived(
  a: A,
  p: P,
  inv: {
    docId: string;
    invoiceNo: string;
    amountInr: number;
    currency?: CurrencyCode;
    displayAmount?: string;
    pdfBytes?: Buffer;
  },
  opts?: { skipEmail?: boolean },
): Promise<Sent[]> {
  const c = { a: a.id, p: p.id };
  const currency: CurrencyCode = inv.currency ?? "INR";
  const amountParam = currency === "USD" ? `$${inv.amountInr} USD` : String(inv.amountInr);
  const amountPretty = inv.displayAmount ?? formatMoney(inv.amountInr, currency);
  const token = await docToken(inv.docId);
  const filename = `Receipt-${inv.invoiceNo}.pdf`;
  const out: Sent[] = [];

  let uploaded: WaMediaAttachment | undefined;
  if (whatsappConfigured() && inv.pdfBytes) {
    const up = await uploadMedia({ filename, mime: "application/pdf", bytes: inv.pdfBytes }).catch(() => ({
      ok: false as const,
      id: undefined,
    }));
    if (up.ok && up.id) {
      uploaded = {
        mediaId: up.id,
        filename,
        mime: "application/pdf",
        caption:
          `Hello ${p.full_name}! 💳\n\n` +
          `Thank you — we have received your payment.\n\n` +
          `💰 *Amount Paid:* ${amountPretty}\n` +
          `🧾 *Receipt No.:* ${inv.invoiceNo}\n\n` +
          `Your official *Payment Receipt (PDF)* is attached above.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      };
    }
  }

  out.push(
    await wa(c, p.phone, "payment_receipt", [p.full_name, amountParam, inv.invoiceNo], {
      buttonToken: token,
      mediaHeader: uploaded,
      fallbackMedia: uploaded,
      fallbackText:
        `Hello ${p.full_name}! 💳\n\n` +
        `Thank you — we have received your payment.\n\n` +
        `💰 *Amount Paid:* ${amountPretty}\n` +
        `🧾 *Receipt No.:* ${inv.invoiceNo}\n` +
        `📄 *Receipt PDF:* ${site.url}/d/${token}\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`,
    }),
  );

  if (p.email && !opts?.skipEmail) {
    const r = await EmailService.sendReceipt({
      to: p.email,
      patientName: p.full_name,
      invoiceNo: inv.invoiceNo,
      amountInr: inv.amountInr,
      currency,
      displayAmount: amountPretty,
      receiptUrl: `${site.url}/d/${token}`,
      pdfBase64: inv.pdfBytes?.toString("base64"),
    }).catch((e): Sent => ({ ok: false, error: String(e) }));
    await logEmail(c, p.email, "payment_receipt", r);
    out.push(r);
  }

  return out;
}

// Booking confirmed (attaches branded Consultation Slip PDF + sends payment_instructions_v4 if unpaid, or receipt PDF if paid)
export async function notifyBookingConfirmed(
  a: A,
  p: P,
  inv: { docId: string; invoiceNo: string; amountInr: number; currency?: CurrencyCode; displayAmount?: string; pdfBytes?: Buffer } | null,
  opts?: {
    feePendingInr?: number | null;
    feeAmount?: number | null;
    feeCurrency?: CurrencyCode;
    feeDisplay?: string | null;
    consultTypeLabel?: string | null;
    bankDetails?: ClinicBankDetails | null;
    upiId?: string | null;
    paypalUrl?: string | null;
    slip?: { docId: string; slipNo: string; pdfBytes: Buffer } | null;
  },
) {
  const c = { a: a.id, p: p.id };
  const [d, t] = slot(a);
  const isInPerson = a.mode === "in_person";
  const currency: CurrencyCode = opts?.feeCurrency ?? "INR";
  const feeAmount = opts?.feeAmount ?? opts?.feePendingInr ?? 0;
  const feeDisplay = opts?.feeDisplay ?? (feeAmount ? formatMoney(feeAmount, currency) : null);
  const bankDetails = opts?.bankDetails ?? getClinicBankDetails();
  const upiId = opts?.upiId ?? getClinicUpiId();
  const paypalUrl = opts?.paypalUrl ?? getClinicPaypalUrl();
  const consultLabel = opts?.consultTypeLabel ?? (isInPerson ? "In-Person Clinic Visit" : currency === "USD" ? "International Video Consultation" : "Video Consultation (India)");
  const out: Sent[] = [];

  // Upload Consultation Slip PDF for direct WhatsApp document header attachment
  let slipMedia: WaMediaAttachment | undefined;
  if (whatsappConfigured() && opts?.slip?.pdfBytes) {
    const slipFile = `${opts.slip.slipNo}.pdf`;
    const up = await uploadMedia({ filename: slipFile, mime: "application/pdf", bytes: opts.slip.pdfBytes }).catch(() => ({
      ok: false as const,
      id: undefined,
    }));
    if (up.ok && up.id) {
      slipMedia = {
        mediaId: up.id,
        filename: slipFile,
        mime: "application/pdf",
        caption:
          `Hello ${p.full_name}! ✅\n\n` +
          `Your ${isInPerson ? "in-person clinic visit" : "online consultation"} with *Dr. Sharmistha Bhattacharyya* is confirmed.\n\n` +
          `🩺 *Procedure:* ${a.service}\n` +
          `📅 *Date:* ${d}\n` +
          `⏰ *Time:* ${t} IST\n` +
          `🔖 *Reference:* ${a.ref}\n` +
          `${isInPerson ? "📍 *Location:* Delhi & NCR" : `💻 *Google Meet:* ${meet(a)}`}\n\n` +
          `${isInPerson ? "Please arrive 10 minutes early." : "Please join 5 minutes early."} Call us at ${site.phone} for any queries.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      };
    }
  }

  // 1) WhatsApp — booking confirmation (v4 attaches dynamic Consultation Slip PDF with QR + bank/PayPal!)
  out.push(
    await wa(c, p.phone, "booking_confirmation", [p.full_name, a.service, d, t, a.ref, meet(a)], {
      legacyParams: [p.full_name, a.service, d, t, meet(a)],
      legacySupportsMedia: false,
      mediaHeader: slipMedia,
      fallbackMedia: slipMedia,
      fallbackText:
        `Hello ${p.full_name}! ✅\n\n` +
        `Your ${isInPerson ? "in-person clinic visit" : "online consultation"} with *Dr. Sharmistha Bhattacharyya* is confirmed.\n\n` +
        `🩺 *Procedure:* ${a.service}\n` +
        `📅 *Date:* ${d}\n` +
        `⏰ *Time:* ${t} IST\n` +
        `🔖 *Reference:* ${a.ref}\n` +
        `${isInPerson ? "📍 *Location:* Delhi & NCR" : `💻 *Google Meet:* ${meet(a)}`}\n\n` +
        `Call us at ${site.phone} for any queries.\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`,
    }),
  );

  // 2) WhatsApp — if paid, send Receipt PDF; if pending payment, send Payment Instructions template immediately!
  if (inv) {
    const recRes = await notifyPaymentReceived(a, p, inv, { skipEmail: true });
    out.push(...recRes);
  } else if (feeDisplay) {
    const detailsLine = buildPaymentDetailsParam({
      currency,
      amount: feeAmount,
      bank: bankDetails,
      upiId,
      paypalUrl,
    });
    const fallbackBody = currency === "USD"
      ? `Hello ${p.full_name}! 💳\n\n` +
        `To complete your *${consultLabel}* booking (*${a.ref}*), please pay the consultation fee:\n\n` +
        `💰 *Amount:* ${feeDisplay}\n` +
        `🌍 *Method:* PayPal (scan the PayPal QR code inside your attached Consultation Slip PDF${paypalUrl ? ` or open ${paypalUrl}` : ""})\n\n` +
        `Please include *${a.ref}* in your payment note and share the confirmation screenshot here so our team can send your official Paid Receipt.\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`
      : `Hello ${p.full_name}! 💳\n\n` +
        `To complete your *${consultLabel}* booking (*${a.ref}*), please pay the consultation fee:\n\n` +
        `💰 *Amount:* ${feeDisplay}\n` +
        `🏦 *Bank:* ${bankDetails.bankName}\n` +
        `👤 *Name:* ${bankDetails.holder}\n` +
        `🔢 *A/C No.:* ${bankDetails.accountNo}\n` +
        `🏛️ *IFSC:* ${bankDetails.ifsc}\n` +
        `📱 *UPI ID:* ${upiId}\n\n` +
        `You can also scan the UPI QR code inside your attached Consultation Slip PDF, then share the screenshot here to receive your official Paid Receipt.\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`;

    out.push(
      await wa(
        c,
        p.phone,
        "payment_instructions",
        [p.full_name, a.ref, consultLabel, feeDisplay, detailsLine],
        { fallbackText: fallbackBody },
      ),
    );
  }

  // 3) Email — booking confirmation (attaches Receipt PDF when paid, otherwise dynamic Consultation Slip PDF with QR!)
  if (p.email) {
    const receiptUrl = inv ? `${site.url}/d/${await docToken(inv.docId)}` : undefined;
    const r = await EmailService.sendBookingConfirmation({
      to: p.email,
      patientName: p.full_name,
      service: a.service,
      consultTypeLabel: consultLabel,
      isInPerson,
      dateLabel: d,
      timeLabel: t,
      ref: a.ref,
      meetLink: isInPerson ? null : a.meet_link,
      receiptUrl: receiptUrl ?? null,
      receiptNo: inv?.invoiceNo ?? null,
      amountInr: inv?.amountInr ?? null,
      currency: inv?.currency ?? currency,
      feePendingInr: inv ? null : (currency === "INR" ? feeAmount : null),
      feeDisplay: inv ? null : feeDisplay,
      bankDetails: inv || currency === "USD" ? null : bankDetails,
      upiId: inv || currency === "USD" ? null : upiId,
      paypalUrl: inv || currency !== "USD" ? null : paypalUrl,
      pdfBase64: inv?.pdfBytes
        ? inv.pdfBytes.toString("base64")
        : opts?.slip?.pdfBytes
          ? opts.slip.pdfBytes.toString("base64")
          : undefined,
      attachmentName: inv ? `Receipt-${inv.invoiceNo}.pdf` : `Consultation-Slip-${a.ref}.pdf`,
    }).catch((e): Sent => ({ ok: false, error: String(e) }));
    await logEmail(c, p.email, "booking_confirmation", r);
    out.push(r);
  }

  return out;
}

// Document ready (prescription / report — attaches PDF/photo directly!)
export async function notifyDocument(
  doc: { id: string; kind: string; filename?: string; mime?: string; storage_key?: string },
  p: P,
  appointmentId?: string | null,
) {
  const c = { a: appointmentId ?? undefined, p: p.id };
  const isReport = doc.kind === "report";
  const docWord = isReport ? "clinical report" : "prescription";
  const template = isReport ? "report_ready" : "prescription_ready";
  const token = await docToken(doc.id);
  const url = `${site.url}/d/${token}`;
  const filename = doc.filename || (isReport ? "clinical-report.pdf" : "prescription.pdf");
  const mime = doc.mime || "application/pdf";

  let fileBytes: Buffer | null = null;
  if (doc.storage_key) {
    fileBytes = await getDocumentBytes(doc.storage_key).catch(() => null);
  }

  // Upload file to Meta Media API so WhatsApp sends the real PDF/image directly as attachment
  let waMedia: WaMediaAttachment | undefined;
  if (whatsappConfigured() && fileBytes && isWaSupportedMedia(mime)) {
    const up = await uploadMedia({ filename, mime, bytes: fileBytes }).catch(() => ({
      ok: false as const,
      id: undefined,
    }));
    if (up.ok && up.id) {
      waMedia = {
        mediaId: up.id,
        filename,
        mime,
        caption: isReport
          ? `Hello ${p.full_name}! 📋\n\nYour clinical report from *Dr. Sharmistha Bhattacharyya's Clinic* is attached above.\n\nPlease save it for your records and reply here anytime with questions.\n\n— *Dr. Sharmistha Bhattacharyya Clinic*`
          : `Hello ${p.full_name}! 📄\n\nYour prescription & care summary from *Dr. Sharmistha Bhattacharyya* is attached above.\n\nPlease follow the schedule and home-care guidance carefully. Call us at ${site.phone} for any queries.\n\n— *Dr. Sharmistha Bhattacharyya Clinic*`,
      };
    }
  }

  const results: Sent[] = [
    await wa(c, p.phone, template, [p.full_name], {
      buttonToken: token,
      mediaHeader: waMedia,
      fallbackMedia: waMedia,
      fallbackText:
        `Hello ${p.full_name}! ${isReport ? "📋" : "📄"}\n\n` +
        `Your *${docWord}* from *Dr. Sharmistha Bhattacharyya's Clinic* is ready.\n\n` +
        `📥 *Secure PDF (valid 30 days):* ${url}\n\n` +
        `— *Dr. Sharmistha Bhattacharyya Clinic*`,
    }),
  ];

  if (p.email) {
    const r = await EmailService.sendDocumentReady({
      to: p.email,
      patientName: p.full_name,
      kind: isReport ? "report" : "prescription",
      docUrl: url,
      attachment: fileBytes
        ? { name: filename, contentBase64: fileBytes.toString("base64"), type: mime }
        : undefined,
    }).catch((e): Sent => ({ ok: false, error: String(e) }));
    await logEmail(c, p.email, template, r);
    results.push(r);
  }

  return results;
}

// Change notifications
type Change = "rescheduled" | "cancelled" | "reminder_24h" | "reminder_1h" | "followup";

export async function notifyChange(kind: Change, a: A, p: P) {
  const c = { a: a.id, p: p.id };
  const [d, t] = slot(a);
  const results: Sent[] = [];

  if (kind === "rescheduled") {
    results.push(
      await wa(c, p.phone, "appointment_rescheduled", [p.full_name, d, t, meet(a)], {
        fallbackText:
          `Hello ${p.full_name}! 🔄\n\n` +
          `Your consultation with *Dr. Sharmistha Bhattacharyya* has been rescheduled.\n\n` +
          `📅 *New Date:* ${d}\n` +
          `⏰ *New Time:* ${t} IST\n` +
          `💻 *Google Meet:* ${meet(a)}\n\n` +
          `Please join 5 minutes early. Call us at ${site.phone} for any queries.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      }),
    );
    if (p.email) {
      const r = await EmailService.sendRescheduled({ to: p.email, patientName: p.full_name, dateLabel: d, timeLabel: t, meetLink: a.meet_link })
        .catch((e): Sent => ({ ok: false, error: String(e) }));
      await logEmail(c, p.email, "appointment_rescheduled", r);
      results.push(r);
    }
  } else if (kind === "cancelled") {
    results.push(
      await wa(c, p.phone, "appointment_cancelled", [p.full_name, d], {
        fallbackText:
          `Hello ${p.full_name},\n\n` +
          `Your consultation scheduled for *${d}* with *Dr. Sharmistha Bhattacharyya* has been cancelled.\n\n` +
          `Tap here to book a fresh slot anytime: ${site.url}/book-consultation\n\n` +
          `Or call us at ${site.phone}.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      }),
    );
    if (p.email) {
      const r = await EmailService.sendCancelled({ to: p.email, patientName: p.full_name, dateLabel: d })
        .catch((e): Sent => ({ ok: false, error: String(e) }));
      await logEmail(c, p.email, "appointment_cancelled", r);
      results.push(r);
    }
  } else if (kind === "reminder_24h" || kind === "reminder_1h") {
    results.push(
      await wa(c, p.phone, "appointment_reminder", [p.full_name, d, t, meet(a)], {
        fallbackText:
          `Hello ${p.full_name}! ⏰\n\n` +
          `Friendly reminder for your upcoming consultation with *Dr. Sharmistha Bhattacharyya*.\n\n` +
          `📅 *Date:* ${d}\n` +
          `⏰ *Time:* ${t} IST\n` +
          `💻 *Google Meet:* ${meet(a)}\n\n` +
          `Please keep prior reports, medicines list, and questions ready.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      }),
    );
    if (p.email) {
      const r = await EmailService.sendReminder({
        to: p.email, patientName: p.full_name, service: a.service,
        dateLabel: d, timeLabel: t, meetLink: a.meet_link,
        hoursAhead: kind === "reminder_1h" ? 1 : 24,
      }).catch((e): Sent => ({ ok: false, error: String(e) }));
      await logEmail(c, p.email, "appointment_reminder", r);
      results.push(r);
    }
  } else if (kind === "followup") {
    results.push(
      await wa(c, p.phone, "followup_checkin", [p.full_name], {
        fallbackText:
          `Hello ${p.full_name}! 💙\n\n` +
          `Thank you for consulting with *Dr. Sharmistha Bhattacharyya*.\n\n` +
          `If you have any questions about your personalised plan, investigations, or next steps, simply reply here or call us at ${site.phone}.\n\n` +
          `— *Dr. Sharmistha Bhattacharyya Clinic*`,
      }),
    );
    if (p.email) {
      const r = await EmailService.sendFollowUp({ to: p.email, patientName: p.full_name })
        .catch((e): Sent => ({ ok: false, error: String(e) }));
      await logEmail(c, p.email, "followup_checkin", r);
      results.push(r);
    }
  }

  return results;
}

// Clinic-side alert
export async function notifyClinic(subject: string, html: string) {
  const to = process.env.CLINIC_NOTIFY_EMAIL;
  if (!to) return;
  const { sendEmail, emailLayout } = await import("./integrations/brevo");
  await sendEmail({ to, subject, html: emailLayout(subject, html) });
}
