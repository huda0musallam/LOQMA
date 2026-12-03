import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ReservationStatus } from '../../generated/prisma/enums.js';

export const reservationSelect = {
  id: true,
  status: true,
  reservedQuantity: true,
  receivedQuantity: true,
  receiptNotes: true,
  cancelReason: true,
  createdAt: true,
  pickedUpAt: true,
  completedAt: true,
  cancelledAt: true,
  listing: {
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      pickupDeadline: true,
      pickupInstructions: true,
      ingredients: true,
      allergens: true,
      preparedAt: true,
      storageInfo: true,
      image: { select: { updatedAt: true } },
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
        },
      },
    },
  },
  charityOrganization: {
    select: { id: true, name: true, phone: true, governorate: true, city: true, area: true },
  },
} as const satisfies Prisma.PickupReservationSelect;

export type ReservationRow = Prisma.PickupReservationGetPayload<{
  select: typeof reservationSelect;
}>;

export const ACTIVE_RESERVATION_STATUSES = ['RESERVED', 'PICKED_UP'] as const satisfies ReservationStatus[];
export const HISTORY_RESERVATION_STATUSES = [
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const satisfies ReservationStatus[];

export const reservationsRepository = {
  create: (
    tx: Tx,
    data: {
      listingId: string;
      charityOrganizationId: string;
      createdById: string;
      reservedQuantity: number;
    },
  ) => tx.pickupReservation.create({ data, select: { id: true } }),

  findHeldByCharity: (tx: Tx, listingId: string, charityOrganizationId: string) =>
    tx.pickupReservation.findFirst({
      where: { listingId, charityOrganizationId, status: 'RESERVED' },
      select: { id: true },
    }),

  /** Reservations still holding quantity without handover (to cancel or expire). */
  findReservedOnListing: (tx: Tx, listingId: string) =>
    tx.pickupReservation.findMany({
      where: { listingId, status: 'RESERVED' },
      select: { id: true, reservedQuantity: true },
    }),

  /** Counts used to derive the listing's lifecycle status. */
  countForListing: async (tx: Tx, listingId: string) => {
    const groups = await tx.pickupReservation.groupBy({
      by: ['status'],
      where: { listingId },
      _count: { _all: true },
    });
    const count = (statuses: ReservationStatus[]) =>
      groups
        .filter((group) => statuses.includes(group.status))
        .reduce((sum, group) => sum + group._count._all, 0);
    return {
      active: count(['RESERVED', 'PICKED_UP']),
      handedOver: count(['PICKED_UP', 'COMPLETED']),
    };
  },

  /**
   * Conditional state change: applies only while the reservation is in one of `from`.
   * Returns false when another request changed it first.
   */
  transition: async (
    tx: Tx,
    id: string,
    from: ReservationStatus[],
    data: Prisma.PickupReservationUpdateManyMutationInput & { status: ReservationStatus },
  ) => (await tx.pickupReservation.updateMany({ where: { id, status: { in: from } }, data })).count === 1,

  /** Minimal fields to authorise an action on a reservation. */
  findAccess: (id: string) =>
    getPrisma().pickupReservation.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        reservedQuantity: true,
        listingId: true,
        charityOrganizationId: true,
        listing: { select: { organizationId: true, pickupDeadline: true } },
      },
    }),

  findById: (id: string) =>
    getPrisma().pickupReservation.findUnique({ where: { id }, select: reservationSelect }),

  findByIdTx: (tx: Tx, id: string) =>
    tx.pickupReservation.findUniqueOrThrow({ where: { id }, select: reservationSelect }),

  listForListing: (listingId: string, charityOrganizationId?: string) =>
    getPrisma().pickupReservation.findMany({
      where: { listingId, charityOrganizationId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        reservedQuantity: true,
        receivedQuantity: true,
        createdAt: true,
        pickedUpAt: true,
        completedAt: true,
        cancelledAt: true,
        cancelReason: true,
        charityOrganization: { select: { id: true, name: true, phone: true } },
      },
    }),

  list: async (filter: {
    charityOrganizationId?: string;
    donorOrganizationId?: string;
    statuses?: readonly ReservationStatus[];
    skip: number;
    take: number;
  }) => {
    const where: Prisma.PickupReservationWhereInput = {
      charityOrganizationId: filter.charityOrganizationId,
      ...(filter.donorOrganizationId
        ? { listing: { organizationId: filter.donorOrganizationId } }
        : {}),
      ...(filter.statuses ? { status: { in: [...filter.statuses] } } : {}),
    };
    const [items, total] = await Promise.all([
      getPrisma().pickupReservation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        select: reservationSelect,
      }),
      getPrisma().pickupReservation.count({ where }),
    ]);
    return { items, total };
  },

  existsForCharity: async (listingId: string, charityOrganizationId: string) =>
    (await getPrisma().pickupReservation.count({ where: { listingId, charityOrganizationId } })) >
    0,
};
