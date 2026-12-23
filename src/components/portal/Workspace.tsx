"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  PenLine,
  FileText,
  FileCheck2,
  Layers,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Cloud,
  RefreshCw,
} from "lucide-react";
import { A4Pad, type PadSyncState, type SaveDocOptions, type TabSyncHandle } from "./A4Pad";
import { TypedRx, type SavedRxData } from "./TypedRx";
import { call, compressImage, DocActions } from "./Actions";
import { useRouter } from "next/navigation";
import type { ClinicalCatalog } from "@/lib/clinical-templates";
import type { DocRow } from "@/lib/repo";
import type { VisitPadDraft } from "@/lib/visit-state";

type Appt = {
  id: string;
  patient: string;
  patientId: string;
  service: string;
  mode: string;
  when: string;
  status: string;
  meetLink: string | null;
};

type DocItem = {
  id: string;
  name: string;
  kind: string;
  at: string;
  local?: boolean;
};

type SyncSource = "pad" | "typed";

const KIND: Record<string, string> = {
  "A4 pad PDF": "prescription_pad",
  "Photo of handwritten prescription": "prescription_photo",
  "Typed prescription": "prescription_typed",
  "OT discharge summary": "prescription_typed",
};

const KIND_DISPLAY: Record<string, string> = {
  prescription_pad: "A4 pad PDF",
  prescription_photo: "Photo",
  prescription_typed: "Typed prescription",
  report: "Report",
  invoice: "Receipt",
};

const tabs = [
  ["pad", "A4 writing pad", PenLine],
  ["photo", "Upload photo", Camera],
  ["typed", "Type prescription", FileText],
  ["discharge", "OT / Discharge", FileCheck2],
] as const;

const isCombinedDoc = (name: string) => /^visit-combined-/i.test(name);

function friendlyKind(name: string, kind: string): string {
  const fn = name.toLowerCase();
  if (isCombinedDoc(fn)) return "Combined Visit PDF";
  if (fn.startsWith("discharge-summary-")) return "OT Discharge Summary";
  if (fn.startsWith("prescription-typed-")) return "Typed Prescription";
  return KIND_DISPLAY[kind] ?? kind;
}

function pageCountBadge(name: string): string | null {
  const m = name.match(/-(\d+)pages?\.pdf$/i);
  if (!m) return null;
  return `${m[1]} page${m[1] === "1" ? "" : "s"}`;
}

function mapInitialDoc(d: DocRow): DocItem {
  return {
    id: d.id,
    name: d.filename,
    kind: friendlyKind(d.filename, d.kind),
    at: d.when,
  };
}

function countDistinctFamilies(list: DocItem[]): number {
  const fams = new Set<string>();
  for (const d of list) {
    if (isCombinedDoc(d.name) || d.local) continue;
    const fn = d.name.toLowerCase();
    if (fn.startsWith("prescription-typed-")) fams.add("typed");
    else if (fn.startsWith("discharge-summary-")) fams.add("discharge");
    else if (d.kind.includes("A4 pad")) fams.add("pad");
    else fams.add(d.id);
  }
  return fams.size;
}

function nowTime() {
  return new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function Workspace({
  appt,
  doctor,
  catalog,
  previousRx,
  initialRx,
  initialDischarge,
  initialPadDraft,
  initialDocs = [],
}: {
  appt: Appt;
  doctor: string;
  catalog: ClinicalCatalog;
  previousRx?: SavedRxData | null;
  initialRx?: SavedRxData | null;
  initialDischarge?: SavedRxData | null;
  initialPadDraft?: VisitPadDraft | null;
  initialDocs?: DocRow[];
}) {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("pad");
  const [docs, setDocs] = useState<DocItem[]>(() =>
    initialDocs.filter((d) => d.kind !== "invoice").map(mapInitialDoc),
  );
  const docsRef = useRef<DocItem[]>(docs);
  docsRef.current = docs;

  const [done, setDone] = useState("");
  const [combining, setCombining] = useState(false);
  const [combineMsg, setCombineMsg] = useState("");
  const [showParts, setShowParts] = useState(false);

  // Unified auto-save & send state across A4 pad, typed Rx, and OT discharge
  const [sourceStates, setSourceStates] = useState<Record<SyncSource, PadSyncState>>({
    pad: "idle",
    typed: "idle",
  });
  const [syncError, setSyncError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [sendStage, setSendStage] = useState("");
  const [sendResult, setSendResult] = useState("");

  const syncHandlesRef = useRef<Partial<Record<SyncSource, TabSyncHandle>>>({});
  const combinePromiseRef = useRef<Promise<DocItem | null> | null>(null);
  const pendingCombineRef = useRef(false);

  const router = useRouter();

  const sourceParts = docs.filter((d) => !isCombinedDoc(d.name) && !d.local);
  const latestCombined = docs.find((d) => isCombinedDoc(d.name)) ?? null;

  const registerSync = useCallback((source: SyncSource, handle: TabSyncHandle | null) => {
    if (handle) syncHandlesRef.current[source] = handle;
    else delete syncHandlesRef.current[source];
  }, []);

  const handleSyncState = useCallback((state: PadSyncState, source: SyncSource, err?: string) => {
    setSourceStates((prev) => (prev[source] === state ? prev : { ...prev, [source]: state }));
    if (state === "error" && err) {
      setSyncError(err);
    } else if (state === "saved" || state === "saving") {
      setSyncError("");
    }
    if (state === "saved") {
      setLastSyncedAt(nowTime());
    }
  }, []);

  const updateDocs = useCallback((updater: (prev: DocItem[]) => DocItem[]) => {
    setDocs((prev) => {
      const next = updater(prev);
      docsRef.current = next;
      return next;
    });
  }, []);

  // Serialized combined-PDF builder so concurrent auto-saves never race
  const rebuildCombinedPdf = useCallback(
    async (silent = false, auto = false): Promise<DocItem | null> => {
      if (combinePromiseRef.current) {
        pendingCombineRef.current = true;
        return combinePromiseRef.current;
      }

      const run = async (): Promise<DocItem | null> => {
        setCombining(true);
        if (!silent) setCombineMsg("");
        try {
          const r = await fetch("/api/staff/documents/combine", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ appointmentId: appt.id, auto }),
          }).then((x) => x.json());

          if (!r.ok) {
            if (!silent) setCombineMsg(r.error || "Could not combine PDFs.");
            return null;
          }

          const newCombined: DocItem = {
            id: r.id,
            name: r.filename,
            kind: "Combined Visit PDF",
            at: nowTime(),
          };
          updateDocs((prev) => [newCombined, ...prev.filter((x) => x.id !== r.id && !isCombinedDoc(x.name))]);
          setLastSyncedAt(nowTime());
          setCombineMsg(
            `Synced ${r.sourceCount} parts into 1 PDF (${r.pageCount} page${r.pageCount === 1 ? "" : "s"}). Ready to send!`,
          );
          return newCombined;
        } catch {
          if (!silent) setCombineMsg("Network error while combining PDF.");
          return null;
        } finally {
          setCombining(false);
        }
      };

      const p = (async () => {
        let last: DocItem | null = await run();
        while (pendingCombineRef.current) {
          pendingCombineRef.current = false;
          last = await run();
        }
        combinePromiseRef.current = null;
        return last;
      })();

      combinePromiseRef.current = p;
      return p;
    },
    [appt.id, updateDocs],
  );

  const save = useCallback(
    async (file: File, kind: string, opts?: SaveDocOptions) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("appointment", appt.id);
      fd.append("kind", KIND[kind] ?? "report");
      if (opts?.slot) fd.append("slot", opts.slot);
      if (opts?.auto) fd.append("auto", "1");

      const r = await fetch("/api/staff/documents", { method: "POST", body: fd })
        .then((x) => x.json())
        .catch(() => ({ ok: false }));
      if (!r.ok) throw new Error(r.error || "Could not save. Try again.");

      const added: DocItem = {
        id: r.id,
        local: r.local,
        name: r.name || file.name,
        kind: friendlyKind(r.name || file.name, KIND[kind] ?? "report"),
        at: nowTime(),
      };

      const computeNextDocs = (prev: DocItem[]): DocItem[] => {
        const withoutSame = prev.filter((x) => x.id !== added.id);
        const existingCombined = withoutSame.find((x) => isCombinedDoc(x.name));
        const rest = withoutSame.filter((x) => !isCombinedDoc(x.name));
        return existingCombined ? [existingCombined, added, ...rest] : [added, ...rest];
      };
      const nextList = computeNextDocs(docsRef.current);
      docsRef.current = nextList;
      setDocs(nextList);
      setLastSyncedAt(nowTime());

      // Whenever 2+ distinct visit parts exist (e.g. Typed Rx + A4 pad + OT Discharge + Photo),
      // automatically rebuild the single combined PDF ready to send.
      if (!r.local && countDistinctFamilies(nextList) >= 2) {
        await rebuildCombinedPdf(true, Boolean(opts?.auto));
      }
    },
    [appt.id, rebuildCombinedPdf],
  );

  const flushAllDirty = useCallback(async (): Promise<{ ok: boolean; flushedAny: boolean }> => {
    let flushedAny = false;
    let allOk = true;
    for (const key of ["pad", "typed"] as const) {
      const h = syncHandlesRef.current[key];
      if (!h) continue;
      if (h.isDirty()) {
        flushedAny = true;
        const ok = await h.flush();
        if (!ok) allOk = false;
      }
    }
    return { ok: allOk, flushedAny };
  }, []);

  // Switch tabs instantaneously while quietly flushing any dirty edits from the tab we just left
  const handleTabChange = useCallback((nextTab: (typeof tabs)[number][0]) => {
    setTab(nextTab);
    const padHandle = syncHandlesRef.current.pad;
    const typedHandle = syncHandlesRef.current.typed;
    if (nextTab !== "pad" && padHandle?.isDirty()) {
      void padHandle.flush();
    }
    if (nextTab !== "typed" && nextTab !== "discharge" && typedHandle?.isDirty()) {
      void typedHandle.flush();
    }
  }, []);

  // Smart 1-tap Send: flush any unsaved A4 strokes / typed Rx / OT discharge,
  // ensure the combined PDF is completely fresh, then send that single PDF to the patient.
  const syncAndSend = useCallback(async () => {
    if (sending) return;
    setSending(true);
    setSendResult("");
    setSyncError("");
    try {
      setSendStage("Syncing latest edits...");
      const { ok, flushedAny } = await flushAllDirty();
      if (!ok) {
        setSendResult("Could not finish syncing latest edits. Please retry before sending.");
        return;
      }

      if (combinePromiseRef.current) {
        setSendStage("Finishing combined PDF...");
        await combinePromiseRef.current;
      }

      const currentDocs = docsRef.current;
      const distCount = countDistinctFamilies(currentDocs);
      let targetDoc = currentDocs.find((d) => isCombinedDoc(d.name)) ?? null;

      if (distCount >= 2 && (!targetDoc || flushedAny)) {
        setSendStage("Building latest combined PDF...");
        const rebuilt = await rebuildCombinedPdf(true, true);
        if (rebuilt) targetDoc = rebuilt;
      }

      if (!targetDoc) {
        targetDoc = docsRef.current.find((d) => !d.local) ?? null;
      }
      if (!targetDoc) {
        setSendResult("Nothing to send yet — write on the A4 pad, type Rx, or upload a photo first.");
        return;
      }

      setSendStage("Sending to patient...");
      const r = await call(`/api/staff/documents/${targetDoc.id}/send`, "POST");
      setSendResult(r.ok ? r.summary ?? "Sent to patient." : r.error ?? "Could not send document.");
    } finally {
      setSendStage("");
      setSending(false);
    }
  }, [flushAllDirty, rebuildCombinedPdf, sending]);

  // Derived overall sync badge state
  const isDirty = sourceStates.pad === "dirty" || sourceStates.typed === "dirty";
  const isSaving = sourceStates.pad === "saving" || sourceStates.typed === "saving" || combining;
  const hasError = sourceStates.pad === "error" || sourceStates.typed === "error";

  // Warn before accidentally closing tab while edits are still syncing
  useEffect(() => {
    if (!isDirty && !isSaving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty, isSaving]);

  const syncPill = hasError ? (
    <button
      type="button"
      onClick={() => void flushAllDirty()}
      className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition-colors"
      title={syncError || "Click to retry syncing"}
    >
      <AlertCircle size={13} />
      <span>Sync failed · Retry</span>
    </button>
  ) : isSaving ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
      <Loader2 size={13} className="animate-spin text-emerald-700" />
      <span>{combining ? "Updating combined PDF…" : "Auto-saving…"}</span>
    </span>
  ) : isDirty ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
      <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
      <span>Unsaved changes · syncing soon</span>
    </span>
  ) : lastSyncedAt ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-900">
      <CheckCircle2 size={13} className="text-emerald-700" />
      <span>All saved · {lastSyncedAt}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-p-border bg-white/80 px-3 py-1 text-xs font-medium text-p-muted">
      <Cloud size={13} className="text-p-primary" />
      <span>Auto-save ON</span>
    </span>
  );

  // Primary file shown prominently for 1-tap Send to Patient
  const primaryDoc = latestCombined ?? docs.find((d) => !d.local) ?? docs[0] ?? null;
  const secondaryDocs = primaryDoc ? docs.filter((d) => d.id !== primaryDoc.id) : [];

  return (
    <>
      <div className="glass mb-5 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl truncate">{appt.patient}</h1>
          <p className="text-xs sm:text-sm text-p-muted">
            {appt.service}, {appt.mode}, {appt.when} with {doctor}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {appt.meetLink ? (
            <a className="p-btn flex-1 sm:flex-none text-xs sm:text-sm" href={appt.meetLink} target="_blank" rel="noopener noreferrer">
              Join Google Meet
            </a>
          ) : (
            <span className="rounded-xl bg-p-mint px-3 py-2 text-xs text-p-muted">
              {appt.mode === "Online" ? "No Meet link yet." : "In-person visit."}
            </span>
          )}
          {appt.status === "Confirmed" && (
            <button
              className="p-btn p-btn-ghost flex-1 sm:flex-none text-xs sm:text-sm"
              onClick={async () => {
                if (!confirm("Mark this consultation as completed? A follow-up message is sent to the patient later.")) return;
                await flushAllDirty();
                const r = await call(`/api/staff/appointments/${appt.id}`, "PATCH", { action: "complete" });
                setDone(r.ok ? "Completed." : r.error ?? "Could not complete.");
                if (r.ok) router.refresh();
              }}
            >
              Complete consultation
            </button>
          )}
          {done && (
            <span role="status" className="text-xs text-p-muted">
              {done}
            </span>
          )}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div role="tablist" aria-label="Consultation tools" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 w-full sm:w-auto">
          {tabs.map(([k, label, I]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => handleTabChange(k)}
              className={`p-btn !px-2 sm:!px-4 text-xs sm:text-sm ${tab === k ? "" : "p-btn-ghost"}`}
            >
              <I size={15} aria-hidden className="shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
        <div aria-live="polite">{syncPill}</div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_19rem]">
        <div role="tabpanel" className="min-w-0">
          {/* Keep A4Pad and TypedRx mounted so tab switches are instant and flush handles stay live */}
          <div className={tab === "pad" ? "" : "hidden"}>
            <A4Pad
              id={appt.id}
              patient={appt.patient}
              initialDraft={initialPadDraft}
              onSave={save}
              onSyncState={handleSyncState}
              registerSync={registerSync}
            />
          </div>
          {tab === "photo" && <PhotoUpload onSave={save} />}
          <div className={tab === "typed" || tab === "discharge" ? "" : "hidden"}>
            <TypedRx
              mode={tab === "discharge" ? "discharge" : "rx"}
              onModeChange={(m) => handleTabChange(m === "discharge" ? "discharge" : "typed")}
              patient={appt.patient}
              patientId={appt.patientId}
              appointmentId={appt.id}
              service={appt.service}
              doctor={doctor}
              initialCatalog={catalog}
              previousRx={previousRx}
              initialRx={initialRx}
              initialDischarge={initialDischarge}
              onSave={save}
              onSyncState={handleSyncState}
              registerSync={registerSync}
            />
          </div>
        </div>

        <aside className="glass h-fit p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg">Send Visit Packet</h2>
              {(isDirty || isSaving) && (
                <span className="inline-flex size-2.5 rounded-full bg-amber-500 animate-pulse" title="Syncing changes..." />
              )}
            </div>
            <p className="text-xs text-p-muted">
              Auto-save is ON. Everything you write or type syncs automatically into <strong>1 single PDF</strong> — just tap <strong>Send to patient</strong> when ready.
            </p>
          </div>

          {!primaryDoc ? (
            <div className="rounded-xl border border-dashed border-p-border bg-white/60 p-4 text-center space-y-2">
              <p className="text-xs text-p-muted">
                Start writing on the A4 pad, typing Rx, or uploading a photo. {appt.patient}&rsquo;s visit PDF will appear here automatically.
              </p>
              {(isDirty || isSaving) && (
                <button
                  type="button"
                  onClick={() => void flushAllDirty()}
                  disabled={isSaving}
                  className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
                >
                  <RefreshCw size={12} className={isSaving ? "animate-spin" : ""} />
                  {isSaving ? "Syncing now..." : "Sync now"}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Primary Ready-to-Send File (Combined PDF when 2+ parts exist) */}
              <div className="rounded-2xl border-2 border-p-primary/40 bg-p-mint/40 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-p-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    {latestCombined ? <Layers size={11} /> : <Sparkles size={11} />}
                    {isSaving
                      ? "Syncing..."
                      : isDirty
                        ? "Changes Pending"
                        : latestCombined
                          ? "Combined PDF · Ready"
                          : "Ready to Send"}
                  </span>
                  {pageCountBadge(primaryDoc.name) && (
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-p-primary border border-p-border">
                      {pageCountBadge(primaryDoc.name)}
                    </span>
                  )}
                </div>
                <p className="break-all text-xs font-semibold text-p-text">{primaryDoc.name}</p>
                <p className="text-[11px] text-p-muted">
                  {primaryDoc.kind}, {primaryDoc.at}
                </p>

                {primaryDoc.local ? (
                  <p className="text-xs text-p-muted">Saved locally (no database).</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        className="p-btn p-btn-ghost flex-1 text-center text-xs sm:text-sm"
                        href={`/api/staff/documents/${primaryDoc.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View
                      </a>
                      <button
                        type="button"
                        className="p-btn flex-[1.5] text-xs sm:text-sm"
                        disabled={sending}
                        onClick={() => void syncAndSend()}
                      >
                        {sending ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>{sendStage || "Sending..."}</span>
                          </>
                        ) : isDirty ? (
                          "Sync & Send"
                        ) : (
                          "Send to patient"
                        )}
                      </button>
                    </div>
                    {sendResult && (
                      <p role="status" className="text-[11px] font-medium text-p-text bg-white/80 rounded-lg border border-p-border px-2.5 py-1.5">
                        {sendResult}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Manual Sync / Rebuild button */}
              {(sourceParts.length >= 2 || isDirty) && (
                <button
                  type="button"
                  disabled={combining || isSaving}
                  onClick={async () => {
                    await flushAllDirty();
                    if (countDistinctFamilies(docsRef.current) >= 2) {
                      await rebuildCombinedPdf(false, false);
                    }
                  }}
                  className="p-btn p-btn-ghost w-full !min-h-10 text-xs"
                >
                  <Layers size={14} />
                  {combining || isSaving
                    ? "Syncing visit PDF..."
                    : isDirty
                      ? "Sync latest changes now"
                      : latestCombined
                        ? "Rebuild Combined PDF"
                        : `Combine all (${sourceParts.length} files) into 1 PDF`}
                </button>
              )}

              {combineMsg && (
                <p role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-medium text-emerald-900">
                  {combineMsg}
                </p>
              )}

              {/* Collapsed individual parts & older drafts */}
              {secondaryDocs.length > 0 && (
                <div className="border-t border-p-border pt-3">
                  <button
                    type="button"
                    onClick={() => setShowParts((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-p-muted hover:text-p-primary"
                  >
                    <span>Individual parts &amp; history ({secondaryDocs.length})</span>
                    {showParts ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>

                  {showParts && (
                    <ul className="mt-2.5 space-y-2.5">
                      {secondaryDocs.map((d) => (
                        <li key={d.id} className="rounded-xl border border-p-border/70 bg-white/75 p-2.5 space-y-1.5">
                          <p className="text-[11px] font-semibold text-p-primary">{d.kind}</p>
                          <p className="break-all text-[11px] text-p-text">{d.name}</p>
                          <p className="text-[10px] text-p-muted">{d.at}</p>
                          {d.local ? (
                            <p className="text-[10px] text-p-muted">Local only</p>
                          ) : (
                            <DocActions id={d.id} kind="prescription" />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-p-muted border-t border-p-border pt-3">
            Send automatically syncs any pending edits, combines all sheets into 1 PDF, and delivers it directly on WhatsApp and email (30-day secure backup link).
          </p>
        </aside>
      </div>
    </>
  );
}

function PhotoUpload({ onSave }: { onSave: (f: File, k: string, opts?: SaveDocOptions) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null),
    [url, setUrl] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);

  const uploadFile = async (f: File) => {
    setBusy(true);
    setMsg("Compressing and adding to visit packet...");
    try {
      await onSave(await compressImage(f), "Photo of handwritten prescription", { auto: true });
      setMsg("Automatically added to this visit packet and synced into the combined PDF.");
      setFile(null);
    } catch (e) {
      setMsg((e as Error).message || "Could not upload photo.");
      setFile(f);
    } finally {
      setBusy(false);
    }
  };

  const pick = (f?: File) => {
    if (url) URL.revokeObjectURL(url);
    setMsg("");
    setFile(f ?? null);
    setUrl(f ? URL.createObjectURL(f) : "");
    if (f) void uploadFile(f);
  };

  return (
    <div className="solid p-6">
      <h2 className="text-xl">Photo of a handwritten prescription</h2>
      <p className="mt-1 text-sm text-p-muted">
        Take or choose a photo and it is automatically added and merged into the visit&rsquo;s combined PDF — no extra save click needed.
      </p>
      <label className="p-btn mt-5 cursor-pointer">
        <Camera size={16} aria-hidden />
        {busy ? "Uploading photo..." : "Take or choose photo"}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            pick(picked);
          }}
        />
      </label>
      {url && (
        <img src={url} alt="Preview of the prescription photo" className="mt-5 max-h-[32rem] rounded-xl border border-p-border" />
      )}
      {file && !busy && (
        <button className="p-btn mt-4" onClick={() => void uploadFile(file)}>
          Retry upload
        </button>
      )}
      {msg && (
        <p role="status" className="mt-3 text-sm font-medium text-emerald-800">
          {msg}
        </p>
      )}
    </div>
  );
}
