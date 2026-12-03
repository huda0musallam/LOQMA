import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import {
  ADMIN,
  BAKER_ORG,
  CHARITY,
  CHARITY_ORG,
  DONOR,
  DONOR_ORG,
  freezeClock,
  inHours,
  ORIGIN,
  OTHER_CHARITY_ORG,
  resetStore,
  seedListing,
  seedReservation,
} from '../../testing/memoryStore.js';

// Admin oversight of reservations. Tests never touch a real database: see testing/memoryStore.ts.
vi.mock('./reservations.repository.js', async () => ({
  reservationsRepository: (await import('../../testing/memoryStore.js')).reservationsRepositoryFake,
}));

vi.mock('../listings/listings.repository.js', async () => ({
  listingsRepository: (await import('../../testing/memoryStore.js')).listingsRepositoryFake,
}));

vi.mock('../listings/listingImages.repository.js', async () => ({
  imageStore: (await import('../../testing/memoryStore.js')).imageStoreFake,
}));

vi.mock('../../db/prisma.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../db/prisma.js')>()),
  runInTransaction: (await import('../../testing/memoryStore.js')).runInTransactionFake,
}));

vi.mock('../auth/auth.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/auth.service.js')>()),
  resolveSession: (await import('../../testing/memoryStore.js')).resolveSessionFake,
}));

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

freezeClock();

function list(query = '', cookie = ADMIN) {
  return request(app).get(`/api/admin/reservations${query}`).set('Cookie', cookie);
}

const idsOf = (response: request.Response) =>
  response.body.data.items.map((item: { id: string }) => item.id);

beforeEach(resetStore);

describe('GET /api/admin/reservations', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/admin/reservations');

    expect(response.status).toBe(401);
  });

  it.each([
    ['the charity that reserved', CHARITY],
    ['the donor', DONOR],
  ])('returns 403 to %s', async (_who, cookie) => {
    seedReservation(seedListing());

    const response = await list('', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('lists every reservation of every organization, newest first', async () => {
    const older = seedReservation(seedListing(), {
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    });
    const newer = seedReservation(seedListing({ organizationId: BAKER_ORG }), {
      organizationId: OTHER_CHARITY_ORG,
      status: 'CANCELLED',
      cancelledAt: inHours(-2),
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
    });

    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(idsOf(response)).toEqual([newer.id, older.id]);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns a reservation in the shape its parties see', async () => {
    const listing = seedListing({ title: 'وجبات دجاج' });
    const reservation = seedReservation(listing, { quantity: 7, notes: 'نصل الساعة 5' });

    const response = await list();

    expect(response.body.data.items[0]).toMatchObject({
      id: reservation.id,
      status: 'RESERVED',
      quantity: 7,
      receivedQuantity: null,
      notes: 'نصل الساعة 5',
      donation: { id: listing.id, title: 'وجبات دجاج', quantityUnit: 'MEAL' },
      restaurant: { id: DONOR_ORG, name: 'مطعم الشام', phone: '+963944123456' },
      charity: { id: CHARITY_ORG, name: 'جمعية الخير', phone: '+963944123456' },
    });
  });

  it('filters by status and by donation', async () => {
    const listing = seedListing();
    const waiting = seedReservation(listing);
    const completed = seedReservation(listing, {
      status: 'COMPLETED',
      receivedQuantity: 8,
      completedAt: inHours(-1),
    });
    const elsewhere = seedReservation(seedListing());

    const byStatus = await list('?status=COMPLETED');
    const byDonation = await list(`?donationId=${listing.id}`);

    expect(idsOf(byStatus)).toEqual([completed.id]);
    expect(idsOf(byDonation).sort()).toEqual([waiting.id, completed.id].sort());
    expect(idsOf(byDonation)).not.toContain(elsewhere.id);
  });

  it('filters by an organization, whichever side of the reservation it is on', async () => {
    const asCharity = seedReservation(seedListing({ organizationId: BAKER_ORG }));
    const onDonorListing = seedReservation(seedListing(), { organizationId: OTHER_CHARITY_ORG });
    const unrelated = seedReservation(seedListing({ organizationId: BAKER_ORG }), {
      organizationId: OTHER_CHARITY_ORG,
    });

    const charitySide = await list(`?organizationId=${CHARITY_ORG}`);
    const donorSide = await list(`?organizationId=${DONOR_ORG}`);
    const combined = await list(`?organizationId=${BAKER_ORG}&status=RESERVED`);

    expect(idsOf(charitySide)).toEqual([asCharity.id]);
    expect(idsOf(donorSide)).toEqual([onDonorListing.id]);
    expect(idsOf(combined).sort()).toEqual([asCharity.id, unrelated.id].sort());
    expect(combined.body.data.total).toBe(2);
  });

  it('pages the result', async () => {
    const listing = seedListing();
    seedReservation(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const middle = seedReservation(listing, { createdAt: new Date('2026-12-01T09:00:00.000Z') });
    seedReservation(listing, { createdAt: new Date('2026-12-01T10:00:00.000Z') });

    const response = await list('?page=2&pageSize=1');

    expect(response.body.data).toMatchObject({ page: 2, pageSize: 1, total: 3 });
    expect(idsOf(response)).toEqual([middle.id]);
  });

  it('shows a reservation whose pickup deadline passed as expired', async () => {
    seedReservation(seedListing({ pickupDeadline: inHours(-1) }));

    const response = await list();

    expect(response.body.data.items[0].status).toBe('EXPIRED');
  });

  it.each(['status=DONE', 'donationId=12', 'organizationId=abc', 'pageSize=500'])(
    'rejects the query %s',
    async (query) => {
      const response = await list(`?${query}`);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    },
  );
});
