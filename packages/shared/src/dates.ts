// India has one timezone (IST, UTC+5:30, no daylight saving), so a fixed
// offset is exact. Servers usually run in UTC; these helpers keep "today" and
// "financial year" correct for the shop, not for the server.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Indian financial year (April–March) for a date: 2 Dec 2026 -> "2026-27", 15 Mar 2027 -> "2026-27". */
export function financialYear(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1; // month 3 = April
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Midnight IST of the given day, as a real instant. */
export function startOfDayIST(date: Date = new Date()): Date {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
}
