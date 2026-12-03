import { z } from 'zod';

/**
 * `API_ORIGIN`: origin of the Express API (e.g. https://loqma-api.onrender.com), used only on the
 * server: by the `/api/*` proxy Route Handler and by `apiRequest` in Server Components. It is not
 * a `NEXT_PUBLIC_` variable, so it never reaches the browser and is read at request time (changing
 * it needs a restart or redeploy, not a rebuild). Browsers call the same-origin `/api/*` instead.
 */
const apiOriginSchema = z
  .string({ error: 'API_ORIGIN is not set' })
  .trim()
  .pipe(z.url({ protocol: /^https?$/, error: 'API_ORIGIN must be an http(s) URL' }))
  .transform((value) => new URL(value))
  .refine(
    (url) => url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password,
    { error: 'API_ORIGIN must be an origin only, e.g. https://api.example.com (no path)' },
  )
  .transform((url) => url.origin);

/** Returns the validated API origin (no trailing slash) or throws an Error naming the problem. */
export function readApiOrigin(value: string | undefined = process.env.API_ORIGIN): string {
  const result = apiOriginSchema.safeParse(value);
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? 'API_ORIGIN is invalid');
  }
  return result.data;
}
