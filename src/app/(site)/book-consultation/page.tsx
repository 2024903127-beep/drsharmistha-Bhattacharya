import { buildMeta } from "@/lib/seo";
import { site } from "@/lib/site";
import { categories, byCategory } from "@/lib/content";
import { BookingForm } from "@/components/site/BookingForm";
import { razorpayConfigured } from "@/lib/integrations/razorpay";

export const metadata = buildMeta({
  title: "Book an Online Consultation | Dr. Sharmistha Bhattacharyya",
  description: "Book a 1:1 private video consultation with plastic surgeon Dr. Sharmistha Bhattacharyya. Pick a convenient slot and receive your confirmation on WhatsApp and email.",
  path: "/book-consultation",
});

export default async function Book({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  const options = categories.map((c) => ({ group: c, items: byCategory(c).map((s) => s.name) }));
  const onlinePaymentEnabled = razorpayConfigured();
  return (
    <section className="wrap max-w-3xl py-14 md:py-20">
      <h1 className="h-display text-5xl text-forest md:text-6xl">Book an online consultation</h1>
      <p className="mb-10 mt-5 text-lg text-stone">
        {onlinePaymentEnabled
          ? "Pick a time that suits you. You will receive your Google Meet link on WhatsApp and email once payment is confirmed."
          : "Pick a convenient date and time below. You will receive confirmation on WhatsApp and email, and our team will assist with the consultation fee prior to your session."}
      </p>
      <BookingForm
        options={options}
        feeInr={site.consultFeeInr}
        defaultService={service ?? ""}
        onlinePaymentEnabled={onlinePaymentEnabled}
        whatsappHref={site.connect.whatsappHref}
        whatsappNumber={site.connect.whatsappNumber}
      />
    </section>
  );
}
