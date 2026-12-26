import { buildMeta } from "@/lib/seo";
import { site } from "@/lib/site";
import { categories, byCategory } from "@/lib/content";
import { BookingForm } from "@/components/site/BookingForm";
import { razorpayConfigured } from "@/lib/integrations/razorpay";
import { getClinicBankDetails, getClinicPaypalUrl, getClinicUpiId } from "@/lib/payment-qr";
import { resolveConsultType } from "@/lib/payment-tiers";

export const metadata = buildMeta({
  title: "Book a Consultation | Dr. Sharmistha Bhattacharyya",
  description: "Book a 1:1 private video consultation (₹1,000), in-person visit in Delhi & NCR (₹1,500), or international video consultation ($40 USD) with plastic surgeon Dr. Sharmistha Bhattacharyya.",
  path: "/book-consultation",
});

export default async function Book({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; type?: string }>;
}) {
  const { service, type } = await searchParams;
  const options = categories.map((c) => ({ group: c, items: byCategory(c).map((s) => s.name) }));
  const onlinePaymentEnabled = razorpayConfigured();
  const bankDetails = getClinicBankDetails();
  const upiId = getClinicUpiId();
  const paypalUrl = getClinicPaypalUrl() || null;

  return (
    <section className="wrap max-w-3xl py-14 md:py-20">
      <h1 className="h-display text-5xl text-forest md:text-6xl">Book a consultation</h1>
      <p className="mb-10 mt-5 text-lg text-stone">
        Choose a video consultation (₹1,000), an in-person clinic visit in Delhi &amp; NCR (₹1,500), or an international video consultation ($40 USD). You will receive your Consultation Slip PDF and payment details immediately on WhatsApp and email.
      </p>
      <BookingForm
        options={options}
        defaultService={service ?? ""}
        defaultConsultType={resolveConsultType(type)}
        onlinePaymentEnabled={onlinePaymentEnabled}
        bankDetails={bankDetails}
        upiId={upiId}
        paypalUrl={paypalUrl}
        whatsappHref={site.connect.whatsappHref}
        whatsappNumber={site.connect.whatsappNumber}
      />
    </section>
  );
}
