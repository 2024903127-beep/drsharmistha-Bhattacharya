// Google Calendar + Meet using the clinic account's OAuth refresh token (get it once with scripts/google-auth.mjs).
const env = (k: string) => process.env[k]?.trim() ?? "";
const calendarId = () => env("GOOGLE_CALENDAR_ID") || "primary";

export const googleConfigured = () => Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET") && env("GOOGLE_REFRESH_TOKEN"));
const cal = () => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId())}`;
let cached: { token: string; exp: number } | null = null;

async function token() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      refresh_token: env("GOOGLE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = j.error ? `${j.error}` : String(r.status);
    const desc = j.error_description ? `: ${j.error_description}` : "";
    const hint = j.error === "invalid_grant"
      ? " (refresh token expired/revoked — publish OAuth app to Production in Google Cloud, re-run scripts/google-auth.mjs, and update GOOGLE_REFRESH_TOKEN in Vercel)"
      : "";
    throw new Error(`Google auth failed [${code}]${desc}${hint}`);
  }
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}
const call = async (url: string, init: RequestInit = {}) => {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...init.headers } });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google Calendar error ${r.status}: ${j?.error?.message ?? ""}`);
  return j;
};
const when = (d: Date) => ({ dateTime: d.toISOString(), timeZone: "Asia/Kolkata" });

export async function createMeetEvent(o: {
  summary: string;
  description: string;
  start: Date;
  end: Date;
  attendeeEmail?: string;
  requestId: string;
  includeMeet?: boolean;
}) {
  const includeMeet = o.includeMeet !== false;
  const params = new URLSearchParams({
    sendUpdates: o.attendeeEmail ? "all" : "none",
    ...(includeMeet ? { conferenceDataVersion: "1" } : {}),
  });
  const j = await call(`${cal()}/events?${params.toString()}`, {
    method: "POST",
    body: JSON.stringify({
      summary: o.summary,
      description: o.description,
      start: when(o.start),
      end: when(o.end),
      attendees: o.attendeeEmail ? [{ email: o.attendeeEmail }] : undefined,
      ...(includeMeet
        ? { conferenceData: { createRequest: { requestId: o.requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } } }
        : {}),
    }),
  });
  const entryUri = Array.isArray(j.conferenceData?.entryPoints)
    ? (j.conferenceData.entryPoints.find((e: { entryPointType?: string; uri?: string }) => e.entryPointType === "video")?.uri ?? "")
    : "";
  return { eventId: j.id as string, meetLink: includeMeet ? (((j.hangoutLink || entryUri) ?? "") as string) : "" };
}
export const moveEvent = (id: string, start: Date, end: Date) => call(`${cal()}/events/${id}?sendUpdates=all`, { method: "PATCH", body: JSON.stringify({ start: when(start), end: when(end) }) });
export const deleteEvent = (id: string) => call(`${cal()}/events/${id}?sendUpdates=all`, { method: "DELETE" });
export async function freeBusy(start: Date, end: Date) {
  const j = await call("https://www.googleapis.com/calendar/v3/freeBusy", { method: "POST", body: JSON.stringify({ timeMin: start.toISOString(), timeMax: end.toISOString(), items: [{ id: calendarId() }] }) });
  return (Object.values(j.calendars ?? {})[0] as { busy?: { start: string; end: string }[] })?.busy ?? [];
}
