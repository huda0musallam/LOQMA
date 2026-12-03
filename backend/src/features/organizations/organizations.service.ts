import { runInTransaction } from '../../db/prisma.js';
import type { AdminActionType, OrganizationStatus } from '../../generated/prisma/enums.js';
import { HttpError } from '../../lib/http.js';
import { toSkipTake } from '../../lib/schemas.js';
import { organizationsRepository } from './organizations.repository.js';
import type { ListOrganizationsQuery, ReviewDecision } from './organizations.schemas.js';

// The review state machine: which statuses an admin may move an organization to.
const ALLOWED_DECISIONS: Record<OrganizationStatus, readonly ReviewDecision['status'][]> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['SUSPENDED'],
  REJECTED: ['APPROVED'],
  SUSPENDED: ['APPROVED'],
};

const ACTION_TYPES: Record<ReviewDecision['status'], AdminActionType> = {
  APPROVED: 'ORGANIZATION_APPROVED',
  REJECTED: 'ORGANIZATION_REJECTED',
  SUSPENDED: 'ORGANIZATION_SUSPENDED',
};

/** The decision behind a review action; undefined for any other admin action. */
function decisionOf(type: AdminActionType): ReviewDecision['status'] | undefined {
  const statuses = Object.keys(ACTION_TYPES) as ReviewDecision['status'][];
  return statuses.find((status) => ACTION_TYPES[status] === type);
}

function notFound(): HttpError {
  return new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'المنظمة غير موجودة.');
}

function invalidStatus(): HttpError {
  return new HttpError(
    409,
    'INVALID_ORGANIZATION_STATUS',
    'لا يمكن تنفيذ هذا القرار على الحالة الحالية للمنظمة. حدّث الصفحة وحاول مجدداً.',
  );
}

/** The API shape: whether the profile is completed, not when. */
function present<T extends { profileCompletedAt: Date | null }>(record: T) {
  const { profileCompletedAt, ...organization } = record;
  return { ...organization, profileCompleted: profileCompletedAt !== null };
}

export async function list(query: ListOrganizationsQuery) {
  const { items, total } = await organizationsRepository.list({
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), page: query.page, pageSize: query.pageSize, total };
}

export async function getDetail(id: string) {
  const record = await organizationsRepository.findDetail(id);
  if (!record) throw notFound();

  const { adminActions, ...organization } = record;
  // The API calls a listing a donation.
  const history = adminActions.map(({ listingId, ...action }) => ({
    ...action,
    donationId: listingId,
  }));
  return { ...present(organization), history };
}

/**
 * What an organization may know about its own review: its status and the last decision with
 * its reason, so a rejected or suspended account learns why. The admin who decided stays
 * internal, and the removal of a single donation is not a review decision.
 */
export async function getOwnReview(organization: { id: string; status: OrganizationStatus }) {
  const last = await organizationsRepository.findLastAction(
    organization.id,
    Object.values(ACTION_TYPES),
  );
  const decision = last && decisionOf(last.type);
  return {
    status: organization.status,
    lastDecision:
      last && decision
        ? { status: decision, reason: last.reason, decidedAt: last.createdAt }
        : null,
  };
}

/** Applies an admin's review decision and records it; both happen or neither does. */
export async function decide(adminId: string, organizationId: string, decision: ReviewDecision) {
  const current = await organizationsRepository.findStatus(organizationId);
  if (!current) throw notFound();
  if (!ALLOWED_DECISIONS[current.status].includes(decision.status)) throw invalidStatus();
  // There is nothing to review yet: no establishment type, phone or address. A completed profile
  // never becomes incomplete again, so this check cannot be overtaken by a concurrent request.
  if (decision.status === 'APPROVED' && current.profileCompletedAt === null) {
    throw new HttpError(409, 'PROFILE_INCOMPLETE', 'لا يمكن اعتماد منظمة لم تستكمل بياناتها بعد.');
  }

  await runInTransaction(async (tx) => {
    const changed = await organizationsRepository.changeStatus(
      tx,
      organizationId,
      current.status,
      decision.status,
    );
    // Another admin decided between the read above and this write: nothing is recorded.
    if (changed === 0) throw invalidStatus();

    await organizationsRepository.recordAction(tx, {
      type: ACTION_TYPES[decision.status],
      adminId,
      organizationId,
      reason: decision.reason,
    });
  });

  return getDetail(organizationId);
}
