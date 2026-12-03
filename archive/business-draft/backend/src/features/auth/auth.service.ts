import { createHash, randomBytes } from 'node:crypto';
import { isUniqueViolation } from '../../db/prisma.js';
import type { AuthContext } from '../../lib/authContext.js';
import { HttpError } from '../../lib/http.js';
import { getDummyPasswordHash, hashPassword, verifyPassword } from '../../lib/password.js';
import { authRepository } from './auth.repository.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Only this SHA-256 hash is stored; the raw token exists only in the user's cookie. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface NewSession {
  userId: string;
  token: string;
  expiresAt: Date;
}

async function startSession(userId: string): Promise<NewSession> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await authRepository.createSession({ userId, tokenHash: hashSessionToken(token), expiresAt });
  return { userId, token, expiresAt };
}

const emailTaken = () =>
  new HttpError(409, 'EMAIL_TAKEN', 'هذا البريد الإلكتروني مسجل مسبقاً. سجّل الدخول بدلاً من ذلك.');

export async function register(input: RegisterInput): Promise<NewSession> {
  if (await authRepository.emailExists(input.email)) throw emailTaken();

  let userId: string;
  try {
    userId = await authRepository.createMember({
      email: input.email,
      passwordHash: await hashPassword(input.password),
      fullName: input.fullName,
      organization: input.organization,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
  return startSession(userId);
}

export async function login(input: LoginInput): Promise<NewSession> {
  const user = await authRepository.findCredentials(input.email);
  // Verify against a dummy hash for unknown emails so timing does not reveal registered emails.
  const valid = await verifyPassword(
    input.password,
    user?.passwordHash ?? (await getDummyPasswordHash()),
  );
  if (!user || !valid) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }
  await authRepository.deleteExpiredSessions(user.id, new Date());
  return startSession(user.id);
}

export async function logout(token: string | undefined): Promise<void> {
  if (token) await authRepository.deleteSession(hashSessionToken(token));
}

export async function resolveSession(token: string): Promise<AuthContext | null> {
  const user = await authRepository.findSessionUser(hashSessionToken(token), new Date());
  if (!user) return null;
  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    organization: user.organization,
  };
}

export async function getMe(userId: string) {
  const me = await authRepository.findMe(userId);
  if (!me) throw new HttpError(401, 'UNAUTHENTICATED', 'يجب تسجيل الدخول للمتابعة.');
  const { organization, ...user } = me;
  return { user, organization };
}
