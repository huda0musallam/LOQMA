import { z } from 'zod';

export const roleSchema = z.enum(['DONOR', 'RESTAURANT', 'BAKERY', 'CHARITY', 'ADMIN']);
export const accountTypeSchema = z.enum(['DONOR', 'CHARITY']);
export const organizationStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']);
export const governorateSchema = z.enum([
  'DAMASCUS', 'RIF_DIMASHQ', 'ALEPPO', 'HOMS', 'HAMA', 'LATAKIA', 'TARTUS',
  'IDLIB', 'RAQQA', 'DEIR_EZ_ZOR', 'HASAKAH', 'DARAA', 'SUWAYDA', 'QUNEITRA',
]);

const nullableString = z.string().nullable();
const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  status: organizationStatusSchema,
  phone: nullableString,
  governorate: governorateSchema.nullable(),
  district: nullableString,
  neighborhood: nullableString,
  address: nullableString,
  buildingDetails: nullableString,
});

export const userSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  role: roleSchema,
  accountType: accountTypeSchema.nullable(),
  profileCompleted: z.boolean(),
  organization: organizationSchema.nullable(),
}).refine((user) => (user.role === 'ADMIN') === (user.organization === null));

export type User = z.infer<typeof userSchema>;
export type Role = z.infer<typeof roleSchema>;
export type AccountType = z.infer<typeof accountTypeSchema>;
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;
export type Governorate = z.infer<typeof governorateSchema>;

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'البريد الإلكتروني غير صالح.' }));
export const registerSchema = z.strictObject({
  fullName: z.string().trim().min(2, 'الاسم الكامل يجب ألا يقل عن حرفين.').max(100),
  organizationName: z.string().trim().min(2, 'اسم الجهة يجب ألا يقل عن حرفين.').max(150),
  email: emailSchema,
  password: z.string().min(8, 'كلمة المرور يجب ألا تقل عن 8 أحرف.').max(128),
  accountType: accountTypeSchema,
});
export type RegisterInput = z.output<typeof registerSchema>;

const phonePattern = /^[+٠-٩0-9\s\-().]+$/;
export function normalizeSyrianPhone(input: string): string | null {
  const compact = input.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660)).replace(/[\s\-().]/g, '');
  let national: string;
  if (compact.startsWith('+963')) national = compact.slice(4);
  else if (compact.startsWith('00963')) national = compact.slice(5);
  else if (compact.startsWith('963')) national = compact.slice(3);
  else if (compact.startsWith('0')) national = compact.slice(1);
  else return null;
  return /^(?:9\d{8}|[1-5]\d{7,8})$/.test(national) ? `+963${national}` : null;
}
export function isValidSyrianPhone(input: string) {
  return input.length <= 30 && phonePattern.test(input) && normalizeSyrianPhone(input) !== null;
}
