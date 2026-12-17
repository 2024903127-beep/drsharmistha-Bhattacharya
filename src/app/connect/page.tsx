import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarCheck,
  Clock,
  Globe,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { buildMeta, breadcrumbLd } from "@/lib/seo";
import { site } from "@/lib/site";
import { SafeImage } from "@/components/site/SafeImage";
import { JsonLd } from "@/components/site/JsonLd";
import { ConnectActions } from "@/components/site/ConnectActions";

export const metadata = buildMeta({
  title: "Connect & Book Consultation | Dr. Sharmistha Bhattacharyya",
  description:
    "Official visiting-card hub for Dr. Sharmistha Bhattacharyya (MCh Plastic Surgery, AIIMS New Delhi · ISAPS Fellow). Book a 1:1 consultation, connect on WhatsApp (+91 78387 56141), Instagram & LinkedIn.",
  path: "/connect",
});

const expertiseTags = [
  { label: "Rhinoplasty & Face", href: "/services/rhinoplasty" },
  { label: "Breast Surgery", href: "/services/breast-implant" },
  { label: "Body Contouring", href: "/services/liposuction" },
  { label: "Hair Transplant", href: "/services/hair-transplant" },
  { label: "Skin & Lasers", href: "/services/laser-toning" },
  { label: "Injectables & Threads", href: "/services/anti-wrinkle-injection" },
  { label: "Regenerative Medicine", href: "/services/vampire-facelift" },
  { label: "Hand & Reconstructive", href: "/services" },
  { label: "Diabetic Foot Care", href: "/services" },
  { label: "Varicose Veins", href: "/services" },
] as const;

function WhatsAppMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.48 15.02L2.5 21.5l4.6-1.2a9.92 9.92 0 0 0 4.94 1.32h.01a9.91 9.91 0 0 0 9.9-9.88A9.9 9.9 0 0 0 12.04 2Zm5.78 14.08c-.24.68-1.42 1.3-1.97 1.38-.51.07-1.15.1-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.78-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.08.15.13.33.03.53-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.47.12.65-.08.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.08.12.08.7-.16 1.38Z" />
    </svg>
  );
}

function InstagramMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LinkedInMark({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

export default function ConnectPage() {
  const cardUrl = `${site.url}/connect`;
  const hospitalAddress = [
    site.hospital.name,
    site.hospital.street,
    site.hospital.city,
    site.hospital.region,
    site.hospital.postal,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="relative min-h-screen bg-ivory text-ink">
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Connect", path: "/connect" },
        ])}
      />

      {/* Top architectural emerald backdrop band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-forest-deep via-forest to-forest/95 sm:h-72 lg:h-80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-64 h-16 bg-gradient-to-b from-forest/10 to-transparent sm:top-72 lg:top-80"
      />

      {/* Minimal concierge header bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-6">
        <Link href="/" className="group inline-flex items-center gap-2.5 min-w-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-gold/60 bg-forest-deep font-display text-sm tracking-tight text-gold shadow-sm">
            SB
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold uppercase tracking-[0.16em] text-gold/90">
              Official Clinic Card
            </span>
            <span className="block truncate text-[11px] text-ivory/75 group-hover:text-ivory transition-colors">
              drsharmisthabhattacharyya.com
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-gold/40 bg-forest-deep/70 px-3.5 py-1.5 text-xs font-medium text-ivory transition-colors hover:border-gold hover:text-gold"
        >
          <Globe className="size-3.5" aria-hidden />
          <span>Full Website</span>
        </Link>
      </header>

      {/* Main responsive container: compact above-the-fold stack on mobile, balanced spread on iPad/desktop */}
      <main id="main" className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-12 pt-2 sm:px-6 md:pb-16 md:pt-4">
        <div className="grid gap-6 lg:grid-cols-[0.86fr_1.14fr] lg:items-start lg:gap-8">
          {/* ── Left Column: Doctor Portrait, Credentials & Save Contact ── */}
          <aside className="lg:sticky lg:top-6">
            <div className="overflow-hidden rounded-2xl border border-gold/30 bg-white shadow-[0_14px_40px_rgba(15,43,35,0.12)]">
              <div className="h-1.5 w-full bg-gradient-to-r from-forest-deep via-gold to-forest" />

              <div className="p-5 sm:p-6">
                {/* Mobile/Tablet compact horizontal header -> Desktop centered arched portrait */}
                <div className="flex items-center gap-4 lg:flex-col lg:text-center">
                  <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-t-full rounded-b-xl border-2 border-gold/55 bg-sage shadow-md sm:h-36 sm:w-28 lg:h-64 lg:w-52 lg:rounded-t-full lg:rounded-b-2xl">
                    <SafeImage
                      src="/assets/doctor.jpg"
                      alt="Dr. Sharmistha Bhattacharyya — Plastic & Aesthetic Surgeon, AIIMS New Delhi"
                      priority
                      sizes="(min-width:1024px) 208px, (min-width:640px) 112px, 96px"
                      className="object-cover object-top"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-sage/75 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-forest">
                      <ShieldCheck className="size-3.5 text-gold-deep shrink-0" aria-hidden />
                      <span>Board-Certified</span>
                    </div>

                    <h1 className="mt-2 font-display text-2xl font-normal leading-tight tracking-tight text-forest sm:text-3xl">
                      Dr. Sharmistha Bhattacharyya
                    </h1>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      Plastic &amp; Aesthetic Surgeon
                    </p>
                    <p className="text-xs text-stone">
                      Reconstructive · Regenerative Medicine
                    </p>
                  </div>
                </div>

                {/* Key qualifications */}
                <div className="mt-4 space-y-2 border-t border-forest/10 pt-4 text-xs text-ink/90 sm:text-[13px]">
                  <div className="flex items-start gap-2.5">
                    <Award className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
                    <span>
                      <strong className="font-semibold text-forest">MCh Plastic Surgery</strong>, AIIMS New Delhi
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Award className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
                    <span>
                      <strong className="font-semibold text-forest">ISAPS Rhinoplasty Fellow</strong>, Istanbul · {site.claims.years} yrs experience
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
                    <span>
                      <strong className="font-semibold text-forest">Gurgaon · South Delhi · Delhi NCR</strong>
                      <span className="block text-stone">
                        {site.hospital.name} · {site.hospital.city}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
                    <span className="text-stone">Mon–Sat · 10:00 AM – 7:00 PM (prior appointment)</span>
                  </div>
                </div>

                {/* Save Contact (.vcf) + Share / Copy */}
                <div className="mt-5 border-t border-forest/10 pt-4">
                  <ConnectActions
                    cardUrl={cardUrl}
                    doctorName={site.name}
                    whatsappPhone={site.connect.whatsappNumber}
                    clinicPhone={site.phone}
                    email={site.email}
                    hospitalAddress={hospitalAddress}
                    instagramUrl={site.connect.instagramHref}
                    linkedinUrl={site.connect.linkedinHref}
                  />
                </div>
              </div>
            </div>
          </aside>

          {/* ── Right Column: Priority Action Cards (Book, WhatsApp, Instagram, LinkedIn) ── */}
          <section aria-label="Direct connect links" className="space-y-4">
            {/* Primary 4 Card Buttons */}
            <div className="space-y-3">
              {/* 1. MOST IMPORTANT: 1:1 Consultation Booking Link */}
              <Link
                href="/book-consultation"
                className="btn-gold group flex min-h-[5.25rem] w-full items-center justify-between gap-4 rounded-2xl border border-[#8f713e]/40 px-5 py-4 text-left shadow-[0_12px_32px_rgba(185,154,101,0.34)] transition-transform duration-200 hover:-translate-y-0.5 sm:px-6"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-forest-deep text-gold shadow-inner">
                    <CalendarCheck className="size-6" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-xl font-medium leading-snug text-[#141714] sm:text-[1.35rem]">
                        Book 1:1 Private Consultation
                      </span>
                      <span className="rounded-full bg-forest-deep/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-forest-deep">
                        Priority
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#2d291f] sm:text-sm">
                      Up to 45-min personalized video or Delhi NCR clinic assessment · Direct slot booking
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-5 shrink-0 text-forest-deep transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden
                />
              </Link>

              {/* 2. WhatsApp Connect (+91 78387 56141) */}
              <a
                href={site.connect.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[4.75rem] w-full items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-forest px-5 py-4 text-ivory shadow-[0_10px_28px_rgba(15,43,35,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-forest-deep hover:border-gold sm:px-6"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#25D366] text-white shadow-sm">
                    <WhatsAppMark className="size-6" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-normal leading-snug text-ivory sm:text-xl">
                        WhatsApp Connect
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-gold">
                        {site.connect.whatsappNumber}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-ivory/80 sm:text-sm">
                      Message Dr. Sharmistha&apos;s coordination desk for appointment help, reports &amp; queries
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-5 shrink-0 text-gold transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden
                />
              </a>

              {/* 3. Instagram (@dsb_plastic_surgery) */}
              <a
                href={site.connect.instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[4.5rem] w-full items-center justify-between gap-4 rounded-2xl border border-forest/12 bg-white px-5 py-3.5 text-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:shadow-md sm:px-6"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#833AB4] via-[#E1306C] to-[#F77737] text-white shadow-sm">
                    <InstagramMark className="size-6" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-medium leading-snug text-forest sm:text-xl">
                        Instagram
                      </span>
                      <span className="text-xs font-medium text-gold-deep">
                        {site.connect.instagramHandle}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-stone sm:text-sm">
                      Surgical education, natural aesthetics philosophy &amp; real clinical reels
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-5 shrink-0 text-stone transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest"
                  aria-hidden
                />
              </a>

              {/* 4. LinkedIn (dr-sharmistha07) */}
              <a
                href={site.connect.linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[4.5rem] w-full items-center justify-between gap-4 rounded-2xl border border-forest/12 bg-white px-5 py-3.5 text-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:shadow-md sm:px-6"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#0A66C2] text-white shadow-sm">
                    <LinkedInMark className="size-6" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-medium leading-snug text-forest sm:text-xl">
                        LinkedIn
                      </span>
                      <span className="text-xs font-medium text-stone">
                        {site.connect.linkedinHandle}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-stone sm:text-sm">
                      AIIMS surgical credentials, publications, CME lectures &amp; professional profile
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-5 shrink-0 text-stone transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest"
                  aria-hidden
                />
              </a>
            </div>

            {/* Concierge Quick Links (Website, Call, Procedures, Locations, Map, Guides) */}
            <div className="rounded-2xl border border-forest/10 bg-white/85 p-4 shadow-sm sm:p-5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-deep">
                Clinic &amp; Website Quick Links
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <Link
                  href="/services"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <Stethoscope className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>Procedures Q&amp;A</span>
                </Link>
                <Link
                  href="/about-dr-sharmistha"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <Award className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>AIIMS Credentials</span>
                </Link>
                <a
                  href={site.phoneHref}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <Phone className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>Call Desk</span>
                </a>
                <Link
                  href="/locations"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <MapPin className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>Delhi NCR Hubs</span>
                </Link>
                <a
                  href={site.hospital.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <ArrowUpRight className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>Hospital Maps</span>
                </a>
                <Link
                  href="/blog"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/10 bg-ivory/75 px-3 py-2 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-white"
                >
                  <BookOpen className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
                  <span>Patient Guides</span>
                </Link>
              </div>
            </div>

            {/* Areas of Expertise (matching visiting card categories) */}
            <div className="rounded-2xl border border-forest/10 bg-white/85 p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-deep">
                  Areas of Expertise
                </p>
                <Link
                  href="/services"
                  className="text-xs font-medium text-forest underline decoration-gold/60 underline-offset-4 hover:text-gold-deep"
                >
                  View all 24 treatments
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {expertiseTags.map((tag) => (
                  <Link
                    key={tag.label}
                    href={tag.href}
                    className="rounded-full border border-forest/12 bg-ivory px-3 py-1.5 text-xs font-medium text-forest transition-colors hover:border-gold hover:bg-sage/50"
                  >
                    {tag.label}
                  </Link>
                ))}
              </div>
            </div>

            {/* Clinical Philosophy Note */}
            <div className="rounded-2xl border border-gold/25 bg-forest-deep px-5 py-4 text-ivory shadow-sm sm:px-6">
              <p className="font-display text-base leading-relaxed text-ivory/95 sm:text-lg">
                &ldquo;Detailed 1:1 private consultations tailored to your natural anatomy &amp; ethnicity — supported with structured aftercare every step of the way.&rdquo;
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ivory/70">
                <span>{site.hospital.name} · {site.hospital.city}</span>
                <Link href="/contact" className="text-gold hover:underline">
                  All enquiries &rarr;
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
