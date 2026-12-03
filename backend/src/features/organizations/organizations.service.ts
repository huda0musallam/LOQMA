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

export async function list(query: ListOrganizationsQuery) {
  const { items, total } = await organizationsRepository.list({
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items, page: query.page, pageSize: query.pageSize, total };
}

export async function getDetail(id: string) {
  const record = await organizationsRepository.findDetail(id);
  if (!record) throw notFound();

  const { adminActions, ...organization } = record;
  return { ...organization, history: adminActions };
}

/** Applies an admin's review decision and records it; both happen or neither does. */
export async function decide(adminId: string, organizationId: string, decision: ReviewDecision) {
  const current = await organizationsRepository.findStatus(organizationId);
  if (!current) throw notFound();
  if (!ALLOWED_DECISIONS[current.status].includes(decision.status)) throw invalidStatus();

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
