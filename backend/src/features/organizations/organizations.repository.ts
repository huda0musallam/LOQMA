import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AdminActionType, OrganizationStatus } from '../../generated/prisma/enums.js';

const summarySelect = {
  id: true,
  name: true,
  type: true,
  status: true,
  // The contact details are null until the member completes the profile.
  profileCompletedAt: true,
  phone: true,
  governorate: true,
  district: true,
  createdAt: true,
} satisfies Prisma.OrganizationSelect;

const detailSelect = {
  ...summarySelect,
  neighborhood: true,
  address: true,
  buildingDetails: true,
  users: {
    select: { id: true, fullName: true, email: true },
    orderBy: { createdAt: 'asc' },
  },
  adminActions: {
    select: {
      id: true,
      type: true,
      reason: true,
      // Set for a removed listing only.
      listingId: true,
      createdAt: true,
      admin: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.OrganizationSelect;

export const organizationsRepository = {
  /** Newest first; `id` breaks ties so pages stay stable. */
  list: async ({
    status,
    skip,
    take,
  }: {
    status?: OrganizationStatus;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.OrganizationWhereInput = status ? { status } : {};
    const [items, total] = await Promise.all([
      getPrisma().organization.findMany({
        where,
        select: summarySelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
      getPrisma().organization.count({ where }),
    ]);
    return { items, total };
  },

  findDetail: (id: string) =>
    getPrisma().organization.findUnique({ where: { id }, select: detailSelect }),

  /** What a review decision depends on. */
  findStatus: (id: string) =>
    getPrisma().organization.findUnique({
      where: { id },
      select: { status: true, profileCompletedAt: true },
    }),

  /**
   * Conditional update: changes the status only while it still equals `from`. Returns the number
   * of rows changed (0 when another request changed the status first).
   */
  changeStatus: async (
    tx: Tx,
    id: string,
    from: OrganizationStatus,
    to: OrganizationStatus,
  ): Promise<number> => {
    const { count } = await tx.organization.updateMany({
      where: { id, status: from },
      data: { status: to },
    });
    return count;
  },

  /** The newest of the given kinds of decisions about an organization, without the admin. */
  findLastAction: (organizationId: string, types: AdminActionType[]) =>
    getPrisma().adminAction.findFirst({
      where: { organizationId, type: { in: types } },
      orderBy: { createdAt: 'desc' },
      select: { type: true, reason: true, createdAt: true },
    }),

  recordAction: (
    tx: Tx,
    action: {
      type: AdminActionType;
      adminId: string;
      organizationId: string;
      reason: string | null;
    },
  ) => tx.adminAction.create({ data: action, select: { id: true } }),
};
