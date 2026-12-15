// Strip invisible bidi/copy-paste markers (e.g. LRM/RLM from WhatsApp) and normalize to strict E.164.
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

/** ITU-T E.164 international phone number: '+' followed by 8 to 15 digits (no leading 0). */
export const E164_RE = /^\+[1-9]\d{7,14}$/;

/** Normalize Indian and international numbers (spaces, dashes, parens, dots, `00` IDD, `+1 ...`) to E.164. */
export function normalizePhone(raw: string): string {
  const cleaned = raw.replace(INVISIBLE_CHARS, "").trim();
  const hasPlus = cleaned.startsWith("+");
  const d = cleaned.replace(/\D/g, "");
  if (!d) return "";

  if (hasPlus) {
    // Handle common accidental trunk '0' after +91 (e.g. +91 09876543210 -> +919876543210)
    if (d.startsWith("910") && d.length === 13) return `+91${d.slice(3)}`;
    return `+${d}`;
  }

  // Handle '00' international dialing prefix without '+' (e.g. 001 779 597 0565 -> +17795970565)
  if (d.startsWith("00") && d.length >= 10) {
    const rest = d.slice(2);
    if (rest.startsWith("910") && rest.length === 13) return `+91${rest.slice(3)}`;
    return `+${rest}`;
  }

  if (d.length === 10) return `+91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
  if (d.length === 12 && d.startsWith("91")) return `+${d}`;
  return `+${d}`;
}

/** Validate normalized number is strict E.164 (and valid [6-9] mobile start for +91). */
export function isValidPhone(raw: string): boolean {
  const e164 = normalizePhone(raw);
  if (!E164_RE.test(e164)) return false;
  if (e164.startsWith("+91")) return /^\+91[6-9]\d{9}$/.test(e164);
  return true;
}

/** WhatsApp Cloud API format: pure country-code + number digits without '+'. */
export const waDigits = (e164OrRaw: string) => normalizePhone(e164OrRaw).replace(/\D/g, "");
