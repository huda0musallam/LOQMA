import type { RequestHandler, Response } from 'express';
import type { OrganizationType } from '../../generated/prisma/enums.js';
import type { AuthContext, MemberContext } from '../../lib/authContext.js';
import { parseCookies } from '../../lib/cookies.js';
import { HttpError } from '../../lib/http.js';
import { resolveSession } from './auth.service.js';
import { SESSION_COOKIE } from './session.cookie.js';

const MAX_TOKEN_LENGTH = 128;

/** Resolves the session cookie (if any) into res.locals.auth. Never rejects by itself. */
export const authenticate: RequestHandler = async (req, res, next) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token && token.length <= MAX_TOKEN_LENGTH) {
    const auth = await resolveSession(token);
    if (auth) res.locals.auth = auth;
  }
  next();
};

const unauthenticated = () =>
  new HttpError(401, 'UNAUTHENTICATED', 'يجب تسجيل الدخول للمتابعة.');
const forbidden = () => new HttpError(403, 'FORBIDDEN', 'لا تملك صلاحية تنفيذ هذا الإجراء.');

export function getAuth(res: Response): AuthContext {
  const auth = res.locals.auth;
  if (!auth) throw unauthenticated();
  return auth;
}

export function getMember(res: Response): MemberContext {
  const auth = getAuth(res);
  if (!auth.organization) throw forbidden();
  return auth as MemberContext;
}

export const requireAuth: RequestHandler = (_req, res, next) => {
  getAuth(res);
  next();
};

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (getAuth(res).role !== 'ADMIN') throw forbidden();
  next();
};

/**
 * Requires an organization member, optionally of given types, whose organization is approved
 * (unless `approved: false`). Admins are rejected: they moderate, they don't donate or reserve.
 */
export function requireMember(
  options: { types?: readonly OrganizationType[]; approved?: boolean } = {},
): RequestHandler {
  const { types, approved = true } = options;
  return (_req, res, next) => {
    const { organization } = getMember(res);
    if (types && !types.includes(organization.type)) throw forbidden();
    if (approved && organization.verificationStatus !== 'APPROVED') {
      throw organization.verificationStatus === 'SUSPENDED'
        ? new HttpError(
            403,
            'ORGANIZATION_SUSPENDED',
            'تم إيقاف حساب المنظمة. تواصل مع إدارة المنصة.',
          )
        : new HttpError(
            403,
            'ORGANIZATION_NOT_APPROVED',
            'لا يمكن تنفيذ هذا الإجراء قبل اعتماد حساب المنظمة.',
          );
    }
    next();
  };
}
