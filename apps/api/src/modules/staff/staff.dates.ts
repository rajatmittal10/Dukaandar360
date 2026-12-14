// Date helpers for attendance. India has one timezone (IST = UTC+5:30), so a
// fixed offset is exact. Attendance days are stored as plain dates (no time).

const IST_MS = 5.5 * 60 * 60 * 1000;

/** "2026-12-04" -> Date for a Postgres DATE column. */
export const dateOnly = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** Postgres DATE -> "2026-12-04". */
export const isoOf = (d: Date) => d.toISOString().slice(0, 10);
/** Today in India as "2026-12-04". */
export const todayIST = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (iso: string) => dateOnly(iso).getUTCDay();

/** "09:05" on "2026-12-04", India time -> the real instant. */
export const instantAt = (iso: string, hhmm: string) => new Date(`${iso}T${hhmm}:00+05:30`);
/** Instant -> "09:05" India time. */
export const hhmmIST = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(11, 16);

/** All days of "2026-12" as ISO strings. */
export function daysOfMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export const monthOf = (iso: string) => iso.slice(0, 7);
