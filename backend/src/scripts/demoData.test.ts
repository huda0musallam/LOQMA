import { describe, expect, it } from 'vitest';
import { openStatus, type ReservationCounts } from '../features/listings/listings.lifecycle.js';
import { scheduleIssues } from '../features/listings/listings.schemas.js';
import { endOfSyrianDay, startOfSyrianDay } from '../lib/syriaTime.js';
import { buildDemoData, DEMO_ADMIN_ID } from './demoData.js';

// The seed script writes these rows straight to the database, past the services. These tests
// hold the demo data to the rules the services enforce, at several times of the Syrian day.

const TIMES = {
  morning: new Date('2026-12-03T09:00:00+03:00'),
  'just after midnight': new Date('2026-12-03T00:10:00+03:00'),
  'late evening': new Date('2026-12-03T23:30:00+03:00'),
};

const HOLDING = ['RESERVED', 'PICKED_UP', 'COMPLETED'];
const OPEN = ['AVAILABLE', 'RESERVED'];

describe.each(Object.entries(TIMES))('demo data built in the %s', (_label, now) => {
  const data = buildDemoData(now);
  const organization = (id: string) => {
    const found = data.organizations.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`Unknown organization ${id}`);
    return found;
  };
  const listing = (id: string) => {
    const found = data.listings.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`Unknown listing ${id}`);
    return found;
  };
  const reservationsOf = (listingId: string) =>
    data.reservations.filter((reservation) => reservation.listingId === listingId);
  const userIds = new Set(data.users.map((user) => user.id));

  it('covers every organization status, both account types and an incomplete profile', () => {
    const statuses = new Set(data.organizations.map(({ status }) => status));
    const types = new Set(data.organizations.map(({ type }) => type));

    expect(statuses).toEqual(new Set(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']));
    expect(types).toEqual(new Set(['RESTAURANT', 'BAKERY', 'CHARITY', 'DONOR']));
    expect(data.organizations.some((item) => item.profileCompletedAt === null)).toBe(true);
  });

  it('covers every donation, reservation and report status', () => {
    expect(new Set(data.listings.map(({ status }) => status))).toEqual(
      new Set(['AVAILABLE', 'RESERVED', 'COMPLETED', 'EXPIRED', 'CANCELLED']),
    );
    expect(new Set(data.reservations.map(({ status }) => status))).toEqual(
      new Set(['RESERVED', 'PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED']),
    );
    expect(new Set(data.reports.map(({ status }) => status))).toEqual(
      new Set(['OPEN', 'RESOLVED', 'DISMISSED']),
    );
  });

  it('gives every row its own id', () => {
    const ids = [
      ...data.organizations,
      ...data.users,
      ...data.listings,
      ...data.reservations,
      ...data.reports,
      ...data.adminActions,
    ].map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps organizations within the database rules', () => {
    for (const item of data.organizations) {
      const completed = item.profileCompletedAt !== null;
      if (item.status === 'APPROVED' || item.status === 'SUSPENDED') expect(completed).toBe(true);
      if (completed) {
        expect(item.type).not.toBe('DONOR');
        expect(item.phone).toMatch(/^\+9639\d{8}$/);
        expect(item.governorate).toBeTruthy();
        expect(item.district).toBeTruthy();
        expect(item.address).toBeTruthy();
      } else {
        expect([item.phone, item.governorate, item.district, item.address]).toEqual([
          null,
          null,
          null,
          null,
        ]);
      }
    }
  });

  it('has one admin without an organization and one member for each organization', () => {
    const admins = data.users.filter((user) => user.role === 'ADMIN');
    const members = data.users.filter((user) => user.role === 'MEMBER');

    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({ id: DEMO_ADMIN_ID, organizationId: null });
    expect(members.map((user) => user.organizationId).sort()).toEqual(
      data.organizations.map(({ id }) => id).sort(),
    );
    expect(new Set(data.users.map(({ email }) => email)).size).toBe(data.users.length);
  });

  it('publishes donations only from restaurants and bakeries with a completed profile', () => {
    for (const item of data.listings) {
      const donor = organization(item.organizationId);
      expect(['RESTAURANT', 'BAKERY']).toContain(donor.type);
      expect(donor.profileCompletedAt).not.toBeNull();
      expect(item.totalQuantity).toBeGreaterThan(0);
      expect(item.servings).toBeGreaterThan(0);
      expect(item.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
    }
  });

  it('keeps the available quantity equal to the total minus what reservations hold', () => {
    for (const item of data.listings) {
      const held = reservationsOf(item.id)
        .filter((reservation) => HOLDING.includes(reservation.status))
        .reduce((sum, reservation) => sum + reservation.quantity, 0);

      expect(item.availableQuantity).toBe(item.totalQuantity - held);
      expect(item.availableQuantity).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives open donations a deadline later today and a valid schedule', () => {
    const open = data.listings.filter((item) => OPEN.includes(item.status));

    expect(open.length).toBeGreaterThan(0);
    for (const item of open) {
      expect(item.pickupDeadline.getTime()).toBeGreaterThan(now.getTime());
      expect(item.pickupDeadline.getTime()).toBeLessThanOrEqual(endOfSyrianDay(now).getTime());
      expect(
        scheduleIssues(
          {
            pickupStartAt: item.pickupStartAt ?? null,
            pickupDeadline: item.pickupDeadline,
            preparedAt: item.preparedAt ?? null,
          },
          now,
        ),
      ).toEqual([]);
    }
  });

  it('gives each donation the status its quantities and reservations call for', () => {
    for (const item of data.listings) {
      const counts: ReservationCounts = {};
      for (const reservation of reservationsOf(item.id)) {
        counts[reservation.status] = (counts[reservation.status] ?? 0) + 1;
      }
      const handedOver = (counts.PICKED_UP ?? 0) + (counts.COMPLETED ?? 0);
      const overdue = item.pickupDeadline.getTime() <= now.getTime();

      if (OPEN.includes(item.status)) {
        expect(item.status).toBe(openStatus(item.availableQuantity, counts));
      } else if (item.status === 'EXPIRED') {
        expect(overdue).toBe(true);
        expect(handedOver).toBe(0);
        expect(counts.RESERVED ?? 0).toBe(0);
      } else if (item.status === 'CANCELLED') {
        expect(counts.RESERVED ?? 0).toBe(0);
      } else {
        // COMPLETED: closed by its deadline after a handover, or fully reserved and confirmed.
        expect(handedOver).toBeGreaterThan(0);
        expect(counts.RESERVED ?? 0).toBe(0);
        if (!overdue) expect(openStatus(item.availableQuantity, counts)).toBe('COMPLETED');
      }
    }
  });

  it('keeps every reservation consistent with its status', () => {
    for (const reservation of data.reservations) {
      const target = listing(reservation.listingId);
      expect(organization(reservation.organizationId).type).toBe('CHARITY');
      expect(reservation.quantity).toBeGreaterThan(0);
      expect(userIds).toContain(reservation.createdById);
      expect(reservation.createdAt.getTime()).toBeGreaterThanOrEqual(target.createdAt.getTime());

      const completed = reservation.status === 'COMPLETED';
      expect(reservation.receivedQuantity != null).toBe(completed);
      if (completed) {
        expect(reservation.receivedQuantity).toBeGreaterThanOrEqual(0);
        expect(reservation.receivedQuantity).toBeLessThanOrEqual(reservation.quantity);
        expect(reservation.completedAt).toBeInstanceOf(Date);
        expect(userIds).toContain(reservation.completedById);
      }
      if (['PICKED_UP', 'COMPLETED'].includes(reservation.status)) {
        const pickedUpAt = reservation.pickedUpAt as Date;
        expect(pickedUpAt.getTime()).toBeGreaterThanOrEqual(reservation.createdAt.getTime());
        expect(pickedUpAt.getTime()).toBeLessThanOrEqual(target.pickupDeadline.getTime());
        expect(userIds).toContain(reservation.pickedUpById);
        if (reservation.completedAt) {
          expect(reservation.completedAt.getTime()).toBeGreaterThanOrEqual(pickedUpAt.getTime());
        }
      }
      if (reservation.status === 'CANCELLED') {
        expect(reservation.cancelledAt).toBeInstanceOf(Date);
        expect(userIds).toContain(reservation.cancelledById);
      }
      if (reservation.status === 'EXPIRED') {
        expect(reservation.expiredAt).toBeInstanceOf(Date);
        expect(target.pickupDeadline.getTime()).toBeLessThanOrEqual(now.getTime());
      }
    }
  });

  it('has receipts confirmed today, so the impact numbers are not empty', () => {
    const start = startOfSyrianDay(now).getTime();
    const today = data.reservations.filter(
      (reservation) =>
        reservation.status === 'COMPLETED' &&
        reservation.completedAt != null &&
        reservation.completedAt.getTime() >= start &&
        reservation.completedAt.getTime() <= now.getTime(),
    );
    const units = new Set(today.map((reservation) => listing(reservation.listingId).quantityUnit));

    expect(units).toContain('MEAL');
    expect(units.size).toBeGreaterThan(1);
  });

  it('keeps every report within the reporting rules', () => {
    const openTargets = new Set<string>();
    for (const report of data.reports) {
      const target = listing(report.listingId);
      expect(report.reporterOrganizationId).not.toBe(report.reportedOrganizationId);
      expect(userIds).toContain(report.reporterId);

      if (report.reservationId) {
        const reservation = data.reservations.find(({ id }) => id === report.reservationId);
        expect(reservation?.listingId).toBe(report.listingId);
        // Either party reports; the report is about the other one.
        expect([report.reporterOrganizationId, report.reportedOrganizationId].sort()).toEqual(
          [reservation?.organizationId, target.organizationId].sort(),
        );
      } else {
        expect(organization(report.reporterOrganizationId).type).toBe('CHARITY');
        expect(report.reportedOrganizationId).toBe(target.organizationId);
        expect(report.reason).not.toBe('NO_SHOW');
      }

      const decided = report.status !== 'OPEN';
      expect(report.resolutionNote != null).toBe(decided);
      expect(report.resolvedAt != null).toBe(decided);
      expect(report.resolvedById ?? null).toBe(decided ? DEMO_ADMIN_ID : null);
      if (report.resolvedAt) {
        expect(report.resolvedAt.getTime()).toBeGreaterThanOrEqual(report.createdAt.getTime());
      }

      if (!decided) {
        const key = `${report.reporterOrganizationId}:${report.reservationId ?? report.listingId}`;
        expect(openTargets).not.toContain(key);
        openTargets.add(key);
      }
    }
  });

  it('records the admin decisions behind the statuses', () => {
    const typesOf = (organizationId: string) =>
      data.adminActions
        .filter((action) => action.organizationId === organizationId && !action.listingId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((action) => action.type);

    for (const item of data.organizations) {
      const expected = {
        PENDING: [],
        APPROVED: ['ORGANIZATION_APPROVED'],
        REJECTED: ['ORGANIZATION_REJECTED'],
        SUSPENDED: ['ORGANIZATION_APPROVED', 'ORGANIZATION_SUSPENDED'],
      }[item.status ?? 'PENDING'];
      expect(typesOf(item.id)).toEqual(expected);
    }
    for (const action of data.adminActions) {
      expect(action.adminId).toBe(DEMO_ADMIN_ID);
      const removal = action.type === 'DONATION_REMOVED';
      expect(action.listingId != null).toBe(removal);
      if (action.type !== 'ORGANIZATION_APPROVED') expect(action.reason).toBeTruthy();
      if (removal) {
        const removed = listing(action.listingId as string);
        expect(removed.status).toBe('CANCELLED');
        expect(removed.organizationId).toBe(action.organizationId);
      }
    }
    expect(data.adminActions.some((action) => action.type === 'DONATION_REMOVED')).toBe(true);
  });
});

describe('buildDemoData', () => {
  it('keeps the same accounts from one run to the next', () => {
    const first = buildDemoData(TIMES.morning);
    const second = buildDemoData(TIMES['late evening']);

    expect(second.organizations.map(({ id }) => id)).toEqual(
      first.organizations.map(({ id }) => id),
    );
    expect(second.users.map(({ id, email }) => [id, email])).toEqual(
      first.users.map(({ id, email }) => [id, email]),
    );
  });

  it('refuses to run in the last minutes of the Syrian day', () => {
    expect(() => buildDemoData(new Date('2026-12-03T23:57:00+03:00'))).toThrow(/midnight/);
  });
});
