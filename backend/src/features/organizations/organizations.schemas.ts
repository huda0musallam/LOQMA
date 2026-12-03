import { z } from 'zod';
import { OrganizationStatus } from '../../generated/prisma/enums.js';
import { optionalText, paginationShape } from '../../lib/schemas.js';

export const listOrganizationsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(OrganizationStatus, { error: 'حالة المنظمة غير صالحة.' }).optional(),
});

export type ListOrganizationsQuery = z.output<typeof listOrganizationsQuerySchema>;

const MIN_REASON_LENGTH = 5;

// PENDING is not a decision: an organization never goes back to the review queue here.
export const reviewDecisionSchema = z
  .strictObject({
    status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED'], { error: 'القرار غير صالح.' }),
    reason: optionalText('سبب القرار', 500),
  })
  .refine((decision) => decision.status === 'APPROVED' || decision.reason !== null, {
    path: ['reason'],
    error: 'سبب القرار مطلوب عند الرفض أو التعليق.',
  })
  .refine(
    (decision) =>
      decision.status === 'APPROVED' ||
      decision.reason === null ||
      decision.reason.length >= MIN_REASON_LENGTH,
    { path: ['reason'], error: `سبب القرار يجب ألا يقل عن ${MIN_REASON_LENGTH} أحرف.` },
  );

export type ReviewDecision = z.output<typeof reviewDecisionSchema>;
