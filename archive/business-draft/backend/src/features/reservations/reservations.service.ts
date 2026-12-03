import { runInTransaction } from '../../db/prisma.js';
import type { ReservationStatus } from '../../generated/prisma/enums.js';
import type { AuthContext, MemberContext } from '../../lib/authContext.js';
import { HttpError } from '../../lib/http.js';
import { type Page, toSkipTake } from '../../lib/schemas.js';
import { auditRepository } from '../audit/audit.repository.js';
import {
  closeOverdueListings,
  isPastHandoverWindow,
  syncListingStatus,
} from '../listings/listing.lifecycle.js';
import { listingsRepository } from '../listings/listings.repository.js';
import { imageUrl } from '../listings/listings.service.js';
import {
  ACTIVE_RESERVATION_STATUSES,
  HISTORY_RESERVATION_STATUSES,
  type ReservationRow,
  reservationsRepository,
} from './reservations.repository.js';
import type { ConfirmReceiptInput } from './reservations.schemas.js';

const notFound = () => new HttpError(404, 'RESERVATION_NOT_FOUND', 'الحجز غير موجود.');
const invalidState = () =>
  new HttpError(409, 'INVALID_RESERVATION_STATE', 'لا يمكن تنفيذ هذا الإجراء على الحجز في حالته الحالية.');
const windowPassed = () =>
  new HttpError(
    409,
    'HANDOVER_WINDOW_PASSED',
    'انتهت مهلة التسليم لهذا الحجز وأصبح منتهي الصلاحية.',
  );

function present(row: ReservationRow) {
  const { image, ...listing } = row.listing;
  return { ...row, listing: { ...listing, imageUrl: imageUrl(listing.id, image) } };
}

async function load(id: string) {
  const row = await reservationsRepository.findById(id);
  if (!row) throw notFound();
  return present(row);
}

/**
 * Immediate hold: reserves `quantity` meals of a listing for the charity, inside one
 * transaction that holds the listing's row lock. Concurrent requests for the same listing wait
 * for the lock and then see the reduced quantity, so the total held can never exceed the
 * listing's quantity (also enforced by a CHECK constraint).
 */
export async function reserve(member: MemberContext, listingId: string, quantity: number) {
  const now = new Date();
  const reservationId = await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, listingId);
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND', 'الإعلان غير موجود.');
    if (listing.status !== 'AVAILABLE' || listing.organization.verificationStatus !== 'APPROVED') {
      throw new HttpError(409, 'LISTING_NOT_AVAILABLE', 'هذا الإعلان غير متاح للحجز حالياً.');
    }
    if (listing.pickupDeadline <= now) {
      throw new HttpError(409, 'LISTING_EXPIRED', 'انتهى آخر موعد للاستلام لهذا الإعلان.');
    }
    if (quantity > listing.availableQuantity) {
      throw new HttpError(
        409,
        'INSUFFICIENT_QUANTITY',
        `الكمية المطلوبة أكبر من الكمية المتاحة (${listing.availableQuantity}).`,
        { availableQuantity: listing.availableQuantity },
      );
    }
    // One open hold per charity and listing: no double booking.
    if (await reservationsRepository.findHeldByCharity(tx, listingId, member.organization.id)) {
      throw new HttpError(
        409,
        'ALREADY_RESERVED',
        'لديك حجز قائم على هذا الإعلان. ألغِه أولاً إذا أردت تغيير الكمية.',
      );
    }

    const availableQuantity = listing.availableQuantity - quantity;
    await listingsRepository.update(tx, listingId, { availableQuantity });
    const reservation = await reservationsRepository.create(tx, {
      listingId,
      charityOrganizationId: member.organization.id,
      createdById: member.userId,
      reservedQuantity: quantity,
    });
    await auditRepository.record(tx, {
      actorId: member.userId,
      action: 'RESERVATION_CREATED',
      entityType: 'RESERVATION',
      entityId: reservation.id,
      metadata: { listingId, quantity, remainingQuantity: availableQuantity },
    });
    await syncListingStatus(tx, { ...listing, availableQuantity }, now);
    return reservation.id;
  });
  return load(reservationId);
}

async function findAccessible(member: MemberContext, id: string) {
  const access = await reservationsRepository.findAccess(id);
  if (!access) throw notFound();
  const isCharity = access.charityOrganizationId === member.organization.id;
  const isDonor = access.listing.organizationId === member.organization.id;
  if (!isCharity && !isDonor) throw notFound();
  return { access, isCharity, isDonor };
}

export async function getById(auth: AuthContext, id: string) {
  await closeOverdueListings();
  if (auth.role !== 'ADMIN') {
    if (!auth.organization) throw notFound();
    await findAccessible(auth as MemberContext, id);
  }
  return load(id);
}

/** Charity or donor cancels before handover; the held quantity returns to the listing. */
export async function cancel(member: MemberContext, id: string, reason: string | null) {
  const { access, isCharity } = await findAccessible(member, id);
  const now = new Date();
  await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, access.listingId);
    if (!listing) throw notFound();
    const cancelled = await reservationsRepository.transition(tx, id, ['RESERVED'], {
      status: 'CANCELLED',
      cancelledAt: now,
      cancelReason: reason,
    });
    if (!cancelled) throw invalidState();
    const availableQuantity = listing.availableQuantity + access.reservedQuantity;
    await listingsRepository.update(tx, listing.id, { availableQuantity });
    await auditRepository.record(tx, {
      actorId: member.userId,
      action: 'RESERVATION_CANCELLED',
      entityType: 'RESERVATION',
      entityId: id,
      note: reason,
      metadata: {
        cancelledBy: isCharity ? 'CHARITY' : 'DONOR',
        releasedQuantity: access.reservedQuantity,
      },
    });
    await syncListingStatus(tx, { ...listing, availableQuantity }, now);
  });
  return load(id);
}

/** The donor confirms it handed the food over (RESERVED → PICKED_UP). */
export async function confirmHandover(member: MemberContext, id: string) {
  const { access, isDonor } = await findAccessible(member, id);
  if (!isDonor) throw notFound();
  const now = new Date();
  if (access.status === 'RESERVED' && isPastHandoverWindow(access.listing.pickupDeadline, now)) {
    await closeOverdueListings(now);
    throw windowPassed();
  }
  await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, access.listingId);
    if (!listing) throw notFound();
    const handedOver = await reservationsRepository.transition(tx, id, ['RESERVED'], {
      status: 'PICKED_UP',
      pickedUpAt: now,
    });
    if (!handedOver) throw invalidState();
    await auditRepository.record(tx, {
      actorId: member.userId,
      action: 'RESERVATION_PICKED_UP',
      entityType: 'RESERVATION',
      entityId: id,
      metadata: { reservedQuantity: access.reservedQuantity },
    });
    await syncListingStatus(tx, listing, now);
  });
  return load(id);
}

/**
 * The charity confirms the quantity it actually received (may be less than reserved, e.g. after
 * its own inspection at pickup). Only this quantity counts toward impact statistics.
 * Allowed after the donor's handover, or directly from RESERVED within the handover window
 * (the charity's confirmation then also records the pickup).
 */
export async function confirmReceipt(member: MemberContext, id: string, input: ConfirmReceiptInput) {
  const { access, isCharity } = await findAccessible(member, id);
  if (!isCharity) throw notFound();
  if (input.receivedQuantity > access.reservedQuantity) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'البيانات المدخلة غير صحيحة. راجع الحقول المحددة.', [
      {
        path: 'body.receivedQuantity',
        message: `الكمية المستلمة لا يمكن أن تتجاوز الكمية المحجوزة (${access.reservedQuantity}).`,
      },
    ]);
  }
  const from: ReservationStatus = access.status;
  if (from !== 'RESERVED' && from !== 'PICKED_UP') throw invalidState();
  const now = new Date();
  if (from === 'RESERVED' && isPastHandoverWindow(access.listing.pickupDeadline, now)) {
    await closeOverdueListings(now);
    throw windowPassed();
  }

  await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, access.listingId);
    if (!listing) throw notFound();
    const completed = await reservationsRepository.transition(tx, id, [from], {
      status: 'COMPLETED',
      receivedQuantity: input.receivedQuantity,
      receiptNotes: input.notes,
      completedAt: now,
      ...(from === 'RESERVED' ? { pickedUpAt: now } : {}),
    });
    if (!completed) throw invalidState();
    await auditRepository.record(tx, {
      actorId: member.userId,
      action: 'RESERVATION_COMPLETED',
      entityType: 'RESERVATION',
      entityId: id,
      metadata: {
        reservedQuantity: access.reservedQuantity,
        receivedQuantity: input.receivedQuantity,
        donorConfirmedHandover: from === 'PICKED_UP',
      },
    });
    await syncListingStatus(tx, listing, now);
  });
  return load(id);
}

export async function listMine(
  member: MemberContext,
  query: { scope: 'active' | 'history'; page: number; pageSize: number },
): Promise<Page<unknown>> {
  await closeOverdueListings();
  const isCharity = member.organization.type === 'CHARITY';
  const { items, total } = await reservationsRepository.list({
    ...(isCharity
      ? { charityOrganizationId: member.organization.id }
      : { donorOrganizationId: member.organization.id }),
    statuses:
      query.scope === 'active' ? ACTIVE_RESERVATION_STATUSES : HISTORY_RESERVATION_STATUSES,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), total, page: query.page, pageSize: query.pageSize };
}

export async function listForAdmin(query: {
  status?: ReservationStatus;
  page: number;
  pageSize: number;
}): Promise<Page<unknown>> {
  await closeOverdueListings();
  const { items, total } = await reservationsRepository.list({
    statuses: query.status ? [query.status] : undefined,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), total, page: query.page, pageSize: query.pageSize };
}
