// Pass 1: Monday to Saturday (closed Sunday):
//   - Hourly (60-min) slots from 10:00 to 19:00 (10:00 AM – 8:00 PM)
//   - Half-hourly (30-min) slots from 20:00 to 21:30 (8:00 PM – 10:00 PM)
// Pass 2: subtract booked slots (Supabase) and busy times (Google Calendar free/busy).
export function slotsFor(dateStr: string): string[] {
  const dow = new Date(`${dateStr}T12:00:00+05:30`).getUTCDay();
  if (Number.isNaN(dow) || dow === 0) return [];
  const hourly = Array.from({ length: 10 }, (_, i) => `${String(10 + i).padStart(2, "0")}:00`); // 10:00 – 19:00
  const evening = ["20:00", "20:30", "21:00", "21:30"]; // 30-min slots, closes at 22:00
  return [...hourly, ...evening];
}

/** Duration of a consultation slot in milliseconds (30 min from 8:00 PM onward, 60 min earlier). */
export function slotDurationMs(time: string): number {
  const hour = Number(time.split(":")[0]);
  return hour >= 20 ? 30 * 60_000 : 60 * 60_000;
}
