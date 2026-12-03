import { runInTransaction, type Tx } from '../../db/prisma.js';
import { HttpError, validationError } from '../../lib/http.js';
import { toSkipTake } from '../../lib/schemas.js';
import type { AuthUser } from '../auth/auth.service.js';
import { expireOverdue, isOpen, openStatusOf } from '../listings/listings.lifecycle.js';
import { listingsRepository } from '../listings/listings.repository.js';
import { donationNotFound, imageUrlOf } from '../listings/listings.service.js';
import { type ReservationRecord, reservationsRepository } from './reservations.repository.js';
import type {
  AdminReservationsQuery,
  ConfirmReceiptInput,
  CreateReservationInput,
  MyReservationsQuery,
} from './reservations.schemas.js';

// Immediate hold: creating a reservation takes its quantity out of the listing in the same
// transaction. Every change below runs under the listing's row lock, so two requests can never
// use the same quantity, and a reservation never leaves a status twice.

export function reservationNotFound(): HttpError {
  return new HttpError(404, 'RESERVATION_NOT_FOUND', 'الحجز غير موجود.');
}

function invalidStatus(): HttpError {
  return new HttpError(
    409,
    'INVALID_RESERVATION_STATUS',
    'لا يمكن تنفيذ هذا الإجراء على الحالة الحالية للحجز. حدّث الصفحة وحاول مجدداً.',
  );
}

/** The API shape of a reservation, for its two parties and for admins. */
function present(record: ReservationRecord) {
  const { listing, organization: charity, ...reservation } = record;
  const { image, organization: donor, ...donation } = listing;
  return {
    ...reservation,
    donation: { ...donation, imageUrl: imageUrlOf(donation.id, image) },
    restaurant: donor,
    charity,
  };
}

/**
 * The reservation's key facts for an action by the charity that made it or by the donor of its
 * listing. Any other organization gets 404: reservations are not public.
 */
async function findForAction(user: AuthUser, id: string, side: 'charity' | 'donor') {
  const parties = await reservationsRepository.findParties(id);
  if (!parties) throw reservationNotFound();

  const actor = side === 'charity' ? parties.organizationId : parties.listing.organizationId;
  if (user.organization?.id !== actor) throw reservationNotFound();
  return parties;
}

async function lockListing(tx: Tx, listingId: string) {
  const listing = await listingsRepository.lockForUpdate(tx, listingId);
  // A reservation always has its listing (foreign key); this only narrows the type.
  if (!listing) throw donationNotFound();
  return listing;
}

export async function getDetail(viewer: AuthUser, id: string) {
  const parties = await reservationsRepository.findParties(id);
  const isParty =
    parties !== null &&
    viewer.organization !== null &&
    [parties.organizationId, parties.listing.organizationId].includes(viewer.organization.id);
  if (!parties || !(isParty || viewer.role === 'ADMIN')) throw reservationNotFound();

  await expireOverdue(new Date(), parties.listingId);
  const record = await reservationsRepository.findDetail(id);
  if (!record) throw reservationNotFound();
  return present(record);
}

/** The reservations the caller's organization made (a charity) or received (a donor). */
export async function listMine(user: AuthUser, query: MyReservationsQuery) {
  await expireOverdue(new Date());

  const organizationId = user.organization?.id;
  if (!organizationId) throw reservationNotFound();
  const party =
    user.role === 'CHARITY'
      ? { charityOrganizationId: organizationId }
      : { donorOrganizationId: organizationId };

  const { items, total } = await reservationsRepository.list({
    ...party,
    status: query.status,
    listingId: query.donationId,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), page: query.page, pageSize: query.pageSize, total };
}

/** Every reservation, for admins. They only read: a reservation changes through its parties. */
export async function listForAdmin(query: AdminReservationsQuery) {
  await expireOverdue(new Date());

  const { items, total } = await reservationsRepository.list({
    partyOrganizationId: query.organizationId,
    status: query.status,
    listingId: query.donationId,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), page: query.page, pageSize: query.pageSize, total };
}

/** A charity reserves part of a donation; the quantity is held at once. */
export async function create(user: AuthUser, input: CreateReservationInput) {
  const now = new Date();
  const organizationId = user.organization?.id;
  if (!organizationId) throw donationNotFound();
  await expireOverdue(now, input.donationId);

  const id = await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, input.donationId);
    // A donation of an organization that is not approved is not visible, so it "does not exist".
    if (!listing || listing.organization.status !== 'APPROVED') throw donationNotFound();
    if (listing.status === 'EXPIRED') {
      throw new HttpError(409, 'DONATION_EXPIRED', 'انتهت مهلة استلام هذا التبرع.');
    }
    if (listing.status !== 'AVAILABLE') {
      throw new HttpError(409, 'DONATION_UNAVAILABLE', 'هذا التبرع لم يعد متاحاً للحجز.');
    }
    if (input.quantity > listing.availableQuantity) {
      throw new HttpError(
        409,
        'INSUFFICIENT_QUANTITY',
        `الكمية المطلوبة أكبر من الكمية المتاحة حالياً (${listing.availableQuantity}).`,
        { availableQuantity: listing.availableQuantity },
      );
    }

    const reservation = await reservationsRepository.create(tx, {
      listingId: listing.id,
      organizationId,
      createdById: user.id,
      quantity: input.quantity,
      notes: input.notes,
    });
    const availableQuantity = listing.availableQuantity - input.quantity;
    await listingsRepository.update(tx, listing.id, {
      availableQuantity,
      status: availableQuantity > 0 ? 'AVAILABLE' : 'RESERVED',
    });
    return reservation.id;
  });

  return getDetail(user, id);
}

/** The charity gives up a reservation before the handover; its quantity is released. */
export async function cancel(user: AuthUser, id: string) {
  const now = new Date();
  const parties = await findForAction(user, id, 'charity');
  await expireOverdue(now, parties.listingId);

  await runInTransaction(async (tx) => {
    const listing = await lockListing(tx, parties.listingId);
    const changed = await reservationsRepository.transition(tx, id, 'RESERVED', {
      status: 'CANCELLED',
      cancelledAt: now,
      cancelledById: user.id,
    });
    if (changed === 0) throw invalidStatus();

    await listingsRepository.update(tx, listing.id, {
      availableQuantity: listing.availableQuantity + parties.quantity,
      // Quantity is available again; a closed listing keeps its status.
      ...(isOpen(listing.status) ? { status: 'AVAILABLE' as const } : {}),
    });
  });

  return getDetail(user, id);
}

/** The donor confirms it handed the food over. The quantity stays held; receipt comes next. */
export async function handover(user: AuthUser, id: string) {
  const now = new Date();
  const parties = await findForAction(user, id, 'donor');
  // After the deadline the reservation is EXPIRED, and the transition below finds nothing.
  await expireOverdue(now, parties.listingId);

  await runInTransaction(async (tx) => {
    await lockListing(tx, parties.listingId);
    const changed = await reservationsRepository.transition(tx, id, 'RESERVED', {
      status: 'PICKED_UP',
      pickedUpAt: now,
      pickedUpById: user.id,
    });
    if (changed === 0) throw invalidStatus();
  });

  return getDetail(user, id);
}

/**
 * The charity confirms what it actually received, which may be less than what it reserved.
 * Only this quantity counts as delivered food.
 */
export async function receive(user: AuthUser, id: string, input: ConfirmReceiptInput) {
  const now = new Date();
  const parties = await findForAction(user, id, 'charity');
  if (input.receivedQuantity > parties.quantity) {
    throw validationError([
      {
        path: 'body.receivedQuantity',
        message: `الكمية المستلمة لا يمكن أن تتجاوز الكمية المحجوزة (${parties.quantity}).`,
      },
    ]);
  }
  await expireOverdue(now, parties.listingId);

  await runInTransaction(async (tx) => {
    const listing = await lockListing(tx, parties.listingId);
    const changed = await reservationsRepository.transition(tx, id, 'PICKED_UP', {
      status: 'COMPLETED',
      receivedQuantity: input.receivedQuantity,
      completedAt: now,
      completedById: user.id,
    });
    if (changed === 0) throw invalidStatus();

    // A fully reserved listing is completed by its last receipt confirmation.
    if (isOpen(listing.status)) {
      const status = await openStatusOf(tx, listing.id, listing.availableQuantity);
      if (status !== listing.status) await listingsRepository.update(tx, listing.id, { status });
    }
  });

  return getDetail(user, id);
}
