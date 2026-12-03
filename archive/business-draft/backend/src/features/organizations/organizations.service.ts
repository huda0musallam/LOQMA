import { runInTransaction } from '../../db/prisma.js';
import type {
  AuditAction,
  OrganizationType,
  VerificationStatus,
} from '../../generated/prisma/enums.js';
import type { MemberContext } from '../../lib/authContext.js';
import { HttpError } from '../../lib/http.js';
import { type Page, toSkipTake } from '../../lib/schemas.js';
import { auditRepository } from '../audit/audit.repository.js';
import { organizationsRepository } from './organizations.repository.js';
import type { OrganizationDecision, OrganizationProfileInput } from './organizations.schemas.js';

const notFound = () => new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'المنظمة غير موجودة.');

/** Resubmits the organization's details for review. Allowed while PENDING or REJECTED. */
export async function resubmitMine(member: MemberContext, input: OrganizationProfileInput) {
  const organizationId = member.organization.id;
  const updated = await runInTransaction(async (tx) => {
    const ok = await organizationsRepository.updateProfileIfStatus(
      tx,
      organizationId,
      ['PENDING', 'REJECTED'],
      input,
      new Date(),
    );
    if (ok) {
      await auditRepository.record(tx, {
        actorId: member.userId,
        action: 'ORGANIZATION_SUBMITTED',
        entityType: 'ORGANIZATION',
        entityId: organizationId,
      });
    }
    return ok;
  });
  if (!updated) {
    throw new HttpError(
      409,
      'ORGANIZATION_LOCKED',
      'لا يمكن تعديل بيانات منظمة معتمدة أو موقوفة. تواصل مع إدارة المنصة.',
    );
  }
  const profile = await organizationsRepository.findProfile(organizationId);
  if (!profile) throw notFound();
  return profile;
}

const TRANSITIONS: Record<
  OrganizationDecision['decision'],
  { from: VerificationStatus[]; to: VerificationStatus; action: AuditAction }
> = {
  APPROVE: { from: ['PENDING', 'REJECTED'], to: 'APPROVED', action: 'ORGANIZATION_APPROVED' },
  REJECT: { from: ['PENDING'], to: 'REJECTED', action: 'ORGANIZATION_REJECTED' },
  SUSPEND: { from: ['APPROVED'], to: 'SUSPENDED', action: 'ORGANIZATION_SUSPENDED' },
  REINSTATE: { from: ['SUSPENDED'], to: 'APPROVED', action: 'ORGANIZATION_REINSTATED' },
};

/** Admin decision on an organization; recorded in the audit log with its reason. */
export async function decide(adminId: string, organizationId: string, input: OrganizationDecision) {
  const transition = TRANSITIONS[input.decision];
  const note = input.note || null;
  const outcome = await runInTransaction(async (tx) => {
    const ok = await organizationsRepository.setStatusIfStatus(
      tx,
      organizationId,
      transition.from,
      transition.to,
      { note, reviewedById: adminId, now: new Date() },
    );
    if (ok) {
      await auditRepository.record(tx, {
        actorId: adminId,
        action: transition.action,
        entityType: 'ORGANIZATION',
        entityId: organizationId,
        note,
      });
    }
    return ok;
  });

  if (!outcome) {
    const current = await organizationsRepository.findStatus(organizationId);
    if (!current) throw notFound();
    throw new HttpError(
      409,
      'INVALID_TRANSITION',
      'لا يمكن تطبيق هذا القرار على المنظمة في حالتها الحالية.',
      { currentStatus: current.verificationStatus },
    );
  }
  return getForAdmin(organizationId);
}

export async function listForAdmin(query: {
  status?: VerificationStatus;
  type?: OrganizationType;
  page: number;
  pageSize: number;
}): Promise<Page<unknown>> {
  const { items, total } = await organizationsRepository.listForAdmin({
    status: query.status,
    type: query.type,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function getForAdmin(organizationId: string) {
  const organization = await organizationsRepository.findForAdmin(organizationId);
  if (!organization) throw notFound();
  return organization;
}
