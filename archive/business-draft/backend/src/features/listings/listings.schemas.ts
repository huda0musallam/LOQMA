import { z } from 'zod';
import { FoodCategory, ListingStatus } from '../../generated/prisma/enums.js';
import {
  dateTime,
  governorateSchema,
  optionalText,
  paginationShape,
  positiveInt,
  requiredText,
} from '../../lib/schemas.js';

export const MAX_PICKUP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const listingShape = {
  title: requiredText('عنوان الإعلان', 120),
  category: z.enum(FoodCategory, { error: 'تصنيف الطعام غير صالح.' }),
  description: optionalText('الوصف', 1000),
  totalQuantity: positiveInt('عدد الوجبات', 10_000),
  servesPeople: positiveInt('عدد الأشخاص الذين تكفيهم الوجبات', 100_000),
  pickupDeadline: dateTime('آخر موعد للاستلام'),
  pickupInstructions: optionalText('تعليمات الاستلام', 500),
  ingredients: requiredText('المكونات', 1000),
  // Required so the donor states known allergens explicitly (e.g. "لا توجد مسببات معروفة").
  allergens: requiredText('مسببات الحساسية المعروفة', 500),
  // Optional: only when known. Never filled in by the platform.
  preparedAt: dateTime('وقت التحضير')
    .nullish()
    .transform((value) => value ?? null),
  storageInfo: optionalText('ظروف التخزين', 500),
};

function checkDates(
  value: { pickupDeadline?: Date; preparedAt?: Date | null },
  ctx: z.RefinementCtx,
): void {
  const now = Date.now();
  const deadline = value.pickupDeadline?.getTime();
  if (deadline !== undefined) {
    if (deadline <= now) {
      ctx.addIssue({
        code: 'custom',
        path: ['pickupDeadline'],
        message: 'آخر موعد للاستلام يجب أن يكون في المستقبل.',
      });
    } else if (deadline > now + MAX_PICKUP_WINDOW_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['pickupDeadline'],
        message: 'آخر موعد للاستلام يجب أن يكون خلال 7 أيام.',
      });
    }
  }
  const prepared = value.preparedAt?.getTime();
  if (prepared !== undefined) {
    if (prepared > now + CLOCK_SKEW_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['preparedAt'],
        message: 'وقت التحضير لا يمكن أن يكون في المستقبل.',
      });
    } else if (deadline !== undefined && prepared >= deadline) {
      ctx.addIssue({
        code: 'custom',
        path: ['preparedAt'],
        message: 'وقت التحضير يجب أن يسبق آخر موعد للاستلام.',
      });
    }
  }
}

export const createListingSchema = z.strictObject(listingShape).superRefine(checkDates);
export type CreateListingInput = z.output<typeof createListingSchema>;

/** PATCH: only the fields present are changed; unknown fields are rejected. */
export const updateListingSchema = z
  .strictObject(listingShape)
  .partial()
  .superRefine(checkDates)
  .refine((value) => Object.keys(value).length > 0, { message: 'لا توجد تغييرات لحفظها.' });
export type UpdateListingInput = z.output<typeof updateListingSchema>;

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

export const searchListingsQuerySchema = z.object({
  governorate: z.preprocess(emptyToUndefined, governorateSchema.optional()),
  city: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  category: z.preprocess(
    emptyToUndefined,
    z.enum(FoodCategory, { error: 'تصنيف الطعام غير صالح.' }).optional(),
  ),
  minQuantity: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1, 'الحد الأدنى للكمية يجب أن يكون 1 على الأقل.').max(10_000).optional(),
  ),
  ...paginationShape,
});
export type SearchListingsQuery = z.output<typeof searchListingsQuerySchema>;

export const listingStatusQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(ListingStatus).optional()),
  ...paginationShape,
});

export const closeListingSchema = z.strictObject({
  reason: optionalText('السبب', 1000),
});

export const removeListingSchema = z.strictObject({
  note: requiredText('سبب الإزالة', 1000),
});
