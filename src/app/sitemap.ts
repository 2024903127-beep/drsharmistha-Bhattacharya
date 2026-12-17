import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { services, flagship, articles } from "@/lib/content";
import { locations } from "@/lib/locations";
import { CERTIFICATES, FEATURED_CERTIFICATES } from "@/lib/certificates";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const e = (
    path: string,
    priority: number,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] = "monthly",
    lastModified = now,
    images?: string[]
  ) => ({ url: `${site.url}${path}`, lastModified, priority, changeFrequency, ...(images ? { images } : {}) });

  return [
    // ── Tier 1: highest-value pages ──────────────────────────────
    e("/", 1.0, "weekly", now, [
      `${site.url}/assets/doctor.jpg`,
      ...FEATURED_CERTIFICATES.map((c) => `${site.url}${c.src}`),
    ]),
    e("/services", 0.95, "weekly"),
    e("/book-consultation", 0.95, "weekly"),
    e("/about-dr-sharmistha", 0.9, "monthly", now, [
      `${site.url}/assets/doctor.jpg`,
      ...CERTIFICATES.map((c) => `${site.url}${c.src}`),
    ]),

    // ── Tier 2: discovery, locations & guides ─────────────────────
    e("/locations", 0.85, "monthly"),
    e("/blog", 0.85, "weekly"),
    e("/connect", 0.75, "monthly"),
    e("/contact", 0.75, "monthly"),

    // ── Service detail pages (high-value clinical Q&A pages) ──────
    ...services.map((s) => e(`/services/${s.slug}`, s.flagship ? 0.92 : 0.86, "monthly")),

    // ── Location hub pages (Gurgaon Golf Course Road, South Delhi, Faridabad)
    ...locations.map((l, idx) => e(`/locations/${l.slug}`, idx < 2 ? 0.88 : 0.8, "monthly")),

    // ── Clinical blogs, regional & international patient guides ───
    ...articles.map((a) => {
      const imgs = [...(a.body?.matchAll(/\/assets\/blog\/[^\s)]+\.webp/g) ?? [])].map((m) => `${site.url}${m[0]}`);
      const prio = a.group === "blogs" ? 0.86 : 0.8;
      return e(`/blog/${a.slug}`, prio, "monthly", now, imgs.length ? imgs : undefined);
    }),

    // ── Service × Location long-tail pages ────────────────────────
    ...flagship.flatMap((s) =>
      locations.map((l, idx) =>
        e(`/services/${s.slug}/${l.slug}`, idx < 2 ? 0.75 : 0.7, "monthly")
      )
    ),

    // ── Tier 3: legal / compliance ────────────────────────────────
    e("/privacy-policy", 0.3, "yearly"),
    e("/terms-and-conditions", 0.3, "yearly"),
    e("/data-protection-and-hipaa", 0.3, "yearly"),
    e("/telemedicine-consent", 0.3, "yearly"),
    e("/cancellation-and-refund", 0.4, "yearly"),
  ];
}
