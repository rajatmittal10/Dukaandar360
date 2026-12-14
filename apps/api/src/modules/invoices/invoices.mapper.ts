import type { Prisma } from '@prisma/client';
import type { InvoiceListItemDTO } from '@ims/shared';

// Shared by the invoices and customers modules, so both return the same shape.
export const invoiceListInclude = {
  customer: { select: { id: true, name: true, phone: true } },
  _count: { select: { items: true } },
} satisfies Prisma.InvoiceInclude;

export function toInvoiceListDTO(i: Prisma.InvoiceGetPayload<{ include: typeof invoiceListInclude }>): InvoiceListItemDTO {
  return {
    id: i.id,
    invoiceNumber: i.invoiceNumber,
    date: i.date.toISOString(),
    customer: i.customer,
    customerName: i.customerName,
    itemCount: i._count.items,
    total: i.total,
    paidAmount: i.paidAmount,
    paymentMode: i.paymentMode,
    status: i.status,
  };
}
