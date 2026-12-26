"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Layers,
  PenLine,
  Archive,
  ArchiveRestore,
  FileText,
  Sparkles,
  FolderOpen,
} from "lucide-react";
import { Badge } from "./ui";
import { DocActions } from "./Actions";
import type { Appt, DocRow } from "@/lib/repo";

const isCombinedDoc = (name: string) => /^visit-combined-/i.test(name);

function friendlyKind(name: string, kind: string): string {
  const fn = name.toLowerCase();
  if (isCombinedDoc(fn)) return "Combined Visit PDF";
  if (fn.startsWith("discharge-summary-")) return "OT Discharge Summary";
  if (fn.startsWith("prescription-typed-")) return "Typed Prescription";
  if (kind === "prescription_pad") return "Handwritten A4 Pad";
  if (kind === "prescription_photo") return "Prescription Photo";
  if (kind === "report") return "Report";
  if (kind === "invoice") return "Receipt";
  return kind;
}

function pageCountBadge(name: string): string | null {
  const m = name.match(/-(\d+)pages?\.pdf$/i);
  if (!m) return null;
  return `${m[1]} page${m[1] === "1" ? "" : "s"}`;
}

export function PatientVisitsArchive({
  patientId,
  appts,
  docs,
  initialArchivedIds,
}: {
  patientId: string;
  appts: Appt[];
  docs: DocRow[];
  initialArchivedIds: string[];
}) {
  const router = useRouter();
  const [archivedIds, setArchivedIds] = useState<string[]>(initialArchivedIds);
  const [showArchived, setShowArchived] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showIndividual, setShowIndividual] = useState<Record<string, boolean>>({});
  const [combiningVisit, setCombiningVisit] = useState<string | null>(null);
  const [visitMsg, setVisitMsg] = useState<Record<string, string>>({});

  // Group docs strictly by visit (appointmentId)
  const docsByVisit = new Map<string, DocRow[]>();
  const orphanDocs: DocRow[] = [];
  for (const d of docs) {
    if (d.appointmentId && appts.some((a) => a.id === d.appointmentId)) {
      const list = docsByVisit.get(d.appointmentId) ?? [];
      list.push(d);
      docsByVisit.set(d.appointmentId, list);
    } else {
      orphanDocs.push(d);
    }
  }

  const archivedSet = new Set(archivedIds);
  const archivedCount = appts.filter((a) => archivedSet.has(a.id)).length;
  const visibleAppts = showArchived ? appts : appts.filter((a) => !archivedSet.has(a.id));

  const toggleExpand = (id: string) => setExpanded((p) => ({ ...p, [id]: !p[id] }));
  const toggleInd = (id: string) => setShowIndividual((p) => ({ ...p, [id]: !p[id] }));

  async function toggleArchive(appointmentId: string, archive: boolean) {
    const res = await fetch(`/api/staff/patients/${patientId}/archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId, archived: archive }),
    })
      .then((r) => r.json())
      .catch(() => ({ ok: false }));
    if (res.ok && Array.isArray(res.archivedIds)) {
      setArchivedIds(res.archivedIds);
    }
  }

  async function combineVisit(appointmentId: string) {
    setCombiningVisit(appointmentId);
    setVisitMsg((p) => ({ ...p, [appointmentId]: "" }));
    try {
      const r = await fetch("/api/staff/documents/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId }),
      }).then((x) => x.json());
      if (!r.ok) {
        setVisitMsg((p) => ({ ...p, [appointmentId]: r.error || "Could not combine PDFs." }));
        return;
      }
      setVisitMsg((p) => ({
        ...p,
        [appointmentId]: `Combined ${r.sourceCount} files into 1 PDF (${r.pageCount} page${r.pageCount === 1 ? "" : "s"}).`,
      }));
      setExpanded((p) => ({ ...p, [appointmentId]: true }));
      router.refresh();
    } catch {
      setVisitMsg((p) => ({ ...p, [appointmentId]: "Network error while combining." }));
    } finally {
      setCombiningVisit(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* ── Visits & Per-Visit Archived Documents ── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-p-primary">
              Visits &amp; Prescriptions Archive
            </h2>
            <p className="text-xs text-p-muted">
              Click any visit to expand documents, combine multiple papers into 1 PDF, or re-open to continue editing.
            </p>
          </div>
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
            >
              {showArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
              {showArchived ? "Hide archived visits" : `Show archived (${archivedCount})`}
            </button>
          )}
        </div>

        {visibleAppts.length === 0 ? (
          <div className="solid p-8 text-center text-sm text-p-muted">
            {appts.length === 0
              ? "No visits recorded yet. Start a new consultation above."
              : "All visits are currently archived. Toggle \"Show archived\" above to view them."}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAppts.map((visit) => {
              const vDocs = docsByVisit.get(visit.id) ?? [];
              const nonInvoice = vDocs.filter((d) => d.kind !== "invoice");
              const receipts = vDocs.filter((d) => d.kind === "invoice");
              const latestCombined = nonInvoice.find((d) => isCombinedDoc(d.filename)) ?? null;
              const sourceParts = nonInvoice.filter((d) => !isCombinedDoc(d.filename));
              const primaryDoc = latestCombined ?? nonInvoice[0] ?? null;
              const secondaryDocs = primaryDoc
                ? [...nonInvoice.filter((d) => d.id !== primaryDoc.id), ...receipts]
                : receipts;

              const isOpen = Boolean(expanded[visit.id]);
              const isIndOpen = Boolean(showIndividual[visit.id]);
              const isArchived = archivedSet.has(visit.id);
              const pagesLabel = primaryDoc ? pageCountBadge(primaryDoc.filename) : null;

              return (
                <div
                  key={visit.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    isArchived
                      ? "border-p-border/70 bg-white/60 opacity-80"
                      : "border-p-border bg-white shadow-sm"
                  }`}
                >
                  {/* Collapsed Visit Row Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                    <button
                      type="button"
                      onClick={() => toggleExpand(visit.id)}
                      aria-expanded={isOpen}
                      className="flex flex-1 min-w-[14rem] items-center gap-3 text-left"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-p-mint text-p-primary">
                        {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm sm:text-base text-p-text">
                            {visit.when}
                          </span>
                          <Badge>{visit.status}</Badge>
                          {isArchived && (
                            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-600">
                              Archived
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-p-muted mt-0.5 truncate">
                          {visit.service} · {visit.mode}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {latestCombined ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
                          <Layers size={12} /> Combined PDF{pagesLabel ? ` · ${pagesLabel}` : ""}
                        </span>
                      ) : nonInvoice.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-p-mint/60 px-2.5 py-1 text-[11px] font-semibold text-p-primary">
                          <FileText size={12} /> {nonInvoice.length} file{nonInvoice.length === 1 ? "" : "s"}
                        </span>
                      ) : (
                        <span className="text-[11px] text-p-muted">No files yet</span>
                      )}

                      <Link
                        href={`/staff/consultation/${visit.id}`}
                        className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                      >
                        <PenLine size={13} />
                        {nonInvoice.length > 0 ? "Re-open / Edit" : "Open visit"}
                      </Link>

                      <button
                        type="button"
                        onClick={() => toggleExpand(visit.id)}
                        className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                      >
                        {isOpen ? "Hide" : "Expand"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Visit Document Details */}
                  {isOpen && (
                    <div className="border-t border-p-border bg-[#f8f6f1]/70 px-4 py-4 sm:px-5 space-y-4">
                      {!primaryDoc && receipts.length === 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-p-border bg-white p-4 text-xs text-p-muted">
                          <span>No prescriptions or documents saved for this visit yet.</span>
                          <Link
                            href={`/staff/consultation/${visit.id}`}
                            className="p-btn !min-h-9 px-3 text-xs"
                          >
                            Start writing in consultation room →
                          </Link>
                        </div>
                      ) : (
                        <>
                          {primaryDoc && (
                            <div className="rounded-xl border-2 border-p-primary/35 bg-white p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-md bg-p-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                                    {latestCombined ? <Layers size={11} /> : <Sparkles size={11} />}
                                    {latestCombined ? "Combined Visit PDF" : friendlyKind(primaryDoc.filename, primaryDoc.kind)}
                                  </span>
                                  {pagesLabel && (
                                    <span className="rounded-md bg-p-mint px-2 py-0.5 text-[10px] font-semibold text-p-primary">
                                      {pagesLabel}
                                    </span>
                                  )}
                                  <span className="text-xs text-p-muted">{primaryDoc.when}</span>
                                </div>
                              </div>
                              <p className="break-all text-xs font-medium text-p-text">{primaryDoc.filename}</p>
                              <DocActions id={primaryDoc.id} kind={primaryDoc.kind} />
                            </div>
                          )}

                          {/* Combine multiple individual files into 1 single PDF */}
                          {sourceParts.length >= 2 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={combiningVisit === visit.id}
                                onClick={() => combineVisit(visit.id)}
                                className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                              >
                                <Layers size={14} />
                                {combiningVisit === visit.id
                                  ? "Combining..."
                                  : latestCombined
                                    ? "Rebuild Combined PDF"
                                    : `Combine all ${sourceParts.length} papers into 1 PDF`}
                              </button>
                              {visitMsg[visit.id] && (
                                <span role="status" className="text-xs font-medium text-emerald-800">
                                  {visitMsg[visit.id]}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Hidden-by-default individual source files / older versions / receipts */}
                          {secondaryDocs.length > 0 && (
                            <div className="border-t border-p-border/70 pt-3">
                              <button
                                type="button"
                                onClick={() => toggleInd(visit.id)}
                                className="flex items-center gap-1.5 text-xs font-semibold text-p-muted hover:text-p-primary"
                              >
                                {isIndOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                {isIndOpen
                                  ? "Hide individual files & history"
                                  : `Show individual files & receipts (${secondaryDocs.length})`}
                              </button>

                              {isIndOpen && (
                                <ul className="mt-2.5 divide-y divide-p-border rounded-xl border border-p-border bg-white overflow-hidden">
                                  {secondaryDocs.map((d) => (
                                    <li
                                      key={d.id}
                                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-semibold text-p-primary">
                                          {friendlyKind(d.filename, d.kind)}
                                          {pageCountBadge(d.filename) ? ` · ${pageCountBadge(d.filename)}` : ""}
                                        </p>
                                        <p className="break-all text-p-muted">
                                          {d.filename} · {d.when}
                                        </p>
                                      </div>
                                      <DocActions id={d.id} kind={d.kind} />
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {/* Visit Archive / Hide Toggle */}
                      <div className="flex justify-end border-t border-p-border/60 pt-2">
                        <button
                          type="button"
                          onClick={() => toggleArchive(visit.id, !isArchived)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-p-muted hover:text-p-primary"
                        >
                          {isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                          {isArchived ? "Unarchive (show in main list)" : "Archive / hide this visit"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Standalone Documents & Uploaded Reports (not tied to a visit) ── */}
      {orphanDocs.length > 0 && (
        <section className="rounded-2xl border border-p-border bg-white shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => toggleExpand("__general__")}
            aria-expanded={Boolean(expanded.__general__)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 sm:px-5 text-left"
          >
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-100 text-p-primary">
                <FolderOpen size={18} />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-p-primary">
                  General Reports &amp; Earlier Uploads ({orphanDocs.length})
                </h2>
                <p className="text-xs text-p-muted">
                  Standalone files &amp; records uploaded outside a specific visit
                </p>
              </div>
            </div>
            <span className="p-btn p-btn-ghost !min-h-9 px-3 text-xs">
              {expanded.__general__ ? "Hide" : "Expand"}
            </span>
          </button>

          {expanded.__general__ && (
            <ul className="border-t border-p-border divide-y divide-p-border bg-[#f8f6f1]/50">
              {orphanDocs.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-p-primary">
                      {friendlyKind(d.filename, d.kind)}
                      {pageCountBadge(d.filename) ? ` · ${pageCountBadge(d.filename)}` : ""}
                    </p>
                    <p className="break-all text-p-muted">
                      {d.filename} · {d.when}
                    </p>
                  </div>
                  <DocActions id={d.id} kind={d.kind} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
