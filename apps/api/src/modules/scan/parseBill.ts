import { GST_RATES } from '@ims/shared';

// ─────────────────────────────────────────────────────────────────────────────
// Turns the text read from a supplier's bill into purchase lines.
// Pure functions only (no database, no OCR), so it is easy to test.
//
// Bills differ a lot, so this looks for patterns that almost every bill shares:
//  • an item line ends with numbers, and two of them multiply to a third:
//    quantity × rate = amount. That check filters out addresses, phone numbers
//    and totals, which never fit it.
//  • the bill number follows "Invoice No" / "Bill No", the date looks like a date,
//    the total sits on a "Grand total" / "Net amount" / "Total" line.
// Everything found is only a suggestion: the user checks it before saving.
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedLine {
  text: string;
  name: string;
  quantity: number | null;
  unitCost: number | null; // paise, before GST
  gstRate: number | null; // basis points
}

export interface ParsedBill {
  supplierName: string | null;
  billNumber: string | null;
  billDate: string | null; // YYYY-MM-DD
  total: number | null; // paise
  lines: ParsedLine[];
}

// ── Tokens ──

type Token = { raw: string; kind: 'num'; value: number } | { raw: string; kind: 'pct'; value: number } | { raw: string; kind: 'unit' } | { raw: string; kind: 'word' };

const UNIT_RE =
  /^(pcs?|pieces?|nos?|no\.?|kgs?|kg\.|g|gms?|grams?|ltrs?|litres?|liters?|l|ml|box(es)?|pkts?|packets?|pack|dz|doz|dozens?|mtrs?|meters?|metres?|m|ft|pairs?|prs|sets?|rolls?|bags?|btls?|bottles?|strips?|tabs?|tablets?|units?|qty|x|@|\*|-|–|\||:|=)$/i;

/** OCR often reads 0 as O and 1 as l or I inside numbers: fix that only in number-like tokens. */
function fixDigits(s: string) {
  return /\d/.test(s) && /^[\dOoIl|,.%]+$/.test(s) ? s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1') : s;
}

function toToken(raw: string): Token {
  // Strip currency marks and the trailing "/-" Indian bills often print after amounts.
  const s = fixDigits(raw.replace(/^(₹|rs\.?|inr)/i, '').replace(/\/-$/, '').replace(/[,;]$/, ''));
  const pct = s.match(/^(\d{1,2}(?:\.\d{1,2})?)%$/);
  if (pct) return { raw, kind: 'pct', value: Number(pct[1]) };
  // 1,23,456.00 (Indian grouping), 123456.00, 12.5, 3
  if (/^\d{1,3}(,\d{2,3})+(\.\d{1,3})?$/.test(s) || /^\d+(\.\d{1,3})?$/.test(s)) {
    return { raw, kind: 'num', value: Number(s.replace(/,/g, '')) };
  }
  if (UNIT_RE.test(s)) return { raw, kind: 'unit' };
  return { raw, kind: 'word' };
}

const isHsnLike = (t: Token) => t.kind === 'num' && Number.isInteger(t.value) && /^\d{4}(\d{2}){0,2}$/.test(t.raw.replace(/[^\d]/g, ''));
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b * 0.015);
const paise = (rupees: number) => Math.round(rupees * 100);

/** A GST% printed on the line (or CGST% + SGST%), if it is a rate the app knows. */
function gstFrom(pcts: number[]): number | null {
  const allowed = new Set<number>(GST_RATES);
  const bp = (p: number) => Math.round(p * 100);
  // "9% 9%" = CGST + SGST = 18%
  for (let i = 0; i + 1 < pcts.length; i++) if (pcts[i] === pcts[i + 1] && allowed.has(bp(pcts[i]! * 2))) return bp(pcts[i]! * 2);
  for (const p of pcts) if (allowed.has(bp(p)) && p > 0) return bp(p);
  return null;
}

// Lines that are clearly not items, judged by the words BEFORE the numbers.
const SUMMARY_RE =
  /\b(sub\s*-?\s*total|grand\s*total|total|net\s*(amount|payable|amt)|amount|rupees|round(ed)?\s*-?\s*off|r\/off|discount|cgst|sgst|igst|utgst|gst|gstin|tax|taxable|balance|paid|received|invoice|bill|date|dated|phone|ph|mob|mobile|tel|email|e-mail|ifsc|a\/c|upi|pin|pincode|terms|signature|authori[sz]ed|weight|freight|cartage|packing\s*charges)\b/i;

/** Reads one line as an item, or returns null if it does not look like one. */
export function parseItemLine(text: string): ParsedLine | null {
  const tokens = text.trim().split(/\s+/).filter(Boolean).map(toToken);
  // The numbers (and units, %) at the END of the line; the words before them are the name.
  let start = tokens.length;
  while (start > 0 && tokens[start - 1]!.kind !== 'word') start--;
  // Unit-like words BEFORE the first number are part of the name ("Biscuit Pack 10 …", "Tea Box 3 …").
  while (start < tokens.length && tokens[start]!.kind === 'unit' && /\p{L}/u.test(tokens[start]!.raw)) start++;
  if (start === 0 || start === tokens.length) return null;

  const tail = tokens.slice(start);
  const nums = tail.map((t, i) => ({ t, i })).filter((x) => x.t.kind === 'num') as { t: Extract<Token, { kind: 'num' }>; i: number }[];
  if (nums.length < 2) return null;

  // Name: the words, without a leading serial number ("1", "2.", "3)").
  const nameTokens = tokens.slice(0, start).map((t) => t.raw);
  if (/^\d{1,3}[.)]?$/.test(nameTokens[0] ?? '')) nameTokens.shift();
  let name = nameTokens.join(' ').replace(/^[^\p{L}\d]+|[^\p{L}\d)]+$/gu, '').trim();
  const letters = (name.match(/\p{L}/gu) ?? []).length;
  if (letters < 3 || name.includes(':') || SUMMARY_RE.test(name)) return null;

  // Find quantity × rate = amount among the numbers, preferring the right-most amount.
  let found: { qi: number; ri: number; ai: number } | null = null;
  search: for (let k = nums.length - 1; k >= 2; k--) {
    for (let j = k - 1; j >= 1; j--) {
      for (let i = j - 1; i >= 0; i--) {
        if (nums[i]!.t.value > 0 && nums[j]!.t.value > 0 && close(nums[i]!.t.value * nums[j]!.t.value, nums[k]!.t.value)) {
          found = { qi: i, ri: j, ai: k };
          break search;
        }
      }
    }
  }

  const pcts = tail.filter((t) => t.kind === 'pct').map((t) => t.value);
  const gstRate = gstFrom(pcts);

  if (found) {
    let q = nums[found.qi]!.t.value;
    let r = nums[found.ri]!.t.value;
    // Many bills print Qty before Rate, others Rate before Qty. A price is printed with paise
    // ("320.00"), a count usually is not ("4"): if only the first looks like a price, swap.
    const looksLikePrice = (t: Token) => /\.\d{2}\b/.test(t.raw);
    if (looksLikePrice(nums[found.qi]!.t) && !looksLikePrice(nums[found.ri]!.t)) [q, r] = [r, q];
    // Words or numbers between the name and the quantity (e.g. "5 kg" in "Rice 5 kg") belong to the name,
    // except an HSN code.
    const extra = tail
      .slice(0, nums[found.qi]!.i)
      .filter((t) => (t.kind === 'num' && !isHsnLike(t)) || (t.kind === 'unit' && /\p{L}/u.test(t.raw)))
      .map((t) => t.raw);
    if (extra.length && extra.some((x) => /\d/.test(x))) name = `${name} ${extra.join(' ')}`;
    return { text: text.trim(), name: name.slice(0, 120), quantity: q, unitCost: paise(r), gstRate };
  }

  // No product found: accept "name  qty  amount" only (2 numbers, a whole-number quantity).
  if (nums.length === 2) {
    const [q, a] = [nums[0]!.t.value, nums[1]!.t.value];
    if (Number.isInteger(q) && q > 0 && q <= 10_000 && a >= q && !isHsnLike(nums[0]!.t)) {
      return { text: text.trim(), name: name.slice(0, 120), quantity: q, unitCost: paise(a / q), gstRate };
    }
  }
  return null;
}

// ── Header and total ──

const NOT_A_NAME_RE =
  /(tax\s*invoice|invoice|bill\s*of\s*supply|cash\s*memo|credit\s*memo|estimate|quotation|challan|gstin|gst\s*no|phone|mob|tel|e-?mail|www\.|@|original|duplicate|triplicate|copy|receipt|date|bill\s*no|state|address|^to\b|buyer|customer|bill\s*to|ship\s*to|subject)/i;

function findSupplier(lines: string[]): string | null {
  for (const line of lines.slice(0, 8)) {
    const s = line.replace(/^m\/s\.?\s*/i, '').replace(/^[^\p{L}\d]+|[^\p{L}\d).]+$/gu, '').trim();
    const letters = (s.match(/\p{L}/gu) ?? []).length;
    if (letters < 3 || letters / s.length < 0.5 || NOT_A_NAME_RE.test(s)) continue;
    return s.slice(0, 80);
  }
  return null;
}

function findBillNumber(lines: string[]): string | null {
  for (const line of lines) {
    const m = line.match(/\b(?:invoice|inv|bill|memo|voucher)\.?\s*(?:no|number|num|#)\.?\s*[:.#\-]*\s*([A-Za-z0-9][A-Za-z0-9/\-]{0,24})/i);
    if (m && /\d/.test(m[1]!)) return m[1]!;
  }
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function validDate(d: number, m: number, y: number, today: string): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  const iso = dt.toISOString().slice(0, 10);
  return iso <= today ? iso : null; // a bill cannot be from the future
}

function dateIn(line: string, today: string): string | null {
  let m = line.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b/);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]), today); // Indian order: day/month/year
  m = line.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return validDate(Number(m[3]), Number(m[2]), Number(m[1]), today);
  m = line.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-/.,]*(\d{4}|\d{2})\b/i);
  if (m) return validDate(Number(m[1]), MONTHS.indexOf(m[2]!.toLowerCase()) + 1, Number(m[3]), today);
  return null;
}

function findDate(lines: string[], today: string): string | null {
  // A line that says "Date" wins; otherwise the first date anywhere.
  for (const line of lines) if (/\b(date|dated|dt)\b/i.test(line)) { const d = dateIn(line, today); if (d) return d; }
  for (const line of lines) { const d = dateIn(line, today); if (d) return d; }
  return null;
}

function findTotal(lines: string[]): number | null {
  let best: number | null = null;
  for (const line of lines) {
    if (!/(grand\s*total|net\s*(amount|payable|amt|total|value)|total\s*(amount|amt|payable|value)?|invoice\s*(total|value|amount)|bill\s*amount|amount\s*payable)/i.test(line)) continue;
    if (/(sub\s*-?\s*total|total\s*(qty|quantity|items?|pcs|nos|units|weight|discount|tax|gst))/i.test(line)) continue;
    const values = line.split(/\s+/).map(toToken).filter((t): t is Extract<Token, { kind: 'num' }> => t.kind === 'num');
    const last = values[values.length - 1];
    // The grand total is the biggest of the totals (subtotal and tax are smaller).
    if (last && last.value > 0 && (best === null || last.value > best)) best = last.value;
  }
  return best === null ? null : paise(best);
}

function findBillGst(lines: string[]): number | null {
  const rates = new Set<number>();
  for (const line of lines) {
    const m = line.match(/\b(c|s|ut|i)?gst\b[^%\d]*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
    if (!m) continue;
    const pct = Number(m[2]);
    rates.add(m[1] && m[1].toLowerCase() !== 'i' ? pct * 2 : pct); // CGST/SGST are half each
  }
  if (rates.size !== 1) return null; // several rates: cannot tell which item has which
  const bp = Math.round([...rates][0]! * 100);
  return (GST_RATES as readonly number[]).includes(bp) && bp > 0 ? bp : null;
}

/** Reads a whole bill. `today` (YYYY-MM-DD, shop time) rules out dates in the future. */
export function parseBill(text: string, today: string): ParsedBill {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const items: ParsedLine[] = [];
  for (const line of lines) {
    const item = parseItemLine(line);
    if (item) items.push(item);
  }
  // Bills that print GST only once at the bottom ("CGST 9%", "SGST 9%" or "IGST 18%"):
  // if no item line has its own rate, use that one rate for every item.
  const billRate = findBillGst(lines);
  if (billRate !== null && items.every((i) => i.gstRate === null)) for (const i of items) i.gstRate = billRate;
  return {
    supplierName: findSupplier(lines),
    billNumber: findBillNumber(lines),
    billDate: findDate(lines, today),
    total: findTotal(lines),
    lines: items.slice(0, 100),
  };
}

// ── Matching names to the shop's own items and suppliers ──

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\d]+/gu, ' ').trim();

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = ` ${s} `;
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** 0..1, how alike two names are (Dice coefficient on letter pairs; forgives small OCR mistakes). */
export function similarity(a: string, b: string): number {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const A = bigrams(x), B = bigrams(y);
  let both = 0, total = 0;
  for (const [g, n] of A) { both += Math.min(n, B.get(g) ?? 0); total += n; }
  for (const n of B.values()) total += n;
  return (2 * both) / total;
}

/** The most similar candidate, if it is similar enough. */
export function bestMatch<T extends { name: string }>(name: string, candidates: T[], threshold: number): T | null {
  let best: T | null = null, score = threshold;
  for (const c of candidates) {
    const s = similarity(name, c.name);
    if (s >= score) { best = c; score = s; }
  }
  return best;
}
