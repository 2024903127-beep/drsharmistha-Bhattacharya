import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { bookingSchema } from "@/lib/validation";
import { availableSlots, confirmDirectBooking, createHold, releaseHold, slotStart } from "@/lib/booking";
import { db, dbConfigured } from "@/lib/db";
import { allow, clientIp } from "@/lib/ratelimit";
import { createOrder, razorpayConfigured } from "@/lib/integrations/razorpay";
import { getClinicBankDetails, getClinicPaypalUrl, getClinicUpiId, getPaymentQrPublicPath } from "@/lib/payment-qr";
import { CONSULT_TIERS, resolveConsultType } from "@/lib/payment-tiers";

export const maxDuration = 60;

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

export async function POST(req: Request) {
  const parsed = bookingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your details", 400);
  const b = parsed.data;
  if (b.website_hp) return NextResponse.json({ ok: true, demo: true, bookingRef: "BK-OK" }); // honeypot: bots see success
  if (!(await allow(`book:${clientIp(req)}`, 8, 600))) return fail("Too many attempts. Please wait a few minutes or call us.", 429);
  if (slotStart(b.date, b.time).getTime() < Date.now() + 5 * 60_000) return fail("Choose a time in the future.", 400);
  if (!(await availableSlots(b.date, 5)).includes(b.time)) return fail("That time is not available. Choose another slot.", 409);

  // Price, currency, and mode are decided strictly on the server from consultType
  const consultType = resolveConsultType(b.consultType);
  const tier = CONSULT_TIERS[consultType];
  const amount = tier.unitAmount;
  const bankDetails = tier.currency === "INR" ? getClinicBankDetails() : null;
  const upiId = tier.currency === "INR" ? getClinicUpiId() : null;
  const paypalUrl = tier.currency === "USD" ? (getClinicPaypalUrl() || null) : null;
  const qrImageUrl = getPaymentQrPublicPath(tier.currency);

  const paymentMeta = {
    consultType: tier.key,
    consultTypeLabel: tier.label,
    isInPerson: tier.mode === "in_person",
    amount,
    currency: tier.currency,
    feeAmount: tier.amount,
    feeDisplay: tier.display,
    feeInr: tier.currency === "INR" ? tier.amount : null,
    bankDetails,
    upiId,
    paypalUrl,
    qrImageUrl,
  };

  if (!dbConfigured()) {
    if (process.env.NODE_ENV === "production") return fail("Online booking is not available right now. Please call us.", 503);
    return NextResponse.json({
      ok: true,
      demo: true,
      direct: true,
      feeNotice: true,
      bookingRef: `BK-${randomUUID().slice(0, 8).toUpperCase()}`,
      ...paymentMeta,
    });
  }

  // Direct booking (no Razorpay checkout) for International USD bookings (PayPal) OR while Razorpay keys are not set
  if (tier.currency === "USD" || !razorpayConfigured()) {
    const booked = await confirmDirectBooking(b, amount);
    if (!("appt" in booked)) return booked.taken ? fail("That time was just taken. Choose another slot.", 409) : fail("Could not reserve the slot. Please try again.", 500);
    return NextResponse.json({
      ok: true,
      direct: true,
      feeNotice: true,
      bookingRef: booked.appt.ref,
      ...paymentMeta,
    });
  }

  const hold = await createHold(b, amount);
  if (!("appt" in hold)) return hold.taken ? fail("That time was just taken. Choose another slot.", 409) : fail("Could not reserve the slot. Please try again.", 500);
  try {
    const order = await createOrder(amount, hold.appt.ref, { bookingRef: hold.appt.ref, service: b.service, consultType: tier.key });
    await db().from("payments").insert({ appointment_id: hold.appt.id, rzp_order_id: order.id, amount_paise: amount });
    return NextResponse.json({
      ok: true,
      demo: false,
      bookingRef: hold.appt.ref,
      orderId: order.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      ...paymentMeta,
    });
  } catch {
    await releaseHold(hold.appt.id);
    return fail("Could not start payment. Please try again.", 502);
  }
}
