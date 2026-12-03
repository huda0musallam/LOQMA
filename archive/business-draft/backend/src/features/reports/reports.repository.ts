import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ReportReason, ReportStatus } from '../../generated/prisma/enums.js';

const reportSelect = {
  id: true,
  reason: true,
  description: true,
  status: true,
  resolutionNote: true,
  resolvedAt: true,
  createdAt: true,
  listingId: true,
  reservationId: true,
  reporter: {
    select: {
      id: true,
      fullName: true,
      organization: { select: { id: true, name: true, type: true } },
    },
  },
  reportedOrganization: {
    select: { id: true, name: true, type: true, verificationStatus: true },
  },
  listing: { select: { id: true, title: true, status: true } },
  resolvedBy: { select: { id: true, fullName: true } },
} as const satisfies Prisma.ReportSelect;

export const reportsRepository = {
  create: (
    tx: Tx,
    data: {
      reporterId: string;
      reportedOrganizationId: string;
      listingId: string | null;
      reservationId: string | null;
      reason: ReportReason;
      description: string;
    },
  ) => tx.report.create({ data, select: { id: true } }),

  findById: (id: string) => getPrisma().report.findUnique({ where: { id }, select: reportSelect }),

  findStatus: (id: string) =>
    getPrisma().report.findUnique({ where: { id }, select: { id: true, status: true } }),

  resolveIfOpen: async (
    tx: Tx,
    id: string,
    data: { status: ReportStatus; resolutionNote: string; resolvedById: string; resolvedAt: Date },
  ) => (await tx.report.updateMany({ where: { id, status: 'OPEN' }, data })).count === 1,

  list: async (filter: { reporterId?: string; status?: ReportStatus; skip: number; take: number }) => {
    const where: Prisma.ReportWhereInput = { reporterId: filter.reporterId, status: filter.status };
    const [items, total] = await Promise.all([
      getPrisma().report.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        select: reportSelect,
      }),
      getPrisma().report.count({ where }),
    ]);
    return { items, total };
  },

  organizationExists: async (id: string) =>
    (await getPrisma().organization.count({ where: { id } })) > 0,
};
