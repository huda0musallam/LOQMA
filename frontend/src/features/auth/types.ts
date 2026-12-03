import { z } from 'zod';

export const roleSchema = z.enum(['RESTAURANT', 'BAKERY', 'CHARITY', 'ADMIN']);
export const publicRoleSchema = z.enum(['RESTAURANT', 'BAKERY', 'CHARITY']);
export const organizationStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']);
export const governorateSchema = z.enum(['DAMASCUS','RIF_DIMASHQ','ALEPPO','HOMS','HAMA','LATAKIA','TARTUS','IDLIB','RAQQA','DEIR_EZ_ZOR','HASAKAH','DARAA','SUWAYDA','QUNEITRA']);
export const userSchema = z.object({
  id: z.string(), fullName: z.string(), email: z.string().email(), role: roleSchema,
  organization: z.object({ id: z.string(), name: z.string(), status: organizationStatusSchema, phone: z.string(), governorate: z.string(), district: z.string(), neighborhood: z.string().nullable(), address: z.string(), buildingDetails: z.string().nullable() }).nullable(),
});
export type User = z.infer<typeof userSchema>;
export type Role = z.infer<typeof roleSchema>;
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;

export function normalizeSyrianPhone(phone:string):string {
  const digits=phone.replace(/[٠-٩]/g,digit=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[\s()-]/g,'');
  if(digits.startsWith('+963'))return digits;
  if(digits.startsWith('00963'))return `+${digits.slice(2)}`;
  if(digits.startsWith('963'))return `+${digits}`;
  if(digits.startsWith('0'))return `+963${digits.slice(1)}`;
  return digits;
}

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'أدخل الاسم الكامل (حرفان على الأقل)').max(100, 'يجب ألا يتجاوز الاسم ١٠٠ حرف'),
  organizationName: z.string().trim().min(2, 'أدخل اسم الجهة (حرفان على الأقل)').max(150, 'يجب ألا يتجاوز الاسم ١٥٠ حرفاً'),
  email: z.string().trim().email('أدخل بريداً إلكترونياً صالحاً').max(254, 'يجب ألا يتجاوز البريد ٢٥٤ حرفاً'),
  password: z.string().min(8, 'كلمة المرور ٨ أحرف على الأقل').max(128, 'يجب ألا تتجاوز كلمة المرور ١٢٨ حرفاً'),
  phone: z.string().trim().min(7, 'أدخل رقم هاتف صحيحاً').max(24, 'أدخل رقم هاتف صحيحاً').regex(/^[+٠-٩0-9\s()-]+$/, 'أدخل رقماً سورياً بصيغة صحيحة'),
  role: publicRoleSchema, governorate: governorateSchema,
  district: z.string().trim().min(1, 'أدخل المنطقة').max(80, 'يجب ألا تتجاوز المنطقة ٨٠ حرفاً'),
  neighborhood: z.string().trim().max(80, 'يجب ألا يتجاوز الحي ٨٠ حرفاً').nullable(),
  address: z.string().trim().min(5, 'العنوان ٥ أحرف على الأقل').max(250, 'يجب ألا يتجاوز العنوان ٢٥٠ حرفاً'),
  buildingDetails: z.string().trim().max(200, 'يجب ألا تتجاوز تفاصيل البناء ٢٠٠ حرف').nullable(),
});
export type RegisterInput = z.infer<typeof registerSchema>;
