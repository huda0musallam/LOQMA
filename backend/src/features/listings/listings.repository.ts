import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { FoodCategory, Governorate, ListingStatus } from '../../generated/prisma/enums.js';

// The public part of the donor. Its phone and precise address are deliberately not selected:
// they are shared with the reservation parties only.
const donorSelect = {
  id: true,
  name: true,
  type: true,
  governorate: true,
  district: true,
} satisfies Prisma.OrganizationSelect;

const summarySelect = {
  id: true,
  title: true,
  description: true,
  category: true,
  status: true,
  totalQuantity: true,
  availableQuantity: true,
  quantityUnit: true,
  servings: true,
  pickupStartAt: true,
  pickupDeadline: true,
  createdAt: true,
  organization: { select: donorSelect },
  // Only whether a photo exists and when it changed. The bytes are never loaded with a listing.
  image: { select: { updatedAt: true } },
} satisfies Prisma.FoodListingSelect;

const detailSelect = {
  ...summarySelect,
  ingredients: true,
  allergens: true,
  preparedAt: true,
  storageConditions: true,
  updatedAt: true,
  // The status decides who may see the listing; it is not part of the response.
  organization: { select: { ...donorSelect, status: true } },
} satisfies Prisma.FoodListingSelect;

// Admins also see listings of organizations that are not approved, so their list carries the
// organization's review status.
const adminSummarySelect = {
  ...summarySelect,
  organization: { select: { ...donorSelect, status: true } },
} satisfies Prisma.FoodListingSelect;

const lockedSelect = {
  id: true,
  organizationId: true,
  status: true,
  totalQuantity: true,
  availableQuantity: true,
  pickupStartAt: true,
  pickupDeadline: true,
  preparedAt: true,
  // Reservations are only accepted on listings of approved organizations.
  organization: { select: { status: true } },
} satisfies Prisma.FoodListingSelect;

export type ListingSummaryRecord = Prisma.FoodListingGetPayload<{ select: typeof summarySelect }>;
export type ListingDetailRecord = Prisma.FoodListingGetPayload<{ select: typeof detailSelect }>;
export type AdminListingRecord = Prisma.FoodListingGetPayload<{
  select: typeof adminSummarySelect;
}>;

/** What a donor states when publishing, plus the starting available quantity. */
export type NewListing = Pick<
  Prisma.FoodListingUncheckedCreateInput,
  | 'title'
  | 'description'
  | 'category'
  | 'totalQuantity'
  | 'availableQuantity'
  | 'quantityUnit'
  | 'servings'
  | 'ingredients'
  | 'allergens'
  | 'preparedAt'
  | 'storageConditions'
  | 'pickupStartAt'
  | 'pickupDeadline'
>;

/** The columns the service may change after publishing. */
export type ListingChanges = Partial<NewListing> & { status?: ListingStatus };

const OPEN_STATUSES: ListingStatus[] = ['AVAILABLE', 'RESERVED'];

/** Listings whose title or description contains the text; no condition without a text. */
function matchingText(search: string | undefined): Prisma.FoodListingWhereInput {
  if (!search) return {};
  return {
    OR: [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ],
  };
}

async function page(
  where: Prisma.FoodListingWhereInput,
  orderBy: Prisma.FoodListingOrderByWithRelationInput[],
  skip: number,
  take: number,
) {
  const [items, total] = await Promise.all([
    getPrisma().foodListing.findMany({ where, select: summarySelect, orderBy, skip, take }),
    getPrisma().foodListing.count({ where }),
  ]);
  return { items, total };
}

export const listingsRepository = {
  /**
   * Ids of open listings whose pickup deadline passed, oldest deadline first; only `listingId`
   * when given. The expiry policy itself is in listings.lifecycle.ts.
   */
  findOverdueIds: async (now: Date, limit: number, listingId?: string): Promise<string[]> => {
    const overdue = await getPrisma().foodListing.findMany({
      where: {
        status: { in: OPEN_STATUSES },
        pickupDeadline: { lte: now },
        ...(listingId ? { id: listingId } : {}),
      },
      select: { id: true },
      orderBy: { pickupDeadline: 'asc' },
      take: limit,
    });
    return overdue.map((listing) => listing.id);
  },

  /** Public search: listings of approved organizations only, soonest pickup deadline first. */
  search: (filters: {
    status: ListingStatus;
    search?: string | undefined;
    category?: FoodCategory | undefined;
    governorate?: Governorate | undefined;
    district?: string | undefined;
    minQuantity?: number | undefined;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.FoodListingWhereInput = {
      status: filters.status,
      organization: {
        status: 'APPROVED',
        ...(filters.governorate ? { governorate: filters.governorate } : {}),
        ...(filters.district
          ? { district: { contains: filters.district, mode: 'insensitive' } }
          : {}),
      },
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.minQuantity === undefined
        ? {}
        : { availableQuantity: { gte: filters.minQuantity } }),
      ...matchingText(filters.search),
    };
    return page(where, [{ pickupDeadline: 'asc' }, { id: 'asc' }], filters.skip, filters.take);
  },

  /** One organization's listings in every status, newest first. */
  listForOrganization: (filters: {
    organizationId: string;
    status?: ListingStatus | undefined;
    skip: number;
    take: number;
  }) =>
    page(
      {
        organizationId: filters.organizationId,
        ...(filters.status ? { status: filters.status } : {}),
      },
      [{ createdAt: 'desc' }, { id: 'asc' }],
      filters.skip,
      filters.take,
    ),

  /** Every listing, of every organization and in every status, newest first. Admin only. */
  listForAdmin: async (filters: {
    status?: ListingStatus | undefined;
    organizationId?: string | undefined;
    search?: string | undefined;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.FoodListingWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.organizationId ? { organizationId: filters.organizationId } : {}),
      ...matchingText(filters.search),
    };
    const [items, total] = await Promise.all([
      getPrisma().foodListing.findMany({
        where,
        select: adminSummarySelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filters.skip,
        take: filters.take,
      }),
      getPrisma().foodListing.count({ where }),
    ]);
    return { items, total };
  },

  findDetail: (id: string) =>
    getPrisma().foodListing.findUnique({ where: { id }, select: detailSelect }),

  create: (organizationId: string, data: NewListing) =>
    getPrisma().foodListing.create({ data: { ...data, organizationId }, select: { id: true } }),

  /**
   * Locks the listing's row until the transaction ends and returns its current values, so that
   * a change to its quantities, its status or its reservations never runs on stale data, and
   * two requests never use the same quantity. Prisma has no
   * SELECT ... FOR UPDATE, so a raw statement takes the lock and a normal query reads the row.
   */
  lockForUpdate: async (tx: Tx, id: string) => {
    await tx.$queryRaw`SELECT 1 FROM "food_listings" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return tx.foodListing.findUnique({ where: { id }, select: lockedSelect });
  },

  update: async (tx: Tx, id: string, changes: ListingChanges): Promise<void> => {
    await tx.foodListing.update({ where: { id }, data: changes, select: { id: true } });
  },

  /**
   * The audit record of an admin's removal, in the same table as the decisions about
   * organizations (admin_actions), so it also appears in the history of the donor.
   */
  recordRemoval: async (
    tx: Tx,
    removal: { adminId: string; organizationId: string; listingId: string; reason: string },
  ): Promise<void> => {
    await tx.adminAction.create({
      data: { ...removal, type: 'DONATION_REMOVED' },
      select: { id: true },
    });
  },

  /** Why and when an admin removed the listing; null when no admin did. */
  findRemoval: (listingId: string) =>
    getPrisma().adminAction.findFirst({
      where: { listingId, type: 'DONATION_REMOVED' },
      select: { reason: true, createdAt: true },
    }),
};
