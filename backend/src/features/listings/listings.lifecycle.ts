import { runInTransaction, type Tx } from '../../db/prisma.js';
import type { ListingStatus, ReservationStatus } from '../../generated/prisma/enums.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { listingsRepository } from './listings.repository.js';

// How a listing's status follows its quantities, its reservations and its pickup deadline.
// Used by the listings and the reservations services, so the rules exist in one place.

/** How many overdue listings one request closes at most; the next request continues. */
const EXPIRY_BATCH = 50;

export type ReservationCounts = Partial<Record<ReservationStatus, number>>;

/** A listing that can still be reserved, edited or cancelled. */
export function isOpen(status: ListingStatus): boolean {
  return status === 'AVAILABLE' || status === 'RESERVED';
}

/**
 * The status of an open listing: AVAILABLE while quantity is left to reserve; otherwise RESERVED
 * while a reservation is still waiting for its handover or its receipt confirmation, and
 * COMPLETED once every reservation is confirmed.
 */
export function openStatus(availableQuantity: number, counts: ReservationCounts): ListingStatus {
  if (availableQuantity > 0) return 'AVAILABLE';
  const waiting = (counts.RESERVED ?? 0) + (counts.PICKED_UP ?? 0);
  return waiting === 0 && (counts.COMPLETED ?? 0) > 0 ? 'COMPLETED' : 'RESERVED';
}

/** openStatus() for a listing whose row is locked in `tx`. */
export async function openStatusOf(
  tx: Tx,
  listingId: string,
  availableQuantity: number,
): Promise<ListingStatus> {
  if (availableQuantity > 0) return 'AVAILABLE';
  return openStatus(availableQuantity, await reservationsRepository.countByStatus(tx, listingId));
}

/**
 * Expiry policy, applied when the pickup deadline of an open listing has passed:
 * - its reservations that were not handed over (RESERVED) become EXPIRED and their quantity
 *   goes back to the listing, so the numbers stay consistent;
 * - the listing becomes COMPLETED if some of it was handed over, otherwise EXPIRED;
 * - reservations already handed over are untouched: the charity can still confirm its receipt.
 *
 * There is no background job. Requests call this first: with a `listingId` before working on
 * that listing, without one before listing many. Each listing is closed in its own transaction
 * under its row lock, so concurrent requests cannot close it twice.
 */
export async function expireOverdue(now: Date, listingId?: string): Promise<void> {
  const overdue = await listingsRepository.findOverdueIds(now, EXPIRY_BATCH, listingId);

  for (const id of overdue) {
    await runInTransaction(async (tx) => {
      const listing = await listingsRepository.lockForUpdate(tx, id);
      // Another request may have closed it, or the donor moved the deadline, since the search.
      if (!listing || !isOpen(listing.status) || listing.pickupDeadline > now) return;

      const released = await reservationsRepository.releaseReserved(tx, id, {
        status: 'EXPIRED',
        expiredAt: now,
      });
      const counts = await reservationsRepository.countByStatus(tx, id);
      const handedOver = (counts.PICKED_UP ?? 0) + (counts.COMPLETED ?? 0);

      await listingsRepository.update(tx, id, {
        availableQuantity: listing.availableQuantity + released,
        status: handedOver > 0 ? 'COMPLETED' : 'EXPIRED',
      });
    });
  }
}
