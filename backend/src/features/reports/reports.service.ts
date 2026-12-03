import { HttpError } from '../../lib/http.js';
import { toSkipTake } from '../../lib/schemas.js';
import type { AuthUser } from '../auth/auth.service.js';
import { listingsRepository } from '../listings/listings.repository.js';
import { donationNotFound } from '../listings/listings.service.js';
import { reservationsRepository } from '../reservations/reservations.repository.js';
import { reservationNotFound } from '../reservations/reservations.service.js';
import {
  type AdminReportRecord,
  type ReportRecord,
  reportsRepository,
} from './reports.repository.js';
import type {
  AdminReportsQuery,
  CreateReportInput,
  MyReportsQuery,
  ReportDecision,
} from './reports.schemas.js';

// A report is one organization's statement about a donation or a reservation. It is shown to
// the organization that wrote it and to admins, never to the organization it is about.

function notFound(): HttpError {
  return new HttpError(404, 'REPORT_NOT_FOUND', 'البلاغ غير موجود.');
}

function invalidStatus(): HttpError {
  return new HttpError(
    409,
    'INVALID_REPORT_STATUS',
    'تمت مراجعة هذا البلاغ مسبقاً ولا يمكن تغيير القرار. حدّث الصفحة.',
  );
}

/** The API shape of a report for the organization that wrote it. */
function present(record: ReportRecord) {
  const { listing, ...report } = record;
  return { ...report, donation: listing };
}

/** The API shape of a report for admins. */
function presentForAdmin(record: AdminReportRecord) {
  const { listing, reporterOrganization, reporter, ...report } = record;
  return {
    ...report,
    donation: listing,
    reporter: { organization: reporterOrganization, user: reporter },
  };
}

function organizationIdOf(user: AuthUser): string {
  const id = user.organization?.id;
  // The routes admit organization members only; this narrows the type.
  if (!id) throw notFound();
  return id;
}

interface Target {
  listingId: string;
  reservationId: string | null;
  /** Who the report is about. */
  reportedOrganizationId: string;
}

/** A donation is reported by a charity that can see it; the report is about its donor. */
async function donationTarget(user: AuthUser, donationId: string): Promise<Target> {
  if (user.role !== 'CHARITY') {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'البلاغ عن تبرع متاح للجمعيات. للبلاغ عن جمعية اختر الحجز المعني.',
    );
  }
  const listing = await listingsRepository.findDetail(donationId);
  // The same rule as browsing: donations of organizations that are not approved are not shown.
  if (!listing || listing.organization.status !== 'APPROVED') throw donationNotFound();

  return {
    listingId: listing.id,
    reservationId: null,
    reportedOrganizationId: listing.organization.id,
  };
}

/** A reservation is reported by one of its two parties; the report is about the other one. */
async function reservationTarget(organizationId: string, reservationId: string): Promise<Target> {
  const parties = await reservationsRepository.findParties(reservationId);
  if (!parties) throw reservationNotFound();

  const charityId = parties.organizationId;
  const donorId = parties.listing.organizationId;
  // Reservations are not public: to anyone else this one does not exist.
  if (organizationId !== charityId && organizationId !== donorId) throw reservationNotFound();

  return {
    listingId: parties.listingId,
    reservationId,
    reportedOrganizationId: organizationId === charityId ? donorId : charityId,
  };
}

function targetOf(user: AuthUser, organizationId: string, input: CreateReportInput) {
  if (input.reservationId !== undefined) {
    return reservationTarget(organizationId, input.reservationId);
  }
  if (input.donationId !== undefined) return donationTarget(user, input.donationId);
  // The schema guarantees one of the two ids; this narrows the type.
  throw donationNotFound();
}

async function findMine(organizationId: string, id: string) {
  const record = await reportsRepository.findForReporter(id, organizationId);
  if (!record) throw notFound();
  return present(record);
}

export async function create(user: AuthUser, input: CreateReportInput) {
  const organizationId = organizationIdOf(user);
  const target = await targetOf(user, organizationId, input);

  // Two simultaneous requests could both pass this check. That leaves two reports with the same
  // text for the admin, which harms nothing, so it is not worth a lock.
  const open = await reportsRepository.countOpen({
    reporterOrganizationId: organizationId,
    listingId: target.listingId,
    reservationId: target.reservationId,
  });
  if (open > 0) {
    throw new HttpError(
      409,
      'REPORT_ALREADY_OPEN',
      'لديك بلاغ سابق عن الموضوع نفسه ما زال قيد المراجعة.',
    );
  }

  const { id } = await reportsRepository.create({
    ...target,
    reporterOrganizationId: organizationId,
    reporterId: user.id,
    reason: input.reason,
    description: input.description,
  });
  return findMine(organizationId, id);
}

export async function getMine(user: AuthUser, id: string) {
  return findMine(organizationIdOf(user), id);
}

export async function listMine(user: AuthUser, query: MyReportsQuery) {
  const { items, total } = await reportsRepository.listForReporter({
    organizationId: organizationIdOf(user),
    status: query.status,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(present), page: query.page, pageSize: query.pageSize, total };
}

export async function listForAdmin(query: AdminReportsQuery) {
  const { items, total } = await reportsRepository.listForAdmin({
    status: query.status,
    reason: query.reason,
    reportedOrganizationId: query.organizationId,
    ...toSkipTake(query.page, query.pageSize),
  });
  return { items: items.map(presentForAdmin), page: query.page, pageSize: query.pageSize, total };
}

export async function getForAdmin(id: string) {
  const record = await reportsRepository.findForAdmin(id);
  if (!record) throw notFound();
  return presentForAdmin(record);
}

/**
 * Records an admin's decision on an open report. The decision is written once on the report
 * (who, when, note); it does not change the reported organization, its donations or its
 * reservations. Acting on those is a separate, separately recorded admin action.
 */
export async function decide(adminId: string, id: string, decision: ReportDecision) {
  const current = await reportsRepository.findForAdmin(id);
  if (!current) throw notFound();
  if (current.status !== 'OPEN') throw invalidStatus();

  const changed = await reportsRepository.decide(id, {
    status: decision.status,
    resolutionNote: decision.note,
    resolvedAt: new Date(),
    resolvedById: adminId,
  });
  // Another admin decided between the read above and this write: the first decision stays.
  if (changed === 0) throw invalidStatus();

  return getForAdmin(id);
}
