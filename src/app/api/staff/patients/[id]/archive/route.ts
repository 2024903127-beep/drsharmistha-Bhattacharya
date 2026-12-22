import { NextResponse } from "next/server";
import { apiSession } from "@/lib/session";
import { setVisitArchived } from "@/lib/visit-state";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await apiSession("consultation", "patients");
  if (!s) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  const patientId = (await params).id;
  const body = await req.json().catch(() => null);
  const appointmentId = typeof body?.appointmentId === "string" ? body.appointmentId.trim() : "";
  const archived = Boolean(body?.archived);
  if (!appointmentId) {
    return NextResponse.json({ ok: false, error: "Missing appointmentId." }, { status: 400 });
  }
  const ids = await setVisitArchived(patientId, appointmentId, archived);
  return NextResponse.json({ ok: true, archivedIds: ids });
}
