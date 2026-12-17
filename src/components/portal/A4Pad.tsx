"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pen, Eraser, Undo2, Redo2, Trash2, Hand, FileDown, Save, ShieldCheck, Touchpad } from "lucide-react";

// A4 at 96 dpi in logical units; the canvas backing store is 2x for sharp handwriting.
const W = 794, H = 1123, S = 2;
const MIN_PT_DIST_SQ = 0.42; // (~0.65 logical px) filters 240Hz micro-jitter without losing sharp corners
const PALM_COOLDOWN_MS = 1800; // brief automatic palm suppression after Apple Pencil activity

type Pt = { x: number; y: number; p: number };
type Stroke = { tool: "pen" | "eraser"; color: string; size: number; pts: Pt[] };
type Tool = "pen" | "eraser" | "hand";
const colors = [["#111827", "Black"], ["#1d4ed8", "Blue"], ["#b91c1c", "Red"]];

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function serializeDraft(list: Stroke[]): string {
  return JSON.stringify(
    list.map((s) => ({
      tool: s.tool,
      color: s.color,
      size: s.size,
      pts: s.pts.map((pt) => ({ x: r1(pt.x), y: r1(pt.y), p: r2(pt.p) })),
    })),
  );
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

  // Draw smooth quadratic curves through midpoints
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

export function A4Pad({ id, patient, onSave }: { id: string; patient: string; onSave: (f: File, kind: string) => Promise<void> }) {
  const base = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const inkCtx = useRef<CanvasRenderingContext2D | null>(null);

  // Drawing state refs (kept completely off the React render loop during active writing)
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

  // Stylus-first palm rejection state
  const [stylusOnly, setStylusOnly] = useState(false);
  const stylusOnlyRef = useRef(false);
  stylusOnlyRef.current = stylusOnly;

  const [tool, setTool] = useState<Tool>("pen");
  const toolRef = useRef<Tool>("pen");
  toolRef.current = tool;

  const [color, setColor] = useState(colors[0][0]);
  const colorRef = useRef(colors[0][0]);
  colorRef.current = color;

  const [size, setSize] = useState(3);
  const sizeRef = useRef(3);
  sizeRef.current = size;

  const [letterhead, setLetterhead] = useState(true);
  const [ruled, setRuled] = useState(false);
  const [n, setN] = useState({ u: 0, r: 0 });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const key = `pad-draft-${id}`;

  const syncNow = useCallback(() => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    setN({ u: strokes.current.length, r: redo.current.length });
  }, []);

  const scheduleSync = useCallback(() => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncTimer.current = null;
      setN({ u: strokes.current.length, r: redo.current.length });
    }, 220);
  }, []);

  const flushDraftNow = useCallback(() => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    try {
      if (strokes.current.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, serializeDraft(strokes.current));
      }
    } catch {
      /* ignore Safari storage quota limits */
    }
  }, [key]);

  const scheduleDraftSave = useCallback(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      try {
        localStorage.setItem(key, serializeDraft(strokes.current));
      } catch {
        /* ignore quota errors */
      }
    }, 1100);
  }, [key]);

  const cancelPendingBackgroundWork = useCallback(() => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
  }, []);

  const getInkCtx = useCallback(() => {
    if (!inkCtx.current && ink.current) {
      // Avoid { desynchronized: true } on transparent overlay canvases: Chromium/Windows
      // DirectComposition drops backbuffer alpha on scroll and turns the canvas solid black.
      inkCtx.current = ink.current.getContext("2d");
    }
    return inkCtx.current;
  }, []);

  const drawBase = useCallback(() => {
    if (!base.current) return;
    const g = base.current.getContext("2d");
    if (!g) return;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, H);
    let top = 40;
    if (letterhead) {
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
      g.fillText(`Date: ${new Date().toLocaleDateString("en-IN")}`, W - 48, 148);
      g.textAlign = "left";
      g.font = "italic 600 34px Georgia, serif";
      g.fillStyle = "#164B35";
      g.fillText("Rx", 48, 200);
      top = 215;
    }
    if (ruled) {
      g.strokeStyle = "#E5ECE5";
      g.lineWidth = 1;
      for (let y = top + 30; y < H - 60; y += 34) {
        g.beginPath();
        g.moveTo(48, y);
        g.lineTo(W - 48, y);
        g.stroke();
      }
    }
  }, [letterhead, ruled, patient]);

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

  useEffect(() => {
    drawBase();
  }, [drawBase]);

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

  useEffect(() => {
    try {
      const d = localStorage.getItem(key);
      if (d) {
        strokes.current = JSON.parse(d);
        redraw();
        syncNow();
      }
    } catch {
      /* ignore corrupt draft */
    }
  }, [key, redraw, syncNow]);

  // Coordinate mapping from screen pixels to logical 794x1123 A4 units
  const at = useCallback((e: { clientX: number; clientY: number; pointerType?: string; pressure?: number }, r: DOMRect): Pt => {
    const p = e.pointerType === "pen" ? (e.pressure && e.pressure > 0 ? e.pressure : 0.5) : 0.5;
    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
      p,
    };
  }, []);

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

    // Tell iPadOS Safari immediately on touchstart/touchmove not to delay for tap/callout/Scribble gestures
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
        // If an earlier accidental touch or stale pen stroke never closed cleanly, isolate immediately
        // without blocking on a full-canvas redraw().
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
        // Explicit Stylus Lock OR automatic palm cooldown right while writing with Apple Pencil
        if (stylusOnlyRef.current || now - lastPenAt.current < PALM_COOLDOWN_MS) {
          return;
        }
        // Ignore broad resting palm touches (> 22 CSS px contact area) automatically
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

      // Defer background React state / localStorage writes while the doctor is actively mid-word
      cancelPendingBackgroundWork();

      activePointerId.current = e.pointerId;
      activePointerType.current = e.pointerType;

      // Refresh rect once on pointerdown instead of querying layout on every move event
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
        // Immediate sub-frame dot at touch/pencil impact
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

      // Include the final pointerup coordinate (critical for ultra-fast strokes like the top bar of 'T'!)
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

      // Defer UI button counter update & JSON persistence so the next stroke starts in microseconds
      scheduleSync();
      scheduleDraftSave();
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
  }, [at, cancelPendingBackgroundWork, drawLiveSegments, getInkCtx, scheduleDraftSave, scheduleSync]);

  const undo = useCallback(() => {
    cancelPendingBackgroundWork();
    const s = strokes.current.pop();
    if (s) {
      redo.current.push(s);
      redraw();
      syncNow();
      scheduleDraftSave();
    }
  }, [cancelPendingBackgroundWork, redraw, scheduleDraftSave, syncNow]);

  const redoFn = useCallback(() => {
    cancelPendingBackgroundWork();
    const s = redo.current.pop();
    if (s) {
      strokes.current.push(s);
      redraw();
      syncNow();
      scheduleDraftSave();
    }
  }, [cancelPendingBackgroundWork, redraw, scheduleDraftSave, syncNow]);

  const clear = useCallback(() => {
    if (!strokes.current.length || !confirm("Clear everything you wrote on this page?")) return;
    cancelPendingBackgroundWork();
    strokes.current = [];
    redo.current = [];
    redraw();
    syncNow();
    try {
      localStorage.removeItem(key);
    } catch {}
  }, [cancelPendingBackgroundWork, key, redraw, syncNow]);

  // Keyboard shortcut listener (Ctrl+Z / Cmd+Z)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redoFn() : undo();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [undo, redoFn]);

  async function makePdf() {
    flushDraftNow();
    const c = document.createElement("canvas");
    c.width = W * S;
    c.height = H * S;
    const g = c.getContext("2d")!;
    g.drawImage(base.current!, 0, 0);
    g.drawImage(ink.current!, 0, 0);
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
    return pdf;
  }

  const fname = `prescription-${patient.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.pdf`;

  async function download() {
    setBusy(true);
    try {
      (await makePdf()).save(fname);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setMsg("");
    try {
      const blob = (await makePdf()).output("blob");
      await onSave(new File([blob], fname, { type: "application/pdf" }), "A4 pad PDF");
      setMsg("Saved to this visit.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const tb = (on: boolean) =>
    `grid size-11 place-items-center rounded-xl border ${on ? "border-p-primary bg-p-primary text-white shadow-sm" : "border-p-border bg-white text-p-text hover:bg-p-surface"} disabled:opacity-40 transition-colors`;

  return (
    <div className="min-w-0">
      <div className="glass sticky top-[4.6rem] z-10 mb-3 flex flex-wrap items-center gap-1.5 sm:gap-2 p-2.5 sm:p-3 lg:top-3" role="toolbar" aria-label="Writing tools">
        <button
          className={tb(tool === "pen")}
          aria-pressed={tool === "pen"}
          aria-label="Pen"
          onClick={() => setTool("pen")}
        >
          <Pen size={18} />
        </button>
        <button className={tb(tool === "eraser")} aria-pressed={tool === "eraser"} aria-label="Eraser" onClick={() => setTool("eraser")}><Eraser size={18} /></button>
        <button className={tb(tool === "hand")} aria-pressed={tool === "hand"} aria-label="Scroll and zoom (no drawing)" onClick={() => setTool("hand")}><Hand size={18} /></button>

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
          {stylusOnly ? <ShieldCheck size={16} className="text-emerald-700 shrink-0" /> : <Touchpad size={16} className="shrink-0" />}
          <span className="sm:hidden">{stylusOnly ? "Stylus Only" : "Touch + Pen"}</span>
          <span className="hidden sm:inline">{stylusOnly ? "Stylus Locked (Palm Protected)" : "Stylus & Touch Active"}</span>
        </button>

        <span className="hidden sm:block mx-1 h-6 w-px bg-p-border" />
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
          <input type="range" min={1} max={8} value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Stroke width" className="w-16 sm:w-20 accent-p-primary" />
        </label>
        <span className="hidden sm:block mx-1 h-6 w-px bg-p-border" />
        <button className={tb(false)} aria-label="Undo" disabled={!n.u} onClick={undo}><Undo2 size={18} /></button>
        <button className={tb(false)} aria-label="Redo" disabled={!n.r} onClick={redoFn}><Redo2 size={18} /></button>
        <button className={tb(false)} aria-label="Clear page" disabled={!n.u} onClick={clear}><Trash2 size={18} /></button>
        <label className="flex min-h-10 sm:min-h-11 cursor-pointer items-center gap-1.5 px-1.5 sm:px-2 text-xs">
          <input type="checkbox" checked={letterhead} onChange={(e) => setLetterhead(e.target.checked)} className="rounded accent-p-primary" />
          Letterhead
        </label>
        <label className="flex min-h-10 sm:min-h-11 cursor-pointer items-center gap-1.5 px-1.5 sm:px-2 text-xs">
          <input type="checkbox" checked={ruled} onChange={(e) => setRuled(e.target.checked)} className="rounded accent-p-primary" />
          Lines
        </label>
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:ml-auto gap-2 pt-1 sm:pt-0">
          <button className="p-btn p-btn-ghost text-xs sm:text-sm" onClick={download} disabled={busy}><FileDown size={16} aria-hidden />PDF</button>
          <button className="p-btn text-xs sm:text-sm" onClick={save} disabled={busy}><Save size={16} aria-hidden />Save to visit</button>
        </div>
      </div>

      {/* Touch-friendly mode hint on phone/tablet */}
      {tool !== "hand" && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-p-border bg-white/80 px-3 py-2 text-xs text-p-muted lg:hidden">
          <span>Tap <strong>Hand</strong> icon whenever you want to scroll down on phone or tablet.</span>
          <button type="button" onClick={() => setTool("hand")} className="shrink-0 rounded-lg border border-p-border bg-p-mint px-2.5 py-1 font-semibold text-p-primary">
            Switch to Hand
          </button>
        </div>
      )}

      {msg && <p role="status" className="mb-3 text-sm text-p-muted">{msg}</p>}
      <div className="pad-scroll mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(22,75,53,.15)]" style={{ isolation: "isolate" }}>
        <div className="relative w-full select-none bg-white" style={{ aspectRatio: `${W} / ${H}`, WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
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
    </div>
  );
}
