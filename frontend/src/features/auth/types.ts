import { z } from 'zod';

export const roleSchema = z.enum(['RESTAURANT', 'BAKERY', 'CHARITY', 'ADMIN']);
export const publicRoleSchema = z.enum(['RESTAURANT', 'BAKERY', 'CHARITY']);
export const organizationStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']);
export const governorateSchema = z.enum([
  'DAMASCUS',
  'RIF_DIMASHQ',
  'ALEPPO',
  'HOMS',
  'HAMA',
  'LATAKIA',
  'TARTUS',
  'IDLIB',
  'RAQQA',
  'DEIR_EZ_ZOR',
  'HASAKAH',
  'DARAA',
  'SUWAYDA',
  'QUNEITRA',
]);

const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  status: organizationStatusSchema,
  phone: z.string(),
  governorate: governorateSchema,
  district: z.string(),
  neighborhood: z.string().nullable(),
  address: z.string(),
  buildingDetails: z.string().nullable(),
});

export const userSchema = z
  .object({
    id: z.string().uuid(),
    fullName: z.string(),
    email: z.string().email(),
    role: roleSchema,
    organization: organizationSchema.nullable(),
  })
  .refine((user) => (user.role === 'ADMIN' ? user.organization === null : user.organization !== null));

export type User = z.infer<typeof userSchema>;
export type Role = z.infer<typeof roleSchema>;
export type PublicRole = z.infer<typeof publicRoleSchema>;
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;
export type Governorate = z.infer<typeof governorateSchema>;

const phonePattern = /^[+٠-٩0-9\s\-().]+$/;

export function normalizeSyrianPhone(input: string): string | null {
  const compact = input
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\s\-().]/g, '');

  let nationalNumber: string;
  if (compact.startsWith('+963')) nationalNumber = compact.slice(4);
  else if (compact.startsWith('00963')) nationalNumber = compact.slice(5);
  else if (compact.startsWith('963')) nationalNumber = compact.slice(3);
  else if (compact.startsWith('0')) nationalNumber = compact.slice(1);
  else return null;

  return /^(?:9\d{8}|[1-5]\d{7,8})$/.test(nationalNumber)
    ? `+963${nationalNumber}`
    : null;
}

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'البريد الإلكتروني طويل جداً.')
  .pipe(z.email({ error: 'البريد الإلكتروني غير صالح.' }));

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`)
    .nullish()
    .transform((value) => value || null);

export const registerSchema = z.strictObject({
  fullName: z.string().trim().min(2, 'الاسم الكامل يجب ألا يقل عن حرفين.').max(100),
  organizationName: z.string().trim().min(2, 'اسم المنظمة يجب ألا يقل عن حرفين.').max(150),
  email: emailSchema,
  password: z.string().min(8, 'كلمة المرور يجب ألا تقل عن 8 أحرف.').max(128),
  phone: z
    .string()
    .max(30, 'رقم الهاتف غير صالح.')
    .refine((phone) => phonePattern.test(phone) && normalizeSyrianPhone(phone) !== null, {
      message: 'رقم الهاتف غير صالح. أدخل رقماً سورياً مثل 0944123456.',
    }),
  role: publicRoleSchema,
  governorate: governorateSchema,
  district: z.string().trim().min(1, 'المدينة أو المنطقة مطلوبة.').max(80),
  neighborhood: optionalText(80, 'الحي'),
  address: z.string().trim().min(5, 'العنوان يجب ألا يقل عن 5 أحرف.').max(250),
  buildingDetails: optionalText(200, 'تفاصيل البناء'),
});

export type RegisterInput = z.output<typeof registerSchema>;
