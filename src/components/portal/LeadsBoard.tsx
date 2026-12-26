"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Phone, MessageCircle, CalendarClock, Search, ExternalLink } from "lucide-react";
import type { Lead } from "@/lib/repo";
import { LeadStatus } from "./Actions";

function sourceMeta(src: string): { label: string; cls: string } {
  const s = src.toLowerCase();
  if (s === "whatsapp_button") return { label: "WhatsApp Button", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  if (s === "whatsapp_chat") return { label: "WhatsApp Chat", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  if (s === "chatbot") return { label: "Website Chatbot", cls: "bg-blue-50 text-blue-800 border-blue-200" };
  if (s.includes("google")) return { label: src, cls: "bg-amber-50 text-amber-900 border-amber-200" };
  if (s.includes("instagram")) return { label: src, cls: "bg-pink-50 text-pink-800 border-pink-200" };
  return { label: src || "Direct", cls: "bg-p-mint text-p-primary border-p-border" };
}

function waDigitsSimple(phone: string) {
  const d = phone.replace(/\D+/g, "");
  return d.length === 10 ? `91${d}` : d;
}

export function LeadsBoard({ leads }: { leads: Lead[] }) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [sourceFilter, setSourceFilter] = useState<string>("All");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c = { all: leads.length, new: 0, contacted: 0, follow: 0, booked: 0 };
    for (const l of leads) {
      if (l.status === "New") c.new++;
      else if (l.status === "Contacted") c.contacted++;
      else if (l.status === "Follow-up due") c.follow++;
      else if (l.status === "Booked") c.booked++;
    }
    return c;
  }, [leads]);

  const sources = useMemo(
    () => Array.from(new Set(leads.map((l) => l.source))).sort(),
    [leads],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "All" && l.status !== statusFilter) return false;
      if (sourceFilter !== "All" && l.source !== sourceFilter) return false;
      if (!q) return true;
      return `${l.name} ${l.phone} ${l.email || ""} ${l.interest} ${l.message || ""} ${l.source}`
        .toLowerCase()
        .includes(q);
    });
  }, [leads, statusFilter, sourceFilter, query]);

  const pillTabs: [string, string, number][] = [
    ["All", "All", counts.all],
    ["New", "New", counts.new],
    ["Contacted", "Contacted", counts.contacted],
    ["Follow-up due", "Follow-up", counts.follow],
    ["Booked", "Booked", counts.booked],
  ];

  return (
    <div className="space-y-5">
      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="solid p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted">Total Enquiries</p>
          <p className="mt-2 font-portal text-3xl font-semibold text-p-primary">{counts.all}</p>
        </div>
        <div className="solid p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted">New / Action Required</p>
          <p className="mt-2 font-portal text-3xl font-semibold text-amber-700">{counts.new}</p>
        </div>
        <div className="solid p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted">Contacted / Follow-up</p>
          <p className="mt-2 font-portal text-3xl font-semibold text-blue-800">{counts.contacted + counts.follow}</p>
        </div>
        <div className="solid p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-p-muted">Booked / Converted</p>
          <p className="mt-2 font-portal text-3xl font-semibold text-emerald-700">{counts.booked}</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="solid flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {pillTabs.map(([key, label, cnt]) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-p-primary bg-p-primary text-white"
                    : "border-p-border bg-white text-p-text hover:border-p-primary/40"
                }`}
              >
                <span>{label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-white/20 text-white" : "bg-p-mint text-p-primary"}`}>
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="p-input !min-h-10 !w-auto text-xs"
          >
            <option value="All">All Sources</option>
            {sources.map((src) => (
              <option key={src} value={src}>
                {sourceMeta(src).label}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:flex-none sm:w-56">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-p-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, notes…"
              className="p-input !min-h-10 !pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="solid p-10 text-center">
          <p className="font-portal text-lg text-p-primary">No matching enquiries</p>
          <p className="mt-1 text-xs text-p-muted">Try clearing your search or switching status filter.</p>
        </div>
      ) : (
        <div className="solid overflow-hidden">
          <div className="hidden lg:grid lg:grid-cols-[1.4fr_1.1fr_0.9fr_1.5fr_0.8fr_1.4fr] gap-4 border-b border-p-border bg-p-bg/80 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-p-muted">
            <div>Patient / Contact</div>
            <div>Procedure / Request</div>
            <div>Source</div>
            <div>Message / Notes</div>
            <div>Received</div>
            <div>Status &amp; Actions</div>
          </div>

          <ul className="divide-y divide-p-border">
            {filtered.map((r) => {
              const sm = sourceMeta(r.source);
              return (
                <li
                  key={r.id}
                  className="grid gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[1.4fr_1.1fr_0.9fr_1.5fr_0.8fr_1.4fr] lg:items-start lg:gap-4 hover:bg-p-bg/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-p-text truncate">{r.name}</p>
                    <a href={`tel:${r.phone}`} className="text-xs text-p-muted underline hover:text-p-primary block mt-0.5">
                      {r.phone}
                    </a>
                    {r.email && <p className="text-[11px] text-p-muted truncate">{r.email}</p>}
                  </div>

                  <div>
                    <span className="inline-block rounded-lg bg-p-mint px-2.5 py-1 text-xs font-semibold text-p-primary">
                      {r.interest}
                    </span>
                  </div>

                  <div>
                    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sm.cls}`}>
                      {sm.label}
                    </span>
                  </div>

                  <div className="text-xs text-p-muted leading-relaxed">
                    {r.message ? (
                      <p className="line-clamp-3 italic">&ldquo;{r.message}&rdquo;</p>
                    ) : (
                      <span className="opacity-50">—</span>
                    )}
                  </div>

                  <div className="text-xs text-p-muted whitespace-nowrap">{r.when}</div>

                  <div className="space-y-2">
                    <LeadStatus id={r.id} status={r.status} />
                    <div className="flex flex-wrap gap-1.5">
                      <Link
                        href={`/staff/messages?phone=${encodeURIComponent(r.phone)}`}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-p-primary px-2.5 text-[11px] font-semibold text-white hover:opacity-90"
                      >
                        <MessageCircle size={12} aria-hidden /> Inbox
                      </Link>
                      <a
                        href={`https://wa.me/${waDigitsSimple(r.phone)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-600/30 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <ExternalLink size={12} aria-hidden /> WhatsApp
                      </a>
                      <a
                        href={`tel:${r.phone}`}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-p-border bg-white px-2.5 text-[11px] font-semibold text-p-text hover:border-p-primary"
                      >
                        <Phone size={12} aria-hidden /> Call
                      </a>
                      <Link
                        href="/staff/schedule"
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-gold/50 bg-sage/60 px-2.5 text-[11px] font-semibold text-p-primary hover:bg-sage"
                      >
                        <CalendarClock size={12} aria-hidden /> Schedule
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
