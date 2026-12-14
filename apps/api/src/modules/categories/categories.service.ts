import type { Prisma } from '@prisma/client';
import type { CategoryDTO } from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { conflict } from '../../lib/errors';

type Tx = Prisma.TransactionClient;

export async function listCategories(shopId: string): Promise<CategoryDTO[]> {
  const rows = await prisma.category.findMany({
    where: { shopId },
    orderBy: { name: 'asc' },
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  return rows.map((c) => ({ id: c.id, name: c.name, productCount: c._count.products }));
}

export async function createCategory(shopId: string, name: string): Promise<CategoryDTO> {
  const existing = await findByName(prisma, shopId, name);
  if (existing) throw conflict(`Category "${existing.name}" already exists`);
  const c = await prisma.category.create({ data: { shopId, name } });
  return { id: c.id, name: c.name, productCount: 0 };
}

/** Case-insensitive: "snacks" and "Snacks" are the same category. */
function findByName(db: Tx, shopId: string, name: string) {
  return db.category.findFirst({ where: { shopId, name: { equals: name, mode: 'insensitive' } } });
}

/**
 * Turns a category NAME into an id, creating the category if needed.
 *  undefined -> undefined (caller does not want to change it)
 *  null / "" -> null      (remove category)
 *  "Snacks"  -> id of existing or newly created "Snacks"
 */
export async function resolveCategory(
  tx: Tx,
  shopId: string,
  name: string | null | undefined,
): Promise<string | null | undefined> {
  if (name === undefined) return undefined;
  if (name === null || name.trim() === '') return null;

  const existing = await findByName(tx, shopId, name);
  if (existing) return existing.id;
  const created = await tx.category.create({ data: { shopId, name: name.trim() } });
  return created.id;
}
