import type { Metadata } from "next";
import { site } from "./site";
import { CERTIFICATES } from "./certificates";

// ─── Core meta builder ────────────────────────────────────────────────────────
export function buildMeta(o: {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  keywords?: string[];
  imageUrl?: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
}): Metadata {
  const url = `${site.url}${o.path}`;
  const img = o.imageUrl ?? `${site.url}/assets/og.jpg`;
  return {
    title: o.title,
    description: o.description,
    keywords: o.keywords,
    alternates: { canonical: url },
    robots: o.noindex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-video-preview": -1,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        },
    openGraph: {
      title: o.title,
      description: o.description,
      url,
      siteName: site.brand,
      type: o.type ?? "website",
      locale: "en_IN",
      images: [
        {
          url: img,
          secureUrl: img,
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: o.title,
        },
      ],
      ...(o.publishedTime ? { publishedTime: o.publishedTime } : {}),
      ...(o.modifiedTime ? { modifiedTime: o.modifiedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      site: "@drsharmistha",
      creator: "@drsharmistha",
      title: o.title,
      description: o.description,
      images: [img],
    },
  };
}

// ─── Shared address ───────────────────────────────────────────────────────────
const addr = {
  "@type": "PostalAddress",
  streetAddress: `${site.hospital.name} — ${site.hospital.street}`,
  addressLocality: site.hospital.city,
  addressRegion: "Delhi NCR",
  ...(site.hospital.postal ? { postalCode: site.hospital.postal } : {}),
  addressCountry: "IN",
};

// ─── Physician / MedicalBusiness Knowledge Graph Node ─────────────────────────
// aggregateRating deliberately omitted — Google ignores self-reported ratings.
export const physicianLd = {
  "@context": "https://schema.org",
  "@type": ["Physician", "MedicalBusiness"],
  "@id": `${site.url}/#physician`,
  name: site.name,
  alternateName: "Dr. Sharmistha Bhattacharyya Plastic Surgery Practice",
  identifier: {
    "@type": "PropertyValue",
    propertyID: "Delhi Medical Council Registration",
    value: "76143",
  },
  url: site.url,
  image: `${site.url}/assets/doctor.jpg`,
  logo: {
    "@type": "ImageObject",
    url: `${site.url}/assets/icon-512.png`,
    width: 512,
    height: 512,
  },
  telephone: site.phone,
  email: site.email,
  priceRange: "₹₹",
  currenciesAccepted: "INR",
  paymentAccepted: "Cash, Credit Card, Debit Card, UPI, Net Banking",
  medicalSpecialty: ["https://schema.org/PlasticSurgery", "Surgical", "Dermatologic"],
  knowsAbout: [
    "Rhinoplasty",
    "Preservation Rhinoplasty",
    "Septorhinoplasty",
    "Facelift",
    "SMAS Facelift",
    "Blepharoplasty",
    "Breast Augmentation",
    "Breast Lift",
    "Breast Reduction",
    "Gynecomastia Surgery",
    "Liposuction",
    "Tummy Tuck (Abdominoplasty)",
    "Mommy Makeover",
    "FUE and FUT Hair Transplant",
    "Q-Switched Laser Toning",
    "Laser Hair Reduction",
    "South Asian Facial Aesthetics",
  ],
  memberOf: [
    { "@type": "MedicalOrganization", name: "Indian Association of Aesthetic Plastic Surgeons (IAAPS)" },
    { "@type": "MedicalOrganization", name: "Association of Plastic Surgeons of India (APSI)" },
    { "@type": "MedicalOrganization", name: "International Society of Aesthetic Plastic Surgery (ISAPS)" },
  ],
  address: addr,
  geo: { "@type": "GeoCoordinates", latitude: "28.5355", longitude: "77.2090" },
  hasMap: site.hospital.maps,
  areaServed: [
    { "@type": "City", name: "Gurgaon" },
    { "@type": "Place", name: "Golf Course Road, Gurgaon" },
    { "@type": "Place", name: "South Delhi" },
    { "@type": "City", name: "New Delhi" },
    { "@type": "State", name: "Delhi NCR" },
    { "@type": "City", name: "Faridabad" },
    { "@type": "State", name: "Haryana" },
  ],
  sameAs: [
    site.instagram,
    site.connect.linkedinHref,
    "https://www.justdial.com",
    "https://www.practo.com",
  ],
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "19:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Sunday"],
      opens: "00:00",
      closes: "00:00",
    },
  ],
  hospitalAffiliation: {
    "@type": "Hospital",
    name: `${site.hospital.name} — Delhi & NCR (NABH & NABL Accredited)`,
    address: addr,
  },
  alumniOf: [
    { "@type": "CollegeOrUniversity", name: "All India Institute of Medical Sciences (AIIMS), New Delhi" },
    { "@type": "CollegeOrUniversity", name: "VMMC and Safdarjung Hospital, New Delhi" },
    { "@type": "CollegeOrUniversity", name: "Kasturba Medical College, Manipal" },
  ],
  hasCredential: [
    {
      "@type": "EducationalOccupationalCredential",
      name: "MCh, Plastic and Reconstructive Surgery",
      credentialCategory: "degree",
      recognizedBy: { "@type": "Organization", name: "AIIMS New Delhi" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "Delhi Medical Council Registration (No. 76143)",
      credentialCategory: "license",
      recognizedBy: { "@type": "Organization", name: "Delhi Medical Council" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "MS, General Surgery",
      credentialCategory: "degree",
      recognizedBy: { "@type": "Organization", name: "VMMC and Safdarjung Hospital, New Delhi" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "ISAPS International Aesthetic Fellowship",
      credentialCategory: "fellowship",
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "Intensive Microvascular Surgery Laboratory Training (< 1.0 mm anastomoses)",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "Ganga Microsurgery Training Institute, Coimbatore" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "AIIMS Critical Care Course (ACCC) & Orthognathic 3D Surgical Training",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "All India Institute of Medical Sciences (AIIMS), New Delhi" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "Aesthetic & Functional Rhinoplasty Live Surgery Update (4 CME Credit Hours)",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "5th International Rhinoplasty Congress & Rajasthan Medical Council" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "Aesthetic Surgery Training in Body Contouring Workshop",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "Personiks Aesthetics Academy & Cocoona Aesthetics Academy Dubai" },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "Hair Transplantation & Non-Surgical Hair Loss Management Training",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "Elegance Vidhyalay" },
    },
  ],
  award: [
    "Invited Speaker — INDOCLEFTCON 2018 (17th Annual Meeting, ISCLP&CA)",
    "Guest Speaker / Chairperson / Delegate Track — APSI-ISAPS Symposium, APSICON 2022 (19 CME Hours, PMC/CME/2022/4754)",
    "Scientific Paper Presentation — Versatility of Pedicled L.D. Flap in Upper Limb & Trunk Reconstruction (APSICON 2017, 6.5 CME Points)",
  ],
  potentialAction: {
    "@type": "ReserveAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${site.url}/book-consultation`,
      actionPlatform: [
        "http://schema.org/DesktopWebPlatform",
        "http://schema.org/MobileWebPlatform",
      ],
    },
    result: {
      "@type": "MedicalAppointment",
      name: "1:1 Online Plastic Surgery Consultation",
    },
  },
};

// ─── WebSite schema (search box, homepage) ───────────────────────────────────
export const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${site.url}/#website`,
  name: site.brand,
  url: site.url,
  description:
    "AIIMS-trained plastic and aesthetic surgeon serving patients across Delhi NCR — Gurgaon (Golf Course Road), South Delhi and Faridabad. Book private 1:1 online consultations.",
  inLanguage: "en-IN",
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${site.url}/services?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
  publisher: { "@id": `${site.url}/#physician` },
};

// ─── Local Business (adds map pin + clinic context in SERPs) ─────────────────
export const localBusinessLd = {
  "@context": "https://schema.org",
  "@type": "MedicalClinic",
  "@id": `${site.url}/#localbusiness`,
  name: site.brand,
  image: `${site.url}/assets/doctor.jpg`,
  logo: {
    "@type": "ImageObject",
    url: `${site.url}/assets/icon-512.png`,
    width: 512,
    height: 512,
  },
  telephone: site.phone,
  email: site.email,
  medicalSpecialty: "PlasticSurgery",
  address: addr,
  url: site.url,
  priceRange: "₹₹",
  currenciesAccepted: "INR",
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "19:00",
    },
  ],
  geo: { "@type": "GeoCoordinates", latitude: "28.5355", longitude: "77.2090" },
  hasMap: site.hospital.maps,
  areaServed: ["Gurgaon", "South Delhi", "Delhi NCR", "Faridabad"],
  sameAs: [site.instagram, site.connect.linkedinHref],
};

// ─── Breadcrumbs ──────────────────────────────────────────────────────────────
export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.name,
    item: `${site.url}${it.path}`,
  })),
});

// ─── FAQ (AEO — answers in SERPs, Google AI Overviews & LLMs) ───────────────
export const faqLd = (items: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((i) => ({
    "@type": "Question",
    name: i.q,
    acceptedAnswer: { "@type": "Answer", text: i.a },
  })),
});

// ─── HowTo (AEO — step-by-step in AI answers) ────────────────────────────────
export const howToLd = (name: string, description: string, steps: { name: string; text: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "HowTo",
  name,
  description,
  step: steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })),
});

// ─── Medical Procedure page ───────────────────────────────────────────────────
export const procedureLd = (name: string, description: string, path: string, extra?: object) => ({
  "@context": "https://schema.org",
  "@type": "MedicalWebPage",
  name,
  description,
  url: `${site.url}${path}`,
  inLanguage: "en-IN",
  about: {
    "@type": "MedicalProcedure",
    name,
    procedureType: "https://schema.org/SurgicalProcedure",
    bodyLocation: "varies",
    preparation: "1:1 clinical evaluation and pre-operative assessment with Dr. Sharmistha Bhattacharyya",
    followup: "Structured reviews at 1 week, 1 month, 3 months, 6 months, and 12 months",
    ...extra,
  },
  author: { "@id": `${site.url}/#physician` },
  reviewedBy: { "@id": `${site.url}/#physician` },
  lastReviewed: new Date().toISOString().split("T")[0],
  dateModified: new Date().toISOString().split("T")[0],
  medicalAudience: { "@type": "MedicalAudience", audienceType: "Patient" },
  specialty: "https://schema.org/PlasticSurgery",
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1", "h2", "article"],
  },
  mainContentOfPage: { "@type": "WebPageElement", cssSelector: "main" },
});

// ─── Services Catalog ItemList (for /services hub) ───────────────────────────
export const servicesCatalogLd = (items: { name: string; short: string; slug: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "Plastic & Aesthetic Surgery Procedures by Dr. Sharmistha Bhattacharyya Across Delhi NCR",
  url: `${site.url}/services`,
  numberOfItems: items.length,
  itemListElement: items.map((s, i) => ({
    "@type": "ListItem",
    position: i + 1,
    item: {
      "@type": "MedicalProcedure",
      name: s.name,
      description: s.short,
      url: `${site.url}/services/${s.slug}`,
    },
  })),
});

// ─── Article / Blog ───────────────────────────────────────────────────────────
export const articleLd = (o: { title: string; description: string; slug: string; keywords?: string[]; publishedTime?: string }) => ({
  "@context": "https://schema.org",
  "@type": "MedicalWebPage",
  headline: o.title,
  description: o.description,
  ...(o.keywords?.length ? { keywords: o.keywords.join(", ") } : {}),
  url: `${site.url}/blog/${o.slug}`,
  inLanguage: "en-IN",
  author: { "@id": `${site.url}/#physician` },
  reviewedBy: { "@id": `${site.url}/#physician` },
  publisher: { "@id": `${site.url}/#physician` },
  lastReviewed: new Date().toISOString().split("T")[0],
  datePublished: o.publishedTime ?? "2026-11-20",
  dateModified: new Date().toISOString().split("T")[0],
  image: `${site.url}/assets/og.jpg`,
  medicalAudience: { "@type": "MedicalAudience", audienceType: "Patient" },
  specialty: "https://schema.org/PlasticSurgery",
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1", "h2", ".speakable"],
  },
  mainEntityOfPage: `${site.url}/blog/${o.slug}`,
});

// ─── Event (for booked online consultations — schema for future) ──────────────
export const consultEventLd = (o: { patientName: string; date: string; meetLink: string }) => ({
  "@context": "https://schema.org",
  "@type": "MedicalAppointment",
  name: `Online Consultation with Dr. Sharmistha Bhattacharyya`,
  startDate: o.date,
  eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
  location: { "@type": "VirtualLocation", url: o.meetLink },
  organizer: { "@id": `${site.url}/#physician` },
  about: { "@type": "MedicalProcedure", name: "Plastic Surgery Consultation" },
});

// ─── Service (for /services page, AEO) ───────────────────────────────────────
export const serviceLd = (name: string, description: string, path: string, price?: string) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  name,
  description,
  url: `${site.url}${path}`,
  provider: { "@id": `${site.url}/#physician` },
  areaServed: ["Gurgaon", "South Delhi", "Delhi NCR", "Faridabad"],
  serviceType: "Medical Procedure",
  ...(price ? { offers: { "@type": "Offer", price, priceCurrency: "INR", availability: "https://schema.org/InStock" } } : {}),
});

// ─── Verified Credentials Gallery (Google Image + E-E-A-T trust graph) ────────
export const credentialsGalleryLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Verified Medical Degrees, Fellowships & Clinical Certificates — Dr. Sharmistha Bhattacharyya",
  url: `${site.url}/about-dr-sharmistha#credentials`,
  about: { "@id": `${site.url}/#physician` },
  mainEntity: {
    "@type": "ImageGallery",
    name: "Dr. Sharmistha Bhattacharyya Verified Surgical Training Certificates",
    numberOfItems: CERTIFICATES.length,
    associatedMedia: CERTIFICATES.map((c) => ({
      "@type": "ImageObject",
      contentUrl: `${site.url}${c.src}`,
      url: `${site.url}${c.src}`,
      width: c.width,
      height: c.height,
      name: c.title,
      caption: `${c.title} — ${c.issuer} (${c.date})${c.accreditation ? ` · ${c.accreditation}` : ""}`,
      creator: { "@type": "Organization", name: c.issuer },
    })),
  },
};
