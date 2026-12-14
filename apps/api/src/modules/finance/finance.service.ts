import type { Prisma } from '@prisma/client';
import type { CreateExpenseInput, DateRange, ExpenseDTO, FinanceSummary, Paginated } from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { parseBillDate } from '../../lib/dates';

interface Auth {
  userId: string;
  shopId: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "2026-12-01".."2026-12-31" (both days included) -> [start, end) as real instants,
 * using India time: start = 1 Dec 00:00 IST, end = 1 Jan 00:00 IST.
 * A half-open range (>= start AND < end) never double-counts a bill at midnight.
 */
function toInstantRange(r: DateRange): { start: Date; end: Date } {
  const start = new Date(`${r.from}T00:00:00+05:30`);
  const end = new Date(new Date(`${r.to}T00:00:00+05:30`).getTime() + DAY_MS);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw badRequest('Invalid date');
  if (end.getTime() - start.getTime() > 3 * 366 * DAY_MS) throw badRequest('Pick a period of 3 years or less');
  return { start, end };
}

const addTo = (map: Record<string, number>, key: string, amount: number) => {
  if (amount) map[key] = (map[key] ?? 0) + amount;
};

/**
 * Profit & loss + money in/out for a period. Every figure comes straight from
 * the database (bills, purchases, payments, expenses), so it can never drift
 * from the records the way a separately-kept total could.
 */
export async function getFinanceSummary(shopId: string, range: DateRange): Promise<FinanceSummary> {
  const { start, end } = toInstantRange(range);
  const liveBills = { shopId, date: { gte: start, lt: end }, status: { not: 'CANCELLED' as const } };

  const [sales, cogsRows, expenseByCat, purchases, billPaidByMode, collections, supplierPaid, expenseByMode] =
    await Promise.all([
      prisma.invoice.aggregate({ where: liveBills, _sum: { total: true, taxTotal: true, discount: true }, _count: true }),
      // Cost of goods sold: the cost snapshot stored on each bill line at the time of sale.
      prisma.$queryRaw<{ cogs: bigint }[]>`
        SELECT COALESCE(SUM(ROUND(ii."costPrice" * ii."quantity")), 0)::bigint AS cogs
        FROM "InvoiceItem" ii JOIN "Invoice" i ON i."id" = ii."invoiceId"
        WHERE i."shopId" = ${shopId} AND i."date" >= ${start} AND i."date" < ${end} AND i."status" <> 'CANCELLED'`,
      prisma.expense.groupBy({
        by: ['category'],
        where: { shopId, date: { gte: start, lt: end } },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),
      prisma.purchase.aggregate({
        where: { shopId, status: 'CONFIRMED', billDate: { gte: start, lt: end } },
        _sum: { total: true, taxTotal: true },
        _count: true,
      }),
      // Money received at the counter, by how the bill was paid.
      prisma.invoice.groupBy({ by: ['paymentMode'], where: liveBills, _sum: { paidAmount: true } }),
      // Udhaar collected later. Payments made at the time of a sale (invoiceId set)
      // are already inside the bill's paidAmount above, so they are left out here.
      prisma.customerPayment.groupBy({
        by: ['mode'],
        where: { shopId, invoiceId: null, date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      prisma.supplierPayment.groupBy({ by: ['mode'], where: { shopId, date: { gte: start, lt: end } }, _sum: { amount: true } }),
      prisma.expense.groupBy({ by: ['paymentMode'], where: { shopId, date: { gte: start, lt: end } }, _sum: { amount: true } }),
    ]);

  const gross = sales._sum.total ?? 0;
  const gst = sales._sum.taxTotal ?? 0;
  const net = gross - gst;
  const costOfGoods = Number(cogsRows[0]?.cogs ?? 0);
  const grossProfit = net - costOfGoods;
  const expensesTotal = expenseByCat.reduce((s, e) => s + (e._sum.amount ?? 0), 0);

  const moneyIn: Record<string, number> = {};
  // On an udhaar bill, the part paid at the counter was paid in cash.
  for (const r of billPaidByMode) addTo(moneyIn, r.paymentMode === 'CREDIT' ? 'CASH' : r.paymentMode, r._sum.paidAmount ?? 0);
  for (const r of collections) addTo(moneyIn, r.mode, r._sum.amount ?? 0);
  const moneyOut: Record<string, number> = {};
  for (const r of supplierPaid) addTo(moneyOut, r.mode, r._sum.amount ?? 0);
  for (const r of expenseByMode) addTo(moneyOut, r.paymentMode, r._sum.amount ?? 0);
  const sum = (m: Record<string, number>) => Object.values(m).reduce((s, v) => s + v, 0);

  // Goods sent back to suppliers in this period: their GST was not really paid.
  const returned = await prisma.purchaseReturn.aggregate({
    where: { shopId, date: { gte: start, lt: end }, purchase: { status: 'CONFIRMED' } },
    _sum: { taxTotal: true, total: true },
  });
  const paidOnPurchases = (purchases._sum.taxTotal ?? 0) - (returned._sum.taxTotal ?? 0);

  return {
    range,
    sales: { bills: sales._count, gross, discount: sales._sum.discount ?? 0, gst, net },
    costOfGoods,
    grossProfit,
    expenses: {
      total: expensesTotal,
      byCategory: expenseByCat.map((e) => ({ category: e.category, amount: e._sum.amount ?? 0 })),
    },
    netProfit: grossProfit - expensesTotal,
    purchases: { bills: purchases._count, total: (purchases._sum.total ?? 0) - (returned._sum.total ?? 0), gst: paidOnPurchases },
    gst: { collected: gst, paidOnPurchases, net: gst - paidOnPurchases },
    money: { in: moneyIn, out: moneyOut, totalIn: sum(moneyIn), totalOut: sum(moneyOut) },
  };
}

function toExpenseDTO(e: Prisma.ExpenseGetPayload<object>): ExpenseDTO {
  return {
    id: e.id,
    category: e.category,
    amount: e.amount,
    date: e.date.toISOString(),
    paymentMode: e.paymentMode,
    note: e.note,
    refType: e.refType,
  };
}

export async function listExpenses(
  shopId: string,
  q: DateRange & { category?: string; page: number; pageSize: number },
): Promise<Paginated<ExpenseDTO>> {
  const { start, end } = toInstantRange(q);
  const where: Prisma.ExpenseWhereInput = {
    shopId,
    date: { gte: start, lt: end },
    ...(q.category ? { category: q.category } : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.expense.count({ where }),
    prisma.expense.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { items: rows.map(toExpenseDTO), total, page: q.page, pageSize: q.pageSize };
}

/** Categories this shop has used before, most used first (for the category picker). */
export async function usedExpenseCategories(shopId: string): Promise<string[]> {
  const rows = await prisma.expense.groupBy({
    by: ['category'],
    where: { shopId },
    _count: { category: true },
    orderBy: { _count: { category: 'desc' } },
    take: 30,
  });
  return rows.map((r) => r.category);
}

export async function createExpense(auth: Auth, input: CreateExpenseInput): Promise<ExpenseDTO> {
  return prisma.$transaction(async (tx) => {
    const e = await tx.expense.create({
      data: {
        shopId: auth.shopId,
        category: input.category,
        amount: input.amount,
        date: parseBillDate(input.date),
        paymentMode: input.paymentMode,
        note: input.note || null,
        createdById: auth.userId,
      },
    });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'expense.create',
      entity: 'Expense',
      entityId: e.id,
      data: { category: e.category, amount: e.amount },
    });
    return toExpenseDTO(e);
  });
}

/**
 * Deleting a mistaken expense. The audit log keeps what was deleted.
 * Expenses created by another module (salary payments, later) must be undone there,
 * so the two records cannot disagree.
 */
export async function deleteExpense(auth: Auth, id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const e = await tx.expense.findFirst({ where: { id, shopId: auth.shopId } });
    if (!e) throw notFound('Expense not found');
    if (e.refType) throw badRequest('This expense was created automatically. Undo it where it was made.');
    await tx.expense.delete({ where: { id } });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'expense.delete',
      entity: 'Expense',
      entityId: id,
      data: { category: e.category, amount: e.amount, date: e.date.toISOString(), note: e.note },
    });
  });
}
