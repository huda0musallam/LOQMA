import { readApiOrigin } from '@/config/apiOrigin';
import { proxyConfigErrorResponse, proxyToApi } from '@/lib/api/proxy';

/**
 * Same-origin entry point for the Express API: forwards /api/* to API_ORIGIN unchanged (see
 * lib/api/proxy.ts). It holds no business logic and no endpoint list; Express stays authoritative.
 */

// Seconds. Gives a sleeping free-tier backend time to wake up (UPSTREAM_TIMEOUT_MS is lower).
export const maxDuration = 60;

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: Request, { params }: Context): Promise<Response> {
  let apiOrigin: string;
  try {
    apiOrigin = readApiOrigin();
  } catch (error) {
    console.error('api proxy: invalid configuration', {
      reason: error instanceof Error ? error.message : 'unknown',
    });
    return proxyConfigErrorResponse();
  }
  const { path } = await params;
  return proxyToApi(request, path, apiOrigin);
}

export { handle as GET, handle as HEAD, handle as POST, handle as PUT, handle as PATCH };
export { handle as DELETE };
