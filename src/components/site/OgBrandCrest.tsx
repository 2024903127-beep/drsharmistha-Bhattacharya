import { SB_CREST_PATHS } from "@/lib/brand-mark-paths";

/**
 * Satori / next/og compatible inline SVG crest (server-safe, flat high-contrast palette).
 */
export function OgBrandCrest({ size = 76 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="56" fill="#12362b" />
      <circle cx="60" cy="60" r="54.2" stroke="#dfc082" strokeWidth="2.8" />
      <circle cx="60" cy="60" r="48.8" stroke="#dfc082" strokeWidth="0.9" strokeOpacity="0.52" />
      <path d={SB_CREST_PATHS.star} fill="#f7e6c0" />
      <path d={SB_CREST_PATHS.sGlyph} fill="#dfc082" />
      <path d={SB_CREST_PATHS.bBowls} fill="#dfc082" />
      <path d={SB_CREST_PATHS.bSpine} fill="#f3deb0" />
      <path d={SB_CREST_PATHS.arc} stroke="#dfc082" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.85" />
    </svg>
  );
}
