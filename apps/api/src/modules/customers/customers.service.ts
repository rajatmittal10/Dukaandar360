import type { Prisma } from '@prisma/client';
import type {
  CreateCustomerInput,
  CustomerDetailDTO,
  CustomerDTO,
  CustomerPaymentInput,
  InvoiceListItemDTO,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { parseBillDate } from '../../lib/dates';
import { invoiceListInclude, toInvoiceListDTO } from '../invoices/invoices.mapper';

type Tx = Prisma.TransactionClient;
interface Auth {
  userId: string;
  shopId: string;
}

const customerInclude = {
  _count: { select: { invoices: { where: { status: { not: 'CANCELLED' } } } } },
  invoices: {
    where: { status: { not: 'CANCELLED' } },
    orderBy: { date: 'desc' },
    take: 1,
    select: { date: true },
  },
} satisfies Prisma.CustomerInclude;

function toCustomerDTO(c: Prisma.CustomerGetPayload<{ include: typeof customerInclude }>): CustomerDTO {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    balance: c.balance,
    invoiceCount: c._count.invoices,
    lastInvoiceAt: c.invoices[0]?.date.toISOString() ?? null,
  };
}

export async function listCustomers(shopId: string, search?: string, duesOnly = false): Promise<CustomerDTO[]> {
  const rows = await prisma.customer.findMany({
    where: {
      shopId,
      ...(duesOnly ? { balance: { gt: 0 } } : {}),
      ...(search
        ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { phone: { startsWith: search } }] }
        : {}),
    },
    include: customerInclude,
    orderBy: [{ balance: 'desc' }, { name: 'asc' }],
    take: 200,
  });
  return rows.map(toCustomerDTO);
}

export async function getCustomer(shopId: string, id: string): Promise<CustomerDetailDTO> {
  const c = await prisma.customer.findFirst({ where: { id, shopId }, include: customerInclude });
  if (!c) throw notFound('Customer not found');
  const [invoices, payments] = await Promise.all([
    prisma.invoice.findMany({
      where: { shopId, customerId: id },
      orderBy: { date: 'desc' },
      take: 50,
      include: invoiceListInclude,
    }),
    prisma.customerPayment.findMany({ where: { shopId, customerId: id }, orderBy: { date: 'desc' }, take: 50 }),
  ]);
  return {
    customer: toCustomerDTO(c),
    invoices: invoices.map((i): InvoiceListItemDTO => toInvoiceListDTO(i)),
    payments: payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      mode: p.mode,
      date: p.date.toISOString(),
      note: p.note,
      invoiceId: p.invoiceId,
    })),
  };
}

export async function createCustomer(auth: Auth, input: CreateCustomerInput): Promise<CustomerDTO> {
  if (input.phone) {
    const existing = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: auth.shopId, phone: input.phone } } });
    if (existing) throw conflict(`${existing.name} already uses this mobile number`);
  }
  const c = await prisma.customer.create({
    data: { shopId: auth.shopId, name: input.name, phone: input.phone || null },
    include: customerInclude,
  });
  return toCustomerDTO(c);
}

export async function updateCustomer(auth: Auth, id: string, input: Partial<CreateCustomerInput>): Promise<CustomerDTO> {
  const existing = await prisma.customer.findFirst({ where: { id, shopId: auth.shopId } });
  if (!existing) throw notFound('Customer not found');
  if (input.phone && input.phone !== existing.phone) {
    const clash = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: auth.shopId, phone: input.phone } } });
    if (clash) throw conflict(`${clash.name} already uses this mobile number`);
  }
  const c = await prisma.customer.update({
    where: { id },
    data: { name: input.name, ...(input.phone !== undefined ? { phone: input.phone || null } : {}) },
    include: customerInclude,
  });
  return toCustomerDTO(c);
}

/**
 * Finds the customer for a bill:
 *  - picked from the list (customerId)     -> that customer
 *  - mobile number typed                   -> existing khata for that number, or a new one
 *  - nothing / only a name                 -> walk-in (no khata), name printed on the bill only
 */
export async function resolveCustomer(
  tx: Tx,
  shopId: string,
  input: { customerId?: string | null; customerName?: string | null; customerPhone?: string | null },
): Promise<{ id: string; name: string } | null> {
  if (input.customerId) {
    const c = await tx.customer.findFirst({ where: { id: input.customerId, shopId }, select: { id: true, name: true } });
    if (!c) throw badRequest('Customer not found');
    return c;
  }
  if (input.customerPhone) {
    const existing = await tx.customer.findUnique({
      where: { shopId_phone: { shopId, phone: input.customerPhone } },
      select: { id: true, name: true },
    });
    if (existing) return existing;
    return tx.customer.create({
      data: { shopId, phone: input.customerPhone, name: input.customerName?.trim() || 'Customer' },
      select: { id: true, name: true },
    });
  }
  return null;
}

/** Customer paid back (part of) their udhaar. */
export async function recordCustomerPayment(auth: Auth, customerId: string, input: CustomerPaymentInput) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.customer.findFirst({ where: { id: customerId, shopId: auth.shopId } });
    if (!c) throw notFound('Customer not found');
    if (input.amount > c.balance) throw badRequest(`${c.name} owes only ₹${(c.balance / 100).toFixed(2)}`);

    const payment = await tx.customerPayment.create({
      data: {
        shopId: auth.shopId,
        customerId,
        amount: input.amount,
        mode: input.mode,
        date: parseBillDate(input.date),
        note: input.note,
        createdById: auth.userId,
      },
    });
    await tx.customer.update({ where: { id: customerId }, data: { balance: { decrement: input.amount } } });
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'customer.payment',
      entity: 'Customer',
      entityId: customerId,
      data: { amount: input.amount, mode: input.mode },
    });
    return { id: payment.id };
  });
}
