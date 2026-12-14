import type { Prisma } from '@prisma/client';
import type {
  CreateSupplierInput,
  PurchaseListItemDTO,
  SupplierDetailDTO,
  SupplierDTO,
  SupplierPaymentInput,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { parseBillDate } from '../../lib/dates';
import { returnInclude, toReturnDTO } from '../purchases/returns.dto';

type Tx = Prisma.TransactionClient;
interface Auth {
  userId: string;
  shopId: string;
}

const supplierInclude = {
  _count: { select: { purchases: { where: { status: 'CONFIRMED' } } } },
  purchases: {
    where: { status: 'CONFIRMED' },
    orderBy: { billDate: 'desc' },
    take: 1,
    select: { billDate: true },
  },
} satisfies Prisma.SupplierInclude;

type SupplierRow = Prisma.SupplierGetPayload<{ include: typeof supplierInclude }>;

function toSupplierDTO(s: SupplierRow): SupplierDTO {
  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    gstin: s.gstin,
    balance: s.balance,
    purchaseCount: s._count.purchases,
    lastPurchaseAt: s.purchases[0]?.billDate.toISOString() ?? null,
  };
}

export async function listSuppliers(shopId: string): Promise<SupplierDTO[]> {
  // Suppliers we owe the most come first: that is what a shop owner checks.
  const rows = await prisma.supplier.findMany({
    where: { shopId },
    include: supplierInclude,
    orderBy: [{ balance: 'desc' }, { name: 'asc' }],
  });
  return rows.map(toSupplierDTO);
}

export async function getSupplier(shopId: string, id: string): Promise<SupplierDetailDTO> {
  const s = await prisma.supplier.findFirst({ where: { id, shopId }, include: supplierInclude });
  if (!s) throw notFound('Supplier not found');

  const [purchases, payments, returns] = await Promise.all([
    prisma.purchase.findMany({
      where: { shopId, supplierId: id, status: 'CONFIRMED' },
      orderBy: { billDate: 'desc' },
      take: 50,
      include: { _count: { select: { items: true } } },
    }),
    prisma.supplierPayment.findMany({ where: { shopId, supplierId: id }, orderBy: { date: 'desc' }, take: 50 }),
    prisma.purchaseReturn.findMany({
      where: { shopId, supplierId: id, purchase: { status: 'CONFIRMED' } },
      include: returnInclude,
      orderBy: { date: 'desc' },
      take: 50,
    }),
  ]);

  return {
    supplier: toSupplierDTO(s),
    purchases: purchases.map(
      (p): PurchaseListItemDTO => ({
        id: p.id,
        billNumber: p.billNumber,
        billDate: p.billDate.toISOString(),
        supplier: { id: s.id, name: s.name },
        itemCount: p._count.items,
        total: p.total,
        paidAmount: p.paidAmount,
        source: p.source,
        hasPhoto: !!p.billImageUrl,
        status: p.status,
        returnedTotal: p.returnedTotal,
      }),
    ),
    returns: returns.map(toReturnDTO),
    payments: payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      mode: p.mode,
      date: p.date.toISOString(),
      note: p.note,
      purchaseId: p.purchaseId,
    })),
  };
}

function findByName(db: Tx | typeof prisma, shopId: string, name: string) {
  return db.supplier.findFirst({ where: { shopId, name: { equals: name.trim(), mode: 'insensitive' } } });
}

export async function createSupplier(auth: Auth, input: CreateSupplierInput): Promise<SupplierDTO> {
  if (await findByName(prisma, auth.shopId, input.name)) throw conflict(`Supplier "${input.name}" already exists`);
  const s = await prisma.supplier.create({
    data: { shopId: auth.shopId, name: input.name, phone: input.phone || null, gstin: input.gstin || null },
    include: supplierInclude,
  });
  return toSupplierDTO(s);
}

export async function updateSupplier(auth: Auth, id: string, input: Partial<CreateSupplierInput>): Promise<SupplierDTO> {
  const existing = await prisma.supplier.findFirst({ where: { id, shopId: auth.shopId } });
  if (!existing) throw notFound('Supplier not found');
  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    if (await findByName(prisma, auth.shopId, input.name)) throw conflict(`Supplier "${input.name}" already exists`);
  }
  const s = await prisma.supplier.update({
    where: { id },
    data: {
      name: input.name,
      ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
      ...(input.gstin !== undefined ? { gstin: input.gstin || null } : {}),
    },
    include: supplierInclude,
  });
  return toSupplierDTO(s);
}

/** Supplier by id (picked from list) or by name (typed; created if new). */
export async function resolveSupplier(
  tx: Tx,
  shopId: string,
  supplierId: string | null | undefined,
  supplierName: string | null | undefined,
): Promise<string | null> {
  if (supplierId) {
    const s = await tx.supplier.findFirst({ where: { id: supplierId, shopId }, select: { id: true } });
    if (!s) throw badRequest('Supplier not found');
    return s.id;
  }
  if (supplierName && supplierName.trim()) {
    const existing = await findByName(tx, shopId, supplierName);
    if (existing) return existing.id;
    const created = await tx.supplier.create({ data: { shopId, name: supplierName.trim() } });
    return created.id;
  }
  return null;
}

/** We paid a supplier (part or all of what we owe). */
export async function recordSupplierPayment(auth: Auth, supplierId: string, input: SupplierPaymentInput) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.supplier.findFirst({ where: { id: supplierId, shopId: auth.shopId } });
    if (!s) throw notFound('Supplier not found');
    if (input.amount > s.balance) {
      throw badRequest(`You owe only ₹${(s.balance / 100).toFixed(2)} to ${s.name}`);
    }

    const payment = await tx.supplierPayment.create({
      data: {
        shopId: auth.shopId,
        supplierId,
        amount: input.amount,
        mode: input.mode,
        date: parseBillDate(input.date),
        note: input.note,
        createdById: auth.userId,
      },
    });
    // Atomic decrement, same idea as stock: no read-modify-write race.
    await tx.supplier.update({ where: { id: supplierId }, data: { balance: { decrement: input.amount } } });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'supplier.payment',
      entity: 'Supplier',
      entityId: supplierId,
      data: { amount: input.amount, mode: input.mode },
    });
    return { id: payment.id };
  });
}
