"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Article } from "@/lib/content";

type TabKey = "all" | "blogs" | "international" | "regional";

export function BlogDirectory({ articles }: { articles: Article[] }) {
  const [tab, setTab] = useState<TabKey>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => ({
    all: articles.length,
    blogs: articles.filter((a) => (a.group ?? "regional") === "blogs").length,
    international: articles.filter((a) => a.group === "international").length,
    regional: articles.filter((a) => (a.group ?? "regional") === "regional").length,
  }), [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      const grp = a.group ?? "regional";
      if (tab !== "all" && grp !== tab) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tag.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [articles, tab, query]);

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "all", label: "All Guides & Blogs", count: counts.all },
    { key: "blogs", label: "Clinical Blogs", count: counts.blogs },
    { key: "international", label: "International Patients", count: counts.international },
    { key: "regional", label: "Delhi NCR Guides", count: counts.regional },
  ];

  return (
    <div>
      {/* Filter bar */}
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter articles by collection">
          {tabs.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`min-h-10 rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                  active
                    ? "border-forest bg-forest text-ivory"
                    : "border-forest/20 bg-white text-forest hover:border-gold hover:bg-sage/40"
                }`}
              >
                {t.label} <span className={active ? "text-gold" : "text-stone"}>({t.count})</span>
              </button>
            );
          })}
        </div>

        <label className="relative block w-full lg:w-80">
          <span className="sr-only">Search articles</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search procedure, topic, or recovery..."
            className="min-h-11 w-full rounded-full border border-forest/20 bg-white pl-10 pr-4 text-sm text-ink focus:border-forest"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-forest/15 bg-white p-10 text-center">
          <p className="font-display text-2xl text-forest">No matching articles found</p>
          <p className="mt-2 text-sm text-stone">Try clearing your search or switching back to All Guides &amp; Blogs.</p>
          <button
            type="button"
            onClick={() => { setTab("all"); setQuery(""); }}
            className="btn btn-line mt-5 text-xs"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2 lg:gap-8">
          {filtered.map((a, idx) => (
            <li
              key={a.slug}
              className="glass-card-light flex flex-col justify-between border border-forest/15 bg-white/85 p-6 md:p-7 rounded-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gold-deep font-semibold uppercase tracking-wider">
                  <span>{String(idx + 1).padStart(2, "0")} · {a.category}</span>
                  <span className="text-stone/75">{a.readTime}</span>
                </div>
                <Link
                  href={`/blog/${a.slug}`}
                  className="mt-3 block font-display text-2xl leading-snug text-forest hover:text-gold-deep transition-colors"
                >
                  {a.title}
                </Link>
                <p className="mt-3 text-sm md:text-base text-stone leading-relaxed">{a.excerpt}</p>
              </div>
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-forest/10 pt-4">
                <span className="text-[11px] font-medium text-stone">{a.tag}</span>
                <Link
                  href={`/blog/${a.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-forest hover:text-gold-deep transition-colors shrink-0"
                >
                  Read guide →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
