import { Prisma, type MovementType } from '@prisma/client';
import { badRequest } from './errors';

type Tx = Prisma.TransactionClient;

interface MovementInput {
  shopId: string;
  productId: string;
  type: MovementType;
  /** Signed: +5 adds stock, -5 removes stock. */
  quantity: number;
  unitCost?: number | null;
  refType?: string;
  refId?: string;
  note?: string;
  userId?: string;
  /** Sales may allow selling into negative (stock not entered yet). Adjustments may not. */
  allowNegative?: boolean;
}

/**
 * THE ONLY place stock changes. Must be called inside a transaction (tx).
 *
 * 1. Atomically increments Product.currentStock. "UPDATE ... SET stock = stock + x"
 *    runs inside the database, so two cashiers selling at the same moment cannot
 *    overwrite each other (no read-modify-write race in JavaScript).
 * 2. Writes a StockMovement row: the permanent ledger entry.
 * 3. If stock would go negative and that is not allowed, throws, and the whole
 *    transaction rolls back: the increment AND the ledger row are both undone.
 */
export async function recordMovement(tx: Tx, m: MovementInput): Promise<Prisma.Decimal> {
  if (m.quantity === 0) throw badRequest('Quantity cannot be zero');
  const qty = new Prisma.Decimal(m.quantity);

  const product = await tx.product.update({
    where: { id: m.productId, shopId: m.shopId }, // shopId: can never touch another shop's product
    data: { currentStock: { increment: qty } },
    select: { name: true, currentStock: true },
  });

  if (!m.allowNegative && product.currentStock.isNegative()) {
    throw badRequest(`Not enough stock of ${product.name}`);
  }

  await tx.stockMovement.create({
    data: {
      shopId: m.shopId,
      productId: m.productId,
      type: m.type,
      quantity: qty,
      unitCost: m.unitCost ?? null,
      refType: m.refType,
      refId: m.refId,
      note: m.note,
      createdById: m.userId,
    },
  });

  return product.currentStock;
}
