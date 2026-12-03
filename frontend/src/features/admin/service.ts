import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';
import { governorateSchema, organizationStatusSchema } from '@/features/auth/types';

const organizationTypeSchema = z.enum(['DONOR', 'RESTAURANT', 'BAKERY', 'CHARITY']);
const organizationSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: organizationTypeSchema,
  status: organizationStatusSchema,
  profileCompleted: z.boolean(),
  phone: z.string().nullable(),
  governorate: governorateSchema.nullable(),
  district: z.string().nullable(),
  createdAt: z.string().datetime(),
});

const organizationDetailSchema = organizationSummarySchema.extend({
  neighborhood: z.string().nullable(),
  address: z.string().nullable(),
  buildingDetails: z.string().nullable(),
  users: z.array(z.object({ id: z.string().uuid(), fullName: z.string(), email: z.string().email() })),
  history: z.array(z.object({
    id: z.string().uuid(),
    type: z.enum(['ORGANIZATION_APPROVED', 'ORGANIZATION_REJECTED', 'ORGANIZATION_SUSPENDED', 'DONATION_REMOVED']),
    reason: z.string().nullable(),
    donationId: z.string().uuid().nullable(),
    createdAt: z.string().datetime(),
    admin: z.object({ id: z.string().uuid(), fullName: z.string() }),
  })),
});

const organizationsPageSchema = z.object({
  items: z.array(organizationSummarySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export type OrganizationSummary = z.infer<typeof organizationSummarySchema>;
export type OrganizationDetail = z.infer<typeof organizationDetailSchema>;

export async function getAdminOrganizations(page: number, pageSize: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ status: 'PENDING', page: String(page), pageSize: String(pageSize) });
  return apiRequest(`/api/admin/organizations?${query}`, organizationsPageSchema, { signal });
}

export async function getAdminOrganization(id: string, signal?: AbortSignal) {
  return apiRequest(`/api/admin/organizations/${encodeURIComponent(id)}`, organizationDetailSchema, { signal });
}

export const organizationDecisionSchema = z.strictObject({
  status: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().min(5).max(500).optional(),
}).refine((decision) => decision.status === 'APPROVED' || Boolean(decision.reason), {
  path: ['reason'],
});

export type OrganizationDecision = z.output<typeof organizationDecisionSchema>;

export async function decideAdminOrganization(id: string, decision: OrganizationDecision) {
  const body = organizationDecisionSchema.parse(decision);
  return apiRequest(`/api/admin/organizations/${encodeURIComponent(id)}/status`, organizationDetailSchema, {
    method: 'PATCH',
    body,
  });
}

const summaryPageSchema = z.object({
  items: z.array(z.unknown()),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

const firstPage = 'page=1&pageSize=1';

export async function getAdminOverview(signal?: AbortSignal) {
  const [organizations, reports, donations, reservations] = await Promise.all([
    apiRequest(`/api/admin/organizations?${firstPage}&status=PENDING`, summaryPageSchema, { signal }),
    apiRequest(`/api/admin/reports?${firstPage}&status=OPEN`, summaryPageSchema, { signal }),
    apiRequest(`/api/admin/donations?${firstPage}`, summaryPageSchema, { signal }),
    apiRequest(`/api/admin/reservations?${firstPage}`, summaryPageSchema, { signal }),
  ]);

  return {
    pendingOrganizations: organizations.total,
    openReports: reports.total,
    donations: donations.total,
    reservations: reservations.total,
  };
}
