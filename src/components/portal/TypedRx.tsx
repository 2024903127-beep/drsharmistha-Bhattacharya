"use client";

import { useState, useMemo, useRef, useEffect, type TextareaHTMLAttributes } from "react";
import Link from "next/link";
import {
  Plus,
  Trash2,
  Search,
  FlaskConical,
  Pill,
  ClipboardList,
  Sparkles,
  History,
  BookmarkPlus,
  Eye,
  X,
  Download,
  Check,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Stethoscope,
  FileCheck2,
  Calendar,
} from "lucide-react";
import {
  ADVICE_PHASE_LABELS,
  INVESTIGATION_GROUPS,
  type AdvicePhase,
  type ClinicalCatalog,
  type InvestigationTemplate,
  type MedicineTemplate,
  type RxPreset,
} from "@/lib/clinical-templates";

export type RxDocMode = "rx" | "discharge";

export type RxMedicineRow = {
  drug: string;
  dose: string;
  freq: string;
  days: string;
  timing: string;
};

export type SelectedInvestigation = {
  key: string;
  name: string;
  bodyPart?: string;
};

export type SavedRxData = {
  mode?: RxDocMode;
  notes?: string;
  hpi?: string;
  pastHistory?: string;
  familyHistory?: string;
  allergy?: string;
  ongoingMedication?: string;
  examination?: string;
  procedurePlan?: string;
  medicines: { name: string; dose: string; freq: string; days: string; timing?: string }[];
  investigations: { name: string; bodyPart?: string }[];
  beforeSurgery?: string;
  dayOfSurgery?: string;
  afterDischarge?: string;
  advice?: string;
  followUp?: string;
  dateOfSurgery?: string;
  dateOfDischarge?: string;
  diagnosis?: string;
  procedurePerformed?: string;
  operativeFindings?: string;
  dischargeAdvice?: string;
  careAdvice?: string;
  medicationAdvice?: string;
  redFlag?: string;
  savedAt?: string;
};

import type { PadSyncState, SaveDocOptions, TabSyncHandle } from "./A4Pad";

type Props = {
  mode?: RxDocMode;
  onModeChange?: (mode: RxDocMode) => void;
  patient: string;
  patientId: string;
  appointmentId: string;
  service: string;
  doctor: string;
  initialCatalog: ClinicalCatalog;
  previousRx?: SavedRxData | null;
  initialRx?: SavedRxData | null;
  initialDischarge?: SavedRxData | null;
  onSave: (file: File, kind: string, opts?: SaveDocOptions) => Promise<void>;
  onSyncState?: (state: PadSyncState, source: "typed", err?: string) => void;
  registerSync?: (source: "typed", handle: TabSyncHandle | null) => void;
};

const QUICK_FREQS = ["OD", "BD", "TDS", "QID", "HS", "SOS"];
const QUICK_DAYS = ["5 days", "1 week", "10 days", "15 days", "1 month"];
const QUICK_FOLLOWUPS = [
  "Review after 5 days",
  "Review after 1 week for dressing / suture check",
  "Review after 2 weeks",
  "Review with investigation reports after 1 week",
  "Follow-up at 1 month",
];

const QUICK_RED_FLAGS = [
  "Severe or worsening pain lasting more than 3 days — call hospital immediately",
  "Active bleeding or soakage through dressing",
  "High fever (> 101°F / 38.3°C), spreading redness, or foul-smelling discharge",
  "Sudden one-sided swelling, shortness of breath, or calf pain",
];

const EMERGENCY_DISCLAIMER =
  "If you experience worsening or uncontrolled pain, sudden or one-sided swelling, heavy or soaking fresh bleeding, high fever (above 101°F / 38.3°C), foul-smelling discharge, shortness of breath, chest pain, calf pain/swelling, or sudden skin colour change at the surgical site, do NOT wait for your scheduled follow-up. Call the clinic / hospital desk immediately at +91 96672 07009 or visit the nearest hospital emergency department (or dial 108 / 112).";

const EMPTY_ROW: RxMedicineRow = { drug: "", dose: "", freq: "", days: "", timing: "" };

/**
 * Auto-expanding textarea that grows vertically with Enter / wrapped text
 * so doctors can read and format full clinical paragraphs cleanly on iPad & desktop.
 */
function AutoTextarea({
  value,
  onChange,
  minRows = 2,
  className = "",
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "rows"> & {
  value: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => {
        const el = e.currentTarget;
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
        onChange?.(e);
      }}
      className={`p-input resize-y overflow-hidden whitespace-pre-wrap leading-relaxed ${className}`}
      {...rest}
    />
  );
}

function formatDisplayDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function TypedRx({
  mode: controlledMode,
  onModeChange,
  patient,
  patientId,
  appointmentId,
  service,
  doctor,
  initialCatalog,
  previousRx,
  initialRx,
  initialDischarge,
  onSave,
  onSyncState,
  registerSync,
}: Props) {
  const seed = initialRx ?? initialDischarge ?? null;
  const [catalog, setCatalog] = useState<ClinicalCatalog>(initialCatalog);
  const [internalMode, setInternalMode] = useState<RxDocMode>(controlledMode ?? "rx");
  const mode = controlledMode ?? internalMode;

  const switchMode = (next: RxDocMode) => {
    setInternalMode(next);
    onModeChange?.(next);
  };

  // OPD Clinical History & Assessment State (pre-filled when re-opening a saved visit)
  const [notes, setNotes] = useState(seed?.notes ?? "");
  const [hpi, setHpi] = useState(seed?.hpi ?? "");
  const [pastHistory, setPastHistory] = useState(seed?.pastHistory ?? "");
  const [familyHistory, setFamilyHistory] = useState(seed?.familyHistory ?? "");
  const [allergy, setAllergy] = useState(seed?.allergy ?? "");
  const [ongoingMedication, setOngoingMedication] = useState(seed?.ongoingMedication ?? "");
  const [examination, setExamination] = useState(seed?.examination ?? "");
  const [procedurePlan, setProcedurePlan] = useState(seed?.procedurePlan ?? "");
  const [historyOpen, setHistoryOpen] = useState(true);

  // Medicines, Investigations & Procedure Care State
  const [rows, setRows] = useState<RxMedicineRow[]>(() =>
    seed?.medicines?.length
      ? seed.medicines.map((m) => ({
          drug: m.name,
          dose: m.dose,
          freq: m.freq,
          days: m.days,
          timing: m.timing || "",
        }))
      : [{ ...EMPTY_ROW }],
  );
  const [investigations, setInvestigations] = useState<SelectedInvestigation[]>(() =>
    seed?.investigations?.length
      ? seed.investigations.map((i, idx) => ({
          key: `saved-${idx}-${i.name.toLowerCase().replace(/\s+/g, "-")}`,
          name: i.name,
          bodyPart: i.bodyPart,
        }))
      : [],
  );
  const [beforeSurgery, setBeforeSurgery] = useState(seed?.beforeSurgery ?? "");
  const [dayOfSurgery, setDayOfSurgery] = useState(seed?.dayOfSurgery ?? "");
  const [afterDischarge, setAfterDischarge] = useState(seed?.afterDischarge ?? "");
  const [advice, setAdvice] = useState(seed?.advice ?? "");
  const [followUp, setFollowUp] = useState(seed?.followUp ?? "");

  // OT Discharge Summary Template State
  const disSeed = initialDischarge ?? initialRx ?? null;
  const [dateOfSurgery, setDateOfSurgery] = useState(disSeed?.dateOfSurgery ?? "");
  const [dateOfDischarge, setDateOfDischarge] = useState(
    () => disSeed?.dateOfDischarge || new Date().toISOString().slice(0, 10),
  );
  const [diagnosis, setDiagnosis] = useState(disSeed?.diagnosis ?? "");
  const [procedurePerformed, setProcedurePerformed] = useState(disSeed?.procedurePerformed ?? "");
  const [operativeFindings, setOperativeFindings] = useState(disSeed?.operativeFindings ?? "");
  const [dischargeAdvice, setDischargeAdvice] = useState(disSeed?.dischargeAdvice ?? "");
  const [careAdvice, setCareAdvice] = useState(disSeed?.careAdvice ?? "");
  const [medicationAdvice, setMedicationAdvice] = useState(disSeed?.medicationAdvice ?? "");
  const [redFlag, setRedFlag] = useState(disSeed?.redFlag ?? seed?.redFlag ?? "");

  // Interactive UI controls
  const [medSearch, setMedSearch] = useState("");
  const [showMedDropdown, setShowMedDropdown] = useState(false);
  const [activeRowIdx, setActiveRowIdx] = useState<number | null>(0);
  const [showAllTests, setShowAllTests] = useState(false);
  const [customTest, setCustomTest] = useState("");
  const [activeCarePhase, setActiveCarePhase] = useState<AdvicePhase>("after_discharge");

  // Save-as-template inline panel & Preview modal
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [newKitName, setNewKitName] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Smart auto-save tracking (independent signatures for OPD Rx and OT Discharge)
  const hydratedRef = useRef(false);
  const prevRxCoreRef = useRef("");
  const prevDisCoreRef = useRef("");
  const prevSharedRef = useRef("");
  const dirtyModesRef = useRef<Set<RxDocMode>>(new Set());
  const revRef = useRef(0);
  const savedRevRef = useRef(0);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const saveModeRef = useRef<(targetMode: RxDocMode, auto: boolean) => Promise<boolean>>(async () => true);
  const flushAllRef = useRef<(auto?: boolean) => Promise<boolean>>(async () => true);
  const onSyncStateRef = useRef(onSyncState);
  onSyncStateRef.current = onSyncState;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const filledHistoryCount = [hpi, pastHistory, familyHistory, allergy, ongoingMedication, examination, procedurePlan].filter(
    (s) => s.trim().length > 0,
  ).length;

  // Filtered medicine autocomplete results
  const medResults = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return catalog.medicines.slice(0, 10);
    return catalog.medicines.filter((m) =>
      `${m.name} ${m.category} ${m.timing || ""}`.toLowerCase().includes(q),
    );
  }, [catalog.medicines, medSearch]);

  function addCatalogMedicine(m: MedicineTemplate) {
    const entry: RxMedicineRow = {
      drug: m.name,
      dose: m.dose,
      freq: m.freq,
      days: m.days,
      timing: m.timing || "",
    };
    setRows((prev) => {
      if (prev.length === 1 && !prev[0].drug.trim()) return [entry];
      return [...prev, entry];
    });
    setMedSearch("");
    setShowMedDropdown(false);
  }

  function updateRow(idx: number, field: keyof RxMedicineRow, value: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  }

  function toggleSingleInvestigation(key: string, name: string) {
    setInvestigations((prev) =>
      prev.some((x) => x.key === key) ? prev.filter((x) => x.key !== key) : [...prev, { key, name }],
    );
  }

  function updateInvBodyPart(key: string, bodyPart: string) {
    setInvestigations((prev) => prev.map((x) => (x.key === key ? { ...x, bodyPart } : x)));
  }

  function applyInvestigationTemplate(tpl: InvestigationTemplate) {
    setInvestigations((prev) => {
      const next = [...prev];
      for (const item of tpl.items) {
        const key = item.itemId;
        const existingIdx = next.findIndex((x) => x.key === key);
        if (existingIdx < 0) {
          next.push({ key, name: item.name, bodyPart: item.bodyPart });
        } else if (item.bodyPart && !next[existingIdx].bodyPart) {
          next[existingIdx] = { ...next[existingIdx], bodyPart: item.bodyPart };
        }
      }
      return next;
    });
    setMsg(`Added bundle: ${tpl.name}`);
  }

  function addCustomInvestigation() {
    const t = customTest.trim();
    if (!t) return;
    const key = `custom-${t.toLowerCase().replace(/\s+/g, "-")}`;
    if (!investigations.some((x) => x.key === key)) {
      setInvestigations((prev) => [...prev, { key, name: t }]);
    }
    setCustomTest("");
  }

  function applyRxKit(kit: RxPreset) {
    const hasContent =
      rows.some((r) => r.drug.trim()) ||
      investigations.length > 0 ||
      beforeSurgery ||
      afterDischarge ||
      dischargeAdvice ||
      careAdvice;
    if (
      hasContent &&
      !confirm(`Apply "${kit.name}"? This replaces current medicines and populates templates.`)
    ) {
      return;
    }

    if (kit.medicines.length > 0) {
      setRows(
        kit.medicines.map((m) => ({
          drug: m.name,
          dose: m.dose,
          freq: m.freq,
          days: m.days,
          timing: m.timing || "",
        })),
      );
    }

    for (const tid of kit.investigationTemplateIds) {
      const tpl = catalog.investigationTemplates.find((t) => t.id === tid);
      if (tpl) applyInvestigationTemplate(tpl);
    }
    if (kit.extraInvestigations?.length) {
      setInvestigations((prev) => {
        const next = [...prev];
        for (const extra of kit.extraInvestigations!) {
          const k = extra.name.toLowerCase();
          if (!next.some((x) => x.name.toLowerCase() === k)) {
            next.push({ key: k, name: extra.name, bodyPart: extra.bodyPart });
          }
        }
        return next;
      });
    }

    if (kit.beforeSurgery) setBeforeSurgery(kit.beforeSurgery);
    if (kit.dayOfSurgery) setDayOfSurgery(kit.dayOfSurgery);
    if (kit.afterDischarge) {
      setAfterDischarge(kit.afterDischarge);
      if (mode === "discharge") setCareAdvice(kit.afterDischarge);
    }
    if (kit.advice) {
      setAdvice(kit.advice);
      if (mode === "discharge") setDischargeAdvice(kit.advice);
    }
    if (kit.followUp) setFollowUp(kit.followUp);
    setMsg(`Loaded template: ${kit.name}`);
  }

  function copyPreviousVisit() {
    if (!previousRx) return;
    if (previousRx.notes) setNotes(previousRx.notes);
    if (previousRx.hpi) setHpi(previousRx.hpi);
    if (previousRx.pastHistory) setPastHistory(previousRx.pastHistory);
    if (previousRx.familyHistory) setFamilyHistory(previousRx.familyHistory);
    if (previousRx.allergy) setAllergy(previousRx.allergy);
    if (previousRx.ongoingMedication) setOngoingMedication(previousRx.ongoingMedication);
    if (previousRx.examination) setExamination(previousRx.examination);
    if (previousRx.procedurePlan) setProcedurePlan(previousRx.procedurePlan);
    if (previousRx.medicines?.length) {
      setRows(
        previousRx.medicines.map((m) => ({
          drug: m.name,
          dose: m.dose,
          freq: m.freq,
          days: m.days,
          timing: m.timing || "",
        })),
      );
    }
    if (previousRx.investigations?.length) {
      setInvestigations(
        previousRx.investigations.map((i) => ({
          key: `prev-${i.name.toLowerCase()}`,
          name: i.name,
          bodyPart: i.bodyPart,
        })),
      );
    }
    setBeforeSurgery(previousRx.beforeSurgery || "");
    setDayOfSurgery(previousRx.dayOfSurgery || "");
    setAfterDischarge(previousRx.afterDischarge || "");
    setAdvice(previousRx.advice || "");
    setFollowUp(previousRx.followUp || "");
    if (previousRx.dateOfSurgery) setDateOfSurgery(previousRx.dateOfSurgery);
    if (previousRx.dateOfDischarge) setDateOfDischarge(previousRx.dateOfDischarge);
    if (previousRx.diagnosis) setDiagnosis(previousRx.diagnosis);
    if (previousRx.procedurePerformed) setProcedurePerformed(previousRx.procedurePerformed);
    if (previousRx.operativeFindings) setOperativeFindings(previousRx.operativeFindings);
    if (previousRx.dischargeAdvice) setDischargeAdvice(previousRx.dischargeAdvice);
    if (previousRx.careAdvice) setCareAdvice(previousRx.careAdvice);
    if (previousRx.medicationAdvice) setMedicationAdvice(previousRx.medicationAdvice);
    if (previousRx.redFlag) setRedFlag(previousRx.redFlag);
    setMsg("Loaded previous visit details.");
  }

  function insertCareSheet(phase: AdvicePhase, text: string) {
    const setter =
      phase === "before_surgery" ? setBeforeSurgery : phase === "day_of_surgery" ? setDayOfSurgery : setAfterDischarge;
    setter((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
  }

  function insertDischargeCareTemplate(text: string, target: "discharge" | "care") {
    const setter = target === "discharge" ? setDischargeAdvice : setCareAdvice;
    setter((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
  }

  async function saveCurrentAsKit(e: React.FormEvent) {
    e.preventDefault();
    if (!newKitName.trim()) return;
    const activeMeds = rows.filter((r) => r.drug.trim());
    const newKit: RxPreset = {
      id: `kit-${Date.now().toString(36)}`,
      name: newKitName.trim(),
      category: "Custom",
      medicines: activeMeds.map((m) => ({
        name: m.drug.trim(),
        dose: m.dose.trim(),
        freq: m.freq.trim(),
        days: m.days.trim(),
        ...(m.timing.trim() ? { timing: m.timing.trim() } : {}),
      })),
      investigationTemplateIds: [],
      extraInvestigations: investigations.map((i) => ({
        name: i.name,
        ...(i.bodyPart?.trim() ? { bodyPart: i.bodyPart.trim() } : {}),
      })),
      ...(beforeSurgery.trim() ? { beforeSurgery: beforeSurgery.trim() } : {}),
      ...(dayOfSurgery.trim() ? { dayOfSurgery: dayOfSurgery.trim() } : {}),
      ...(afterDischarge.trim() || careAdvice.trim()
        ? { afterDischarge: (afterDischarge.trim() || careAdvice.trim()) }
        : {}),
      ...(advice.trim() || dischargeAdvice.trim()
        ? { advice: (advice.trim() || dischargeAdvice.trim()) }
        : {}),
      ...(followUp.trim() ? { followUp: followUp.trim() } : {}),
    };

    const nextCatalog: ClinicalCatalog = {
      ...catalog,
      rxPresets: [newKit, ...catalog.rxPresets],
    };

    try {
      const res = await fetch("/api/staff/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextCatalog),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || "Could not save kit.");
      setCatalog(nextCatalog);
      setNewKitName("");
      setSaveTplOpen(false);
      setMsg(`Saved "${newKit.name}" to your reusable Prescription Kits.`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  // Sanitize characters for jsPDF WinAnsi standard font so dashes/bullets never garble
  const pdfSafe = (text: string) =>
    text
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2022\u00B7]/g, "|")
      .replace(/[^\x20-\x7E\n\r]/g, " ");

  // Build clean multi-page A4 hospital PDF (supports both OPD Prescription and OT Discharge Summary)
  async function buildPdf(targetMode: RxDocMode = mode) {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const PAGE_W = 210;
    const MARGIN = 14;
    const CONTENT_W = PAGE_W - MARGIN * 2;
    const MAX_Y = 274;
    let y = 16;

    const isDischarge = targetMode === "discharge";

    const drawHeader = (cont = false) => {
      doc.setFillColor(23, 61, 50); // Forest green accent bar
      doc.rect(0, 0, PAGE_W, 4, "F");

      doc.setTextColor(23, 61, 50);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.text(pdfSafe(doctor), MARGIN, 15);

      // Right-hand document badge
      doc.setFillColor(isDischarge ? 23 : 235, isDischarge ? 61 : 243, isDischarge ? 50 : 239);
      doc.roundedRect(PAGE_W - MARGIN - 48, 9.5, 48, 7, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(isDischarge ? 255 : 23, isDischarge ? 255 : 61, isDischarge ? 255 : 50);
      doc.text(isDischarge ? "DISCHARGE SUMMARY" : "OPD PRESCRIPTION", PAGE_W - MARGIN - 24, 14.2, {
        align: "center",
      });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(80, 90, 86);
      doc.text(
        "MBBS, MS (Surgery), MCh Plastic & Aesthetic Surgery (AIIMS New Delhi)  |  ISAPS | IAAPS | APSI",
        MARGIN,
        20,
      );
      doc.text(
        "NABH-Accredited Surgical Care · Delhi & NCR  |  DMC Reg. No. 76143  |  +91 96672 07009",
        MARGIN,
        24.5,
      );

      // Gold accent line
      doc.setDrawColor(185, 154, 101);
      doc.setLineWidth(0.6);
      doc.line(MARGIN, 28, PAGE_W - MARGIN, 28);

      if (!cont) {
        const bannerH = isDischarge ? 21 : 14;
        doc.setFillColor(246, 248, 246);
        doc.roundedRect(MARGIN, 31, CONTENT_W, bannerH, 2, 2, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(20, 30, 26);
        doc.text(pdfSafe(`Patient: ${patient}`), MARGIN + 3, 37);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(75, 85, 80);
        doc.text(
          pdfSafe(
            isDischarge
              ? `Procedure: ${procedurePerformed.trim() || procedurePlan.trim() || service}`
              : `Consultation: ${service}`,
          ),
          MARGIN + 3,
          42.5,
        );
        doc.text(
          `Date: ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`,
          PAGE_W - MARGIN - 3,
          37,
          { align: "right" },
        );

        if (isDischarge) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.5);
          doc.setTextColor(23, 61, 50);
          doc.text(
            pdfSafe(`Date of Surgery: ${formatDisplayDate(dateOfSurgery) || "—"}`),
            MARGIN + 3,
            48.5,
          );
          doc.text(
            pdfSafe(`Date of Discharge: ${formatDisplayDate(dateOfDischarge) || "—"}`),
            PAGE_W - MARGIN - 3,
            48.5,
            { align: "right" },
          );
        }

        y = 31 + bannerH + 7;
      } else {
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text(pdfSafe(`Patient: ${patient} (Continued)`), MARGIN, 34);
        y = 40;
      }
    };

    const ensureSpace = (neededMm: number) => {
      if (y + neededMm > MAX_Y) {
        doc.addPage();
        drawHeader(true);
      }
    };

    const writeSectionTitle = (title: string) => {
      ensureSpace(12);
      doc.setFillColor(235, 243, 239);
      doc.rect(MARGIN, y - 4.2, CONTENT_W, 6.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.2);
      doc.setTextColor(23, 61, 50);
      doc.text(pdfSafe(title.toUpperCase()), MARGIN + 2.5, y + 0.2);
      y += 6.5;
    };

    const writeParagraphBlock = (title: string, text: string) => {
      if (!text.trim()) return;
      writeSectionTitle(title);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(35, 42, 39);
      // Preserve explicit Enter blank lines cleanly
      const rawParas = pdfSafe(text.replace(/\r\n/g, "\n")).split("\n");
      for (const para of rawParas) {
        if (!para.trim()) {
          y += 2.6;
          ensureSpace(4);
          continue;
        }
        const wrapped = doc.splitTextToSize(para, CONTENT_W - 4);
        for (const line of wrapped) {
          ensureSpace(5);
          doc.text(line, MARGIN + 2, y);
          y += 4.6;
        }
      }
      y += 3;
    };

    const writeAllergyBanner = () => {
      if (!allergy.trim()) return;
      const lines = doc.splitTextToSize(pdfSafe(`ALLERGIES: ${allergy.trim()}`), CONTENT_W - 8);
      const boxH = Math.max(8.5, lines.length * 4.5 + 4);
      ensureSpace(boxH + 3);
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y - 3.5, CONTENT_W, boxH, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(153, 27, 27);
      doc.text(lines, MARGIN + 3, y + 1.2);
      y += boxH + 2;
    };

    const writeMedicinesTable = (heading: string) => {
      const validMeds = rows.filter((r) => r.drug.trim());
      if (validMeds.length === 0) return;
      writeSectionTitle(heading);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(95, 105, 100);
      doc.text("Medicine", MARGIN + 2, y);
      doc.text("Dose", MARGIN + 72, y);
      doc.text("Frequency", MARGIN + 100, y);
      doc.text("Duration", MARGIN + 132, y);
      doc.text("Notes", MARGIN + 156, y);
      y += 2;
      doc.setDrawColor(215, 222, 218);
      doc.setLineWidth(0.25);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);
      y += 4.5;

      validMeds.forEach((m, i) => {
        const nameLines = doc.splitTextToSize(pdfSafe(`${i + 1}. ${m.drug.trim()}`), 66);
        const timingLines = doc.splitTextToSize(pdfSafe(m.timing?.trim() || "-"), 28);
        const rowH = Math.max(nameLines.length, timingLines.length) * 4.2 + 2.5;
        ensureSpace(rowH);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(20, 28, 25);
        doc.text(nameLines, MARGIN + 2, y);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.text(doc.splitTextToSize(pdfSafe(m.dose.trim() || "-"), 26), MARGIN + 72, y);
        doc.text(doc.splitTextToSize(pdfSafe(m.freq.trim() || "-"), 30), MARGIN + 100, y);
        doc.text(doc.splitTextToSize(pdfSafe(m.days.trim() || "-"), 22), MARGIN + 132, y);
        doc.text(timingLines, MARGIN + 156, y);

        y += rowH;
        doc.setDrawColor(238, 240, 239);
        doc.line(MARGIN, y - 1.5, PAGE_W - MARGIN, y - 1.5);
      });
      y += 4;
    };

    const writeInvestigations = () => {
      if (investigations.length === 0) return;
      writeSectionTitle("Advised Investigations");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(35, 42, 39);
      investigations.forEach((inv, idx) => {
        const label = pdfSafe(`${idx + 1}. ${inv.name}${inv.bodyPart?.trim() ? ` - ${inv.bodyPart.trim()}` : ""}`);
        const lines = doc.splitTextToSize(label, CONTENT_W - 6);
        ensureSpace(lines.length * 4.5 + 1);
        doc.text(lines, MARGIN + 2, y);
        y += lines.length * 4.5 + 1;
      });
      y += 3;
    };

    drawHeader(false);
    if (!isDischarge) writeAllergyBanner();

    if (isDischarge) {
      // OT Discharge Summary structured clinical sections
      if (diagnosis.trim()) writeParagraphBlock("Diagnosis", diagnosis);
      if (procedurePerformed.trim()) writeParagraphBlock("Procedure Done", procedurePerformed);
      if (operativeFindings.trim()) writeParagraphBlock("Operative Findings", operativeFindings);
      if (dischargeAdvice.trim()) writeParagraphBlock("Advice on Discharge", dischargeAdvice);
      if (careAdvice.trim()) writeParagraphBlock("Advice on Care", careAdvice);
      if (medicationAdvice.trim()) writeParagraphBlock("Advice on Medication", medicationAdvice);
      writeMedicinesTable("Discharge Medications (Rx)");
      writeInvestigations();
    } else {
      // OPD Prescription structured clinical notes & assessment
      if (notes.trim()) writeParagraphBlock("Clinical Notes / Impression", notes);
      if (hpi.trim()) writeParagraphBlock("History of Presenting Illness", hpi);
      if (pastHistory.trim()) writeParagraphBlock("Past History", pastHistory);
      if (familyHistory.trim()) writeParagraphBlock("Family History", familyHistory);
      if (ongoingMedication.trim()) writeParagraphBlock("Ongoing Medication", ongoingMedication);
      if (examination.trim()) writeParagraphBlock("Examination", examination);
      if (procedurePlan.trim()) writeParagraphBlock("Procedure Plan", procedurePlan);
      writeMedicinesTable("Rx - Prescribed Medications");
      writeInvestigations();
      if (beforeSurgery.trim()) writeParagraphBlock("Before Surgery Care", beforeSurgery);
      if (dayOfSurgery.trim()) writeParagraphBlock("On Day of Surgery Prep Orders", dayOfSurgery);
      if (afterDischarge.trim()) writeParagraphBlock("After Discharge Care", afterDischarge);
      if (advice.trim()) writeParagraphBlock("Advice", advice);
    }

    if (followUp.trim()) {
      ensureSpace(14);
      doc.setFillColor(246, 248, 246);
      doc.roundedRect(MARGIN, y - 2, CONTENT_W, 10, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(23, 61, 50);
      doc.text(pdfSafe(`Follow-up: ${followUp.trim()}`), MARGIN + 3, y + 4.2);
      y += 13;
    }

    // Doctor-authored Red Flag alert box
    if (redFlag.trim()) {
      const rfRaw = pdfSafe(redFlag.replace(/\r\n/g, "\n")).split("\n");
      const rfLines: string[] = [];
      for (const p of rfRaw) {
        if (!p.trim()) {
          rfLines.push("");
        } else {
          rfLines.push(...doc.splitTextToSize(p, CONTENT_W - 8));
        }
      }
      const rfH = rfLines.length * 4.4 + 10.5;
      ensureSpace(rfH + 4);
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(185, 28, 28);
      doc.setLineWidth(0.45);
      doc.roundedRect(MARGIN, y - 1.5, CONTENT_W, rfH, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(153, 27, 27);
      doc.text("RED FLAG - WHEN TO CALL / SEEK URGENT REVIEW", MARGIN + 3.5, y + 3.6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(127, 29, 29);
      let ry = y + 8.4;
      for (const line of rfLines) {
        if (!line) {
          ry += 2.2;
          continue;
        }
        doc.text(line, MARGIN + 3.5, ry);
        ry += 4.4;
      }
      y += rfH + 3.5;
    }

    // System-generated emergency disclaimer (always on OT Discharge Summary, and whenever Red Flag is set)
    if (isDischarge || redFlag.trim()) {
      const discLines = doc.splitTextToSize(pdfSafe(EMERGENCY_DISCLAIMER), CONTENT_W - 8);
      const discH = discLines.length * 3.9 + 9;
      ensureSpace(discH + 4);
      doc.setFillColor(255, 247, 237);
      doc.setDrawColor(194, 65, 12);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y - 1.5, CONTENT_W, discH, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(154, 52, 18);
      doc.text("IMPORTANT SAFETY DISCLAIMER & EMERGENCY ADVICE", MARGIN + 3.5, y + 3.2);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.7);
      doc.setTextColor(124, 45, 18);
      let dy = y + 7.4;
      for (const line of discLines) {
        doc.text(line, MARGIN + 3.5, dy);
        dy += 3.9;
      }
      y += discH + 3;
    }

    // Signature sign-off
    ensureSpace(22);
    y = Math.max(y + 4, 242);
    doc.setDrawColor(120, 125, 122);
    doc.line(PAGE_W - MARGIN - 62, y, PAGE_W - MARGIN, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(23, 61, 50);
    doc.text(pdfSafe(doctor), PAGE_W - MARGIN - 31, y + 4.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 108, 104);
    doc.text("MCh Plastic Surgery (AIIMS New Delhi) | DMC Reg. 76143", PAGE_W - MARGIN - 31, y + 8.5, {
      align: "center",
    });

    // Page footers across all generated pages
    const pageCount = doc.getNumberOfPages();
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setDrawColor(220, 224, 222);
      doc.line(MARGIN, 284, PAGE_W - MARGIN, 284);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(120, 125, 122);
      doc.text(
        isDischarge
          ? "Dr. Sharmistha Bhattacharyya  |  Confidential OT Discharge Summary"
          : "Dr. Sharmistha Bhattacharyya  |  Confidential Medical Prescription",
        MARGIN,
        289,
      );
      doc.text(`Page ${p} of ${pageCount}`, PAGE_W - MARGIN, 289, { align: "right" });
    }

    return doc;
  }

  const slug = patient.toLowerCase().replace(/\s+/g, "-");
  const getFileName = (targetMode: RxDocMode) =>
    targetMode === "discharge" ? `discharge-summary-${slug}.pdf` : `prescription-typed-${slug}.pdf`;

  const buildSnapshot = (targetMode: RxDocMode): SavedRxData => ({
    mode: targetMode,
    notes: notes.trim() || undefined,
    hpi: hpi.trim() || undefined,
    pastHistory: pastHistory.trim() || undefined,
    familyHistory: familyHistory.trim() || undefined,
    allergy: allergy.trim() || undefined,
    ongoingMedication: ongoingMedication.trim() || undefined,
    examination: examination.trim() || undefined,
    procedurePlan: procedurePlan.trim() || undefined,
    medicines: rows
      .filter((r) => r.drug.trim())
      .map((r) => ({
        name: r.drug.trim(),
        dose: r.dose.trim(),
        freq: r.freq.trim(),
        days: r.days.trim(),
        ...(r.timing.trim() ? { timing: r.timing.trim() } : {}),
      })),
    investigations: investigations.map((i) => ({
      name: i.name,
      ...(i.bodyPart?.trim() ? { bodyPart: i.bodyPart.trim() } : {}),
    })),
    beforeSurgery: beforeSurgery.trim() || undefined,
    dayOfSurgery: dayOfSurgery.trim() || undefined,
    afterDischarge: afterDischarge.trim() || undefined,
    advice: advice.trim() || undefined,
    followUp: followUp.trim() || undefined,
    dateOfSurgery: dateOfSurgery || undefined,
    dateOfDischarge: dateOfDischarge || undefined,
    diagnosis: diagnosis.trim() || undefined,
    procedurePerformed: procedurePerformed.trim() || undefined,
    operativeFindings: operativeFindings.trim() || undefined,
    dischargeAdvice: dischargeAdvice.trim() || undefined,
    careAdvice: careAdvice.trim() || undefined,
    medicationAdvice: medicationAdvice.trim() || undefined,
    redFlag: redFlag.trim() || undefined,
  });

  const hasContentForMode = (targetMode: RxDocMode): boolean => {
    const sharedHas =
      rows.some((r) => r.drug.trim()) ||
      investigations.length > 0 ||
      Boolean(followUp.trim()) ||
      Boolean(redFlag.trim());
    if (targetMode === "discharge") {
      return (
        sharedHas ||
        Boolean(
          dateOfSurgery ||
            diagnosis.trim() ||
            procedurePerformed.trim() ||
            operativeFindings.trim() ||
            dischargeAdvice.trim() ||
            careAdvice.trim() ||
            medicationAdvice.trim(),
        )
      );
    }
    return (
      sharedHas ||
      Boolean(
        notes.trim() ||
          hpi.trim() ||
          pastHistory.trim() ||
          familyHistory.trim() ||
          allergy.trim() ||
          ongoingMedication.trim() ||
          examination.trim() ||
          procedurePlan.trim() ||
          beforeSurgery.trim() ||
          dayOfSurgery.trim() ||
          afterDischarge.trim() ||
          advice.trim(),
      )
    );
  };

  async function saveDraftJson(modesToSave: RxDocMode[], keepalive = false) {
    if (modesToSave.length === 0) return;
    const payload: Record<string, unknown> = {};
    for (const m of modesToSave) {
      if (m === "discharge") payload.dischargeSnapshot = { ...buildSnapshot("discharge"), service };
      else payload.rxSnapshot = { ...buildSnapshot("rx"), service };
    }
    await fetch(`/api/staff/consultations/${appointmentId}/draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive,
    }).catch(() => {});
  }

  async function saveModeInternal(targetMode: RxDocMode, auto: boolean): Promise<boolean> {
    if (auto && !hasContentForMode(targetMode)) return true;

    const pdfDoc = await buildPdf(targetMode);
    const file = new File([pdfDoc.output("blob")], getFileName(targetMode), { type: "application/pdf" });
    await onSaveRef.current(
      file,
      targetMode === "discharge" ? "OT discharge summary" : "Typed prescription",
      {
        auto,
        slot: targetMode === "discharge" ? "discharge" : "typed",
      },
    );

    const snapshot = { ...buildSnapshot(targetMode), service };
    await fetch(`/api/staff/consultations/${appointmentId}/draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        targetMode === "discharge"
          ? { dischargeSnapshot: snapshot }
          : { rxSnapshot: snapshot },
      ),
    }).catch(() => {});

    fetch("/api/staff/consultations/rx-history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId, appointmentId, snapshot }),
    }).catch(() => {});

    return true;
  }

  async function flushDirtyModes(auto = true): Promise<boolean> {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (inFlightRef.current) {
      await inFlightRef.current;
      if (dirtyModesRef.current.size > 0) return flushDirtyModes(auto);
      return true;
    }

    const targets = Array.from(dirtyModesRef.current);
    if (targets.length === 0) return true;

    const targetRev = revRef.current;
    const task = (async (): Promise<boolean> => {
      onSyncStateRef.current?.("saving", "typed");
      try {
        for (const m of targets) {
          await saveModeInternal(m, auto);
          // Clear this mode from dirty queue only if no newer edit changed rev mid-save
          if (revRef.current === targetRev) {
            dirtyModesRef.current.delete(m);
          }
        }
        if (revRef.current !== targetRev || dirtyModesRef.current.size > 0) {
          onSyncStateRef.current?.("dirty", "typed");
        } else {
          savedRevRef.current = targetRev;
          onSyncStateRef.current?.("saved", "typed");
        }
        return true;
      } catch (e) {
        onSyncStateRef.current?.("error", "typed", (e as Error).message || "Could not auto-save prescription.");
        return false;
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }

  saveModeRef.current = saveModeInternal;
  flushAllRef.current = flushDirtyModes;

  // Track signatures independently so opening a visit never fires spurious saves,
  // and edits to OPD Rx and/or OT Discharge auto-save cleanly after brief idle pauses.
  const rxCoreSig = JSON.stringify({
    notes,
    hpi,
    pastHistory,
    familyHistory,
    allergy,
    ongoingMedication,
    examination,
    procedurePlan,
    beforeSurgery,
    dayOfSurgery,
    afterDischarge,
    advice,
  });
  const disCoreSig = JSON.stringify({
    dateOfSurgery,
    dateOfDischarge,
    diagnosis,
    procedurePerformed,
    operativeFindings,
    dischargeAdvice,
    careAdvice,
    medicationAdvice,
  });
  const sharedSig = JSON.stringify({ rows, investigations, followUp, redFlag });

  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      prevRxCoreRef.current = rxCoreSig;
      prevDisCoreRef.current = disCoreSig;
      prevSharedRef.current = sharedSig;
      return;
    }

    const rxCoreChanged = rxCoreSig !== prevRxCoreRef.current;
    const disCoreChanged = disCoreSig !== prevDisCoreRef.current;
    const sharedChanged = sharedSig !== prevSharedRef.current;

    prevRxCoreRef.current = rxCoreSig;
    prevDisCoreRef.current = disCoreSig;
    prevSharedRef.current = sharedSig;

    if (!rxCoreChanged && !disCoreChanged && !sharedChanged) return;

    if (rxCoreChanged) dirtyModesRef.current.add("rx");
    if (disCoreChanged) dirtyModesRef.current.add("discharge");
    if (sharedChanged) dirtyModesRef.current.add(mode);

    // Filter out empty modes so clearing everything doesn't upload a blank PDF
    const actionable = Array.from(dirtyModesRef.current).filter((m) => hasContentForMode(m));
    if (actionable.length === 0) {
      dirtyModesRef.current.clear();
      return;
    }

    revRef.current += 1;
    onSyncStateRef.current?.("dirty", "typed");

    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null;
      void saveDraftJson(actionable);
    }, 1500);

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      void flushAllRef.current(true);
    }, 3500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rxCoreSig, disCoreSig, sharedSig, mode]);

  // Flush lightweight draft on tab hide / iPad lock and clear timers on unmount
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirtyModesRef.current.size > 0) {
        void saveDraftJson(Array.from(dirtyModesRef.current), true);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  // Register flush handle with Workspace so tapping Send to Patient ALWAYS flushes latest typed edits first
  useEffect(() => {
    if (!registerSync) return;
    registerSync("typed", {
      isDirty: () =>
        Array.from(dirtyModesRef.current).some((m) => hasContentForMode(m)) || Boolean(inFlightRef.current),
      flush: async () => flushAllRef.current(true),
    });
    return () => registerSync("typed", null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerSync]);

  async function saveToVisit() {
    setBusy(true);
    setMsg("");
    onSyncStateRef.current?.("saving", "typed");
    try {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (inFlightRef.current) await inFlightRef.current;

      await saveModeRef.current(mode, false);
      dirtyModesRef.current.delete(mode);
      if (dirtyModesRef.current.size === 0) {
        savedRevRef.current = revRef.current;
        onSyncStateRef.current?.("saved", "typed");
      }

      setMsg(
        mode === "discharge"
          ? "Synced OT Discharge Summary to this visit packet."
          : "Synced typed prescription to this visit packet.",
      );
    } catch (e) {
      const errText = (e as Error).message || "Could not save.";
      onSyncStateRef.current?.("error", "typed", errText);
      setMsg(errText);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Mode Switcher Bar (OPD Prescription vs OT Discharge Summary) */}
      <div className="solid flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
        <div className="inline-flex rounded-xl bg-p-mint/60 p-1 border border-p-border">
          <button
            type="button"
            onClick={() => switchMode("rx")}
            className={`flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-xs sm:text-sm font-semibold transition-all ${
              mode === "rx" ? "bg-p-primary text-white shadow-sm" : "text-p-text hover:text-p-primary"
            }`}
          >
            <Stethoscope size={15} />
            OPD Prescription
          </button>
          <button
            type="button"
            onClick={() => switchMode("discharge")}
            className={`flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-xs sm:text-sm font-semibold transition-all ${
              mode === "discharge" ? "bg-p-primary text-white shadow-sm" : "text-p-text hover:text-p-primary"
            }`}
          >
            <FileCheck2 size={15} />
            OT Discharge Summary
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previousRx && (
            <button type="button" onClick={copyPreviousVisit} className="p-btn p-btn-ghost !min-h-9 px-3 text-xs">
              <History size={13} /> Copy previous visit
            </button>
          )}
          <button type="button" onClick={() => setSaveTplOpen((v) => !v)} className="p-btn p-btn-ghost !min-h-9 px-3 text-xs">
            <BookmarkPlus size={13} /> Save as kit
          </button>
          <Link href="/staff/settings" className="text-xs font-semibold text-p-primary underline underline-offset-4 px-1">
            Manage templates →
          </Link>
        </div>
      </div>

      {/* Top Quick Template Kits Strip */}
      <div className="solid p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-p-primary" />
          <h2 className="text-base font-semibold">
            {mode === "discharge" ? "Quick OT Discharge & Medication Kits" : "1-Click Prescription Kits"}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {catalog.rxPresets.map((kit) => (
            <button
              key={kit.id}
              type="button"
              onClick={() => applyRxKit(kit)}
              className="rounded-xl border border-p-border bg-p-mint/35 px-3 py-2 text-left text-xs font-medium text-p-primary hover:bg-p-primary hover:text-white transition-colors"
            >
              <span className="block font-semibold">{kit.name}</span>
              <span className="text-[10px] opacity-75">
                {kit.medicines.length} meds · {kit.investigationTemplateIds.length} panels
              </span>
            </button>
          ))}
        </div>

        {saveTplOpen && (
          <form
            onSubmit={saveCurrentAsKit}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-p-primary/30 bg-p-mint/30 p-3"
          >
            <input
              required
              className="p-input !min-h-9 flex-1 text-xs"
              placeholder="Name this reusable kit (e.g. Rhinoplasty Discharge Pack)..."
              value={newKitName}
              onChange={(e) => setNewKitName(e.target.value)}
            />
            <button type="submit" className="p-btn !min-h-9 px-3 text-xs">
              Save Kit
            </button>
            <button
              type="button"
              onClick={() => setSaveTplOpen(false)}
              className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {/* Main Builder Surface */}
      <div className="solid p-4 sm:p-6 space-y-6">
        {mode === "discharge" ? (
          /* OT DISCHARGE SUMMARY TEMPLATE */
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-p-border pb-3">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-p-primary">
                  <FileCheck2 size={18} /> OT Discharge Summary Template
                </h3>
                <p className="text-xs text-p-muted">
                  All advice boxes expand automatically as you type or press Enter.
                </p>
              </div>
              <span className="rounded-full bg-p-primary px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
                Discharge Sheet
              </span>
            </div>

            {/* Key OT Dates */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="p-label flex items-center gap-1.5" htmlFor="ot-dos">
                  <Calendar size={13} className="text-p-primary" /> Date of Surgery
                </label>
                <input
                  id="ot-dos"
                  type="date"
                  className="p-input text-sm"
                  value={dateOfSurgery}
                  onChange={(e) => setDateOfSurgery(e.target.value)}
                />
              </div>
              <div>
                <label className="p-label flex items-center gap-1.5" htmlFor="ot-dod">
                  <Calendar size={13} className="text-p-primary" /> Date of Discharge
                </label>
                <input
                  id="ot-dod"
                  type="date"
                  className="p-input text-sm"
                  value={dateOfDischarge}
                  onChange={(e) => setDateOfDischarge(e.target.value)}
                />
              </div>
            </div>

            {/* Diagnosis -> Procedure Done -> Operative Findings */}
            <div className="space-y-4">
              <div>
                <label className="p-label" htmlFor="ot-diagnosis">
                  Diagnosis
                </label>
                <AutoTextarea
                  id="ot-diagnosis"
                  minRows={2}
                  className="text-sm"
                  placeholder="e.g. Deviated nasal septum with dorsal hump deformity..."
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                />
              </div>

              <div>
                <label className="p-label" htmlFor="ot-proc">
                  Procedure Done
                </label>
                <AutoTextarea
                  id="ot-proc"
                  minRows={2}
                  className="text-sm"
                  placeholder={procedurePlan.trim() || "e.g. Open structural septorhinoplasty under GA..."}
                  value={procedurePerformed}
                  onChange={(e) => setProcedurePerformed(e.target.value)}
                />
              </div>

              <div>
                <label className="p-label" htmlFor="ot-findings">
                  Operative Findings
                </label>
                <AutoTextarea
                  id="ot-findings"
                  minRows={2}
                  className="text-sm"
                  placeholder="Key intraoperative findings, grafts placed, haemostasis, closure details..."
                  value={operativeFindings}
                  onChange={(e) => setOperativeFindings(e.target.value)}
                />
              </div>
            </div>

            {/* Advice on Discharge */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="p-label !mb-0" htmlFor="ot-adv-discharge">
                  Advice on Discharge
                </label>
                <div className="flex flex-wrap gap-1">
                  {catalog.adviceTemplates
                    .filter((a) => a.phase === "after_discharge")
                    .slice(0, 3)
                    .map((a) => (
                      <button
                        key={`d-${a.id}`}
                        type="button"
                        onClick={() => insertDischargeCareTemplate(a.content, "discharge")}
                        className="rounded-md border border-p-border bg-p-mint/30 px-2 py-0.5 text-[10px] font-semibold text-p-primary hover:bg-p-mint/70"
                      >
                        + {a.procedure}
                      </button>
                    ))}
                </div>
              </div>
              <AutoTextarea
                id="ot-adv-discharge"
                minRows={3}
                className="text-sm"
                placeholder="Discharge status, summary notes, warning signs requiring urgent contact..."
                value={dischargeAdvice}
                onChange={(e) => setDischargeAdvice(e.target.value)}
              />
            </div>

            {/* Advice on Care */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="p-label !mb-0" htmlFor="ot-adv-care">
                  Advice on Care
                </label>
                <div className="flex flex-wrap gap-1">
                  {catalog.adviceTemplates
                    .filter((a) => a.phase === "after_discharge")
                    .slice(0, 3)
                    .map((a) => (
                      <button
                        key={`c-${a.id}`}
                        type="button"
                        onClick={() => insertDischargeCareTemplate(a.content, "care")}
                        className="rounded-md border border-p-border bg-p-mint/30 px-2 py-0.5 text-[10px] font-semibold text-p-primary hover:bg-p-mint/70"
                      >
                        + {a.procedure}
                      </button>
                    ))}
                </div>
              </div>
              <AutoTextarea
                id="ot-adv-care"
                minRows={3}
                className="text-sm"
                placeholder="Wound & dressing care, showering, sleep elevation, compression garment, diet & activity restrictions..."
                value={careAdvice}
                onChange={(e) => setCareAdvice(e.target.value)}
              />
            </div>

            {/* Advice on Medication */}
            <div>
              <label className="p-label" htmlFor="ot-adv-meds">
                Advice on Medication
              </label>
              <AutoTextarea
                id="ot-adv-meds"
                minRows={3}
                className="text-sm"
                placeholder="General medication instructions (e.g. take antibiotics after meals, avoid aspirin/NSAIDs unless prescribed, when to resume regular meds)..."
                value={medicationAdvice}
                onChange={(e) => setMedicationAdvice(e.target.value)}
              />
            </div>
          </div>
        ) : (
          /* OPD CLINICAL NOTES & HISTORY */
          <div className="space-y-5">
            {/* Clinical Notes / Impression — Auto-expanding vertical textarea */}
            <div>
              <label className="p-label" htmlFor="rx-notes">
                Clinical Notes / Impression (optional)
              </label>
              <AutoTextarea
                id="rx-notes"
                minRows={2}
                className="text-sm"
                placeholder={"Write your clinical notes or impression...\nPress Enter for new lines — this box grows automatically."}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Collapsible Structured Clinical History & Assessment */}
            <div className="rounded-2xl border border-p-border bg-p-mint/15 p-4 space-y-4">
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <Stethoscope size={16} className="text-p-primary" />
                  <h3 className="text-sm sm:text-base font-semibold text-p-primary">
                    Clinical History &amp; Assessment
                  </h3>
                  {filledHistoryCount > 0 && (
                    <span className="rounded-full bg-p-primary px-2 py-0.5 text-[10px] font-semibold text-white">
                      {filledHistoryCount} filled
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-p-primary">
                  {historyOpen ? (
                    <>Hide <ChevronUp size={15} /></>
                  ) : (
                    <>Expand <ChevronDown size={15} /></>
                  )}
                </span>
              </button>

              {historyOpen && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="p-label" htmlFor="rx-hpi">
                      History of Presenting Illness
                    </label>
                    <AutoTextarea
                      id="rx-hpi"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Presenting complaint, duration, progression, prior treatments..."
                      value={hpi}
                      onChange={(e) => setHpi(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label" htmlFor="rx-past">
                      Past History
                    </label>
                    <AutoTextarea
                      id="rx-past"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Comorbidities (DM, HTN, thyroid), previous surgeries, hospitalisations..."
                      value={pastHistory}
                      onChange={(e) => setPastHistory(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label" htmlFor="rx-family">
                      Family History
                    </label>
                    <AutoTextarea
                      id="rx-family"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Relevant family medical or bleeding/healing history..."
                      value={familyHistory}
                      onChange={(e) => setFamilyHistory(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label flex items-center gap-1.5" htmlFor="rx-allergy">
                      <AlertTriangle size={13} className={allergy.trim() ? "text-rose-600" : "text-p-muted"} />
                      Allergy
                    </label>
                    <AutoTextarea
                      id="rx-allergy"
                      minRows={2}
                      className={`text-sm ${allergy.trim() ? "!border-rose-400 !bg-rose-50/70" : "bg-white"}`}
                      placeholder="NKDA or list drug / latex / food allergies..."
                      value={allergy}
                      onChange={(e) => setAllergy(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label" htmlFor="rx-ongoing">
                      Ongoing Medication
                    </label>
                    <AutoTextarea
                      id="rx-ongoing"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Current regular medicines, blood thinners, supplements..."
                      value={ongoingMedication}
                      onChange={(e) => setOngoingMedication(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label" htmlFor="rx-exam">
                      Examination
                    </label>
                    <AutoTextarea
                      id="rx-exam"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Local & systemic clinical findings, measurements, skin/tissue quality..."
                      value={examination}
                      onChange={(e) => setExamination(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="p-label" htmlFor="rx-plan">
                      Procedure Plan
                    </label>
                    <AutoTextarea
                      id="rx-plan"
                      minRows={2}
                      className="text-sm bg-white"
                      placeholder="Proposed surgical/non-surgical plan, anaesthesia, staging..."
                      value={procedurePlan}
                      onChange={(e) => setProcedurePlan(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section A: Medicines with Search & Quick Pick */}
        <div className="space-y-3 border-t border-p-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-p-primary">
              <Pill size={16} /> {mode === "discharge" ? "Discharge Medications (Rx)" : "Medicines (Rx)"}
            </h3>
            <span className="text-xs text-p-muted">Search catalog to auto-fill dose, frequency &amp; duration</span>
          </div>

          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-p-muted" />
            <input
              className="p-input !pl-10 text-sm"
              placeholder="Search medicine to add (e.g. Augmentin, Zerodol, Otrivin, Mupirocin, Contractubex, Patch)..."
              value={medSearch}
              onFocus={() => setShowMedDropdown(true)}
              onChange={(e) => {
                setMedSearch(e.target.value);
                setShowMedDropdown(true);
              }}
            />
            {showMedDropdown && (
              <div className="mt-1 max-h-60 overflow-y-auto rounded-xl border border-p-border bg-white shadow-lg divide-y divide-p-border/50 z-20 relative">
                <div className="flex items-center justify-between bg-p-mint/30 px-3 py-1.5 text-[11px] font-semibold text-p-muted">
                  <span>{medResults.length} matching item(s)</span>
                  <button type="button" onClick={() => setShowMedDropdown(false)} className="text-p-primary underline">
                    Close
                  </button>
                </div>
                {medResults.length === 0 ? (
                  <p className="p-3 text-xs text-p-muted">No match in library — type freely in the rows below.</p>
                ) : (
                  medResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => addCatalogMedicine(m)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-p-mint/25 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-semibold text-p-primary">{m.name}</p>
                        <p className="text-xs text-p-muted">
                          {m.dose} · {m.freq} · {m.days} {m.timing ? `· ${m.timing}` : ""}
                        </p>
                      </div>
                      <span className="rounded-full bg-p-mint px-2.5 py-0.5 text-[10px] font-semibold text-p-primary shrink-0">
                        + Add
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {rows.map((r, i) => (
              <div key={i} className="rounded-xl border border-p-border/90 bg-gray-50/60 p-3 space-y-2">
                <div className="flex items-center justify-between sm:hidden">
                  <label className="p-label !mb-0" htmlFor={`drug-${i}`}>
                    Medicine #{i + 1}
                  </label>
                  <button
                    type="button"
                    className="p-btn p-btn-ghost !min-h-8 px-2.5 text-xs text-rose-700"
                    aria-label="Remove medicine"
                    onClick={() => setRows((prev) => (prev.length === 1 ? [{ ...EMPTY_ROW }] : prev.filter((_, j) => j !== i)))}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                  <div>
                    <label className="p-label hidden sm:block" htmlFor={`drug-${i}`}>
                      Medicine #{i + 1}
                    </label>
                    <input
                      id={`drug-${i}`}
                      className="p-input !min-h-10 text-sm bg-white"
                      placeholder="Type or search medicine..."
                      value={r.drug}
                      onFocus={() => setActiveRowIdx(i)}
                      onChange={(e) => updateRow(i, "drug", e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:contents">
                    <div>
                      <label className="p-label" htmlFor={`dose-${i}`}>
                        Dose
                      </label>
                      <input
                        id={`dose-${i}`}
                        className="p-input !min-h-10 text-xs sm:text-sm bg-white !px-2.5 sm:!px-3.5"
                        placeholder="1 tab"
                        value={r.dose}
                        onFocus={() => setActiveRowIdx(i)}
                        onChange={(e) => updateRow(i, "dose", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="p-label" htmlFor={`freq-${i}`}>
                        Freq.
                      </label>
                      <input
                        id={`freq-${i}`}
                        className="p-input !min-h-10 text-xs sm:text-sm bg-white !px-2.5 sm:!px-3.5"
                        placeholder="TDS"
                        value={r.freq}
                        onFocus={() => setActiveRowIdx(i)}
                        onChange={(e) => updateRow(i, "freq", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="p-label" htmlFor={`days-${i}`}>
                        Duration
                      </label>
                      <input
                        id={`days-${i}`}
                        className="p-input !min-h-10 text-xs sm:text-sm bg-white !px-2.5 sm:!px-3.5"
                        placeholder="1 wk"
                        value={r.days}
                        onFocus={() => setActiveRowIdx(i)}
                        onChange={(e) => updateRow(i, "days", e.target.value)}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="p-btn p-btn-ghost hidden sm:inline-flex self-end !min-h-10 px-2.5 text-rose-700"
                    aria-label="Remove medicine"
                    onClick={() => setRows((prev) => (prev.length === 1 ? [{ ...EMPTY_ROW }] : prev.filter((_, j) => j !== i)))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="p-input !min-h-9 !py-1 text-xs min-w-0 w-full sm:flex-1 bg-white"
                    placeholder="Instructions (e.g. After food / Apply locally at night)"
                    value={r.timing}
                    onFocus={() => setActiveRowIdx(i)}
                    onChange={(e) => updateRow(i, "timing", e.target.value)}
                  />
                  {activeRowIdx === i && (
                    <div className="flex flex-wrap items-center gap-1">
                      {QUICK_FREQS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => updateRow(i, "freq", f)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${r.freq === f ? "bg-p-primary text-white border-p-primary" : "bg-white border-p-border text-p-text"}`}
                        >
                          {f}
                        </button>
                      ))}
                      <span className="text-p-border px-0.5">|</span>
                      {QUICK_DAYS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateRow(i, "days", d)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${r.days === d ? "bg-p-primary text-white border-p-primary" : "bg-white border-p-border text-p-text"}`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="p-btn p-btn-ghost !min-h-9 text-xs"
            onClick={() => {
              setRows((prev) => [...prev, { ...EMPTY_ROW }]);
              setActiveRowIdx(rows.length);
            }}
          >
            <Plus size={14} /> Add blank medicine row
          </button>
        </div>

        {/* Section B: Advised Investigations */}
        <div className="space-y-3 border-t border-p-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-p-primary">
              <FlaskConical size={16} /> Advised Investigations ({investigations.length} selected)
            </h3>
            <button
              type="button"
              onClick={() => setShowAllTests((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-p-primary underline"
            >
              {showAllTests ? (
                <>Hide full checklist <ChevronUp size={13} /></>
              ) : (
                <>Pick individual tests &amp; scans <ChevronDown size={13} /></>
              )}
            </button>
          </div>

          <div>
            <p className="text-xs text-p-muted mb-2">Quick-apply saved investigation panels:</p>
            <div className="flex flex-wrap gap-2">
              {catalog.investigationTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyInvestigationTemplate(tpl)}
                  className="rounded-full border border-p-border bg-white px-3 py-1.5 text-xs font-semibold text-p-primary hover:bg-p-mint/50 transition-colors"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          {investigations.length > 0 && (
            <div className="rounded-xl border border-p-primary/25 bg-p-mint/25 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-p-primary">Selected on this sheet:</span>
                <button type="button" onClick={() => setInvestigations([])} className="text-[11px] text-rose-700 underline">
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {investigations.map((inv) => (
                  <span
                    key={inv.key}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium border border-p-border"
                  >
                    <span>
                      {inv.name}
                      {inv.bodyPart ? ` (${inv.bodyPart})` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInvestigations((p) => p.filter((x) => x.key !== inv.key))}
                      aria-label={`Remove ${inv.name}`}
                    >
                      <X size={12} className="text-p-muted hover:text-rose-700" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {showAllTests && (
            <div className="grid gap-3 md:grid-cols-2 rounded-xl border border-p-border p-4 bg-gray-50/50">
              {INVESTIGATION_GROUPS.map((grp) => {
                const items = catalog.investigations.filter((x) => x.group === grp);
                return (
                  <div key={grp} className="rounded-xl bg-white border border-p-border/70 p-3 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-p-primary">{grp}</p>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const sel = investigations.find((x) => x.key === item.id);
                        return (
                          <div key={item.id} className="space-y-1">
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(sel)}
                                onChange={() => toggleSingleInvestigation(item.id, item.name)}
                                className="h-4 w-4 rounded"
                              />
                              <span className={sel ? "font-semibold text-p-primary" : "text-p-text"}>{item.name}</span>
                            </label>
                            {sel && item.needsBodyPart && (
                              <input
                                className="p-input !min-h-8 !py-1 text-xs"
                                placeholder={`Specify body part for ${item.name} (e.g. Neck / Abdomen)...`}
                                value={sel.bodyPart || ""}
                                onChange={(e) => updateInvBodyPart(item.id, e.target.value)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="md:col-span-2 flex flex-wrap gap-2 pt-1">
                <input
                  className="p-input !min-h-9 flex-1 text-xs bg-white"
                  placeholder="Add custom investigation test (e.g. Serum ANA, Doppler Lower Limb)..."
                  value={customTest}
                  onChange={(e) => setCustomTest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomInvestigation();
                    }
                  }}
                />
                <button type="button" onClick={addCustomInvestigation} className="p-btn p-btn-ghost !min-h-9 px-3 text-xs">
                  + Add custom test
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Section C: Procedure Care & Prep Orders (OPD mode) */}
        {mode === "rx" && (
          <div className="space-y-3 border-t border-p-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-semibold text-p-primary">
                <ClipboardList size={16} /> Procedure Care &amp; Prep Orders
              </h3>
              <span className="text-xs text-p-muted">1-click insert Before Surgery, Day-Of Prep, or After Discharge guidance</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(["before_surgery", "day_of_surgery", "after_discharge"] as AdvicePhase[]).map((ph) => {
                const hasText =
                  (ph === "before_surgery" && beforeSurgery.trim()) ||
                  (ph === "day_of_surgery" && dayOfSurgery.trim()) ||
                  (ph === "after_discharge" && afterDischarge.trim());
                return (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setActiveCarePhase(ph)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                      activeCarePhase === ph
                        ? "bg-p-primary text-white border-p-primary"
                        : "bg-white border-p-border text-p-text hover:bg-p-mint/30"
                    }`}
                  >
                    {ADVICE_PHASE_LABELS[ph]} {hasText ? "●" : ""}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-p-muted">Insert template:</span>
              {catalog.adviceTemplates
                .filter((a) => a.phase === activeCarePhase)
                .map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => insertCareSheet(activeCarePhase, a.content)}
                    className="rounded-lg border border-p-border bg-p-mint/30 px-2.5 py-1 text-xs font-medium text-p-primary hover:bg-p-mint/60"
                  >
                    + {a.procedure}: {a.title}
                  </button>
                ))}
            </div>

            {activeCarePhase === "before_surgery" && (
              <AutoTextarea
                minRows={3}
                className="text-xs"
                placeholder="Before surgery care (or click a template chip above)..."
                value={beforeSurgery}
                onChange={(e) => setBeforeSurgery(e.target.value)}
              />
            )}
            {activeCarePhase === "day_of_surgery" && (
              <AutoTextarea
                minRows={3}
                className="text-xs"
                placeholder="On day of surgery prep orders (NPO, antiseptic shower, jewellery removal)..."
                value={dayOfSurgery}
                onChange={(e) => setDayOfSurgery(e.target.value)}
              />
            )}
            {activeCarePhase === "after_discharge" && (
              <AutoTextarea
                minRows={3}
                className="text-xs"
                placeholder="After discharge care instructions (wound care, garments, diet, warning signs)..."
                value={afterDischarge}
                onChange={(e) => setAfterDischarge(e.target.value)}
              />
            )}
          </div>
        )}

        {/* Section D: Advice (OPD mode) & Follow-Up */}
        <div className={`grid gap-4 border-t border-p-border pt-5 ${mode === "rx" ? "sm:grid-cols-2" : ""}`}>
          {mode === "rx" && (
            <div>
              <label className="p-label" htmlFor="rx-advice">
                Advice
              </label>
              <AutoTextarea
                id="rx-advice"
                minRows={2}
                className="text-sm"
                placeholder="Diet, lifestyle, precautions or patient-specific advice..."
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <label className="p-label" htmlFor="rx-fu">
              Follow-up
            </label>
            <input
              id="rx-fu"
              className="p-input text-sm"
              placeholder="e.g. Review after 1 week"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
            />
            <div className="flex flex-wrap gap-1">
              {QUICK_FOLLOWUPS.slice(0, 4).map((fu) => (
                <button
                  key={fu}
                  type="button"
                  onClick={() => setFollowUp(fu)}
                  className="rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-p-text hover:bg-p-mint"
                >
                  {fu}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Red Flag Alert & System-Generated Safety Disclaimer (below Follow-up) */}
        <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/75 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="rx-red-flag"
              className="flex items-center gap-1.5 text-sm font-bold text-rose-800"
            >
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
              Red Flag
            </label>
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              Urgent Warning Signs
            </span>
          </div>
          <AutoTextarea
            id="rx-red-flag"
            minRows={2}
            className="text-sm !border-rose-300 !bg-white focus:!border-rose-600"
            placeholder="e.g. If pain lasts more than 3 days, sudden swelling, soaking bleeding, or fever occurs — call hospital immediately..."
            value={redFlag}
            onChange={(e) => setRedFlag(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_RED_FLAGS.map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRedFlag((prev) => (prev.trim() ? `${prev.trim()}\n${rf}` : rf))}
                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[10px] sm:text-[11px] font-medium text-rose-900 hover:bg-rose-100 transition-colors"
              >
                + {rf}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-3 py-2.5 text-[11px] leading-relaxed text-amber-950">
            <p className="font-bold uppercase tracking-wide text-amber-900 mb-0.5">
              Auto-added Safety Disclaimer on PDF
            </p>
            <p>{EMERGENCY_DISCLAIMER}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3 border-t border-p-border pt-4">
          <button type="button" onClick={() => setPreviewOpen(true)} className="p-btn p-btn-ghost text-xs sm:text-sm">
            <Eye size={15} /> {mode === "discharge" ? "Preview Summary" : "Preview Rx"}
          </button>
          <button
            type="button"
            onClick={async () => (await buildPdf(mode)).save(getFileName(mode))}
            className="p-btn p-btn-ghost text-xs sm:text-sm"
          >
            <Download size={15} /> Download PDF
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={saveToVisit}
            className="p-btn col-span-2 sm:col-auto sm:ml-auto text-xs sm:text-sm"
          >
            <Check size={16} />{" "}
            {busy ? "Saving PDF..." : mode === "discharge" ? "Save Discharge Summary" : "Save to this visit"}
          </button>
        </div>

        {msg && (
          <p role="status" className="text-sm font-medium text-emerald-700">
            {msg}
          </p>
        )}
      </div>

      {/* Live Print Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-gray-200 pb-3">
              <div>
                <span className="inline-block mb-1 rounded-md bg-[#173d32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  {mode === "discharge" ? "Discharge Summary" : "OPD Prescription"}
                </span>
                <h3 className="text-lg font-bold text-[#173d32]">{doctor}</h3>
                <p className="text-xs text-gray-500">
                  NABH-Accredited Surgical Care · Delhi &amp; NCR · DMC Reg. No. 76143 · +91 96672 07009
                </p>
              </div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="p-1 text-gray-500 hover:text-black">
                <X size={20} />
              </button>
            </div>

            <div className="rounded-lg bg-gray-50 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap justify-between gap-2">
                <span><strong>Patient:</strong> {patient}</span>
                <span><strong>Date:</strong> {new Date().toLocaleDateString("en-IN")}</span>
              </div>
              {mode === "discharge" && (
                <div className="flex flex-wrap justify-between gap-2 border-t border-gray-200 pt-1.5 text-[#173d32]">
                  <span><strong>Date of Surgery:</strong> {formatDisplayDate(dateOfSurgery) || "—"}</span>
                  <span><strong>Date of Discharge:</strong> {formatDisplayDate(dateOfDischarge) || "—"}</span>
                </div>
              )}
              {mode === "discharge" && (procedurePerformed.trim() || procedurePlan.trim()) && (
                <p><strong>Procedure:</strong> {procedurePerformed.trim() || procedurePlan.trim()}</p>
              )}
            </div>

            {mode !== "discharge" && allergy.trim() && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 whitespace-pre-wrap">
                <strong>ALLERGIES:</strong> {allergy}
              </div>
            )}

            {mode === "discharge" ? (
              <>
                {diagnosis.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Diagnosis</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{diagnosis}</pre>
                  </div>
                )}
                {procedurePerformed.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Procedure Done</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{procedurePerformed}</pre>
                  </div>
                )}
                {operativeFindings.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Operative Findings</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{operativeFindings}</pre>
                  </div>
                )}
                {dischargeAdvice.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Advice on Discharge</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{dischargeAdvice}</pre>
                  </div>
                )}
                {careAdvice.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Advice on Care</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{careAdvice}</pre>
                  </div>
                )}
                {medicationAdvice.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Advice on Medication</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{medicationAdvice}</pre>
                  </div>
                )}
              </>
            ) : (
              <>
                {notes.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Clinical Notes / Impression</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{notes}</pre>
                  </div>
                )}
                {hpi.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">History of Presenting Illness</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{hpi}</pre>
                  </div>
                )}
                {pastHistory.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Past History</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{pastHistory}</pre>
                  </div>
                )}
                {familyHistory.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Family History</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{familyHistory}</pre>
                  </div>
                )}
                {ongoingMedication.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Ongoing Medication</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{ongoingMedication}</pre>
                  </div>
                )}
                {examination.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Examination</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{examination}</pre>
                  </div>
                )}
                {procedurePlan.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Procedure Plan</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{procedurePlan}</pre>
                  </div>
                )}
              </>
            )}

            {rows.some((r) => r.drug.trim()) && (
              <div>
                <p className="text-xs font-bold uppercase text-[#173d32] mb-1.5">
                  {mode === "discharge" ? "Discharge Medications (Rx)" : "Rx Medications"}
                </p>
                <ul className="space-y-1 text-xs">
                  {rows
                    .filter((r) => r.drug.trim())
                    .map((r, i) => (
                      <li key={i} className="border-b border-gray-100 py-1">
                        <strong>
                          {i + 1}. {r.drug}
                        </strong>{" "}
                        — {r.dose} · {r.freq} · {r.days} {r.timing ? `(${r.timing})` : ""}
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {investigations.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase text-[#173d32] mb-1.5">Advised Investigations</p>
                <p className="text-xs text-gray-700">
                  {investigations.map((inv) => `${inv.name}${inv.bodyPart ? ` (${inv.bodyPart})` : ""}`).join(" · ")}
                </p>
              </div>
            )}

            {mode === "rx" && (
              <>
                {beforeSurgery.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Before Surgery Care</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700">{beforeSurgery}</pre>
                  </div>
                )}
                {dayOfSurgery.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">On Day of Surgery Prep Orders</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700">{dayOfSurgery}</pre>
                  </div>
                )}
                {afterDischarge.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">After Discharge Care</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700">{afterDischarge}</pre>
                  </div>
                )}
                {advice.trim() && (
                  <div>
                    <p className="text-xs font-bold uppercase text-[#173d32] mb-1">Advice</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-gray-700 leading-relaxed">{advice}</pre>
                  </div>
                )}
              </>
            )}

            {followUp.trim() && (
              <div className="rounded-lg bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900">
                Follow-up: {followUp}
              </div>
            )}

            {redFlag.trim() && (
              <div className="rounded-lg border border-rose-400 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
                <p className="font-bold uppercase tracking-wide text-rose-800">Red Flag — Urgent Warning Signs</p>
                <pre className="whitespace-pre-wrap font-sans leading-relaxed">{redFlag}</pre>
              </div>
            )}

            {(mode === "discharge" || redFlag.trim()) && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950 space-y-0.5 leading-relaxed">
                <p className="font-bold uppercase tracking-wide text-amber-900">Important Safety Disclaimer &amp; Emergency Advice</p>
                <p>{EMERGENCY_DISCLAIMER}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
              <button type="button" onClick={() => setPreviewOpen(false)} className="p-btn p-btn-ghost !min-h-9 text-xs">
                Close
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPreviewOpen(false);
                  saveToVisit();
                }}
                className="p-btn !min-h-9 text-xs"
              >
                {mode === "discharge" ? "Save Discharge Summary" : "Save to visit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
