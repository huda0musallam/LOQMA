import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function refererOrigin(referer: string | undefined): string | undefined {
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

/**
 * CSRF defence for cookie sessions, in addition to SameSite cookies: a state-changing request
 * must come from an allowed frontend origin (Origin header, or Referer as a fallback).
 * Requests without Origin/Referer are accepted only when they carry no cookies (non-browser
 * clients such as curl), because a browser attaching a session cookie always sends Origin on
 * cross-origin POST/PUT/PATCH/DELETE.
 */
export function originCheck(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.get('origin') ?? refererOrigin(req.get('referer'));
    const accepted = origin ? allowed.has(origin) : !req.headers.cookie;
    if (accepted) {
      next();
      return;
    }
    next(
      new HttpError(
        403,
        'CSRF_REJECTED',
        'تم رفض الطلب لأسباب أمنية. أعد تحميل الصفحة وحاول مجدداً.',
      ),
    );
  };
}
