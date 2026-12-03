import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import {
  ADMIN,
  ADMIN_USER,
  BAKER,
  BAKER_ORG,
  CHARITY,
  CHARITY_ORG,
  CHARITY_USER,
  DONOR,
  DONOR_ORG,
  DONOR_USER,
  freezeClock,
  NEW_CHARITY,
  NEW_DONOR,
  ORIGIN,
  OTHER_CHARITY,
  OTHER_CHARITY_ORG,
  PENDING_ORG,
  reportsRepositoryFake,
  resetStore,
  seedListing,
  seedReport,
  seedReservation,
  setOrganizationStatus,
  store,
  storedReport,
  TEST_NOW,
  UNKNOWN_ID,
} from '../../testing/memoryStore.js';

// Tests never touch a real database: the repositories and the session lookup are replaced by
// the in-memory store in testing/memoryStore.ts.
vi.mock('./reports.repository.js', async () => ({
  reportsRepository: (await import('../../testing/memoryStore.js')).reportsRepositoryFake,
}));

vi.mock('../reservations/reservations.repository.js', async () => ({
  reservationsRepository: (await import('../../testing/memoryStore.js')).reservationsRepositoryFake,
}));

vi.mock('../listings/listings.repository.js', async () => ({
  listingsRepository: (await import('../../testing/memoryStore.js')).listingsRepositoryFake,
}));

vi.mock('../auth/auth.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/auth.service.js')>()),
  resolveSession: (await import('../../testing/memoryStore.js')).resolveSessionFake,
}));

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

freezeClock();

const DESCRIPTION = 'الطعام المستلم لا يطابق الوصف المنشور.';

function report(body: object, cookie = CHARITY) {
  return request(app).post('/api/reports').set('Origin', ORIGIN).set('Cookie', cookie).send(body);
}

function decide(id: string, body: object, cookie = ADMIN) {
  return request(app)
    .patch(`/api/admin/reports/${id}/status`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

function get(path: string, cookie: string) {
  return request(app).get(path).set('Cookie', cookie);
}

/** An admin's decision as the database stores it. */
function decided(status: 'RESOLVED' | 'DISMISSED', note = 'تم التواصل مع المطعم.') {
  return {
    status,
    resolutionNote: note,
    resolvedAt: new Date('2026-12-02T15:00:00.000Z'),
    resolvedById: ADMIN_USER,
  };
}

beforeEach(resetStore);

describe('POST /api/reports', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .post('/api/reports')
      .set('Origin', ORIGIN)
      .send({ donationId: listing.id, reason: 'UNSAFE_FOOD', description: DESCRIPTION });

    expect(response.status).toBe(401);
    expect(store.reports).toHaveLength(0);
  });

  it('returns 403 to an admin', async () => {
    const listing = seedListing();

    const response = await report(
      { donationId: listing.id, reason: 'UNSAFE_FOOD', description: DESCRIPTION },
      ADMIN,
    );

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(store.reports).toHaveLength(0);
  });

  it.each([
    ['a charity', NEW_CHARITY],
    ['a donor', NEW_DONOR],
  ])('refuses %s whose profile is not completed', async (_who, cookie) => {
    const listing = seedListing();

    const response = await report(
      { donationId: listing.id, reason: 'OTHER', description: DESCRIPTION },
      cookie,
    );

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('PROFILE_INCOMPLETE');
    expect(store.reports).toHaveLength(0);
  });

  it.each(['PENDING', 'REJECTED', 'SUSPENDED'])(
    'refuses a member of an organization that is %s',
    async (status) => {
      const listing = seedListing();
      setOrganizationStatus(CHARITY_ORG, status);

      const response = await report({
        donationId: listing.id,
        reason: 'UNSAFE_FOOD',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('ORGANIZATION_NOT_APPROVED');
      expect(store.reports).toHaveLength(0);
    },
  );

  describe('about a donation', () => {
    it('lets a charity report a donation, about its donor', async () => {
      const listing = seedListing({ title: 'خبز عربي' });

      const response = await report({
        donationId: listing.id,
        reason: 'INACCURATE_INFORMATION',
        description: `  ${DESCRIPTION}  `,
      });

      expect(response.status).toBe(201);
      expect(response.body.data).toEqual({
        id: expect.any(String),
        reason: 'INACCURATE_INFORMATION',
        description: DESCRIPTION,
        status: 'OPEN',
        donation: { id: listing.id, title: 'خبز عربي' },
        reservationId: null,
        reportedOrganization: { id: DONOR_ORG, name: 'مطعم الشام', type: 'RESTAURANT' },
        resolutionNote: null,
        resolvedAt: null,
        createdAt: TEST_NOW.toISOString(),
      });
      expect(response.headers['cache-control']).toBe('no-store');
      expect(storedReport(response.body.data.id)).toMatchObject({
        reporterOrganizationId: CHARITY_ORG,
        reporterId: CHARITY_USER,
        reportedOrganizationId: DONOR_ORG,
        listingId: listing.id,
        reservationId: null,
        status: 'OPEN',
        resolvedById: null,
      });
    });

    it.each(['RESERVED', 'COMPLETED', 'EXPIRED', 'CANCELLED'])(
      'accepts a report about a donation that is %s',
      async (status) => {
        const listing = seedListing({ status });

        const response = await report({
          donationId: listing.id,
          reason: 'UNSAFE_FOOD',
          description: DESCRIPTION,
        });

        expect(response.status).toBe(201);
      },
    );

    it('returns 403 to a donor: a donor reports a reservation, not a donation', async () => {
      const listing = seedListing({ organizationId: BAKER_ORG });

      const response = await report(
        { donationId: listing.id, reason: 'OTHER', description: DESCRIPTION },
        DONOR,
      );

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(store.reports).toHaveLength(0);
    });

    it('returns 404 for a donation that does not exist', async () => {
      const response = await report({
        donationId: UNKNOWN_ID,
        reason: 'OTHER',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
    });

    it('returns 404 for a donation the charity cannot see (donor not approved)', async () => {
      const listing = seedListing({ organizationId: PENDING_ORG });

      const response = await report({
        donationId: listing.id,
        reason: 'OTHER',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
      expect(store.reports).toHaveLength(0);
    });
  });

  describe('about a reservation', () => {
    it('lets the charity report its reservation, about the donor', async () => {
      const listing = seedListing({ organizationId: BAKER_ORG, title: 'معجنات' });
      const reservation = seedReservation(listing, { status: 'COMPLETED', receivedQuantity: 4 });

      const response = await report({
        reservationId: reservation.id,
        reason: 'UNSAFE_FOOD',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        donation: { id: listing.id, title: 'معجنات' },
        reservationId: reservation.id,
        reportedOrganization: { id: BAKER_ORG, name: 'مخبز حلب', type: 'BAKERY' },
      });
      expect(storedReport(response.body.data.id)).toMatchObject({
        reporterOrganizationId: CHARITY_ORG,
        reportedOrganizationId: BAKER_ORG,
        listingId: listing.id,
        reservationId: reservation.id,
      });
    });

    it('lets the donor report a reservation on its donation, about the charity', async () => {
      const listing = seedListing();
      const reservation = seedReservation(listing, { status: 'EXPIRED', expiredAt: new Date() });

      const response = await report(
        { reservationId: reservation.id, reason: 'NO_SHOW', description: DESCRIPTION },
        DONOR,
      );

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        reason: 'NO_SHOW',
        reservationId: reservation.id,
        reportedOrganization: { id: CHARITY_ORG, name: 'جمعية الخير', type: 'CHARITY' },
      });
      expect(storedReport(response.body.data.id)).toMatchObject({
        reporterOrganizationId: DONOR_ORG,
        reporterId: DONOR_USER,
        reportedOrganizationId: CHARITY_ORG,
      });
    });

    it.each([
      ['another charity', OTHER_CHARITY],
      ['another donor', BAKER],
    ])('returns 404 to %s: it is not a party of the reservation', async (_who, cookie) => {
      const reservation = seedReservation(seedListing());

      const response = await report(
        { reservationId: reservation.id, reason: 'MISCONDUCT', description: DESCRIPTION },
        cookie,
      );

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('RESERVATION_NOT_FOUND');
      expect(store.reports).toHaveLength(0);
    });

    it('returns 404 for a reservation that does not exist', async () => {
      const response = await report({
        reservationId: UNKNOWN_ID,
        reason: 'MISCONDUCT',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('RESERVATION_NOT_FOUND');
    });
  });

  describe('one open report per target', () => {
    it('refuses a second open report by the same organization about the same donation', async () => {
      const listing = seedListing();
      seedReport(listing);

      const response = await report({
        donationId: listing.id,
        reason: 'OTHER',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('REPORT_ALREADY_OPEN');
      expect(store.reports).toHaveLength(1);
    });

    it('refuses a second open report about the same reservation', async () => {
      const listing = seedListing();
      const reservation = seedReservation(listing);
      seedReport(listing, { reservationId: reservation.id });

      const response = await report({
        reservationId: reservation.id,
        reason: 'OTHER',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('REPORT_ALREADY_OPEN');
    });

    it('accepts a report by another charity about the same donation', async () => {
      const listing = seedListing();
      seedReport(listing);

      const response = await report(
        { donationId: listing.id, reason: 'OTHER', description: DESCRIPTION },
        OTHER_CHARITY,
      );

      expect(response.status).toBe(201);
      expect(store.reports).toHaveLength(2);
    });

    it('treats a donation and a reservation on it as different targets', async () => {
      const listing = seedListing();
      const reservation = seedReservation(listing);
      seedReport(listing);

      const response = await report({
        reservationId: reservation.id,
        reason: 'UNSAFE_FOOD',
        description: DESCRIPTION,
      });

      expect(response.status).toBe(201);
    });

    it('lets each party report the same reservation', async () => {
      const listing = seedListing();
      const reservation = seedReservation(listing);
      seedReport(listing, { reservationId: reservation.id });

      const response = await report(
        { reservationId: reservation.id, reason: 'NO_SHOW', description: DESCRIPTION },
        DONOR,
      );

      expect(response.status).toBe(201);
    });

    it.each(['RESOLVED', 'DISMISSED'] as const)(
      'accepts a new report once the earlier one is %s',
      async (status) => {
        const listing = seedListing();
        seedReport(listing, decided(status));

        const response = await report({
          donationId: listing.id,
          reason: 'OTHER',
          description: DESCRIPTION,
        });

        expect(response.status).toBe(201);
      },
    );
  });

  describe('validation', () => {
    const valid = { donationId: UNKNOWN_ID, reason: 'OTHER', description: DESCRIPTION };

    it.each([
      ['no target', { ...valid, donationId: undefined }, 'body.donationId'],
      ['both targets', { ...valid, reservationId: UNKNOWN_ID }, 'body.donationId'],
      ['a donation id that is not a UUID', { ...valid, donationId: '12' }, 'body.donationId'],
      [
        'a reservation id that is not a UUID',
        { reason: 'OTHER', description: DESCRIPTION, reservationId: 'abc' },
        'body.reservationId',
      ],
      ['an unknown reason', { ...valid, reason: 'SPAM' }, 'body.reason'],
      ['no reason', { ...valid, reason: undefined }, 'body.reason'],
      ['NO_SHOW about a donation', { ...valid, reason: 'NO_SHOW' }, 'body.reason'],
      ['no description', { ...valid, description: undefined }, 'body.description'],
      ['a description of spaces', { ...valid, description: '      ' }, 'body.description'],
      ['a description under 10 characters', { ...valid, description: 'سيء' }, 'body.description'],
      [
        'a description over 1000 characters',
        { ...valid, description: 'ط'.repeat(1001) },
        'body.description',
      ],
    ])('rejects %s', async (_case, body, path) => {
      const response = await report(body);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path })]),
      );
      expect(store.reports).toHaveLength(0);
    });

    it.each([
      ['status', { status: 'RESOLVED' }],
      ['reportedOrganizationId', { reportedOrganizationId: DONOR_ORG }],
      ['resolutionNote', { resolutionNote: 'تم' }],
    ])('rejects a field the server controls: %s', async (_field, extra) => {
      const listing = seedListing();

      const response = await report({ ...valid, donationId: listing.id, ...extra });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(store.reports).toHaveLength(0);
    });
  });
});

describe('GET /api/reports/my', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/reports/my');

    expect(response.status).toBe(401);
  });

  it('returns 403 to an admin', async () => {
    const response = await get('/api/reports/my', ADMIN);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it("returns the caller's own reports only, newest first", async () => {
    const listing = seedListing();
    const older = seedReport(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const newer = seedReport(seedListing(), { createdAt: new Date('2026-12-02T08:00:00.000Z') });
    seedReport(listing, { reporterOrganizationId: OTHER_CHARITY_ORG });

    const response = await get('/api/reports/my', CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      newer.id,
      older.id,
    ]);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('never shows a report to the organization it is about', async () => {
    seedReport(seedListing());

    const response = await get('/api/reports/my', DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ items: [], page: 1, pageSize: 20, total: 0 });
  });

  it('filters by status and pages the result', async () => {
    const listing = seedListing();
    seedReport(listing, decided('RESOLVED'));
    seedReport(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const newestOpen = seedReport(seedListing(), {
      createdAt: new Date('2026-12-02T20:00:00.000Z'),
    });

    const response = await get('/api/reports/my?status=OPEN&pageSize=1', CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 1, total: 2 });
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].id).toBe(newestOpen.id);
  });

  it('shows the answer of the admin, and nothing about who decided', async () => {
    seedReport(seedListing(), decided('DISMISSED', 'لم يثبت ما ورد في البلاغ.'));

    const response = await get('/api/reports/my', CHARITY);

    const [item] = response.body.data.items;
    expect(item).toMatchObject({
      status: 'DISMISSED',
      resolutionNote: 'لم يثبت ما ورد في البلاغ.',
      resolvedAt: '2026-12-02T15:00:00.000Z',
    });
    expect(item).not.toHaveProperty('resolvedBy');
    expect(item).not.toHaveProperty('reporter');
    expect(item.reportedOrganization).not.toHaveProperty('phone');
  });

  it('still answers a member of a suspended organization', async () => {
    seedReport(seedListing());
    setOrganizationStatus(CHARITY_ORG, 'SUSPENDED');

    const response = await get('/api/reports/my', CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(1);
  });

  it('rejects an unknown status', async () => {
    const response = await get('/api/reports/my?status=CLOSED', CHARITY);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/reports/:id', () => {
  it('returns 401 without a session', async () => {
    const existing = seedReport(seedListing());

    const response = await request(app).get(`/api/reports/${existing.id}`);

    expect(response.status).toBe(401);
  });

  it('shows a report to the organization that wrote it', async () => {
    const listing = seedListing();
    const existing = seedReport(listing);

    const response = await get(`/api/reports/${existing.id}`, CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: existing.id,
      reason: 'UNSAFE_FOOD',
      description: existing.description,
      status: 'OPEN',
      donation: { id: listing.id, title: listing.title },
      reservationId: null,
      reportedOrganization: { id: DONOR_ORG, name: 'مطعم الشام', type: 'RESTAURANT' },
      resolutionNote: null,
      resolvedAt: null,
      createdAt: '2026-12-02T12:00:00.000Z',
    });
  });

  it.each([
    ['the organization it is about', DONOR],
    ['another charity', OTHER_CHARITY],
  ])('returns 404 to %s', async (_who, cookie) => {
    const existing = seedReport(seedListing());

    const response = await get(`/api/reports/${existing.id}`, cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  it('returns 403 to an admin, who uses the admin routes', async () => {
    const existing = seedReport(seedListing());

    const response = await get(`/api/reports/${existing.id}`, ADMIN);

    expect(response.status).toBe(403);
  });

  it('returns 404 for a report that does not exist', async () => {
    const response = await get(`/api/reports/${UNKNOWN_ID}`, CHARITY);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await get('/api/reports/123', CHARITY);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/admin/reports', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/admin/reports');

    expect(response.status).toBe(401);
  });

  it.each([
    ['a charity', CHARITY],
    ['a donor', DONOR],
  ])('returns 403 to %s', async (_who, cookie) => {
    seedReport(seedListing());

    const response = await get('/api/admin/reports', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('lists every report, newest first, with what an admin needs to review it', async () => {
    const listing = seedListing({ title: 'وجبات دجاج' });
    const reservation = seedReservation(listing, { status: 'COMPLETED', receivedQuantity: 6 });
    const older = seedReport(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const newer = seedReport(listing, {
      reservationId: reservation.id,
      reason: 'INACCURATE_INFORMATION',
    });

    const response = await get('/api/admin/reports', ADMIN);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      newer.id,
      older.id,
    ]);
    expect(response.body.data.items[0]).toEqual({
      id: newer.id,
      reason: 'INACCURATE_INFORMATION',
      description: newer.description,
      status: 'OPEN',
      donation: { id: listing.id, title: 'وجبات دجاج' },
      reservationId: reservation.id,
      reservation: { id: reservation.id, status: 'COMPLETED', quantity: 10, receivedQuantity: 6 },
      reportedOrganization: {
        id: DONOR_ORG,
        name: 'مطعم الشام',
        type: 'RESTAURANT',
        status: 'APPROVED',
        phone: '+963944123456',
      },
      reporter: {
        organization: {
          id: CHARITY_ORG,
          name: 'جمعية الخير',
          type: 'CHARITY',
          phone: '+963944123456',
        },
        user: { id: CHARITY_USER, fullName: 'مستخدم تجريبي' },
      },
      resolutionNote: null,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: '2026-12-02T12:00:00.000Z',
    });
    expect(response.body.data.items[1].reservation).toBeNull();
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('filters by status, by reason and by the organization the reports are about', async () => {
    const donorListing = seedListing();
    const bakerListing = seedListing({ organizationId: BAKER_ORG });
    const open = seedReport(donorListing);
    const resolved = seedReport(donorListing, { ...decided('RESOLVED'), reason: 'MISCONDUCT' });
    const aboutBaker = seedReport(bakerListing, { reason: 'MISCONDUCT' });
    const ids = (response: request.Response) =>
      response.body.data.items.map((item: { id: string }) => item.id).sort();

    const byStatus = await get('/api/admin/reports?status=OPEN', ADMIN);
    const byReason = await get('/api/admin/reports?reason=MISCONDUCT', ADMIN);
    const byOrganization = await get(`/api/admin/reports?organizationId=${DONOR_ORG}`, ADMIN);
    const combined = await get(
      `/api/admin/reports?organizationId=${DONOR_ORG}&reason=MISCONDUCT&status=RESOLVED`,
      ADMIN,
    );

    expect(ids(byStatus)).toEqual([open.id, aboutBaker.id].sort());
    expect(ids(byReason)).toEqual([resolved.id, aboutBaker.id].sort());
    expect(ids(byOrganization)).toEqual([open.id, resolved.id].sort());
    expect(ids(combined)).toEqual([resolved.id]);
    expect(combined.body.data.total).toBe(1);
  });

  it('pages the result', async () => {
    const listing = seedListing();
    seedReport(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const middle = seedReport(listing, { createdAt: new Date('2026-12-01T09:00:00.000Z') });
    seedReport(listing, { createdAt: new Date('2026-12-01T10:00:00.000Z') });

    const response = await get('/api/admin/reports?page=2&pageSize=1', ADMIN);

    expect(response.body.data).toMatchObject({ page: 2, pageSize: 1, total: 3 });
    expect(response.body.data.items.map((item: { id: string }) => item.id)).toEqual([middle.id]);
  });

  it.each(['status=CLOSED', 'reason=SPAM', 'organizationId=12', 'pageSize=500'])(
    'rejects the query %s',
    async (query) => {
      const response = await get(`/api/admin/reports?${query}`, ADMIN);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    },
  );
});

describe('GET /api/admin/reports/:id', () => {
  it('returns 403 to the organization that wrote the report', async () => {
    const existing = seedReport(seedListing());

    const response = await get(`/api/admin/reports/${existing.id}`, CHARITY);

    expect(response.status).toBe(403);
  });

  it('returns the report with its decision', async () => {
    const existing = seedReport(seedListing(), decided('RESOLVED'));

    const response = await get(`/api/admin/reports/${existing.id}`, ADMIN);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: existing.id,
      status: 'RESOLVED',
      resolutionNote: 'تم التواصل مع المطعم.',
      resolvedAt: '2026-12-02T15:00:00.000Z',
      resolvedBy: { id: ADMIN_USER, fullName: 'مدير المنصة' },
      reporter: { organization: { id: CHARITY_ORG }, user: { id: CHARITY_USER } },
    });
  });

  it('returns 404 for a report that does not exist', async () => {
    const response = await get(`/api/admin/reports/${UNKNOWN_ID}`, ADMIN);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await get('/api/admin/reports/abc', ADMIN);

    expect(response.status).toBe(400);
  });
});

describe('PATCH /api/admin/reports/:id/status', () => {
  it('returns 401 without a session', async () => {
    const existing = seedReport(seedListing());

    const response = await request(app)
      .patch(`/api/admin/reports/${existing.id}/status`)
      .set('Origin', ORIGIN)
      .send({ status: 'RESOLVED', note: 'تمت المعالجة.' });

    expect(response.status).toBe(401);
    expect(storedReport(existing.id).status).toBe('OPEN');
  });

  it.each([
    ['the organization that reported', CHARITY],
    ['the organization the report is about', DONOR],
  ])('returns 403 to %s', async (_who, cookie) => {
    const existing = seedReport(seedListing());

    const response = await decide(existing.id, { status: 'DISMISSED', note: 'غير صحيح.' }, cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(storedReport(existing.id).status).toBe('OPEN');
  });

  it.each(['RESOLVED', 'DISMISSED'])(
    'records the decision %s with the admin, the time and the note',
    async (status) => {
      const existing = seedReport(seedListing());

      const response = await decide(existing.id, { status, note: '  تم التواصل مع المطعم.  ' });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        id: existing.id,
        status,
        resolutionNote: 'تم التواصل مع المطعم.',
        resolvedAt: TEST_NOW.toISOString(),
        resolvedBy: { id: ADMIN_USER },
      });
      expect(storedReport(existing.id)).toMatchObject({
        status,
        resolutionNote: 'تم التواصل مع المطعم.',
        resolvedAt: TEST_NOW,
        resolvedById: ADMIN_USER,
      });
    },
  );

  it('shows the decision to the reporter', async () => {
    const existing = seedReport(seedListing());
    await decide(existing.id, { status: 'RESOLVED', note: 'تم تعليق حساب المطعم.' });

    const response = await get(`/api/reports/${existing.id}`, CHARITY);

    expect(response.body.data).toMatchObject({
      status: 'RESOLVED',
      resolutionNote: 'تم تعليق حساب المطعم.',
      resolvedAt: TEST_NOW.toISOString(),
    });
  });

  it('changes nothing else: the reported organization keeps its status', async () => {
    const existing = seedReport(seedListing());

    const response = await decide(existing.id, { status: 'RESOLVED', note: 'تمت المعالجة.' });

    expect(response.status).toBe(200);
    const donor = store.organizations.find((organization) => organization.id === DONOR_ORG);
    expect(donor?.status).toBe('APPROVED');
  });

  it.each(['RESOLVED', 'DISMISSED'] as const)(
    'refuses to change a report that is already %s',
    async (status) => {
      const existing = seedReport(seedListing(), decided(status, 'القرار الأول.'));

      const response = await decide(existing.id, { status: 'RESOLVED', note: 'قرار آخر.' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INVALID_REPORT_STATUS');
      expect(storedReport(existing.id)).toMatchObject({ status, resolutionNote: 'القرار الأول.' });
    },
  );

  it('keeps the first decision when two admins decide at the same time', async () => {
    const existing = seedReport(seedListing());
    const stale = await reportsRepositoryFake.findForAdmin(existing.id);
    Object.assign(storedReport(existing.id), decided('DISMISSED', 'القرار الأول.'));
    // This admin still sees the report as OPEN: the other decision landed after the read.
    const read = vi.spyOn(reportsRepositoryFake, 'findForAdmin').mockResolvedValueOnce(stale);

    const response = await decide(existing.id, { status: 'RESOLVED', note: 'قرار متأخر.' });
    read.mockRestore();

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_REPORT_STATUS');
    expect(storedReport(existing.id)).toMatchObject({
      status: 'DISMISSED',
      resolutionNote: 'القرار الأول.',
    });
  });

  it('returns 404 for a report that does not exist', async () => {
    const response = await decide(UNKNOWN_ID, { status: 'RESOLVED', note: 'تمت المعالجة.' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  it.each([
    ['OPEN is not a decision', { status: 'OPEN', note: 'تمت المعالجة.' }, 'body.status'],
    ['an unknown status', { status: 'CLOSED', note: 'تمت المعالجة.' }, 'body.status'],
    ['no status', { note: 'تمت المعالجة.' }, 'body.status'],
    ['no note', { status: 'RESOLVED' }, 'body.note'],
    ['a note under 5 characters', { status: 'DISMISSED', note: 'لا' }, 'body.note'],
    ['a note over 500 characters', { status: 'RESOLVED', note: 'ط'.repeat(501) }, 'body.note'],
  ])('rejects %s', async (_case, body, path) => {
    const existing = seedReport(seedListing());

    const response = await decide(existing.id, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path })]),
    );
    expect(storedReport(existing.id).status).toBe('OPEN');
  });

  it('rejects a field the request may not set', async () => {
    const existing = seedReport(seedListing());

    const response = await decide(existing.id, {
      status: 'RESOLVED',
      note: 'تمت المعالجة.',
      resolvedById: CHARITY_USER,
    });

    expect(response.status).toBe(400);
    expect(storedReport(existing.id).status).toBe('OPEN');
  });
});
