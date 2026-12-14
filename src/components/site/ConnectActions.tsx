"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";

type Props = {
  cardUrl: string;
  doctorName: string;
  whatsappPhone: string;
  clinicPhone: string;
  email: string;
  hospitalAddress: string;
  instagramUrl: string;
  linkedinUrl: string;
};

/** Build a standard vCard 3.0 payload so iOS/Android save the clinic card in one tap. */
function buildVCard(p: Props): string {
  const digits = (v: string) => v.replace(/[^\d+]/g, "");
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Bhattacharyya;Sharmistha;;Dr.;MCh",
    `FN:${p.doctorName}`,
    "ORG:Dr. Sharmistha Bhattacharyya | Plastic & Aesthetic Surgery",
    "TITLE:Plastic, Aesthetic & Reconstructive Surgeon (AIIMS New Delhi | ISAPS)",
    `TEL;TYPE=CELL,WHATSAPP:${digits(p.whatsappPhone)}`,
    `TEL;TYPE=WORK,VOICE:${digits(p.clinicPhone)}`,
    `EMAIL;TYPE=INTERNET,WORK:${p.email}`,
    `ADR;TYPE=WORK:;;${p.hospitalAddress}`,
    `URL:${p.cardUrl}`,
    `X-SOCIALPROFILE;type=instagram:${p.instagramUrl}`,
    `X-SOCIALPROFILE;type=linkedin:${p.linkedinUrl}`,
    "NOTE:MCh Plastic Surgery (AIIMS New Delhi) · ISAPS Rhinoplasty Fellow · Delhi NCR (Gurgaon, South Delhi, Faridabad)",
    "END:VCARD",
  ].join("\r\n");
}

export function ConnectActions(props: Props) {
  const [copied, setCopied] = useState(false);

  const handleSaveContact = () => {
    const vcf = buildVCard(props);
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Dr-Sharmistha-Bhattacharyya.vcf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${props.doctorName} | Plastic & Aesthetic Surgeon`,
          text: "Book a 1:1 consultation or connect directly with Dr. Sharmistha Bhattacharyya's clinic (Delhi NCR).",
          url: props.cardUrl,
        });
        return;
      } catch {
        // User dismissed native share sheet; fall through to clipboard copy cleanly
      }
    }
    try {
      await navigator.clipboard.writeText(props.cardUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        onClick={handleSaveContact}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-forest/15 bg-ivory/80 px-3.5 py-2.5 text-xs font-semibold text-forest transition-colors hover:border-gold hover:bg-white cursor-pointer"
      >
        <Download className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
        <span>Save Contact</span>
      </button>
      <button
        type="button"
        onClick={handleShare}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-forest/15 bg-ivory/80 px-3.5 py-2.5 text-xs font-semibold text-forest transition-colors hover:border-gold hover:bg-white cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="size-3.5 shrink-0 text-p-primary" aria-hidden />
            <span>Link Copied</span>
          </>
        ) : (
          <>
            <Share2 className="size-3.5 shrink-0 text-gold-deep" aria-hidden />
            <span className="sm:hidden">Share Card</span>
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <span>Share / Copy</span>
              <Copy className="size-3 opacity-60" aria-hidden />
            </span>
          </>
        )}
      </button>
    </div>
  );
}
