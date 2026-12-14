import { Prisma } from '@prisma/client';
import type {
  CreateProductInput,
  InventorySummary,
  Paginated,
  ProductDetailDTO,
  ProductDTO,
  StockAdjustmentInput,
  UpdateProductInput,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { conflict, notFound } from '../../lib/errors';
import { recordMovement } from '../../lib/stock';
import { writeAudit } from '../../lib/audit';
import { resolveCategory } from '../categories/categories.service';

interface Auth {
  userId: string;
  shopId: string;
}

export const productInclude = { category: { select: { id: true, name: true } } } satisfies Prisma.ProductInclude;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

/** Database row -> API shape. Decimal quantities become plain numbers. */
export function toProductDTO(p: ProductRow): ProductDTO {
  const currentStock = p.currentStock.toNumber();
  const reorderLevel = p.reorderLevel.toNumber();
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    unit: p.unit,
    salePrice: p.salePrice,
    costPrice: p.costPrice,
    mrp: p.mrp,
    gstRate: p.gstRate,
    hsnCode: p.hsnCode,
    barcode: p.barcode,
    sku: p.sku,
    reorderLevel,
    currentStock,
    isLowStock: currentStock <= reorderLevel,
    updatedAt: p.updatedAt.toISOString(),
  };
}

// "Low stock" compares two columns of the same row: currentStock <= reorderLevel.
const lowStockFilter = (): Prisma.ProductWhereInput => ({
  currentStock: { lte: prisma.product.fields.reorderLevel },
});

export interface ListQuery {
  search?: string;
  categoryId?: string;
  lowStock: boolean;
  page: number;
  pageSize: number;
}

export async function listProducts(shopId: string, q: ListQuery): Promise<Paginated<ProductDTO>> {
  const where: Prisma.ProductWhereInput = {
    shopId,
    isActive: true,
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.lowStock ? lowStockFilter() : {}),
    ...(q.search
      ? {
          OR: [
            { name: { contains: q.search, mode: 'insensitive' } },
            { sku: q.search },
            { barcode: q.search }, // a scanned barcode matches exactly
          ],
        }
      : {}),
  };

  // count + page in one round trip
  const [total, rows] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { name: 'asc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);

  return { items: rows.map(toProductDTO), total, page: q.page, pageSize: q.pageSize };
}

export async function getInventorySummary(shopId: string): Promise<InventorySummary> {
  const active = { shopId, isActive: true };
  const [totalProducts, lowStockCount, outOfStockCount, valueRows] = await Promise.all([
    prisma.product.count({ where: active }),
    prisma.product.count({ where: { ...active, ...lowStockFilter() } }),
    prisma.product.count({ where: { ...active, currentStock: { lte: 0 } } }),
    // Multiplying two columns is easier in plain SQL. Tagged template = parameterised
    // query, so shopId is sent separately and SQL injection is impossible.
    prisma.$queryRaw<{ value: bigint }[]>`
      SELECT COALESCE(SUM(ROUND("currentStock" * "costPrice")), 0)::bigint AS value
      FROM "Product"
      WHERE "shopId" = ${shopId} AND "isActive" = true AND "currentStock" > 0`,
  ]);

  return { totalProducts, lowStockCount, outOfStockCount, stockValue: Number(valueRows[0]?.value ?? 0) };
}

export async function getProduct(shopId: string, id: string): Promise<ProductDetailDTO> {
  const product = await prisma.product.findFirst({ where: { id, shopId, isActive: true }, include: productInclude });
  if (!product) throw notFound('Product not found');

  const movements = await prisma.stockMovement.findMany({
    where: { shopId, productId: id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return {
    product: toProductDTO(product),
    movements: movements.map((m) => ({
      id: m.id,
      type: m.type,
      quantity: m.quantity.toNumber(),
      unitCost: m.unitCost,
      note: m.note,
      refType: m.refType,
      refId: m.refId,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

type Db = Prisma.TransactionClient | typeof prisma;

async function assertNameFree(db: Db, shopId: string, name: string, exceptId?: string) {
  const clash = await db.product.findFirst({
    where: { shopId, name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { isActive: true },
  });
  if (clash) {
    throw conflict(
      clash.isActive
        ? `A product named "${name}" already exists`
        : `An archived product is already named "${name}". Use a different name.`,
    );
  }
}

export async function createProduct(auth: Auth, input: CreateProductInput): Promise<ProductDTO> {
  return prisma.$transaction((tx) => createProductTx(tx, auth, input));
}

/**
 * Creates a product inside an EXISTING transaction. Used by the product form
 * and by purchases (a new item typed on a supplier bill), so both follow the
 * same rules: unique name, category by name, opening stock through the ledger.
 */
export async function createProductTx(
  tx: Prisma.TransactionClient,
  auth: Auth,
  input: CreateProductInput,
): Promise<ProductDTO> {
  await assertNameFree(tx, auth.shopId, input.name);
  const { openingStock, categoryName, ...fields } = input;

  const categoryId = await resolveCategory(tx, auth.shopId, categoryName);
  const created = await tx.product.create({
    data: { ...fields, shopId: auth.shopId, categoryId: categoryId ?? null },
  });

  // Opening stock goes through the ledger like everything else.
  if (openingStock > 0) {
    await recordMovement(tx, {
      shopId: auth.shopId,
      productId: created.id,
      type: 'OPENING',
      quantity: openingStock,
      unitCost: fields.costPrice,
      note: 'Opening stock',
      userId: auth.userId,
    });
  }

  await writeAudit(tx, {
    shopId: auth.shopId,
    userId: auth.userId,
    action: 'product.create',
    entity: 'Product',
    entityId: created.id,
    data: { name: created.name, openingStock },
  });

  return toProductDTO(await tx.product.findUniqueOrThrow({ where: { id: created.id }, include: productInclude }));
}

export async function updateProduct(auth: Auth, id: string, input: UpdateProductInput): Promise<ProductDTO> {
  const existing = await prisma.product.findFirst({ where: { id, shopId: auth.shopId, isActive: true } });
  if (!existing) throw notFound('Product not found');
  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    await assertNameFree(prisma, auth.shopId, input.name, id);
  }

  const { categoryName, ...fields } = input;
  return prisma.$transaction(async (tx) => {
    const categoryId = await resolveCategory(tx, auth.shopId, categoryName);
    const updated = await tx.product.update({
      where: { id },
      data: { ...fields, ...(categoryId !== undefined ? { categoryId } : {}) },
      include: productInclude,
    });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'product.update',
      entity: 'Product',
      entityId: id,
      data: input as Prisma.InputJsonValue,
    });
    return toProductDTO(updated);
  });
}

/**
 * "Delete" = archive. Old invoices still point at this product, and its stock
 * history must stay for accounts, so we never hard-delete it.
 */
export async function archiveProduct(auth: Auth, id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.product.updateMany({
      where: { id, shopId: auth.shopId, isActive: true },
      data: { isActive: false },
    });
    if (count === 0) throw notFound('Product not found');
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'product.archive', entity: 'Product', entityId: id });
  });
}

/** Manual stock correction: counted shelf stock, damaged goods, etc. */
export async function adjustStock(auth: Auth, id: string, input: StockAdjustmentInput) {
  const signed = input.kind === 'ADD' ? input.quantity : -input.quantity;
  const type = input.kind === 'DAMAGE' ? 'DAMAGE' : 'ADJUSTMENT';

  return prisma.$transaction(async (tx) => {
    const exists = await tx.product.findFirst({ where: { id, shopId: auth.shopId, isActive: true }, select: { id: true } });
    if (!exists) throw notFound('Product not found');

    const stock = await recordMovement(tx, {
      shopId: auth.shopId,
      productId: id,
      type,
      quantity: signed,
      note: input.note,
      userId: auth.userId,
    });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'stock.adjust',
      entity: 'Product',
      entityId: id,
      data: { kind: input.kind, quantity: input.quantity, note: input.note ?? null },
    });
    return { currentStock: stock.toNumber() };
  });
}
