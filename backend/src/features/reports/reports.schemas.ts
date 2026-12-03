import { z } from 'zod';
import { ReportReason, ReportStatus } from '../../generated/prisma/enums.js';
import { paginationShape, requiredText } from '../../lib/schemas.js';

const MIN_DESCRIPTION_LENGTH = 10;
const MIN_NOTE_LENGTH = 5;

// The reporter states what happened and about what. Who the report is about, its status and the
// decision are set by the server.
export const createReportSchema = z
  .strictObject({
    donationId: z.uuid({ error: 'معرّف التبرع غير صالح.' }).optional(),
    reservationId: z.uuid({ error: 'معرّف الحجز غير صالح.' }).optional(),
    reason: z.enum(ReportReason, { error: 'سبب البلاغ غير صالح.' }),
    description: requiredText('وصف البلاغ', 1000).min(
      MIN_DESCRIPTION_LENGTH,
      `وصف البلاغ يجب ألا يقل عن ${MIN_DESCRIPTION_LENGTH} أحرف.`,
    ),
  })
  .refine((report) => (report.donationId === undefined) !== (report.reservationId === undefined), {
    path: ['donationId'],
    error: 'حدّد ما تبلّغ عنه: تبرع أو حجز، واحداً فقط.',
  })
  .refine((report) => report.reason !== 'NO_SHOW' || report.reservationId !== undefined, {
    path: ['reason'],
    error: 'بلاغ عدم الحضور يكون عن حجز محدد.',
  });

export type CreateReportInput = z.output<typeof createReportSchema>;

export const myReportsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(ReportStatus, { error: 'حالة البلاغ غير صالحة.' }).optional(),
});

export type MyReportsQuery = z.output<typeof myReportsQuerySchema>;

export const adminReportsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(ReportStatus, { error: 'حالة البلاغ غير صالحة.' }).optional(),
  reason: z.enum(ReportReason, { error: 'سبب البلاغ غير صالح.' }).optional(),
  /** The organization the reports are about. */
  organizationId: z.uuid({ error: 'معرّف المنظمة غير صالح.' }).optional(),
});

export type AdminReportsQuery = z.output<typeof adminReportsQuerySchema>;

// OPEN is not a decision: a decided report never goes back to the queue. The note is required
// for both decisions because the reporter reads it as the answer to the report.
export const reportDecisionSchema = z.strictObject({
  status: z.enum(['RESOLVED', 'DISMISSED'], { error: 'القرار غير صالح.' }),
  note: requiredText('ملاحظة القرار', 500).min(
    MIN_NOTE_LENGTH,
    `ملاحظة القرار يجب ألا تقل عن ${MIN_NOTE_LENGTH} أحرف.`,
  ),
});

export type ReportDecision = z.output<typeof reportDecisionSchema>;
