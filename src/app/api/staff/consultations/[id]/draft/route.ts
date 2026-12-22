import { NextResponse } from "next/server";
import { apiSession } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { getVisitState, saveVisitStatePatch, type VisitPadDraft } from "@/lib/visit-state";
import type { RxSnapshot } from "@/lib/templates-repo";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await apiSession("consultation", "patients");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  const appointmentId = (await params).id;
  if (!dbConfigured()) return NextResponse.json({ ok: true, state: null });

  const { data: appt } = await db()
    .from("appointments")
    .select("patient_id")
    .eq("id", appointmentId)
    .maybeSingle();
  if (!appt?.patient_id) return NextResponse.json({ ok: false, error: "Visit not found." }, { status: 404 });

  const state = await getVisitState(appt.patient_id, appointmentId);
  return NextResponse.json({ ok: true, state });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await apiSession("consultation");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  const appointmentId = (await params).id;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Invalid draft payload." }, { status: 400 });
  }
  if (!dbConfigured()) return NextResponse.json({ ok: true, local: true });

  const { data: appt } = await db()
    .from("appointments")
    .select("patient_id")
    .eq("id", appointmentId)
    .maybeSingle();
  if (!appt?.patient_id) return NextResponse.json({ ok: false, error: "Visit not found." }, { status: 404 });

  const patch: {
    rxSnapshot?: RxSnapshot | null;
    dischargeSnapshot?: RxSnapshot | null;
    padDraft?: VisitPadDraft | null;
  } = {};

  if ("rxSnapshot" in body) patch.rxSnapshot = body.rxSnapshot ?? null;
  if ("dischargeSnapshot" in body) patch.dischargeSnapshot = body.dischargeSnapshot ?? null;
  if ("padDraft" in body) patch.padDraft = body.padDraft ?? null;

  await saveVisitStatePatch(appt.patient_id, appointmentId, patch);
  return NextResponse.json({ ok: true });
}
