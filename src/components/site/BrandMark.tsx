"use client";

import { useId } from "react";
import { SB_CREST_PATHS } from "@/lib/brand-mark-paths";

/**
 * Bespoke SB monogram crest uniting Dr. Sharmistha Bhattacharyya's initials
 * around a sculpted aesthetic contour line inside a midnight navy medallion.
 */
export function BrandMark({
  className = "size-9",
  label,
}: {
  className?: string;
  label?: string;
}) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");
  const bgId = `sb-em-${uid}`;
  const goldId = `sb-gold-${uid}`;
  const spineId = `sb-spine-${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <radialGradient id={bgId} cx="38%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#243b59" />
          <stop offset="56%" stopColor="#142338" />
          <stop offset="100%" stopColor="#0b1524" />
        </radialGradient>
        <linearGradient id={goldId} x1="14%" y1="10%" x2="88%" y2="92%">
          <stop offset="0%" stopColor="#f5e6c8" />
          <stop offset="32%" stopColor="#dec394" />
          <stop offset="68%" stopColor="#c1a06c" />
          <stop offset="100%" stopColor="#ecd8b3" />
        </linearGradient>
        <linearGradient id={spineId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f8edd6" />
          <stop offset="48%" stopColor="#e3c99b" />
          <stop offset="100%" stopColor="#b89763" />
        </linearGradient>
      </defs>

      <circle cx="60" cy="60" r="56" fill={`url(#${bgId})`} />
      <circle cx="60" cy="60" r="54.2" stroke={`url(#${goldId})`} strokeWidth="2.8" />
      <circle cx="60" cy="60" r="48.8" stroke={`url(#${goldId})`} strokeWidth="0.85" strokeOpacity="0.52" />
      <path d={SB_CREST_PATHS.star} fill="#f7e6c0" />
      <path d={SB_CREST_PATHS.sGlyph} fill={`url(#${goldId})`} />
      <path d={SB_CREST_PATHS.bBowls} fill={`url(#${goldId})`} />
      <path d={SB_CREST_PATHS.bSpine} fill={`url(#${spineId})`} />
      <path
        d={SB_CREST_PATHS.arc}
        stroke={`url(#${goldId})`}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  );
}
