"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pen,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Hand,
  FileDown,
  Save,
  ShieldCheck,
  Touchpad,
  FilePlus2,
  Layers,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowLeft,
  ArrowRight,
  Check,
} from "lucide-react";

// A4 at 96 dpi in logical units; the canvas backing store is 2x for sharp handwriting.
const W = 794,
  H = 1123,
  S = 2;
const MIN_PT_DIST_SQ = 0.42; // (~0.65 logical px) filters 240Hz micro-jitter without losing sharp corners
const PALM_COOLDOWN_MS = 1800; // brief automatic palm suppression after Apple Pencil activity
const AUTO_SAVE_DELAY_MS = 3500; // idle pause after last pen stroke before syncing PDF in background
const THUMB_W = 198,
  THUMB_H = 280;

export type PadSyncState = "idle" | "dirty" | "saving" | "saved" | "error";

export type TabSyncHandle = {
  flush: () => Promise<boolean>;
  isDirty: () => boolean;
};

export type SaveDocOptions = {
  auto?: boolean;
  slot?: "pad" | "typed" | "discharge";
};

type Pt = { x: number; y: number; p: number };
type Stroke = { tool: "pen" | "eraser"; color: string; size: number; pts: Pt[] };
type Tool = "pen" | "eraser" | "hand";

type PadPage = {
  id: string;
  strokes: Stroke[];
  redo: Stroke[];
  letterhead: boolean;
  ruled: boolean;
  createdAt: number;
  thumb?: string;
};

type PageMeta = {
  id: string;
  strokeCount: number;
  letterhead: boolean;
  ruled: boolean;
  createdAt: number;
  thumb?: string;
};

type SerializedDraftV2 = {
  version: 2;
  activeIdx: number;
  pages: Array<{
    id: string;
    strokes: Stroke[];
    letterhead: boolean;
    ruled: boolean;
    createdAt: number;
  }>;
};

const colors = [
  ["#111827", "Black"],
  ["#1d4ed8", "Blue"],
  ["#b91c1c", "Red"],
] as const;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function makePageId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createBlankPage(letterhead = true, ruled = false): PadPage {
  return {
    id: makePageId(),
    strokes: [],
    redo: [],
    letterhead,
    ruled,
    createdAt: Date.now(),
  };
}

function compactStrokes(list: Stroke[]): Stroke[] {
  return list.map((s) => ({
    tool: s.tool,
    color: s.color,
    size: s.size,
    pts: s.pts.map((pt) => ({ x: r1(pt.x), y: r1(pt.y), p: r2(pt.p) })),
  }));
}

function serializeDraft(pages: PadPage[], activeIdx: number): string {
  const payload: SerializedDraftV2 = {
    version: 2,
    activeIdx: Math.max(0, Math.min(activeIdx, pages.length - 1)),
    pages: pages.map((p) => ({
      id: p.id,
      strokes: compactStrokes(p.strokes),
      letterhead: p.letterhead,
      ruled: p.ruled,
      createdAt: p.createdAt,
    })),
  };
  return JSON.stringify(payload);
}

function parseDraft(raw: string): { pages: PadPage[]; activeIdx: number } | null {
  try {
    const parsed = JSON.parse(raw);
    // Legacy single-page format migration (Stroke[])
    if (Array.isArray(parsed)) {
      return {
        activeIdx: 0,
        pages: [
          {
            id: makePageId(),
            strokes: parsed,
            redo: [],
            letterhead: true,
            ruled: false,
            createdAt: Date.now(),
          },
        ],
      };
    }
    if (parsed && parsed.version === 2 && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      const pages: PadPage[] = parsed.pages.map((p: Partial<PadPage>) => ({
        id: typeof p.id === "string" && p.id ? p.id : makePageId(),
        strokes: Array.isArray(p.strokes) ? p.strokes : [],
        redo: [],
        letterhead: typeof p.letterhead === "boolean" ? p.letterhead : true,
        ruled: typeof p.ruled === "boolean" ? p.ruled : false,
        createdAt: typeof p.createdAt === "number" ? p.createdAt : Date.now(),
      }));
      const activeIdx =
        typeof parsed.activeIdx === "number"
          ? Math.max(0, Math.min(parsed.activeIdx, pages.length - 1))
          : 0;
      return { pages, activeIdx };
    }
  } catch {
    /* ignore corrupt draft */
  }
  return null;
}

/**
 * Midpoint Quadratic Bézier Curve Renderer
 * Replays completed strokes with organic, fluid handwriting geometry.
 */
function drawStroke(g: CanvasRenderingContext2D, s: Stroke) {
  const pts = s.pts;
  if (!pts || pts.length === 0) return;

  g.save();
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
  g.strokeStyle = g.fillStyle = s.color;

  if (pts.length === 1) {
    const r = (s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + pts[0].p * 0.6)) / 2;
    g.beginPath();
    g.arc(pts[0].x, pts[0].y, Math.max(0.5, r), 0, Math.PI * 2);
    g.fill();
    g.restore();
    return;
  }

  if (pts.length === 2) {
    g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + ((pts[0].p + pts[1].p) / 2) * 0.6);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    g.lineTo(pts[1].x, pts[1].y);
    g.stroke();
    g.restore();
    return;
  }

  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);

  for (let i = 1; i < pts.length - 1; i++) {
    const xc = pts[i].x;
    const yc = pts[i].y;
    const xm = (pts[i].x + pts[i + 1].x) / 2;
    const ym = (pts[i].y + pts[i + 1].y) / 2;
    g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + pts[i].p * 0.6);
    g.quadraticCurveTo(xc, yc, xm, ym);
  }

  const last = pts[pts.length - 1];
  const lastPrev = pts[pts.length - 2];
  g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + last.p * 0.6);
  g.quadraticCurveTo(lastPrev.x, lastPrev.y, last.x, last.y);
  g.stroke();

  g.restore();
}

/**
 * Shared A4 letterhead + continuation header + ruled lines + page footer renderer.
 * Used identically for live display, archive thumbnails, and multi-page PDF exports.
 */
function renderBaseLayer(
  g: CanvasRenderingContext2D,
  opts: {
    letterhead: boolean;
    ruled: boolean;
    patient: string;
    dateStr: string;
    pageIdx: number;
    totalPages: number;
  },
) {
  const { letterhead, ruled, patient, dateStr, pageIdx, totalPages } = opts;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  let top = 40;

  if (letterhead) {
    if (pageIdx === 0) {
      g.fillStyle = "#164B35";
      g.font = "600 26px Georgia, serif";
      g.fillText("Dr. Sharmistha Bhattacharyya", 48, 66);
      g.fillStyle = "#5F6B62";
      g.font = "13px Arial, sans-serif";
      g.fillText("MCh Plastic Surgery (AIIMS)  |  Plastic and Aesthetic Surgery", 48, 88);
      g.fillText("NABH-Accredited Surgical Care · Delhi & NCR  |  DMC Reg. No. 76143  |  +91 96672 07009", 48, 107);
      g.strokeStyle = "#B99A65";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(48, 122);
      g.lineTo(W - 48, 122);
      g.stroke();
      g.fillStyle = "#17231B";
      g.font = "14px Arial, sans-serif";
      g.fillText(`Patient: ${patient}`, 48, 148);
      g.textAlign = "right";
      g.fillText(`Date: ${dateStr}`, W - 48, 148);
      g.textAlign = "left";
      g.font = "italic 600 34px Georgia, serif";
      g.fillStyle = "#164B35";
      g.fillText("Rx", 48, 200);
      top = 215;
    } else {
      // Compact continuation header gives generous vertical writing room on Pages 2+
      g.fillStyle = "#164B35";
      g.font = "600 17px Georgia, serif";
      g.fillText("Dr. Sharmistha Bhattacharyya", 48, 52);
      g.textAlign = "right";
      g.fillStyle = "#5F6B62";
      g.font = "12px Arial, sans-serif";
      g.fillText(`Continuation Sheet  ·  Page ${pageIdx + 1} of ${totalPages}`, W - 48, 52);
      g.textAlign = "left";
      g.strokeStyle = "#B99A65";
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(48, 64);
      g.lineTo(W - 48, 64);
      g.stroke();
      g.fillStyle = "#17231B";
      g.font = "13px Arial, sans-serif";
      g.fillText(`Patient: ${patient}`, 48, 86);
      g.textAlign = "right";
      g.fillStyle = "#5F6B62";
      g.fillText(`Date: ${dateStr}`, W - 48, 86);
      g.textAlign = "left";
      top = 104;
    }
  }

  if (ruled) {
    g.strokeStyle = "#E5ECE5";
    g.lineWidth = 1;
    for (let y = top + 30; y < H - 64; y += 34) {
      g.beginPath();
      g.moveTo(48, y);
      g.lineTo(W - 48, y);
      g.stroke();
    }
  }

  // Subtle multi-page footer so printed sheets never get mixed up
  if (totalPages > 1) {
    g.strokeStyle = "#E5ECE5";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(48, H - 46);
    g.lineTo(W - 48, H - 46);
    g.stroke();
    g.fillStyle = "#5F6B62";
    g.font = "11px Arial, sans-serif";
    g.fillText(`Dr. Sharmistha Bhattacharyya  ·  ${patient}  ·  ${dateStr}`, 48, H - 27);
    g.textAlign = "right";
    g.fillStyle = "#164B35";
    g.font = "600 11px Arial, sans-serif";
    g.fillText(`Page ${pageIdx + 1} of ${totalPages}`, W - 48, H - 27);
    g.textAlign = "left";
  }
}

function captureThumbnail(baseCanvas: HTMLCanvasElement, inkCanvas: HTMLCanvasElement): string | undefined {
  try {
    const t = document.createElement("canvas");
    t.width = THUMB_W;
    t.height = THUMB_H;
    const g = t.getContext("2d");
    if (!g) return undefined;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, THUMB_W, THUMB_H);
    g.drawImage(baseCanvas, 0, 0, THUMB_W, THUMB_H);
    g.drawImage(inkCanvas, 0, 0, THUMB_W, THUMB_H);
    return t.toDataURL("image/jpeg", 0.65);
  } catch {
    return undefined;
  }
}

function renderOffscreenPage(
  page: PadPage,
  opts: { patient: string; dateStr: string; pageIdx: number; totalPages: number },
  targetW: number,
  targetH: number,
): HTMLCanvasElement {
  // Composite base and ink on separate layers so eraser strokes (destination-out)
  // never erase the printed letterhead or ruled lines.
  const b = document.createElement("canvas");
  b.width = W * S;
  b.height = H * S;
  const bg = b.getContext("2d")!;
  renderBaseLayer(bg, {
    letterhead: page.letterhead,
    ruled: page.ruled,
    patient: opts.patient,
    dateStr: opts.dateStr,
    pageIdx: opts.pageIdx,
    totalPages: opts.totalPages,
  });

  const k = document.createElement("canvas");
  k.width = W * S;
  k.height = H * S;
  const kg = k.getContext("2d")!;
  page.strokes.forEach((s) => drawStroke(kg, s));

  const out = document.createElement("canvas");
  out.width = targetW;
  out.height = targetH;
  const og = out.getContext("2d")!;
  og.fillStyle = "#fff";
  og.fillRect(0, 0, targetW, targetH);
  og.drawImage(b, 0, 0, targetW, targetH);
  og.drawImage(k, 0, 0, targetW, targetH);
  return out;
}

function toMeta(pages: PadPage[]): PageMeta[] {
  return pages.map((p) => ({
    id: p.id,
    strokeCount: p.strokes.length,
    letterhead: p.letterhead,
    ruled: p.ruled,
    createdAt: p.createdAt,
    thumb: p.thumb,
  }));
}

export function A4Pad({
  id,
  patient,
  initialDraft,
  onSave,
  onSyncState,
  registerSync,
}: {
  id: string;
  patient: string;
  initialDraft?: SerializedDraftV2 | null;
  onSave: (f: File, kind: string, opts?: SaveDocOptions) => Promise<void>;
  onSyncState?: (state: PadSyncState, source: "pad", err?: string) => void;
  registerSync?: (source: "pad", handle: TabSyncHandle | null) => void;
}) {
  const base = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const inkCtx = useRef<CanvasRenderingContext2D | null>(null);
  const dateStrRef = useRef<string>(new Date().toLocaleDateString("en-IN"));

  // Multi-page deck stored in refs so active Apple Pencil writing never hits React render loop
  const pagesRef = useRef<PadPage[]>([createBlankPage(true, false)]);
  const activeIdxRef = useRef(0);

  // Active page drawing refs
  const strokes = useRef<Stroke[]>([]);
  const redo = useRef<Stroke[]>([]);
  const cur = useRef<Stroke | null>(null);
  const lastDrawnIdx = useRef(0);
  const cachedRect = useRef<DOMRect | null>(null);

  // Active pointer & palm-isolation tracking
  const activePointerId = useRef<number | null>(null);
  const activePointerType = useRef<string | null>(null);
  const lastPenAt = useRef<number>(0);

  // Deferred UI sync & draft persistence timers (never block pointerup -> next pointerdown)
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const performSaveRef = useRef<(opts?: { auto?: boolean }) => Promise<boolean>>(async () => true);
  const onSyncStateRef = useRef(onSyncState);
  onSyncStateRef.current = onSyncState;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  // Tool & UI states
  const [stylusOnly, setStylusOnly] = useState(false);
  const stylusOnlyRef = useRef(false);
  stylusOnlyRef.current = stylusOnly;

  const [tool, setTool] = useState<Tool>("pen");
  const toolRef = useRef<Tool>("pen");
  toolRef.current = tool;

  const [color, setColor] = useState<string>(colors[0][0]);
  const colorRef = useRef<string>(colors[0][0]);
  colorRef.current = color;

  const [size, setSize] = useState(3);
  const sizeRef = useRef(3);
  sizeRef.current = size;

  const [activeIdx, setActiveIdx] = useState(0);
  const [pageMeta, setPageMeta] = useState<PageMeta[]>(() => toMeta(pagesRef.current));
  const [letterhead, setLetterhead] = useState(true);
  const [ruled, setRuled] = useState(false);
  const [n, setN] = useState({ u: 0, r: 0 });
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const key = `pad-draft-${id}`;

  const flashMsg = useCallback((text: string) => {
    setMsg(text);
  }, []);

  const syncActiveIntoDeck = useCallback((withThumb = false) => {
    const idx = activeIdxRef.current;
    const p = pagesRef.current[idx];
    if (!p) return;
    p.strokes = strokes.current;
    p.redo = redo.current;
    if (withThumb && base.current && ink.current) {
      p.thumb = captureThumbnail(base.current, ink.current);
    }
  }, []);

  const syncNow = useCallback(() => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    syncActiveIntoDeck(false);
    setN({ u: strokes.current.length, r: redo.current.length });
    setPageMeta(toMeta(pagesRef.current));
  }, [syncActiveIntoDeck]);

  const scheduleSync = useCallback(() => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncTimer.current = null;
      syncActiveIntoDeck(false);
      setN({ u: strokes.current.length, r: redo.current.length });
      setPageMeta(toMeta(pagesRef.current));
    }, 220);
  }, [syncActiveIntoDeck]);

  const flushDraftNow = useCallback(() => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    syncActiveIntoDeck(false);
    try {
      const hasAny = pagesRef.current.length > 1 || pagesRef.current.some((p) => p.strokes.length > 0);
      if (!hasAny) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, serializeDraft(pagesRef.current, activeIdxRef.current));
      }
    } catch {
      /* ignore Safari storage quota limits */
    }
  }, [key, syncActiveIntoDeck]);

  const scheduleDraftSave = useCallback(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      syncActiveIntoDeck(false);
      try {
        localStorage.setItem(key, serializeDraft(pagesRef.current, activeIdxRef.current));
      } catch {
        /* ignore quota errors */
      }
    }, 1100);
  }, [key, syncActiveIntoDeck]);

  const cancelPendingBackgroundWork = useCallback(() => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    if (autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
  }, []);

  const hasAnyInkInDeck = useCallback(() => {
    const active = pagesRef.current[activeIdxRef.current];
    if (active && strokes.current.length > 0) return true;
    return pagesRef.current.some((p, i) => (i === activeIdxRef.current ? strokes.current.length > 0 : p.strokes.length > 0));
  }, []);

  const scheduleAutoSave = useCallback(() => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      autoSaveTimer.current = null;
      // Never start PDF encoding while Apple Pencil / touch is actively drawing
      if (activePointerId.current !== null || cur.current !== null) {
        scheduleAutoSave();
        return;
      }
      if (revisionRef.current === savedRevisionRef.current) return;
      void performSaveRef.current({ auto: true });
    }, AUTO_SAVE_DELAY_MS);
  }, []);

  const markDirty = useCallback(() => {
    revisionRef.current += 1;
    onSyncStateRef.current?.("dirty", "pad");
    scheduleDraftSave();
    scheduleAutoSave();
  }, [scheduleAutoSave, scheduleDraftSave]);

  const getInkCtx = useCallback(() => {
    if (!inkCtx.current && ink.current) {
      // Avoid { desynchronized: true } on transparent overlay canvases: Chromium/Windows
      // DirectComposition drops backbuffer alpha on scroll and turns the canvas solid black.
      inkCtx.current = ink.current.getContext("2d");
    }
    return inkCtx.current;
  }, []);

  const drawBaseFor = useCallback(
    (lh: boolean, rl: boolean, idx: number, total: number) => {
      if (!base.current) return;
      const g = base.current.getContext("2d");
      if (!g) return;
      renderBaseLayer(g, {
        letterhead: lh,
        ruled: rl,
        patient,
        dateStr: dateStrRef.current,
        pageIdx: idx,
        totalPages: total,
      });
    },
    [patient],
  );

  const drawBase = useCallback(() => {
    drawBaseFor(letterhead, ruled, activeIdxRef.current, pagesRef.current.length);
  }, [drawBaseFor, letterhead, ruled]);

  const redraw = useCallback(() => {
    const g = getInkCtx();
    if (!g) return;
    g.save();
    g.globalCompositeOperation = "source-over";
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W * S, H * S);
    g.restore();
    strokes.current.forEach((s) => drawStroke(g, s));
  }, [getInkCtx]);

  // Draw base when letterhead/ruled/page count changes
  useEffect(() => {
    drawBaseFor(letterhead, ruled, activeIdx, pageMeta.length);
  }, [activeIdx, drawBaseFor, letterhead, pageMeta.length, ruled]);

  // Re-sync ink & base buffers safely after tab wake; flush draft on hide/close
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushDraftNow();
      } else if (document.visibilityState === "visible") {
        drawBase();
        redraw();
      }
    };
    const onPageShow = () => {
      drawBase();
      redraw();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flushDraftNow);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      flushDraftNow();
      cancelPendingBackgroundWork();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flushDraftNow);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [cancelPendingBackgroundWork, drawBase, flushDraftNow, redraw]);

  // Load saved single-page or multi-page draft (prefers local draft if present, otherwise restores server visit draft)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const localLoaded = raw ? parseDraft(raw) : null;
      const localHasInk = Boolean(localLoaded?.pages.some((p) => p.strokes.length > 0));

      const serverLoaded =
        initialDraft && Array.isArray(initialDraft.pages) && initialDraft.pages.length > 0
          ? parseDraft(JSON.stringify(initialDraft))
          : null;
      const serverHasInk = Boolean(serverLoaded?.pages.some((p) => p.strokes.length > 0));

      const chosen = localHasInk ? localLoaded : serverHasInk ? serverLoaded : localLoaded ?? serverLoaded;
      if (chosen) {
        pagesRef.current = chosen.pages;
        activeIdxRef.current = chosen.activeIdx;
        const active = chosen.pages[chosen.activeIdx];
        strokes.current = active.strokes;
        redo.current = active.redo;
        setActiveIdx(chosen.activeIdx);
        setLetterhead(active.letterhead);
        setRuled(active.ruled);
        drawBaseFor(active.letterhead, active.ruled, chosen.activeIdx, chosen.pages.length);
        redraw();
        setN({ u: active.strokes.length, r: active.redo.length });
        setPageMeta(toMeta(chosen.pages));
      }
    } catch {
      /* ignore corrupt draft */
    }
  }, [drawBaseFor, initialDraft, key, redraw]);

  // Switch cleanly to any page while archiving the current page snapshot
  const switchToPage = useCallback(
    (targetIdx: number, notice?: string) => {
      const pages = pagesRef.current;
      if (targetIdx < 0 || targetIdx >= pages.length) return;
      cancelPendingBackgroundWork();
      syncActiveIntoDeck(true);

      activeIdxRef.current = targetIdx;
      const next = pages[targetIdx];
      strokes.current = next.strokes;
      redo.current = next.redo;
      cur.current = null;
      lastDrawnIdx.current = 0;

      setActiveIdx(targetIdx);
      setLetterhead(next.letterhead);
      setRuled(next.ruled);
      drawBaseFor(next.letterhead, next.ruled, targetIdx, pages.length);
      redraw();
      setN({ u: next.strokes.length, r: next.redo.length });
      setPageMeta(toMeta(pages));
      flushDraftNow();

      if (notice) flashMsg(notice);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: Math.min(window.scrollY, 220), behavior: "smooth" });
      }
    },
    [cancelPendingBackgroundWork, drawBaseFor, flashMsg, flushDraftNow, redraw, syncActiveIntoDeck],
  );

  const addNewPage = useCallback(() => {
    cancelPendingBackgroundWork();
    // Snapshot the page the doctor just wrote on into the archive deck
    syncActiveIntoDeck(true);

    const prevNum = activeIdxRef.current + 1;
    const prevPage = pagesRef.current[activeIdxRef.current];
    const nextPage = createBlankPage(prevPage?.letterhead ?? true, prevPage?.ruled ?? false);
    pagesRef.current.push(nextPage);
    const newIdx = pagesRef.current.length - 1;

    activeIdxRef.current = newIdx;
    strokes.current = nextPage.strokes;
    redo.current = nextPage.redo;
    cur.current = null;
    lastDrawnIdx.current = 0;

    setActiveIdx(newIdx);
    setLetterhead(nextPage.letterhead);
    setRuled(nextPage.ruled);
    drawBaseFor(nextPage.letterhead, nextPage.ruled, newIdx, pagesRef.current.length);
    redraw();
    setN({ u: 0, r: 0 });
    setPageMeta(toMeta(pagesRef.current));
    setGalleryOpen(false);
    flushDraftNow();
    if (hasAnyInkInDeck()) {
      markDirty();
    }
    flashMsg(`Page ${prevNum} archived · Now writing on Page ${newIdx + 1}`);

    // Scroll gently back to the top of the new blank sheet on iPad
    if (typeof window !== "undefined") {
      window.scrollTo({ top: Math.min(window.scrollY, 160), behavior: "smooth" });
    }
  }, [cancelPendingBackgroundWork, drawBaseFor, flashMsg, flushDraftNow, hasAnyInkInDeck, markDirty, redraw, syncActiveIntoDeck]);

  const toggleLetterhead = useCallback(
    (checked: boolean) => {
      const p = pagesRef.current[activeIdxRef.current];
      if (p) p.letterhead = checked;
      setLetterhead(checked);
      flushDraftNow();
      if (hasAnyInkInDeck()) markDirty();
    },
    [flushDraftNow, hasAnyInkInDeck, markDirty],
  );

  const toggleRuled = useCallback(
    (checked: boolean) => {
      const p = pagesRef.current[activeIdxRef.current];
      if (p) p.ruled = checked;
      setRuled(checked);
      flushDraftNow();
      if (hasAnyInkInDeck()) markDirty();
    },
    [flushDraftNow, hasAnyInkInDeck, markDirty],
  );

  const openGallery = useCallback(() => {
    syncActiveIntoDeck(true);
    // Lazily populate missing thumbnails (e.g. pages restored from localStorage)
    pagesRef.current.forEach((p, idx) => {
      if (!p.thumb && idx !== activeIdxRef.current) {
        const c = renderOffscreenPage(
          p,
          { patient, dateStr: dateStrRef.current, pageIdx: idx, totalPages: pagesRef.current.length },
          THUMB_W,
          THUMB_H,
        );
        try {
          p.thumb = c.toDataURL("image/jpeg", 0.65);
        } catch {}
      }
    });
    setPageMeta(toMeta(pagesRef.current));
    setGalleryOpen(true);
  }, [patient, syncActiveIntoDeck]);

  const deletePage = useCallback(
    (idx: number) => {
      const pages = pagesRef.current;
      if (pages.length <= 1) return;
      const target = pages[idx];
      if (target.strokes.length > 0 && !confirm(`Delete Page ${idx + 1} and its handwriting?`)) {
        return;
      }
      cancelPendingBackgroundWork();
      syncActiveIntoDeck(false);
      pages.splice(idx, 1);

      const nextActive = Math.min(
        idx < activeIdxRef.current ? activeIdxRef.current - 1 : activeIdxRef.current,
        pages.length - 1,
      );
      activeIdxRef.current = nextActive;
      const p = pages[nextActive];
      strokes.current = p.strokes;
      redo.current = p.redo;
      setActiveIdx(nextActive);
      setLetterhead(p.letterhead);
      setRuled(p.ruled);
      drawBaseFor(p.letterhead, p.ruled, nextActive, pages.length);
      redraw();
      setN({ u: p.strokes.length, r: p.redo.length });
      setPageMeta(toMeta(pages));
      flushDraftNow();
      if (hasAnyInkInDeck()) markDirty();
      flashMsg(`Page ${idx + 1} removed. ${pages.length} page${pages.length === 1 ? "" : "s"} remaining.`);
    },
    [cancelPendingBackgroundWork, drawBaseFor, flashMsg, flushDraftNow, hasAnyInkInDeck, markDirty, redraw, syncActiveIntoDeck],
  );

  const movePage = useCallback(
    (fromIdx: number, delta: -1 | 1) => {
      const pages = pagesRef.current;
      const toIdx = fromIdx + delta;
      if (toIdx < 0 || toIdx >= pages.length) return;
      syncActiveIntoDeck(true);
      const [moved] = pages.splice(fromIdx, 1);
      pages.splice(toIdx, 0, moved);

      let nextActive = activeIdxRef.current;
      if (activeIdxRef.current === fromIdx) nextActive = toIdx;
      else if (activeIdxRef.current === toIdx) nextActive = fromIdx;

      activeIdxRef.current = nextActive;
      // Refresh thumbnails for swapped pages so Page 1/2 headers stay accurate in the drawer
      [fromIdx, toIdx].forEach((i) => {
        const pg = pages[i];
        if (pg) {
          const c = renderOffscreenPage(
            pg,
            { patient, dateStr: dateStrRef.current, pageIdx: i, totalPages: pages.length },
            THUMB_W,
            THUMB_H,
          );
          try {
            pg.thumb = c.toDataURL("image/jpeg", 0.65);
          } catch {
            pg.thumb = undefined;
          }
        }
      });
      setActiveIdx(nextActive);
      drawBaseFor(letterhead, ruled, nextActive, pages.length);
      setPageMeta(toMeta(pages));
      flushDraftNow();
      if (hasAnyInkInDeck()) markDirty();
    },
    [drawBaseFor, flushDraftNow, hasAnyInkInDeck, letterhead, markDirty, patient, ruled, syncActiveIntoDeck],
  );

  // Coordinate mapping from screen pixels to logical 794x1123 A4 units
  const at = useCallback(
    (e: { clientX: number; clientY: number; pointerType?: string; pressure?: number }, r: DOMRect): Pt => {
      const p = e.pointerType === "pen" ? (e.pressure && e.pressure > 0 ? e.pressure : 0.5) : 0.5;
      return {
        x: ((e.clientX - r.left) * W) / r.width,
        y: ((e.clientY - r.top) * H) / r.height,
        p,
      };
    },
    [],
  );

  /**
   * High-Performance Real-Time Incremental Renderer
   * Directly draws midpoint Bézier curve segments without re-rendering past points.
   */
  const drawLiveSegments = useCallback((g: CanvasRenderingContext2D, s: Stroke) => {
    const pts = s.pts;
    if (pts.length < 2) return;

    g.save();
    g.setTransform(S, 0, 0, S, 0, 0);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
    g.strokeStyle = g.fillStyle = s.color;

    const start = Math.max(1, lastDrawnIdx.current);
    for (let i = start; i < pts.length; i++) {
      g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + pts[i].p * 0.6);
      const p0 = pts[i - 1];
      const p1 = pts[i];

      if (i === 1) {
        const mx = (p0.x + p1.x) / 2;
        const my = (p0.y + p1.y) / 2;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(mx, my);
        g.stroke();
      } else {
        const prev = pts[i - 2];
        const prevMidX = (prev.x + p0.x) / 2;
        const prevMidY = (prev.y + p0.y) / 2;
        const currMidX = (p0.x + p1.x) / 2;
        const currMidY = (p0.y + p1.y) / 2;
        g.beginPath();
        g.moveTo(prevMidX, prevMidY);
        g.quadraticCurveTo(p0.x, p0.y, currMidX, currMidY);
        g.stroke();
      }
    }

    lastDrawnIdx.current = pts.length - 1;
    g.restore();
  }, []);

  /**
   * NATIVE POINTER & TOUCH LISTENERS
   * Zero main-thread blocking between stroke-up and stroke-down on iPadOS Apple Pencil.
   */
  useEffect(() => {
    const canvas = ink.current;
    if (!canvas) return;

    const invalidateRect = () => {
      cachedRect.current = null;
    };

    const getRect = () => {
      if (!cachedRect.current) {
        cachedRect.current = canvas.getBoundingClientRect();
      }
      return cachedRect.current;
    };

    const commitStrokeFast = (s: Stroke | null, g: CanvasRenderingContext2D | null) => {
      if (!s || s.pts.length === 0) return;
      if (g && s.pts.length === 2) {
        const [p0, p1] = s.pts;
        g.save();
        g.setTransform(S, 0, 0, S, 0, 0);
        g.lineCap = "round";
        g.lineJoin = "round";
        g.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
        g.strokeStyle = s.color;
        g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + ((p0.p + p1.p) / 2) * 0.6);
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
        g.restore();
      } else if (g && s.pts.length >= 3) {
        drawLiveSegments(g, s);
        const pts = s.pts;
        const last = pts[pts.length - 1];
        const lastPrev = pts[pts.length - 2];
        const prevMidX = (lastPrev.x + pts[pts.length - 3].x) / 2;
        const prevMidY = (lastPrev.y + pts[pts.length - 3].y) / 2;

        g.save();
        g.setTransform(S, 0, 0, S, 0, 0);
        g.lineCap = "round";
        g.lineJoin = "round";
        g.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
        g.strokeStyle = s.color;
        g.lineWidth = s.tool === "eraser" ? s.size * 5 : s.size * (0.7 + last.p * 0.6);
        g.beginPath();
        g.moveTo(prevMidX, prevMidY);
        g.quadraticCurveTo(lastPrev.x, lastPrev.y, last.x, last.y);
        g.stroke();
        g.restore();
      }
      strokes.current.push(s);
      redo.current = [];
    };

    const onTouchBlock = (e: TouchEvent) => {
      if (toolRef.current !== "hand" && e.cancelable) {
        e.preventDefault();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (toolRef.current === "hand") return;

      const isPen = e.pointerType === "pen";
      const now = performance.now();

      if (isPen) {
        lastPenAt.current = now;
        if (activePointerId.current !== null) {
          if (activePointerType.current === "pen" && cur.current) {
            commitStrokeFast(cur.current, getInkCtx());
          }
          cur.current = null;
          activePointerId.current = null;
          activePointerType.current = null;
          lastDrawnIdx.current = 0;
        }
      } else if (e.pointerType === "touch") {
        if (stylusOnlyRef.current || now - lastPenAt.current < PALM_COOLDOWN_MS) {
          return;
        }
        if ((e.width && e.width > 22) || (e.height && e.height > 22)) {
          return;
        }
        if (activePointerId.current !== null) {
          return;
        }
      } else if (activePointerId.current !== null) {
        return;
      }

      if (e.cancelable) e.preventDefault();
      e.stopPropagation();

      cancelPendingBackgroundWork();

      activePointerId.current = e.pointerId;
      activePointerType.current = e.pointerType;

      const r = canvas.getBoundingClientRect();
      cachedRect.current = r;
      const pt = at(e, r);

      cur.current = {
        tool: toolRef.current === "eraser" ? "eraser" : "pen",
        color: colorRef.current,
        size: sizeRef.current,
        pts: [pt],
      };
      lastDrawnIdx.current = 0;

      const g = getInkCtx();
      if (g) {
        g.save();
        g.setTransform(S, 0, 0, S, 0, 0);
        g.lineCap = "round";
        g.lineJoin = "round";
        g.globalCompositeOperation = cur.current.tool === "eraser" ? "destination-out" : "source-over";
        g.fillStyle = colorRef.current;
        const dotR = (cur.current.tool === "eraser" ? sizeRef.current * 5 : sizeRef.current * (0.7 + pt.p * 0.6)) / 2;
        g.beginPath();
        g.arc(pt.x, pt.y, Math.max(0.5, dotR), 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    };

    const appendCoalescedPoints = (e: PointerEvent, s: Stroke, r: DOMRect) => {
      let evs: PointerEvent[] | null = null;
      if (e.getCoalescedEvents) {
        try {
          const raw = e.getCoalescedEvents();
          if (raw && raw.length > 0) evs = raw;
        } catch {}
      }
      if (!evs) evs = [e];

      for (let i = 0; i < evs.length; i++) {
        const nextPt = at(evs[i], r);
        const prevPt = s.pts[s.pts.length - 1];
        const dx = nextPt.x - prevPt.x;
        const dy = nextPt.y - prevPt.y;
        if (dx * dx + dy * dy >= MIN_PT_DIST_SQ) {
          s.pts.push(nextPt);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "pen") {
        lastPenAt.current = performance.now();
      }
      if (activePointerId.current === null || e.pointerId !== activePointerId.current) {
        return;
      }

      const s = cur.current;
      if (!s) return;

      if (e.cancelable) e.preventDefault();
      e.stopPropagation();

      const r = getRect();
      if (!r || r.width === 0) return;

      appendCoalescedPoints(e, s, r);

      const g = getInkCtx();
      if (g) {
        drawLiveSegments(g, s);
      }
    };

    const finishStroke = (e: PointerEvent, isCancel: boolean) => {
      if (e.pointerType === "pen") {
        lastPenAt.current = performance.now();
      }
      if (activePointerId.current === null || e.pointerId !== activePointerId.current) {
        return;
      }

      activePointerId.current = null;
      activePointerType.current = null;

      const s = cur.current;
      cur.current = null;

      if (!s || s.pts.length === 0) {
        lastDrawnIdx.current = 0;
        return;
      }

      const r = getRect();
      if (r && r.width > 0) {
        appendCoalescedPoints(e, s, r);
      }

      if (isCancel && s.pts.length < 2) {
        lastDrawnIdx.current = 0;
        return;
      }

      commitStrokeFast(s, getInkCtx());
      lastDrawnIdx.current = 0;

      revisionRef.current += 1;
      scheduleSync();
      scheduleDraftSave();
      scheduleAutoSave();
      onSyncStateRef.current?.("dirty", "pad");
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activePointerId.current !== null && e.pointerId === activePointerId.current) {
        finishStroke(e, false);
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (activePointerId.current !== null && e.pointerId === activePointerId.current) {
        finishStroke(e, true);
      }
    };

    canvas.addEventListener("touchstart", onTouchBlock, { passive: false });
    canvas.addEventListener("touchmove", onTouchBlock, { passive: false });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
    canvas.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerCancel, { passive: true });
    window.addEventListener("scroll", invalidateRect, { passive: true });
    window.addEventListener("resize", invalidateRect, { passive: true });

    return () => {
      canvas.removeEventListener("touchstart", onTouchBlock);
      canvas.removeEventListener("touchmove", onTouchBlock);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("scroll", invalidateRect);
      window.removeEventListener("resize", invalidateRect);
    };
  }, [at, cancelPendingBackgroundWork, drawLiveSegments, getInkCtx, scheduleAutoSave, scheduleDraftSave, scheduleSync]);

  const undo = useCallback(() => {
    cancelPendingBackgroundWork();
    const s = strokes.current.pop();
    if (s) {
      redo.current.push(s);
      redraw();
      syncNow();
      markDirty();
    }
  }, [cancelPendingBackgroundWork, markDirty, redraw, syncNow]);

  const redoFn = useCallback(() => {
    cancelPendingBackgroundWork();
    const s = redo.current.pop();
    if (s) {
      strokes.current.push(s);
      redraw();
      syncNow();
      markDirty();
    }
  }, [cancelPendingBackgroundWork, markDirty, redraw, syncNow]);

  const clear = useCallback(() => {
    if (!strokes.current.length || !confirm(`Clear everything written on Page ${activeIdxRef.current + 1}?`)) return;
    cancelPendingBackgroundWork();
    strokes.current = [];
    redo.current = [];
    const p = pagesRef.current[activeIdxRef.current];
    if (p) p.thumb = undefined;
    redraw();
    syncNow();
    flushDraftNow();
    if (hasAnyInkInDeck()) {
      markDirty();
    } else {
      // Nothing left on any page — clear any dirty indicator without uploading an empty sheet
      savedRevisionRef.current = revisionRef.current;
      onSyncStateRef.current?.("idle", "pad");
    }
  }, [cancelPendingBackgroundWork, flushDraftNow, hasAnyInkInDeck, markDirty, redraw, syncNow]);

  // Keyboard shortcut listener (Ctrl+Z / Cmd+Z) and Escape to close pages drawer
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && galleryOpen) {
        setGalleryOpen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redoFn() : undo();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [galleryOpen, undo, redoFn]);

  // Lock background scroll on iPad while pages drawer is open
  useEffect(() => {
    if (!galleryOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [galleryOpen]);

  async function renderCombinedPdf(toExport: PadPage[], jpegQuality: number, scaleFactor = 1) {
    const outW = Math.round(W * S * scaleFactor);
    const outH = Math.round(H * S * scaleFactor);

    // Reuse a single triple of offscreen canvases across all pages so iPadOS Safari
    // never hits its per-tab canvas memory limit on 3+ page prescriptions.
    const b = document.createElement("canvas");
    b.width = W * S;
    b.height = H * S;
    const bg = b.getContext("2d")!;

    const k = document.createElement("canvas");
    k.width = W * S;
    k.height = H * S;
    const kg = k.getContext("2d")!;

    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const og = out.getContext("2d")!;

    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const stamp = Date.now().toString(36);

    try {
      for (let i = 0; i < toExport.length; i++) {
        if (i > 0) pdf.addPage("a4", "portrait");

        // 1) Draw base letterhead/lines on isolated base layer
        bg.save();
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.clearRect(0, 0, b.width, b.height);
        bg.restore();
        renderBaseLayer(bg, {
          letterhead: toExport[i].letterhead,
          ruled: toExport[i].ruled,
          patient,
          dateStr: dateStrRef.current,
          pageIdx: i,
          totalPages: toExport.length,
        });

        // 2) Draw strokes/erasers on isolated ink layer (destination-out never erases letterhead)
        kg.save();
        kg.globalCompositeOperation = "source-over";
        kg.setTransform(1, 0, 0, 1, 0, 0);
        kg.clearRect(0, 0, k.width, k.height);
        kg.restore();
        toExport[i].strokes.forEach((s) => drawStroke(kg, s));

        // 3) Composite onto output white canvas
        og.save();
        og.setTransform(1, 0, 0, 1, 0, 0);
        og.fillStyle = "#fff";
        og.fillRect(0, 0, outW, outH);
        og.drawImage(b, 0, 0, outW, outH);
        og.drawImage(k, 0, 0, outW, outH);
        og.restore();

        const dataUrl = out.toDataURL("image/jpeg", jpegQuality);
        pdf.addImage(dataUrl, "JPEG", 0, 0, 210, 297, `pad-p${i + 1}-${stamp}`, "FAST");
      }
    } finally {
      // Immediately release Safari/WebKit GPU backing stores
      b.width = 0;
      b.height = 0;
      k.width = 0;
      k.height = 0;
      out.width = 0;
      out.height = 0;
    }

    if (pdf.getNumberOfPages() !== toExport.length) {
      throw new Error(`Combined PDF expected ${toExport.length} pages but produced ${pdf.getNumberOfPages()}.`);
    }

    return pdf;
  }

  async function makePdf() {
    // Commit any active in-flight stroke before snapshotting all pages
    if (cur.current && cur.current.pts.length > 0) {
      strokes.current.push(cur.current);
      cur.current = null;
      activePointerId.current = null;
      activePointerType.current = null;
      lastDrawnIdx.current = 0;
    }
    flushDraftNow();
    syncActiveIntoDeck(false);

    const nonEmpty = pagesRef.current.filter((p) => p.strokes.length > 0);
    const toExport = nonEmpty.length > 0 ? nonEmpty : [pagesRef.current[0]];

    const baseQuality = toExport.length >= 7 ? 0.7 : toExport.length >= 4 ? 0.78 : 0.86;
    let pdf = await renderCombinedPdf(toExport, baseQuality, 1);
    let blob = pdf.output("blob");

    // Keep combined PDF safely below the 4 MB server upload cap on Vercel
    const SAFE_MAX_BYTES = 3.8 * 1024 * 1024;
    if (blob.size > SAFE_MAX_BYTES) {
      pdf = await renderCombinedPdf(toExport, 0.62, 0.85);
      blob = pdf.output("blob");
    }
    if (blob.size > SAFE_MAX_BYTES) {
      pdf = await renderCombinedPdf(toExport, 0.52, 0.72);
      blob = pdf.output("blob");
    }

    return { pdf, blob, count: toExport.length };
  }

  const makeFname = (count: number) => {
    const slug = patient.toLowerCase().replace(/\s+/g, "-");
    const day = new Date().toISOString().slice(0, 10);
    return `prescription-${slug}-${day}-${count}${count === 1 ? "page" : "pages"}.pdf`;
  };

  async function download() {
    setBusy(true);
    try {
      const { pdf, count } = await makePdf();
      pdf.save(makeFname(count));
      flashMsg(count > 1 ? `Downloaded combined ${count}-page PDF.` : "Downloaded 1-page PDF.");
    } catch (e) {
      flashMsg((e as Error).message || "Could not create PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function performSave(opts?: { auto?: boolean }): Promise<boolean> {
    const auto = Boolean(opts?.auto);
    if (autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }

    // If a save is already running, wait for it and then run again if newer strokes arrived
    if (inFlightSaveRef.current) {
      await inFlightSaveRef.current;
      if (revisionRef.current !== savedRevisionRef.current) {
        return performSave(opts);
      }
      return true;
    }

    if (auto && !hasAnyInkInDeck()) {
      savedRevisionRef.current = revisionRef.current;
      onSyncStateRef.current?.("idle", "pad");
      return true;
    }

    const targetRev = revisionRef.current;
    const task = (async (): Promise<boolean> => {
      if (!auto) {
        setBusy(true);
        setMsg("");
      }
      onSyncStateRef.current?.("saving", "pad");
      try {
        const { blob, count } = await makePdf();
        const name = makeFname(count);
        await onSaveRef.current(new File([blob], name, { type: "application/pdf" }), "A4 pad PDF", {
          auto,
          slot: "pad",
        });

        // Persist handwritten pages on the server so re-opening this visit restores strokes on any device
        const padDraft = JSON.parse(serializeDraft(pagesRef.current, activeIdxRef.current));
        await fetch(`/api/staff/consultations/${id}/draft`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ padDraft }),
        }).catch(() => {});

        savedRevisionRef.current = Math.max(savedRevisionRef.current, targetRev);
        if (revisionRef.current !== savedRevisionRef.current) {
          // Doctor kept writing while the PDF uploaded — queue one more silent sync
          onSyncStateRef.current?.("dirty", "pad");
          scheduleAutoSave();
        } else {
          onSyncStateRef.current?.("saved", "pad");
        }

        if (!auto) {
          flashMsg(
            count > 1
              ? `Synced ${count}-page handwritten sheet to this visit packet.`
              : "Synced handwritten page to this visit packet.",
          );
        }
        return true;
      } catch (e) {
        const errText = (e as Error).message || "Could not auto-save handwritten sheet.";
        onSyncStateRef.current?.("error", "pad", errText);
        if (!auto) flashMsg(errText);
        return false;
      } finally {
        if (!auto) setBusy(false);
        inFlightSaveRef.current = null;
      }
    })();

    inFlightSaveRef.current = task;
    return task;
  }

  performSaveRef.current = performSave;

  // Register imperative flush handle with Workspace so switching tabs or tapping Send always syncs latest strokes
  useEffect(() => {
    if (!registerSync) return;
    registerSync("pad", {
      isDirty: () => revisionRef.current !== savedRevisionRef.current && hasAnyInkInDeck(),
      flush: async () => {
        if (revisionRef.current === savedRevisionRef.current) {
          if (inFlightSaveRef.current) return inFlightSaveRef.current;
          return true;
        }
        return performSaveRef.current({ auto: true });
      },
    });
    return () => registerSync("pad", null);
  }, [hasAnyInkInDeck, registerSync]);

  async function save() {
    await performSave({ auto: false });
  }

  const totalPages = pageMeta.length;
  const writtenCount = pageMeta.filter((p) => p.strokeCount > 0).length;

  const tb = (on: boolean) =>
    `grid size-11 place-items-center rounded-xl border ${on ? "border-p-primary bg-p-primary text-white shadow-sm" : "border-p-border bg-white text-p-text hover:bg-p-surface"} disabled:opacity-40 transition-colors`;

  return (
    <div className="min-w-0">
      {/* ── Sticky Writing Toolbar (44px+ iPad touch targets) ── */}
      <div
        className="glass sticky top-[4.6rem] z-10 mb-3 flex flex-wrap items-center gap-1.5 sm:gap-2 p-2.5 sm:p-3 lg:top-3"
        role="toolbar"
        aria-label="Writing tools"
      >
        <button className={tb(tool === "pen")} aria-pressed={tool === "pen"} aria-label="Pen" onClick={() => setTool("pen")}>
          <Pen size={18} />
        </button>
        <button
          className={tb(tool === "eraser")}
          aria-pressed={tool === "eraser"}
          aria-label="Eraser"
          onClick={() => setTool("eraser")}
        >
          <Eraser size={18} />
        </button>
        <button
          className={tb(tool === "hand")}
          aria-pressed={tool === "hand"}
          aria-label="Scroll and zoom (no drawing)"
          onClick={() => setTool("hand")}
        >
          <Hand size={18} />
        </button>

        {/* Stylus / Touch Palm Rejection Toggle */}
        <button
          type="button"
          onClick={() => setStylusOnly(!stylusOnly)}
          className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-semibold transition-all ${
            stylusOnly
              ? "border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm"
              : "border-p-border bg-white text-p-muted hover:text-p-text"
          }`}
          title={stylusOnly ? "Stylus-only active: Resting palm will not draw" : "All inputs active: Touch and stylus both draw"}
        >
          {stylusOnly ? (
            <ShieldCheck size={16} className="text-emerald-700 shrink-0" />
          ) : (
            <Touchpad size={16} className="shrink-0" />
          )}
          <span className="sm:hidden">{stylusOnly ? "Stylus Only" : "Touch + Pen"}</span>
          <span className="hidden sm:inline">{stylusOnly ? "Stylus Locked" : "Stylus & Touch"}</span>
        </button>

        <span className="hidden sm:block mx-0.5 h-6 w-px bg-p-border" />
        {colors.map(([c, name]) => (
          <button
            key={c}
            aria-label={name}
            aria-pressed={color === c}
            onClick={() => {
              setColor(c);
              setTool("pen");
            }}
            className={`grid size-10 sm:size-11 place-items-center rounded-xl border ${color === c ? "border-p-primary ring-2 ring-p-primary/20" : "border-p-border"} bg-white`}
          >
            <span className="size-4 sm:size-5 rounded-full" style={{ background: c }} />
          </button>
        ))}
        <label className="flex items-center gap-1.5 px-1 text-xs text-p-muted">
          <span className="hidden sm:inline">Size</span>
          <input
            type="range"
            min={1}
            max={8}
            value={size}
            onChange={(e) => setSize(+e.target.value)}
            aria-label="Stroke width"
            className="w-16 sm:w-20 accent-p-primary"
          />
        </label>
        <span className="hidden sm:block mx-0.5 h-6 w-px bg-p-border" />
        <button className={tb(false)} aria-label="Undo" disabled={!n.u} onClick={undo}>
          <Undo2 size={18} />
        </button>
        <button className={tb(false)} aria-label="Redo" disabled={!n.r} onClick={redoFn}>
          <Redo2 size={18} />
        </button>
        <button className={tb(false)} aria-label="Clear current page" disabled={!n.u} onClick={clear}>
          <Trash2 size={18} />
        </button>

        {/* Quick Add Page right in the sticky toolbar so it's reachable mid-page on iPad */}
        <button
          type="button"
          onClick={addNewPage}
          className="flex min-h-11 items-center gap-1.5 rounded-xl border border-p-primary/30 bg-p-mint px-3 text-xs font-semibold text-p-primary hover:bg-p-primary hover:text-white transition-colors"
          title="Archive current page and start a new blank page"
        >
          <FilePlus2 size={16} className="shrink-0" />
          <span className="hidden sm:inline">+ Page</span>
        </button>

        <label className="flex min-h-10 sm:min-h-11 cursor-pointer items-center gap-1.5 px-1.5 text-xs">
          <input
            type="checkbox"
            checked={letterhead}
            onChange={(e) => toggleLetterhead(e.target.checked)}
            className="rounded accent-p-primary"
          />
          Letterhead
        </label>
        <label className="flex min-h-10 sm:min-h-11 cursor-pointer items-center gap-1.5 px-1.5 text-xs">
          <input
            type="checkbox"
            checked={ruled}
            onChange={(e) => toggleRuled(e.target.checked)}
            className="rounded accent-p-primary"
          />
          Lines
        </label>

        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:ml-auto gap-2 pt-1 sm:pt-0">
          <button className="p-btn p-btn-ghost text-xs sm:text-sm" onClick={download} disabled={busy}>
            <FileDown size={16} aria-hidden />
            {writtenCount > 1 ? `PDF (${writtenCount}p)` : "PDF"}
          </button>
          <button className="p-btn text-xs sm:text-sm" onClick={save} disabled={busy}>
            <Save size={16} aria-hidden />
            {writtenCount > 1 ? `Save (${writtenCount}p)` : "Save to visit"}
          </button>
        </div>
      </div>

      {/* ── iPad-Friendly Page Bar (Archive / Switch / Add Page) ── */}
      <div className="mx-auto mb-3 flex max-w-[794px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-p-border bg-white/90 px-2.5 py-2 shadow-sm">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchToPage(activeIdx - 1)}
            disabled={activeIdx === 0}
            aria-label="Previous page"
            className="grid size-10 place-items-center rounded-xl border border-p-border bg-white text-p-text disabled:opacity-35 hover:bg-p-mint transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-[6.2rem] text-center text-xs sm:text-sm font-semibold text-p-primary tabular-nums">
            Page {activeIdx + 1} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => switchToPage(activeIdx + 1)}
            disabled={activeIdx >= totalPages - 1}
            aria-label="Next page"
            className="grid size-10 place-items-center rounded-xl border border-p-border bg-white text-p-text disabled:opacity-35 hover:bg-p-mint transition-colors"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Quick page jumper pills when multi-page */}
        {totalPages > 1 && (
          <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5" role="tablist" aria-label="Jump to page">
            {pageMeta.map((p, idx) => {
              const isAct = idx === activeIdx;
              const hasInk = p.strokeCount > 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  onClick={() => switchToPage(idx)}
                  className={`relative flex min-h-10 min-w-10 items-center justify-center rounded-xl px-2.5 text-xs font-semibold transition-all ${
                    isAct
                      ? "bg-p-primary text-white shadow-sm"
                      : "border border-p-border bg-white text-p-text hover:bg-p-mint"
                  }`}
                >
                  P{idx + 1}
                  {hasInk && !isAct && (
                    <span
                      className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-emerald-600"
                      aria-label="Has handwriting"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={openGallery}
            className="flex min-h-10 items-center gap-1.5 rounded-xl border border-p-border bg-white px-3 text-xs font-semibold text-p-text hover:border-p-primary/40 hover:bg-p-mint transition-colors"
          >
            <Layers size={15} className="shrink-0" />
            <span>Pages ({totalPages})</span>
          </button>
          <button
            type="button"
            onClick={addNewPage}
            className="flex min-h-10 items-center gap-1.5 rounded-xl bg-p-primary px-3.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
          >
            <FilePlus2 size={15} className="shrink-0" />
            <span>Add page</span>
          </button>
        </div>
      </div>

      {/* Touch-friendly mode hint on phone/tablet */}
      {tool !== "hand" && (
        <div className="mx-auto mb-3 flex max-w-[794px] items-center justify-between gap-2 rounded-xl border border-p-border bg-white/80 px-3 py-2 text-xs text-p-muted lg:hidden">
          <span>
            Tap <strong>Hand</strong> icon whenever you want to scroll down on iPad or phone.
          </span>
          <button
            type="button"
            onClick={() => setTool("hand")}
            className="shrink-0 rounded-lg border border-p-border bg-p-mint px-2.5 py-1.5 font-semibold text-p-primary"
          >
            Switch to Hand
          </button>
        </div>
      )}

      {msg && (
        <p
          role="status"
          className="mx-auto mb-3 flex max-w-[794px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-900"
        >
          <Check size={15} className="shrink-0 text-emerald-700" />
          <span>{msg}</span>
        </p>
      )}

      {/* ── Active A4 Sheet ── */}
      <div
        className="pad-scroll mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(22,75,53,.15)]"
        style={{ isolation: "isolate" }}
      >
        <div
          className="relative w-full select-none bg-white"
          style={{ aspectRatio: `${W} / ${H}`, WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
        >
          <canvas ref={base} width={W * S} height={H * S} className="absolute inset-0 size-full pointer-events-none" />
          <canvas
            ref={ink}
            width={W * S}
            height={H * S}
            className="absolute inset-0 size-full select-none"
            style={{
              touchAction: tool === "hand" ? "pan-x pan-y" : "none",
              cursor: tool === "hand" ? "grab" : "crosshair",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
              WebkitTapHighlightColor: "transparent",
              transform: "translateZ(0)",
            }}
          />
        </div>
      </div>

      {/* ── Bottom-of-Page Quick Continue Button (saves scrolling up on iPad) ── */}
      <div className="mx-auto mt-4 flex max-w-[794px] flex-wrap items-center justify-center gap-3 pb-4">
        <button
          type="button"
          onClick={addNewPage}
          className="flex min-h-12 items-center gap-2 rounded-2xl border-2 border-dashed border-p-primary/40 bg-white/90 px-6 text-sm font-semibold text-p-primary shadow-sm hover:border-p-primary hover:bg-p-mint transition-all"
        >
          <FilePlus2 size={18} />
          <span>Archive Page {activeIdx + 1} &amp; Add Page {totalPages + 1}</span>
        </button>
        {totalPages > 1 && (
          <button
            type="button"
            onClick={openGallery}
            className="flex min-h-12 items-center gap-2 rounded-2xl border border-p-border bg-white px-5 text-sm font-semibold text-p-text hover:bg-p-mint transition-colors"
          >
            <Layers size={17} />
            <span>View all {totalPages} pages</span>
          </button>
        )}
      </div>

      {/* ── All Pages / Archived Sheets Modal Drawer (iPad Optimized) ── */}
      {galleryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="All prescription pages"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close pages drawer"
            onClick={() => setGalleryOpen(false)}
          />
          <div className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-[#f7faf6] shadow-2xl">
            <div className="flex items-center justify-between border-b border-p-border bg-white px-5 py-4">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-p-primary">
                  Visit Pages ({totalPages})
                </h2>
                <p className="text-xs text-p-muted">
                  Tap any page to review or continue writing. All written pages combine into one PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                aria-label="Close"
                className="grid size-11 place-items-center rounded-xl border border-p-border bg-white text-p-text hover:bg-p-mint"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-2 gap-4 overflow-y-auto p-4 sm:grid-cols-3 sm:p-6">
              {pageMeta.map((p, idx) => {
                const isAct = idx === activeIdx;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white shadow-sm transition-all ${
                      isAct ? "border-p-primary ring-2 ring-p-primary/20" : "border-p-border hover:border-p-primary/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        switchToPage(idx);
                        setGalleryOpen(false);
                      }}
                      className="group relative aspect-[794/1123] w-full overflow-hidden bg-white text-left"
                    >
                      {p.thumb ? (
                        <img
                          src={p.thumb}
                          alt={`Preview of Page ${idx + 1}`}
                          className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="grid size-full place-items-center text-xs text-p-muted">Blank page</div>
                      )}
                      <span
                        className={`absolute left-2 top-2 rounded-lg px-2 py-1 text-[11px] font-semibold shadow-sm ${
                          isAct ? "bg-p-primary text-white" : "bg-black/65 text-white"
                        }`}
                      >
                        {isAct ? `Page ${idx + 1} · Active` : `Page ${idx + 1}`}
                      </span>
                      {p.strokeCount === 0 && (
                        <span className="absolute bottom-2 left-2 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-p-muted border border-p-border">
                          Empty
                        </span>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-1 border-t border-p-border bg-white p-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => movePage(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move Page ${idx + 1} earlier`}
                          className="grid size-9 place-items-center rounded-lg border border-p-border text-p-text disabled:opacity-30 hover:bg-p-mint"
                        >
                          <ArrowLeft size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePage(idx, 1)}
                          disabled={idx === totalPages - 1}
                          aria-label={`Move Page ${idx + 1} later`}
                          className="grid size-9 place-items-center rounded-lg border border-p-border text-p-text disabled:opacity-30 hover:bg-p-mint"
                        >
                          <ArrowRight size={14} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => deletePage(idx)}
                        disabled={totalPages <= 1}
                        aria-label={`Delete Page ${idx + 1}`}
                        className="grid size-9 place-items-center rounded-lg border border-rose-200 text-rose-700 disabled:opacity-30 hover:bg-rose-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Add new page tile right inside the archive grid */}
              <button
                type="button"
                onClick={addNewPage}
                className="flex aspect-[794/1123] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-p-primary/40 bg-white/70 p-4 text-center text-p-primary hover:border-p-primary hover:bg-p-mint transition-all"
              >
                <FilePlus2 size={30} />
                <span className="text-sm font-semibold">Add Page {totalPages + 1}</span>
                <span className="text-[11px] text-p-muted">Archives current sheet automatically</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-p-border bg-white px-5 py-3">
              <span className="text-xs text-p-muted">
                {writtenCount} of {totalPages} page{totalPages === 1 ? "" : "s"} contain writing/sketches.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGalleryOpen(false)}
                  className="p-btn p-btn-ghost !min-h-10 text-xs sm:text-sm"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={addNewPage}
                  className="p-btn !min-h-10 text-xs sm:text-sm"
                >
                  <FilePlus2 size={15} />
                  Add Page {totalPages + 1}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
