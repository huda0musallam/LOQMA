import { isUniqueViolation } from '../../db/prisma.js';
import { HttpError } from '../../lib/http.js';
import { authRepository, type UserRecord } from './auth.repository.js';
import type { AdminAccountInput, LoginInput, RegisterInput } from './auth.schemas.js';
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_TTL_MS,
  type IssuedSession,
} from './auth.session.js';
import { hashPassword, verifyPassword } from './password.js';

/**
 * The user as the API returns it. `role` is the organization type for organization members and
 * `ADMIN` for administrators, who belong to no organization. Never includes the password hash.
 */
export function toAuthUser(record: UserRecord) {
  const base = { id: record.id, fullName: record.fullName, email: record.email };
  if (record.role === 'ADMIN') {
    return { ...base, role: 'ADMIN' as const, organization: null };
  }

  const { organization } = record;
  if (!organization) {
    // The users_role_organization_check constraint makes this unreachable. Fail closed rather
    // than guess a role.
    throw new Error('Member user without an organization.');
  }
  return {
    ...base,
    role: organization.type,
    organization: {
      id: organization.id,
      name: organization.name,
      status: organization.status,
      phone: organization.phone,
      governorate: organization.governorate,
      district: organization.district,
      neighborhood: organization.neighborhood,
      address: organization.address,
      buildingDetails: organization.buildingDetails,
    },
  };
}

export type AuthUser = ReturnType<typeof toAuthUser>;

/** Who is making the request. Set on `res.locals.auth` by the authenticate middleware. */
export interface AuthContext {
  sessionId: string;
  user: AuthUser;
}

export interface SignedIn {
  user: AuthUser;
  session: IssuedSession;
}

async function issueSession(userId: string): Promise<IssuedSession> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await authRepository.createSession({ tokenHash: hashSessionToken(token), userId, expiresAt });
  return { token, expiresAt };
}

/** Runs a user insert; the unique email constraint becomes 409 EMAIL_ALREADY_EXISTS. */
async function createUser(insert: () => Promise<UserRecord>): Promise<UserRecord> {
  try {
    return await insert();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'EMAIL_ALREADY_EXISTS', 'البريد الإلكتروني مستخدم مسبقاً.');
    }
    throw error;
  }
}

export async function register(input: RegisterInput): Promise<SignedIn> {
  const passwordHash = await hashPassword(input.password);
  const record = await createUser(() =>
    authRepository.createMemberWithOrganization({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      organization: {
        type: input.role,
        name: input.organizationName,
        phone: input.phone,
        governorate: input.governorate,
        district: input.district,
        neighborhood: input.neighborhood,
        address: input.address,
        buildingDetails: input.buildingDetails,
      },
    }),
  );

  return { user: toAuthUser(record), session: await issueSession(record.id) };
}

/** Creates an administrator. Called only by the create-admin script, never by a route. */
export async function createAdmin(input: AdminAccountInput): Promise<AuthUser> {
  const passwordHash = await hashPassword(input.password);
  const record = await createUser(() =>
    authRepository.createAdmin({ email: input.email, passwordHash, fullName: input.fullName }),
  );
  return toAuthUser(record);
}

// Verified when the email is unknown, so that case takes as long as a wrong password and the
// response time does not reveal which emails are registered.
let placeholderHash: Promise<string> | undefined;

export async function login(input: LoginInput): Promise<SignedIn> {
  const record = await authRepository.findUserByEmail(input.email);

  placeholderHash ??= hashPassword(generateSessionToken());
  const passwordMatches = await verifyPassword(
    input.password,
    record?.passwordHash ?? (await placeholderHash),
  );
  if (!record || !passwordMatches) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }

  await authRepository.deleteExpiredSessions(record.id, new Date());
  return { user: toAuthUser(record), session: await issueSession(record.id) };
}

/** Revokes the session behind `token`. Does nothing when there is none. */
export async function logout(token: string | undefined): Promise<void> {
  if (token) await authRepository.deleteSessionByTokenHash(hashSessionToken(token));
}

/** The user behind a session token, or null when the token is missing, unknown or expired. */
export async function resolveSession(token: string | undefined): Promise<AuthContext | null> {
  if (!token) return null;

  const session = await authRepository.findSessionByTokenHash(hashSessionToken(token));
  if (!session || session.expiresAt <= new Date()) return null;

  return { sessionId: session.id, user: toAuthUser(session.user) };
}
