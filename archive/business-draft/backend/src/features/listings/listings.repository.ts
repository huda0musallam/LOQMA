import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ListingStatus } from '../../generated/prisma/enums.js';
import type { CreateListingInput, UpdateListingInput } from './listings.schemas.js';

export const listingSummarySelect = {
  id: true,
  title: true,
  category: true,
  totalQuantity: true,
  availableQuantity: true,
  servesPeople: true,
  pickupDeadline: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  image: { select: { updatedAt: true } },
  organization: {
    select: { id: true, name: true, type: true, governorate: true, city: true, area: true },
  },
} as const satisfies Prisma.FoodListingSelect;

export const listingDetailSelect = {
  ...listingSummarySelect,
  description: true,
  pickupInstructions: true,
  ingredients: true,
  allergens: true,
  preparedAt: true,
  storageInfo: true,
  statusNote: true,
  organization: {
    select: {
      id: true,
      name: true,
      type: true,
      phone: true,
      governorate: true,
      city: true,
      area: true,
      streetOrLandmark: true,
      buildingDetails: true,
      verificationStatus: true,
    },
  },
} as const satisfies Prisma.FoodListingSelect;

export type ListingSummaryRow = Prisma.FoodListingGetPayload<{
  select: typeof listingSummarySelect;
}>;
export type ListingDetailRow = Prisma.FoodListingGetPayload<{ select: typeof listingDetailSelect }>;

const lockedListingSelect = {
  id: true,
  organizationId: true,
  status: true,
  totalQuantity: true,
  availableQuantity: true,
  pickupDeadline: true,
  organization: { select: { verificationStatus: true } },
} as const satisfies Prisma.FoodListingSelect;

export type LockedListing = Prisma.FoodListingGetPayload<{ select: typeof lockedListingSelect }>;

async function page<T>(
  rows: Promise<T[]>,
  total: Promise<number>,
): Promise<{ items: T[]; total: number }> {
  const [items, count] = await Promise.all([rows, total]);
  return { items, total: count };
}

export const listingsRepository = {
  create: (organizationId: string, input: CreateListingInput) =>
    getPrisma().foodListing.create({
      data: {
        ...input,
        organizationId,
        availableQuantity: input.totalQuantity,
        status: 'DRAFT',
      },
      select: { id: true },
    }),

  /**
   * Locks the listing row (SELECT … FOR UPDATE) until the transaction ends, then reads it.
   * Every quantity change goes through this lock, so concurrent reservations, cancellations and
   * edits of one listing are serialised and each sees the previous one's committed result.
   */
  lockForUpdate: async (tx: Tx, id: string): Promise<LockedListing | null> => {
    await tx.$queryRaw`SELECT 1 FROM "food_listings" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return tx.foodListing.findUnique({ where: { id }, select: lockedListingSelect });
  },

  update: (
    tx: Tx,
    id: string,
    data: UpdateListingInput & {
      availableQuantity?: number;
      status?: ListingStatus;
      statusNote?: string | null;
      publishedAt?: Date;
    },
  ) => tx.foodListing.update({ where: { id }, data, select: { id: true } }),

  findDetail: (id: string) =>
    getPrisma().foodListing.findUnique({ where: { id }, select: listingDetailSelect }),

  findAccess: (id: string) =>
    getPrisma().foodListing.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        status: true,
        organization: { select: { verificationStatus: true } },
      },
    }),

  /** Listings a charity can reserve now. Uses the (status, pickup_deadline) index. */
  searchAvailable: (filter: {
    governorate?: Prisma.OrganizationWhereInput['governorate'];
    city?: string;
    category?: Prisma.FoodListingWhereInput['category'];
    minQuantity?: number;
    now: Date;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.FoodListingWhereInput = {
      status: 'AVAILABLE',
      pickupDeadline: { gt: filter.now },
      availableQuantity: { gte: filter.minQuantity ?? 1 },
      category: filter.category,
      organization: {
        verificationStatus: 'APPROVED',
        governorate: filter.governorate,
        ...(filter.city ? { city: { contains: filter.city, mode: 'insensitive' } } : {}),
      },
    };
    return page(
      getPrisma().foodListing.findMany({
        where,
        orderBy: { pickupDeadline: 'asc' },
        skip: filter.skip,
        take: filter.take,
        select: listingSummarySelect,
      }),
      getPrisma().foodListing.count({ where }),
    );
  },

  list: (filter: {
    organizationId?: string;
    status?: ListingStatus;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.FoodListingWhereInput = {
      organizationId: filter.organizationId,
      status: filter.status,
    };
    return page(
      getPrisma().foodListing.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        select: {
          ...listingSummarySelect,
          _count: {
            select: { reservations: { where: { status: { in: ['RESERVED', 'PICKED_UP'] } } } },
          },
        },
      }),
      getPrisma().foodListing.count({ where }),
    );
  },

  /** Open listings whose pickup deadline plus grace period has passed. */
  findOverdueIds: async (cutoff: Date, take: number) =>
    (
      await getPrisma().foodListing.findMany({
        where: { status: { in: ['AVAILABLE', 'RESERVED'] }, pickupDeadline: { lt: cutoff } },
        orderBy: { pickupDeadline: 'asc' },
        take,
        select: { id: true },
      })
    ).map((row) => row.id),
};
