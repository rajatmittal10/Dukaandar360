import { Prisma } from '@prisma/client';
import {
  calcBill,
  calcLine,
  reviseAverageCost,
  weightedAverageCost,
  type CreatePurchaseInput,
  type Paginated,
  type PurchaseDetailDTO,
  type PurchaseListItemDTO,
  type PurchaseReturnDTO,
  type PurchaseReturnInput,
  type UpdatePurchaseInput,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { recordMovement } from '../../lib/stock';
import { writeAudit } from '../../lib/audit';
import { parseBillDate } from '../../lib/dates';
import { createProductTx } from '../products/products.service';
import { resolveSupplier } from '../suppliers/suppliers.service';
import { returnInclude, toReturnDTO } from './returns.dto';
import { MIME_BY_EXT, deleteShopFile, resolveShopFile, saveShopFile } from '../../lib/uploads';

interface Auth {
  userId: string;
  shopId: string;
}

const listInclude = {
  supplier: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.PurchaseInclude;

function toListDTO(p: Prisma.PurchaseGetPayload<{ include: typeof listInclude }>): PurchaseListItemDTO {
  return {
    id: p.id,
    billNumber: p.billNumber,
    billDate: p.billDate.toISOString(),
    supplier: p.supplier,
    itemCount: p._count.items,
    total: p.total,
    paidAmount: p.paidAmount,
    source: p.source,
    hasPhoto: !!p.billImageUrl,
    status: p.status,
    returnedTotal: p.returnedTotal,
  };
}

export interface PurchaseListQuery {
  supplierId?: string;
  page: number;
  pageSize: number;
}

export async function listPurchases(shopId: string, q: PurchaseListQuery): Promise<Paginated<PurchaseListItemDTO>> {
  const where: Prisma.PurchaseWhereInput = {
    shopId,
    status: { in: ['CONFIRMED', 'CANCELLED'] }, // cancelled ones stay visible, marked as cancelled
    ...(q.supplierId ? { supplierId: q.supplierId } : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where,
      include: listInclude,
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { items: rows.map(toListDTO), total, page: q.page, pageSize: q.pageSize };
}

export async function getPurchase(shopId: string, id: string): Promise<PurchaseDetailDTO> {
  const p = await prisma.purchase.findFirst({
    where: { id, shopId },
    include: {
      ...listInclude,
      items: { orderBy: { id: 'asc' } },
      returns: { include: returnInclude, orderBy: { date: 'desc' } },
    },
  });
  if (!p) throw notFound('Purchase not found');
  return {
    ...toListDTO(p),
    subtotal: p.subtotal,
    taxTotal: p.taxTotal,
    adjustment: p.adjustment,
    createdAt: p.createdAt.toISOString(),
    cancelledAt: p.cancelledAt?.toISOString() ?? null,
    returns: p.returns.map(toReturnDTO),
    items: p.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.rawName,
      quantity: i.quantity.toNumber(),
      unit: i.unit,
      unitCost: i.unitCost,
      gstRate: i.gstRate,
      lineTotal: i.lineTotal,
      returnedQty: i.returnedQty.toNumber(),
    })),
  };
}

/**
 * Records a supplier bill. Everything happens in ONE transaction:
 *   1. find or create the supplier
 *   2. create any new products typed on the bill (with their category)
 *   3. save the purchase and its lines
 *   4. lock the product rows, update weighted average cost, add stock (ledger)
 *   5. supplier balance += unpaid part, payment row for the paid part
 *   6. audit log
 * If any step fails (e.g. duplicate product name), nothing is saved at all.
 */
export async function createPurchase(auth: Auth, input: CreatePurchaseInput): Promise<{ id: string }> {
  const billDate = parseBillDate(input.billDate);

  return prisma.$transaction(
    async (tx) => {
      const { shopId, userId } = auth;

      // 1. Supplier
      const supplierId = await resolveSupplier(tx, shopId, input.supplierId, input.supplierName);

      // 2. Resolve every line to a real product id
      const lines: {
        productId: string;
        name: string;
        unit: Prisma.PurchaseItemCreateManyInput['unit'];
        quantity: number;
        unitCost: number;
        gstRate: number;
        amounts: ReturnType<typeof calcLine>;
      }[] = [];

      for (const item of input.items) {
        let productId: string;
        let name: string;
        let unit: Prisma.PurchaseItemCreateManyInput['unit'];

        if (item.newProduct) {
          const created = await createProductTx(tx, auth, {
            ...item.newProduct,
            costPrice: item.unitCost,
            mrp: null,
            barcode: null,
            sku: null,
            reorderLevel: 0,
            openingStock: 0, // stock comes from this purchase, below
          });
          productId = created.id;
          name = created.name;
          unit = created.unit;
        } else {
          const product = await tx.product.findFirst({
            where: { id: item.productId, shopId, isActive: true },
            select: { id: true, name: true, unit: true },
          });
          if (!product) throw badRequest('One of the products on this bill no longer exists');
          productId = product.id;
          name = product.name;
          unit = product.unit;
        }

        lines.push({
          productId,
          name,
          unit,
          quantity: item.quantity,
          unitCost: item.unitCost,
          gstRate: item.gstRate,
          amounts: calcLine(item.quantity, item.unitCost, item.gstRate),
        });
      }

      const totals = calcBill(
        lines.map((l) => l.amounts),
        input.adjustment,
      );
      if (totals.total < 0) throw badRequest('Bill total cannot be negative');
      if (input.paidAmount > totals.total) throw badRequest('Paid amount is more than the bill total');
      const unpaid = totals.total - input.paidAmount;
      if (unpaid > 0 && !supplierId) throw badRequest('Add a supplier name to keep track of the unpaid amount');

      // 3. Purchase + lines
      const purchase = await tx.purchase.create({
        data: {
          shopId,
          supplierId,
          billNumber: input.billNumber || null,
          billDate,
          status: 'CONFIRMED',
          source: 'MANUAL',
          subtotal: totals.subtotal,
          taxTotal: totals.taxTotal,
          adjustment: totals.adjustment,
          total: totals.total,
          paidAmount: input.paidAmount,
          createdById: userId,
          confirmedAt: new Date(),
        },
      });
      await tx.purchaseItem.createMany({
        data: lines.map((l) => ({
          purchaseId: purchase.id,
          productId: l.productId,
          rawName: l.name,
          quantity: new Prisma.Decimal(l.quantity),
          unit: l.unit,
          unitCost: l.unitCost,
          gstRate: l.gstRate,
          lineTotal: l.amounts.total,
        })),
      });

      // 4. Lock the product rows first (sorted by id, so two purchases touching the
      //    same products always lock in the same order and cannot deadlock).
      //    Average cost needs "read stock + cost, then write": the lock stops another
      //    purchase from changing them between our read and our write.
      const ids = [...new Set(lines.map((l) => l.productId))].sort();
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(ids)}) AND "shopId" = ${shopId} ORDER BY id FOR UPDATE`;

      for (const l of lines) {
        const current = await tx.product.findUniqueOrThrow({
          where: { id: l.productId },
          select: { currentStock: true, costPrice: true },
        });
        const newCost = weightedAverageCost(current.currentStock.toNumber(), current.costPrice, l.quantity, l.unitCost);
        await tx.product.update({ where: { id: l.productId }, data: { costPrice: newCost } });

        await recordMovement(tx, {
          shopId,
          productId: l.productId,
          type: 'PURCHASE_IN',
          quantity: l.quantity,
          unitCost: l.unitCost,
          refType: 'purchase',
          refId: purchase.id,
          note: input.billNumber ? `Bill ${input.billNumber}` : undefined,
          userId,
        });
      }

      // 5. Money owed to the supplier
      if (supplierId) {
        if (unpaid > 0) {
          await tx.supplier.update({ where: { id: supplierId }, data: { balance: { increment: unpaid } } });
        }
        if (input.paidAmount > 0) {
          await tx.supplierPayment.create({
            data: {
              shopId,
              supplierId,
              purchaseId: purchase.id,
              amount: input.paidAmount,
              mode: input.paymentMode,
              date: billDate,
              note: 'Paid on bill',
              createdById: userId,
            },
          });
        }
      }

      // 6. Audit
      await writeAudit(tx, {
        shopId,
        userId,
        action: 'purchase.create',
        entity: 'Purchase',
        entityId: purchase.id,
        data: { total: totals.total, items: lines.length, paid: input.paidAmount },
      });

      return { id: purchase.id };
    },
    { timeout: 20_000 }, // big bills (100+ lines) need more than the 5s default
  );
}

// ── Fixing a saved purchase: edit, cancel, return ──
//
// The rule for all three: never rewrite history. Stock changes are NEW ledger rows
// (the old PURCHASE_IN rows stay), and the supplier balance moves by the difference.
// Each runs in one transaction, so a failure (e.g. not enough stock left to take
// back) leaves everything exactly as it was.

type Tx = Prisma.TransactionClient;

/** Loads a purchase that can still be changed, and locks its row so two people
 *  cannot edit/return/cancel the same bill at the same moment. */
async function lockOpenPurchase(tx: Tx, shopId: string, id: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Purchase" WHERE id = ${id} AND "shopId" = ${shopId} FOR UPDATE`;
  if (!locked.length) throw notFound('Purchase not found');
  const p = await tx.purchase.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { id: 'asc' } } } });
  if (p.status === 'CANCELLED') throw badRequest('This purchase is already cancelled');
  return p;
}

/** Locks product rows in a fixed order (no deadlocks), as in createPurchase. */
async function lockProducts(tx: Tx, shopId: string, productIds: (string | null)[]) {
  const ids = [...new Set(productIds.filter((x): x is string => !!x))].sort();
  if (ids.length) {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(ids)}) AND "shopId" = ${shopId} ORDER BY id FOR UPDATE`;
  }
}

/** Takes `qty` (bought at `rate`) back out of stock and fixes the average cost. */
async function takeBackStock(
  tx: Tx,
  auth: Auth,
  productId: string,
  qty: number,
  rate: number,
  type: 'PURCHASE_RETURN' | 'ADJUSTMENT',
  purchaseId: string,
  note: string,
) {
  const cur = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { currentStock: true, costPrice: true } });
  const cost = reviseAverageCost(cur.currentStock.toNumber(), cur.costPrice, qty, rate);
  await tx.product.update({ where: { id: productId }, data: { costPrice: cost } });
  // allowNegative is off: you cannot return or cancel goods that were already sold.
  await recordMovement(tx, { shopId: auth.shopId, productId, type, quantity: -qty, unitCost: rate, refType: 'purchase', refId: purchaseId, note, userId: auth.userId });
}

/**
 * Edit a purchase: bill number, date, round-off, and each line's quantity / rate / GST.
 * Lines left out are removed. Stock moves only by the difference (one ADJUSTMENT row
 * per changed line) and the supplier balance moves by (new total − old total).
 * Not allowed once goods were returned on this bill: the return was worked out from
 * the old rates, so changing them afterwards would make the numbers disagree.
 */
export async function updatePurchase(auth: Auth, id: string, input: UpdatePurchaseInput): Promise<{ id: string }> {
  const billDate = parseBillDate(input.billDate);
  return prisma.$transaction(
    async (tx) => {
      const p = await lockOpenPurchase(tx, auth.shopId, id);
      if (p.returnedTotal > 0 || p.items.some((i) => i.returnedQty.gt(0))) {
        throw badRequest('Items were returned on this purchase, so it cannot be edited. Cancel it and enter it again if needed.');
      }

      const byId = new Map(p.items.map((i) => [i.id, i]));
      const seen = new Set<string>();
      for (const it of input.items) {
        if (!byId.has(it.id)) throw badRequest('One of the lines does not belong to this purchase');
        if (seen.has(it.id)) throw badRequest('A line is listed twice');
        seen.add(it.id);
      }

      await lockProducts(tx, auth.shopId, p.items.map((i) => i.productId));

      const note = p.billNumber ? `Bill ${p.billNumber} edited` : 'Purchase edited';
      const newAmounts: ReturnType<typeof calcLine>[] = [];
      for (const old of p.items) {
        const upd = input.items.find((x) => x.id === old.id);
        const oldQty = old.quantity.toNumber();
        const newQty = upd?.quantity ?? 0;

        if (old.productId) {
          const cur = await tx.product.findUniqueOrThrow({ where: { id: old.productId }, select: { currentStock: true, costPrice: true } });
          const cost = reviseAverageCost(cur.currentStock.toNumber(), cur.costPrice, oldQty, old.unitCost, newQty, upd?.unitCost ?? 0);
          await tx.product.update({ where: { id: old.productId }, data: { costPrice: cost } });
          const diff = Math.round((newQty - oldQty) * 1000) / 1000;
          if (diff !== 0) {
            await recordMovement(tx, {
              shopId: auth.shopId,
              productId: old.productId,
              type: 'ADJUSTMENT',
              quantity: diff,
              unitCost: upd?.unitCost ?? old.unitCost,
              refType: 'purchase',
              refId: p.id,
              note,
              userId: auth.userId,
            });
          }
        }

        if (upd) {
          const amounts = calcLine(upd.quantity, upd.unitCost, upd.gstRate);
          newAmounts.push(amounts);
          await tx.purchaseItem.update({
            where: { id: old.id },
            data: { quantity: new Prisma.Decimal(upd.quantity), unitCost: upd.unitCost, gstRate: upd.gstRate, lineTotal: amounts.total },
          });
        } else {
          await tx.purchaseItem.delete({ where: { id: old.id } });
        }
      }

      const totals = calcBill(newAmounts, input.adjustment);
      if (totals.total < 0) throw badRequest('Bill total cannot be negative');
      if (p.paidAmount > totals.total) throw badRequest('Paid on bill is more than the new total');
      if (!p.supplierId && totals.total > p.paidAmount) throw badRequest('Add a supplier name to keep track of the unpaid amount');

      await tx.purchase.update({
        where: { id: p.id },
        data: {
          billNumber: input.billNumber || null,
          billDate,
          subtotal: totals.subtotal,
          taxTotal: totals.taxTotal,
          adjustment: totals.adjustment,
          total: totals.total,
        },
      });
      if (p.supplierId && totals.total !== p.total) {
        await tx.supplier.update({ where: { id: p.supplierId }, data: { balance: { increment: totals.total - p.total } } });
      }
      // The payment made on the bill follows the bill's date.
      await tx.supplierPayment.updateMany({ where: { purchaseId: p.id, note: 'Paid on bill' }, data: { date: billDate } });

      await writeAudit(tx, {
        shopId: auth.shopId,
        userId: auth.userId,
        action: 'purchase.update',
        entity: 'Purchase',
        entityId: p.id,
        data: { oldTotal: p.total, newTotal: totals.total, lines: input.items.length },
      });
      return { id: p.id };
    },
    { timeout: 20_000 },
  );
}

/**
 * Cancel a purchase entered by mistake. Everything still in stock from it comes back
 * out, and what we owe the supplier goes down by the bill total (minus anything
 * already returned). Money already paid stays recorded because it really was paid:
 * if it is more than we owe, the supplier now owes us (an advance).
 */
export async function cancelPurchase(auth: Auth, id: string): Promise<{ id: string }> {
  return prisma.$transaction(
    async (tx) => {
      const p = await lockOpenPurchase(tx, auth.shopId, id);
      await lockProducts(tx, auth.shopId, p.items.map((i) => i.productId));
      const note = p.billNumber ? `Bill ${p.billNumber} cancelled` : 'Purchase cancelled';

      for (const it of p.items) {
        const left = Math.round((it.quantity.toNumber() - it.returnedQty.toNumber()) * 1000) / 1000;
        if (it.productId && left > 0) await takeBackStock(tx, auth, it.productId, left, it.unitCost, 'PURCHASE_RETURN', p.id, note);
      }

      const stillOwedForBill = p.total - p.returnedTotal;
      if (p.supplierId && stillOwedForBill !== 0) {
        await tx.supplier.update({ where: { id: p.supplierId }, data: { balance: { decrement: stillOwedForBill } } });
      }
      await tx.purchase.update({ where: { id: p.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
      await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'purchase.cancel', entity: 'Purchase', entityId: p.id, data: { total: p.total } });
      return { id: p.id };
    },
    { timeout: 20_000 },
  );
}

/**
 * Send part of a bill back to the supplier. Each line can return up to what was
 * bought minus what was already returned (and no more than is on the shelf).
 * Credit = the returned lines at the bill's own rate + GST, so the supplier's
 * balance (what we owe) goes down by exactly that.
 */
export async function createPurchaseReturn(auth: Auth, purchaseId: string, input: PurchaseReturnInput): Promise<PurchaseReturnDTO> {
  const date = parseBillDate(input.date);
  return prisma.$transaction(
    async (tx) => {
      const p = await lockOpenPurchase(tx, auth.shopId, purchaseId);
      if (date < p.billDate) throw badRequest('The return date cannot be before the bill date');
      const byId = new Map(p.items.map((i) => [i.id, i]));
      const seen = new Set<string>();

      const lines = input.items.map((r) => {
        const it = byId.get(r.purchaseItemId);
        if (!it) throw badRequest('One of the lines does not belong to this purchase');
        if (seen.has(it.id)) throw badRequest('A line is listed twice');
        seen.add(it.id);
        const canReturn = it.quantity.toNumber() - it.returnedQty.toNumber();
        if (r.quantity > canReturn + 1e-9) throw badRequest(`Only ${canReturn} of ${it.rawName} can be returned`);
        return { it, qty: r.quantity, amounts: calcLine(r.quantity, it.unitCost, it.gstRate) };
      });

      await lockProducts(tx, auth.shopId, lines.map((l) => l.it.productId));
      const note = p.billNumber ? `Returned from bill ${p.billNumber}` : 'Returned to supplier';
      for (const l of lines) {
        if (l.it.productId) await takeBackStock(tx, auth, l.it.productId, l.qty, l.it.unitCost, 'PURCHASE_RETURN', p.id, note);
        await tx.purchaseItem.update({ where: { id: l.it.id }, data: { returnedQty: { increment: new Prisma.Decimal(l.qty) } } });
      }

      const t = calcBill(lines.map((l) => l.amounts));
      // A discount on the original bill means the full return can be worth a little
      // less than the line total: never credit more than is left on this bill.
      const credit = Math.min(t.total, p.total - p.returnedTotal);

      const ret = await tx.purchaseReturn.create({
        data: {
          shopId: auth.shopId,
          purchaseId: p.id,
          supplierId: p.supplierId,
          date,
          subtotal: t.subtotal,
          taxTotal: t.taxTotal,
          total: credit,
          note: input.note || null,
          createdById: auth.userId,
          items: {
            create: lines.map((l) => ({
              purchaseItemId: l.it.id,
              productId: l.it.productId,
              name: l.it.rawName,
              quantity: new Prisma.Decimal(l.qty),
              unitCost: l.it.unitCost,
              gstRate: l.it.gstRate,
              lineTotal: l.amounts.total,
            })),
          },
        },
        include: returnInclude,
      });
      await tx.purchase.update({ where: { id: p.id }, data: { returnedTotal: { increment: credit } } });
      if (p.supplierId && credit > 0) {
        await tx.supplier.update({ where: { id: p.supplierId }, data: { balance: { decrement: credit } } });
      }
      await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'purchase.return', entity: 'Purchase', entityId: p.id, data: { credit, lines: lines.length } });
      return toReturnDTO(ret);
    },
    { timeout: 20_000 },
  );
}

// ── Bill photo ──

/** Attach (or replace) the photo of the supplier's bill. */
export async function attachBillPhoto(auth: Auth, purchaseId: string, file: Buffer) {
  const p = await prisma.purchase.findFirst({ where: { id: purchaseId, shopId: auth.shopId }, select: { id: true, billImageUrl: true } });
  if (!p) throw notFound('Purchase not found');
  const rel = await saveShopFile(auth.shopId, p.id, file);
  await prisma.purchase.update({ where: { id: p.id }, data: { billImageUrl: rel } });
  await deleteShopFile(p.billImageUrl); // the old photo, if this was a replacement
  await prisma.auditLog.create({ data: { shopId: auth.shopId, userId: auth.userId, action: 'purchase.photo', entity: 'Purchase', entityId: p.id } });
  return { hasPhoto: true };
}

export async function billPhotoPath(shopId: string, purchaseId: string) {
  const p = await prisma.purchase.findFirst({ where: { id: purchaseId, shopId }, select: { billImageUrl: true } });
  if (!p?.billImageUrl) throw notFound('No photo for this purchase');
  const ext = p.billImageUrl.split('.').pop() ?? '';
  return { abs: resolveShopFile(p.billImageUrl), mime: MIME_BY_EXT[ext] ?? 'application/octet-stream' };
}

export async function removeBillPhoto(auth: Auth, purchaseId: string) {
  const p = await prisma.purchase.findFirst({ where: { id: purchaseId, shopId: auth.shopId }, select: { id: true, billImageUrl: true } });
  if (!p) throw notFound('Purchase not found');
  await prisma.purchase.update({ where: { id: p.id }, data: { billImageUrl: null } });
  await deleteShopFile(p.billImageUrl);
}
