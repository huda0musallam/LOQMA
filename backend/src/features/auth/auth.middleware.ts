import type { RequestHandler, Response } from 'express';
import { HttpError } from '../../lib/http.js';
import * as authService from './auth.service.js';
import { readSessionToken } from './auth.session.js';

/**
 * Requires a valid session. Sets `res.locals.auth`; responds 401 UNAUTHENTICATED otherwise.
 * It lives in the auth feature rather than in middleware/, because it needs the session
 * repository and shared middleware must not import from features.
 */
export const authenticate: RequestHandler = async (req, res, next) => {
  const auth = await authService.resolveSession(readSessionToken(req));
  if (!auth) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'يجب تسجيل الدخول للمتابعة.');
  }
  res.locals.auth = auth;
  next();
};

/**
 * For public routes that show more to some signed-in users: sets `res.locals.auth` when the
 * request carries a valid session and lets every other request through as a guest.
 */
export const optionalAuthenticate: RequestHandler = async (req, res, next) => {
  const auth = await authService.resolveSession(readSessionToken(req));
  if (auth) res.locals.auth = auth;
  next();
};

/** The signed-in user or null, for handlers that run after `optionalAuthenticate`. */
export function optionalUser(res: Response): authService.AuthUser | null {
  return res.locals.auth?.user ?? null;
}

/** The authenticated user, for handlers that run after `authenticate`. */
export function currentUser(res: Response): authService.AuthUser {
  const { auth } = res.locals;
  if (!auth) throw new Error('currentUser() requires the authenticate middleware.');
  return auth.user;
}

/** Allows only the given roles; responds 403 FORBIDDEN otherwise. Use after `authenticate`. */
export function requireRole(...roles: authService.AuthUser['role'][]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(currentUser(res).role)) {
      throw new HttpError(403, 'FORBIDDEN', 'ليس لديك صلاحية لتنفيذ هذا الإجراء.');
    }
    next();
  };
}

/**
 * Allows only members of an organization whose profile is completed and that an admin approved.
 * Responds 403 PROFILE_INCOMPLETE when the member still has to complete the profile (the
 * frontend sends them to the completion form), 403 ORGANIZATION_NOT_APPROVED otherwise. Use after
 * `authenticate` and `requireRole` on routes for organization members.
 */
export const requireApprovedOrganization: RequestHandler = (_req, res, next) => {
  const user = currentUser(res);
  if (!user.profileCompleted) {
    throw new HttpError(
      403,
      'PROFILE_INCOMPLETE',
      'أكمل بيانات حسابك أولاً لتتمكن من تنفيذ هذا الإجراء.',
    );
  }
  if (user.organization?.status !== 'APPROVED') {
    throw new HttpError(
      403,
      'ORGANIZATION_NOT_APPROVED',
      'لا يمكن تنفيذ هذا الإجراء قبل اعتماد حساب المنظمة.',
    );
  }
  next();
};
