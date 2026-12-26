import "server-only";
import { renderReceiptPdf, type ReceiptData } from "./pdf";
import type { CurrencyCode } from "./payment-tiers";

/** Build the official payment receipt PDF (INR or USD). */
export async function buildInvoicePdf(o: {
  invoiceNo: string;
  date: string;
  patient: string;
  phone: string;
  email?: string | null;
  service: string;
  serviceLabel?: string;
  slot: string;
  bookingRef?: string | null;
  meetLink?: string | null;
  isInPerson?: boolean;
  amountInr: number;
  currency?: CurrencyCode;
  displayAmount?: string;
  paymentId: string;
  method?: string;
}): Promise<Buffer> {
  const data: ReceiptData = {
    invoiceNo: o.invoiceNo,
    date: o.date,
    patient: o.patient,
    phone: o.phone,
    email: o.email,
    service: o.service,
    serviceLabel: o.serviceLabel,
    slot: o.slot,
    bookingRef: o.bookingRef,
    meetLink: o.meetLink,
    isInPerson: o.isInPerson,
    amountInr: o.amountInr,
    currency: o.currency,
    displayAmount: o.displayAmount,
    paymentId: o.paymentId,
    method: o.method,
  };
  return renderReceiptPdf(data);
}
