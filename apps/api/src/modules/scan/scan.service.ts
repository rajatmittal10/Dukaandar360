import type { BillScanDTO } from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest } from '../../lib/errors';
import { detectFileType } from '../../lib/uploads';
import { readTextFromImage, type Layout } from '../../lib/ocr';
import { logger } from '../../lib/logger';
import { productInclude, toProductDTO } from '../products/products.service';
import { todayIST } from '../staff/staff.dates';
import { bestMatch, parseBill, type ParsedBill } from './parseBill';

// How alike a name on the bill must be to an existing item / supplier to be picked for the user.
const PRODUCT_MATCH = 0.55;
const SUPPLIER_MATCH = 0.6;

/** True when the items found add up to a total printed on the bill (with or without GST): then the read is complete. */
function addsUp(bill: ParsedBill, text: string): boolean {
  const sum = bill.lines.reduce((s, l) => s + (l.quantity ?? 0) * (l.unitCost ?? 0), 0);
  if (sum <= 0) return false;
  const withGst = bill.lines.reduce((s, l) => s + (l.quantity ?? 0) * (l.unitCost ?? 0) * (1 + (l.gstRate ?? 0) / 10_000), 0);
  // Every amount printed anywhere on the bill, in paise.
  const amounts = (text.match(/\d[\d,]*\.\d{2}\b/g) ?? []).map((a) => Math.round(Number(a.replace(/,/g, '')) * 100));
  const hits = amounts.filter((a) => Math.abs(a - sum) <= 100 || Math.abs(a - withGst) <= 100).length;
  // With one item, its own amount always "adds up": also need the same figure as a total elsewhere.
  return hits >= (bill.lines.length === 1 ? 2 : 1);
}

/**
 * Bills have very different layouts, and no one Tesseract setting reads them all well
 * (bordered tables vs plain receipts). Try up to three, stop as soon as the items add up,
 * otherwise keep the read that found the most items.
 */
export async function readBest(image: Buffer) {
  const layouts: Layout[] = ['auto', 'block', 'column'];
  let best: { text: string; confidence: number; bill: ParsedBill } | null = null;
  try {
    for (const layout of layouts) {
      const { text, confidence } = await readTextFromImage(image, layout);
      const bill = parseBill(text, todayIST());
      if (!best || bill.lines.length > best.bill.lines.length) best = { text, confidence, bill };
      if (bill.lines.length > 0 && addsUp(bill, text)) break;
    }
  } catch (err) {
    logger.warn({ err }, 'Bill scan failed');
    if (!best) throw badRequest('Could not read this photo. Try a clearer, well-lit photo.');
  }
  return best!;
}

/**
 * Reads a bill photo and suggests what to fill in the purchase form.
 * Nothing is saved here: the user checks every line and then saves the purchase as usual.
 */
export async function scanBill(shopId: string, image: Buffer): Promise<BillScanDTO> {
  const type = detectFileType(image);
  if (!type) throw badRequest('Use a JPG, PNG or WebP photo');
  if (type.ext === 'pdf') throw badRequest('PDF bills cannot be read yet. Take a photo of the bill instead.');

  const { text, confidence, bill } = await readBest(image);

  const [products, suppliers] = await Promise.all([
    prisma.product.findMany({ where: { shopId, isActive: true }, include: productInclude }),
    prisma.supplier.findMany({ where: { shopId }, select: { id: true, name: true } }),
  ]);

  return {
    supplierName: bill.supplierName,
    supplier: bill.supplierName ? bestMatch(bill.supplierName, suppliers, SUPPLIER_MATCH) : null,
    billNumber: bill.billNumber,
    billDate: bill.billDate,
    total: bill.total,
    lines: bill.lines.map((l) => {
      const p = bestMatch(l.name, products, PRODUCT_MATCH);
      return { ...l, product: p ? toProductDTO(p) : null };
    }),
    text: text.slice(0, 20_000),
    confidence,
  };
}
