import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http.js';

interface Window {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window rate limit per client IP, kept in memory. Enough for a single API instance;
 * several instances would each keep their own counts. Behind a proxy set TRUST_PROXY so
 * req.ip is the client address rather than the proxy's.
 */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }): RequestHandler {
  const windows = new Map<string, Window>();

  return (req, res, next) => {
    const now = Date.now();
    if (windows.size > 10_000) {
      for (const [key, value] of windows) if (value.resetAt <= now) windows.delete(key);
    }

    const key = req.ip ?? 'unknown';
    let window = windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      windows.set(key, window);
    }
    window.count += 1;

    if (window.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((window.resetAt - now) / 1000)));
      next(new HttpError(429, 'TOO_MANY_REQUESTS', 'محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.'));
      return;
    }
    next();
  };
}
