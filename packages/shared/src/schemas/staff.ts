import { z } from 'zod';
import { optionalText, paiseSchema } from './inventory';
import { PAYMENT_OUT_MODES } from './purchases';
import { mobileSchema } from './sales';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
const isoMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a month');

export const ATTENDANCE_STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const employeeSchema = z.object({
  name: z.string().trim().min(1, 'Enter the name').max(80),
  phone: mobileSchema.nullable().optional(),
  jobTitle: optionalText(40),
  monthlySalary: paiseSchema.refine((v) => v > 0, 'Enter the monthly salary'),
  dailyHours: z.number().min(1, 'At least 1 hour').max(24),
  weeklyOff: z.number().int().min(0).max(6).nullable(),
  joinedOn: isoDate,
});
export type EmployeeInput = z.infer<typeof employeeSchema>;

export const attendanceSchema = z.object({
  date: isoDate,
  status: z.enum(ATTENDANCE_STATUSES),
  /** "HH:MM" in shop (India) time, or null to clear. */
  checkIn: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  checkOut: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  note: z.string().trim().max(200).optional(),
});
export type AttendanceInput = z.infer<typeof attendanceSchema>;

export const advanceSchema = z.object({
  amount: paiseSchema.refine((v) => v > 0, 'Enter an amount'),
  date: isoDate,
  mode: z.enum(PAYMENT_OUT_MODES),
  note: z.string().trim().max(200).optional(),
});
export type AdvanceInput = z.infer<typeof advanceSchema>;

export const paySalarySchema = z.object({
  month: isoMonth,
  mode: z.enum(PAYMENT_OUT_MODES),
  note: z.string().trim().max(200).optional(),
});
export type PaySalaryInput = z.infer<typeof paySalarySchema>;
