import { z } from 'zod';

// Must match the Unit enum in schema.prisma.
export const UNITS = [
  'PCS', 'KG', 'G', 'L', 'ML', 'BOX', 'PACKET', 'DOZEN',
  'METER', 'FOOT', 'PAIR', 'SET', 'ROLL', 'BAG', 'BOTTLE', 'STRIP', 'TABLET',
] as const;
export type Unit = (typeof UNITS)[number];
export const unitSchema = z.enum(UNITS);

// GST rates in BASIS POINTS (1% = 100) so they stay integers.
// GST 2.0 (Sept 2025): main slabs are 5% and 18%, 40% for luxury/sin goods,
// 0.25% / 3% for special items (rough diamonds, gold).
export const GST_RATES = [0, 25, 300, 500, 1800, 4000] as const;
export const formatGstRate = (bp: number) => `${bp / 100}%`;

/** Money in paise: whole number, not negative, below ₹1 crore per unit. */
export const paiseSchema = z.number().int().min(0).max(1_000_000_000);

/** Quantity: up to 3 decimal places (1.250 kg). */
export const quantitySchema = z
  .number()
  .min(0)
  .max(100_000_000)
  .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, 'Use at most 3 decimal places');

export const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

// No .default() values here on purpose: the update schema is .partial(), and a
// default would silently overwrite fields the user did not send.
const productFields = {
  name: z.string().trim().min(1, 'Enter a product name').max(120),
  // Category by NAME: if it does not exist yet, the server creates it.
  // That is how sections "fill themselves" from bills later.
  categoryName: optionalText(60),
  unit: unitSchema,
  salePrice: paiseSchema,
  costPrice: paiseSchema,
  mrp: paiseSchema.nullable().optional(),
  gstRate: z.number().int().min(0).max(4000),
  hsnCode: optionalText(10),
  barcode: optionalText(40),
  sku: optionalText(40),
  reorderLevel: quantitySchema,
};

export const createProductSchema = z.object({
  ...productFields,
  openingStock: quantitySchema,
});
export type CreateProductInput = z.infer<typeof createProductSchema>;

// Stock is NOT editable here. It only changes through movements.
export const updateProductSchema = z.object(productFields).partial();
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const ADJUSTMENT_KINDS = ['ADD', 'REMOVE', 'DAMAGE'] as const;
export const stockAdjustmentSchema = z.object({
  kind: z.enum(ADJUSTMENT_KINDS),
  quantity: quantitySchema.refine((v) => v > 0, 'Enter a quantity above 0'),
  note: z.string().trim().max(200).optional(),
});
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
});
