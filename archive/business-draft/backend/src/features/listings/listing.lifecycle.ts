import { runInTransaction, type Tx } from '../../db/prisma.js';
import type { ListingStatus } from '../../generated/prisma/enums.js';
import { logger } from '../../lib/logger.js';
import { auditRepository } from '../audit/audit.repository.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { listingsRepository } from './listings.repository.js';

/**
 * Handover may still be confirmed up to 2 hours after the pickup deadline (collection often
 * happens right at the deadline). After that, reservations without handover expire.
 */
export const HANDOVER_GRACE_MS = 2 * 60 * 60 * 1000;

export function isPastHandoverWindow(pickupDeadline: Date, now: Date): boolean {
  return now.getTime() > pickupDeadline.getTime() + HANDOVER_GRACE_MS;
}

const OPEN_STATUSES: readonly ListingStatus[] = ['AVAILABLE', 'RESERVED'];

/**
 * Derives a published listing's status from its quantities and reservations:
 * - within the handover window: AVAILABLE while quantity remains, RESERVED while everything is
 *   held, COMPLETED once everything was reserved and every reservation is finished;
 * - after the window: COMPLETED if anything was handed over, otherwise EXPIRED.
 * DRAFT, CANCELLED, REMOVED and already closed listings keep their status.
 */
export function nextListingStatus(
  listing: { status: ListingStatus; availableQuantity: number; pickupDeadline: Date },
  counts: { active: number; handedOver: number },
  now: Date,
): ListingStatus {
  if (!OPEN_STATUSES.includes(listing.status)) return listing.status;
  if (isPastHandoverWindow(listing.pickupDeadline, now)) {
    return counts.handedOver > 0 ? 'COMPLETED' : 'EXPIRED';
  }
  if (listing.availableQuantity > 0) return 'AVAILABLE';
  return counts.active > 0 ? 'RESERVED' : 'COMPLETED';
}

/** Re-derives and stores the status of a listing already locked in `tx`. */
export async function syncListingStatus(
  tx: Tx,
  listing: { id: string; status: ListingStatus; availableQuantity: number; pickupDeadline: Date },
  now: Date,
): Promise<ListingStatus> {
  const counts = await reservationsRepository.countForListing(tx, listing.id);
  const status = nextListingStatus(listing, counts, now);
  if (status !== listing.status) await listingsRepository.update(tx, listing.id, { status });
  return status;
}

/**
 * Expiry policy, applied lazily before reads and transitions (no background worker needed):
 * for each open listing past its handover window, RESERVED reservations become EXPIRED, their
 * held quantity is released back to the listing (it is no longer reservable, so this only keeps
 * the quantities consistent), and the listing becomes COMPLETED or EXPIRED.
 */
export async function closeOverdueListings(now: Date = new Date()): Promise<number> {
  const ids = await listingsRepository.findOverdueIds(
    new Date(now.getTime() - HANDOVER_GRACE_MS),
    50,
  );
  for (const id of ids) {
    await runInTransaction(async (tx) => {
      const listing = await listingsRepository.lockForUpdate(tx, id);
      if (!listing || !OPEN_STATUSES.includes(listing.status)) return;
      if (!isPastHandoverWindow(listing.pickupDeadline, now)) return;

      let released = 0;
      for (const reservation of await reservationsRepository.findReservedOnListing(tx, id)) {
        const expired = await reservationsRepository.transition(tx, reservation.id, ['RESERVED'], {
          status: 'EXPIRED',
        });
        if (!expired) continue;
        released += reservation.reservedQuantity;
        await auditRepository.record(tx, {
          actorId: null,
          action: 'RESERVATION_EXPIRED',
          entityType: 'RESERVATION',
          entityId: reservation.id,
          metadata: { releasedQuantity: reservation.reservedQuantity },
        });
      }
      const availableQuantity = listing.availableQuantity + released;
      if (released > 0) await listingsRepository.update(tx, id, { availableQuantity });
      await syncListingStatus(tx, { ...listing, availableQuantity }, now);
    });
  }
  if (ids.length > 0) logger.info('closed overdue listings', { count: ids.length });
  return ids.length;
}
