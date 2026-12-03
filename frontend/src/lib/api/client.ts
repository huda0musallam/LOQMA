import { z } from 'zod';
import { readApiOrigin } from '@/config/apiOrigin';

// Mirrors the backend envelope: { data } on success, { error: { code, message, details? } } on failure.
const successEnvelopeSchema = z.object({ data: z.unknown() });
const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});

export class ApiError extends Error {
  constructor(
    /** HTTP status, or 0 when no response was received. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  rawBody?: BodyInit;
  contentType?: string;
  signal?: AbortSignal;
}

/**
 * In the browser: '' (same origin). Requests go to `/api/*` on the frontend host, where the
 * Next.js proxy (app/api/[...path]/route.ts) forwards them to Express, so the session cookie is
 * first-party. On the server (Server Components): the API origin from `API_ORIGIN`, called
 * directly; such requests carry no user cookie, so use them for public data only.
 * Returns undefined when the server-side configuration is missing or invalid.
 */
function getApiBaseUrl(): string | undefined {
  if (typeof window !== 'undefined') return '';
  try {
    return readApiOrigin();
  } catch {
    return undefined;
  }
}

/**
 * URL for an API asset such as a donation's `imageUrl`. The browser always loads it (`<img>`), so
 * it stays a same-origin `/api/...` path and goes through the proxy, whether the component renders
 * on the server or in the browser. Never the API origin: that would bypass the proxy, differ
 * between server and client renders, and break when `API_ORIGIN` is missing.
 */
export function apiAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.headers.get('content-type')?.includes('application/json')) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * The only place the frontend talks to the Express API. Works in Client and Server Components.
 * Checks the HTTP status, unwraps `{ data }`, and validates it with `schema`, so callers get
 * typed, verified data. Every failure becomes an ApiError with a user-safe message.
 * A 204 No Content response is validated as `undefined` (pass `z.undefined()`).
 */
export async function apiRequest<S extends z.ZodType>(
  path: string,
  schema: S,
  { method = 'GET', body, rawBody, contentType, signal }: RequestOptions = {},
): Promise<z.output<S>> {
  const baseUrl = getApiBaseUrl();
  if (baseUrl === undefined) {
    throw new ApiError(
      0,
      'CONFIG_ERROR',
      'عنوان الخادم غير مضبوط. اضبط API_ORIGIN في frontend/.env.local.',
    );
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      signal,
      // Send the session cookie. Same-origin in the browser, so 'same-origin' would suffice;
      // 'include' is kept so the rule "always send credentials" holds wherever this runs.
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(rawBody !== undefined
          ? { 'Content-Type': contentType ?? 'application/octet-stream' }
          : body === undefined
            ? {}
            : { 'Content-Type': 'application/json' }),
      },
      body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'تعذر الوصول إلى الخادم. تحقق من اتصالك وحاول مجدداً.');
  }

  const payload = await readJson(response);

  if (!response.ok) {
    const parsedError = errorEnvelopeSchema.safeParse(payload);
    if (parsedError.success) {
      const { code, message, details } = parsedError.data.error;
      throw new ApiError(response.status, code, message, details);
    }
    // No API error body: typically a proxy/gateway failure or the server being down.
    throw response.status >= 500
      ? new ApiError(
          response.status,
          'SERVER_UNAVAILABLE',
          'الخادم غير متاح مؤقتاً. حاول مجدداً بعد قليل.',
        )
      : new ApiError(response.status, 'HTTP_ERROR', `تعذر تنفيذ الطلب (${response.status}).`);
  }

  const envelope = successEnvelopeSchema.safeParse(payload);
  const data = response.status === 204 || !envelope.success ? undefined : envelope.data.data;
  const parsedData = schema.safeParse(data);
  if (!parsedData.success) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'أعاد الخادم استجابة غير متوقعة.');
  }
  return parsedData.data;
}

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'UNKNOWN_ERROR', 'حدث خطأ غير متوقع. حاول مجدداً.');
}
