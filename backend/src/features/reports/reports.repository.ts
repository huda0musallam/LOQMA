import { getPrisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ReportReason, ReportStatus } from '../../generated/prisma/enums.js';

// What the reporting organization sees: its own words, the target and the admin's answer. The
// writer, the deciding admin and any contact detail are left out.
const reportSelect = {
  id: true,
  reason: true,
  description: true,
  status: true,
  reservationId: true,
  resolutionNote: true,
  resolvedAt: true,
  createdAt: true,
  listing: { select: { id: true, title: true } },
  reportedOrganization: { select: { id: true, name: true, type: true } },
} satisfies Prisma.ReportSelect;

// What an admin needs to review a report: how to reach both organizations, who wrote it, the
// reservation it is about and who decided.
const adminSelect = {
  ...reportSelect,
  reportedOrganization: {
    select: { id: true, name: true, type: true, status: true, phone: true },
  },
  reporterOrganization: { select: { id: true, name: true, type: true, phone: true } },
  reporter: { select: { id: true, fullName: true } },
  reservation: { select: { id: true, status: true, quantity: true, receivedQuantity: true } },
  resolvedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.ReportSelect;

export type ReportRecord = Prisma.ReportGetPayload<{ select: typeof reportSelect }>;
export type AdminReportRecord = Prisma.ReportGetPayload<{ select: typeof adminSelect }>;

/** Newest first; `id` breaks ties so pages stay stable. */
const newestFirst = [
  { createdAt: 'desc' },
  { id: 'asc' },
] satisfies Prisma.ReportOrderByWithRelationInput[];

export const reportsRepository = {
  create: (data: {
    reporterOrganizationId: string;
    reporterId: string;
    reportedOrganizationId: string;
    listingId: string;
    reservationId: string | null;
    reason: ReportReason;
    description: string;
  }) => getPrisma().report.create({ data, select: { id: true } }),

  /**
   * Open reports of one organization about exactly this target: a reservation, or the listing as
   * a whole (`reservationId: null`).
   */
  countOpen: (target: {
    reporterOrganizationId: string;
    listingId: string;
    reservationId: string | null;
  }) => getPrisma().report.count({ where: { ...target, status: 'OPEN' } }),

  /** A report as its writer sees it; null when it belongs to another organization. */
  findForReporter: (id: string, organizationId: string) =>
    getPrisma().report.findFirst({
      where: { id, reporterOrganizationId: organizationId },
      select: reportSelect,
    }),

  listForReporter: async (filters: {
    organizationId: string;
    status?: ReportStatus | undefined;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.ReportWhereInput = {
      reporterOrganizationId: filters.organizationId,
      ...(filters.status ? { status: filters.status } : {}),
    };
    const [items, total] = await Promise.all([
      getPrisma().report.findMany({
        where,
        select: reportSelect,
        orderBy: newestFirst,
        skip: filters.skip,
        take: filters.take,
      }),
      getPrisma().report.count({ where }),
    ]);
    return { items, total };
  },

  findForAdmin: (id: string) =>
    getPrisma().report.findUnique({ where: { id }, select: adminSelect }),

  listForAdmin: async (filters: {
    status?: ReportStatus | undefined;
    reason?: ReportReason | undefined;
    reportedOrganizationId?: string | undefined;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.ReportWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.reason ? { reason: filters.reason } : {}),
      ...(filters.reportedOrganizationId
        ? { reportedOrganizationId: filters.reportedOrganizationId }
        : {}),
    };
    const [items, total] = await Promise.all([
      getPrisma().report.findMany({
        where,
        select: adminSelect,
        orderBy: newestFirst,
        skip: filters.skip,
        take: filters.take,
      }),
      getPrisma().report.count({ where }),
    ]);
    return { items, total };
  },

  /**
   * Conditional update: records the decision only while the report is still OPEN. Returns the
   * number of rows changed (0 when another admin decided first).
   */
  decide: async (
    id: string,
    decision: {
      status: Exclude<ReportStatus, 'OPEN'>;
      resolutionNote: string;
      resolvedAt: Date;
      resolvedById: string;
    },
  ): Promise<number> => {
    const { count } = await getPrisma().report.updateMany({
      where: { id, status: 'OPEN' },
      data: decision,
    });
    return count;
  },
};
