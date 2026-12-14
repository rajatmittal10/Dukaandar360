import { badRequest } from './errors';

/**
 * "2026-12-03" (from a date picker) -> Date at midnight India time.
 * Without the +05:30, "2026-12-03" would mean midnight UTC = 5:30 AM in India,
 * and bills entered late at night could land on the wrong day in reports.
 */
export function parseBillDate(iso: string): Date {
  const d = new Date(`${iso}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) throw badRequest('Invalid date');
  if (d.getTime() > Date.now() + 24 * 60 * 60 * 1000) throw badRequest('Date cannot be in the future');
  return d;
}
