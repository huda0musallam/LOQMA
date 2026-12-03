import { runInTransaction } from '../../db/prisma.js';
import type { AuditAction, ListingStatus } from '../../generated/prisma/enums.js';
import type { AuthContext, MemberContext } from '../../lib/authContext.js';
import { HttpError } from '../../lib/http.js';
import { detectImageType, MAX_IMAGE_BYTES } from '../../lib/imageType.js';
import { type Page, toSkipTake } from '../../lib/schemas.js';
import { auditRepository } from '../audit/audit.repository.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { type ImageStore, postgresImageStore } from './imageStore.js';
import { closeOverdueListings, syncListingStatus } from './listing.lifecycle.js';
import {
  type ListingDetailRow,
  type ListingSummaryRow,
  listingsRepository,
} from './listings.repository.js';
import type {
  CreateListingInput,
  SearchListingsQuery,
  UpdateListingInput,
} from './listings.schemas.js';

const imageStore: ImageStore = postgresImageStore;

const notFound = () => new HttpError(404, 'LISTING_NOT_FOUND', 'الإعلان غير موجود.');
const notEditable = () =>
  new HttpError(409, 'LISTING_NOT_EDITABLE', 'لا يمكن تعديل هذا الإعلان في حالته الحالية.');

const EDITABLE: readonly ListingStatus[] = ['DRAFT', 'AVAILABLE', 'RESERVED'];

export function imageUrl(listingId: string, image: { updatedAt: Date } | null): string | null {
  return image ? `/api/listings/${listingId}/image?v=${image.updatedAt.getTime()}` : null;
}

export function presentSummary<T extends ListingSummaryRow>(row: T) {
  const { image, ...rest } = row;
  return {
    ...rest,
    reservedQuantity: row.totalQuantity - row.availableQuantity,
    imageUrl: imageUrl(row.id, image),
  };
}

function presentDetail(row: ListingDetailRow) {
  return presentSummary(row);
}

/** Who may see a listing: its donor, admins, approved charities while it is published, and
 *  any charity that has a reservation on it. Others get 404 so existence is not revealed. */
async function assertCanView(
  auth: AuthContext,
  listing: {
    id: string;
    organizationId: string;
    status: ListingStatus;
    organization: { verificationStatus: string };
  },
): Promise<'admin' | 'owner' | 'charity'> {
  if (auth.role === 'ADMIN') return 'admin';
  const organization = auth.organization;
  if (!organization) throw notFound();
  if (organization.id === listing.organizationId) return 'owner';
  if (organization.type !== 'CHARITY') throw notFound();
  const published =
    (listing.status === 'AVAILABLE' || listing.status === 'RESERVED') &&
    listing.organization.verificationStatus === 'APPROVED';
  if (organization.verificationStatus === 'APPROVED' && published) return 'charity';
  if (await reservationsRepository.existsForCharity(listing.id, organization.id)) return 'charity';
  throw notFound();
}

export async function getDetail(auth: AuthContext, listingId: string) {
  await closeOverdueListings();
  const access = await listingsRepository.findAccess(listingId);
  if (!access) throw notFound();
  const viewer = await assertCanView(auth, access);
  const listing = await listingsRepository.findDetail(listingId);
  if (!listing) throw notFound();
  // Donors and admins see every reservation; a charity sees only its own.
  const reservations = await reservationsRepository.listForListing(
    listingId,
    viewer === 'charity' ? auth.organization?.id : undefined,
  );
  return { ...presentDetail(listing), reservations };
}

export async function create(member: MemberContext, input: CreateListingInput) {
  const { id } = await listingsRepository.create(member.organization.id, input);
  return getDetail(member, id);
}

/** Loads a listing the member's organization owns (404 otherwise), locked in `tx`. */
async function lockOwned(tx: Parameters<typeof listingsRepository.lockForUpdate>[0], member: MemberContext, listingId: string) {
  const listing = await listingsRepository.lockForUpdate(tx, listingId);
  if (!listing || listing.organizationId !== member.organization.id) throw notFound();
  return listing;
}

export async function update(member: MemberContext, listingId: string, input: UpdateListingInput) {
  const now = new Date();
  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, member, listingId);
    if (!EDITABLE.includes(listing.status)) throw notEditable();

    let availableQuantity = listing.availableQuantity;
    if (input.totalQuantity !== undefined) {
      const held = listing.totalQuantity - listing.availableQuantity;
      if (input.totalQuantity < held) {
        throw new HttpError(
          409,
          'QUANTITY_BELOW_RESERVED',
          `لا يمكن أن تقل الكمية عن الكمية المحجوزة حالياً (${held}).`,
          { reservedQuantity: held },
        );
      }
      availableQuantity = input.totalQuantity - held;
    }
    const pickupDeadline = input.pickupDeadline ?? listing.pickupDeadline;
    await listingsRepository.update(tx, listingId, { ...input, availableQuantity });
    await syncListingStatus(tx, { ...listing, availableQuantity, pickupDeadline }, now);
  });
  return getDetail(member, listingId);
}

/**
 * Stores the listing's photo after checking its real type and size. Uploading the first photo
 * publishes a DRAFT listing (a real photo is required before charities can see it).
 */
export async function uploadImage(member: MemberContext, listingId: string, body: unknown) {
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'يجب رفع صورة بصيغة JPEG أو PNG أو WebP.',
    );
  }
  if (body.length > MAX_IMAGE_BYTES) {
    throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'حجم الصورة يجب ألا يتجاوز 2 ميغابايت.');
  }
  const mimeType = detectImageType(body);
  if (!mimeType) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'الملف ليس صورة صالحة. الصيغ المقبولة: JPEG أو PNG أو WebP.',
    );
  }

  const now = new Date();
  await runInTransaction(async (tx) => {
    const listing = await lockOwned(tx, member, listingId);
    if (!EDITABLE.includes(listing.status)) throw notEditable();
    await imageStore.save(tx, listingId, { mimeType, data: body });
    if (listing.status === 'DRAFT') {
      if (listing.pickupDeadline <= now) {
        throw new HttpError(
          409,
          'LISTING_EXPIRED',
          'انتهى آخر موعد للاستلام. عدّل الموعد قبل نشر الإعلان.',
        );
      }
      await listingsRepository.update(tx, listingId, { status: 'AVAILABLE', publishedAt: now });
      await auditRepository.record(tx, {
        actorId: member.userId,
        action: 'LISTING_PUBLISHED',
        entityType: 'LISTING',
        entityId: listingId,
      });
    }
  });
  return getDetail(member, listingId);
}

export async function getImage(auth: AuthContext, listingId: string) {
  const access = await listingsRepository.findAccess(listingId);
  if (!access) throw notFound();
  await assertCanView(auth, access);
  const image = await imageStore.load(listingId);
  if (!image) throw new HttpError(404, 'IMAGE_NOT_FOUND', 'لا توجد صورة لهذا الإعلان.');
  return image;
}

/**
 * Closes a listing (donor cancellation or admin removal). Reservations still waiting for
 * handover are cancelled and their quantity released; handed-over ones are kept.
 */
async function close(
  listingId: string,
  options: {
    actorId: string;
    ownerOrganizationId?: string;
    status: 'CANCELLED' | 'REMOVED';
    action: AuditAction;
    note: string | null;
  },
) {
  await runInTransaction(async (tx) => {
    const listing = await listingsRepository.lockForUpdate(tx, listingId);
    if (!listing) throw notFound();
    if (options.ownerOrganizationId && listing.organizationId !== options.ownerOrganizationId) {
      throw notFound();
    }
    if (listing.status === 'CANCELLED' || listing.status === 'REMOVED') {
      throw new HttpError(409, 'LISTING_CLOSED', 'هذا الإعلان مغلق مسبقاً.');
    }
    // Donors may withdraw open listings only; admins may also remove completed/expired ones.
    if (options.ownerOrganizationId && !EDITABLE.includes(listing.status)) throw notEditable();
    let released = 0;
    const reason =
      options.status === 'REMOVED' ? 'أزالت إدارة المنصة الإعلان.' : 'ألغى المتبرع الإعلان.';
    for (const reservation of await reservationsRepository.findReservedOnListing(tx, listingId)) {
      const cancelled = await reservationsRepository.transition(tx, reservation.id, ['RESERVED'], {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
      });
      if (!cancelled) continue;
      released += reservation.reservedQuantity;
      await auditRepository.record(tx, {
        actorId: options.actorId,
        action: 'RESERVATION_CANCELLED',
        entityType: 'RESERVATION',
        entityId: reservation.id,
        note: reason,
        metadata: { releasedQuantity: reservation.reservedQuantity },
      });
    }
    await listingsRepository.update(tx, listingId, {
      status: options.status,
      statusNote: options.note,
      availableQuantity: listing.availableQuantity + released,
    });
    await auditRepository.record(tx, {
      actorId: options.actorId,
      action: options.action,
      entityType: 'LISTING',
      entityId: listingId,
      note: options.note,
      metadata: { cancelledReservationsQuantity: released },
    });
  });
}

export async function cancel(member: MemberContext, listingId: string, reason: string | null) {
  await close(listingId, {
    actorId: member.userId,
    ownerOrganizationId: member.organization.id,
    status: 'CANCELLED',
    action: 'LISTING_CANCELLED',
    note: reason,
  });
  return getDetail(member, listingId);
}

export async function remove(admin: AuthContext, listingId: string, note: string) {
  await close(listingId, {
    actorId: admin.userId,
    status: 'REMOVED',
    action: 'LISTING_REMOVED',
    note,
  });
  return getDetail(admin, listingId);
}

export async function search(query: SearchListingsQuery): Promise<Page<unknown>> {
  const { items, total } = await listingsRepository.searchAvailable({
    governorate: query.governorate,
    city: query.city,
    category: query.category,
    minQuantity: query.minQuantity,
    now: new Date(),
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(presentSummary), total, page: query.page, pageSize: query.pageSize };
}

export async function list(query: {
  organizationId?: string;
  status?: ListingStatus;
  page: number;
  pageSize: number;
}): Promise<Page<unknown>> {
  await closeOverdueListings();
  const { items, total } = await listingsRepository.list({
    organizationId: query.organizationId,
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return {
    items: items.map(({ _count, ...row }) => ({
      ...presentSummary(row),
      activeReservations: _count.reservations,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}
