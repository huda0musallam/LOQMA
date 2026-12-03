import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';

interface StoredOrganization {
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
  createdAt: Date;
  users: { id: string; fullName: string; email: string }[];
}

interface StoredAction {
  id: string;
  type: string;
  adminId: string;
  organizationId: string;
  listingId?: string | null;
  reason: string | null;
  createdAt: Date;
}

// Tests never touch a real database. The store below stands in for the organizations
// repository and keeps the two database behaviours the service relies on: the status only
// changes when it still has the expected value, and a failed transaction leaves nothing behind.
const store = vi.hoisted(() => ({
  organizations: [] as StoredOrganization[],
  actions: [] as StoredAction[],
  /** When set, findStatus() reports this instead of the real status (a concurrent change). */
  staleStatus: null as string | null,
  /** The organization of the member behind the owner session. */
  owner: null as StoredOrganization | null,
  admin: {
    id: '7b0c3f0e-5a52-4b7c-9a43-0d6c2f1a9e01',
    fullName: 'مدير المنصة',
    email: 'admin@example.com',
    role: 'ADMIN' as const,
    organization: null,
  },
}));

vi.mock('./organizations.repository.js', () => ({
  organizationsRepository: {
    list: async ({ status, skip, take }: { status?: string; skip: number; take: number }) => {
      const matching = store.organizations
        .filter((organization) => !status || organization.status === status)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      // Like the real query, the list selects the summary columns only.
      const items = matching.slice(skip, skip + take).map((organization) => ({
        id: organization.id,
        name: organization.name,
        type: organization.type,
        status: organization.status,
        profileCompletedAt: organization.profileCompletedAt,
        phone: organization.phone,
        governorate: organization.governorate,
        district: organization.district,
        createdAt: organization.createdAt,
      }));
      return { items, total: matching.length };
    },
    findDetail: async (id: string) => {
      const organization = store.organizations.find((candidate) => candidate.id === id);
      if (!organization) return null;
      const adminActions = store.actions
        .filter((action) => action.organizationId === id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(({ id: actionId, type, reason, listingId, createdAt }) => ({
          id: actionId,
          type,
          reason,
          listingId: listingId ?? null,
          createdAt,
          admin: { id: store.admin.id, fullName: store.admin.fullName },
        }));
      return { ...organization, adminActions };
    },
    findStatus: async (id: string) => {
      const organization = store.organizations.find((candidate) => candidate.id === id);
      return organization
        ? {
            status: store.staleStatus ?? organization.status,
            profileCompletedAt: organization.profileCompletedAt,
          }
        : null;
    },
    changeStatus: async (_tx: unknown, id: string, from: string, to: string) => {
      const organization = store.organizations.find(
        (candidate) => candidate.id === id && candidate.status === from,
      );
      if (!organization) return 0;
      organization.status = to;
      return 1;
    },
    recordAction: async (_tx: unknown, action: Omit<StoredAction, 'id' | 'createdAt'>) => {
      store.actions.push({ id: crypto.randomUUID(), createdAt: new Date(), ...action });
    },
    findLastAction: async (organizationId: string, types: string[]) => {
      const [last] = store.actions
        .filter((action) => action.organizationId === organizationId)
        .filter((action) => types.includes(action.type))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return last ? { type: last.type, reason: last.reason, createdAt: last.createdAt } : null;
    },
  },
}));

vi.mock('../../db/prisma.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../db/prisma.js')>()),
  runInTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const before = structuredClone({ organizations: store.organizations, actions: store.actions });
    try {
      return await fn({});
    } catch (error) {
      store.organizations = before.organizations;
      store.actions = before.actions;
      throw error;
    }
  },
}));

// Sessions are covered by auth.test.ts; here two fixed tokens stand for an admin and a member.
vi.mock('../auth/auth.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/auth.service.js')>()),
  resolveSession: async (token: string | undefined) => {
    if (token === 'admin-token') return { sessionId: 'admin-session', user: store.admin };
    if (token === 'member-token') {
      return {
        sessionId: 'member-session',
        user: {
          id: crypto.randomUUID(),
          fullName: 'عضو جمعية',
          email: 'member@example.com',
          role: 'CHARITY',
          organization: { id: crypto.randomUUID(), name: 'جمعية', status: 'APPROVED' },
        },
      };
    }
    if (token === 'owner-token' && store.owner) {
      const { id, name, type, status } = store.owner;
      return {
        sessionId: 'owner-session',
        user: {
          id: crypto.randomUUID(),
          fullName: 'سلمى الأحمد',
          email: 'owner@example.com',
          role: type,
          organization: { id, name, status },
        },
      };
    }
    return null;
  },
}));

const ORIGIN = 'http://localhost:3000';
const ADMIN_COOKIE = 'loqma_session=admin-token';
const MEMBER_COOKIE = 'loqma_session=member-token';
/** The member of `store.owner`. */
const OWNER_COOKIE = 'loqma_session=owner-token';
const UNKNOWN_ID = '2f3c1b6e-8a47-4d0e-9c55-7e1b2a3c4d5e';

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

function seedOrganization(overrides: Partial<StoredOrganization> = {}): StoredOrganization {
  const organization: StoredOrganization = {
    id: crypto.randomUUID(),
    name: 'مطعم الشام',
    type: 'RESTAURANT',
    status: 'PENDING',
    phone: '+963944123456',
    governorate: 'DAMASCUS',
    district: 'الميدان',
    neighborhood: null,
    address: 'شارع الزاهرة، قرب الجامع',
    buildingDetails: null,
    profileCompletedAt: new Date('2026-12-01T10:30:00.000Z'),
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    users: [{ id: crypto.randomUUID(), fullName: 'سلمى الأحمد', email: 'owner@example.com' }],
    ...overrides,
  };
  store.organizations.push(organization);
  return organization;
}

/** An organization as registration leaves it: the member has not completed the profile. */
function seedIncomplete(): StoredOrganization {
  return seedOrganization({
    type: 'DONOR',
    phone: null,
    governorate: null,
    district: null,
    address: null,
    profileCompletedAt: null,
  });
}

function decide(id: string, body: object, cookie = ADMIN_COOKIE) {
  return request(app)
    .patch(`/api/admin/organizations/${id}/status`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .send(body);
}

beforeEach(() => {
  store.organizations = [];
  store.actions = [];
  store.staleStatus = null;
  store.owner = null;
});

describe('access to /api/admin/organizations', () => {
  it('returns 401 without a session', async () => {
    const response = await request(app).get('/api/admin/organizations');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 403 to a signed-in user who is not an admin', async () => {
    seedOrganization();

    const response = await request(app)
      .get('/api/admin/organizations')
      .set('Cookie', MEMBER_COOKIE);

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'FORBIDDEN',
      message: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.',
    });
  });

  it('does not let a non-admin change a status', async () => {
    const organization = seedOrganization();

    const response = await decide(organization.id, { status: 'APPROVED' }, MEMBER_COOKIE);

    expect(response.status).toBe(403);
    expect(organization.status).toBe('PENDING');
    expect(store.actions).toHaveLength(0);
  });
});

describe('GET /api/admin/organizations', () => {
  it('lists organizations newest first with pagination data', async () => {
    const older = seedOrganization({ name: 'الأقدم', createdAt: new Date('2026-11-01T10:00:00Z') });
    const newer = seedOrganization({ name: 'الأحدث', createdAt: new Date('2026-12-02T10:00:00Z') });

    const response = await request(app).get('/api/admin/organizations').set('Cookie', ADMIN_COOKIE);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(response.body.data.items).toEqual([
      {
        id: newer.id,
        name: 'الأحدث',
        type: 'RESTAURANT',
        status: 'PENDING',
        profileCompleted: true,
        phone: '+963944123456',
        governorate: 'DAMASCUS',
        district: 'الميدان',
        createdAt: '2026-12-02T10:00:00.000Z',
      },
      expect.objectContaining({ id: older.id, name: 'الأقدم' }),
    ]);
  });

  it('shows an organization whose profile is not completed, without details', async () => {
    const organization = seedIncomplete();

    const response = await request(app).get('/api/admin/organizations').set('Cookie', ADMIN_COOKIE);

    expect(response.body.data.items).toEqual([
      {
        id: organization.id,
        name: 'مطعم الشام',
        type: 'DONOR',
        status: 'PENDING',
        profileCompleted: false,
        phone: null,
        governorate: null,
        district: null,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
  });

  it('filters by status', async () => {
    seedOrganization({ status: 'APPROVED' });
    const pending = seedOrganization();

    const response = await request(app)
      .get('/api/admin/organizations?status=PENDING')
      .set('Cookie', ADMIN_COOKIE);

    expect(response.body.data.total).toBe(1);
    expect(response.body.data.items[0].id).toBe(pending.id);
  });

  it('returns the requested page', async () => {
    seedOrganization({ name: 'الأقدم', createdAt: new Date('2026-11-01T10:00:00Z') });
    seedOrganization({ name: 'الأحدث', createdAt: new Date('2026-12-02T10:00:00Z') });

    const response = await request(app)
      .get('/api/admin/organizations?page=2&pageSize=1')
      .set('Cookie', ADMIN_COOKIE);

    expect(response.body.data).toMatchObject({ page: 2, pageSize: 1, total: 2 });
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].name).toBe('الأقدم');
  });

  it('rejects an unknown status filter', async () => {
    const response = await request(app)
      .get('/api/admin/organizations?status=DELETED')
      .set('Cookie', ADMIN_COOKIE);

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('query.status');
  });
});

describe('GET /api/admin/organizations/:id', () => {
  it('returns the organization with its users and review history', async () => {
    const organization = seedOrganization({ status: 'REJECTED' });
    store.actions.push({
      id: crypto.randomUUID(),
      type: 'ORGANIZATION_REJECTED',
      adminId: store.admin.id,
      organizationId: organization.id,
      reason: 'البيانات غير مكتملة.',
      createdAt: new Date('2026-12-02T09:00:00.000Z'),
    });

    const response = await request(app)
      .get(`/api/admin/organizations/${organization.id}`)
      .set('Cookie', ADMIN_COOKIE);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: organization.id,
      name: 'مطعم الشام',
      type: 'RESTAURANT',
      status: 'REJECTED',
      profileCompleted: true,
      phone: '+963944123456',
      governorate: 'DAMASCUS',
      district: 'الميدان',
      neighborhood: null,
      address: 'شارع الزاهرة، قرب الجامع',
      buildingDetails: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      users: [{ id: expect.any(String), fullName: 'سلمى الأحمد', email: 'owner@example.com' }],
      history: [
        {
          id: expect.any(String),
          type: 'ORGANIZATION_REJECTED',
          reason: 'البيانات غير مكتملة.',
          donationId: null,
          createdAt: '2026-12-02T09:00:00.000Z',
          admin: { id: store.admin.id, fullName: 'مدير المنصة' },
        },
      ],
    });
  });

  it('shows a donation an admin removed in the history, with its id', async () => {
    const organization = seedOrganization({ status: 'APPROVED' });
    const donationId = 'c0ffee00-1111-4222-8333-444455556666';
    store.actions.push({
      id: crypto.randomUUID(),
      type: 'DONATION_REMOVED',
      adminId: store.admin.id,
      organizationId: organization.id,
      listingId: donationId,
      reason: 'وصف مضلل للطعام.',
      createdAt: new Date('2026-12-02T11:00:00.000Z'),
    });

    const response = await request(app)
      .get(`/api/admin/organizations/${organization.id}`)
      .set('Cookie', ADMIN_COOKIE);

    expect(response.body.data.history).toEqual([
      {
        id: expect.any(String),
        type: 'DONATION_REMOVED',
        reason: 'وصف مضلل للطعام.',
        donationId,
        createdAt: '2026-12-02T11:00:00.000Z',
        admin: { id: store.admin.id, fullName: 'مدير المنصة' },
      },
    ]);
    expect(response.body.data.history[0]).not.toHaveProperty('listingId');
  });

  it('returns 404 for an organization that does not exist', async () => {
    const response = await request(app)
      .get(`/api/admin/organizations/${UNKNOWN_ID}`)
      .set('Cookie', ADMIN_COOKIE);

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'المنظمة غير موجودة.',
    });
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await request(app)
      .get('/api/admin/organizations/not-a-uuid')
      .set('Cookie', ADMIN_COOKIE);

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('params.id');
  });
});

describe('PATCH /api/admin/organizations/:id/status', () => {
  it('approves a pending organization and records who decided', async () => {
    const organization = seedOrganization();

    const response = await decide(organization.id, { status: 'APPROVED' });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('APPROVED');
    expect(response.body.data.history).toEqual([
      expect.objectContaining({ type: 'ORGANIZATION_APPROVED', reason: null }),
    ]);
    expect(store.actions).toEqual([
      expect.objectContaining({
        type: 'ORGANIZATION_APPROVED',
        adminId: store.admin.id,
        organizationId: organization.id,
        reason: null,
      }),
    ]);
  });

  it('refuses to approve an organization whose profile is not completed', async () => {
    const organization = seedIncomplete();

    const response = await decide(organization.id, { status: 'APPROVED' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'PROFILE_INCOMPLETE',
      message: 'لا يمكن اعتماد منظمة لم تستكمل بياناتها بعد.',
    });
    expect(organization.status).toBe('PENDING');
    expect(store.actions).toHaveLength(0);
  });

  it('can still reject an organization whose profile is not completed', async () => {
    const organization = seedIncomplete();

    const response = await decide(organization.id, {
      status: 'REJECTED',
      reason: 'حساب غير حقيقي.',
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'REJECTED',
      profileCompleted: false,
      address: null,
    });
  });

  it('rejects a pending organization with a reason', async () => {
    const organization = seedOrganization();

    const response = await decide(organization.id, {
      status: 'REJECTED',
      reason: '  البيانات غير مكتملة.  ',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('REJECTED');
    expect(store.actions[0]).toMatchObject({
      type: 'ORGANIZATION_REJECTED',
      reason: 'البيانات غير مكتملة.',
    });
  });

  it.each(['REJECTED', 'SUSPENDED'])('requires a reason to set %s', async (status) => {
    const organization = seedOrganization({
      status: status === 'SUSPENDED' ? 'APPROVED' : 'PENDING',
    });

    const response = await decide(organization.id, { status });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'body.reason', message: 'سبب القرار مطلوب عند الرفض أو التعليق.' },
    ]);
    expect(store.actions).toHaveLength(0);
  });

  it('suspends an approved organization and reinstates it later', async () => {
    const organization = seedOrganization({ status: 'APPROVED' });

    const suspended = await decide(organization.id, {
      status: 'SUSPENDED',
      reason: 'بلاغات متكررة عن الطعام.',
    });
    const reinstated = await decide(organization.id, { status: 'APPROVED' });

    expect(suspended.body.data.status).toBe('SUSPENDED');
    expect(reinstated.body.data.status).toBe('APPROVED');
    expect(store.actions.map((action) => action.type)).toEqual([
      'ORGANIZATION_SUSPENDED',
      'ORGANIZATION_APPROVED',
    ]);
  });

  it.each([
    ['PENDING', 'SUSPENDED'],
    ['APPROVED', 'APPROVED'],
    ['APPROVED', 'REJECTED'],
    ['SUSPENDED', 'REJECTED'],
  ])('refuses to move an organization from %s to %s', async (from, to) => {
    const organization = seedOrganization({ status: from });

    const response = await decide(organization.id, { status: to, reason: 'سبب واضح للقرار.' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_ORGANIZATION_STATUS');
    expect(organization.status).toBe(from);
    expect(store.actions).toHaveLength(0);
  });

  it('does not accept PENDING as a decision', async () => {
    const organization = seedOrganization({ status: 'REJECTED' });

    const response = await decide(organization.id, { status: 'PENDING' });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('body.status');
  });

  it('records nothing when the status changed after it was read', async () => {
    const organization = seedOrganization({ status: 'REJECTED' });
    store.staleStatus = 'PENDING';

    const response = await decide(organization.id, {
      status: 'REJECTED',
      reason: 'سبب واضح للقرار.',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INVALID_ORGANIZATION_STATUS');
    expect(store.organizations[0]?.status).toBe('REJECTED');
    expect(store.actions).toHaveLength(0);
  });

  it('returns 404 for an organization that does not exist', async () => {
    const response = await decide(UNKNOWN_ID, { status: 'APPROVED' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('rejects fields other than the decision', async () => {
    const organization = seedOrganization();

    const response = await decide(organization.id, { status: 'APPROVED', name: 'اسم جديد' });

    expect(response.status).toBe(400);
    expect(organization.name).toBe('مطعم الشام');
    expect(organization.status).toBe('PENDING');
  });
});

describe('GET /api/organizations/my/review', () => {
  function review(cookie?: string) {
    const pending = request(app).get('/api/organizations/my/review');
    return cookie ? pending.set('Cookie', cookie) : pending;
  }

  function seedAction(
    action: Pick<StoredAction, 'type' | 'organizationId' | 'createdAt'> & {
      reason?: string;
      listingId?: string;
    },
  ): void {
    store.actions.push({
      id: crypto.randomUUID(),
      adminId: store.admin.id,
      reason: null,
      ...action,
    });
  }

  it('returns 401 without a session', async () => {
    const response = await review();

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('is not for administrators, who have no organization', async () => {
    const response = await review(ADMIN_COOKIE);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('shows an organization that nobody has reviewed yet', async () => {
    store.owner = seedOrganization();

    const response = await review(OWNER_COOKIE);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ data: { status: 'PENDING', lastDecision: null } });
  });

  it('can be read before the profile is completed', async () => {
    store.owner = seedIncomplete();

    const response = await review(OWNER_COOKIE);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ status: 'PENDING', lastDecision: null });
  });

  it('tells a rejected organization why, and nothing about the admin', async () => {
    store.owner = seedOrganization();
    await decide(store.owner.id, { status: 'REJECTED', reason: 'العنوان غير واضح.' });

    const response = await review(OWNER_COOKIE);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        status: 'REJECTED',
        lastDecision: {
          status: 'REJECTED',
          reason: 'العنوان غير واضح.',
          decidedAt: expect.any(String),
        },
      },
    });
  });

  it('shows the last decision only', async () => {
    store.owner = seedOrganization({ status: 'SUSPENDED' });
    seedAction({
      type: 'ORGANIZATION_APPROVED',
      organizationId: store.owner.id,
      createdAt: new Date('2026-12-01T12:00:00.000Z'),
    });
    seedAction({
      type: 'ORGANIZATION_SUSPENDED',
      organizationId: store.owner.id,
      reason: 'بلاغ مؤكد عن طعام غير صالح.',
      createdAt: new Date('2026-12-02T09:00:00.000Z'),
    });

    const response = await review(OWNER_COOKIE);

    expect(response.body.data).toEqual({
      status: 'SUSPENDED',
      lastDecision: {
        status: 'SUSPENDED',
        reason: 'بلاغ مؤكد عن طعام غير صالح.',
        decidedAt: '2026-12-02T09:00:00.000Z',
      },
    });
  });

  it('keeps showing the rejection after the profile was sent again', async () => {
    store.owner = seedOrganization({ status: 'PENDING' });
    seedAction({
      type: 'ORGANIZATION_REJECTED',
      organizationId: store.owner.id,
      reason: 'رقم الهاتف لا يجيب.',
      createdAt: new Date('2026-12-02T09:00:00.000Z'),
    });

    const response = await review(OWNER_COOKIE);

    expect(response.body.data).toMatchObject({
      status: 'PENDING',
      lastDecision: { status: 'REJECTED', reason: 'رقم الهاتف لا يجيب.' },
    });
  });

  it('is about the review, not about a donation an admin removed', async () => {
    store.owner = seedOrganization({ status: 'APPROVED' });
    seedAction({
      type: 'ORGANIZATION_APPROVED',
      organizationId: store.owner.id,
      createdAt: new Date('2026-12-01T12:00:00.000Z'),
    });
    seedAction({
      type: 'DONATION_REMOVED',
      organizationId: store.owner.id,
      listingId: crypto.randomUUID(),
      reason: 'الوصف لا يطابق الطعام.',
      createdAt: new Date('2026-12-02T09:00:00.000Z'),
    });

    const response = await review(OWNER_COOKIE);

    expect(response.body.data).toEqual({
      status: 'APPROVED',
      lastDecision: { status: 'APPROVED', reason: null, decidedAt: '2026-12-01T12:00:00.000Z' },
    });
  });

  it('never shows the decision about another organization', async () => {
    store.owner = seedOrganization();
    const other = seedOrganization({ name: 'مطعم آخر' });
    await decide(other.id, { status: 'REJECTED', reason: 'العنوان غير واضح.' });

    const response = await review(OWNER_COOKIE);

    expect(response.body.data).toEqual({ status: 'PENDING', lastDecision: null });
  });
});
