import { runInTransaction } from '../../db/prisma.js';
import type { ReportStatus } from '../../generated/prisma/enums.js';
import type { MemberContext } from '../../lib/authContext.js';
import { HttpError } from '../../lib/http.js';
import { type Page, toSkipTake } from '../../lib/schemas.js';
import { auditRepository } from '../audit/audit.repository.js';
import { listingsRepository } from '../listings/listings.repository.js';
import * as listingsService from '../listings/listings.service.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { reportsRepository } from './reports.repository.js';
import type { CreateReportInput, ResolveReportInput } from './reports.schemas.js';

const notFound = () => new HttpError(404, 'REPORT_NOT_FOUND', 'البلاغ غير موجود.');
const targetNotFound = () =>
  new HttpError(404, 'REPORT_TARGET_NOT_FOUND', 'موضوع البلاغ غير موجود.');

/** Works out which organization a report is about, checking the reporter may see the target. */
async function resolveTarget(member: MemberContext, input: CreateReportInput) {
  const own = member.organization.id;
  if (input.reservationId) {
    const reservation = await reservationsRepository.findAccess(input.reservationId);
    if (!reservation) throw targetNotFound();
    const donorId = reservation.listing.organizationId;
    if (reservation.charityOrganizationId === own) {
      return { reportedOrganizationId: donorId, listingId: reservation.listingId };
    }
    if (donorId === own) {
      return {
        reportedOrganizationId: reservation.charityOrganizationId,
        listingId: reservation.listingId,
      };
    }
    throw targetNotFound();
  }
  if (input.listingId) {
    // Reuses the listing visibility rules: a member can only report what it can see.
    await listingsService.getDetail(member, input.listingId).catch(() => {
      throw targetNotFound();
    });
    const listing = await listingsRepository.findAccess(input.listingId);
    if (!listing) throw targetNotFound();
    return { reportedOrganizationId: listing.organizationId, listingId: listing.id };
  }
  const organizationId = input.organizationId ?? '';
  if (!(await reportsRepository.organizationExists(organizationId))) throw targetNotFound();
  return { reportedOrganizationId: organizationId, listingId: null };
}

export async function create(member: MemberContext, input: CreateReportInput) {
  const target = await resolveTarget(member, input);
  if (target.reportedOrganizationId === member.organization.id) {
    throw new HttpError(400, 'INVALID_REPORT_TARGET', 'لا يمكنك تقديم بلاغ عن منظمتك.');
  }
  const id = await runInTransaction(async (tx) => {
    const report = await reportsRepository.create(tx, {
      reporterId: member.userId,
      reportedOrganizationId: target.reportedOrganizationId,
      listingId: target.listingId,
      reservationId: input.reservationId ?? null,
      reason: input.reason,
      description: input.description,
    });
    await auditRepository.record(tx, {
      actorId: member.userId,
      action: 'REPORT_CREATED',
      entityType: 'REPORT',
      entityId: report.id,
      metadata: { reason: input.reason },
    });
    return report.id;
  });
  return reportsRepository.findById(id);
}

export async function list(query: {
  reporterId?: string;
  status?: ReportStatus;
  page: number;
  pageSize: number;
}): Promise<Page<unknown>> {
  const { items, total } = await reportsRepository.list({
    reporterId: query.reporterId,
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items, total, page: query.page, pageSize: query.pageSize };
}

/** Admin closes a report and records the action taken. */
export async function resolve(adminId: string, reportId: string, input: ResolveReportInput) {
  const resolved = await runInTransaction(async (tx) => {
    const ok = await reportsRepository.resolveIfOpen(tx, reportId, {
      status: input.outcome,
      resolutionNote: input.resolutionNote,
      resolvedById: adminId,
      resolvedAt: new Date(),
    });
    if (ok) {
      await auditRepository.record(tx, {
        actorId: adminId,
        action: input.outcome === 'RESOLVED' ? 'REPORT_RESOLVED' : 'REPORT_DISMISSED',
        entityType: 'REPORT',
        entityId: reportId,
        note: input.resolutionNote,
      });
    }
    return ok;
  });
  if (!resolved) {
    if (!(await reportsRepository.findStatus(reportId))) throw notFound();
    throw new HttpError(409, 'REPORT_CLOSED', 'تمت مراجعة هذا البلاغ مسبقاً.');
  }
  return reportsRepository.findById(reportId);
}
