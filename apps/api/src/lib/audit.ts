import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

interface AuditInput {
  shopId: string;
  userId?: string;
  action: string; // "product.create", "stock.adjust" ...
  entity: string;
  entityId?: string;
  data?: Prisma.InputJsonValue;
}

/**
 * Records who did what. Written in the SAME transaction as the change itself,
 * so there is never a change without its audit row (or an audit row for a
 * change that was rolled back). Helps a shop owner catch staff mistakes or theft.
 */
export async function writeAudit(tx: Tx, a: AuditInput) {
  await tx.auditLog.create({ data: a });
}
