import "server-only";
import { getFile, putFile, r2Configured } from "./integrations/r2";
import type { RxSnapshot } from "./templates-repo";

export type VisitPadStroke = {
  tool: "pen" | "eraser";
  color: string;
  size: number;
  pts: { x: number; y: number; p: number }[];
};

export type VisitPadDraft = {
  version: 2;
  activeIdx: number;
  pages: {
    id: string;
    strokes: VisitPadStroke[];
    letterhead: boolean;
    ruled: boolean;
    createdAt: number;
  }[];
  updatedAt?: string;
};

export type VisitState = {
  appointmentId: string;
  rxSnapshot?: RxSnapshot | null;
  dischargeSnapshot?: RxSnapshot | null;
  padDraft?: VisitPadDraft | null;
  updatedAt?: string;
};

const visitKey = (patientId: string, appointmentId: string) =>
  `patients/${patientId}/visits/${appointmentId}/state.json`;

async function readJson<T>(key: string): Promise<T | null> {
  if (!r2Configured() && process.env.NODE_ENV === "production") return null;
  try {
    const stream = await getFile(key);
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function writeJson(key: string, payload: unknown): Promise<void> {
  if (!r2Configured() && process.env.NODE_ENV === "production") return;
  await putFile(key, Buffer.from(JSON.stringify(payload), "utf8"), "application/json");
}

export async function getVisitState(patientId: string, appointmentId: string): Promise<VisitState | null> {
  if (!patientId || !appointmentId) return null;
  return readJson<VisitState>(visitKey(patientId, appointmentId));
}

export async function saveVisitStatePatch(
  patientId: string,
  appointmentId: string,
  patch: Partial<Omit<VisitState, "appointmentId" | "updatedAt">>,
): Promise<VisitState> {
  const existing = (await getVisitState(patientId, appointmentId)) ?? { appointmentId };
  const next: VisitState = {
    ...existing,
    ...patch,
    appointmentId,
    updatedAt: new Date().toISOString(),
  };
  await writeJson(visitKey(patientId, appointmentId), next);
  return next;
}

// Per-patient archived/hidden visit IDs so doctors can neatly hide older visits from the main view
const archiveKey = (patientId: string) => `patients/${patientId}/archived-visits.json`;

export async function getArchivedVisitIds(patientId: string): Promise<string[]> {
  if (!patientId) return [];
  const data = await readJson<{ ids?: string[] }>(archiveKey(patientId));
  return Array.isArray(data?.ids) ? data.ids.filter((x) => typeof x === "string") : [];
}

export async function setVisitArchived(
  patientId: string,
  appointmentId: string,
  archived: boolean,
): Promise<string[]> {
  const cur = new Set(await getArchivedVisitIds(patientId));
  if (archived) cur.add(appointmentId);
  else cur.delete(appointmentId);
  const ids = Array.from(cur);
  await writeJson(archiveKey(patientId), { ids, updatedAt: new Date().toISOString() });
  return ids;
}
