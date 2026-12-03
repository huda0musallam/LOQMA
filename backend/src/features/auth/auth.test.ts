import { createHash } from 'node:crypto';
import request, { type Response } from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { adminAccountSchema } from './auth.schemas.js';
import { createAdmin } from './auth.service.js';
import { hashPassword, verifyPassword } from './password.js';

interface StoredOrganization {
  id: string;
  type: string;
  name: string;
  status: string;
  phone: string;
  governorate: string;
  district: string;
  neighborhood: string | null;
  address: string;
  buildingDetails: string | null;
}

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: 'MEMBER' | 'ADMIN';
  organization: StoredOrganization | null;
}

interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: Date;
}

// Tests never touch a real database: the repository is replaced by this in-memory store, which
// keeps the one database rule the service relies on (unique emails, reported as Prisma's P2002).
const store = vi.hoisted(() => ({
  users: [] as StoredUser[],
  sessions: [] as StoredSession[],
}));

vi.mock('./auth.repository.js', () => ({
  authRepository: {
    findUserByEmail: async (email: string) =>
      store.users.find((user) => user.email === email) ?? null,
    createMemberWithOrganization: async (input: {
      email: string;
      passwordHash: string;
      fullName: string;
      organization: Omit<StoredOrganization, 'id' | 'status'>;
    }) => {
      if (store.users.some((user) => user.email === input.email)) {
        throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      }
      const user: StoredUser = {
        id: crypto.randomUUID(),
        email: input.email,
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: 'MEMBER',
        organization: { id: crypto.randomUUID(), status: 'PENDING', ...input.organization },
      };
      store.users.push(user);
      return user;
    },
    createAdmin: async (input: { email: string; passwordHash: string; fullName: string }) => {
      if (store.users.some((user) => user.email === input.email)) {
        throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      }
      const user: StoredUser = {
        id: crypto.randomUUID(),
        ...input,
        role: 'ADMIN',
        organization: null,
      };
      store.users.push(user);
      return user;
    },
    createSession: async (session: Omit<StoredSession, 'id'>) => {
      store.sessions.push({ id: crypto.randomUUID(), ...session });
    },
    findSessionByTokenHash: async (tokenHash: string) => {
      const session = store.sessions.find((candidate) => candidate.tokenHash === tokenHash);
      const user = session && store.users.find((candidate) => candidate.id === session.userId);
      return session && user ? { id: session.id, expiresAt: session.expiresAt, user } : null;
    },
    deleteSessionByTokenHash: async (tokenHash: string) => {
      store.sessions = store.sessions.filter((session) => session.tokenHash !== tokenHash);
    },
    deleteExpiredSessions: async (userId: string, now: Date) => {
      store.sessions = store.sessions.filter(
        (session) => session.userId !== userId || session.expiresAt > now,
      );
    },
  },
}));

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'Password123';
const COOKIE_NAME = 'loqma_session';

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

const registration = {
  fullName: 'سلمى الأحمد',
  organizationName: 'مطعم الشام',
  email: 'owner@example.com',
  password: PASSWORD,
  phone: '0944 123 456',
  role: 'RESTAURANT',
  governorate: 'DAMASCUS',
  district: 'الميدان',
  address: 'شارع الزاهرة، قرب الجامع',
};

const expectedUser = {
  id: expect.any(String),
  fullName: 'سلمى الأحمد',
  email: 'owner@example.com',
  role: 'RESTAURANT',
  organization: {
    id: expect.any(String),
    name: 'مطعم الشام',
    status: 'PENDING',
    phone: '+963944123456',
    governorate: 'DAMASCUS',
    district: 'الميدان',
    neighborhood: null,
    address: 'شارع الزاهرة، قرب الجامع',
    buildingDetails: null,
  },
};

let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(() => {
  store.users = [];
  store.sessions = [];
});

/** Puts an existing account in the store without going through the API. */
function seedUser(): StoredUser {
  const user: StoredUser = {
    id: crypto.randomUUID(),
    email: 'owner@example.com',
    passwordHash,
    fullName: 'سلمى الأحمد',
    role: 'MEMBER',
    organization: {
      id: crypto.randomUUID(),
      type: 'RESTAURANT',
      name: 'مطعم الشام',
      status: 'PENDING',
      phone: '+963944123456',
      governorate: 'DAMASCUS',
      district: 'الميدان',
      neighborhood: null,
      address: 'شارع الزاهرة، قرب الجامع',
      buildingDetails: null,
    },
  };
  store.users.push(user);
  return user;
}

/** The Set-Cookie line for the session cookie, or undefined when the response sets none. */
function sessionSetCookie(response: Response): string | undefined {
  const lines: string[] = response.get('Set-Cookie') ?? [];
  return lines.find((line) => line.startsWith(`${COOKIE_NAME}=`));
}

/** `loqma_session=<token>` as a browser would send it back. */
function sessionCookie(response: Response): string {
  const line = sessionSetCookie(response);
  if (!line) throw new Error('The response did not set a session cookie.');
  return line.split(';')[0] ?? '';
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Signs in through the API and returns the session cookie. */
async function signIn(): Promise<string> {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: 'owner@example.com', password: PASSWORD });
  return sessionCookie(response);
}

// The route-level rate limiters are shared by every request in this file: keep it below
// 10 registration and 20 login requests. The limits themselves are tested in
// auth.rateLimit.test.ts.

describe('POST /api/auth/register', () => {
  it('creates the user with a pending organization and returns it without secrets', async () => {
    const response = await request(app).post('/api/auth/register').send(registration);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: expectedUser });
    expect(JSON.stringify(response.body)).not.toMatch(/Password123|scrypt|passwordHash/);
  });

  it('signs the user in with an HttpOnly cookie and stores only hashes', async () => {
    const response = await request(app).post('/api/auth/register').send(registration);

    const setCookie = sessionSetCookie(response);
    expect(setCookie).toMatch(/; HttpOnly/);
    expect(setCookie).toMatch(/; SameSite=Lax/);
    expect(setCookie).toMatch(/; Path=\//);
    expect(setCookie).toMatch(/; Expires=/);
    expect(setCookie).not.toMatch(/; Secure/);

    const token = sessionCookie(response).slice(COOKIE_NAME.length + 1);
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0]?.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(store.sessions)).not.toContain(token);

    const storedHash = store.users[0]?.passwordHash ?? '';
    expect(storedHash).not.toContain(PASSWORD);
    expect(await verifyPassword(PASSWORD, storedHash)).toBe(true);
  });

  it('stores the email trimmed and lower-cased', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registration, email: '  Owner@Example.COM ' });

    expect(response.status).toBe(201);
    expect(response.body.data.email).toBe('owner@example.com');
  });

  it('rejects an email that is already registered', async () => {
    seedUser();

    const response = await request(app).post('/api/auth/register').send(registration);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'البريد الإلكتروني مستخدم مسبقاً.',
    });
    expect(sessionSetCookie(response)).toBeUndefined();
    expect(store.users).toHaveLength(1);
  });

  it('reports every invalid field with its body path', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...registration,
        email: 'not-an-email',
        password: 'short',
        phone: '12345',
        governorate: 'دمشق',
        address: 'قصير',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const paths = (response.body.error.details as { path: string }[]).map((issue) => issue.path);
    expect(paths.sort()).toEqual([
      'body.address',
      'body.email',
      'body.governorate',
      'body.password',
      'body.phone',
    ]);
    expect(store.users).toHaveLength(0);
  });

  it('does not allow registering as an admin', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registration, role: 'ADMIN' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'body.role', message: 'نوع الحساب غير صالح.' },
    ]);
    expect(store.users).toHaveLength(0);
  });

  it('rejects fields that are not part of the registration form', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registration, status: 'APPROVED' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(store.users).toHaveLength(0);
  });
});

describe('POST /api/auth/login', () => {
  it('returns the user and sets the session cookie', async () => {
    seedUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: expectedUser });
    expect(sessionSetCookie(response)).toMatch(/; HttpOnly/);
    expect(store.sessions).toHaveLength(1);
  });

  it('accepts the email in any letter case', async () => {
    seedUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'OWNER@Example.com', password: PASSWORD });

    expect(response.status).toBe(200);
  });

  it('gives the same generic error for a wrong password and an unknown email', async () => {
    seedUser();

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: 'WrongPassword1' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.code).toBe(wrongPassword.body.error.code);
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);
    expect(sessionSetCookie(wrongPassword)).toBeUndefined();
    expect(sessionSetCookie(unknownEmail)).toBeUndefined();
    expect(store.sessions).toHaveLength(0);
  });

  it('removes the expired sessions of the user who signs in', async () => {
    const user = seedUser();
    store.sessions.push({
      id: crypto.randomUUID(),
      tokenHash: sha256('old-token'),
      userId: user.id,
      expiresAt: new Date(Date.now() - 1000),
    });

    await signIn();

    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0]?.tokenHash).not.toBe(sha256('old-token'));
  });

  it('marks the cookie Secure in production', async () => {
    seedUser();
    const productionApp = createApp({ CORS_ORIGINS: [ORIGIN] });
    productionApp.set('env', 'production');

    const response = await request(productionApp)
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: PASSWORD });

    expect(sessionSetCookie(response)).toMatch(/; Secure/);
  });

  it('requires an email and a password', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@example.com' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'body.password', message: 'كلمة المرور مطلوبة.' },
    ]);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the signed-in user and forbids caching', async () => {
    seedUser();
    const cookie = await signIn();

    const response = await request(app).get('/api/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: expectedUser });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns 401 without a session cookie', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'UNAUTHENTICATED',
      message: 'يجب تسجيل الدخول للمتابعة.',
    });
  });

  it('returns 401 for a token that matches no session', async () => {
    seedUser();

    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${COOKIE_NAME}=forged-token`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 401 once the session has expired', async () => {
    seedUser();
    const cookie = await signIn();
    const session = store.sessions[0];
    if (!session) throw new Error('Expected signIn() to create a session.');
    session.expiresAt = new Date(Date.now() - 1000);

    const response = await request(app).get('/api/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the session and clears the cookie', async () => {
    seedUser();
    const cookie = await signIn();

    const response = await request(app)
      .post('/api/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie);

    expect(response.status).toBe(204);
    expect(store.sessions).toHaveLength(0);
    expect(sessionSetCookie(response)).toMatch(/^loqma_session=;.*Expires=Thu, 01 Jan 1970/);

    const afterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(afterLogout.status).toBe(401);
  });

  it('succeeds when there is no session', async () => {
    const response = await request(app).post('/api/auth/logout');

    expect(response.status).toBe(204);
  });

  it('is rejected from another origin and leaves the session intact', async () => {
    seedUser();
    const cookie = await signIn();

    const response = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example')
      .set('Cookie', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_REJECTED');
    expect(store.sessions).toHaveLength(1);
  });
});

describe('createAdmin', () => {
  const admin = {
    email: 'admin@example.com',
    fullName: 'مدير المنصة',
    password: 'AdminPassword123',
  };

  it('creates an administrator with no organization who can sign in', async () => {
    await createAdmin(admin);

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: expect.any(String),
      fullName: 'مدير المنصة',
      email: 'admin@example.com',
      role: 'ADMIN',
      organization: null,
    });
    expect(store.users[0]?.passwordHash).not.toContain(admin.password);
  });

  it('refuses an email that is already registered', async () => {
    seedUser();

    await expect(createAdmin({ ...admin, email: 'owner@example.com' })).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_ALREADY_EXISTS',
    });
    expect(store.users).toHaveLength(1);
    expect(store.users[0]?.role).toBe('MEMBER');
  });
});

describe('adminAccountSchema', () => {
  it('accepts a valid account and lower-cases the email', () => {
    const result = adminAccountSchema.parse({
      email: 'Admin@Example.com',
      fullName: 'مدير المنصة',
      password: 'AdminPassword123',
    });

    expect(result.email).toBe('admin@example.com');
  });

  it('requires a longer password than a regular account', () => {
    const result = adminAccountSchema.safeParse({
      email: 'admin@example.com',
      fullName: 'مدير المنصة',
      password: 'Password123',
    });

    expect(result.success).toBe(false);
  });
});
