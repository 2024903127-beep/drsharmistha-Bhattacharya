import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiSession } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { audit } from "@/lib/audit";
import { saveDocument } from "@/lib/documents";
import { fmtDateLong, fmtTime } from "@/lib/fmt";
import { buildInvoicePdf } from "@/lib/invoice";
import { notifyPaymentReceived } from "@/lib/notify";
import { resolveApptPaymentInfo } from "@/lib/payment-tiers";

export const maxDuration = 60;

const bodySchema = z.object({
  method: z.enum(["upi", "bank", "cash", "card", "paypal"]).default("upi"),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const s = await apiSession("billing", "appointments", "schedule");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!dbConfigured()) return NextResponse.json({ ok: false, error: "Connect the database first." }, { status: 503 });

  const id = (await params).id;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Choose a valid payment method." }, { status: 400 });
  }
  const method = parsed.data.method;

  const { data: appt } = await db()
    .from("appointments")
    .select("*, patients(*), payments(id,status,invoice_no)")
    .eq("id", id)
    .maybeSingle();

  if (!appt) return NextResponse.json({ ok: false, error: "Appointment not found." }, { status: 404 });
  if (appt.status === "cancelled" || appt.status === "expired") {
    return NextResponse.json({ ok: false, error: "Cannot mark a cancelled or expired appointment as paid." }, { status: 409 });
  }

  const existingPaid = (appt.payments ?? []).find((p: { status?: string }) => p.status === "captured");
  if (existingPaid) {
    return NextResponse.json({ ok: false, error: "This appointment is already marked as Paid." }, { status: 409 });
  }

  const patient = Array.isArray(appt.patients) ? appt.patients[0] : appt.patients;
  if (!patient) return NextResponse.json({ ok: false, error: "Patient record missing." }, { status: 500 });

  const payInfo = resolveApptPaymentInfo(appt.fee_paise, appt.attribution, appt.mode);
  const { data: no } = await db().rpc("next_invoice_no");
  const invoiceNo = String(no || `INV-${new Date().getFullYear()}-${randomUUID().slice(0, 4).toUpperCase()}`);
  const manualRef = `MANUAL-${appt.ref}-${randomUUID().slice(0, 6).toUpperCase()}`;

  const { data: payRow, error: payErr } = await db()
    .from("payments")
    .insert({
      appointment_id: appt.id,
      rzp_order_id: manualRef,
      amount_paise: payInfo.unitAmount,
      status: "captured",
      method,
      invoice_no: invoiceNo,
      captured_at: new Date().toISOString(),
      raw: {
        manual: true,
        currency: payInfo.currency,
        displayAmount: payInfo.display,
        markedBy: s.name,
        markedById: s.uid,
      },
    })
    .select("id")
    .single();

  if (payErr || !payRow) {
    return NextResponse.json({ ok: false, error: "Could not record payment." }, { status: 500 });
  }

  // If the appointment was held awaiting payment, promote it to confirmed.
  if (appt.status === "held") {
    await db()
      .from("appointments")
      .update({ status: "confirmed", confirmed_at: new Date().toISOString(), hold_expires_at: null })
      .eq("id", appt.id);
  }

  // Build official Paid Receipt PDF (also includes slot, booking ref & Meet link / clinic location) and send via WhatsApp + Email.
  let notified = false;
  let pdfError = "";
  try {
    const pdf = await buildInvoicePdf({
      invoiceNo,
      date: fmtDateLong(new Date()),
      patient: patient.full_name,
      phone: patient.phone,
      email: patient.email ?? null,
      service: appt.service,
      serviceLabel: `${payInfo.label} — ${appt.service}`,
      slot: `${fmtDateLong(appt.starts_at)}, ${fmtTime(appt.starts_at)} IST`,
      bookingRef: appt.ref,
      meetLink: payInfo.isInPerson ? null : (appt.meet_link ?? null),
      isInPerson: payInfo.isInPerson,
      amountInr: payInfo.amount,
      currency: payInfo.currency,
      displayAmount: payInfo.display,
      paymentId: manualRef,
      method,
    });
    const doc = await saveDocument({
      patientId: patient.id,
      appointmentId: appt.id,
      kind: "invoice",
      filename: `${invoiceNo}.pdf`,
      mime: "application/pdf",
      bytes: pdf,
    });
    const sent = await notifyPaymentReceived(
      { id: appt.id, ref: appt.ref, service: appt.service, starts_at: appt.starts_at, meet_link: appt.meet_link, mode: appt.mode },
      patient,
      { docId: doc.id, invoiceNo, amountInr: payInfo.amount, currency: payInfo.currency, displayAmount: payInfo.display, pdfBytes: pdf },
    );
    notified = sent.some((r) => r.ok);
  } catch (e) {
    pdfError = (e as Error).message || String(e);
    await audit(s, "manual_receipt_failed", "payment", payRow.id, { error: String(e) });
  }

  await audit(s, "marked_appointment_paid", "appointment", appt.id, {
    ref: appt.ref,
    invoiceNo,
    method,
    currency: payInfo.currency,
    amount: payInfo.display,
  });

  return NextResponse.json({
    ok: true,
    invoiceNo,
    notified,
    summary: pdfError
      ? `Marked Paid (${payInfo.display}), but receipt PDF failed: ${pdfError}`
      : `Marked Paid (${payInfo.display}, ${method.toUpperCase()}). Receipt ${invoiceNo}${notified ? " sent to patient on WhatsApp & email." : " saved (delivery skipped/failed — check Audit/Messages)."}`,
  });
}
