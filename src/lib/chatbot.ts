import { services, faq, byCategory, categories, type Service } from "@/lib/content";
import { locations } from "@/lib/locations";
import { site } from "@/lib/site";
import { CERTIFICATES } from "@/lib/certificates";

export type ChatAction = {
  label: string;
  href?: string;
  external?: boolean;
  kind?: "primary" | "secondary" | "whatsapp" | "callback";
  prompt?: string;
};

export type ChatReply = {
  text: string;
  highlights?: string[];
  actions?: ChatAction[];
  suggestions: string[];
  showCallbackForm?: boolean;
  urgent?: boolean;
};

export const INITIAL_CHIPS: string[] = [
  "Explore Treatments",
  "Where can I book a consultation?",
  "How do I know which treatment is suitable for me?",
];

export const GREETING_CARD_LINES = [
  "Welcome! I'm Dr. Sharmistha's Clinical Concierge.",
  "Ask me about procedures, recovery, safety, consultation hours, or clinic locations across Delhi NCR.",
];

const EMERGENCY_RE =
  /\b(heavy bleeding|active bleeding|soaking bandage|uncontrolled pain|chest pain|shortness of breath|difficulty breathing|can't breathe|cannot breathe|fainting|unconscious|high fever|102|103|emergency|sudden swelling|blue skin|calf pain|emergency room)\b/i;

const CALLBACK_RE =
  /\b(call me|callback|call back|leave my number|contact me|talk to someone|speak to team|reach out|ring me)\b/i;

const PRICE_RE =
  /\b(price|pricing|cost|fee|fees|charge|charges|rate|rates|package|budget|expensive|cheap|emi|installment|afford|how much|rupee|inr|rs\.?|₹)\b/i;

const BOOK_RE =
  /\b(book|booking|appointment|slot|slots|schedule|available|availability|timing|timings|hours|open|sunday|saturday|10 ?pm|8 ?pm|online consult|video consult|google meet|consult|consultation)\b/i;

const LOCATION_RE =
  /\b(where|location|locations|address|clinic|hospital|gurgaon|gurugram|golf course|dlf|south delhi|delhi|gk|defence colony|vasant vihar|saket|faridabad|ncr|nabh|nabl|international|outstation|nri|abroad)\b/i;

const DOCTOR_RE =
  /\b(dr\.? ?sharmistha|doctor|surgeon|qualification|qualifications|degree|aiims|mch|experience|credentials|certificate|certificates|dmc|registration|isaps|iaaps|apsi|about|story|reviews|rating|trust)\b/i;

const SAFETY_RE =
  /\b(safe|safety|risk|risks|side effect|side effects|complication|complications|scared|afraid|nervous|anxious|anaesthesia|anesthesia|icu|hepa|hospital grade|non credible|unqualified)\b/i;

const RECOVERY_RE =
  /\b(recovery|recover|heal|healing|aftercare|post op|post-op|downtime|scar|scars|diet|lifestyle|exercise|gym|work|office|follow up|follow-up|home care|garment|compression|massage)\b/i;

const SUITABILITY_RE =
  /\b(which treatment|suitable for me|right for me|right candidate|am i a candidate|confused|not sure|don't know what|recommend|suggest|best option|do i need|help me choose|natural result|ethnicity)\b/i;

const EXPLORE_RE =
  /\b(explore|treatments|treatment|procedures|procedure|services|service|surgeries|surgery|list|menu|what do you do|what do you offer)\b/i;

const WHATSAPP_RE = /\b(whatsapp|phone|number|call|email|contact)\b/i;

const GREET_RE = /^(hi|hello|hey|hii|helo|namaste|good morning|good afternoon|good evening|start|help)[\s!.,?]*$/i;

// Common patient synonyms mapped cleanly to service slugs in data/content.json
const SERVICE_SYNONYMS: [string, string[]][] = [
  ["rhinoplasty", ["rhinoplasty", "nose job", "nose surgery", "nose reshaping", "deviated septum", "septoplasty", "nose bump", "dorsal hump", "crooked nose", "bulbous tip"]],
  ["facelift", ["facelift", "face lift", "sagging face", "jowls", "neck lift", "facial rejuvenation", "deep plane", "brow lift"]],
  ["blepharoplasty", ["blepharoplasty", "eyelid", "eyelids", "eye bag", "eye bags", "droopy eyelid", "hooded eyes", "under eye"]],
  ["chin-lift", ["chin lift", "chin implant", "double chin", "chin surgery", "genioplasty", "jawline"]],
  ["lip-surgery", ["lip surgery", "lip lift", "lip reduction", "lip augmentation", "lip reshaping", "lips"]],
  ["breast-implant", ["breast implant", "breast augmentation", "boob job", "bigger breasts", "breast size", "silicone implant", "implants"]],
  ["breast-lift", ["breast lift", "mastopexy", "saggy breast", "sagging breast", "droopy breast"]],
  ["breast-reduction", ["breast reduction", "heavy breasts", "large breasts", "back pain breast", "reduction mammoplasty"]],
  ["gynecomastia", ["gynecomastia", "gynaecomastia", "gyno", "male breast", "male chest", "man boobs", "puffy nipple", "chest fat"]],
  ["liposuction", ["liposuction", "lipo", "vaser", "fat removal", "body sculpting", "love handles", "thigh fat", "arm fat", "back fat"]],
  ["tummy-tuck", ["tummy tuck", "abdominoplasty", "loose stomach", "belly skin", "diastasis", "mommy pouch", "stomach surgery"]],
  ["mommy-makeover", ["mommy makeover", "post pregnancy", "after pregnancy", "postpartum"]],
  ["hair-transplant", ["hair transplant", "fue", "baldness", "receding hairline", "hair restoration", "hair grafts"]],
  ["prp", ["prp", "platelet rich plasma", "hair fall", "hair thinning"]],
  ["hair-mesotherapy", ["mesotherapy", "hair mesotherapy"]],
  ["hair-booster", ["hair booster", "exosome", "growth factor hair"]],
  ["laser-toning", ["laser toning", "pigmentation", "melasma", "skin glow", "dark spots", "laser"]],
  ["thread-lift", ["thread lift", "non surgical lift", "non-surgical facelift", "threads"]],
  ["anti-wrinkle-injection", ["anti wrinkle", "anti-wrinkle", "botox", "wrinkles", "fine lines", "forehead lines", "crow's feet", "frown lines"]],
  ["vampire-facelift", ["vampire facelift", "vampire facial", "prp facial"]],
];

function normalize(q: string): string {
  return q.toLowerCase().replace(/[^a-z0-9\s.+&-]/g, " ").replace(/\s+/g, " ").trim();
}

function findMatchingService(q: string): Service | null {
  let best: { svc: Service; score: number } | null = null;
  for (const svc of services) {
    let score = 0;
    const nm = svc.name.toLowerCase();
    if (q.includes(nm)) score += 12;
    const slugWords = svc.slug.replace(/-/g, " ");
    if (q.includes(slugWords)) score += 10;

    const syn = SERVICE_SYNONYMS.find(([s]) => s === svc.slug);
    if (syn) {
      for (const term of syn[1]) {
        if (q.includes(term)) score += term.includes(" ") ? 10 : 7;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { svc, score };
    }
  }
  return best ? best.svc : null;
}

function pickFaqSnippet(svc: Service, topic: "recovery" | "cost" | "safety" | "general"): string {
  const secs = svc.sections ?? [];
  const matcher =
    topic === "recovery"
      ? /recover|heal|aftercare|downtime|result/i
      : topic === "cost"
        ? /cost|price|fee|plan/i
        : topic === "safety"
          ? /risk|safe|side effect|nabh|complication/i
          : /what is|about|candidate|medical/i;
  const hit = secs.find((s) => matcher.test(s.heading));
  const raw = (hit?.body || svc.short || "").replace(/\s+/g, " ").trim();
  if (raw.length <= 270) return raw;
  const cut = raw.slice(0, 260);
  const lastPeriod = cut.lastIndexOf(". ");
  return lastPeriod > 100 ? cut.slice(0, lastPeriod + 1) : `${cut.trim()}…`;
}

function buildServiceReply(svc: Service, q: string): ChatReply {
  const asksRecovery = RECOVERY_RE.test(q);
  const asksCost = PRICE_RE.test(q);
  const asksSafety = SAFETY_RE.test(q);

  if (asksCost) {
    return {
      text: `${svc.name} pricing depends on your individual anatomy, surgical complexity, and accredited hospital requirements — so we never publish fixed surgery prices. After a detailed 1:1 private consultation with Dr. Sharmistha, you receive a transparent, itemised cost breakdown with zero hidden fees and no same-day pressure.`,
      highlights: [
        `Online 1:1 consultation fee: Rs. ${site.consultFeeInr.toLocaleString("en-IN")} (Google Meet)`,
        "Surgical quote provided individually after clinical assessment",
      ],
      actions: [
        { label: `Book ${svc.name} Consult`, href: `/book-consultation?service=${encodeURIComponent(svc.name)}`, kind: "primary" },
        { label: `View ${svc.name} Guide`, href: `/services/${svc.slug}`, kind: "secondary" },
      ],
      suggestions: [`${svc.name} recovery`, "Is it safe?", "Clinic locations", "Request a callback"],
    };
  }

  const topic = asksRecovery ? "recovery" : asksSafety ? "safety" : "general";
  const snippet = pickFaqSnippet(svc, topic);
  const meta: string[] = [];
  if (svc.stay) meta.push(`Hospital stay: ${svc.stay}`);
  if (svc.anesthesia) meta.push(`Anaesthesia: ${svc.anesthesia}`);
  if (svc.reviews?.[0]) {
    meta.push(`Patient feedback (${svc.reviews[0].location}): “${svc.reviews[0].quote.slice(0, 120)}${svc.reviews[0].quote.length > 120 ? "…" : ""}”`);
  }

  const lead = asksRecovery
    ? `Here is what to expect during ${svc.name} recovery:`
    : asksSafety
      ? `Safety & risk transparency for ${svc.name}:`
      : `About ${svc.name} with Dr. Sharmistha:`;

  return {
    text: `${lead}\n\n${snippet}`,
    highlights: meta.slice(0, 2),
    actions: [
      { label: `Read ${svc.name} Q&A`, href: `/services/${svc.slug}`, kind: "secondary" },
      { label: `Book ${svc.name} Consult`, href: `/book-consultation?service=${encodeURIComponent(svc.name)}`, kind: "primary" },
    ],
    suggestions: [
      asksRecovery ? `${svc.name} cost` : `${svc.name} recovery`,
      asksSafety ? `${svc.name} recovery` : `Is ${svc.name} safe?`,
      "How do I book?",
      "Explore Treatments",
    ],
  };
}

function findFaqMatch(q: string): { q: string; a: string } | null {
  const words = q.split(" ").filter((w) => w.length >= 4);
  if (!words.length) return null;
  let best: { item: { q: string; a: string }; score: number } | null = null;
  for (const item of faq) {
    const hay = `${item.q} ${item.a}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (item.q.toLowerCase().includes(w)) score += 3;
      else if (hay.includes(w)) score += 1;
    }
    if (score >= 4 && (!best || score > best.score)) best = { item, score };
  }
  return best ? best.item : null;
}

export function getChatReply(rawQuery: string): ChatReply {
  const q = normalize(rawQuery);

  if (!q || GREET_RE.test(q)) {
    return {
      text: "Hello! I'm Dr. Sharmistha's Clinical Concierge. I can help you explore procedures, understand recovery and hospital safety, check consultation hours (Mon–Sat, 10 AM – 10 PM IST), or guide you to book a 1:1 private consultation.",
      actions: [
        { label: "Book a Consultation", href: "/book-consultation", kind: "primary" },
        { label: "Explore Procedures", href: "/services", kind: "secondary" },
      ],
      suggestions: INITIAL_CHIPS,
    };
  }

  // 1. Safety-first emergency triage
  if (EMERGENCY_RE.test(q)) {
    return {
      urgent: true,
      text: `If you are experiencing severe or worsening pain, heavy bleeding, high fever (>101°F), shortness of breath, chest pain, calf swelling, or sudden skin colour change after surgery, please do NOT wait for an online reply. Call the clinic desk immediately or visit the nearest hospital emergency department (dial 108 / 112 in India).`,
      actions: [
        { label: `Call ${site.phone}`, href: site.phoneHref, external: true, kind: "primary" },
        { label: "WhatsApp Urgent Desk", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
      ],
      suggestions: ["Clinic locations", "Recovery & aftercare", "Book a follow-up"],
    };
  }

  // 2. Direct callback request
  if (CALLBACK_RE.test(q)) {
    return {
      text: "Of course — share your name and WhatsApp/phone number below, and Dr. Sharmistha's coordination desk will reach out personally during consultation hours.",
      showCallbackForm: true,
      actions: [
        { label: "Or message on WhatsApp", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
      ],
      suggestions: ["Explore Treatments", "Where can I book a consultation?"],
    };
  }

  // 3. Specific procedure match (handles procedure + cost/recovery/safety combo!)
  const matchedSvc = findMatchingService(q);
  if (matchedSvc) return buildServiceReply(matchedSvc, q);

  // 4. Suitability / "not sure what I need"
  if (SUITABILITY_RE.test(q)) {
    return {
      text: "It's completely normal to be unsure before speaking with a surgeon. In your detailed 1:1 private consultation, Dr. Sharmistha provides a safe, non-judgmental space to discuss your goals openly. With an artistic, anatomical approach, she evaluates how your features will evolve over the years ahead and recommends a tailor-made plan targeting natural, ethnicity-preserving results — and if surgery isn't the right path, she'll tell you plainly.",
      highlights: [
        "1:1 private consultation with Dr. Sharmistha personally (no sales desk)",
        "Written clinical plan with zero same-day pressure to commit",
      ],
      actions: [
        { label: "Book 1:1 Consultation", href: "/book-consultation", kind: "primary" },
        { label: "Explore All Procedures", href: "/services", kind: "secondary" },
      ],
      suggestions: ["Rhinoplasty", "Gynecomastia", "Facelift", "How much does surgery cost?"],
    };
  }

  // 5. Explore treatments overview
  if (EXPLORE_RE.test(q)) {
    const summary = categories.map((cat) => {
      const names = byCategory(cat).slice(0, 4).map((s) => s.name).join(", ");
      return `${cat}: ${names}`;
    });
    return {
      text: "Dr. Sharmistha performs surgical and non-surgical procedures across five specialisations:",
      highlights: summary,
      actions: [
        { label: "Browse All Procedures", href: "/services", kind: "primary" },
        { label: "Book a Consultation", href: "/book-consultation", kind: "secondary" },
      ],
      suggestions: ["Rhinoplasty", "Liposuction", "Breast Reduction", "Gynecomastia", "Hair Transplant"],
    };
  }

  // 6. Pricing / cost policy
  if (PRICE_RE.test(q)) {
    return {
      text: `Surgery fees are never fixed online — final pricing depends on your individual clinical assessment, chosen technique, and accredited hospital requirements. After your 1:1 consultation, you receive a transparent, itemised cost breakdown with zero hidden charges and zero same-day pressure.`,
      highlights: [
        `Online 1:1 video consultation: Rs. ${site.consultFeeInr.toLocaleString("en-IN")} (Google Meet)`,
        "Transparent written surgical estimate shared after evaluation",
      ],
      actions: [
        { label: "Book Consultation for Quote", href: "/book-consultation", kind: "primary" },
        { label: "WhatsApp Coordination Desk", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
      ],
      suggestions: ["Where can I book a consultation?", "Consultation hours", "Safety & NABH care"],
    };
  }

  // 7. Booking & extended hours (10 AM - 10 PM, 30-min after 8 PM!)
  if (BOOK_RE.test(q)) {
    return {
      text: "You can book a 1:1 private online consultation directly on our website in under a minute. Google Meet confirmation is sent automatically on WhatsApp and email.",
      highlights: [
        "Hours: Monday to Saturday, 10:00 AM – 10:00 PM IST (Sundays closed)",
        "Evening flexibility: 30-min slots available from 8:00 PM to 9:30 PM",
        "Private video consultations available for Delhi NCR, outstation & international patients",
      ],
      actions: [
        { label: "Pick a Date & Slot", href: "/book-consultation", kind: "primary" },
        { label: "Request a Callback", kind: "callback", prompt: "Request a callback" },
      ],
      suggestions: ["How much is a consultation?", "Clinic locations", "Meet Dr. Sharmistha"],
    };
  }

  // 8. Locations (Gurgaon & South Delhi featured first, Faridabad included)
  if (LOCATION_RE.test(q)) {
    return {
      text: "Dr. Sharmistha cares for patients across Delhi NCR — with surgical procedures performed in NABH & NABL accredited multi-speciality hospital suites equipped with Class-100 HEPA operating rooms and dedicated ICU.",
      highlights: locations.map((l) => `${l.name}: ${l.areas.slice(0, 4).join(", ")}`),
      actions: [
        { label: "View Delhi NCR Locations", href: "/locations", kind: "secondary" },
        { label: "Book Online Consult First", href: "/book-consultation", kind: "primary" },
      ],
      suggestions: ["Consultation hours", "Safety & NABH care", "Explore Treatments"],
    };
  }

  // 9. Doctor credentials & certificates
  if (DOCTOR_RE.test(q)) {
    return {
      text: `Dr. Sharmistha Bhattacharyya holds an M.Ch. in Plastic & Reconstructive Surgery from AIIMS New Delhi (MS General Surgery, DMC Reg. No. 76143) with ${site.claims.years} years of clinical and surgical practice. She personally conducts every consultation, operation, and follow-up — backed by ${CERTIFICATES.length} verified degrees, fellowships, and CME certificates.`,
      highlights: [
        `Google Rating: ${site.claims.rating} (${site.claims.reviews} verified reviews)`,
        "ISAPS, IAAPS & APSI memberships · One surgeon start to finish",
      ],
      actions: [
        { label: "Meet Dr. Sharmistha", href: "/about-dr-sharmistha", kind: "primary" },
        { label: `View ${CERTIFICATES.length} Certificates`, href: "/about-dr-sharmistha#credentials", kind: "secondary" },
      ],
      suggestions: ["Safety & NABH care", "How do I know which treatment is suitable for me?", "Book a Consultation"],
    };
  }

  // 10. Safety & NABH
  if (SAFETY_RE.test(q)) {
    return {
      text: "Patient safety is non-negotiable. Every operation takes place in an NABH & NABL accredited multi-speciality hospital with Class-100 HEPA operating theatres, dedicated ICU backup, and qualified on-site anaesthesiologists. Dr. Sharmistha never delegates surgery to trainees and candidly discusses realistic risks and alternatives during your consultation.",
      highlights: [
        "Hospital-grade pre-anaesthetic checkup (PAC) before surgery",
        "Structured written post-op red-flag safety instructions for home care",
      ],
      actions: [
        { label: "Meet Dr. Sharmistha", href: "/about-dr-sharmistha", kind: "secondary" },
        { label: "Book Safety Assessment", href: "/book-consultation", kind: "primary" },
      ],
      suggestions: ["Recovery & aftercare", "Where can I book a consultation?", "Explore Treatments"],
    };
  }

  // 11. Recovery & aftercare
  if (RECOVERY_RE.test(q)) {
    return {
      text: "Every surgical plan includes well-structured aftercare with detailed home-based care instructions — covering your diet habits, lifestyle choices, compression care, medication schedule, and predictable needs during recovery. Dr. Sharmistha and her team stay with you through handholding and scheduled reviews at day 7, day 30, month 3, and month 12.",
      actions: [
        { label: "Read Patient Guides", href: "/blog", kind: "secondary" },
        { label: "Book a Consultation", href: "/book-consultation", kind: "primary" },
      ],
      suggestions: ["Rhinoplasty recovery", "Liposuction recovery", "Safety & NABH care"],
    };
  }

  // 12. WhatsApp / phone / email
  if (WHATSAPP_RE.test(q)) {
    return {
      text: `You can reach Dr. Sharmistha's coordination desk directly on WhatsApp or phone, Monday to Saturday (10:00 AM – 10:00 PM IST).`,
      highlights: [
        `WhatsApp Desk: ${site.connect.whatsappNumber}`,
        `Clinic Phone: ${site.phone}`,
        `Email: ${site.email}`,
      ],
      actions: [
        { label: "Chat on WhatsApp", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
        { label: "Request a Callback", kind: "callback", prompt: "Request a callback" },
      ],
      suggestions: ["Book a Consultation", "Clinic locations", "Explore Treatments"],
    };
  }

  // 13. General FAQ keyword match
  const matchedFaq = findFaqMatch(q);
  if (matchedFaq) {
    return {
      text: `${matchedFaq.q}\n\n${matchedFaq.a}`,
      actions: [
        { label: "Book a Consultation", href: "/book-consultation", kind: "primary" },
        { label: "Chat on WhatsApp", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
      ],
      suggestions: INITIAL_CHIPS,
    };
  }

  // 14. Graceful fallback with callback offer
  return {
    text: "I'd love to give you an accurate answer rather than guess! You can ask about any specific procedure (like rhinoplasty, facelift, gynecomastia, breast surgery, liposuction, or hair restoration), recovery, safety, pricing policy, or clinic locations — or leave your number for a personal callback from Dr. Sharmistha's team.",
    actions: [
      { label: "Leave Number for Callback", kind: "callback", prompt: "Request a callback" },
      { label: "Book 1:1 Consultation", href: "/book-consultation", kind: "primary" },
      { label: "WhatsApp Desk", href: site.connect.whatsappHref, external: true, kind: "whatsapp" },
    ],
    suggestions: ["Explore Treatments", "Where can I book a consultation?", "Meet Dr. Sharmistha"],
  };
}
