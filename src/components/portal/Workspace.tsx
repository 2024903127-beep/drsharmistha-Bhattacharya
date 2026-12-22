"use client";
import { useState } from "react";
import { Camera, PenLine, FileText, FileCheck2, Layers, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { A4Pad } from "./A4Pad";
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
  const [done, setDone] = useState("");
  const [combining, setCombining] = useState(false);
  const [combineMsg, setCombineMsg] = useState("");
  const [showParts, setShowParts] = useState(false);
  const router = useRouter();

  const sourceParts = docs.filter((d) => !isCombinedDoc(d.name) && !d.local);
  const latestCombined = docs.find((d) => isCombinedDoc(d.name)) ?? null;

  // Distinct part families present so we know when 2+ parts should auto-combine into 1 PDF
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

  async function rebuildCombinedPdf(silent = false) {
    setCombining(true);
    if (!silent) setCombineMsg("");
    try {
      const r = await fetch("/api/staff/documents/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appt.id }),
      }).then((x) => x.json());

      if (!r.ok) {
        if (!silent) setCombineMsg(r.error || "Could not combine PDFs.");
        return;
      }

      const newCombined: DocItem = {
        id: r.id,
        name: r.filename,
        kind: "Combined Visit PDF",
        at: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
      };
      setDocs((prev) => [newCombined, ...prev.filter((x) => x.id !== r.id)]);
      setCombineMsg(`Combined ${r.sourceCount} parts into 1 PDF (${r.pageCount} page${r.pageCount === 1 ? "" : "s"}). Ready to send!`);
    } catch {
      if (!silent) setCombineMsg("Network error while combining PDF.");
    } finally {
      setCombining(false);
    }
  }

  async function save(file: File, kind: string) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("appointment", appt.id);
    fd.append("kind", KIND[kind] ?? "report");
    const r = await fetch("/api/staff/documents", { method: "POST", body: fd })
      .then((x) => x.json())
      .catch(() => ({ ok: false }));
    if (!r.ok) throw new Error(r.error || "Could not save. Try again.");

    const added: DocItem = {
      id: r.id,
      local: r.local,
      name: file.name,
      kind: friendlyKind(file.name, KIND[kind] ?? "report"),
      at: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
    };

    const nextList = [added, ...docs];
    setDocs(nextList);

    // Whenever 2+ distinct visit parts exist (e.g. Typed Rx + A4 pad + OT Discharge + Photo),
    // automatically generate 1 combined PDF ready to send to the patient.
    if (!r.local && countDistinctFamilies(nextList) >= 2) {
      await rebuildCombinedPdf(true);
    }
  }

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

      <div role="tablist" aria-label="Consultation tools" className="mb-5 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {tabs.map(([k, label, I]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`p-btn !px-2 sm:!px-4 text-xs sm:text-sm ${tab === k ? "" : "p-btn-ghost"}`}
          >
            <I size={15} aria-hidden className="shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_19rem]">
        <div role="tabpanel" className="min-w-0">
          {tab === "pad" && (
            <A4Pad id={appt.id} patient={appt.patient} initialDraft={initialPadDraft} onSave={save} />
          )}
          {tab === "photo" && <PhotoUpload onSave={save} />}
          {(tab === "typed" || tab === "discharge") && (
            <TypedRx
              mode={tab === "discharge" ? "discharge" : "rx"}
              onModeChange={(m) => setTab(m === "discharge" ? "discharge" : "typed")}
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
            />
          )}
        </div>

        <aside className="glass h-fit p-4 sm:p-5 space-y-4">
          <div>
            <h2 className="text-lg">Send Visit Packet</h2>
            <p className="text-xs text-p-muted mt-0.5">
              Save any tabs you need (A4 pad, photo, typed Rx, discharge). They automatically combine into <strong>1 single PDF</strong> for the patient.
            </p>
          </div>

          {!primaryDoc ? (
            <p className="rounded-xl border border-dashed border-p-border bg-white/60 p-4 text-xs text-p-muted text-center">
              Nothing saved for this visit yet. Save any tab to build {appt.patient}&rsquo;s visit PDF.
            </p>
          ) : (
            <div className="space-y-3">
              {/* Primary Ready-to-Send File (Combined PDF when 2+ parts exist) */}
              <div className="rounded-2xl border-2 border-p-primary/40 bg-p-mint/40 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-p-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    {latestCombined ? <Layers size={11} /> : <Sparkles size={11} />}
                    {latestCombined ? "Combined PDF · Ready" : "Ready to Send"}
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
                  <DocActions id={primaryDoc.id} kind="prescription" />
                )}
              </div>

              {/* Manual Combine / Rebuild button when multiple parts exist */}
              {sourceParts.length >= 2 && (
                <button
                  type="button"
                  disabled={combining}
                  onClick={() => rebuildCombinedPdf(false)}
                  className="p-btn p-btn-ghost w-full !min-h-10 text-xs"
                >
                  <Layers size={14} />
                  {combining ? "Combining into 1 PDF..." : latestCombined ? "Rebuild Combined PDF" : `Combine all (${sourceParts.length} files) into 1 PDF`}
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
            Send delivers the single PDF directly on WhatsApp and email (with a 30-day secure backup link).
          </p>
        </aside>
      </div>
    </>
  );
}

function PhotoUpload({ onSave }: { onSave: (f: File, k: string) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null),
    [url, setUrl] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  const pick = (f?: File) => {
    if (url) URL.revokeObjectURL(url);
    setMsg("");
    setFile(f ?? null);
    setUrl(f ? URL.createObjectURL(f) : "");
  };
  async function go() {
    if (!file) return;
    setBusy(true);
    try {
      await onSave(await compressImage(file), "Photo of handwritten prescription");
      setMsg("Added photo to this visit packet.");
      pick(undefined);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <div className="solid p-6">
      <h2 className="text-xl">Photo of a handwritten prescription</h2>
      <p className="mt-1 text-sm text-p-muted">
        Write on paper, take a clear photo with good light, and add it. On iPad this opens the camera, and it automatically merges into the visit&rsquo;s combined PDF.
      </p>
      <label className="p-btn mt-5 cursor-pointer">
        <Camera size={16} aria-hidden />
        Take or choose photo
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {url && (
        <>
          <img src={url} alt="Preview of the prescription photo" className="mt-5 max-h-[32rem] rounded-xl border border-p-border" />
          <button className="p-btn mt-4" onClick={go} disabled={busy}>
            {busy ? "Adding to visit..." : "Add to visit packet"}
          </button>
        </>
      )}
      {msg && (
        <p role="status" className="mt-3 text-sm text-p-muted">
          {msg}
        </p>
      )}
    </div>
  );
}
