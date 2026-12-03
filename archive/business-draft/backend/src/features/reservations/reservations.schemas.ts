import { z } from 'zod';
import { ReservationStatus } from '../../generated/prisma/enums.js';
import { optionalText, paginationShape, positiveInt } from '../../lib/schemas.js';

export const createReservationSchema = z.strictObject({
  quantity: positiveInt('عدد الوجبات المطلوب', 10_000),
});

export const cancelReservationSchema = z.strictObject({
  reason: optionalText('سبب الإلغاء', 500),
});

export const confirmReceiptSchema = z.strictObject({
  receivedQuantity: z
    .number({ error: 'الكمية المستلمة يجب أن تكون رقماً.' })
    .int('الكمية المستلمة يجب أن تكون عدداً صحيحاً.')
    .min(0, 'الكمية المستلمة لا يمكن أن تكون سالبة.')
    .max(10_000),
  notes: optionalText('ملاحظات الاستلام', 1000),
});
export type ConfirmReceiptInput = z.output<typeof confirmReceiptSchema>;

export const myReservationsQuerySchema = z.object({
  scope: z.enum(['active', 'history']).default('active'),
  ...paginationShape,
});

export const adminReservationsQuerySchema = z.object({
  status: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(ReservationStatus).optional(),
  ),
  ...paginationShape,
});
