import "server-only";
import QRCode from "qrcode";
import {
  DEFAULT_CLINIC_BANK,
  DEFAULT_CLINIC_UPI_ID,
  PAYPAL_QR_PUBLIC_PATH,
  UPI_QR_PUBLIC_PATH,
  type ClinicBankDetails,
  type ConsultType,
  type CurrencyCode,
} from "./payment-tiers";
import { PAYPAL_QR_DATA_URL, UPI_QR_DATA_URL } from "./payment-qr-assets";

export function getClinicBankDetails(): ClinicBankDetails {
  return {
    bankName: process.env.CLINIC_BANK_NAME?.trim() || DEFAULT_CLINIC_BANK.bankName,
    holder: process.env.CLINIC_BANK_HOLDER?.trim() || DEFAULT_CLINIC_BANK.holder,
    accountNo: process.env.CLINIC_BANK_ACCOUNT?.trim() || DEFAULT_CLINIC_BANK.accountNo,
    ifsc: process.env.CLINIC_BANK_IFSC?.trim() || DEFAULT_CLINIC_BANK.ifsc,
  };
}

export function getClinicUpiId(): string {
  return process.env.CLINIC_UPI_ID?.trim() || DEFAULT_CLINIC_UPI_ID;
}

export function getClinicPaypalUrl(): string {
  return process.env.CLINIC_PAYPAL_URL?.trim() || "";
}

export function getPaymentQrPublicPath(currency: CurrencyCode): string {
  return currency === "USD" ? PAYPAL_QR_PUBLIC_PATH : UPI_QR_PUBLIC_PATH;
}

export function buildUpiUri(o: { upiId: string; holder: string; amount: number; ref: string }): string {
  const q = new URLSearchParams({
    pa: o.upiId,
    pn: o.holder,
    am: String(o.amount),
    cu: "INR",
    tn: `Consultation ${o.ref}`,
  });
  return `upi://pay?${q.toString()}`;
}

export function buildPaypalCheckoutUrl(baseUrl: string, amount: number): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\/(www\.)?paypal\.me\/[^/]+$/i.test(trimmed)) {
    return `${trimmed}/${amount}USD`;
  }
  return trimmed;
}

/**
 * Returns the authentic bundled QR data URL (guaranteed to work inside Vercel serverless functions
 * for @react-pdf/renderer and WhatsApp media upload). Only generates a fresh QR if an explicit
 * custom CLINIC_UPI_ID or CLINIC_PAYPAL_URL env override differs from the default card.
 */
export async function getPaymentQrDataUrl(o: {
  consultType: ConsultType;
  amount: number;
  currency: CurrencyCode;
  ref: string;
}): Promise<string> {
  if (o.currency === "USD" || o.consultType === "international") {
    const customPaypal = getClinicPaypalUrl();
    if (customPaypal && process.env.USE_DYNAMIC_PAYPAL_QR === "true") {
      const url = buildPaypalCheckoutUrl(customPaypal, o.amount);
      return QRCode.toDataURL(url, {
        width: 320,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#0e1a2b", light: "#ffffff" },
      });
    }
    return PAYPAL_QR_DATA_URL;
  }

  const customUpi = process.env.CLINIC_UPI_ID?.trim();
  if (customUpi && customUpi !== DEFAULT_CLINIC_UPI_ID) {
    const bank = getClinicBankDetails();
    const uri = buildUpiUri({ upiId: customUpi, holder: bank.holder, amount: o.amount, ref: o.ref });
    return QRCode.toDataURL(uri, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0e1a2b", light: "#ffffff" },
    });
  }

  return UPI_QR_DATA_URL;
}

/** Compact single-line summary safe for Meta WhatsApp template parameters (no newlines). */
export function buildPaymentDetailsParam(o: {
  currency: CurrencyCode;
  amount: number;
  bank: ClinicBankDetails;
  upiId: string;
  paypalUrl: string;
}): string {
  if (o.currency === "USD") {
    if (o.paypalUrl) {
      return `PayPal: ${buildPaypalCheckoutUrl(o.paypalUrl, o.amount)} · Or scan the PayPal QR code attached in your Consultation Slip PDF`;
    }
    return "Scan the PayPal QR code shown on your booking page and inside your Consultation Slip PDF (send payment screenshot on WhatsApp after paying)";
  }
  const parts = [
    `UPI: ${o.upiId}`,
    `${o.bank.bankName} A/C ${o.bank.accountNo}`,
    `IFSC ${o.bank.ifsc}`,
    `Name: ${o.bank.holder}`,
  ];
  return parts.join(" · ");
}

export function dataUrlToBuffer(dataUrl: string): { bytes: Buffer; mime: string } {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  return { mime: m[1], bytes: Buffer.from(m[2], "base64") };
}
