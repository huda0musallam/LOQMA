import { z } from 'zod';
import { OrganizationType, VerificationStatus } from '../../generated/prisma/enums.js';
import {
  governorateSchema,
  optionalText,
  paginationShape,
  requiredText,
  syrianPhoneSchema,
} from '../../lib/schemas.js';

/** Organization details submitted for verification (registration and resubmission). */
export const organizationProfileShape = {
  name: requiredText('اسم المنظمة', 150),
  description: optionalText('نبذة عن المنظمة', 1000),
  phone: syrianPhoneSchema,
  governorate: governorateSchema,
  city: requiredText('المدينة أو المنطقة', 100),
  area: requiredText('الحي', 100),
  streetOrLandmark: requiredText('الشارع أو أقرب معلم', 200),
  buildingDetails: optionalText('تفاصيل البناء', 200),
};

export const organizationTypeSchema = z.enum(OrganizationType, { error: 'نوع المنظمة غير صالح.' });

/** Full resubmission of the organization's details (only while pending or rejected). */
export const updateOrganizationSchema = z.strictObject(organizationProfileShape);
export type OrganizationProfileInput = z.output<typeof updateOrganizationSchema>;

export const adminOrganizationsQuerySchema = z.object({
  status: z.enum(VerificationStatus).optional(),
  type: organizationTypeSchema.optional(),
  ...paginationShape,
});

const NOTE_REQUIRED = new Set(['REJECT', 'SUSPEND']);

export const organizationDecisionSchema = z
  .strictObject({
    decision: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'REINSTATE'], {
      error: 'القرار غير صالح.',
    }),
    note: z.string().trim().max(1000, 'الملاحظة يجب ألا تتجاوز 1000 حرف.').optional(),
  })
  .superRefine((value, ctx) => {
    if (NOTE_REQUIRED.has(value.decision) && !value.note) {
      ctx.addIssue({ code: 'custom', path: ['note'], message: 'يجب ذكر سبب القرار.' });
    }
  });
export type OrganizationDecision = z.output<typeof organizationDecisionSchema>;
