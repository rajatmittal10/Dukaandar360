import { z } from 'zod';
import { optionalText, paiseSchema, quantitySchema, unitSchema } from './inventory';

/** Ways WE pay a supplier. (CREDIT is not a payment, it means "unpaid".) */
export const PAYMENT_OUT_MODES = ['CASH', 'UPI', 'BANK', 'CARD'] as const;
export type PaymentOutMode = (typeof PAYMENT_OUT_MODES)[number];
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');

// ── Suppliers ──
export const createSupplierSchema = z.object({
  name: z.string().trim().min(1, 'Enter a supplier name').max(100),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\- ]{6,15}$/, 'Enter a valid phone number')
    .nullable()
    .optional()
    .or(z.literal('')),
  gstin: optionalText(15),
});
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export const updateSupplierSchema = createSupplierSchema.partial();

export const supplierPaymentSchema = z.object({
  amount: paiseSchema.refine((v) => v > 0, 'Enter an amount'),
  mode: z.enum(PAYMENT_OUT_MODES),
  date: isoDate,
  note: z.string().trim().max(200).optional(),
});
export type SupplierPaymentInput = z.infer<typeof supplierPaymentSchema>;

// ── Purchases ──

/** A product that does not exist yet, created while entering the bill. */
export const newProductOnBillSchema = z.object({
  name: z.string().trim().min(1, 'Enter the product name').max(120),
  categoryName: optionalText(60),
  unit: unitSchema,
  salePrice: paiseSchema,
  gstRate: z.number().int().min(0).max(4000),
  hsnCode: optionalText(10),
});

export const purchaseItemSchema = z
  .object({
    productId: z.string().max(40).optional(),
    newProduct: newProductOnBillSchema.optional(),
    quantity: quantitySchema.refine((v) => v > 0, 'Quantity must be above 0'),
    unitCost: paiseSchema, // per unit, BEFORE GST
    gstRate: z.number().int().min(0).max(4000),
  })
  .refine((i) => !!i.productId !== !!i.newProduct, 'Pick a product or add a new one on each line');

export const createPurchaseSchema = z.object({
  // Supplier by id (picked) or by name (typed new). Both empty = no supplier (e.g. bought at the mandi).
  supplierId: z.string().max(40).nullable().optional(),
  supplierName: optionalText(100),
  billNumber: optionalText(40),
  billDate: isoDate,
  items: z.array(purchaseItemSchema).min(1, 'Add at least one item').max(200),
  adjustment: z.number().int().min(-10_000_000).max(10_000_000), // round-off / discount
  paidAmount: paiseSchema,
  paymentMode: z.enum(PAYMENT_OUT_MODES),
});
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

// ── Fixing a saved purchase ──

/** Edit: change the bill number/date, round-off, and each line's quantity, rate or GST.
 *  A line left out is removed. New items go in a new purchase. */
export const updatePurchaseSchema = z.object({
  billNumber: optionalText(40),
  billDate: isoDate,
  adjustment: z.number().int().min(-10_000_000).max(10_000_000),
  items: z
    .array(
      z.object({
        id: z.string().max(40),
        quantity: quantitySchema.refine((v) => v > 0, 'Quantity must be above 0'),
        unitCost: paiseSchema,
        gstRate: z.number().int().min(0).max(4000),
      }),
    )
    .min(1, 'Keep at least one item. To remove everything, cancel the purchase.')
    .max(200),
});
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;

/** Send some goods back to the supplier. */
export const purchaseReturnSchema = z.object({
  date: isoDate,
  note: z.string().trim().max(200).optional(),
  items: z
    .array(
      z.object({
        purchaseItemId: z.string().max(40),
        quantity: quantitySchema.refine((v) => v > 0, 'Quantity must be above 0'),
      }),
    )
    .min(1, 'Enter how many to return')
    .max(200),
});
export type PurchaseReturnInput = z.infer<typeof purchaseReturnSchema>;
