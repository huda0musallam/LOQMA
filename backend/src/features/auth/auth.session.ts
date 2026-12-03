import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';

export const SESSION_COOKIE = 'loqma_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** A session as handed to the browser. Only the hash of `token` is stored in the database. */
export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

/** 256 random bits, URL-safe. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The token is long and random, so a plain SHA-256 is enough to make the stored value useless. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// SameSite=Lax and no Domain: browsers reach the API through the frontend's same-origin /api proxy
// (frontend/src/app/api/[...path]/route.ts), so the cookie belongs to the frontend host and is
// first-party even though the API runs on another site (see docs/architecture.md). CSRF is
// additionally covered by the originCheck middleware.
function cookieOptions(res: Response): CookieOptions {
  return {
    httpOnly: true,
    secure: res.app.get('env') === 'production',
    sameSite: 'lax',
    path: '/',
  };
}

export function setSessionCookie(res: Response, session: IssuedSession): void {
  res.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(res), expires: session.expiresAt });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(res));
}

export function readSessionToken(req: Request): string | undefined {
  for (const pair of req.headers.cookie?.split(';') ?? []) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === SESSION_COOKIE) {
      return pair.slice(separator + 1).trim() || undefined;
    }
  }
  return undefined;
}
