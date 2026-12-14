import { z } from 'zod';
import { BUSINESS_TYPES } from '../business';

// These schemas are used by BOTH the React forms and the Express API.
// One source of truth: if a rule changes here, frontend and backend change together.

const emailRule = z.string().trim().toLowerCase().email('Enter a valid email');
const passwordRule = z.string().min(8, 'Use at least 8 characters').max(72, 'Password is too long');

export const signupSchema = z.object({
  shopName: z.string().trim().min(2, 'Business name is too short').max(100),
  businessType: z.enum(BUSINESS_TYPES, { message: 'Pick what you sell' }),
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: emailRule,
  password: passwordRule,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ── App logins for staff, made by the owner on a staff member's page ──

export const staffLoginSchema = z.object({ email: emailRule, password: passwordRule });
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

export const staffPasswordSchema = z.object({ password: passwordRule });

export const staffLoginStatusSchema = z.object({ isActive: z.boolean() });
