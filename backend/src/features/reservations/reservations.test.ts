import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import {
  ADMIN,
  BAKER,
  BAKER_ORG,
  CHARITY,
  CHARITY_ORG,
  CHARITY_USER,
  DONOR,
  DONOR_ORG,
  DONOR_USER,
  freezeClock,
  inHours,
  NEW_CHARITY,
  NEW_DONOR,
  ORIGIN,
  OTHER_CHARITY,
  OTHER_CHARITY_ORG,
  resetStore,
  seedListing,
  seedReservation,
  setOrganizationStatus,
  store,
  stored,
  storedReservation,
  UNKNOWN_ID,
} from '../../testing/memoryStore.js';

// Tests never touch a real database: the repositories, transactions and session lookup are
// replaced by the in-memory store in testing/memoryStore.ts. That store refuses any change to a
// listing's quantities or to a reservation's status made without the listing's row lock.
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

function reserve(body: object, cookie = CHARITY) {
  return request(app)
    .post('/api/reservations')
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

function act(id: string, action: 'cancel' | 'handover' | 'receive', cookie: string, body?: object) {
  return request(app)
    .patch(`/api/reservations/${id}/${action}`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

beforeEach(resetStore);

describe('POST /api/reservations', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .post('/api/reservations')
      .set('Origin', ORIGIN)
      .send({ donationId: listing.id, quantity: 5 });

    expect(response.status).toBe(401);
    expect(store.reservations).toHaveLength(0);
  });

  it.each([
    ['a donor', DONOR],
    ['an admin', ADMIN],
  ])('returns 403 to %s', async (_who, cookie) => {
    const listing = seedListing();

    const response = await reserve({ donationId: listing.id, quantity: 5 }, cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(stored(listing.id).availableQuantity).toBe(50);
  });

  it.each(['PENDING', 'REJECTED', 'SUSPENDED'])(
    'refuses a charity whose organization is %s',
    async (status) => {
      const listing = seedListing();
      setOrganizationStatus(CHARITY_ORG, status);

      const response = await reserve({ donationId: listing.id, quantity: 5 });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('ORGANIZATION_NOT_APPROVED');
      expect(store.reservations).toHaveLength(0);
    },
  );

  it('refuses a charity whose profile is not completed, and says so', async () => {
    const listing = seedListing();

    const response = await reserve({ donationId: listing.id, quantity: 5 }, NEW_CHARITY);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('PROFILE_INCOMPLETE');
    expect(store.reservations).toHaveLength(0);
    expect(stored(listing.id).availableQuantity).toBe(50);
  });

  it('holds the quantity at once and returns the reservation with the pickup details', async () => {
    const listing = seedListing({ pickupStartAt: inHours(1) });

    const response = await reserve({
      donationId: listing.id,
      quantity: 20,
      notes: '  سنصل خلال ساعة  ',
    });

    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toEqual({
      id: expect.any(String),
      status: 'RESERVED',
      quantity: 20,
      receivedQuantity: null,
      notes: 'سنصل خلال ساعة',
      donation: {
        id: listing.id,
        title: 'وجبات أرز وخضار',
        category: 'PREPARED_MEALS',
        status: 'AVAILABLE',
        quantityUnit: 'MEAL',
        imageUrl: null,
        pickupStartAt: listing.pickupStartAt?.toISOString(),
        pickupDeadline: listing.pickupDeadline.toISOString(),
      },
      restaurant: {
        id: DONOR_ORG,
        name: 'مطعم الشام',
        type: 'RESTAURANT',
        phone: '+963944123456',
        governorate: 'DAMASCUS',
        district: 'الميدان',
        neighborhood: null,
        address: 'شارع الزاهرة، قرب الجامع',
        buildingDetails: null,
      },
      charity: {
        id: CHARITY_ORG,
        name: 'جمعية الخير',
        phone: '+963944123456',
        governorate: 'DAMASCUS',
        district: 'المزة',
      },
      createdAt: expect.stringMatching(ISO_DATE),
      pickedUpAt: null,
      completedAt: null,
      cancelledAt: null,
      expiredAt: null,
    });
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 30, status: 'AVAILABLE' });
    expect(store.reservations[0]).toMatchObject({
      organizationId: CHARITY_ORG,
      createdById: CHARITY_USER,
      quantity: 20,
    });
  });

  it('marks the donation fully reserved when nothing is left, and hides it from the default list', async () => {
    const listing = seedListing({ totalQuantity: 20, availableQuantity: 20 });

    const response = await reserve({ donationId: listing.id, quantity: 20 });
    const list = await request(app).get('/api/donations');

    expect(response.status).toBe(201);
    expect(response.body.data.donation.status).toBe('RESERVED');
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 0, status: 'RESERVED' });
    expect(list.body.data.items).toEqual([]);
  });

  it('lets several charities reserve parts of the same donation', async () => {
    const listing = seedListing();

    const first = await reserve({ donationId: listing.id, quantity: 20 });
    const second = await reserve({ donationId: listing.id, quantity: 25 }, OTHER_CHARITY);
    const third = await reserve({ donationId: listing.id, quantity: 5 });

    expect([first.status, second.status, third.status]).toEqual([201, 201, 201]);
    expect(second.body.data.charity.id).toBe(OTHER_CHARITY_ORG);
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 0, status: 'RESERVED' });
    expect(store.reservations.map((reservation) => reservation.quantity)).toEqual([20, 25, 5]);
  });

  it('refuses more than what is available and tells how much is left', async () => {
    const listing = seedListing({ availableQuantity: 30 });

    const response = await reserve({ donationId: listing.id, quantity: 31 });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'INSUFFICIENT_QUANTITY',
      message: 'الكمية المطلوبة أكبر من الكمية المتاحة حالياً (30).',
      details: { availableQuantity: 30 },
    });
    expect(stored(listing.id).availableQuantity).toBe(30);
    expect(store.reservations).toHaveLength(0);
  });

  it('gives the last quantity to only one of two simultaneous requests', async () => {
    const listing = seedListing({ totalQuantity: 30, availableQuantity: 30 });

    const responses = await Promise.all([
      reserve({ donationId: listing.id, quantity: 30 }),
      reserve({ donationId: listing.id, quantity: 30 }, OTHER_CHARITY),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const loser = responses.find((response) => response.status === 409);
    expect(['INSUFFICIENT_QUANTITY', 'DONATION_UNAVAILABLE']).toContain(loser?.body.error.code);
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 0, status: 'RESERVED' });
    expect(store.reservations).toHaveLength(1);
  });

  it('never reserves more than the total across many simultaneous requests', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 50 });

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_unused, index) =>
        reserve({ donationId: listing.id, quantity: 15 }, index % 2 ? CHARITY : OTHER_CHARITY),
      ),
    );

    const accepted = responses.filter((response) => response.status === 201).length;
    const held = store.reservations.reduce((sum, reservation) => sum + reservation.quantity, 0);
    expect(accepted).toBe(3);
    expect(held).toBe(45);
    expect(stored(listing.id).availableQuantity).toBe(5);
  });

  it.each([
    ['a donation that does not exist', () => UNKNOWN_ID],
    [
      'a donation of an organization that is not approved',
      () => {
        const listing = seedListing();
        setOrganizationStatus(DONOR_ORG, 'SUSPENDED');
        return listing.id;
      },
    ],
  ])('returns 404 for %s', async (_case, donationId) => {
    const response = await reserve({ donationId: donationId(), quantity: 5 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
    expect(store.reservations).toHaveLength(0);
  });

  it.each(['RESERVED', 'COMPLETED', 'CANCELLED'])(
    'refuses a donation that is %s',
    async (status) => {
      const listing = seedListing({ status });

      const response = await reserve({ donationId: listing.id, quantity: 5 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('DONATION_UNAVAILABLE');
      expect(store.reservations).toHaveLength(0);
    },
  );

  it('refuses a donation whose pickup deadline passed', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });

    const response = await reserve({ donationId: listing.id, quantity: 5 });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'DONATION_EXPIRED',
      message: 'انتهت مهلة استلام هذا التبرع.',
    });
    expect(stored(listing.id)).toMatchObject({ status: 'EXPIRED', availableQuantity: 50 });
    expect(store.reservations).toHaveLength(0);
  });

  it.each([
    ['no donation', { donationId: undefined }, 'body.donationId'],
    ['a donation id that is not a UUID', { donationId: '12' }, 'body.donationId'],
    ['a zero quantity', { quantity: 0 }, 'body.quantity'],
    ['a negative quantity', { quantity: -3 }, 'body.quantity'],
    ['a fractional quantity', { quantity: 1.5 }, 'body.quantity'],
    ['a quantity sent as text', { quantity: '5' }, 'body.quantity'],
    ['notes that are too long', { notes: 'ن'.repeat(501) }, 'body.notes'],
  ])('rejects %s', async (_case, change, path) => {
    const listing = seedListing();

    const response = await reserve({ donationId: listing.id, quantity: 5, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error.details.map((detail: { path: string }) => detail.path)).toContain(
      path,
    );
    expect(store.reservations).toHaveLength(0);
  });

  it.each(['status', 'receivedQuantity', 'organizationId'])(
    'rejects the field %s, which the charity does not control',
    async (field) => {
      const listing = seedListing();

      const response = await reserve({ donationId: listing.id, quantity: 5, [field]: 'COMPLETED' });

      expect(response.status).toBe(400);
      expect(store.reservations).toHaveLength(0);
    },
  );
});

describe('GET /api/reservations/my', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/reservations/my');

    expect(response.status).toBe(401);
  });

  it('returns 403 to an admin, who is a party to no reservation', async () => {
    const response = await request(app).get('/api/reservations/my').set('Cookie', ADMIN);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it.each([
    ['a donor', NEW_DONOR],
    ['a charity', NEW_CHARITY],
  ])('gives %s whose profile is not completed an empty list', async (_who, cookie) => {
    seedReservation(seedListing());

    const response = await request(app).get('/api/reservations/my').set('Cookie', cookie);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ items: [], total: 0 });
  });

  it('gives a charity the reservations it made, newest first', async () => {
    const listing = seedListing();
    const older = seedReservation(listing, { createdAt: new Date('2026-12-01T08:00:00.000Z') });
    const newer = seedReservation(listing, { createdAt: new Date('2026-12-02T08:00:00.000Z') });
    seedReservation(listing, { organizationId: OTHER_CHARITY_ORG });

    const response = await request(app).get('/api/reservations/my').set('Cookie', CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      newer.id,
      older.id,
    ]);
    expect(response.body.data.items[0].restaurant.address).toBe('شارع الزاهرة، قرب الجامع');
  });

  it('gives a donor the reservations on its own donations', async () => {
    const mine = seedListing();
    const theirs = seedListing({ organizationId: BAKER_ORG });
    const onMine = seedReservation(mine);
    const fromOther = seedReservation(mine, { organizationId: OTHER_CHARITY_ORG });
    seedReservation(theirs);

    const response = await request(app).get('/api/reservations/my').set('Cookie', DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [onMine.id, fromOther.id].sort(),
    );
  });

  it('filters by status and by donation', async () => {
    const first = seedListing();
    const second = seedListing();
    seedReservation(first);
    const cancelled = seedReservation(first, { status: 'CANCELLED' });
    const onSecond = seedReservation(second);

    const byStatus = await request(app)
      .get('/api/reservations/my?status=CANCELLED')
      .set('Cookie', CHARITY);
    const byDonation = await request(app)
      .get(`/api/reservations/my?donationId=${second.id}`)
      .set('Cookie', DONOR);

    expect(byStatus.body.data.items.map((item: { id: string }) => item.id)).toEqual([cancelled.id]);
    expect(byDonation.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      onSecond.id,
    ]);
  });

  it('does not show a donor the reservations on another donor’s donation it asks for', async () => {
    const theirs = seedListing({ organizationId: BAKER_ORG });
    seedReservation(theirs);

    const response = await request(app)
      .get(`/api/reservations/my?donationId=${theirs.id}`)
      .set('Cookie', DONOR);

    expect(response.body.data).toMatchObject({ items: [], total: 0 });
  });

  it.each([
    ['status=DONE', 'query.status'],
    ['donationId=12', 'query.donationId'],
  ])('rejects the invalid query %s', async (query, path) => {
    const response = await request(app).get(`/api/reservations/my?${query}`).set('Cookie', CHARITY);

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe(path);
  });
});

describe('GET /api/reservations/:id', () => {
  it('returns 401 without a session', async () => {
    const reservation = seedReservation(seedListing());

    const response = await request(app).get(`/api/reservations/${reservation.id}`);

    expect(response.status).toBe(401);
  });

  it.each([
    ['the charity that reserved', CHARITY],
    ['the donor of the donation', DONOR],
    ['an admin', ADMIN],
  ])('shows it to %s', async (_who, cookie) => {
    const reservation = seedReservation(seedListing());

    const response = await request(app)
      .get(`/api/reservations/${reservation.id}`)
      .set('Cookie', cookie);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: reservation.id, status: 'RESERVED' });
  });

  it.each([
    ['another charity', OTHER_CHARITY],
    ['another donor', BAKER],
  ])('hides it from %s', async (_who, cookie) => {
    const reservation = seedReservation(seedListing());

    const response = await request(app)
      .get(`/api/reservations/${reservation.id}`)
      .set('Cookie', cookie);

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'RESERVATION_NOT_FOUND',
      message: 'الحجز غير موجود.',
    });
  });

  it('returns 404 for a reservation that does not exist', async () => {
    const response = await request(app)
      .get(`/api/reservations/${UNKNOWN_ID}`)
      .set('Cookie', CHARITY);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('RESERVATION_NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await request(app).get('/api/reservations/12').set('Cookie', CHARITY);

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('params.id');
  });
});

describe('PATCH /api/reservations/:id/cancel', () => {
  it('returns 401 without a session', async () => {
    const reservation = seedReservation(seedListing());

    const response = await request(app)
      .patch(`/api/reservations/${reservation.id}/cancel`)
      .set('Origin', ORIGIN);

    expect(response.status).toBe(401);
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it('cancels the reservation and gives its quantity back to the donation', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing, { quantity: 20 });

    const response = await act(reservation.id, 'cancel', CHARITY);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: reservation.id,
      status: 'CANCELLED',
      quantity: 20,
      cancelledAt: expect.stringMatching(ISO_DATE),
    });
    expect(stored(listing.id).availableQuantity).toBe(50);
    expect(storedReservation(reservation.id).cancelledById).toBe(CHARITY_USER);
  });

  it('makes a fully reserved donation available again', async () => {
    const listing = seedListing({ totalQuantity: 10, availableQuantity: 10 });
    const reservation = seedReservation(listing, { quantity: 10 });
    expect(stored(listing.id).status).toBe('RESERVED');

    const response = await act(reservation.id, 'cancel', CHARITY);

    expect(response.body.data.donation.status).toBe('AVAILABLE');
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 10, status: 'AVAILABLE' });
  });

  it('works while the charity’s organization is suspended', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing);
    setOrganizationStatus(CHARITY_ORG, 'SUSPENDED');

    const response = await act(reservation.id, 'cancel', CHARITY);

    expect(response.status).toBe(200);
    expect(stored(listing.id).availableQuantity).toBe(50);
  });

  it.each(['PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED'])(
    'refuses to cancel a reservation that is %s',
    async (status) => {
      const listing = seedListing();
      const reservation = seedReservation(listing, {
        status,
        receivedQuantity: status === 'COMPLETED' ? 10 : null,
      });
      const availableBefore = stored(listing.id).availableQuantity;

      const response = await act(reservation.id, 'cancel', CHARITY);

      expect(response.status).toBe(409);
      expect(response.body.error).toMatchObject({
        code: 'INVALID_RESERVATION_STATUS',
        message: 'لا يمكن تنفيذ هذا الإجراء على الحالة الحالية للحجز. حدّث الصفحة وحاول مجدداً.',
      });
      expect(storedReservation(reservation.id).status).toBe(status);
      expect(stored(listing.id).availableQuantity).toBe(availableBefore);
    },
  );

  it('releases the quantity only once when cancelled twice at the same time', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing, { quantity: 20 });

    const responses = await Promise.all([
      act(reservation.id, 'cancel', CHARITY),
      act(reservation.id, 'cancel', CHARITY),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(stored(listing.id).availableQuantity).toBe(50);
  });

  it('does not let the donor cancel the charity’s reservation', async () => {
    const reservation = seedReservation(seedListing());

    const response = await act(reservation.id, 'cancel', DONOR);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it('hides the reservation from another charity', async () => {
    const reservation = seedReservation(seedListing());

    const response = await act(reservation.id, 'cancel', OTHER_CHARITY);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('RESERVATION_NOT_FOUND');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it('returns 404 for a reservation that does not exist', async () => {
    const response = await act(UNKNOWN_ID, 'cancel', CHARITY);

    expect(response.status).toBe(404);
  });
});

describe('PATCH /api/reservations/:id/handover', () => {
  it('returns 401 without a session', async () => {
    const reservation = seedReservation(seedListing());

    const response = await request(app)
      .patch(`/api/reservations/${reservation.id}/handover`)
      .set('Origin', ORIGIN);

    expect(response.status).toBe(401);
  });

  it('records the handover by the donor and keeps the quantity held', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing, { quantity: 20 });

    const response = await act(reservation.id, 'handover', DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: reservation.id,
      status: 'PICKED_UP',
      receivedQuantity: null,
      pickedUpAt: expect.stringMatching(ISO_DATE),
      completedAt: null,
    });
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 30, status: 'AVAILABLE' });
    expect(storedReservation(reservation.id).pickedUpById).toBe(DONOR_USER);
  });

  it('does not let the charity confirm the handover itself', async () => {
    const reservation = seedReservation(seedListing());

    const response = await act(reservation.id, 'handover', CHARITY);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it('hides the reservation from a donor that does not own the donation', async () => {
    const reservation = seedReservation(seedListing());

    const response = await act(reservation.id, 'handover', BAKER);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('RESERVATION_NOT_FOUND');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it('refuses the donor while its organization is suspended', async () => {
    const reservation = seedReservation(seedListing());
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const response = await act(reservation.id, 'handover', DONOR);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORGANIZATION_NOT_APPROVED');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });

  it.each(['PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED'])(
    'refuses a reservation that is %s',
    async (status) => {
      const reservation = seedReservation(seedListing(), {
        status,
        receivedQuantity: status === 'COMPLETED' ? 10 : null,
      });

      const response = await act(reservation.id, 'handover', DONOR);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INVALID_RESERVATION_STATUS');
      expect(storedReservation(reservation.id).status).toBe(status);
    },
  );

  it('lets only one of a simultaneous cancellation and handover succeed', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing, { quantity: 20 });

    const [cancelled, handedOver] = await Promise.all([
      act(reservation.id, 'cancel', CHARITY),
      act(reservation.id, 'handover', DONOR),
    ]);

    expect([cancelled.status, handedOver.status].sort()).toEqual([200, 409]);
    const final = storedReservation(reservation.id).status;
    expect(stored(listing.id).availableQuantity).toBe(final === 'CANCELLED' ? 50 : 30);
  });

  it('refuses a handover after the pickup deadline: the reservation has expired', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });
    const reservation = seedReservation(listing, { quantity: 20 });

    const response = await act(reservation.id, 'handover', DONOR);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_RESERVATION_STATUS');
    expect(storedReservation(reservation.id)).toMatchObject({
      status: 'EXPIRED',
      expiredAt: expect.any(Date),
    });
    expect(stored(listing.id)).toMatchObject({ status: 'EXPIRED', availableQuantity: 50 });
  });
});

describe('PATCH /api/reservations/:id/receive', () => {
  it('returns 401 without a session', async () => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP' });

    const response = await request(app)
      .patch(`/api/reservations/${reservation.id}/receive`)
      .set('Origin', ORIGIN)
      .send({ receivedQuantity: 10 });

    expect(response.status).toBe(401);
  });

  it('records the quantity the charity actually received, apart from the reserved one', async () => {
    const listing = seedListing();
    const reservation = seedReservation(listing, { status: 'PICKED_UP', quantity: 20 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 17 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: reservation.id,
      status: 'COMPLETED',
      quantity: 20,
      receivedQuantity: 17,
      completedAt: expect.stringMatching(ISO_DATE),
    });
    expect(storedReservation(reservation.id).completedById).toBe(CHARITY_USER);
    // What was handed over is not offered again, even if less was received.
    expect(stored(listing.id)).toMatchObject({ availableQuantity: 30, status: 'AVAILABLE' });
  });

  it.each([0, 20])('accepts a received quantity of %i out of 20', async (receivedQuantity) => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP', quantity: 20 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity });

    expect(response.status).toBe(200);
    expect(response.body.data.receivedQuantity).toBe(receivedQuantity);
  });

  it('refuses a received quantity above the reserved one', async () => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP', quantity: 20 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 21 });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      {
        path: 'body.receivedQuantity',
        message: 'الكمية المستلمة لا يمكن أن تتجاوز الكمية المحجوزة (20).',
      },
    ]);
    expect(storedReservation(reservation.id).status).toBe('PICKED_UP');
  });

  it.each([
    ['no quantity', {}],
    ['a negative quantity', { receivedQuantity: -1 }],
    ['a fractional quantity', { receivedQuantity: 2.5 }],
    ['a quantity sent as text', { receivedQuantity: '10' }],
    ['an unknown field', { receivedQuantity: 10, status: 'COMPLETED' }],
  ])('rejects %s', async (_case, body) => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP' });

    const response = await act(reservation.id, 'receive', CHARITY, body);

    expect(response.status).toBe(400);
    expect(storedReservation(reservation.id).status).toBe('PICKED_UP');
  });

  it('refuses a receipt before the donor confirmed the handover', async () => {
    const reservation = seedReservation(seedListing());

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 10 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_RESERVATION_STATUS');
    expect(storedReservation(reservation.id)).toMatchObject({
      status: 'RESERVED',
      receivedQuantity: null,
    });
  });

  it('refuses a second receipt confirmation', async () => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP' });
    await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 8 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 10 });

    expect(response.status).toBe(409);
    expect(storedReservation(reservation.id).receivedQuantity).toBe(8);
  });

  it('does not let the donor confirm the receipt for the charity', async () => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP' });

    const response = await act(reservation.id, 'receive', DONOR, { receivedQuantity: 10 });

    expect(response.status).toBe(403);
    expect(storedReservation(reservation.id).status).toBe('PICKED_UP');
  });

  it('hides the reservation from another charity', async () => {
    const reservation = seedReservation(seedListing(), { status: 'PICKED_UP' });

    const response = await act(reservation.id, 'receive', OTHER_CHARITY, { receivedQuantity: 10 });

    expect(response.status).toBe(404);
    expect(storedReservation(reservation.id).status).toBe('PICKED_UP');
  });

  it('completes the donation once all of it was reserved and every reservation is confirmed', async () => {
    const listing = seedListing({ totalQuantity: 30, availableQuantity: 30 });
    const first = seedReservation(listing, { status: 'PICKED_UP', quantity: 20 });
    const second = seedReservation(listing, {
      status: 'PICKED_UP',
      quantity: 10,
      organizationId: OTHER_CHARITY_ORG,
    });

    const afterFirst = await act(first.id, 'receive', CHARITY, { receivedQuantity: 20 });
    const afterSecond = await act(second.id, 'receive', OTHER_CHARITY, { receivedQuantity: 9 });

    expect(afterFirst.body.data.donation.status).toBe('RESERVED');
    expect(afterSecond.body.data.donation.status).toBe('COMPLETED');
    expect(stored(listing.id)).toMatchObject({ status: 'COMPLETED', availableQuantity: 0 });
  });

  it('can still be confirmed after the pickup deadline passed', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });
    const reservation = seedReservation(listing, { status: 'PICKED_UP', quantity: 20 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 20 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'COMPLETED', receivedQuantity: 20 });
  });
});

describe('expiry at the pickup deadline', () => {
  it('expires reservations that were not handed over and releases their quantity', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });
    const waiting = seedReservation(listing, { quantity: 20 });
    const alsoWaiting = seedReservation(listing, {
      quantity: 5,
      organizationId: OTHER_CHARITY_ORG,
    });

    const response = await request(app).get('/api/reservations/my').set('Cookie', CHARITY);

    expect(response.body.data.items[0]).toMatchObject({
      id: waiting.id,
      status: 'EXPIRED',
      expiredAt: expect.stringMatching(ISO_DATE),
      donation: expect.objectContaining({ status: 'EXPIRED' }),
    });
    expect(storedReservation(alsoWaiting.id).status).toBe('EXPIRED');
    expect(stored(listing.id)).toMatchObject({ status: 'EXPIRED', availableQuantity: 50 });
  });

  it('completes a donation that was partly handed over, and keeps those reservations', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });
    const handedOver = seedReservation(listing, { status: 'PICKED_UP', quantity: 20 });
    const confirmed = seedReservation(listing, {
      status: 'COMPLETED',
      quantity: 10,
      receivedQuantity: 10,
    });
    const neverCame = seedReservation(listing, { quantity: 5, organizationId: OTHER_CHARITY_ORG });

    const response = await request(app).get(`/api/donations/${listing.id}`);

    expect(response.body.data).toMatchObject({
      status: 'COMPLETED',
      totalQuantity: 50,
      availableQuantity: 20,
      reservedQuantity: 30,
    });
    expect(storedReservation(handedOver.id).status).toBe('PICKED_UP');
    expect(storedReservation(confirmed.id).status).toBe('COMPLETED');
    expect(storedReservation(neverCame.id).status).toBe('EXPIRED');
  });

  it('is applied by the public list too, to every overdue donation', async () => {
    const first = seedListing({ pickupDeadline: inHours(-2) });
    const second = seedListing({ pickupDeadline: inHours(-1) });
    const reservation = seedReservation(second);

    await request(app).get('/api/donations');

    expect(stored(first.id).status).toBe('EXPIRED');
    expect(stored(second.id).status).toBe('EXPIRED');
    expect(storedReservation(reservation.id).status).toBe('EXPIRED');
  });

  it('leaves donations and reservations alone before the deadline', async () => {
    const listing = seedListing({ pickupDeadline: inHours(1) });
    const reservation = seedReservation(listing);

    await request(app).get('/api/donations');

    expect(stored(listing.id).status).toBe('AVAILABLE');
    expect(storedReservation(reservation.id).status).toBe('RESERVED');
  });
});

describe('donation changes with reservations on it', () => {
  it('cancels the reservations not handed over when the donor cancels the donation', async () => {
    const listing = seedListing();
    const waiting = seedReservation(listing, { quantity: 20 });
    const handedOver = seedReservation(listing, {
      status: 'PICKED_UP',
      quantity: 10,
      organizationId: OTHER_CHARITY_ORG,
    });

    const response = await request(app)
      .patch(`/api/donations/${listing.id}/cancel`)
      .set('Origin', ORIGIN)
      .set('Cookie', DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'CANCELLED', availableQuantity: 40 });
    expect(storedReservation(waiting.id)).toMatchObject({
      status: 'CANCELLED',
      cancelledById: DONOR_USER,
      cancelledAt: expect.any(Date),
    });
    expect(storedReservation(handedOver.id).status).toBe('PICKED_UP');
  });

  it('lets the charity confirm a receipt on a donation that was cancelled afterwards', async () => {
    const listing = seedListing({ status: 'CANCELLED' });
    const reservation = seedReservation(listing, { status: 'PICKED_UP', quantity: 10 });

    const response = await act(reservation.id, 'receive', CHARITY, { receivedQuantity: 10 });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('COMPLETED');
    expect(stored(listing.id).status).toBe('CANCELLED');
  });

  it('does not let the donor lower the total below what charities hold', async () => {
    const listing = seedListing();
    seedReservation(listing, { quantity: 20 });

    const response = await request(app)
      .patch(`/api/donations/${listing.id}`)
      .set('Origin', ORIGIN)
      .set('Cookie', DONOR)
      .send({ totalQuantity: 19 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('QUANTITY_BELOW_RESERVED');
  });

  it('completes the donation when the total is lowered to what was already received', async () => {
    const listing = seedListing();
    seedReservation(listing, { status: 'COMPLETED', quantity: 20, receivedQuantity: 20 });

    const response = await request(app)
      .patch(`/api/donations/${listing.id}`)
      .set('Origin', ORIGIN)
      .set('Cookie', DONOR)
      .send({ totalQuantity: 20 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'COMPLETED', availableQuantity: 0 });
  });
});
