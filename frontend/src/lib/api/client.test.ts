// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiRequest } from './client';

const schema = z.object({ status: z.literal('ok') });

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('calls the configured base URL and returns validated data', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'ok' } }));

    await expect(apiRequest('/api/health', schema)).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/api/health',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('accepts the API logout 204 response without a JSON body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiRequest('/api/auth/logout', z.undefined(), { method: 'POST' })).resolves.toBeUndefined();
  });

  it('maps the API error envelope to an ApiError', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }, 404),
    );

    await expect(apiRequest('/api/x', schema)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Route not found.',
    });
  });

  it('treats a 5xx without an API body as server unavailable', async () => {
    fetchMock.mockResolvedValue(new Response('Bad Gateway', { status: 502 }));

    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      code: 'SERVER_UNAVAILABLE',
    });
  });

  it('rejects responses that do not match the schema', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'broken' } }));

    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('reports network failures without exposing the raw error', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('fails clearly when the API base URL is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');

    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
