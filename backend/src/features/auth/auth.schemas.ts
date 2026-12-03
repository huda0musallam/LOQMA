import { z } from 'zod';
import { Governorate } from '../../generated/prisma/enums.js';
import { normalizeSyrianPhone } from '../../lib/phone.js';
import { optionalText, requiredText } from '../../lib/schemas.js';

const MAX_PASSWORD_LENGTH = 128;

const emailSchema = z
  .string({ error: 'البريد الإلكتروني مطلوب.' })
  .trim()
  .toLowerCase()
  .max(254, 'البريد الإلكتروني طويل جداً.')
  .pipe(z.email({ error: 'البريد الإلكتروني غير صالح.' }));

const phoneSchema = z
  .string({ error: 'رقم الهاتف مطلوب.' })
  .max(30, 'رقم الهاتف غير صالح.')
  .transform((value, ctx) => {
    const normalized = normalizeSyrianPhone(value);
    if (!normalized) {
      ctx.issues.push({
        code: 'custom',
        message: 'رقم الهاتف غير صالح. أدخل رقماً سورياً مثل 0944123456.',
        input: value,
      });
      return z.NEVER;
    }
    return normalized;
  });

/** Required trimmed text with a minimum length; an empty value reports the `tooShort` message. */
function boundedText(label: string, min: number, max: number, tooShort: string) {
  return z
    .string({ error: `${label} مطلوب.` })
    .trim()
    .min(min, tooShort)
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`);
}

// Step 1 of registration: who is in charge, the organization's name and the kind of account.
// Everything else is asked after sign-in (profileSchema). ADMIN is not an account type: there is
// no public admin registration.
export const registerSchema = z.strictObject({
  fullName: boundedText('الاسم الكامل', 2, 100, 'الاسم الكامل يجب ألا يقل عن حرفين.'),
  organizationName: boundedText('اسم المنظمة', 2, 150, 'اسم المنظمة يجب ألا يقل عن حرفين.'),
  email: emailSchema,
  password: z
    .string({ error: 'كلمة المرور مطلوبة.' })
    .min(8, 'كلمة المرور يجب ألا تقل عن 8 أحرف.')
    .max(MAX_PASSWORD_LENGTH, `كلمة المرور يجب ألا تتجاوز ${MAX_PASSWORD_LENGTH} حرفاً.`),
  accountType: z.enum(['DONOR', 'CHARITY'], { error: 'نوع الحساب غير صالح.' }),
});

export type RegisterInput = z.output<typeof registerSchema>;

// Step 2: the details that complete the account. Whether `establishmentType` is required depends
// on the account type, so the service checks it.
export const profileSchema = z.strictObject({
  establishmentType: z
    .enum(['RESTAURANT', 'BAKERY'], { error: 'نوع المنشأة غير صالح.' })
    .optional(),
  phone: phoneSchema,
  governorate: z.enum(Governorate, { error: 'المحافظة غير صالحة.' }),
  district: requiredText('المدينة أو المنطقة', 80),
  neighborhood: optionalText('الحي', 80),
  address: boundedText('العنوان', 5, 250, 'العنوان يجب ألا يقل عن 5 أحرف.'),
  buildingDetails: optionalText('تفاصيل البناء', 200),
});

export type ProfileInput = z.output<typeof profileSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema,
  // No strength rules here: they belong to registration. The cap only bounds the hashing work.
  password: z
    .string({ error: 'كلمة المرور مطلوبة.' })
    .min(1, 'كلمة المرور مطلوبة.')
    .max(MAX_PASSWORD_LENGTH, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'),
});

export type LoginInput = z.output<typeof loginSchema>;

/** Input of the create-admin script. Admin accounts are never created through the API. */
export const adminAccountSchema = z.strictObject({
  email: emailSchema,
  fullName: boundedText('الاسم الكامل', 2, 100, 'الاسم الكامل يجب ألا يقل عن حرفين.'),
  password: z
    .string({ error: 'كلمة المرور مطلوبة.' })
    .min(12, 'كلمة مرور المدير يجب ألا تقل عن 12 حرفاً.')
    .max(MAX_PASSWORD_LENGTH, `كلمة المرور يجب ألا تتجاوز ${MAX_PASSWORD_LENGTH} حرفاً.`),
});

export type AdminAccountInput = z.output<typeof adminAccountSchema>;
