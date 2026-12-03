import { runInTransaction, type Tx } from '../../db/prisma.js';
import { HttpError, validationError } from '../../lib/http.js';
import { detectImageType, MAX_IMAGE_BYTES } from '../../lib/imageType.js';
import { toSkipTake } from '../../lib/schemas.js';
import type { AuthUser } from '../auth/auth.service.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { imageStore } from './listingImages.repository.js';
import { expireOverdue, isOpen, openStatusOf } from './listings.lifecycle.js';
import {
  type AdminListingRecord,
  type ListingChanges,
  type ListingDetailRecord,
  type ListingSummaryRecord,
  listingsRepository,
} from './listings.repository.js';
import {
  type AdminDonationsQuery,
  type CreateDonationInput,
  type MyDonationsQuery,
  type RemoveDonationInput,
  scheduleIssues,
  type SearchDonationsQuery,
  type UpdateDonationInput,
} from './listings.schemas.js';

// A food listing is called a "donation" in the API, so the error codes and messages say so.

/** Also used by the reservations service. */
export function donationNotFound(): HttpError {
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

function imageNotFound(): HttpError {
  return new HttpError(404, 'IMAGE_NOT_FOUND', 'لا توجد صورة لهذا التبرع.');
}

function unsupportedImage(): HttpError {
  return new HttpError(
    415,
    'UNSUPPORTED_IMAGE_TYPE',
    'الملف ليس صورة صالحة. الصيغ المقبولة: JPEG أو PNG أو WebP.',
  );
}

/** Also used by the upload route, which enforces the same limit while reading the body. */
export function imageTooLarge(): HttpError {
  return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'حجم الصورة يجب ألا يتجاوز 2 ميغابايت.');
}

/**
 * Path of a listing's photo, relative to the API origin. The version changes with the photo,
 * so browsers can cache the image and still show a replacement at once.
 */
export function imageUrlOf(listingId: string, image: { updatedAt: Date } | null): string | null {
  return image ? `/api/donations/${listingId}/image?v=${image.updatedAt.getTime()}` : null;
}

/** The API shape of a listing. The donor's phone and address are never part of it. */
function present<T extends ListingSummaryRecord>(record: T) {
  const { organization, image, ...listing } = record;
  return {
    ...listing,
    reservedQuantity: listing.totalQuantity - listing.availableQuantity,
    imageUrl: imageUrlOf(listing.id, image),
    restaurant: {
      id: organization.id,
      name: organization.name,
      type: organization.type,
      governorate: organization.governorate,
      district: organization.district,
    },
  };
}

/** A listing for admins: also the review status of its organization. */
function presentForAdmin(record: AdminListingRecord) {
  const donation = present(record);
  return {
    ...donation,
    restaurant: { ...donation.restaurant, status: record.organization.status },
  };
}

/** The organization of a signed-in member; admins have none and own no donations. */
function organizationIdOf(user: AuthUser): string {
  if (!user.organization) throw forbidden();
  return user.organization.id;
}

/** Public search over the donations of approved organizations. */
export async function search(query: SearchDonationsQuery) {
  await expireOverdue(new Date());
  const { page, pageSize, ...filters } = query;
  const { items, total } = await listingsRepository.search({
    ...filters,
    ...toSkipTake(page, pageSize),
  });
  return { items: items.map(present), page, pageSize, total };
}

/** The caller's organization's own donations, in every status. */
export async function listMine(user: AuthUser, query: MyDonationsQuery) {
  await expireOverdue(new Date());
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
  await expireOverdue(new Date(), id);
  const record = await findVisible(viewer, id);
  return { ...present(record), removal: await removalOf(viewer, record) };
}

/**
 * Why an admin removed the donation. Only its owner and admins are told; to everyone else a
 * removed donation is simply a cancelled one.
 */
async function removalOf(viewer: AuthUser | null, record: ListingDetailRecord) {
  const mayKnow = viewer?.role === 'ADMIN' || viewer?.organization?.id === record.organization.id;
  if (!mayKnow || record.status !== 'CANCELLED') return null;

  const removal = await listingsRepository.findRemoval(record.id);
  return removal ? { reason: removal.reason ?? '', removedAt: removal.createdAt } : null;
}

async function findVisible(viewer: AuthUser | null, id: string) {
  const record = await listingsRepository.findDetail(id);
  if (!record) throw donationNotFound();

  const { organization } = record;
  const visible =
    organization.status === 'APPROVED' ||
    viewer?.role === 'ADMIN' ||
    viewer?.organization?.id === organization.id;
  if (!visible) throw donationNotFound();

  return record;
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
  if (!listing) throw donationNotFound();
  if (listing.organizationId !== organizationIdOf(user)) throw forbidden();
  return listing;
}

export async function update(user: AuthUser, id: string, input: UpdateDonationInput) {
  const now = new Date();
  await expireOverdue(now, id);

  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, user, id);
    if (!isOpen(listing.status)) throw invalidStatus();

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
      changes.status = await openStatusOf(tx, id, changes.availableQuantity);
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

/**
 * The donor withdraws an open donation. It cannot be reopened. Reservations that were not
 * handed over are cancelled with it and their quantity released; the ones already handed over
 * are kept, so the charity can still confirm its receipt.
 */
export async function cancel(user: AuthUser, id: string) {
  const now = new Date();
  await expireOverdue(now, id);

  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, user, id);
    if (!isOpen(listing.status)) throw invalidStatus();

    await withdraw(tx, listing, user.id, now);
  });

  return getDetail(user, id);
}

/**
 * Closes an open listing as CANCELLED, for its donor or for an admin. The caller holds the
 * listing's row lock.
 */
async function withdraw(
  tx: Tx,
  listing: { id: string; availableQuantity: number },
  userId: string,
  now: Date,
) {
  const released = await reservationsRepository.releaseReserved(tx, listing.id, {
    status: 'CANCELLED',
    cancelledAt: now,
    cancelledById: userId,
  });
  await listingsRepository.update(tx, listing.id, {
    status: 'CANCELLED',
    availableQuantity: listing.availableQuantity + released,
  });
}

// ── Admin oversight ──────────────────────────────────────────────────────────────────────

/** Every donation, of every organization and in every status. */
export async function listForAdmin(query: AdminDonationsQuery) {
  await expireOverdue(new Date());
  const { page, pageSize, ...filters } = query;
  const { items, total } = await listingsRepository.listForAdmin({
    ...filters,
    ...toSkipTake(page, pageSize),
  });
  return { items: items.map(presentForAdmin), page, pageSize, total };
}

/**
 * An admin removes an open donation that breaks the rules. It has the effects of the donor's
 * own cancellation, and the admin, the time and the reason are recorded in the same
 * transaction: a donation is never removed without its record.
 */
export async function remove(admin: AuthUser, id: string, input: RemoveDonationInput) {
  const now = new Date();
  await expireOverdue(now, id);

  await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, id);
    if (!listing) throw donationNotFound();
    if (!isOpen(listing.status)) throw invalidStatus();

    await withdraw(tx, listing, admin.id, now);
    await listingsRepository.recordRemoval(tx, {
      adminId: admin.id,
      organizationId: listing.organizationId,
      listingId: id,
      reason: input.reason,
    });
  });

  return getDetail(admin, id);
}

/**
 * Stores the photo of an open donation, replacing the previous one. `body` is the raw request
 * body: only a JPEG, PNG or WebP file, recognized by its content, is accepted.
 */
export async function setImage(user: AuthUser, id: string, body: unknown) {
  if (!Buffer.isBuffer(body)) throw unsupportedImage();
  if (body.length > MAX_IMAGE_BYTES) throw imageTooLarge();
  const mimeType = detectImageType(body);
  if (!mimeType) throw unsupportedImage();

  await expireOverdue(new Date(), id);
  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, user, id);
    if (!isOpen(listing.status)) throw invalidStatus();
    await imageStore.save(tx, id, { mimeType, data: body });
  });

  return getDetail(user, id);
}

/** The photo itself. It is visible to whoever may see the donation. */
export async function getImage(viewer: AuthUser | null, id: string) {
  await findVisible(viewer, id);
  const image = await imageStore.load(id);
  if (!image) throw imageNotFound();
  return image;
}

/** The owner removes the photo. Allowed in every status: a wrong photo must be removable. */
export async function removeImage(user: AuthUser, id: string): Promise<void> {
  await runInTransaction(async (tx) => {
    await lockOwned(tx, user, id);
    if (!(await imageStore.remove(tx, id))) throw imageNotFound();
  });
}
