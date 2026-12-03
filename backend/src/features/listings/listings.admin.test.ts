import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import {
  ADMIN,
  ADMIN_USER,
  BAKER,
  BAKER_ORG,
  CHARITY,
  DONOR,
  DONOR_ORG,
  freezeClock,
  inHours,
  listingsRepositoryFake,
  ORIGIN,
  PENDING_ORG,
  resetStore,
  seedListing,
  seedReservation,
  setOrganizationStatus,
  store,
  stored,
  storedReservation,
  TEST_NOW,
  UNKNOWN_ID,
} from '../../testing/memoryStore.js';

// Admin oversight of donations. Tests never touch a real database: see testing/memoryStore.ts.
vi.mock('./listings.repository.js', async () => ({
  listingsRepository: (await import('../../testing/memoryStore.js')).listingsRepositoryFake,
}));

vi.mock('../reservations/reservations.repository.js', async () => ({
  reservationsRepository: (await import('../../testing/memoryStore.js')).reservationsRepositoryFake,
}));

vi.mock('./listingImages.repository.js', async () => ({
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

const REASON = 'وصف الطعام مضلل ولا يطابق الصورة.';

function remove(id: string, body: object = { reason: REASON }, cookie = ADMIN) {
  return request(app)
    .patch(`/api/admin/donations/${id}/remove`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

function get(path: string, cookie?: string) {
  const pending = request(app).get(path);
  return cookie ? pending.set('Cookie', cookie) : pending;
}

const idsOf = (response: request.Response) =>
  response.body.data.items.map((item: { id: string }) => item.id);

beforeEach(resetStore);

describe('GET /api/admin/donations', () => {
  it('returns 401 without a session', async () => {
    const response = await get('/api/admin/donations');

    expect(response.status).toBe(401);
  });

  it.each([
    ['a donor', DONOR],
    ['a charity', CHARITY],
  ])('returns 403 to %s', async (_who, cookie) => {
    seedListing();

    const response = await get('/api/admin/donations', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('lists every donation, of every organization and status, newest first', async () => {
    const oldest = seedListing({
      status: 'CANCELLED',
      createdAt: new Date('2026-11-30T10:00:00.000Z'),
    });
    const hidden = seedListing({
      organizationId: PENDING_ORG,
      title: 'تبرع من مطعم غير معتمد',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    });
    const newest = seedListing({
      organizationId: BAKER_ORG,
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
    });

    const response = await get('/api/admin/donations', ADMIN);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    expect(idsOf(response)).toEqual([newest.id, hidden.id, oldest.id]);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns each donation with the review status of its organization', async () => {
    const listing = seedListing({ organizationId: PENDING_ORG, availableQuantity: 30 });

    const response = await get('/api/admin/donations', ADMIN);

    expect(response.body.data.items).toEqual([
      {
        id: listing.id,
        title: 'وجبات أرز وخضار',
        description: 'وجبات طازجة جاهزة للاستلام',
        category: 'PREPARED_MEALS',
        status: 'AVAILABLE',
        totalQuantity: 50,
        availableQuantity: 30,
        reservedQuantity: 20,
        quantityUnit: 'MEAL',
        servings: 50,
        pickupStartAt: null,
        pickupDeadline: listing.pickupDeadline.toISOString(),
        imageUrl: null,
        restaurant: {
          id: PENDING_ORG,
          name: 'مطعم جديد',
          type: 'RESTAURANT',
          governorate: 'HOMS',
          district: 'الوعر',
          status: 'PENDING',
        },
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
  });

  it('filters by status, by organization and by text', async () => {
    const available = seedListing({ title: 'خبز عربي' });
    const cancelled = seedListing({ status: 'CANCELLED', title: 'معجنات بالجبنة' });
    const bakers = seedListing({ organizationId: BAKER_ORG, title: 'خبز تنور' });

    const byStatus = await get('/api/admin/donations?status=CANCELLED', ADMIN);
    const byOrganization = await get(`/api/admin/donations?organizationId=${DONOR_ORG}`, ADMIN);
    const bySearch = await get(`/api/admin/donations?search=${encodeURIComponent('خبز')}`, ADMIN);
    const combined = await get(
      `/api/admin/donations?search=${encodeURIComponent('خبز')}&organizationId=${BAKER_ORG}`,
      ADMIN,
    );

    expect(idsOf(byStatus)).toEqual([cancelled.id]);
    expect(idsOf(byOrganization).sort()).toEqual([available.id, cancelled.id].sort());
    expect(idsOf(bySearch).sort()).toEqual([available.id, bakers.id].sort());
    expect(idsOf(combined)).toEqual([bakers.id]);
    expect(combined.body.data.total).toBe(1);
  });

  it('pages the result', async () => {
    seedListing({ createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const middle = seedListing({ createdAt: new Date('2026-12-01T09:00:00.000Z') });
    seedListing({ createdAt: new Date('2026-12-01T10:00:00.000Z') });

    const response = await get('/api/admin/donations?page=2&pageSize=1', ADMIN);

    expect(response.body.data).toMatchObject({ page: 2, pageSize: 1, total: 3 });
    expect(idsOf(response)).toEqual([middle.id]);
  });

  it('shows a donation whose deadline passed as expired', async () => {
    seedListing({ pickupDeadline: inHours(-1) });

    const response = await get('/api/admin/donations', ADMIN);

    expect(response.body.data.items[0].status).toBe('EXPIRED');
  });

  it.each(['status=REMOVED', 'organizationId=12', 'pageSize=500', `search=${'ط'.repeat(101)}`])(
    'rejects the query %s',
    async (query) => {
      const response = await get(`/api/admin/donations?${encodeURI(query)}`, ADMIN);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    },
  );
});

describe('PATCH /api/admin/donations/:id/remove', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .patch(`/api/admin/donations/${listing.id}/remove`)
      .set('Origin', ORIGIN)
      .send({ reason: REASON });

    expect(response.status).toBe(401);
    expect(stored(listing.id).status).toBe('AVAILABLE');
  });

  it.each([
    ['the donor that published it', DONOR],
    ['another donor', BAKER],
    ['a charity', CHARITY],
  ])('returns 403 to %s', async (_who, cookie) => {
    const listing = seedListing();

    const response = await remove(listing.id, { reason: REASON }, cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(stored(listing.id).status).toBe('AVAILABLE');
    expect(store.removals).toHaveLength(0);
  });

  it('cancels the donation and records who removed it and why', async () => {
    const listing = seedListing();

    const response = await remove(listing.id, { reason: `  ${REASON}  ` });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: listing.id,
      status: 'CANCELLED',
      removal: { reason: REASON, removedAt: TEST_NOW.toISOString() },
    });
    expect(stored(listing.id).status).toBe('CANCELLED');
    expect(store.removals).toEqual([
      {
        listingId: listing.id,
        adminId: ADMIN_USER,
        organizationId: DONOR_ORG,
        reason: REASON,
        createdAt: TEST_NOW,
      },
    ]);
  });

  it('cancels the reservations that were not handed over and releases their quantity', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 50 });
    const waiting = seedReservation(listing, { quantity: 10 });
    const handedOver = seedReservation(listing, {
      quantity: 15,
      status: 'PICKED_UP',
      pickedUpAt: inHours(-1),
    });
    const received = seedReservation(listing, {
      quantity: 5,
      status: 'COMPLETED',
      receivedQuantity: 5,
      completedAt: inHours(-1),
    });

    const response = await remove(listing.id);

    expect(response.status).toBe(200);
    expect(storedReservation(waiting.id)).toMatchObject({
      status: 'CANCELLED',
      cancelledAt: TEST_NOW,
      cancelledById: ADMIN_USER,
    });
    // Food that already left the donor stays on record, and its receipt can still be confirmed.
    expect(storedReservation(handedOver.id).status).toBe('PICKED_UP');
    expect(storedReservation(received.id).status).toBe('COMPLETED');
    expect(stored(listing.id)).toMatchObject({ status: 'CANCELLED', availableQuantity: 30 });
  });

  it('removes a fully reserved donation', async () => {
    const listing = seedListing({ totalQuantity: 10, availableQuantity: 10 });
    seedReservation(listing, { quantity: 10 });

    const response = await remove(listing.id);

    expect(response.status).toBe(200);
    expect(stored(listing.id)).toMatchObject({ status: 'CANCELLED', availableQuantity: 10 });
  });

  it.each(['PENDING', 'SUSPENDED'])(
    'removes a donation of an organization that is %s',
    async (status) => {
      const listing = seedListing();
      setOrganizationStatus(DONOR_ORG, status);

      const response = await remove(listing.id);

      expect(response.status).toBe(200);
      expect(stored(listing.id).status).toBe('CANCELLED');
    },
  );

  it('leaves the organization as it is', async () => {
    const listing = seedListing();

    const response = await remove(listing.id);

    expect(response.status).toBe(200);
    const donor = store.organizations.find((organization) => organization.id === DONOR_ORG);
    expect(donor?.status).toBe('APPROVED');
  });

  it.each(['CANCELLED', 'EXPIRED', 'COMPLETED'])(
    'refuses a donation that is already %s',
    async (status) => {
      const listing = seedListing({ status });

      const response = await remove(listing.id);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INVALID_DONATION_STATUS');
      expect(stored(listing.id).status).toBe(status);
      expect(store.removals).toHaveLength(0);
    },
  );

  it('refuses a donation whose deadline has passed: it is expired, not removed', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });

    const response = await remove(listing.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_DONATION_STATUS');
    expect(stored(listing.id).status).toBe('EXPIRED');
    expect(store.removals).toHaveLength(0);
  });

  it('changes nothing when the removal cannot be recorded', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 50 });
    const waiting = seedReservation(listing, { quantity: 10 });
    const record = vi
      .spyOn(listingsRepositoryFake, 'recordRemoval')
      .mockRejectedValueOnce(new Error('database unavailable'));

    const response = await remove(listing.id);
    record.mockRestore();

    expect(response.status).toBe(500);
    expect(stored(listing.id)).toMatchObject({ status: 'AVAILABLE', availableQuantity: 40 });
    expect(storedReservation(waiting.id).status).toBe('RESERVED');
    expect(store.removals).toHaveLength(0);
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await remove(UNKNOWN_ID);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await remove('123');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['no reason', {}],
    ['an empty reason', { reason: '   ' }],
    ['a reason under 5 characters', { reason: 'سيء' }],
    ['a reason over 500 characters', { reason: 'ط'.repeat(501) }],
    ['a field the request may not set', { reason: REASON, status: 'EXPIRED' }],
  ])('rejects %s', async (_case, body) => {
    const listing = seedListing();

    const response = await remove(listing.id, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(stored(listing.id).status).toBe('AVAILABLE');
    expect(store.removals).toHaveLength(0);
  });
});

describe('GET /api/donations/:id after a removal', () => {
  it.each([
    ['the donor that published it', DONOR],
    ['an admin', ADMIN],
  ])('shows the reason to %s', async (_who, cookie) => {
    const listing = seedListing();
    await remove(listing.id);

    const response = await get(`/api/donations/${listing.id}`, cookie);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      removal: { reason: REASON, removedAt: TEST_NOW.toISOString() },
    });
  });

  it.each([
    ['a visitor', undefined],
    ['a charity', CHARITY],
    ['another donor', BAKER],
  ])('shows %s a cancelled donation without the reason', async (_who, cookie) => {
    const listing = seedListing();
    await remove(listing.id);

    const response = await get(`/api/donations/${listing.id}`, cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('CANCELLED');
    expect(response.body.data.removal).toBeNull();
  });

  it('has no removal when the donor cancelled the donation itself', async () => {
    const listing = seedListing({ status: 'CANCELLED' });

    const response = await get(`/api/donations/${listing.id}`, DONOR);

    expect(response.body.data.status).toBe('CANCELLED');
    expect(response.body.data.removal).toBeNull();
  });

  it('never carries who removed it', async () => {
    const listing = seedListing();
    await remove(listing.id);

    const response = await get(`/api/donations/${listing.id}`, DONOR);

    expect(Object.keys(response.body.data.removal).sort()).toEqual(['reason', 'removedAt']);
  });
});
