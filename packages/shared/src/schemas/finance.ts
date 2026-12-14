import { z } from 'zod';
import { paiseSchema } from './inventory';
import { PAYMENT_OUT_MODES } from './purchases';

/** Suggested expense categories. Any other name can be typed too. */
export const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Salary',
  'Transport',
  'Phone & Internet',
  'Repairs & Maintenance',
  'Packaging',
  'Tea & Refreshments',
  'Bank Charges',
  'Other',
] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');

export const createExpenseSchema = z.object({
  category: z.string().trim().min(1, 'Pick a category').max(60),
  amount: paiseSchema.refine((v) => v > 0, 'Enter an amount'),
  date: isoDate,
  paymentMode: z.enum(PAYMENT_OUT_MODES),
  note: z.string().trim().max(200).optional(),
});
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

/** A period, as two dates from the date pickers (both days included). */
export const dateRangeSchema = z
  .object({ from: isoDate, to: isoDate })
  .refine((r) => r.from <= r.to, { message: '"From" must be before "To"', path: ['to'] });
export type DateRange = z.infer<typeof dateRangeSchema>;
