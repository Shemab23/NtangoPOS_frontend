// Kigali-time helpers. Every timestamp shown in the UI is formatted in
// Africa/Kigali so server and browser render the same text (no hydration drift).

export const KIGALI_TZ = "Africa/Kigali";

function parts(iso: string | Date, options: Intl.DateTimeFormatOptions) {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: KIGALI_TZ,
    ...options,
  });
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return out;
}

/** Calendar day in Kigali as YYYY-MM-DD. */
export function kigaliDay(iso: string | Date): string {
  const p = parts(iso, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${p.year}-${p.month}-${p.day}`;
}

export function kigaliToday(): string {
  return kigaliDay(new Date());
}

/** "30 Dec 2026" */
export function formatDate(iso: string | Date): string {
  const p = parts(iso, { day: "2-digit", month: "short", year: "numeric" });
  return `${p.day} ${p.month} ${p.year}`;
}

/** "14:05" (24-hour) */
export function formatTime(iso: string | Date): string {
  const p = parts(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.hour}:${p.minute}`;
}

/** "30 Dec 2026, 14:05" */
export function formatDateTime(iso: string | Date): string {
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

/** ISO timestamp for a wall-clock time on a Kigali calendar day (Rwanda is UTC+2). */
export function kigaliIso(day: string, time: string): string {
  const [h = "00", m = "00"] = time.split(":");
  const hh = h.padStart(2, "0");
  const mm = m.padStart(2, "0");
  return `${day}T${hh}:${mm}:00+02:00`;
}

/** Add days to a YYYY-MM-DD day string. */
export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** List of YYYY-MM-DD days ending at `end` (inclusive), oldest first. */
export function lastDays(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftDay(end, i - (count - 1)));
}
