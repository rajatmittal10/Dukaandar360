import { z } from 'zod';
import { optionalText, paiseSchema, quantitySchema } from './inventory';
import { PAYMENT_OUT_MODES } from './purchases';

/** How a customer pays at the counter. CREDIT = udhaar (pay later, maybe part now). */
export const SALE_PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'CREDIT'] as const;
export type SalePaymentMode = (typeof SALE_PAYMENT_MODES)[number];

/** 10-digit Indian mobile number. The UI strips spaces and +91 before sending. */
export const mobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');

export const createInvoiceSchema = z
  .object({
    customerId: z.string().max(40).nullable().optional(),
    customerName: optionalText(80),
    customerPhone: mobileSchema.nullable().optional(),
    items: z
      .array(
        z.object({
          productId: z.string().max(40),
          quantity: quantitySchema.refine((v) => v > 0, 'Quantity must be above 0'),
          unitPrice: paiseSchema, // GST included
        }),
      )
      .min(1, 'Add at least one item')
      .max(300),
    discount: paiseSchema,
    paymentMode: z.enum(SALE_PAYMENT_MODES),
    // Only for CREDIT: how much the customer paid now (in cash). Other modes = paid in full.
    paidAmount: paiseSchema,
  })
  .superRefine((v, ctx) => {
    if (v.paymentMode === 'CREDIT' && !v.customerId && !v.customerPhone) {
      ctx.addIssue({ code: 'custom', path: ['customerPhone'], message: "Credit needs the customer's mobile number" });
    }
  });
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Enter the customer name').max(80),
  phone: mobileSchema.nullable().optional(),
});
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const customerPaymentSchema = z.object({
  amount: paiseSchema.refine((v) => v > 0, 'Enter an amount'),
  mode: z.enum(PAYMENT_OUT_MODES),
  date: isoDate,
  note: z.string().trim().max(200).optional(),
});
export type CustomerPaymentInput = z.infer<typeof customerPaymentSchema>;

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UPI_ID = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export const shopSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Business name is too short').max(100),
  address: optionalText(200),
  phone: optionalText(20),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(GSTIN, 'GSTIN should look like 22AAAAA0000A1Z5')
    .nullable()
    .optional()
    .or(z.literal('')),
  state: optionalText(40),
  upiId: z.string().trim().regex(UPI_ID, 'UPI ID should look like name@bank').nullable().optional().or(z.literal('')),
});
export type ShopSettingsInput = z.infer<typeof shopSettingsSchema>;
