import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { apiSession } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { getDocumentBytes, upsertVisitDocument } from "@/lib/documents";
import { audit } from "@/lib/audit";

type DocMeta = {
  id: string;
  patient_id: string;
  appointment_id: string | null;
  kind: string;
  filename: string;
  mime: string;
  storage_key: string;
  created_at: string;
};

// Preferred clinical ordering when combining all visit sheets into 1 patient PDF
function clinicalOrderRank(d: DocMeta): number {
  const fn = d.filename.toLowerCase();
  if (fn.startsWith("prescription-typed-")) return 1;
  if (fn.startsWith("discharge-summary-")) return 2;
  if (d.kind === "prescription_pad") return 3;
  if (d.kind === "prescription_photo") return 4;
  if (d.kind === "report") return 5;
  return 6;
}

const isCombinedFile = (filename: string) => /^visit-combined-/i.test(filename);

/**
 * When combining automatically without an explicit docIds list, pick the newest
 * saved document of each distinct part type so earlier drafts (e.g. an old 1-page pad save)
 * are never duplicated inside the final patient PDF.
 */
function selectLatestParts(docs: DocMeta[]): DocMeta[] {
  const eligible = docs
    .filter((d) => d.kind !== "invoice" && !isCombinedFile(d.filename))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const picked: DocMeta[] = [];
  const seenSingleton = new Set<string>();

  for (const d of eligible) {
    const fn = d.filename.toLowerCase();
    if (fn.startsWith("prescription-typed-")) {
      if (seenSingleton.has("typed")) continue;
      seenSingleton.add("typed");
    } else if (fn.startsWith("discharge-summary-")) {
      if (seenSingleton.has("discharge")) continue;
      seenSingleton.add("discharge");
    } else if (d.kind === "prescription_pad") {
      if (seenSingleton.has("pad")) continue;
      seenSingleton.add("pad");
    }
    picked.push(d);
  }

  return picked.sort((a, b) => clinicalOrderRank(a) - clinicalOrderRank(b));
}

export async function POST(req: Request) {
  const s = await apiSession("consultation", "patients");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  if (!dbConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const appointmentId = typeof body?.appointmentId === "string" ? body.appointmentId.trim() : "";
  const explicitIds = Array.isArray(body?.docIds)
    ? body.docIds.filter((x: unknown): x is string => typeof x === "string" && x.length > 0)
    : null;

  if (!appointmentId) {
    return NextResponse.json({ ok: false, error: "Missing appointmentId." }, { status: 400 });
  }

  const { data: appt } = await db()
    .from("appointments")
    .select("id,patient_id,patients(full_name)")
    .eq("id", appointmentId)
    .maybeSingle();

  if (!appt?.patient_id) {
    return NextResponse.json({ ok: false, error: "Visit not found." }, { status: 404 });
  }

  const { data: allRows } = await db()
    .from("documents")
    .select("id,patient_id,appointment_id,kind,filename,mime,storage_key,created_at")
    .eq("appointment_id", appointmentId)
    .order("created_at", { ascending: false });

  const allDocs = (allRows ?? []) as DocMeta[];
  const chosen = explicitIds?.length
    ? allDocs
        .filter((d) => explicitIds.includes(d.id) && d.kind !== "invoice" && !isCombinedFile(d.filename))
        .sort((a, b) => clinicalOrderRank(a) - clinicalOrderRank(b))
    : selectLatestParts(allDocs);

  if (chosen.length === 0) {
    return NextResponse.json({ ok: false, error: "No documents available to combine for this visit." }, { status: 400 });
  }

  // Merge all selected PDFs & images cleanly into one A4-friendly PDF
  const merged = await PDFDocument.create();
  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 24;

  let includedCount = 0;

  for (const doc of chosen) {
    const bytes = await getDocumentBytes(doc.storage_key).catch(() => null);
    if (!bytes || bytes.length === 0) continue;

    if (doc.mime === "application/pdf" || /\.pdf$/i.test(doc.filename)) {
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
      includedCount++;
    } else if (/^image\/(jpeg|jpg)$/i.test(doc.mime) || /\.(jpe?g)$/i.test(doc.filename)) {
      const img = await merged.embedJpg(bytes);
      const scale = Math.min((A4_W - MARGIN * 2) / img.width, (A4_H - MARGIN * 2) / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      const page = merged.addPage([A4_W, A4_H]);
      page.drawImage(img, { x: (A4_W - w) / 2, y: (A4_H - h) / 2, width: w, height: h });
      includedCount++;
    } else if (/^image\/png$/i.test(doc.mime) || /\.png$/i.test(doc.filename)) {
      const img = await merged.embedPng(bytes);
      const scale = Math.min((A4_W - MARGIN * 2) / img.width, (A4_H - MARGIN * 2) / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      const page = merged.addPage([A4_W, A4_H]);
      page.drawImage(img, { x: (A4_W - w) / 2, y: (A4_H - h) / 2, width: w, height: h });
      includedCount++;
    }
  }

  const pageCount = merged.getPageCount();
  if (pageCount === 0 || includedCount === 0) {
    return NextResponse.json(
      { ok: false, error: "Could not read any PDF or JPG/PNG images to merge." },
      { status: 400 },
    );
  }

  const mergedBytes = Buffer.from(await merged.save());
  const rawPatient = Array.isArray(appt.patients)
    ? (appt.patients[0] as { full_name?: string } | undefined)?.full_name
    : (appt.patients as { full_name?: string } | null)?.full_name;
  const slug = (rawPatient || "patient")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const day = new Date().toISOString().slice(0, 10);
  const filename = `visit-combined-${slug}-${day}-${pageCount}${pageCount === 1 ? "page" : "pages"}.pdf`;

  const saved = await upsertVisitDocument({
    patientId: appt.patient_id,
    appointmentId,
    slot: "combined",
    kind: "prescription_typed",
    filename,
    mime: "application/pdf",
    bytes: mergedBytes,
    createdBy: s.uid,
  });

  if (!body?.auto) {
    await audit(s, "combined_visit_pdf", "document", saved.id, {
      appointmentId,
      pageCount,
      sourceCount: includedCount,
      sourceIds: chosen.map((c) => c.id),
    });
  }

  return NextResponse.json({
    ok: true,
    id: saved.id,
    filename: saved.filename,
    kind: saved.kind,
    pageCount,
    sourceCount: includedCount,
  });
}
