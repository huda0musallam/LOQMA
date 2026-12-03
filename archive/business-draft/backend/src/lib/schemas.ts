import { z } from 'zod';
import { Governorate } from '../generated/prisma/enums.js';

// Reusable Zod building blocks. Messages are Arabic because the frontend shows them to users.

const ARABIC_DIGITS = /[٠-٩]/g;

/** Converts Arabic-Indic digits (٠-٩) to ASCII so users can type numbers either way. */
export function normalizeDigits(value: string): string {
  return value.replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

export const idParamSchema = z.object({ id: z.uuid({ error: 'المعرّف غير صالح.' }) });

export const paginationShape = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
};

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function toSkipTake(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Required trimmed text. */
export function requiredText(label: string, max: number) {
  return z
    .string({ error: `${label} مطلوب.` })
    .trim()
    .min(1, `${label} مطلوب.`)
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`);
}

/** Optional trimmed text; empty or missing becomes null. */
export function optionalText(label: string, max: number) {
  return z
    .string({ error: `${label} يجب أن يكون نصاً.` })
    .trim()
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`)
    .nullish()
    .transform((value) => (value ? value : null));
}

export function positiveInt(label: string, max: number) {
  return z
    .number({ error: `${label} يجب أن يكون رقماً.` })
    .int(`${label} يجب أن يكون عدداً صحيحاً.`)
    .min(1, `${label} يجب أن يكون 1 على الأقل.`)
    .max(max, `${label} يجب ألا يتجاوز ${max}.`);
}

export const emailSchema = z
  .string({ error: 'البريد الإلكتروني مطلوب.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'البريد الإلكتروني غير صالح.' }).max(254));

const SYRIAN_PHONE = /^(?:\+963|00963|0)([1-9]\d{7,8})$/;

/**
 * Syrian phone numbers: local (0944123456, 011 2345678) or international (+963 944 123 456,
 * 00963…). Spaces, dashes, parentheses and Arabic-Indic digits are accepted. Stored as E.164.
 */
export const syrianPhoneSchema = z
  .string({ error: 'رقم الهاتف مطلوب.' })
  .transform((value) => normalizeDigits(value).replace(/[\s\-().]/g, ''))
  .pipe(
    z
      .string()
      .regex(SYRIAN_PHONE, 'رقم الهاتف غير صالح. مثال: 0944123456 أو 963944123456+.')
      .transform((value) => `+963${SYRIAN_PHONE.exec(value)?.[1] ?? ''}`),
  );

export const governorateSchema = z.enum(Governorate, { error: 'المحافظة غير صالحة.' });

/** ISO 8601 date-time string with offset, e.g. 2026-12-03T18:00:00+03:00. */
export function dateTime(label: string) {
  return z
    .string({ error: `${label} مطلوب.` })
    .pipe(z.iso.datetime({ offset: true, error: `${label} غير صالح.` }))
    .transform((value) => new Date(value));
}
