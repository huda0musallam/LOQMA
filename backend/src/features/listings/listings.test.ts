import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';

interface StoredOrganization {
  id: string;
  name: string;
  type: string;
  status: string;
  governorate: string;
  district: string;
}

interface StoredListing {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
  totalQuantity: number;
  availableQuantity: number;
  quantityUnit: string;
  servings: number;
  ingredients: string;
  allergens: string | null;
  preparedAt: Date | null;
  storageConditions: string | null;
  pickupStartAt: Date | null;
  pickupDeadline: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredImage {
  listingId: string;
  mimeType: string;
  data: Uint8Array;
  updatedAt: Date;
}

interface SearchFilters {
  status: string;
  search?: string;
  category?: string;
  governorate?: string;
  district?: string;
  minQuantity?: number;
  skip: number;
  take: number;
}

// Tests never touch a real database. The store below stands in for the listings repository and
// keeps the behaviours the service relies on: public search only returns listings of approved
// organizations, overdue open listings expire, and a failed transaction leaves nothing behind.
const store = vi.hoisted(() => ({
  organizations: [] as StoredOrganization[],
  listings: [] as StoredListing[],
  images: [] as StoredImage[],
  /** Session token → who is signed in. */
  sessions: {
    'donor-token': { role: 'RESTAURANT', organizationId: 'a1111111-1111-4111-8111-111111111111' },
    'baker-token': { role: 'BAKERY', organizationId: 'b2222222-2222-4222-8222-222222222222' },
    'pending-token': { role: 'RESTAURANT', organizationId: 'c3333333-3333-4333-8333-333333333333' },
    'charity-token': { role: 'CHARITY', organizationId: 'd4444444-4444-4444-8444-444444444444' },
    'admin-token': { role: 'ADMIN', organizationId: null },
  } as Record<string, { role: string; organizationId: string | null }>,
}));

function organizationOf(listing: StoredListing): StoredOrganization {
  const organization = store.organizations.find(({ id }) => id === listing.organizationId);
  if (!organization) throw new Error('Test listing without an organization.');
  return organization;
}

/** Like the real queries: whether a listing has a photo and when it changed, never its bytes. */
function imageOf(listingId: string): { updatedAt: Date } | null {
  const image = store.images.find((candidate) => candidate.listingId === listingId);
  return image ? { updatedAt: image.updatedAt } : null;
}

/** Like the real list query: the summary columns and the public part of the organization. */
function toSummaryRow(listing: StoredListing) {
  const { organizationId, ingredients, allergens, preparedAt, storageConditions, updatedAt } =
    listing;
  void [organizationId, ingredients, allergens, preparedAt, storageConditions, updatedAt];
  const summary = {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    category: listing.category,
    status: listing.status,
    totalQuantity: listing.totalQuantity,
    availableQuantity: listing.availableQuantity,
    quantityUnit: listing.quantityUnit,
    servings: listing.servings,
    pickupStartAt: listing.pickupStartAt,
    pickupDeadline: listing.pickupDeadline,
    createdAt: listing.createdAt,
  };
  const { id, name, type, governorate, district } = organizationOf(listing);
  return {
    ...summary,
    image: imageOf(listing.id),
    organization: { id, name, type, governorate, district },
  };
}

vi.mock('./listings.repository.js', () => ({
  listingsRepository: {
    expireOverdue: async (now: Date) => {
      const overdue = store.listings.filter(
        (listing) =>
          ['AVAILABLE', 'RESERVED'].includes(listing.status) && listing.pickupDeadline <= now,
      );
      for (const listing of overdue) listing.status = 'EXPIRED';
      return overdue.length;
    },
    search: async (filters: SearchFilters) => {
      const matching = store.listings
        .filter((listing) => {
          const organization = organizationOf(listing);
          return (
            organization.status === 'APPROVED' &&
            listing.status === filters.status &&
            (!filters.category || listing.category === filters.category) &&
            (!filters.governorate || organization.governorate === filters.governorate) &&
            (!filters.district || organization.district.includes(filters.district)) &&
            (filters.minQuantity === undefined ||
              listing.availableQuantity >= filters.minQuantity) &&
            (!filters.search ||
              listing.title.includes(filters.search) ||
              (listing.description ?? '').includes(filters.search))
          );
        })
        .sort((a, b) => a.pickupDeadline.getTime() - b.pickupDeadline.getTime());
      return {
        items: matching.slice(filters.skip, filters.skip + filters.take).map(toSummaryRow),
        total: matching.length,
      };
    },
    listForOrganization: async (filters: {
      organizationId: string;
      status?: string;
      skip: number;
      take: number;
    }) => {
      const matching = store.listings
        .filter(
          (listing) =>
            listing.organizationId === filters.organizationId &&
            (!filters.status || listing.status === filters.status),
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return {
        items: matching.slice(filters.skip, filters.skip + filters.take).map(toSummaryRow),
        total: matching.length,
      };
    },
    findDetail: async (id: string) => {
      const listing = store.listings.find((candidate) => candidate.id === id);
      if (!listing) return null;
      const organization = organizationOf(listing);
      // Like the real query: every column of the listing except the foreign key.
      const { organizationId, ...columns } = listing;
      void organizationId;
      return {
        ...columns,
        image: imageOf(id),
        organization: {
          id: organization.id,
          name: organization.name,
          type: organization.type,
          status: organization.status,
          governorate: organization.governorate,
          district: organization.district,
        },
      };
    },
    create: async (
      organizationId: string,
      data: Omit<StoredListing, 'id' | 'organizationId' | 'status' | 'createdAt' | 'updatedAt'>,
    ) => {
      const now = new Date();
      const listing: StoredListing = {
        ...data,
        id: crypto.randomUUID(),
        organizationId,
        status: 'AVAILABLE',
        createdAt: now,
        updatedAt: now,
      };
      store.listings.push(listing);
      return { id: listing.id };
    },
    lockForUpdate: async (_tx: unknown, id: string) => {
      const listing = store.listings.find((candidate) => candidate.id === id);
      if (!listing) return null;
      const { organizationId, status, totalQuantity, availableQuantity } = listing;
      const { pickupStartAt, pickupDeadline, preparedAt } = listing;
      return {
        id,
        organizationId,
        status,
        totalQuantity,
        availableQuantity,
        pickupStartAt,
        pickupDeadline,
        preparedAt,
      };
    },
    update: async (_tx: unknown, id: string, data: Partial<StoredListing>) => {
      const listing = store.listings.find((candidate) => candidate.id === id);
      if (!listing) throw new Error('Test update of a missing listing.');
      Object.assign(listing, data, { updatedAt: new Date() });
    },
  },
}));

// Stands in for the PostgreSQL image store: one photo per listing, replaced on save.
vi.mock('./listingImages.repository.js', () => ({
  imageStore: {
    save: async (_tx: unknown, listingId: string, image: { mimeType: string; data: Buffer }) => {
      store.images = store.images.filter((candidate) => candidate.listingId !== listingId);
      store.images.push({
        listingId,
        mimeType: image.mimeType,
        data: new Uint8Array(image.data),
        updatedAt: new Date(),
      });
    },
    load: async (listingId: string) => {
      const image = store.images.find((candidate) => candidate.listingId === listingId);
      return image ? { mimeType: image.mimeType, data: image.data } : null;
    },
    remove: async (_tx: unknown, listingId: string) => {
      const before = store.images.length;
      store.images = store.images.filter((candidate) => candidate.listingId !== listingId);
      return store.images.length < before;
    },
  },
}));

vi.mock('../../db/prisma.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../db/prisma.js')>()),
  runInTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const before = structuredClone({ listings: store.listings, images: store.images });
    try {
      return await fn({});
    } catch (error) {
      store.listings = before.listings;
      store.images = before.images;
      throw error;
    }
  },
}));

// Sessions are covered by auth.test.ts; here fixed tokens stand for the different callers. The
// organization is read from the store on every request, as the real session lookup does.
vi.mock('../auth/auth.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/auth.service.js')>()),
  resolveSession: async (token: string | undefined) => {
    const session = token ? store.sessions[token] : undefined;
    if (!session) return null;
    const organization = store.organizations.find(({ id }) => id === session.organizationId);
    return {
      sessionId: `${token}-session`,
      user: {
        id: crypto.randomUUID(),
        fullName: 'مستخدم تجريبي',
        email: `${token}@example.com`,
        role: session.role,
        organization: organization ?? null,
      },
    };
  },
}));

const ORIGIN = 'http://localhost:3000';
const DONOR = 'loqma_session=donor-token';
const BAKER = 'loqma_session=baker-token';
const PENDING_DONOR = 'loqma_session=pending-token';
const CHARITY = 'loqma_session=charity-token';
const ADMIN = 'loqma_session=admin-token';
const DONOR_ORG = 'a1111111-1111-4111-8111-111111111111';
const BAKER_ORG = 'b2222222-2222-4222-8222-222222222222';
const PENDING_ORG = 'c3333333-3333-4333-8333-333333333333';
const CHARITY_ORG = 'd4444444-4444-4444-8444-444444444444';
const UNKNOWN_ID = '2f3c1b6e-8a47-4d0e-9c55-7e1b2a3c4d5e';
const HOUR_MS = 60 * 60 * 1000;

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

function inHours(hours: number): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

function seedListing(overrides: Partial<StoredListing> = {}): StoredListing {
  const listing: StoredListing = {
    id: crypto.randomUUID(),
    organizationId: DONOR_ORG,
    title: 'وجبات أرز وخضار',
    description: 'وجبات طازجة جاهزة للاستلام',
    category: 'PREPARED_MEALS',
    status: 'AVAILABLE',
    totalQuantity: 50,
    availableQuantity: 50,
    quantityUnit: 'MEAL',
    servings: 50,
    ingredients: 'أرز، خضار مشكلة، زيت نباتي',
    allergens: null,
    preparedAt: null,
    storageConditions: null,
    pickupStartAt: null,
    pickupDeadline: inHours(5),
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  };
  store.listings.push(listing);
  return listing;
}

/** The listing as the store holds it now (a rolled-back transaction replaces the objects). */
function stored(id: string): StoredListing {
  const listing = store.listings.find((candidate) => candidate.id === id);
  if (!listing) throw new Error('Listing not in the store.');
  return listing;
}

function setOrganizationStatus(id: string, status: string): void {
  const organization = store.organizations.find((candidate) => candidate.id === id);
  if (!organization) throw new Error('Organization not in the store.');
  organization.status = status;
}

function validBody() {
  return {
    title: 'وجبات أرز وخضار',
    description: 'وجبات طازجة جاهزة للاستلام',
    category: 'PREPARED_MEALS',
    totalQuantity: 50,
    quantityUnit: 'MEAL',
    servings: 45,
    ingredients: 'أرز، خضار مشكلة، زيت نباتي',
    allergens: 'لا يوجد',
    preparedAt: inHours(-2).toISOString(),
    storageConditions: 'محفوظة في البراد',
    pickupStartAt: inHours(1).toISOString(),
    pickupDeadline: inHours(5).toISOString(),
  };
}

function publish(body: object, cookie = DONOR) {
  return request(app).post('/api/donations').set('Origin', ORIGIN).set('Cookie', cookie).send(body);
}

function edit(id: string, body: object, cookie = DONOR) {
  return request(app)
    .patch(`/api/donations/${id}`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

function cancel(id: string, cookie = DONOR) {
  return request(app)
    .patch(`/api/donations/${id}/cancel`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie);
}

beforeEach(() => {
  store.organizations = [
    {
      id: DONOR_ORG,
      name: 'مطعم الشام',
      type: 'RESTAURANT',
      status: 'APPROVED',
      governorate: 'DAMASCUS',
      district: 'الميدان',
    },
    {
      id: BAKER_ORG,
      name: 'مخبز حلب',
      type: 'BAKERY',
      status: 'APPROVED',
      governorate: 'ALEPPO',
      district: 'العزيزية',
    },
    {
      id: PENDING_ORG,
      name: 'مطعم جديد',
      type: 'RESTAURANT',
      status: 'PENDING',
      governorate: 'HOMS',
      district: 'الوعر',
    },
    {
      id: CHARITY_ORG,
      name: 'جمعية الخير',
      type: 'CHARITY',
      status: 'APPROVED',
      governorate: 'DAMASCUS',
      district: 'المزة',
    },
  ];
  store.listings = [];
  store.images = [];
});

describe('GET /api/donations', () => {
  it('lists available donations without a session, soonest pickup deadline first', async () => {
    const later = seedListing({ title: 'لاحقاً', pickupDeadline: inHours(8) });
    const sooner = seedListing({
      title: 'قريباً',
      totalQuantity: 50,
      availableQuantity: 30,
      pickupStartAt: inHours(1),
      pickupDeadline: inHours(2),
    });

    const response = await request(app).get('/api/donations');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items).toEqual([
      {
        id: sooner.id,
        title: 'قريباً',
        description: 'وجبات طازجة جاهزة للاستلام',
        category: 'PREPARED_MEALS',
        status: 'AVAILABLE',
        totalQuantity: 50,
        availableQuantity: 30,
        reservedQuantity: 20,
        quantityUnit: 'MEAL',
        servings: 50,
        pickupStartAt: sooner.pickupStartAt?.toISOString(),
        pickupDeadline: sooner.pickupDeadline.toISOString(),
        imageUrl: null,
        restaurant: {
          id: DONOR_ORG,
          name: 'مطعم الشام',
          type: 'RESTAURANT',
          governorate: 'DAMASCUS',
          district: 'الميدان',
        },
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      expect.objectContaining({ id: later.id, title: 'لاحقاً' }),
    ]);
  });

  it('hides donations of organizations that are not approved', async () => {
    seedListing({ organizationId: PENDING_ORG });
    seedListing({ organizationId: BAKER_ORG });
    setOrganizationStatus(BAKER_ORG, 'SUSPENDED');

    const response = await request(app).get('/api/donations');

    expect(response.body.data).toMatchObject({ items: [], total: 0 });
  });

  it('shows only available donations unless another status is asked for', async () => {
    const available = seedListing();
    const reserved = seedListing({ status: 'RESERVED', availableQuantity: 0 });
    seedListing({ status: 'CANCELLED' });

    const byDefault = await request(app).get('/api/donations');
    const fullyReserved = await request(app).get('/api/donations?status=RESERVED');

    expect(byDefault.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      available.id,
    ]);
    expect(fullyReserved.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      reserved.id,
    ]);
  });

  it.each([
    ['category=BREAD', 'خبز'],
    ['governorate=ALEPPO', 'خبز'],
    [`district=${encodeURIComponent('العزيز')}`, 'خبز'],
    ['minQuantity=40', 'وجبات'],
    [`search=${encodeURIComponent('عربي')}`, 'خبز'],
  ])('filters with %s', async (query, expectedTitle) => {
    seedListing({ title: 'وجبات', description: null, availableQuantity: 45 });
    seedListing({
      organizationId: BAKER_ORG,
      title: 'خبز',
      description: 'خبز عربي طازج',
      category: 'BREAD',
      quantityUnit: 'BUNDLE',
      totalQuantity: 30,
      availableQuantity: 30,
    });

    const response = await request(app).get(`/api/donations?${query}`);

    expect(response.status).toBe(200);
    expect(response.body.data.items.map((item: { title: string }) => item.title)).toEqual([
      expectedTitle,
    ]);
  });

  it('returns the requested page', async () => {
    seedListing({ title: 'الأول', pickupDeadline: inHours(1) });
    seedListing({ title: 'الثاني', pickupDeadline: inHours(2) });

    const response = await request(app).get('/api/donations?page=2&pageSize=1');

    expect(response.body.data).toMatchObject({ page: 2, pageSize: 1, total: 2 });
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].title).toBe('الثاني');
  });

  it('marks a donation whose pickup deadline passed as expired and stops listing it', async () => {
    const overdue = seedListing({ pickupDeadline: inHours(-1) });

    const list = await request(app).get('/api/donations');
    const expired = await request(app).get('/api/donations?status=EXPIRED');

    expect(list.body.data.items).toEqual([]);
    expect(expired.body.data.items[0]).toMatchObject({ id: overdue.id, status: 'EXPIRED' });
  });

  it.each([
    ['category=PIZZA', 'query.category'],
    ['governorate=PARIS', 'query.governorate'],
    ['status=DELETED', 'query.status'],
    ['minQuantity=0', 'query.minQuantity'],
    ['pageSize=500', 'query.pageSize'],
  ])('rejects the invalid query %s', async (query, path) => {
    const response = await request(app).get(`/api/donations?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe(path);
  });
});

describe('GET /api/donations/:id', () => {
  it('returns the full donation without a session', async () => {
    const listing = seedListing({
      availableQuantity: 30,
      allergens: 'سمسم',
      preparedAt: new Date('2026-12-01T08:00:00.000Z'),
      storageConditions: 'محفوظة في البراد',
    });

    const response = await request(app).get(`/api/donations/${listing.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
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
      ingredients: 'أرز، خضار مشكلة، زيت نباتي',
      allergens: 'سمسم',
      preparedAt: '2026-12-01T08:00:00.000Z',
      storageConditions: 'محفوظة في البراد',
      pickupStartAt: null,
      pickupDeadline: listing.pickupDeadline.toISOString(),
      imageUrl: null,
      restaurant: {
        id: DONOR_ORG,
        name: 'مطعم الشام',
        type: 'RESTAURANT',
        governorate: 'DAMASCUS',
        district: 'الميدان',
      },
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });
  });

  it('keeps unknown food information as null instead of inventing it', async () => {
    const listing = seedListing();

    const response = await request(app).get(`/api/donations/${listing.id}`);

    expect(response.body.data).toMatchObject({
      allergens: null,
      preparedAt: null,
      storageConditions: null,
    });
  });

  it('shows a donation whose deadline passed as expired', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });

    const response = await request(app).get(`/api/donations/${listing.id}`);

    expect(response.body.data.status).toBe('EXPIRED');
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await request(app).get(`/api/donations/${UNKNOWN_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'DONATION_NOT_FOUND',
      message: 'التبرع غير موجود.',
    });
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await request(app).get('/api/donations/not-a-uuid');

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('params.id');
  });

  it('hides a donation of a suspended organization from the public and from other members', async () => {
    const listing = seedListing();
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const anonymous = await request(app).get(`/api/donations/${listing.id}`);
    const charity = await request(app).get(`/api/donations/${listing.id}`).set('Cookie', CHARITY);

    expect(anonymous.status).toBe(404);
    expect(charity.status).toBe(404);
    expect(charity.body.error.code).toBe('DONATION_NOT_FOUND');
  });

  it('still shows it to its owner and to an admin', async () => {
    const listing = seedListing();
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const owner = await request(app).get(`/api/donations/${listing.id}`).set('Cookie', DONOR);
    const admin = await request(app).get(`/api/donations/${listing.id}`).set('Cookie', ADMIN);

    expect(owner.status).toBe(200);
    expect(admin.status).toBe(200);
    expect(admin.body.data.id).toBe(listing.id);
  });

  it('ignores an unknown session cookie on this public route', async () => {
    const listing = seedListing();

    const response = await request(app)
      .get(`/api/donations/${listing.id}`)
      .set('Cookie', 'loqma_session=unknown-token');

    expect(response.status).toBe(200);
  });
});

describe('GET /api/donations/my', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/donations/my');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['a charity', CHARITY],
    ['an admin', ADMIN],
  ])('returns 403 to %s', async (_who, cookie) => {
    const response = await request(app).get('/api/donations/my').set('Cookie', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it("lists the caller's own donations in every status, newest first", async () => {
    const older = seedListing({
      title: 'الأقدم',
      status: 'CANCELLED',
      createdAt: new Date('2026-11-01T10:00:00.000Z'),
    });
    const newer = seedListing({ title: 'الأحدث' });
    seedListing({ organizationId: BAKER_ORG, title: 'لمخبز آخر' });

    const response = await request(app).get('/api/donations/my').set('Cookie', DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items).toEqual([
      expect.objectContaining({ id: newer.id, status: 'AVAILABLE' }),
      expect.objectContaining({ id: older.id, status: 'CANCELLED' }),
    ]);
  });

  it('filters by status', async () => {
    seedListing();
    const cancelled = seedListing({ status: 'CANCELLED' });

    const response = await request(app)
      .get('/api/donations/my?status=CANCELLED')
      .set('Cookie', DONOR);

    expect(response.body.data.items.map((item: { id: string }) => item.id)).toEqual([cancelled.id]);
  });

  it('works for an organization that is not approved yet', async () => {
    const response = await request(app).get('/api/donations/my').set('Cookie', PENDING_DONOR);

    expect(response.status).toBe(200);
    expect(response.body.data.items).toEqual([]);
  });
});

describe('POST /api/donations', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app)
      .post('/api/donations')
      .set('Origin', ORIGIN)
      .send(validBody());

    expect(response.status).toBe(401);
    expect(store.listings).toHaveLength(0);
  });

  it.each([
    ['a charity', CHARITY],
    ['an admin', ADMIN],
  ])('returns 403 to %s', async (_who, cookie) => {
    const response = await publish(validBody(), cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(store.listings).toHaveLength(0);
  });

  it.each(['PENDING', 'REJECTED', 'SUSPENDED'])(
    'refuses a donor whose organization is %s',
    async (status) => {
      setOrganizationStatus(DONOR_ORG, status);

      const response = await publish(validBody());

      expect(response.status).toBe(403);
      expect(response.body.error).toMatchObject({
        code: 'ORGANIZATION_NOT_APPROVED',
        message: 'لا يمكن تنفيذ هذا الإجراء قبل اعتماد حساب المنظمة.',
      });
      expect(store.listings).toHaveLength(0);
    },
  );

  it('publishes a donation for the approved donor with all its quantity available', async () => {
    const body = validBody();

    const response = await publish(body);

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual({
      id: expect.any(String),
      title: 'وجبات أرز وخضار',
      description: 'وجبات طازجة جاهزة للاستلام',
      category: 'PREPARED_MEALS',
      status: 'AVAILABLE',
      totalQuantity: 50,
      availableQuantity: 50,
      reservedQuantity: 0,
      quantityUnit: 'MEAL',
      servings: 45,
      ingredients: 'أرز، خضار مشكلة، زيت نباتي',
      allergens: 'لا يوجد',
      preparedAt: body.preparedAt,
      storageConditions: 'محفوظة في البراد',
      pickupStartAt: body.pickupStartAt,
      pickupDeadline: body.pickupDeadline,
      imageUrl: null,
      restaurant: expect.objectContaining({ id: DONOR_ORG, name: 'مطعم الشام' }),
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(store.listings).toHaveLength(1);
    expect(store.listings[0]?.organizationId).toBe(DONOR_ORG);
  });

  it('lets a bakery publish, and the donation appears in the public list', async () => {
    const created = await publish(
      { ...validBody(), category: 'BREAD', quantityUnit: 'BUNDLE' },
      BAKER,
    );

    const list = await request(app).get('/api/donations');

    expect(created.status).toBe(201);
    expect(list.body.data.items).toEqual([
      expect.objectContaining({
        id: created.body.data.id,
        restaurant: expect.objectContaining({ id: BAKER_ORG, type: 'BAKERY' }),
      }),
    ]);
  });

  it('stores optional information that was not given as unknown', async () => {
    const { title, category, totalQuantity, quantityUnit, servings, ingredients, pickupDeadline } =
      validBody();

    const response = await publish({
      title,
      category,
      totalQuantity,
      quantityUnit,
      servings,
      ingredients,
      pickupDeadline,
      allergens: '   ',
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      description: null,
      allergens: null,
      preparedAt: null,
      storageConditions: null,
      pickupStartAt: null,
    });
  });

  it('accepts a time with an offset and stores it in UTC', async () => {
    const deadline = inHours(5);
    const damascusTime = new Date(deadline.getTime() + 3 * HOUR_MS)
      .toISOString()
      .replace('Z', '+03:00');

    const response = await publish({ ...validBody(), pickupDeadline: damascusTime });

    expect(response.status).toBe(201);
    expect(response.body.data.pickupDeadline).toBe(deadline.toISOString());
  });

  it.each([
    ['a missing title', { title: undefined }, 'body.title'],
    ['an unknown category', { category: 'PIZZA' }, 'body.category'],
    ['a zero quantity', { totalQuantity: 0 }, 'body.totalQuantity'],
    ['a fractional quantity', { totalQuantity: 2.5 }, 'body.totalQuantity'],
    ['a quantity sent as text', { totalQuantity: '50' }, 'body.totalQuantity'],
    ['an unknown unit', { quantityUnit: 'TON' }, 'body.quantityUnit'],
    ['zero servings', { servings: 0 }, 'body.servings'],
    ['missing ingredients', { ingredients: '  ' }, 'body.ingredients'],
    ['a deadline that is not a date', { pickupDeadline: 'غداً' }, 'body.pickupDeadline'],
    [
      'a date without a time zone',
      { pickupDeadline: '2026-12-04T10:00:00' },
      'body.pickupDeadline',
    ],
    [
      'a deadline in the past',
      { pickupDeadline: inHours(-1).toISOString() },
      'body.pickupDeadline',
    ],
    [
      'a deadline more than 7 days ahead',
      { pickupDeadline: inHours(8 * 24).toISOString() },
      'body.pickupDeadline',
    ],
    [
      'a pickup start after the deadline',
      { pickupStartAt: inHours(6).toISOString() },
      'body.pickupStartAt',
    ],
    [
      'a preparation time in the future',
      { preparedAt: inHours(2).toISOString() },
      'body.preparedAt',
    ],
  ])('rejects %s', async (_case, change, path) => {
    const response = await publish({ ...validBody(), ...change });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((detail: { path: string }) => detail.path)).toContain(
      path,
    );
    expect(store.listings).toHaveLength(0);
  });

  it.each(['status', 'availableQuantity', 'organizationId', 'imageUrl'])(
    'rejects the field %s, which the donor does not control',
    async (field) => {
      const response = await publish({ ...validBody(), [field]: 'RESERVED' });

      expect(response.status).toBe(400);
      expect(store.listings).toHaveLength(0);
    },
  );
});

describe('PATCH /api/donations/:id', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .patch(`/api/donations/${listing.id}`)
      .set('Origin', ORIGIN)
      .send({ title: 'عنوان جديد' });

    expect(response.status).toBe(401);
    expect(stored(listing.id).title).toBe('وجبات أرز وخضار');
  });

  it('changes only the fields that were sent', async () => {
    const listing = seedListing({ allergens: 'سمسم', storageConditions: 'في البراد' });

    const response = await edit(listing.id, { title: '  وجبات أرز ودجاج  ' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: listing.id,
      title: 'وجبات أرز ودجاج',
      description: 'وجبات طازجة جاهزة للاستلام',
      allergens: 'سمسم',
      storageConditions: 'في البراد',
      totalQuantity: 50,
      availableQuantity: 50,
      status: 'AVAILABLE',
    });
    expect(stored(listing.id).pickupDeadline).toEqual(listing.pickupDeadline);
  });

  it('clears an optional field sent as null', async () => {
    const listing = seedListing({ allergens: 'سمسم', pickupStartAt: inHours(1) });

    const response = await edit(listing.id, { allergens: null, pickupStartAt: null });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ allergens: null, pickupStartAt: null });
  });

  it('does not let another donor edit it', async () => {
    const listing = seedListing();

    const response = await edit(listing.id, { title: 'عنوان جديد' }, BAKER);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(stored(listing.id).title).toBe('وجبات أرز وخضار');
  });

  it('returns 403 to a charity', async () => {
    const listing = seedListing();

    const response = await edit(listing.id, { title: 'عنوان جديد' }, CHARITY);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('refuses the owner while its organization is suspended', async () => {
    const listing = seedListing();
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const response = await edit(listing.id, { title: 'عنوان جديد' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORGANIZATION_NOT_APPROVED');
    expect(stored(listing.id).title).toBe('وجبات أرز وخضار');
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await edit(UNKNOWN_ID, { title: 'عنوان جديد' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });

  it('keeps the reserved quantity when the total changes', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 30 });

    const response = await edit(listing.id, { totalQuantity: 40 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      totalQuantity: 40,
      availableQuantity: 20,
      reservedQuantity: 20,
      status: 'AVAILABLE',
    });
  });

  it('refuses a total below the quantity already reserved', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 30 });

    const response = await edit(listing.id, { totalQuantity: 19, title: 'عنوان جديد' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'QUANTITY_BELOW_RESERVED',
      details: { reservedQuantity: 20 },
    });
    expect(stored(listing.id)).toMatchObject({
      title: 'وجبات أرز وخضار',
      totalQuantity: 50,
      availableQuantity: 30,
    });
  });

  it('becomes fully reserved when the total is lowered to the reserved quantity', async () => {
    const listing = seedListing({ totalQuantity: 50, availableQuantity: 30 });

    const response = await edit(listing.id, { totalQuantity: 20 });

    expect(response.body.data).toMatchObject({
      totalQuantity: 20,
      availableQuantity: 0,
      status: 'RESERVED',
    });
  });

  it('becomes available again when a fully reserved donation gets more quantity', async () => {
    const listing = seedListing({ status: 'RESERVED', totalQuantity: 20, availableQuantity: 0 });

    const response = await edit(listing.id, { totalQuantity: 35 });

    expect(response.body.data).toMatchObject({
      totalQuantity: 35,
      availableQuantity: 15,
      status: 'AVAILABLE',
    });
  });

  it.each(['COMPLETED', 'EXPIRED', 'CANCELLED'])(
    'refuses to edit a donation that is %s',
    async (status) => {
      const listing = seedListing({ status });

      const response = await edit(listing.id, { title: 'عنوان جديد' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INVALID_DONATION_STATUS');
      expect(stored(listing.id).title).toBe('وجبات أرز وخضار');
    },
  );

  it('refuses to edit a donation whose pickup deadline passed', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });

    const response = await edit(listing.id, { pickupDeadline: inHours(5).toISOString() });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_DONATION_STATUS');
    expect(stored(listing.id).status).toBe('EXPIRED');
  });

  it('checks a new pickup start against the deadline already stored', async () => {
    const listing = seedListing({ pickupDeadline: inHours(5) });

    const response = await edit(listing.id, { pickupStartAt: inHours(6).toISOString() });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([
      { path: 'body.pickupStartAt', message: 'بداية وقت الاستلام يجب أن تسبق آخر موعد للاستلام.' },
    ]);
    expect(stored(listing.id).pickupStartAt).toBeNull();
  });

  it('checks a new deadline against the pickup start already stored', async () => {
    const listing = seedListing({ pickupStartAt: inHours(3), pickupDeadline: inHours(5) });

    const response = await edit(listing.id, { pickupDeadline: inHours(2).toISOString() });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('body.pickupStartAt');
  });

  it.each([
    ['an empty body', {}],
    ['a status', { status: 'COMPLETED' }],
    ['an available quantity', { availableQuantity: 500 }],
    ['another organization', { organizationId: BAKER_ORG }],
    ['a required field cleared', { ingredients: null }],
    ['a zero quantity', { totalQuantity: 0 }],
    ['a deadline in the past', { pickupDeadline: inHours(-1).toISOString() }],
  ])('rejects %s', async (_case, body) => {
    const listing = seedListing();
    const before = structuredClone(listing);

    const response = await edit(listing.id, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(stored(listing.id)).toEqual(before);
  });
});

describe('PATCH /api/donations/:id/cancel', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .patch(`/api/donations/${listing.id}/cancel`)
      .set('Origin', ORIGIN);

    expect(response.status).toBe(401);
    expect(stored(listing.id).status).toBe('AVAILABLE');
  });

  it('cancels an open donation and removes it from the public list', async () => {
    const listing = seedListing();

    const response = await cancel(listing.id);
    const list = await request(app).get('/api/donations');

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: listing.id, status: 'CANCELLED' });
    expect(list.body.data.items).toEqual([]);
  });

  it('cancels a fully reserved donation', async () => {
    const listing = seedListing({ status: 'RESERVED', availableQuantity: 0 });

    const response = await cancel(listing.id);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('CANCELLED');
  });

  it('lets the owner cancel even while its organization is suspended', async () => {
    const listing = seedListing();
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const response = await cancel(listing.id);

    expect(response.status).toBe(200);
    expect(stored(listing.id).status).toBe('CANCELLED');
  });

  it.each([
    ['another donor', BAKER],
    ['a charity', CHARITY],
    ['an admin', ADMIN],
  ])('does not let %s cancel it', async (_who, cookie) => {
    const listing = seedListing();

    const response = await cancel(listing.id, cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(stored(listing.id).status).toBe('AVAILABLE');
  });

  it.each(['COMPLETED', 'EXPIRED', 'CANCELLED'])(
    'refuses to cancel a donation that is %s',
    async (status) => {
      const listing = seedListing({ status });

      const response = await cancel(listing.id);

      expect(response.status).toBe(409);
      expect(response.body.error).toMatchObject({
        code: 'INVALID_DONATION_STATUS',
        message: 'لا يمكن تنفيذ هذا الإجراء على الحالة الحالية للتبرع. حدّث الصفحة وحاول مجدداً.',
      });
      expect(stored(listing.id).status).toBe(status);
    },
  );

  it('refuses to cancel a donation whose pickup deadline passed', async () => {
    const listing = seedListing({ pickupDeadline: inHours(-1) });

    const response = await cancel(listing.id);

    expect(response.status).toBe(409);
    expect(stored(listing.id).status).toBe('EXPIRED');
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await cancel(UNKNOWN_ID);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });
});

// ── Photo ─────────────────────────────────────────────────────────────────────────────────

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Smallest byte sequences the API recognizes as each format, padded to `size` bytes. */
function fakeImage(format: 'jpeg' | 'png' | 'webp', size = 64): Buffer {
  const headers = {
    jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    png: Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      Buffer.from('IHDR', 'latin1'),
    ]),
    webp: Buffer.concat([
      Buffer.from('RIFF', 'latin1'),
      Buffer.from([0x38, 0x00, 0x00, 0x00]),
      Buffer.from('WEBPVP8 ', 'latin1'),
    ]),
  };
  const header = headers[format];
  return Buffer.concat([header, Buffer.alloc(size - header.length, 7)]);
}

function upload(id: string, file: Buffer | string, contentType = 'image/jpeg', cookie = DONOR) {
  return request(app)
    .put(`/api/donations/${id}/image`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .set('Content-Type', contentType)
    .send(file);
}

function removeImage(id: string, cookie = DONOR) {
  return request(app)
    .delete(`/api/donations/${id}/image`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie);
}

describe('PUT /api/donations/:id/image', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();

    const response = await request(app)
      .put(`/api/donations/${listing.id}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(fakeImage('jpeg'));

    expect(response.status).toBe(401);
    expect(store.images).toHaveLength(0);
  });

  it('stores the photo and returns the donation with its image path', async () => {
    const listing = seedListing();
    const file = fakeImage('jpeg', 500);

    const response = await upload(listing.id, file);
    const list = await request(app).get('/api/donations');

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(listing.id);
    expect(response.body.data.imageUrl).toMatch(
      new RegExp(`^/api/donations/${listing.id}/image\\?v=\\d+$`),
    );
    expect(list.body.data.items[0].imageUrl).toBe(response.body.data.imageUrl);
    expect(store.images).toHaveLength(1);
    expect(Buffer.from(store.images[0]?.data ?? []).equals(file)).toBe(true);
  });

  it.each([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
  ] as const)('accepts a %s file', async (format, mimeType) => {
    const listing = seedListing();

    const response = await upload(listing.id, fakeImage(format), mimeType);

    expect(response.status).toBe(200);
    expect(store.images[0]?.mimeType).toBe(mimeType);
  });

  it('stores the type found in the file, not the one the client declared', async () => {
    const listing = seedListing();

    const response = await upload(listing.id, fakeImage('png'), 'image/jpeg');

    expect(response.status).toBe(200);
    expect(store.images[0]?.mimeType).toBe('image/png');
  });

  it('replaces the previous photo', async () => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));
    const replacement = fakeImage('webp', 200);

    const response = await upload(listing.id, replacement, 'image/webp');

    expect(response.status).toBe(200);
    expect(store.images).toHaveLength(1);
    expect(store.images[0]?.mimeType).toBe('image/webp');
    expect(Buffer.from(store.images[0]?.data ?? []).equals(replacement)).toBe(true);
  });

  it.each([
    ['a text file named as an image', Buffer.from('this is not an image at all'), 'image/png'],
    ['a GIF', Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(40, 1)]), 'image/gif'],
    [
      'an SVG',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
      'image/svg+xml',
    ],
    ['a truncated file', Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg'],
    ['an empty body', Buffer.alloc(0), 'image/jpeg'],
  ])('rejects %s', async (_case, file, contentType) => {
    const listing = seedListing();

    const response = await upload(listing.id, file, contentType);

    expect(response.status).toBe(415);
    expect(response.body.error).toMatchObject({
      code: 'UNSUPPORTED_IMAGE_TYPE',
      message: 'الملف ليس صورة صالحة. الصيغ المقبولة: JPEG أو PNG أو WebP.',
    });
    expect(store.images).toHaveLength(0);
  });

  it('rejects a JSON body', async () => {
    const listing = seedListing();

    const response = await request(app)
      .put(`/api/donations/${listing.id}/image`)
      .set('Origin', ORIGIN)
      .set('Cookie', DONOR)
      .send({ image: 'data:image/png;base64,AAAA' });

    expect(response.status).toBe(415);
    expect(store.images).toHaveLength(0);
  });

  it('accepts a photo of exactly 2 MB', async () => {
    const listing = seedListing();

    const response = await upload(listing.id, fakeImage('jpeg', MAX_IMAGE_BYTES));

    expect(response.status).toBe(200);
    expect(store.images[0]?.data.byteLength).toBe(MAX_IMAGE_BYTES);
  });

  it('rejects a photo larger than 2 MB', async () => {
    const listing = seedListing();

    const response = await upload(listing.id, fakeImage('jpeg', MAX_IMAGE_BYTES + 1));

    expect(response.status).toBe(413);
    expect(response.body.error).toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'حجم الصورة يجب ألا يتجاوز 2 ميغابايت.',
    });
    expect(store.images).toHaveLength(0);
  });

  it.each([
    ['another donor', BAKER],
    ['a charity', CHARITY],
    ['an admin', ADMIN],
  ])('does not let %s upload it', async (_who, cookie) => {
    const listing = seedListing();

    const response = await upload(listing.id, fakeImage('jpeg'), 'image/jpeg', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(store.images).toHaveLength(0);
  });

  it('refuses the owner while its organization is suspended', async () => {
    const listing = seedListing();
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const response = await upload(listing.id, fakeImage('jpeg'));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORGANIZATION_NOT_APPROVED');
    expect(store.images).toHaveLength(0);
  });

  it.each(['COMPLETED', 'EXPIRED', 'CANCELLED'])(
    'refuses a photo for a donation that is %s',
    async (status) => {
      const listing = seedListing({ status });

      const response = await upload(listing.id, fakeImage('jpeg'));

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INVALID_DONATION_STATUS');
      expect(store.images).toHaveLength(0);
    },
  );

  it('returns 404 for a donation that does not exist', async () => {
    const response = await upload(UNKNOWN_ID, fakeImage('jpeg'));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await upload('not-a-uuid', fakeImage('jpeg'));

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('params.id');
  });
});

describe('GET /api/donations/:id/image', () => {
  it('serves the photo to anyone, with its real type and safe headers', async () => {
    const listing = seedListing();
    const file = fakeImage('png', 300);
    await upload(listing.id, file, 'image/png');

    const response = await request(app).get(`/api/donations/${listing.id}/image?v=123`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/png');
    expect(response.headers['content-length']).toBe('300');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-disposition']).toBe('inline');
    // The frontend is another origin: without this header the browser blocks <img src>.
    expect(response.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(response.headers['cache-control']).toBe('private, max-age=3600');
    expect(Buffer.isBuffer(response.body) && response.body.equals(file)).toBe(true);
  });

  it('returns 404 when the donation has no photo', async () => {
    const listing = seedListing();

    const response = await request(app).get(`/api/donations/${listing.id}/image`);

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'IMAGE_NOT_FOUND',
      message: 'لا توجد صورة لهذا التبرع.',
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await request(app).get(`/api/donations/${UNKNOWN_ID}/image`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });

  it('hides the photo of a suspended organization from everyone but its owner and admins', async () => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');
    const path = `/api/donations/${listing.id}/image`;

    const anonymous = await request(app).get(path);
    const charity = await request(app).get(path).set('Cookie', CHARITY);
    const owner = await request(app).get(path).set('Cookie', DONOR);
    const admin = await request(app).get(path).set('Cookie', ADMIN);

    expect(anonymous.status).toBe(404);
    expect(anonymous.body.error.code).toBe('DONATION_NOT_FOUND');
    expect(charity.status).toBe(404);
    expect(owner.status).toBe(200);
    expect(admin.status).toBe(200);
  });
});

describe('DELETE /api/donations/:id/image', () => {
  it('returns 401 without a session', async () => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));

    const response = await request(app)
      .delete(`/api/donations/${listing.id}/image`)
      .set('Origin', ORIGIN);

    expect(response.status).toBe(401);
    expect(store.images).toHaveLength(1);
  });

  it('removes the photo', async () => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));

    const response = await removeImage(listing.id);
    const detail = await request(app).get(`/api/donations/${listing.id}`);
    const image = await request(app).get(`/api/donations/${listing.id}/image`);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(detail.body.data.imageUrl).toBeNull();
    expect(image.status).toBe(404);
  });

  it('lets the owner remove it after the donation closed or the organization was suspended', async () => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));
    stored(listing.id).status = 'CANCELLED';
    setOrganizationStatus(DONOR_ORG, 'SUSPENDED');

    const response = await removeImage(listing.id);

    expect(response.status).toBe(204);
    expect(store.images).toHaveLength(0);
  });

  it.each([
    ['another donor', BAKER],
    ['a charity', CHARITY],
    ['an admin', ADMIN],
  ])('does not let %s remove it', async (_who, cookie) => {
    const listing = seedListing();
    await upload(listing.id, fakeImage('jpeg'));

    const response = await removeImage(listing.id, cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(store.images).toHaveLength(1);
  });

  it('returns 404 when there is no photo to remove', async () => {
    const listing = seedListing();

    const response = await removeImage(listing.id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('IMAGE_NOT_FOUND');
  });

  it('returns 404 for a donation that does not exist', async () => {
    const response = await removeImage(UNKNOWN_ID);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  });
});
