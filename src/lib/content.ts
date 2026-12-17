import raw from "@data/content.json";

export type SectionCta = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  buttonText?: string;
};

export type Section = {
  heading: string;
  body: string;
  ctaAfter?: SectionCta;
};

export type ServiceReview = {
  author: string;
  location: string;
  verified: boolean;
  quote: string;
};

export type PatientInteraction = {
  badge: string;
  patientProfile: string;
  initialConcern: string;
  consultationDiscussion: string;
  outcomeAndAftercare: string;
};

export type Service = {
  name: string;
  category: string;
  slug: string;
  sections: Section[];
  short: string;
  fee?: string;
  stay?: string;
  anesthesia?: string;
  flagship: boolean;
  reviews?: ServiceReview[];
  interaction?: PatientInteraction;
};

export type Article = {
  title: string;
  slug: string;
  group?: "blogs" | "regional" | "international";
  category: string;
  tag: string;
  readTime: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  excerpt: string;
  faqs?: { q: string; a: string }[];
  body?: string;
};

export const services = raw.services as Service[];
export const articles = raw.articles as Article[];
export const faq = raw.faq as { q: string; a: string }[];
export const categories = [...new Set(services.map((s) => s.category))];
export const flagship = services.filter((s) => s.flagship);

export const getService = (slug: string) => services.find((s) => s.slug === slug);
export const getArticle = (slug: string) => articles.find((a) => a.slug === slug);
export const byCategory = (c: string) => services.filter((s) => s.category === c);

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const ARTICLE_SERVICE_MAP: [string, string[]][] = [
  ["gynecomastia-treatment", ["gynecomastia"]],
  ["breast-lift-surgery", ["breast-lift", "breast-implant", "breast-reduction"]],
  ["brow-lift-surgery", ["facelift", "blepharoplasty", "anti-wrinkle-injection"]],
  ["lower-body-lift", ["tummy-tuck", "mommy-makeover", "liposuction"]],
  ["rhinoplasty-surgery", ["rhinoplasty"]],
  ["facelift-surgery", ["facelift", "chin-lift", "blepharoplasty"]],
  ["surgical-vs-non-surgical-facial-aesthetics", ["anti-wrinkle-injection", "thread-lift", "facelift", "vampire-facelift"]],
  ["cosmetic-vs-plastic-vs-reconstructive", ["rhinoplasty", "breast-reduction", "tummy-tuck"]],
  ["how-to-choose-a-plastic-surgeon", ["rhinoplasty", "gynecomastia", "liposuction"]],
  ["international-patients-compression-garments", ["liposuction", "tummy-tuck", "gynecomastia"]],
  ["international-patients-lymphatic-massage", ["liposuction", "tummy-tuck", "mommy-makeover"]],
  ["international-patients-scars", ["tummy-tuck", "breast-lift", "rhinoplasty"]],
  ["mommy-makeover", ["mommy-makeover", "tummy-tuck", "breast-lift", "liposuction"]],
  ["tummy-tuck", ["tummy-tuck", "liposuction", "mommy-makeover"]],
  ["breast-augmentation", ["breast-implant"]],
  ["breast-lift-vs-reduction", ["breast-lift", "breast-reduction"]],
  ["intimate", ["mommy-makeover"]],
  ["facial-contouring", ["facelift", "chin-lift", "rhinoplasty", "anti-wrinkle-injection"]],
  ["rhinoplasty", ["rhinoplasty"]],
  ["blepharoplasty", ["blepharoplasty", "facelift"]],
];

export function relatedService(a: Article): Service | undefined {
  const hit = ARTICLE_SERVICE_MAP.find(([k]) => a.slug.startsWith(k));
  return hit ? getService(hit[1][0]) : undefined;
}

export function relatedArticles(s: Service): Article[] {
  return articles.filter((a) => {
    const hit = ARTICLE_SERVICE_MAP.find(([k]) => a.slug.startsWith(k));
    return hit ? hit[1].includes(s.slug) : false;
  });
}

export function siblingArticles(a: Article, limit = 3): Article[] {
  const sameGroup = articles.filter((x) => x.slug !== a.slug && (x.group ?? "regional") === (a.group ?? "regional"));
  const sameCat = sameGroup.filter((x) => x.category === a.category);
  const rest = sameGroup.filter((x) => x.category !== a.category);
  return [...sameCat, ...rest].slice(0, limit);
}

// Single source for page titles and descriptions (used by pages and by the SEO checker in the staff portal).
export const serviceTitle = (s: Service) => `${s.name} in Delhi NCR | Dr. Sharmistha`;
export const serviceDescription = (s: Service) =>
  `${s.name} across Delhi NCR — Gurgaon (Golf Course Road), South Delhi & Faridabad. Patient Q&A, clinical safety & 1:1 consult with Dr. Sharmistha (AIIMS).`.slice(0, 160);
