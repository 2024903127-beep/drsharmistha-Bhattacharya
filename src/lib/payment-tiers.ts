export type ConsultType = "video" | "in_person" | "international";
export type CurrencyCode = "INR" | "USD";

export type ConsultTier = {
  key: ConsultType;
  mode: "online" | "in_person";
  amount: number; // Whole rupees for INR, whole USD for USD
  currency: CurrencyCode;
  unitAmount: number; // Paise for INR (amount * 100), cents for USD (amount * 100)
  display: string; // e.g. "₹1,000", "₹1,500", "$40 USD"
  shortDisplay: string; // e.g. "₹1,000", "₹1,500", "$40"
  shortLabel: string;
  label: string;
  subLabel: string;
};

export type ClinicBankDetails = {
  bankName: string;
  holder: string;
  accountNo: string;
  ifsc: string;
};

export const DEFAULT_CLINIC_BANK: ClinicBankDetails = {
  bankName: "HDFC Bank",
  holder: "Dr. Sharmistha Bhattacharyya",
  accountNo: "50100822601881",
  ifsc: "HDFC0000279",
};

export const DEFAULT_CLINIC_UPI_ID = "bsharmi01-1@oksbi";
export const UPI_QR_PUBLIC_PATH = "/assets/upi-qr.jpg";
export const PAYPAL_QR_PUBLIC_PATH = "/assets/paypal-qr.jpg";

export const CONSULT_TIERS: Record<ConsultType, ConsultTier> = {
  video: {
    key: "video",
    mode: "online",
    amount: 1000,
    currency: "INR",
    unitAmount: 100000,
    display: "₹1,000",
    shortDisplay: "₹1,000",
    shortLabel: "Video Consultation",
    label: "Video Consultation (India)",
    subLabel: "Google Meet · 1:1 private session",
  },
  in_person: {
    key: "in_person",
    mode: "in_person",
    amount: 1500,
    currency: "INR",
    unitAmount: 150000,
    display: "₹1,500",
    shortDisplay: "₹1,500",
    shortLabel: "In-Person Visit",
    label: "In-Person Clinic Visit",
    subLabel: "Delhi & NCR · Personal examination",
  },
  international: {
    key: "international",
    mode: "online",
    amount: 40,
    currency: "USD",
    unitAmount: 4000,
    display: "$40 USD",
    shortDisplay: "$40",
    shortLabel: "International Video",
    label: "International / Foreign Patient",
    subLabel: "Google Meet · Pay via PayPal",
  },
};

export const CONSULT_TYPE_LIST: readonly ConsultTier[] = [
  CONSULT_TIERS.video,
  CONSULT_TIERS.in_person,
  CONSULT_TIERS.international,
] as const;

export function resolveConsultType(raw?: unknown): ConsultType {
  if (raw === "in_person" || raw === "international" || raw === "video") return raw;
  return "video";
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  if (currency === "USD") {
    return `$${amount.toLocaleString("en-US")} USD`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatMoneyShort(amount: number, currency: CurrencyCode): string {
  if (currency === "USD") {
    return `$${amount.toLocaleString("en-US")}`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatMoneyDecimal(amount: number, currency: CurrencyCode): string {
  if (currency === "USD") {
    return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
  }
  return `₹${amount.toLocaleString("en-IN")}.00`;
}

export type ApptPaymentInfo = {
  consultType: ConsultType;
  currency: CurrencyCode;
  amount: number;
  unitAmount: number;
  display: string;
  shortDisplay: string;
  label: string;
  isInPerson: boolean;
  isInternational: boolean;
};

/** Resolve authoritative fee, currency, and consultation type for new or legacy appointments. */
export function resolveApptPaymentInfo(
  feePaise: number | null | undefined,
  attribution?: Record<string, unknown> | null,
  mode?: string | null,
): ApptPaymentInfo {
  const attrType = attribution?.consult_type;
  const attrCur = attribution?.fee_currency;

  const isInternational = attrType === "international" || attrCur === "USD";
  const isInPerson = !isInternational && (attrType === "in_person" || mode === "in_person");

  const consultType: ConsultType = isInternational ? "international" : isInPerson ? "in_person" : "video";
  const tier = CONSULT_TIERS[consultType];
  const currency: CurrencyCode = isInternational ? "USD" : "INR";

  const unitAmount =
    typeof feePaise === "number" && feePaise > 0 ? Math.round(feePaise) : tier.unitAmount;
  const amount = Math.round(unitAmount / 100);

  return {
    consultType,
    currency,
    amount,
    unitAmount,
    display: formatMoney(amount, currency),
    shortDisplay: formatMoneyShort(amount, currency),
    label: tier.label,
    isInPerson,
    isInternational,
  };
}
