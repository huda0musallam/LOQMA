import { z } from 'zod';
import { emailSchema, requiredText } from '../../lib/schemas.js';
import {
  organizationProfileShape,
  organizationTypeSchema,
} from '../organizations/organizations.schemas.js';

export const PASSWORD_MIN_LENGTH = 10;

const passwordSchema = z
  .string({ error: 'كلمة المرور مطلوبة.' })
  .min(PASSWORD_MIN_LENGTH, `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل.`)
  .max(128, 'كلمة المرور يجب ألا تتجاوز 128 حرفاً.');

/** Public registration creates an organization member only; there is no admin registration. */
export const registerSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  fullName: requiredText('الاسم الكامل', 100),
  organization: z.strictObject({ type: organizationTypeSchema, ...organizationProfileShape }),
});
export type RegisterInput = z.output<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string({ error: 'كلمة المرور مطلوبة.' }).min(1, 'كلمة المرور مطلوبة.').max(128),
});
export type LoginInput = z.output<typeof loginSchema>;
