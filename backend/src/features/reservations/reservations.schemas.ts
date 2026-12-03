import { z } from 'zod';
import { ReservationStatus } from '../../generated/prisma/enums.js';
import { optionalText, paginationShape } from '../../lib/schemas.js';

function quantity(label: string, min: number) {
  const notAnInteger = `${label} يجب أن تكون رقماً صحيحاً.`;
  return z
    .number({ error: notAnInteger })
    .int(notAnInteger)
    .min(min, `${label} يجب ألا تقل عن ${min}.`)
    .max(10_000, `${label} يجب ألا تتجاوز 10000.`);
}

// The charity states what it wants and nothing else: the status, the organization and the
// received quantity are set by the server.
export const createReservationSchema = z.strictObject({
  donationId: z.uuid({ error: 'معرّف التبرع غير صالح.' }),
  quantity: quantity('الكمية المطلوبة', 1),
  notes: optionalText('الملاحظات', 500),
});

export type CreateReservationInput = z.output<typeof createReservationSchema>;

// Zero is a valid answer: the charity may have received nothing usable. The upper limit is the
// reserved quantity, which the service checks.
export const confirmReceiptSchema = z.strictObject({
  receivedQuantity: quantity('الكمية المستلمة', 0),
});

export type ConfirmReceiptInput = z.output<typeof confirmReceiptSchema>;

export const myReservationsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(ReservationStatus, { error: 'حالة الحجز غير صالحة.' }).optional(),
  donationId: z.uuid({ error: 'معرّف التبرع غير صالح.' }).optional(),
});

export type MyReservationsQuery = z.output<typeof myReservationsQuerySchema>;

export const adminReservationsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(ReservationStatus, { error: 'حالة الحجز غير صالحة.' }).optional(),
  donationId: z.uuid({ error: 'معرّف التبرع غير صالح.' }).optional(),
  /** An organization on either side: the charity that reserved, or the donor. */
  organizationId: z.uuid({ error: 'معرّف المنظمة غير صالح.' }).optional(),
});

export type AdminReservationsQuery = z.output<typeof adminReservationsQuerySchema>;
