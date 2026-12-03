import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'loqma_session';

let baseOptions: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: false, path: '/' };

/** Called once by createApp() with the validated environment. */
export function configureSessionCookie(options: {
  sameSite: 'lax' | 'strict' | 'none';
  secure: boolean;
  domain?: string;
}): void {
  baseOptions = {
    httpOnly: true,
    path: '/',
    sameSite: options.sameSite,
    // SameSite=None is only accepted by browsers together with Secure.
    secure: options.secure || options.sameSite === 'none',
    ...(options.domain ? { domain: options.domain } : {}),
  };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE, token, { ...baseOptions, expires: expiresAt });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, baseOptions);
}
