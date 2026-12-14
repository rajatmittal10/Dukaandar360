import type { DateRange } from '@ims/shared';

// Quick period choices. Dates are worked out on the user's own calendar (India).

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const PRESETS = ['today', 'yesterday', 'week', 'month', 'lastMonth', 'fy'] as const;
export type Preset = (typeof PRESETS)[number] | 'custom';

export function rangeFor(preset: Exclude<Preset, 'custom'>, now = new Date()): DateRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = iso(now);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const d = new Date(y, m, now.getDate() - 1);
      return { from: iso(d), to: iso(d) };
    }
    case 'week': {
      const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7)); // weeks start on Monday
      return { from: iso(monday), to: today };
    }
    case 'month':
      return { from: iso(new Date(y, m, 1)), to: today };
    case 'lastMonth':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'fy': {
      const startYear = m >= 3 ? y : y - 1; // Indian financial year starts 1 April
      return { from: iso(new Date(startYear, 3, 1)), to: today };
    }
  }
}
