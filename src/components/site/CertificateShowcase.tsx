"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Award, ChevronLeft, ChevronRight, Eye, Pause, Play, ShieldCheck, X } from "lucide-react";
import {
  CERTIFICATES,
  CERTIFICATE_CATEGORIES,
  FEATURED_CERTIFICATES,
  type CertificateCategory,
  type CertificateItem,
} from "@/lib/certificates";

function CertificateModal({
  items,
  activeIndex,
  onClose,
  onNavigate,
}: {
  items: CertificateItem[];
  activeIndex: number;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}) {
  const cert = items[activeIndex];
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") onNavigate((activeIndex - 1 + items.length) % items.length);
      else if (e.key === "ArrowRight") onNavigate((activeIndex + 1) % items.length);
    }

    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeIndex, items.length, onClose, onNavigate]);

  if (!cert) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Verified credential: ${cert.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest-deep/90 p-3 sm:p-6 md:backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-sm border border-gold/30 bg-ivory text-forest shadow-2xl lg:grid lg:grid-cols-[1.35fr_.95fr]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close certificate preview"
          className="absolute right-3 top-3 z-20 inline-flex size-10 items-center justify-center rounded-full border border-forest/15 bg-ivory/95 text-forest shadow hover:bg-white transition-colors"
        >
          <X size={18} />
        </button>

        {/* Left: High-res full uncropped certificate scan */}
        <div className="relative flex min-h-[16rem] items-center justify-center bg-forest-deep p-4 sm:p-6">
          <Image
            src={cert.src}
            alt={cert.alt}
            width={cert.width}
            height={cert.height}
            sizes="(min-width: 1024px) 62vw, 95vw"
            className="max-h-[48vh] lg:max-h-[78vh] w-auto rounded-sm bg-white object-contain shadow-2xl"
            priority
          />
        </div>

        {/* Right: Verified clinical provenance & explanation */}
        <div className="flex flex-col justify-between overflow-y-auto p-5 sm:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2 pr-10">
              <span className="inline-flex items-center gap-1 rounded-full bg-sage px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-forest">
                <ShieldCheck size={13} className="text-gold-deep" /> {cert.category}
              </span>
              <span className="rounded-full border border-forest/15 px-2.5 py-0.5 text-[11px] font-medium text-stone">
                {cert.year}
              </span>
            </div>

            <h3 className="mt-3 font-display text-2xl leading-snug text-forest">
              {cert.title}
            </h3>

            <dl className="mt-4 space-y-2.5 border-y border-forest/12 py-4 text-sm">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">Issuing Body</dt>
                <dd className="mt-0.5 font-medium text-forest">{cert.issuer}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">Role / Scope</dt>
                <dd className="mt-0.5 text-stone">{cert.role}</dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">Date</dt>
                  <dd className="mt-0.5 text-stone">{cert.date}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">Location</dt>
                  <dd className="mt-0.5 text-stone">{cert.location}</dd>
                </div>
              </div>
              {cert.accreditation && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">Accreditation / Faculty</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1.5 rounded bg-gold/15 px-2.5 py-1 text-xs font-semibold text-forest">
                    <Award size={13} className="shrink-0 text-gold-deep" />
                    <span>{cert.accreditation}</span>
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-deep">
                Why this matters for your surgery
              </p>
              <p className="mt-1 text-sm leading-relaxed text-stone">
                {cert.patientBenefit}
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-forest/10 pt-4">
            <span className="text-xs text-stone">
              Document {activeIndex + 1} of {items.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate((activeIndex - 1 + items.length) % items.length)}
                className="inline-flex h-9 items-center gap-1 rounded-sm border border-forest/20 px-3 text-xs font-medium text-forest hover:bg-sage transition-colors"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                onClick={() => onNavigate((activeIndex + 1) % items.length)}
                className="inline-flex h-9 items-center gap-1 rounded-sm border border-forest/20 px-3 text-xs font-medium text-forest hover:bg-sage transition-colors"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CertificateCard({
  cert,
  onInspect,
  compact = false,
}: {
  cert: CertificateItem;
  onInspect: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onInspect}
      className={`group flex flex-col text-left rounded-sm border border-forest/12 bg-ivory/95 p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-gold-deep/60 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-gold-deep/60 ${
        compact ? "w-[16.5rem] sm:w-[19rem] shrink-0" : "w-full h-full"
      }`}
    >
      {/* Framed certificate image — never crops official seals or signatures */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xs border border-forest/10 bg-white p-2">
        <Image
          src={cert.src}
          alt={cert.alt}
          width={cert.width}
          height={cert.height}
          sizes={compact ? "(min-width: 640px) 304px, 264px" : "(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 94vw"}
          className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-forest-deep/85 px-2 py-0.5 text-[10px] font-medium text-ivory opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          <Eye size={11} /> Inspect
        </span>
      </div>

      {/* Metadata caption */}
      <div className="mt-3 flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-gold-deep">
            <span className="truncate">{cert.shortIssuer}</span>
            <span className="shrink-0 rounded bg-sage px-1.5 py-0.5 text-forest">{cert.year}</span>
          </div>
          <h3 className="mt-1.5 font-display text-sm sm:text-base leading-snug text-forest line-clamp-2 group-hover:text-gold-deep transition-colors">
            {cert.title}
          </h3>
          {!compact && (
            <p className="mt-1.5 text-xs leading-relaxed text-stone line-clamp-2">
              {cert.accreditation ?? cert.role}
            </p>
          )}
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-forest/8 pt-2 text-[11px] font-medium text-forest/75 group-hover:text-gold-deep transition-colors">
          <span className="truncate">{cert.accreditation ? "CME / Verified Record" : cert.date}</span>
          <span aria-hidden className="shrink-0 ml-2">Zoom →</span>
        </div>
      </div>
    </button>
  );
}

export function CertificateShowcase({ mode }: { mode: "home" | "vault" }) {
  const [modalIndex, setModalIndex] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(true);
  const [category, setCategory] = useState<"All" | CertificateCategory>("All");
  const railRef = useRef<HTMLDivElement>(null);

  if (mode === "home") {
    const items = FEATURED_CERTIFICATES;
    const isModalOpen = modalIndex !== null;

    function nudge(dir: -1 | 1) {
      setAutoPlay(false);
      requestAnimationFrame(() => {
        railRef.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
      });
    }

    return (
      <div>
        {/* Controls strip */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-stone flex items-center gap-1.5">
            <ShieldCheck size={15} className="text-gold-deep shrink-0" />
            <span>
              Click any certificate to inspect seals, signatures &amp; State Medical Council CME accreditations
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              aria-pressed={!autoPlay}
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-forest/20 bg-ivory/90 px-3 text-xs font-medium text-forest hover:border-gold-deep/50 transition-colors"
            >
              {autoPlay ? <Pause size={13} /> : <Play size={13} />}
              <span>{autoPlay ? "Pause strip" : "Auto-drift"}</span>
            </button>
            <button
              type="button"
              onClick={() => nudge(-1)}
              aria-label="Previous certificates"
              className="inline-flex size-9 items-center justify-center rounded-sm border border-forest/20 bg-ivory/90 text-forest hover:border-gold-deep/50 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => nudge(1)}
              aria-label="Next certificates"
              className="inline-flex size-9 items-center justify-center rounded-sm border border-forest/20 bg-ivory/90 text-forest hover:border-gold-deep/50 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Auto-drifting calm ticker OR interactive horizontal scroll strip when paused */}
        {autoPlay ? (
          <div className="cert-marquee-wrap relative overflow-hidden py-1">
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 sm:w-12 bg-gradient-to-r from-sage to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 sm:w-12 bg-gradient-to-l from-sage to-transparent" />
            <div className={`cert-marquee-track gap-4 ${isModalOpen ? "is-paused" : ""}`}>
              {items.map((cert, idx) => (
                <CertificateCard
                  key={cert.id}
                  cert={cert}
                  compact
                  onInspect={() => setModalIndex(idx)}
                />
              ))}
              {/* Decorative loop clone hidden from screen readers & bots to prevent duplicate indexing */}
              <div aria-hidden="true" className="flex gap-4">
                {items.map((cert, idx) => (
                  <CertificateCard
                    key={`${cert.id}-loop`}
                    cert={cert}
                    compact
                    onInspect={() => setModalIndex(idx)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={railRef}
            className="flex gap-4 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory pad-scroll"
          >
            {items.map((cert, idx) => (
              <div key={cert.id} className="snap-start">
                <CertificateCard
                  cert={cert}
                  compact
                  onInspect={() => setModalIndex(idx)}
                />
              </div>
            ))}
          </div>
        )}

        {modalIndex !== null && (
          <CertificateModal
            items={items}
            activeIndex={modalIndex}
            onClose={() => setModalIndex(null)}
            onNavigate={setModalIndex}
          />
        )}
      </div>
    );
  }

  // Vault mode: Full 15-certificate categorized grid
  const filtered =
    category === "All"
      ? CERTIFICATES
      : CERTIFICATES.filter((c) => c.category === category);

  return (
    <div>
      {/* Filter Pills */}
      <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Filter certificates by training discipline">
        {CERTIFICATE_CATEGORIES.map((cat) => {
          const count =
            cat === "All"
              ? CERTIFICATES.length
              : CERTIFICATES.filter((c) => c.category === cat).length;
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-colors ${
                active
                  ? "bg-forest text-ivory border-forest shadow-sm"
                  : "bg-ivory/80 text-forest border-forest/15 hover:border-gold-deep/50"
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Categorized Full Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((cert, idx) => (
          <figure key={cert.id} className="h-full">
            <CertificateCard
              cert={cert}
              onInspect={() => setModalIndex(idx)}
            />
          </figure>
        ))}
      </div>

      {modalIndex !== null && (
        <CertificateModal
          items={filtered}
          activeIndex={modalIndex}
          onClose={() => setModalIndex(null)}
          onNavigate={setModalIndex}
        />
      )}
    </div>
  );
}
