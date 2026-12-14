import type { Prisma } from '@prisma/client';
import type { PurchaseReturnDTO } from '@ims/shared';

// Shape of a return as sent to the app. Shared by the purchase and supplier pages.
export const returnInclude = {
  items: { include: { purchaseItem: { select: { unit: true } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.PurchaseReturnInclude;

export function toReturnDTO(r: Prisma.PurchaseReturnGetPayload<{ include: typeof returnInclude }>): PurchaseReturnDTO {
  return {
    id: r.id,
    purchaseId: r.purchaseId,
    date: r.date.toISOString(),
    total: r.total,
    note: r.note,
    items: r.items.map((i) => ({ name: i.name, quantity: i.quantity.toNumber(), unit: i.purchaseItem.unit, lineTotal: i.lineTotal })),
  };
}
