import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ReservationStatus } from '../../generated/prisma/enums.js';

// A reservation is shown to its two parties only, so unlike a listing it carries the donor's
// contact details and pickup address, and the charity's contact details for the donor.
const detailSelect = {
  id: true,
  status: true,
  quantity: true,
  receivedQuantity: true,
  notes: true,
  createdAt: true,
  pickedUpAt: true,
  completedAt: true,
  cancelledAt: true,
  expiredAt: true,
  listing: {
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      quantityUnit: true,
      pickupStartAt: true,
      pickupDeadline: true,
      image: { select: { updatedAt: true } },
      organization: {
        select: {
          id: true,
          name: true,
          type: true,
          phone: true,
          governorate: true,
          district: true,
          neighborhood: true,
          address: true,
          buildingDetails: true,
        },
      },
    },
  },
  organization: {
    select: { id: true, name: true, phone: true, governorate: true, district: true },
  },
} satisfies Prisma.PickupReservationSelect;

export type ReservationRecord = Prisma.PickupReservationGetPayload<{
  select: typeof detailSelect;
}>;

/** What a transition may write: the new status with its time, its actor and the received quantity. */
export type ReservationChanges = Pick<
  Prisma.PickupReservationUncheckedUpdateManyInput,
  | 'status'
  | 'receivedQuantity'
  | 'pickedUpAt'
  | 'pickedUpById'
  | 'completedAt'
  | 'completedById'
  | 'cancelledAt'
  | 'cancelledById'
  | 'expiredAt'
>;

// Every function that takes `tx` changes or reads data that depends on the listing's quantities.
// Callers must hold the listing's row lock (listingsRepository.lockForUpdate) in that transaction.
export const reservationsRepository = {
  create: (
    tx: Tx,
    data: {
      listingId: string;
      organizationId: string;
      createdById: string;
      quantity: number;
      notes: string | null;
    },
  ) => tx.pickupReservation.create({ data, select: { id: true } }),

  findDetail: (id: string) =>
    getPrisma().pickupReservation.findUnique({ where: { id }, select: detailSelect }),

  /** The two organizations of a reservation, its listing and its (unchanging) quantity. */
  findParties: (id: string) =>
    getPrisma().pickupReservation.findUnique({
      where: { id },
      select: {
        listingId: true,
        organizationId: true,
        quantity: true,
        listing: { select: { organizationId: true } },
      },
    }),

  /**
   * Reservations made by a charity, made on a donor's listings, or (for admins) with an
   * organization on either side; newest first. Without a filter: every reservation.
   */
  list: async (filters: {
    charityOrganizationId?: string | undefined;
    donorOrganizationId?: string | undefined;
    partyOrganizationId?: string | undefined;
    status?: ReservationStatus | undefined;
    listingId?: string | undefined;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.PickupReservationWhereInput = {
      ...(filters.charityOrganizationId ? { organizationId: filters.charityOrganizationId } : {}),
      ...(filters.donorOrganizationId
        ? { listing: { organizationId: filters.donorOrganizationId } }
        : {}),
      ...(filters.partyOrganizationId
        ? {
            OR: [
              { organizationId: filters.partyOrganizationId },
              { listing: { organizationId: filters.partyOrganizationId } },
            ],
          }
        : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.listingId ? { listingId: filters.listingId } : {}),
    };
    const [items, total] = await Promise.all([
      getPrisma().pickupReservation.findMany({
        where,
        select: detailSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filters.skip,
        take: filters.take,
      }),
      getPrisma().pickupReservation.count({ where }),
    ]);
    return { items, total };
  },

  /**
   * Conditional update: moves the reservation only while it still has the status `from`.
   * Returns the number of rows changed (0 when it was in another status).
   */
  transition: async (
    tx: Tx,
    id: string,
    from: ReservationStatus,
    changes: ReservationChanges,
  ): Promise<number> => {
    const { count } = await tx.pickupReservation.updateMany({
      where: { id, status: from },
      data: changes,
    });
    return count;
  },

  /**
   * Closes every reservation of a listing that was not handed over (RESERVED) and returns the
   * quantity they held. The listing's row lock keeps the set unchanged between the two statements.
   */
  releaseReserved: async (tx: Tx, listingId: string, changes: ReservationChanges) => {
    const where = { listingId, status: 'RESERVED' } as const;
    const held = await tx.pickupReservation.aggregate({ where, _sum: { quantity: true } });
    await tx.pickupReservation.updateMany({ where, data: changes });
    return held._sum.quantity ?? 0;
  },

  /** How many reservations a listing has in each status. */
  countByStatus: async (
    tx: Tx,
    listingId: string,
  ): Promise<Partial<Record<ReservationStatus, number>>> => {
    const groups = await tx.pickupReservation.groupBy({
      by: ['status'],
      where: { listingId },
      _count: { _all: true },
    });
    return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
  },
};
