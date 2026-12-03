import { runInTransaction, type Tx } from '../../db/prisma.js';
import type { ListingStatus } from '../../generated/prisma/enums.js';
import { HttpError, validationError } from '../../lib/http.js';
import { toSkipTake } from '../../lib/schemas.js';
import type { AuthUser } from '../auth/auth.service.js';
import {
  type ListingChanges,
  type ListingSummaryRecord,
  listingsRepository,
} from './listings.repository.js';
import {
  type CreateDonationInput,
  type MyDonationsQuery,
  scheduleIssues,
  type SearchDonationsQuery,
  type UpdateDonationInput,
} from './listings.schemas.js';

// A food listing is called a "donation" in the API, so the error codes and messages say so.

/** Statuses in which a donation can still be reserved, edited or cancelled. */
const OPEN_STATUSES: readonly ListingStatus[] = ['AVAILABLE', 'RESERVED'];

function notFound(): HttpError {
  return new HttpError(404, 'DONATION_NOT_FOUND', 'التبرع غير موجود.');
}

function forbidden(): HttpError {
  return new HttpError(403, 'FORBIDDEN', 'ليس لديك صلاحية لتنفيذ هذا الإجراء.');
}

function invalidStatus(): HttpError {
  return new HttpError(
    409,
    'INVALID_DONATION_STATUS',
    'لا يمكن تنفيذ هذا الإجراء على الحالة الحالية للتبرع. حدّث الصفحة وحاول مجدداً.',
  );
}

/** The API shape of a listing. The donor's phone and address are never part of it. */
function present<T extends ListingSummaryRecord>(record: T) {
  const { organization, ...listing } = record;
  return {
    ...listing,
    reservedQuantity: listing.totalQuantity - listing.availableQuantity,
    // Food photos are a separate feature; until it exists there is never an image.
    imageUrl: null,
    restaurant: {
      id: organization.id,
      name: organization.name,
      type: organization.type,
      governorate: organization.governorate,
      district: organization.district,
    },
  };
}

/** The organization of a signed-in member; admins have none and own no donations. */
function organizationIdOf(user: AuthUser): string {
  if (!user.organization) throw forbidden();
  return user.organization.id;
}

/** Public search over the donations of approved organizations. */
export async function search(query: SearchDonationsQuery) {
  await listingsRepository.expireOverdue(new Date());
  const { page, pageSize, ...filters } = query;
  const { items, total } = await listingsRepository.search({
    ...filters,
    ...toSkipTake(page, pageSize),
  });
  return { items: items.map(present), page, pageSize, total };
}

/** The caller's organization's own donations, in every status. */
export async function listMine(user: AuthUser, query: MyDonationsQuery) {
  await listingsRepository.expireOverdue(new Date());
  const { items, total } = await listingsRepository.listForOrganization({
    organizationId: organizationIdOf(user),
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), page: query.page, pageSize: query.pageSize, total };
}

/**
 * One donation. Donations of approved organizations are public; the others are visible to
 * their owner and to admins only, and look missing (404) to everyone else.
 */
export async function getDetail(viewer: AuthUser | null, id: string) {
  await listingsRepository.expireOverdue(new Date());
  const record = await listingsRepository.findDetail(id);
  if (!record) throw notFound();

  const { organization } = record;
  const visible =
    organization.status === 'APPROVED' ||
    viewer?.role === 'ADMIN' ||
    viewer?.organization?.id === organization.id;
  if (!visible) throw notFound();

  return present(record);
}

export async function create(user: AuthUser, input: CreateDonationInput) {
  const { id } = await listingsRepository.create(organizationIdOf(user), {
    ...input,
    availableQuantity: input.totalQuantity,
  });
  return getDetail(user, id);
}

/** Locks a donation for a change by its owner: 404 when missing, 403 for anyone else. */
async function lockOwned(tx: Tx, user: AuthUser, id: string) {
  const listing = await listingsRepository.lockForUpdate(tx, id);
  if (!listing) throw notFound();
  if (listing.organizationId !== organizationIdOf(user)) throw forbidden();
  return listing;
}

export async function update(user: AuthUser, id: string, input: UpdateDonationInput) {
  const now = new Date();
  await listingsRepository.expireOverdue(now);

  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, user, id);
    if (!OPEN_STATUSES.includes(listing.status)) throw invalidStatus();

    const changes: ListingChanges = { ...input };
    if (input.totalQuantity !== undefined) {
      // What is already reserved stays reserved; only the available part follows the total.
      const reservedQuantity = listing.totalQuantity - listing.availableQuantity;
      if (input.totalQuantity < reservedQuantity) {
        throw new HttpError(
          409,
          'QUANTITY_BELOW_RESERVED',
          `لا يمكن أن تقل الكمية عن الكمية المحجوزة حالياً (${reservedQuantity}).`,
          { reservedQuantity },
        );
      }
      changes.availableQuantity = input.totalQuantity - reservedQuantity;
      changes.status = changes.availableQuantity > 0 ? 'AVAILABLE' : 'RESERVED';
    }

    const issues = scheduleIssues(
      {
        pickupStartAt:
          input.pickupStartAt === undefined ? listing.pickupStartAt : input.pickupStartAt,
        pickupDeadline: input.pickupDeadline ?? listing.pickupDeadline,
        preparedAt: input.preparedAt === undefined ? listing.preparedAt : input.preparedAt,
      },
      now,
    );
    if (issues.length > 0) {
      throw validationError(
        issues.map(({ field, message }) => ({ path: `body.${field}`, message })),
      );
    }

    await listingsRepository.update(tx, id, changes);
  });

  return getDetail(user, id);
}

/** The donor withdraws an open donation. It cannot be reopened. */
export async function cancel(user: AuthUser, id: string) {
  await listingsRepository.expireOverdue(new Date());

  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, user, id);
    if (!OPEN_STATUSES.includes(listing.status)) throw invalidStatus();
    await listingsRepository.update(tx, id, { status: 'CANCELLED' });
  });

  return getDetail(user, id);
}
