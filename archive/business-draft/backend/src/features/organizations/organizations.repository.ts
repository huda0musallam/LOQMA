import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  OrganizationType,
  VerificationStatus,
} from '../../generated/prisma/enums.js';
import type { OrganizationProfileInput } from './organizations.schemas.js';

export const organizationProfileSelect = {
  id: true,
  type: true,
  name: true,
  description: true,
  phone: true,
  governorate: true,
  city: true,
  area: true,
  streetOrLandmark: true,
  buildingDetails: true,
  verificationStatus: true,
  verificationNote: true,
  submittedAt: true,
  reviewedAt: true,
} as const satisfies Prisma.OrganizationSelect;

export const organizationsRepository = {
  findProfile: (id: string) =>
    getPrisma().organization.findUnique({ where: { id }, select: organizationProfileSelect }),

  findStatus: (id: string) =>
    getPrisma().organization.findUnique({
      where: { id },
      select: { id: true, verificationStatus: true },
    }),

  /** Conditional update: only succeeds while the status is one of `fromStatuses`. */
  updateProfileIfStatus: async (
    tx: Tx,
    id: string,
    fromStatuses: VerificationStatus[],
    data: OrganizationProfileInput,
    now: Date,
  ) => {
    const result = await tx.organization.updateMany({
      where: { id, verificationStatus: { in: fromStatuses } },
      data: {
        ...data,
        verificationStatus: 'PENDING',
        verificationNote: null,
        submittedAt: now,
        reviewedAt: null,
        reviewedById: null,
      },
    });
    return result.count === 1;
  },

  setStatusIfStatus: async (
    tx: Tx,
    id: string,
    fromStatuses: VerificationStatus[],
    to: VerificationStatus,
    review: { note: string | null; reviewedById: string; now: Date },
  ) => {
    const result = await tx.organization.updateMany({
      where: { id, verificationStatus: { in: fromStatuses } },
      data: {
        verificationStatus: to,
        verificationNote: review.note,
        reviewedAt: review.now,
        reviewedById: review.reviewedById,
      },
    });
    return result.count === 1;
  },

  listForAdmin: async (filter: {
    status?: VerificationStatus;
    type?: OrganizationType;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.OrganizationWhereInput = {
      verificationStatus: filter.status,
      type: filter.type,
    };
    const [items, total] = await Promise.all([
      getPrisma().organization.findMany({
        where,
        // Oldest submissions first, so the review queue is first-come, first-served.
        orderBy: { submittedAt: 'asc' },
        skip: filter.skip,
        take: filter.take,
        select: organizationProfileSelect,
      }),
      getPrisma().organization.count({ where }),
    ]);
    return { items, total };
  },

  findForAdmin: (id: string) =>
    getPrisma().organization.findUnique({
      where: { id },
      select: {
        ...organizationProfileSelect,
        createdAt: true,
        reviewedBy: { select: { id: true, fullName: true } },
        users: { select: { id: true, fullName: true, email: true, createdAt: true } },
        _count: { select: { listings: true, reservations: true, reportsAgainst: true } },
      },
    }),
};
