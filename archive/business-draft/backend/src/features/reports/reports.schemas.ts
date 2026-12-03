import { z } from 'zod';
import { ReportReason, ReportStatus } from '../../generated/prisma/enums.js';
import { paginationShape, requiredText } from '../../lib/schemas.js';

const optionalId = z.uuid({ error: 'المعرّف غير صالح.' }).optional();

/** A report targets exactly one of: a listing, a reservation, or an organization. */
export const createReportSchema = z
  .strictObject({
    listingId: optionalId,
    reservationId: optionalId,
    organizationId: optionalId,
    reason: z.enum(ReportReason, { error: 'سبب البلاغ غير صالح.' }),
    description: requiredText('تفاصيل البلاغ', 2000),
  })
  .refine(
    (value) =>
      [value.listingId, value.reservationId, value.organizationId].filter(Boolean).length === 1,
    { message: 'حدد موضوع البلاغ: إعلان أو حجز أو منظمة (واحد فقط).', path: ['listingId'] },
  );
export type CreateReportInput = z.output<typeof createReportSchema>;

export const reportsQuerySchema = z.object({
  status: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(ReportStatus).optional(),
  ),
  ...paginationShape,
});

export const resolveReportSchema = z.strictObject({
  outcome: z.enum(['RESOLVED', 'DISMISSED'], { error: 'نتيجة المراجعة غير صالحة.' }),
  resolutionNote: requiredText('الإجراء المتخذ', 1000),
});
export type ResolveReportInput = z.output<typeof resolveReportSchema>;
