import "server-only";
import { Document, Image, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { createElement as h } from "react";
import { type ClinicBankDetails, type CurrencyCode } from "./payment-tiers";

// Standard PDF Helvetica (WinAnsi) lacks the ₹ glyph (U+20B9), so render "Rs. " for crisp output everywhere.
const pdfSafeMoney = (s: string) => s.replace(/₹\s*/g, "Rs. ");
const formatPdfMoneyDecimal = (amount: number, currency: CurrencyCode) =>
  currency === "USD"
    ? `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
    : `Rs. ${amount.toLocaleString("en-IN")}.00`;

// Brand colours (Dr. Sharmistha — Midnight Navy & Champagne)
const NAVY      = "#16263b";
const NAVY_D    = "#0e1a2b";
const NAVY_L    = "#eef1f5";
const GOLD      = "#c6a97a";
const INK_900   = "#0f172a";
const INK_700   = "#334155";
const INK_500   = "#64748b";
const INK_300   = "#cbd5e1";
const CREAM     = "#f9f6f0";
const GREEN_BG  = "#ecfdf5";
const GREEN_BD  = "#a7f3d0";
const GREEN_TXT = "#047857";
const AMBER_BG  = "#fffbeb";
const AMBER_BD  = "#fcd34d";
const AMBER_TXT = "#92400e";

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 40, paddingHorizontal: 34, fontSize: 8.5, fontFamily: "Helvetica", color: INK_700, backgroundColor: "#fff" },

  // Header
  headerRow:   { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 2, borderBottomColor: GOLD, paddingBottom: 11, marginBottom: 13 },
  orgName:     { fontSize: 15, fontFamily: "Helvetica-Bold", color: NAVY_D, letterSpacing: 0.3 },
  orgSub:      { fontSize: 7.5, color: INK_500, marginTop: 2 },
  badge:       { backgroundColor: NAVY_L, borderWidth: 1, borderColor: NAVY, borderRadius: 6, paddingVertical: 3, paddingHorizontal: 8, marginBottom: 3 },
  badgeText:   { fontSize: 8.5, fontFamily: "Helvetica-Bold", color: NAVY_D, textTransform: "uppercase", letterSpacing: 0.5 },
  docCode:     { fontSize: 9, fontFamily: "Helvetica-Bold", color: INK_900 },
  docDate:     { fontSize: 7, color: INK_500, marginTop: 1 },

  // Cards
  card:        { backgroundColor: CREAM, borderWidth: 1, borderColor: INK_300, borderRadius: 8, padding: 9, marginBottom: 9 },
  cardHL:      { backgroundColor: NAVY_L, borderWidth: 1, borderColor: GOLD, borderRadius: 8, padding: 9, marginBottom: 9 },
  cardPay:     { backgroundColor: "#fff", borderWidth: 1.2, borderColor: NAVY, borderRadius: 8, padding: 10, marginBottom: 9 },
  cardTitle:   { fontSize: 8, fontFamily: "Helvetica-Bold", color: NAVY_D, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5, borderBottomWidth: 1, borderBottomColor: INK_300, paddingBottom: 3 },

  // Grid
  row:   { flexDirection: "row", alignItems: "flex-start" },
  col2:  { flex: 1, paddingRight: 8 },
  col3:  { flex: 1, paddingRight: 6 },

  // Fields
  label:     { fontSize: 6.75, fontFamily: "Helvetica-Bold", color: INK_500, textTransform: "uppercase", letterSpacing: 0.3, marginBottom: 1.5 },
  value:     { fontSize: 8.5, color: INK_900, marginBottom: 4 },
  valueBold: { fontSize: 8.75, fontFamily: "Helvetica-Bold", color: INK_900, marginBottom: 4 },

  // Amount summary
  amtRow:   { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6, borderTopWidth: 1, borderTopColor: INK_300, marginTop: 2 },
  amtLabel: { fontSize: 11.5, fontFamily: "Helvetica-Bold", color: INK_900 },
  amtValue: { fontSize: 13.5, fontFamily: "Helvetica-Bold", color: NAVY_D },

  // Status badges
  paidBadge:    { backgroundColor: GREEN_BG, borderWidth: 1, borderColor: GREEN_BD, borderRadius: 4, paddingVertical: 2, paddingHorizontal: 7, alignSelf: "flex-start", marginTop: 1 },
  paidText:     { fontSize: 7.25, fontFamily: "Helvetica-Bold", color: GREEN_TXT },
  pendingBadge: { backgroundColor: AMBER_BG, borderWidth: 1, borderColor: AMBER_BD, borderRadius: 4, paddingVertical: 2, paddingHorizontal: 7, alignSelf: "flex-start", marginTop: 2 },
  pendingText:  { fontSize: 7.25, fontFamily: "Helvetica-Bold", color: AMBER_TXT },

  // Payment QR box
  payRow:     { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  payLeft:    { flex: 1, paddingRight: 12 },
  payFeeBox:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: CREAM, borderWidth: 1, borderColor: GOLD, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 9, marginBottom: 7 },
  payFeeLbl:  { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: INK_700, textTransform: "uppercase" },
  payFeeVal:  { fontSize: 13.5, fontFamily: "Helvetica-Bold", color: NAVY_D },
  bankRow:    { flexDirection: "row", marginBottom: 2.5 },
  bankKey:    { width: 88, fontSize: 7.5, fontFamily: "Helvetica-Bold", color: INK_500 },
  bankVal:    { flex: 1, fontSize: 8.25, fontFamily: "Helvetica-Bold", color: INK_900 },
  qrWrap:     { width: 128, alignItems: "center", backgroundColor: CREAM, borderWidth: 1, borderColor: INK_300, borderRadius: 8, padding: 6 },
  qrImgUpi:   { width: 102, height: 142, objectFit: "contain" },
  qrImgPp:    { width: 112, height: 112, objectFit: "contain" },
  qrCap:      { fontSize: 7, fontFamily: "Helvetica-Bold", color: NAVY_D, marginTop: 4, textAlign: "center" },
  qrSubCap:   { fontSize: 6.25, color: INK_500, marginTop: 1, textAlign: "center" },

  // Footer
  footer:     { position: "absolute", bottom: 18, left: 34, right: 34, borderTopWidth: 1, borderTopColor: INK_300, paddingTop: 5, flexDirection: "row", justifyContent: "space-between" },
  footerText: { fontSize: 6.75, color: INK_500 },

  // Sign-off
  signoffRow:   { flexDirection: "row", justifyContent: "flex-end", alignItems: "flex-end", marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: INK_300 },
  signoffBox:   { alignItems: "center", width: 185 },
  signoffLine:  { width: "100%", borderBottomWidth: 1, borderBottomColor: INK_900, marginBottom: 3 },
  signoffTitle: { fontSize: 7.75, fontFamily: "Helvetica-Bold", color: INK_900, textAlign: "center" },
  signoffSub:   { fontSize: 6.75, color: INK_500, textAlign: "center" },

  note: { fontSize: 7.5, color: INK_500, marginTop: 6, fontStyle: "italic" },
});

function Header(docType: string, docCode: string, dateStr: string) {
  return h(View, { style: s.headerRow },
    h(View, {},
      h(Text, { style: s.orgName }, "Dr. Sharmistha Bhattacharyya"),
      h(Text, { style: s.orgSub }, "Plastic and Aesthetic Surgery · Delhi & NCR  |  DMC Reg. No. 76143"),
      h(Text, { style: s.orgSub }, "+91 96672 07009  |  consultations@drsharmisthabhattacharyya.com"),
    ),
    h(View, { style: { alignItems: "flex-end" } },
      h(View, { style: s.badge }, h(Text, { style: s.badgeText }, docType)),
      h(Text, { style: s.docCode }, docCode),
      h(Text, { style: s.docDate }, `Issued: ${dateStr}`),
    ),
  );
}

function Footer(docCode: string) {
  const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return h(View, { style: s.footer, fixed: true },
    h(Text, { style: s.footerText }, "Dr. Sharmistha Bhattacharyya  •  Confidential Medical Document"),
    h(Text, { style: s.footerText }, `${docCode}  •  Printed ${now} IST`),
  );
}

// =============================================================================
// 1.  PAYMENT RECEIPT PDF (INR or USD)
// =============================================================================

export interface ReceiptData {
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
  amountInr: number; // Whole amount (INR or USD when currency === "USD")
  currency?: CurrencyCode;
  displayAmount?: string;
  paymentId: string;
  method?: string;
}

export async function renderReceiptPdf(data: ReceiptData): Promise<Buffer> {
  const currency: CurrencyCode = data.currency ?? "INR";
  const formattedAmt = data.displayAmount ? pdfSafeMoney(data.displayAmount) : formatPdfMoneyDecimal(data.amountInr, currency);
  const serviceText = data.serviceLabel ?? `Online video consultation — ${data.service}`;
  const methodLabel = data.method
    ? ({ upi: "UPI", bank: "HDFC Bank Transfer", cash: "Cash", card: "Card", paypal: "PayPal" }[data.method.toLowerCase()] ?? data.method.toUpperCase())
    : "Online";

  const rows: [string, string][] = [
    ["Receipt no.", data.invoiceNo],
    ...(data.bookingRef ? [["Booking reference", data.bookingRef] as [string, string]] : []),
    ["Date issued", data.date],
    ["Patient", data.patient],
    ["Phone / WhatsApp", data.phone],
    ...(data.email ? [["Email", data.email] as [string, string]] : []),
    ["Service", serviceText],
    ["Consultation time", data.slot],
    ...(data.isInPerson
      ? [["Location", "NABH-Accredited Surgical Centre · Delhi & NCR"] as [string, string]]
      : data.meetLink
        ? [["Google Meet link", data.meetLink] as [string, string]]
        : []),
    ["Payment ref. / ID", data.paymentId],
    ["Payment method", methodLabel],
  ];

  const doc = h(Document, { title: `Receipt — ${data.invoiceNo}` },
    h(Page, { size: "A4", style: s.page },
      Header("Payment Receipt", data.invoiceNo, data.date),

      h(View, { style: s.card },
        h(Text, { style: s.cardTitle }, "Receipt Details"),
        ...rows.map(([k, v]) =>
          h(View, { style: s.row, key: k },
            h(View, { style: s.col2 },
              h(Text, { style: s.label }, k),
              h(Text, { style: s.value }, v),
            ),
          )
        ),
      ),

      h(View, { style: s.cardHL },
        h(View, { style: s.amtRow },
          h(Text, { style: s.amtLabel }, "Amount Paid"),
          h(Text, { style: s.amtValue }, formattedAmt),
        ),
        h(View, { style: s.paidBadge }, h(Text, { style: s.paidText }, "● PAID IN FULL")),
      ),

      h(View, { style: s.signoffRow },
        h(View, { style: s.signoffBox },
          h(View, { style: { height: 26 } }),
          h(View, { style: s.signoffLine }),
          h(Text, { style: s.signoffTitle }, "Authorised Signatory"),
          h(Text, { style: s.signoffSub }, "Dr. Sharmistha Bhattacharyya Clinic"),
        ),
      ),

      h(Text, { style: s.note }, "This is a computer-generated receipt and does not require a physical signature."),

      Footer(data.invoiceNo),
    ),
  );

  return Buffer.from(await renderToBuffer(doc));
}

// =============================================================================
// 2.  CONSULTATION SLIP PDF (Dynamic tier: Video ₹1,000 / In-Person ₹1,500 / Intl $40)
// =============================================================================

export interface ConsultationSlipData {
  slipNo: string;
  date: string;
  patientName: string;
  phone: string;
  email?: string | null;
  service: string;
  slot: string;
  meetLink?: string | null;
  ref: string;
  mode?: "online" | "in_person";
  consultTypeLabel?: string;
  feeDisplay?: string;
  currency?: CurrencyCode;
  paymentStatus?: "PAID" | "PENDING";
  bankDetails?: ClinicBankDetails | null;
  upiId?: string | null;
  paypalUrl?: string | null;
  qrDataUrl?: string | null;
}

export async function renderConsultationSlipPdf(data: ConsultationSlipData): Promise<Buffer> {
  const isInPerson = data.mode === "in_person";
  const currency: CurrencyCode = data.currency ?? "INR";
  const isUsd = currency === "USD";
  const isPaid = data.paymentStatus === "PAID";
  const consultLabel = data.consultTypeLabel ?? (isInPerson ? "In-Person Clinic Visit" : isUsd ? "International Video Consultation" : "Video Consultation (India)");
  const feeDisplay = pdfSafeMoney(data.feeDisplay ?? (isUsd ? "$40 USD" : isInPerson ? "Rs. 1,500" : "Rs. 1,000"));

  const instructions = isInPerson
    ? "1. Please arrive at the clinic 10 minutes before your scheduled appointment time.\n" +
      "2. Carry any recent medical reports, scans, medications list, or prior prescriptions.\n" +
      "3. Share your payment screenshot on WhatsApp (+91 78387 56141) to mark your slot Paid.\n" +
      "4. For directions or rescheduling, contact us on +91 96672 07009 (12 hrs notice preferred)."
    : "1. Please join the Google Meet link 2–3 minutes before your scheduled time.\n" +
      "2. Ensure you are in a quiet, well-lit space with a stable internet connection.\n" +
      "3. Share your payment screenshot on WhatsApp (+91 78387 56141) after completing payment.\n" +
      "4. Keep recent medical reports, photos, or prior prescriptions ready to share on screen.";

  const doc = h(Document, { title: `Consultation Slip — ${data.slipNo}` },
    h(Page, { size: "A4", style: s.page },
      Header("Consultation Slip", data.slipNo, data.date),

      // Patient info
      h(View, { style: s.card },
        h(Text, { style: s.cardTitle }, "Patient Information"),
        h(View, { style: s.row },
          h(View, { style: s.col3 },
            h(Text, { style: s.label }, "Patient Name"),
            h(Text, { style: s.valueBold }, data.patientName),
          ),
          h(View, { style: s.col3 },
            h(Text, { style: s.label }, "Phone / WhatsApp"),
            h(Text, { style: s.value }, data.phone),
          ),
          h(View, { style: s.col3 },
            h(Text, { style: s.label }, "Email"),
            h(Text, { style: s.value }, data.email ?? "—"),
          ),
        ),
      ),

      // Appointment details
      h(View, { style: s.cardHL },
        h(Text, { style: s.cardTitle }, "Appointment Details"),
        h(View, { style: s.row },
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, "Consultation Type"),
            h(Text, { style: s.valueBold }, consultLabel),
          ),
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, "Procedure / Interest"),
            h(Text, { style: s.valueBold }, data.service),
          ),
        ),
        h(View, { style: s.row },
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, "Scheduled Time"),
            h(Text, { style: s.valueBold }, data.slot),
          ),
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, isInPerson ? "Location" : "Google Meet Link"),
            h(Text, { style: s.value },
              isInPerson
                ? "NABH-Accredited Surgical Centre · Delhi & NCR"
                : data.meetLink ?? "Will be shared before consultation"),
          ),
        ),
        h(View, { style: s.row },
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, "Booking Reference"),
            h(Text, { style: s.valueBold }, data.ref),
          ),
          h(View, { style: s.col2 },
            h(Text, { style: s.label }, "Payment Status"),
            h(View, { style: isPaid ? s.paidBadge : s.pendingBadge },
              h(Text, { style: isPaid ? s.paidText : s.pendingText }, isPaid ? "● PAID IN FULL" : "● PAYMENT PENDING"),
            ),
          ),
        ),
      ),

      // Dynamic Payment Instructions + Bank / PayPal QR Card
      h(View, { style: s.cardPay },
        h(Text, { style: s.cardTitle }, isUsd ? "International Payment Details (PayPal)" : "Consultation Fee & Payment Details (UPI / Bank Transfer)"),
        h(View, { style: s.payRow },
          h(View, { style: s.payLeft },
            h(View, { style: s.payFeeBox },
              h(Text, { style: s.payFeeLbl }, isPaid ? "Consultation Fee Paid" : "Consultation Fee Payable"),
              h(Text, { style: s.payFeeVal }, feeDisplay),
            ),
            ...(isUsd
              ? [
                  h(View, { style: s.bankRow, key: "pp-mode" },
                    h(Text, { style: s.bankKey }, "Payment Method"),
                    h(Text, { style: s.bankVal }, "PayPal (Scan QR code →)"),
                  ),
                  h(View, { style: s.bankRow, key: "pp-amt" },
                    h(Text, { style: s.bankKey }, "Amount"),
                    h(Text, { style: s.bankVal }, `${feeDisplay}`),
                  ),
                  ...(data.paypalUrl
                    ? [h(View, { style: s.bankRow, key: "pp-link" },
                        h(Text, { style: s.bankKey }, "PayPal Link"),
                        h(Text, { style: s.bankVal }, data.paypalUrl),
                      )]
                    : []),
                  h(View, { style: s.bankRow, key: "pp-ref" },
                    h(Text, { style: s.bankKey }, "Note / Reference"),
                    h(Text, { style: s.bankVal }, data.ref),
                  ),
                  h(Text, { style: { fontSize: 7.5, color: INK_500, marginTop: 6, lineHeight: 1.4 } },
                    "After paying via PayPal, please include your booking reference in the note and reply on WhatsApp (+91 78387 56141) with the confirmation screenshot so our desk can issue your official Paid Receipt.",
                  ),
                ]
              : [
                  ...(data.bankDetails
                    ? [
                        h(View, { style: s.bankRow, key: "bk-name" },
                          h(Text, { style: s.bankKey }, "Account Name"),
                          h(Text, { style: s.bankVal }, data.bankDetails.holder),
                        ),
                        h(View, { style: s.bankRow, key: "bk-bank" },
                          h(Text, { style: s.bankKey }, "Bank"),
                          h(Text, { style: s.bankVal }, data.bankDetails.bankName),
                        ),
                        h(View, { style: s.bankRow, key: "bk-ac" },
                          h(Text, { style: s.bankKey }, "Account No."),
                          h(Text, { style: s.bankVal }, data.bankDetails.accountNo),
                        ),
                        h(View, { style: s.bankRow, key: "bk-ifsc" },
                          h(Text, { style: s.bankKey }, "IFSC Code"),
                          h(Text, { style: s.bankVal }, data.bankDetails.ifsc),
                        ),
                      ]
                    : []),
                  ...(data.upiId
                    ? [h(View, { style: s.bankRow, key: "bk-upi" },
                        h(Text, { style: s.bankKey }, "UPI ID"),
                        h(Text, { style: s.bankVal }, data.upiId),
                      )]
                    : []),
                  h(View, { style: s.bankRow, key: "bk-ref" },
                    h(Text, { style: s.bankKey }, "Payment Note"),
                    h(Text, { style: s.bankVal }, `${data.ref} (${data.patientName})`),
                  ),
                  h(Text, { style: { fontSize: 7.25, color: INK_500, marginTop: 5, lineHeight: 1.38 } },
                    "Scan the UPI QR code with GPay, PhonePe, Paytm, or any UPI app — or transfer via IMPS / NEFT to the HDFC account above. Kindly share the screenshot on WhatsApp (+91 78387 56141) to receive your official Paid Receipt.",
                  ),
                ]),
          ),
          ...(data.qrDataUrl
            ? [
                h(View, { style: s.qrWrap, key: "qr-box" },
                  h(Image, { src: data.qrDataUrl, style: isUsd ? s.qrImgPp : s.qrImgUpi }),
                  h(Text, { style: s.qrCap }, isUsd ? "Scan to Pay via PayPal" : "Scan to Pay via UPI"),
                  h(Text, { style: s.qrSubCap }, feeDisplay),
                ),
              ]
            : []),
        ),
      ),

      // Instructions
      h(View, { style: { borderLeftWidth: 2.5, borderLeftColor: GOLD, paddingLeft: 8, marginBottom: 6 } },
        h(Text, { style: { fontSize: 8, fontFamily: "Helvetica-Bold", color: NAVY_D, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 } }, "Patient Instructions"),
        h(Text, { style: { fontSize: 7.8, lineHeight: 1.4, color: INK_700 } }, instructions),
      ),

      // Sign-off
      h(View, { style: s.signoffRow },
        h(View, { style: s.signoffBox },
          h(View, { style: { height: 22 } }),
          h(View, { style: s.signoffLine }),
          h(Text, { style: s.signoffTitle }, "Dr. Sharmistha Bhattacharyya"),
          h(Text, { style: s.signoffSub }, "MS, MCh | Plastic, Aesthetic & Reconstructive Surgery"),
        ),
      ),

      Footer(data.slipNo),
    ),
  );

  return Buffer.from(await renderToBuffer(doc));
}
