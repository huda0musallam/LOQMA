import { isUniqueViolation } from '../../db/prisma.js';
import type { OrganizationStatus, OrganizationType } from '../../generated/prisma/enums.js';
import { HttpError, validationError } from '../../lib/http.js';
import { authRepository, type UserRecord } from './auth.repository.js';
import type { AdminAccountInput, LoginInput, ProfileInput, RegisterInput } from './auth.schemas.js';
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_TTL_MS,
  type IssuedSession,
} from './auth.session.js';
import { hashPassword, verifyPassword } from './password.js';

/** The choice made at registration: a food donor (restaurant or bakery) or a charity. */
export type AccountType = 'DONOR' | 'CHARITY';

/**
 * The user as the API returns it. `role` is the organization type for organization members and
 * `ADMIN` for administrators, who belong to no organization. A donor that has not completed its
 * profile has the role `DONOR`: its establishment type is not known yet. Never includes the
 * password hash.
 */
export function toAuthUser(record: UserRecord) {
  const base = { id: record.id, fullName: record.fullName, email: record.email };
  if (record.role === 'ADMIN') {
    return {
      ...base,
      role: 'ADMIN' as const,
      accountType: null,
      profileCompleted: true,
      organization: null,
    };
  }

  const { organization } = record;
  if (!organization) {
    // The users_role_organization_check constraint makes this unreachable. Fail closed rather
    // than guess a role.
    throw new Error('Member user without an organization.');
  }
  const accountType: AccountType = organization.type === 'CHARITY' ? 'CHARITY' : 'DONOR';
  return {
    ...base,
    role: organization.type,
    accountType,
    profileCompleted: organization.profileCompletedAt !== null,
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
      // A donor's establishment type is chosen later, with the rest of the profile.
      organization: { type: input.accountType, name: input.organizationName },
    }),
  );

  return { user: toAuthUser(record), session: await issueSession(record.id) };
}

function profileLocked(message: string): HttpError {
  return new HttpError(409, 'PROFILE_LOCKED', message);
}

/**
 * The review status an organization has after it saved its profile, or null when its current
 * status does not allow saving. A rejected organization is submitted for review again; a
 * suspended one stays as the admin left it.
 */
const STATUS_AFTER_SAVING: Record<OrganizationStatus, OrganizationStatus | null> = {
  PENDING: 'PENDING',
  REJECTED: 'PENDING',
  APPROVED: 'APPROVED',
  SUSPENDED: null,
};

function establishmentTypeIssue(message: string): HttpError {
  return validationError([{ path: 'body.establishmentType', message }]);
}

/**
 * Step 2 of registration: stores the organization's details and marks the profile as completed.
 * It can be repeated to correct them:
 * - PENDING: freely, until an admin decides.
 * - REJECTED: the corrected profile goes back to the review queue (PENDING).
 * - APPROVED: the contact details only. The establishment type was part of what the admin
 *   approved, so it cannot change any more.
 * - SUSPENDED: not at all.
 */
export async function saveProfile(user: AuthUser, input: ProfileInput): Promise<AuthUser> {
  const { organization } = user;
  // Administrators have no organization; the route already refuses them.
  if (!organization) throw new HttpError(403, 'FORBIDDEN', 'ليس لديك صلاحية لتنفيذ هذا الإجراء.');

  const { establishmentType, ...details } = input;
  let type: OrganizationType;
  if (user.accountType === 'CHARITY') {
    if (establishmentType) {
      throw establishmentTypeIssue('نوع المنشأة خاص بحسابات المتبرعين بالطعام.');
    }
    type = 'CHARITY';
  } else {
    if (!establishmentType) throw establishmentTypeIssue('اختر نوع المنشأة: مطعم أو مخبز.');
    type = establishmentType;
  }

  const status = STATUS_AFTER_SAVING[organization.status];
  if (status === null) {
    throw profileLocked('لا يمكن تعديل بيانات حساب معلّق. تواصل مع إدارة المنصة.');
  }
  if (organization.status === 'APPROVED' && type !== user.role) {
    throw new HttpError(
      409,
      'ESTABLISHMENT_TYPE_LOCKED',
      'لا يمكن تغيير نوع المنشأة بعد اعتماد الحساب.',
    );
  }

  const saved = await authRepository.saveProfile(
    organization.id,
    organization.status,
    { ...details, type, status },
    new Date(),
  );
  // An admin decided between the session lookup and this write: the rules above were checked
  // against a status the organization no longer has.
  if (saved === 0) {
    throw profileLocked('تغيّرت حالة الحساب أثناء الحفظ. حدّث الصفحة وحاول مجدداً.');
  }

  const record = await authRepository.findUserById(user.id);
  if (!record) throw new HttpError(401, 'UNAUTHENTICATED', 'يجب تسجيل الدخول للمتابعة.');
  return toAuthUser(record);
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
