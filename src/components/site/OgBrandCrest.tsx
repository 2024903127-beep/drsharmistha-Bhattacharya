import { SB_CREST_PATHS } from "@/lib/brand-mark-paths";

/**
 * Satori / next/og compatible inline SVG crest (server-safe, flat high-contrast palette).
 */
export function OgBrandCrest({ size = 76 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="56" fill="#142338" />
      <circle cx="60" cy="60" r="54.2" stroke="#dec394" strokeWidth="2.8" />
      <circle cx="60" cy="60" r="48.8" stroke="#dec394" strokeWidth="0.9" strokeOpacity="0.52" />
      <path d={SB_CREST_PATHS.star} fill="#f5e6c8" />
      <path d={SB_CREST_PATHS.sGlyph} fill="#dec394" />
      <path d={SB_CREST_PATHS.bBowls} fill="#dec394" />
      <path d={SB_CREST_PATHS.bSpine} fill="#f0ddb8" />
      <path d={SB_CREST_PATHS.arc} stroke="#dec394" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.85" />
    </svg>
  );
}
