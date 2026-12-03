/**
 * Same-origin proxy from the Next.js deployment to the Express API.
 *
 * The browser calls `/api/*` on the frontend origin, so the session cookie (`loqma_session`,
 * HttpOnly, SameSite=Lax, no Domain) belongs to the frontend host and is first-party, even though
 * the API runs on another site. This forwards each request to `${apiOrigin}/api/*` and returns the
 * API's response unchanged, including every `Set-Cookie` header.
 *
 * Security rules (see docs/architecture.md, "Frontend ↔ backend"):
 * - Only an allow-list of request headers is forwarded. `Cookie` is reduced to the session cookie,
 *   so other cookies on the frontend host (e.g. the hosting provider's own) never reach the API.
 * - `Origin` and `Referer` are passed through exactly as the browser sent them, never invented or
 *   rewritten: the API's origin check (CSRF) validates them against `CORS_ORIGINS`.
 * - No `X-Forwarded-*` header is added or forwarded; the API does not trust them.
 * - The target is always `apiOrigin` + `/api/` + the encoded path; dot segments are refused.
 * - Redirects are not followed.
 */

export const SESSION_COOKIE = 'loqma_session'; // same name as backend/src/features/auth/auth.session.ts

/** Render's free tier can take close to a minute to wake up; stay under the route's maxDuration. */
export const UPSTREAM_TIMEOUT_MS = 55_000;

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'if-modified-since',
  'if-none-match',
  'origin',
  'referer',
  'user-agent',
] as const;

// Hop-by-hop headers, plus the ones that describe the upstream encoding: fetch() has already
// decoded the body, so the platform sets its own length/encoding for the response it sends.
const DROPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'set-cookie', // copied one by one below so that several cookies are never merged
]);

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const BODYLESS_METHODS = new Set(['GET', 'HEAD']);

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json(
    { error: { code, message } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Keeps only the session cookie from a Cookie header; undefined when it is absent. */
export function pickSessionCookie(cookieHeader: string | null): string | undefined {
  for (const pair of cookieHeader?.split(';') ?? []) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === SESSION_COOKIE) {
      const value = pair.slice(separator + 1).trim();
      return value ? `${SESSION_COOKIE}=${value}` : undefined;
    }
  }
  return undefined;
}

/** `${apiOrigin}/api/<segments>?<query>`, or undefined when a segment would leave /api/. */
export function buildUpstreamUrl(
  apiOrigin: string,
  segments: readonly string[],
  search: string,
): URL | undefined {
  if (segments.length === 0 || segments.some((s) => s === '' || s === '.' || s === '..')) {
    return undefined;
  }
  const url = new URL(`/api/${segments.map(encodeURIComponent).join('/')}${search}`, apiOrigin);
  return url.origin === apiOrigin && url.pathname.startsWith('/api/') ? url : undefined;
}

function forwardedRequestHeaders(request: Request): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const sessionCookie = pickSessionCookie(request.headers.get('cookie'));
  if (sessionCookie) headers.set('cookie', sessionCookie);
  return headers;
}

function responseHeaders(upstream: Response): Headers {
  const headers = new Headers();
  upstream.headers.forEach((value, name) => {
    if (!DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  });
  for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie);
  return headers;
}

export async function proxyToApi(
  request: Request,
  segments: readonly string[],
  apiOrigin: string,
  timeoutMs: number = UPSTREAM_TIMEOUT_MS,
): Promise<Response> {
  const target = buildUpstreamUrl(apiOrigin, segments, new URL(request.url).search);
  if (!target) {
    return errorResponse(404, 'NOT_FOUND', 'المسار المطلوب غير موجود.');
  }

  const method = request.method.toUpperCase();
  const body = BODYLESS_METHODS.has(method) ? undefined : await request.arrayBuffer();
  const timeout = AbortSignal.timeout(timeoutMs);

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers: forwardedRequestHeaders(request),
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, timeout]),
    });
  } catch (error) {
    if (request.signal.aborted) throw error; // the browser went away; nobody reads a response
    const timedOut = timeout.aborted;
    // Safe metadata only: never log cookies, bodies or the error object (it may hold the URL).
    console.error('api proxy: upstream request failed', {
      method,
      path: target.pathname,
      reason: timedOut ? 'timeout' : 'unreachable',
    });
    return timedOut
      ? errorResponse(504, 'UPSTREAM_TIMEOUT', 'استغرق الخادم وقتاً طويلاً في الرد. حاول مجدداً.')
      : errorResponse(502, 'UPSTREAM_UNAVAILABLE', 'الخادم غير متاح مؤقتاً. حاول مجدداً بعد قليل.');
  }

  const hasBody = method !== 'HEAD' && !NULL_BODY_STATUSES.has(upstream.status);
  return new Response(hasBody ? upstream.body : null, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders(upstream),
  });
}

/** For the Route Handler: the proxy's configuration error, without details for the browser. */
export function proxyConfigErrorResponse(): Response {
  return errorResponse(500, 'CONFIG_ERROR', 'إعدادات الخادم غير مكتملة. تواصل مع فريق المنصة.');
}
