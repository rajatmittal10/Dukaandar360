// Bill maths, shared by the React screen (live preview) and the API (what gets saved).
// One function = the preview can never show a different total from the saved bill.

export interface LineAmounts {
  taxable: number; // paise, before GST
  tax: number; // paise
  total: number; // paise, taxable + tax
}

/** quantity × unit price, then GST on top. Rounded to whole paise at each step. */
export function calcLine(quantity: number, unitPrice: number, gstRateBp: number): LineAmounts {
  const taxable = Math.round(quantity * unitPrice);
  const tax = Math.round((taxable * gstRateBp) / 10_000);
  return { taxable, tax, total: taxable + tax };
}

export interface BillTotals {
  subtotal: number;
  taxTotal: number;
  adjustment: number;
  total: number;
}

export function calcBill(lines: LineAmounts[], adjustment = 0): BillTotals {
  const subtotal = lines.reduce((s, l) => s + l.taxable, 0);
  const taxTotal = lines.reduce((s, l) => s + l.tax, 0);
  return { subtotal, taxTotal, adjustment, total: subtotal + taxTotal + adjustment };
}

/**
 * Weighted average cost after buying more stock.
 * Have 10 @ ₹20, buy 10 @ ₹30  ->  new cost ₹25.
 * If old stock is zero or negative, the old cost no longer matters: use the new price.
 */
export function weightedAverageCost(oldQty: number, oldCost: number, addQty: number, addCost: number): number {
  const base = Math.max(0, oldQty);
  if (base === 0) return addCost;
  return Math.round((base * oldCost + addQty * addCost) / (base + addQty));
}

/**
 * Average cost after part of an earlier purchase is taken back out (a return,
 * a cancel) and, for an edit, put back in at the corrected rate.
 *   value now = stock × average cost
 *   new value = value − removed × its rate + added × its rate
 *   new cost  = new value ÷ new stock
 * If nothing is left on the shelf, the old cost is kept (or the new rate on an edit).
 */
export function reviseAverageCost(
  stock: number,
  avgCost: number,
  removeQty: number,
  removeCost: number,
  addQty = 0,
  addCost = 0,
): number {
  const newStock = stock - removeQty + addQty;
  if (newStock <= 0) return addQty > 0 ? addCost : avgCost;
  const value = Math.max(0, stock) * avgCost - removeQty * removeCost + addQty * addCost;
  return Math.max(0, Math.round(value / newStock));
}

// ───────────── Sales (GST-INCLUSIVE prices) ─────────────
// In Indian retail the shelf price already includes GST. The bill must still
// show how much of it is tax:  taxable = price × 100 / (100 + rate).

export function splitInclusive(totalWithGst: number, gstRateBp: number): { taxable: number; tax: number } {
  const taxable = Math.round((totalWithGst * 10_000) / (10_000 + gstRateBp));
  return { taxable, tax: totalWithGst - taxable };
}

/**
 * Splits `amount` across `weights` in proportion, in whole paise, with no paisa
 * lost: floor every share, then give the leftover paise to the largest remainders.
 * (₹10 discount over three equal items -> 334 + 333 + 333.)
 */
export function allocateProportionally(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (amount === 0 || sum === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / sum);
  const shares = raw.map(Math.floor);
  let left = amount - shares.reduce((s, v) => s + v, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (left <= 0) break;
    shares[i]! += 1;
    left -= 1;
  }
  return shares;
}

export interface SaleLineInput {
  quantity: number;
  unitPrice: number; // paise, GST included
  gstRate: number; // basis points
}

export interface SaleLineAmounts {
  gross: number; // quantity × price
  discount: number; // this line's share of the bill discount
  total: number; // gross - discount (what the customer pays for this line)
  taxable: number;
  tax: number;
}

export interface InvoiceTotals {
  lines: SaleLineAmounts[];
  subtotal: number; // sum of gross
  discount: number;
  taxTotal: number;
  roundOff: number; // to the nearest rupee
  total: number;
}

/**
 * Full bill maths. A bill-level discount is spread across lines in proportion
 * to their value BEFORE GST is worked out, because GST is charged on the price
 * actually paid. Then the total is rounded to the nearest rupee, as on most
 * Indian bills; the difference is shown as "Round off".
 */
export function calcInvoice(items: SaleLineInput[], discount: number): InvoiceTotals {
  const gross = items.map((l) => Math.round(l.quantity * l.unitPrice));
  const subtotal = gross.reduce((s, g) => s + g, 0);
  const appliedDiscount = Math.min(Math.max(0, discount), subtotal);
  const shares = allocateProportionally(appliedDiscount, gross);

  const lines = items.map((l, i) => {
    const total = gross[i]! - shares[i]!;
    return { gross: gross[i]!, discount: shares[i]!, total, ...splitInclusive(total, l.gstRate) };
  });

  const beforeRound = subtotal - appliedDiscount;
  const total = Math.round(beforeRound / 100) * 100;
  return {
    lines,
    subtotal,
    discount: appliedDiscount,
    taxTotal: lines.reduce((s, l) => s + l.tax, 0),
    roundOff: total - beforeRound,
    total,
  };
}
