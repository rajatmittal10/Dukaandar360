import type { SalarySummary } from '@ims/shared';
import { daysOfMonth, weekdayOf } from './staff.dates';

// The salary rule, in one place (decided with the shop owner):
//   per-day pay   = monthly salary ÷ days in that month
//   payable days  = days employed that month − absent days (a half day counts as ½)
//   weekly off    = paid (never counts as absent)
//   not marked    = counted as present (shown separately so the owner can check)
//   net to pay    = per-day pay × payable days − advances not yet deducted
//   advances are deducted oldest first, only while the salary covers them;
//   any left over carries to next month (never silently written off)

interface Input {
  employeeId: string;
  month: string; // "2026-12"
  monthlySalary: number;
  dailyHours: number;
  weeklyOff: number | null;
  joinedOn: string; // "2026-11-15"
  today: string;
  attendance: { date: string; status: 'PRESENT' | 'HALF_DAY' | 'ABSENT'; hours: number | null }[];
  /** Advances not yet deducted, oldest first. */
  outstandingAdvances: { id: string; amount: number }[];
}

export function computeSalary(i: Input): Omit<SalarySummary, 'paid'> {
  const byDate = new Map(i.attendance.map((a) => [a.date, a]));
  const days = daysOfMonth(i.month);

  let eligibleDays = 0;
  let presentDays = 0;
  let halfDays = 0;
  let absent = 0;
  let weeklyOffDays = 0;
  let notMarkedDays = 0;
  let fullHourDays = 0;
  let totalHours = 0;

  for (const day of days) {
    if (day < i.joinedOn) continue; // not employed yet
    eligibleDays++;
    const a = byDate.get(day);
    if (a?.hours != null) {
      totalHours += a.hours;
      if (a.hours >= i.dailyHours) fullHourDays++;
    }
    if (i.weeklyOff !== null && weekdayOf(day) === i.weeklyOff) {
      weeklyOffDays++; // paid holiday, whatever was marked
      continue;
    }
    if (!a) {
      if (day <= i.today) notMarkedDays++;
      continue; // counted as present
    }
    if (a.status === 'PRESENT') presentDays++;
    else if (a.status === 'HALF_DAY') halfDays++;
    else absent++;
  }

  const absentDays = absent + halfDays / 2;
  const payableDays = Math.max(0, eligibleDays - absentDays);
  const gross = Math.round((i.monthlySalary * payableDays) / days.length);
  const deductIds = advancesToDeduct(i.outstandingAdvances, gross);
  const advances = i.outstandingAdvances.filter((a) => deductIds.includes(a.id)).reduce((t, a) => t + a.amount, 0);

  return {
    employeeId: i.employeeId,
    month: i.month,
    monthlySalary: i.monthlySalary,
    daysInMonth: days.length,
    eligibleDays,
    presentDays,
    halfDays,
    absentDays,
    weeklyOffDays,
    notMarkedDays,
    fullHourDays,
    totalHours: Math.round(totalHours * 10) / 10,
    gross,
    advances,
    net: gross - advances,
  };
}

/** Oldest first, whole advances only, while their total stays within the salary. */
export function advancesToDeduct(advances: { id: string; amount: number }[], gross: number): string[] {
  const ids: string[] = [];
  let total = 0;
  for (const a of advances) {
    if (total + a.amount > gross) break;
    total += a.amount;
    ids.push(a.id);
  }
  return ids;
}
