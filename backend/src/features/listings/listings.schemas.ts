import { z } from 'zod';
import {
  FoodCategory,
  Governorate,
  ListingStatus,
  QuantityUnit,
} from '../../generated/prisma/enums.js';
import { optionalText, paginationShape, requiredText } from '../../lib/schemas.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Syria has used UTC+3 all year since 2022 (no daylight saving time), so a fixed offset is
 * exact and does not depend on the server's time zone. If that changes, compute the day with
 * Intl and the `Asia/Damascus` zone instead.
 */
const SYRIA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;
/** A donor's clock may run slightly ahead of the server's. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/** ISO 8601 date and time with a time zone (`Z` or an offset), parsed to a Date. */
function dateTime(label: string) {
  return z.iso
    .datetime({ offset: true, error: `${label} يجب أن يكون تاريخاً ووقتاً صالحين.` })
    .transform((value) => new Date(value));
}

/** An optional date; a missing value becomes null (unknown). */
function optionalDateTime(label: string) {
  return dateTime(label)
    .nullish()
    .transform((value) => value ?? null);
}

function positiveInt(label: string, max: number) {
  const notAnInteger = `${label} يجب أن يكون رقماً صحيحاً.`;
  return z
    .number({ error: notAnInteger })
    .int(notAnInteger)
    .min(1, `${label} يجب أن يكون 1 على الأقل.`)
    .max(max, `${label} يجب ألا يتجاوز ${max}.`);
}

/** Optional text filter in a query string; an empty value means "no filter". */
function textFilter(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);
}

// Everything a donor states about a donation. The server alone controls the status, the
// available quantity and the owning organization, so they are not accepted here.
const donationShape = {
  title: requiredText('عنوان التبرع', 120),
  description: optionalText('الوصف', 1000),
  category: z.enum(FoodCategory, { error: 'تصنيف الطعام غير صالح.' }),
  totalQuantity: positiveInt('الكمية', 10_000),
  quantityUnit: z.enum(QuantityUnit, { error: 'وحدة الكمية غير صالحة.' }),
  servings: positiveInt('عدد الأشخاص الذين يكفيهم الطعام', 100_000),
  ingredients: requiredText('المكونات', 1000),
  // Optional on purpose: what the donor does not state stays unknown (null), never "none".
  allergens: optionalText('مسببات الحساسية', 500),
  preparedAt: optionalDateTime('وقت التحضير'),
  storageConditions: optionalText('ظروف التخزين', 500),
  pickupStartAt: optionalDateTime('بداية وقت الاستلام'),
  pickupDeadline: dateTime('آخر موعد للاستلام'),
};

export interface Schedule {
  pickupStartAt: Date | null;
  pickupDeadline: Date;
  preparedAt: Date | null;
}

export interface ScheduleIssue {
  field: keyof Schedule;
  message: string;
}

/**
 * The latest pickup deadline a donation may have at `now`: the midnight that ends the current
 * day in Syria. Surplus food is collected on the day it is offered.
 */
export function endOfSyrianDay(now: Date): Date {
  const syrianDay = Math.floor((now.getTime() + SYRIA_UTC_OFFSET_MS) / DAY_MS);
  return new Date((syrianDay + 1) * DAY_MS - SYRIA_UTC_OFFSET_MS);
}

/**
 * The time rules of a donation. Used when publishing (by the schema below) and when editing
 * (by the service, on the stored values merged with the changes).
 */
export function scheduleIssues(schedule: Schedule, now: Date): ScheduleIssue[] {
  const issues: ScheduleIssue[] = [];
  const deadline = schedule.pickupDeadline.getTime();

  if (deadline <= now.getTime()) {
    issues.push({
      field: 'pickupDeadline',
      message: 'آخر موعد للاستلام يجب أن يكون في المستقبل.',
    });
  } else if (deadline > endOfSyrianDay(now).getTime()) {
    issues.push({
      field: 'pickupDeadline',
      message:
        'آخر موعد للاستلام يجب ألا يتجاوز الساعة 12 منتصف الليل من اليوم نفسه (بتوقيت سوريا).',
    });
  }
  if (schedule.pickupStartAt && schedule.pickupStartAt.getTime() >= deadline) {
    issues.push({
      field: 'pickupStartAt',
      message: 'بداية وقت الاستلام يجب أن تسبق آخر موعد للاستلام.',
    });
  }
  if (schedule.preparedAt && schedule.preparedAt.getTime() > now.getTime() + CLOCK_SKEW_MS) {
    issues.push({ field: 'preparedAt', message: 'وقت التحضير لا يمكن أن يكون في المستقبل.' });
  }
  return issues;
}

export const createDonationSchema = z.strictObject(donationShape).superRefine((donation, ctx) => {
  // Zod runs this even when a field failed to parse; an unparsed date is reported by its own
  // field, and the time rules have nothing to compare.
  const dates = [donation.pickupDeadline, donation.pickupStartAt, donation.preparedAt];
  if (!dates.every((date) => date === null || date instanceof Date)) return;

  for (const issue of scheduleIssues(donation, new Date())) {
    ctx.addIssue({ code: 'custom', path: [issue.field], message: issue.message });
  }
});

export type CreateDonationInput = z.output<typeof createDonationSchema>;

// PATCH: a missing field is left unchanged; null clears an optional field. The time rules need
// the stored values too, so the service checks them.
export const updateDonationSchema = z
  .strictObject(donationShape)
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { error: 'لا توجد تغييرات لحفظها.' });

export type UpdateDonationInput = z.output<typeof updateDonationSchema>;

export const searchDonationsQuerySchema = z.object({
  ...paginationShape,
  search: textFilter(100),
  category: z.enum(FoodCategory, { error: 'تصنيف الطعام غير صالح.' }).optional(),
  governorate: z.enum(Governorate, { error: 'المحافظة غير صالحة.' }).optional(),
  district: textFilter(80),
  minQuantity: z.coerce
    .number({ error: 'الحد الأدنى للكمية يجب أن يكون رقماً صحيحاً.' })
    .int('الحد الأدنى للكمية يجب أن يكون رقماً صحيحاً.')
    .min(1, 'الحد الأدنى للكمية يجب أن يكون 1 على الأقل.')
    .max(10_000)
    .optional(),
  status: z.enum(ListingStatus, { error: 'حالة التبرع غير صالحة.' }).default('AVAILABLE'),
});

export type SearchDonationsQuery = z.output<typeof searchDonationsQuerySchema>;

export const myDonationsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(ListingStatus, { error: 'حالة التبرع غير صالحة.' }).optional(),
});

export type MyDonationsQuery = z.output<typeof myDonationsQuerySchema>;
