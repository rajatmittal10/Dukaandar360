// All money is stored as INTEGER PAISE (₹1 = 100 paise).
// Floats cannot represent 0.1 exactly: 0.1 + 0.2 = 0.30000000000000004.
// Integers are exact, so totals never drift by a paisa.

export type Paise = number;

/** "199.50" or 199.5 -> 19950 */
export function toPaise(rupees: number | string): Paise {
  const n = typeof rupees === 'string' ? Number(rupees) : rupees;
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${rupees}`);
  return Math.round(n * 100);
}

/** 19950 -> 199.5 (only for display / form inputs) */
export function toRupees(paise: Paise): number {
  return paise / 100;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234550 -> "₹12,345.50" (Indian digit grouping) */
export function formatINR(paise: Paise): string {
  return inr.format(paise / 100);
}

const qtyFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

/** 1.5 -> "1.5", 1250 -> "1,250" */
export function formatQty(qty: number): string {
  return qtyFormat.format(qty);
}
