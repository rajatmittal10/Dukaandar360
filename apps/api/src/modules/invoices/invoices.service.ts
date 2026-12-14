import crypto from 'node:crypto';
import { Prisma, type InvoiceStatus } from '@prisma/client';
import {
  calcInvoice,
  financialYear,
  startOfDayIST,
  type CreateInvoiceInput,
  type InvoiceDTO,
  type InvoiceListItemDTO,
  type Paginated,
  type SalesSummary,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { recordMovement } from '../../lib/stock';
import { writeAudit } from '../../lib/audit';
import { resolveCustomer } from '../customers/customers.service';
import { toShopDTO } from '../shop/shop.service';
import { invoiceListInclude, toInvoiceListDTO } from './invoices.mapper';

type Tx = Prisma.TransactionClient;
interface Auth {
  userId: string;
  shopId: string;
}

/**
 * Next invoice number for this shop and financial year, e.g. INV/2026-27/0042.
 *
 * ONE atomic SQL statement: insert the counter row for a new year, or add 1 to it.
 * Postgres locks that row until our transaction ends, so a second cashier saving
 * at the same instant waits a few milliseconds and gets the NEXT number. If our
 * sale fails and rolls back, the +1 rolls back too, so no number is skipped.
 * (GST rules want invoice numbers to be unique and in sequence within a year.)
 */
async function nextInvoiceNumber(tx: Tx, shopId: string, date: Date): Promise<string> {
  const fy = financialYear(date);
  const rows = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "InvoiceCounter" ("id", "shopId", "financialYear", "lastNumber")
    VALUES (${crypto.randomUUID()}, ${shopId}, ${fy}, 1)
    ON CONFLICT ("shopId", "financialYear")
    DO UPDATE SET "lastNumber" = "InvoiceCounter"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return `INV/${fy}/${String(rows[0]!.lastNumber).padStart(4, '0')}`;
}

/**
 * A sale, all in ONE transaction:
 *   1. load products (GST rate and cost come from the database, never the browser)
 *   2. bill maths (shared calcInvoice: discount spread, GST split, round-off)
 *   3. customer: picked, found by mobile, created, or walk-in
 *   4. invoice number (atomic counter)
 *   5. invoice + lines, with a cost snapshot on each line for profit reports
 *   6. stock goes down through the ledger
 *   7. udhaar: customer balance up by the unpaid part
 *   8. audit log
 */
export async function createInvoice(auth: Auth, input: CreateInvoiceInput): Promise<{ id: string; invoiceNumber: string }> {
  return prisma.$transaction(
    async (tx) => {
      const { shopId, userId } = auth;

      // 1. Products
      const ids = [...new Set(input.items.map((i) => i.productId))];
      const products = await tx.product.findMany({
        where: { id: { in: ids }, shopId, isActive: true },
        select: { id: true, name: true, unit: true, gstRate: true, costPrice: true },
      });
      if (products.length !== ids.length) throw badRequest('One of the items is no longer available. Remove it and try again.');
      const byId = new Map(products.map((p) => [p.id, p]));
      const lines = input.items.map((i) => ({ ...i, product: byId.get(i.productId)! }));

      // 2. Maths
      const totals = calcInvoice(
        lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice, gstRate: l.product.gstRate })),
        input.discount,
      );
      if (totals.total <= 0) throw badRequest('Bill total must be more than zero');

      const isCredit = input.paymentMode === 'CREDIT';
      if (isCredit && input.paidAmount > totals.total) throw badRequest('Paid now is more than the bill total');
      const paid = isCredit ? input.paidAmount : totals.total;
      const unpaid = totals.total - paid;
      const status: InvoiceStatus = unpaid === 0 ? 'PAID' : paid === 0 ? 'UNPAID' : 'PARTIAL';

      // 3. Customer
      const customer = await resolveCustomer(tx, shopId, input);
      if (unpaid > 0 && !customer) throw badRequest("Credit needs the customer's mobile number");

      // 4. Number
      const now = new Date();
      const invoiceNumber = await nextInvoiceNumber(tx, shopId, now);

      // 5. Invoice + lines
      const invoice = await tx.invoice.create({
        data: {
          shopId,
          invoiceNumber,
          customerId: customer?.id ?? null,
          customerName: input.customerName?.trim() || customer?.name || null,
          date: now,
          subtotal: totals.subtotal,
          discount: totals.discount,
          taxTotal: totals.taxTotal,
          roundOff: totals.roundOff,
          total: totals.total,
          paidAmount: paid,
          paymentMode: input.paymentMode,
          status,
          createdById: userId,
        },
      });
      await tx.invoiceItem.createMany({
        data: lines.map((l, i) => ({
          invoiceId: invoice.id,
          productId: l.product.id,
          name: l.product.name,
          unit: l.product.unit,
          quantity: new Prisma.Decimal(l.quantity),
          unitPrice: l.unitPrice,
          gstRate: l.product.gstRate,
          discount: totals.lines[i]!.discount,
          taxAmount: totals.lines[i]!.tax,
          lineTotal: totals.lines[i]!.total,
          costPrice: l.product.costPrice,
        })),
      });

      // 6. Stock out. Negative allowed: a sale at the counter should not be blocked
      //    because a purchase was not entered yet. The red stock shows it needs fixing.
      for (const l of lines) {
        await recordMovement(tx, {
          shopId,
          productId: l.product.id,
          type: 'SALE_OUT',
          quantity: -l.quantity,
          unitCost: l.product.costPrice,
          refType: 'invoice',
          refId: invoice.id,
          note: invoiceNumber,
          userId,
          allowNegative: true,
        });
      }

      // 7. Udhaar
      if (customer && unpaid > 0) {
        await tx.customer.update({ where: { id: customer.id }, data: { balance: { increment: unpaid } } });
      }
      if (customer && isCredit && paid > 0) {
        await tx.customerPayment.create({
          data: { shopId, customerId: customer.id, invoiceId: invoice.id, amount: paid, mode: 'CASH', date: now, note: 'Paid at sale', createdById: userId },
        });
      }

      // 8. Audit
      await writeAudit(tx, {
        shopId,
        userId,
        action: 'invoice.create',
        entity: 'Invoice',
        entityId: invoice.id,
        data: { invoiceNumber, total: totals.total, mode: input.paymentMode },
      });

      return { id: invoice.id, invoiceNumber };
    },
    { timeout: 20_000 },
  );
}

/**
 * Cancel a bill (wrong items, customer returned everything). The bill is kept and
 * marked CANCELLED, never deleted: its number stays used, as GST rules expect.
 * Stock comes back through the ledger, and unpaid udhaar is removed.
 */
export async function cancelInvoice(auth: Auth, id: string) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { id, shopId: auth.shopId }, include: { items: true } });
    if (!inv) throw notFound('Bill not found');
    if (inv.status === 'CANCELLED') throw badRequest('This bill is already cancelled');

    for (const item of inv.items) {
      await recordMovement(tx, {
        shopId: auth.shopId,
        productId: item.productId,
        type: 'SALE_RETURN',
        quantity: item.quantity.toNumber(),
        unitCost: item.costPrice,
        refType: 'invoice',
        refId: inv.id,
        note: `Cancelled ${inv.invoiceNumber}`,
        userId: auth.userId,
      });
    }
    const unpaid = inv.total - inv.paidAmount;
    if (inv.customerId && unpaid > 0) {
      await tx.customer.update({ where: { id: inv.customerId }, data: { balance: { decrement: unpaid } } });
    }
    await tx.invoice.update({ where: { id: inv.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'invoice.cancel',
      entity: 'Invoice',
      entityId: inv.id,
      data: { invoiceNumber: inv.invoiceNumber, total: inv.total },
    });
  });
}

export interface InvoiceListQuery {
  search?: string;
  status?: InvoiceStatus;
  page: number;
  pageSize: number;
}

export async function listInvoices(shopId: string, q: InvoiceListQuery): Promise<Paginated<InvoiceListItemDTO>> {
  const where: Prisma.InvoiceWhereInput = {
    shopId,
    ...(q.status ? { status: q.status } : {}),
    ...(q.search
      ? {
          OR: [
            { invoiceNumber: { contains: q.search, mode: 'insensitive' } },
            { customerName: { contains: q.search, mode: 'insensitive' } },
            { customer: { phone: { startsWith: q.search } } },
          ],
        }
      : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      include: invoiceListInclude,
      orderBy: { date: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { items: rows.map(toInvoiceListDTO), total, page: q.page, pageSize: q.pageSize };
}

export async function getInvoice(shopId: string, id: string): Promise<InvoiceDTO> {
  const inv = await prisma.invoice.findFirst({
    where: { id, shopId },
    include: { ...invoiceListInclude, items: { orderBy: { id: 'asc' } }, shop: true },
  });
  if (!inv) throw notFound('Bill not found');
  return {
    ...toInvoiceListDTO(inv),
    subtotal: inv.subtotal,
    discount: inv.discount,
    taxTotal: inv.taxTotal,
    roundOff: inv.roundOff,
    cancelledAt: inv.cancelledAt?.toISOString() ?? null,
    createdAt: inv.createdAt.toISOString(),
    shop: toShopDTO(inv.shop),
    items: inv.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.name,
      unit: i.unit,
      quantity: i.quantity.toNumber(),
      unitPrice: i.unitPrice,
      gstRate: i.gstRate,
      discount: i.discount,
      taxAmount: i.taxAmount,
      lineTotal: i.lineTotal,
    })),
  };
}

/** Today's numbers for the dashboard ("today" = since midnight India time). */
export async function getSalesSummary(shopId: string): Promise<SalesSummary> {
  const since = startOfDayIST();
  const [agg, profitRows, dues] = await Promise.all([
    prisma.invoice.aggregate({
      where: { shopId, date: { gte: since }, status: { not: 'CANCELLED' } },
      _sum: { total: true },
      _count: true,
    }),
    // Profit = what we earned before GST (GST belongs to the government) minus what the goods cost us.
    prisma.$queryRaw<{ profit: bigint }[]>`
      SELECT COALESCE(SUM(ii."lineTotal" - ii."taxAmount" - ROUND(ii."costPrice" * ii."quantity")), 0)::bigint AS profit
      FROM "InvoiceItem" ii
      JOIN "Invoice" i ON i."id" = ii."invoiceId"
      WHERE i."shopId" = ${shopId} AND i."date" >= ${since} AND i."status" <> 'CANCELLED'`,
    prisma.customer.aggregate({ where: { shopId, balance: { gt: 0 } }, _sum: { balance: true } }),
  ]);
  return {
    todaySales: agg._sum.total ?? 0,
    todayBills: agg._count,
    todayProfit: Number(profitRows[0]?.profit ?? 0),
    customerDues: dues._sum.balance ?? 0,
  };
}
