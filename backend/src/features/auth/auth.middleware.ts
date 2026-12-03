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
