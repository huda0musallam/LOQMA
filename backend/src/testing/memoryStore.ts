// In-memory stand-ins for the repositories, shared by the API tests of the features that work
// on the same data (donations, photos, reservations, reports). Tests never touch a real database; this
// module keeps the database behaviours the services rely on: filters and ordering, conditional
// updates, and transactions that leave nothing behind when they fail.
//
// Test-only: excluded from the production build (tsconfig.build.json).

import { vi } from 'vitest';

/** 09:00 in Syria, so the midnight that ends the pickup day is 15 hours away: `inHours(15)`. */
export const TEST_NOW = new Date('2026-12-03T09:00:00+03:00');

/**
 * Stops the clock at TEST_NOW. A donation must be collected by midnight (Syria time) of the day
 * it is offered, so a test that publishes or edits one would otherwise depend on the hour it
 * runs at. Call it at the top of the test file: `it.each` tables are built before any hook runs.
 */
export function freezeClock(): void {
  vi.useFakeTimers({ toFake: ['Date'], now: TEST_NOW });
}

export interface StoredOrganization {
  id: string;
  name: string;
  type: string;
  status: string;
  phone: string | null;
  governorate: string | null;
  district: string | null;
  neighborhood: string | null;
  address: string | null;
  buildingDetails: string | null;
  profileCompletedAt: Date | null;
}

export interface StoredListing {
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

export interface StoredImage {
  listingId: string;
  mimeType: string;
  data: Uint8Array;
  updatedAt: Date;
}

export interface StoredReservation {
  id: string;
  listingId: string;
  /** The charity that reserved. */
  organizationId: string;
  status: string;
  quantity: number;
  receivedQuantity: number | null;
  notes: string | null;
  createdById: string;
  pickedUpAt: Date | null;
  pickedUpById: string | null;
  completedAt: Date | null;
  completedById: string | null;
  cancelledAt: Date | null;
  cancelledById: string | null;
  expiredAt: Date | null;
  createdAt: Date;
}

export interface StoredReport {
  id: string;
  reporterOrganizationId: string;
  reporterId: string;
  /** Who the report is about. */
  reportedOrganizationId: string;
  listingId: string;
  reservationId: string | null;
  reason: string;
  description: string;
  status: string;
  resolutionNote: string | null;
  resolvedAt: Date | null;
  resolvedById: string | null;
  createdAt: Date;
}

/** The audit record of an admin's removal of a listing. */
export interface StoredRemoval {
  listingId: string;
  adminId: string;
  organizationId: string;
  reason: string;
  createdAt: Date;
}

/** A transaction of the fake: it remembers which listing rows it locked. */
export interface FakeTx {
  lockedListings: Set<string>;
}

export const ORIGIN = 'http://localhost:3000';
export const DONOR_ORG = 'a1111111-1111-4111-8111-111111111111';
export const BAKER_ORG = 'b2222222-2222-4222-8222-222222222222';
export const PENDING_ORG = 'c3333333-3333-4333-8333-333333333333';
export const CHARITY_ORG = 'd4444444-4444-4444-8444-444444444444';
export const OTHER_CHARITY_ORG = 'f6666666-6666-4666-8666-666666666666';
/** Registered but not completed: a donor without an establishment type, and a charity. */
export const NEW_DONOR_ORG = '17777777-7777-4777-8777-777777777777';
export const NEW_CHARITY_ORG = '28888888-8888-4888-8888-888888888888';
export const UNKNOWN_ID = '2f3c1b6e-8a47-4d0e-9c55-7e1b2a3c4d5e';
export const DONOR_USER = 'a1111111-0000-4000-8000-000000000001';
export const CHARITY_USER = 'd4444444-0000-4000-8000-000000000004';
export const ADMIN_USER = 'e5555555-0000-4000-8000-000000000005';
export const HOUR_MS = 60 * 60 * 1000;

/** Session token → who is signed in. Sessions themselves are covered by auth.test.ts. */
const SESSIONS: Record<string, { userId: string; role: string; organizationId: string | null }> = {
  'donor-token': {
    userId: 'a1111111-0000-4000-8000-000000000001',
    role: 'RESTAURANT',
    organizationId: DONOR_ORG,
  },
  'baker-token': {
    userId: 'b2222222-0000-4000-8000-000000000002',
    role: 'BAKERY',
    organizationId: BAKER_ORG,
  },
  'pending-token': {
    userId: 'c3333333-0000-4000-8000-000000000003',
    role: 'RESTAURANT',
    organizationId: PENDING_ORG,
  },
  'charity-token': {
    userId: 'd4444444-0000-4000-8000-000000000004',
    role: 'CHARITY',
    organizationId: CHARITY_ORG,
  },
  'other-charity-token': {
    userId: 'f6666666-0000-4000-8000-000000000006',
    role: 'CHARITY',
    organizationId: OTHER_CHARITY_ORG,
  },
  'new-donor-token': {
    userId: '17777777-0000-4000-8000-000000000007',
    role: 'DONOR',
    organizationId: NEW_DONOR_ORG,
  },
  'new-charity-token': {
    userId: '28888888-0000-4000-8000-000000000008',
    role: 'CHARITY',
    organizationId: NEW_CHARITY_ORG,
  },
  'admin-token': {
    userId: 'e5555555-0000-4000-8000-000000000005',
    role: 'ADMIN',
    organizationId: null,
  },
};

export const DONOR = 'loqma_session=donor-token';
export const BAKER = 'loqma_session=baker-token';
export const PENDING_DONOR = 'loqma_session=pending-token';
export const CHARITY = 'loqma_session=charity-token';
export const OTHER_CHARITY = 'loqma_session=other-charity-token';
export const NEW_DONOR = 'loqma_session=new-donor-token';
export const NEW_CHARITY = 'loqma_session=new-charity-token';
export const ADMIN = 'loqma_session=admin-token';

export const store = {
  organizations: [] as StoredOrganization[],
  listings: [] as StoredListing[],
  images: [] as StoredImage[],
  reservations: [] as StoredReservation[],
  reports: [] as StoredReport[],
  removals: [] as StoredRemoval[],
};

function organization(
  id: string,
  name: string,
  type: string,
  status: string,
  governorate: string,
  district: string,
): StoredOrganization {
  return {
    id,
    name,
    type,
    status,
    phone: '+963944123456',
    governorate,
    district,
    neighborhood: null,
    address: 'شارع الزاهرة، قرب الجامع',
    buildingDetails: null,
    profileCompletedAt: new Date('2026-11-20T10:00:00.000Z'),
  };
}

/** An organization as registration leaves it: a name and an account type, nothing else. */
function newOrganization(id: string, name: string, type: string): StoredOrganization {
  return {
    id,
    name,
    type,
    status: 'PENDING',
    phone: null,
    governorate: null,
    district: null,
    neighborhood: null,
    address: null,
    buildingDetails: null,
    profileCompletedAt: null,
  };
}

/**
 * Call in beforeEach: two approved donors, a pending one, two approved charities, and two
 * accounts whose profile is not completed.
 */
export function resetStore(): void {
  store.organizations = [
    organization(DONOR_ORG, 'مطعم الشام', 'RESTAURANT', 'APPROVED', 'DAMASCUS', 'الميدان'),
    organization(BAKER_ORG, 'مخبز حلب', 'BAKERY', 'APPROVED', 'ALEPPO', 'العزيزية'),
    organization(PENDING_ORG, 'مطعم جديد', 'RESTAURANT', 'PENDING', 'HOMS', 'الوعر'),
    organization(CHARITY_ORG, 'جمعية الخير', 'CHARITY', 'APPROVED', 'DAMASCUS', 'المزة'),
    organization(OTHER_CHARITY_ORG, 'جمعية البركة', 'CHARITY', 'APPROVED', 'HOMS', 'الحمراء'),
    newOrganization(NEW_DONOR_ORG, 'متبرع جديد', 'DONOR'),
    newOrganization(NEW_CHARITY_ORG, 'جمعية جديدة', 'CHARITY'),
  ];
  store.listings = [];
  store.images = [];
  store.reservations = [];
  store.reports = [];
  store.removals = [];
}

export function inHours(hours: number): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

export function seedListing(overrides: Partial<StoredListing> = {}): StoredListing {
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
export function stored(id: string): StoredListing {
  const listing = store.listings.find((candidate) => candidate.id === id);
  if (!listing) throw new Error('Listing not in the store.');
  return listing;
}

/**
 * Adds a reservation and, like the real flow, takes its quantity out of the listing while the
 * reservation still holds it (RESERVED, PICKED_UP or COMPLETED).
 */
export function seedReservation(
  listing: StoredListing,
  overrides: Partial<Omit<StoredReservation, 'listingId'>> = {},
): StoredReservation {
  const reservation: StoredReservation = {
    id: crypto.randomUUID(),
    listingId: listing.id,
    organizationId: CHARITY_ORG,
    status: 'RESERVED',
    quantity: 10,
    receivedQuantity: null,
    notes: null,
    createdById: CHARITY_USER,
    pickedUpAt: null,
    pickedUpById: null,
    completedAt: null,
    completedById: null,
    cancelledAt: null,
    cancelledById: null,
    expiredAt: null,
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
    ...overrides,
  };
  if (['RESERVED', 'PICKED_UP', 'COMPLETED'].includes(reservation.status)) {
    const current = stored(listing.id);
    current.availableQuantity -= reservation.quantity;
    if (current.availableQuantity === 0 && current.status === 'AVAILABLE') {
      current.status = 'RESERVED';
    }
  }
  store.reservations.push(reservation);
  return reservation;
}

/** The reservation as the store holds it now. */
export function storedReservation(id: string): StoredReservation {
  const reservation = store.reservations.find((candidate) => candidate.id === id);
  if (!reservation) throw new Error('Reservation not in the store.');
  return reservation;
}

export function setOrganizationStatus(id: string, status: string): void {
  const found = store.organizations.find((candidate) => candidate.id === id);
  if (!found) throw new Error('Organization not in the store.');
  found.status = status;
}

function organizationOf(listing: StoredListing): StoredOrganization {
  const found = store.organizations.find(({ id }) => id === listing.organizationId);
  if (!found) throw new Error('Test listing without an organization.');
  return found;
}

/**
 * The rule the fake enforces on behalf of the database: quantities and reservation statuses
 * only change while the transaction holds the listing's row lock. Without the lock two
 * simultaneous requests could both use the same remaining quantity.
 */
function requireLock(tx: FakeTx, listingId: string): void {
  if (!tx.lockedListings?.has(listingId)) {
    throw new Error('Test store: the listing was changed without locking its row first.');
  }
}

/** Like the real queries: whether a listing has a photo and when it changed, never its bytes. */
function imageOf(listingId: string): { updatedAt: Date } | null {
  const image = store.images.find((candidate) => candidate.listingId === listingId);
  return image ? { updatedAt: image.updatedAt } : null;
}

/** Like the real list query: the summary columns and the public part of the organization. */
function toSummaryRow(listing: StoredListing) {
  const { id, name, type, governorate, district } = organizationOf(listing);
  return {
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
    image: imageOf(listing.id),
    organization: { id, name, type, governorate, district },
  };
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

export const listingsRepositoryFake = {
  findOverdueIds: async (now: Date, limit: number, listingId?: string) =>
    store.listings
      .filter(
        (listing) =>
          ['AVAILABLE', 'RESERVED'].includes(listing.status) &&
          listing.pickupDeadline <= now &&
          (!listingId || listing.id === listingId),
      )
      .sort((a, b) => a.pickupDeadline.getTime() - b.pickupDeadline.getTime())
      .slice(0, limit)
      .map((listing) => listing.id),

  search: async (filters: SearchFilters) => {
    const matching = store.listings
      .filter((listing) => {
        const donor = organizationOf(listing);
        return (
          donor.status === 'APPROVED' &&
          listing.status === filters.status &&
          (!filters.category || listing.category === filters.category) &&
          (!filters.governorate || donor.governorate === filters.governorate) &&
          (!filters.district || (donor.district ?? '').includes(filters.district)) &&
          (filters.minQuantity === undefined || listing.availableQuantity >= filters.minQuantity) &&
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

  /** Every listing, of every organization and in every status, newest first. */
  listForAdmin: async (filters: {
    status?: string;
    organizationId?: string;
    search?: string;
    skip: number;
    take: number;
  }) => {
    const matching = store.listings
      .filter(
        (listing) =>
          (!filters.status || listing.status === filters.status) &&
          (!filters.organizationId || listing.organizationId === filters.organizationId) &&
          (!filters.search ||
            listing.title.includes(filters.search) ||
            (listing.description ?? '').includes(filters.search)),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      items: matching.slice(filters.skip, filters.skip + filters.take).map((listing) => {
        const row = toSummaryRow(listing);
        // Like the real query: the admin list also selects the status of the organization.
        const organization = { ...row.organization, status: organizationOf(listing).status };
        return { ...row, organization };
      }),
      total: matching.length,
    };
  },

  findDetail: async (id: string) => {
    const listing = store.listings.find((candidate) => candidate.id === id);
    if (!listing) return null;
    const donor = organizationOf(listing);
    // Like the real query: every column of the listing except the foreign key.
    const { organizationId, ...columns } = listing;
    void organizationId;
    return {
      ...columns,
      image: imageOf(id),
      organization: {
        id: donor.id,
        name: donor.name,
        type: donor.type,
        status: donor.status,
        governorate: donor.governorate,
        district: donor.district,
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

  lockForUpdate: async (tx: FakeTx, id: string) => {
    const listing = store.listings.find((candidate) => candidate.id === id);
    if (!listing) return null;
    tx.lockedListings.add(id);
    return {
      id,
      organization: { status: organizationOf(listing).status },
      organizationId: listing.organizationId,
      status: listing.status,
      totalQuantity: listing.totalQuantity,
      availableQuantity: listing.availableQuantity,
      pickupStartAt: listing.pickupStartAt,
      pickupDeadline: listing.pickupDeadline,
      preparedAt: listing.preparedAt,
    };
  },

  update: async (tx: FakeTx, id: string, data: Partial<StoredListing>) => {
    requireLock(tx, id);
    Object.assign(stored(id), data, { updatedAt: new Date() });
  },

  recordRemoval: async (tx: FakeTx, removal: Omit<StoredRemoval, 'createdAt'>) => {
    requireLock(tx, removal.listingId);
    store.removals.push({ ...removal, createdAt: new Date() });
  },

  findRemoval: async (listingId: string) => {
    const removal = store.removals.find((candidate) => candidate.listingId === listingId);
    return removal ? { reason: removal.reason, createdAt: removal.createdAt } : null;
  },
};

/** Stands in for the PostgreSQL image store: one photo per listing, replaced on save. */
export const imageStoreFake = {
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
};

let transactions: Promise<unknown> = Promise.resolve();

/**
 * Like a database transaction: when `fn` throws, every change it made is undone. Transactions
 * run one after the other, which is how the real ones behave on one listing once they hold its
 * row lock; requireLock() checks that they do take it.
 */
export function runInTransactionFake<T>(fn: (tx: FakeTx) => Promise<T>): Promise<T> {
  const run = transactions.then(async () => {
    const before = structuredClone(store);
    try {
      return await fn({ lockedListings: new Set() });
    } catch (error) {
      Object.assign(store, before);
      throw error;
    }
  });
  transactions = run.catch(() => undefined);
  return run;
}

/** The organization is read from the store on every request, as the real session lookup does. */
export async function resolveSessionFake(token: string | undefined) {
  const session = token ? SESSIONS[token] : undefined;
  if (!session) return null;
  const organization = store.organizations.find(({ id }) => id === session.organizationId) ?? null;
  return {
    sessionId: `${token}-session`,
    user: {
      id: session.userId,
      fullName: 'مستخدم تجريبي',
      email: `${token}@example.com`,
      role: session.role,
      accountType: organization ? (organization.type === 'CHARITY' ? 'CHARITY' : 'DONOR') : null,
      profileCompleted: organization ? organization.profileCompletedAt !== null : true,
      organization,
    },
  };
}

/** Like the real detail query: the reservation with its donation, donor and charity. */
function toReservationRow(reservation: StoredReservation) {
  const listing = stored(reservation.listingId);
  const donor = organizationOf(listing);
  const charity = store.organizations.find(({ id }) => id === reservation.organizationId);
  if (!charity) throw new Error('Test reservation without a charity.');
  return {
    id: reservation.id,
    status: reservation.status,
    quantity: reservation.quantity,
    receivedQuantity: reservation.receivedQuantity,
    notes: reservation.notes,
    createdAt: reservation.createdAt,
    pickedUpAt: reservation.pickedUpAt,
    completedAt: reservation.completedAt,
    cancelledAt: reservation.cancelledAt,
    expiredAt: reservation.expiredAt,
    listing: {
      id: listing.id,
      title: listing.title,
      category: listing.category,
      status: listing.status,
      quantityUnit: listing.quantityUnit,
      pickupStartAt: listing.pickupStartAt,
      pickupDeadline: listing.pickupDeadline,
      image: imageOf(listing.id),
      organization: {
        id: donor.id,
        name: donor.name,
        type: donor.type,
        phone: donor.phone,
        governorate: donor.governorate,
        district: donor.district,
        neighborhood: donor.neighborhood,
        address: donor.address,
        buildingDetails: donor.buildingDetails,
      },
    },
    organization: {
      id: charity.id,
      name: charity.name,
      phone: charity.phone,
      governorate: charity.governorate,
      district: charity.district,
    },
  };
}

export const reservationsRepositoryFake = {
  create: async (
    tx: FakeTx,
    data: {
      listingId: string;
      organizationId: string;
      createdById: string;
      quantity: number;
      notes: string | null;
    },
  ) => {
    requireLock(tx, data.listingId);
    const reservation: StoredReservation = {
      ...data,
      id: crypto.randomUUID(),
      status: 'RESERVED',
      receivedQuantity: null,
      pickedUpAt: null,
      pickedUpById: null,
      completedAt: null,
      completedById: null,
      cancelledAt: null,
      cancelledById: null,
      expiredAt: null,
      createdAt: new Date(),
    };
    store.reservations.push(reservation);
    return { id: reservation.id };
  },

  findDetail: async (id: string) => {
    const reservation = store.reservations.find((candidate) => candidate.id === id);
    return reservation ? toReservationRow(reservation) : null;
  },

  findParties: async (id: string) => {
    const reservation = store.reservations.find((candidate) => candidate.id === id);
    if (!reservation) return null;
    return {
      listingId: reservation.listingId,
      organizationId: reservation.organizationId,
      quantity: reservation.quantity,
      listing: { organizationId: stored(reservation.listingId).organizationId },
    };
  },

  list: async (filters: {
    charityOrganizationId?: string;
    donorOrganizationId?: string;
    partyOrganizationId?: string;
    status?: string;
    listingId?: string;
    skip: number;
    take: number;
  }) => {
    const matching = store.reservations
      .filter(
        (reservation) =>
          (!filters.partyOrganizationId ||
            reservation.organizationId === filters.partyOrganizationId ||
            stored(reservation.listingId).organizationId === filters.partyOrganizationId) &&
          (!filters.charityOrganizationId ||
            reservation.organizationId === filters.charityOrganizationId) &&
          (!filters.donorOrganizationId ||
            stored(reservation.listingId).organizationId === filters.donorOrganizationId) &&
          (!filters.status || reservation.status === filters.status) &&
          (!filters.listingId || reservation.listingId === filters.listingId),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      items: matching.slice(filters.skip, filters.skip + filters.take).map(toReservationRow),
      total: matching.length,
    };
  },

  /** Conditional update: only while the reservation still has the status `from`. */
  transition: async (tx: FakeTx, id: string, from: string, changes: Partial<StoredReservation>) => {
    const reservation = store.reservations.find(
      (candidate) => candidate.id === id && candidate.status === from,
    );
    if (!reservation) return 0;
    requireLock(tx, reservation.listingId);
    Object.assign(reservation, changes);
    return 1;
  },

  /** Closes every RESERVED reservation of a listing; returns the quantity they held. */
  releaseReserved: async (tx: FakeTx, listingId: string, changes: Partial<StoredReservation>) => {
    requireLock(tx, listingId);
    let released = 0;
    for (const reservation of store.reservations) {
      if (reservation.listingId !== listingId || reservation.status !== 'RESERVED') continue;
      released += reservation.quantity;
      Object.assign(reservation, changes);
    }
    return released;
  },

  countByStatus: async (_tx: FakeTx, listingId: string) => {
    const counts: Record<string, number> = {};
    for (const reservation of store.reservations) {
      if (reservation.listingId !== listingId) continue;
      counts[reservation.status] = (counts[reservation.status] ?? 0) + 1;
    }
    return counts;
  },
};

// ── Impact ─────────────────────────────────────────────────────────────────────────────────

export const impactRepositoryFake = {
  /**
   * Like the real query: the receipts confirmed in [from, to), added up per unit of their
   * donation. Only COMPLETED reservations have a received quantity.
   */
  receivedBetween: async (from: Date, to: Date) => {
    const totals = new Map<
      string,
      { quantityUnit: string; quantity: number; reservations: number }
    >();
    for (const reservation of store.reservations) {
      const { completedAt } = reservation;
      if (reservation.status !== 'COMPLETED' || !completedAt) continue;
      if (completedAt < from || completedAt >= to) continue;

      const { quantityUnit } = stored(reservation.listingId);
      const total = totals.get(quantityUnit) ?? { quantityUnit, quantity: 0, reservations: 0 };
      total.quantity += reservation.receivedQuantity ?? 0;
      total.reservations += 1;
      totals.set(quantityUnit, total);
    }
    return [...totals.values()];
  },
};

// ── Reports ────────────────────────────────────────────────────────────────────────────────

function organizationById(id: string): StoredOrganization {
  const found = store.organizations.find((candidate) => candidate.id === id);
  if (!found) throw new Error('Test report without its organization.');
  return found;
}

/** A report as the store holds it now. */
export function storedReport(id: string): StoredReport {
  const report = store.reports.find((candidate) => candidate.id === id);
  if (!report) throw new Error('Report not in the store.');
  return report;
}

/** An open report by the first charity about a donation; about the donor unless overridden. */
export function seedReport(
  listing: StoredListing,
  overrides: Partial<Omit<StoredReport, 'listingId'>> = {},
): StoredReport {
  const report: StoredReport = {
    id: crypto.randomUUID(),
    reporterOrganizationId: CHARITY_ORG,
    reporterId: CHARITY_USER,
    reportedOrganizationId: listing.organizationId,
    listingId: listing.id,
    reservationId: null,
    reason: 'UNSAFE_FOOD',
    description: 'رائحة الطعام غير طبيعية عند الاستلام.',
    status: 'OPEN',
    resolutionNote: null,
    resolvedAt: null,
    resolvedById: null,
    createdAt: new Date('2026-12-02T12:00:00.000Z'),
    ...overrides,
  };
  store.reports.push(report);
  return report;
}

/** Like the reporter's query: the report, its donation and the name of whom it is about. */
function toReportRow(report: StoredReport) {
  const reported = organizationById(report.reportedOrganizationId);
  const listing = stored(report.listingId);
  return {
    id: report.id,
    reason: report.reason,
    description: report.description,
    status: report.status,
    reservationId: report.reservationId,
    resolutionNote: report.resolutionNote,
    resolvedAt: report.resolvedAt,
    createdAt: report.createdAt,
    listing: { id: listing.id, title: listing.title },
    reportedOrganization: { id: reported.id, name: reported.name, type: reported.type },
  };
}

/** Like the admin's query: also both organizations' contact, the writer and the reservation. */
function toAdminReportRow(report: StoredReport) {
  const reported = organizationById(report.reportedOrganizationId);
  const reporter = organizationById(report.reporterOrganizationId);
  const reservation = report.reservationId ? storedReservation(report.reservationId) : null;
  return {
    ...toReportRow(report),
    reportedOrganization: {
      id: reported.id,
      name: reported.name,
      type: reported.type,
      status: reported.status,
      phone: reported.phone,
    },
    reporterOrganization: {
      id: reporter.id,
      name: reporter.name,
      type: reporter.type,
      phone: reporter.phone,
    },
    reporter: { id: report.reporterId, fullName: 'مستخدم تجريبي' },
    reservation: reservation
      ? {
          id: reservation.id,
          status: reservation.status,
          quantity: reservation.quantity,
          receivedQuantity: reservation.receivedQuantity,
        }
      : null,
    resolvedBy: report.resolvedById ? { id: report.resolvedById, fullName: 'مدير المنصة' } : null,
  };
}

function newestFirst(a: StoredReport, b: StoredReport): number {
  return b.createdAt.getTime() - a.createdAt.getTime();
}

export const reportsRepositoryFake = {
  create: async (
    data: Pick<
      StoredReport,
      | 'reporterOrganizationId'
      | 'reporterId'
      | 'reportedOrganizationId'
      | 'listingId'
      | 'reservationId'
      | 'reason'
      | 'description'
    >,
  ) => {
    const report: StoredReport = {
      ...data,
      id: crypto.randomUUID(),
      status: 'OPEN',
      resolutionNote: null,
      resolvedAt: null,
      resolvedById: null,
      createdAt: new Date(),
    };
    store.reports.push(report);
    return { id: report.id };
  },

  /** Open reports of one organization about exactly this target. */
  countOpen: async (target: {
    reporterOrganizationId: string;
    listingId: string;
    reservationId: string | null;
  }) =>
    store.reports.filter(
      (report) =>
        report.status === 'OPEN' &&
        report.reporterOrganizationId === target.reporterOrganizationId &&
        report.listingId === target.listingId &&
        report.reservationId === target.reservationId,
    ).length,

  findForReporter: async (id: string, organizationId: string) => {
    const report = store.reports.find(
      (candidate) => candidate.id === id && candidate.reporterOrganizationId === organizationId,
    );
    return report ? toReportRow(report) : null;
  },

  listForReporter: async (filters: {
    organizationId: string;
    status?: string;
    skip: number;
    take: number;
  }) => {
    const matching = store.reports
      .filter(
        (report) =>
          report.reporterOrganizationId === filters.organizationId &&
          (!filters.status || report.status === filters.status),
      )
      .sort(newestFirst);
    return {
      items: matching.slice(filters.skip, filters.skip + filters.take).map(toReportRow),
      total: matching.length,
    };
  },

  findForAdmin: async (id: string) => {
    const report = store.reports.find((candidate) => candidate.id === id);
    return report ? toAdminReportRow(report) : null;
  },

  listForAdmin: async (filters: {
    status?: string;
    reason?: string;
    reportedOrganizationId?: string;
    skip: number;
    take: number;
  }) => {
    const matching = store.reports
      .filter(
        (report) =>
          (!filters.status || report.status === filters.status) &&
          (!filters.reason || report.reason === filters.reason) &&
          (!filters.reportedOrganizationId ||
            report.reportedOrganizationId === filters.reportedOrganizationId),
      )
      .sort(newestFirst);
    return {
      items: matching.slice(filters.skip, filters.skip + filters.take).map(toAdminReportRow),
      total: matching.length,
    };
  },

  /** Conditional update: only while the report is still OPEN. */
  decide: async (
    id: string,
    decision: Pick<StoredReport, 'status' | 'resolutionNote' | 'resolvedAt' | 'resolvedById'>,
  ) => {
    const report = store.reports.find(
      (candidate) => candidate.id === id && candidate.status === 'OPEN',
    );
    if (!report) return 0;
    Object.assign(report, decision);
    return 1;
  },
};
