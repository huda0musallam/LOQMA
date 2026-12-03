// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiAssetUrl, apiRequest } from './client';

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
    vi.stubEnv('API_ORIGIN', 'http://api.test/');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('on the server, calls API_ORIGIN directly and returns validated data', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'ok' } }));

    await expect(apiRequest('/api/health', schema)).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/api/health',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('accepts the API logout 204 response without a JSON body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(
      apiRequest('/api/auth/logout', z.undefined(), { method: 'POST' }),
    ).resolves.toBeUndefined();
  });

  it('in the browser, calls the same-origin /api path (the Next.js proxy)', async () => {
    vi.stubGlobal('window', {});
    vi.stubEnv('API_ORIGIN', '');
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'ok' } }));

    await expect(apiRequest('/api/health', schema)).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ credentials: 'include' }),
    );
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

  it('fails clearly on the server when API_ORIGIN is missing or not an origin', async () => {
    vi.stubEnv('API_ORIGIN', '');
    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });

    vi.stubEnv('API_ORIGIN', 'http://api.test/some/path');

    await expect(apiRequest('/api/health', schema)).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a raw body (photo upload) with its content type instead of JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'ok' } }));
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);

    await apiRequest('/api/donations/d1/image', schema, {
      method: 'PUT',
      rawBody: bytes,
      contentType: 'image/jpeg',
    });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe(bytes);
    expect(init?.headers).toMatchObject({ 'Content-Type': 'image/jpeg' });
  });
});

describe('apiAssetUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('keeps asset URLs on the same origin on the server, never the API origin', () => {
    vi.stubEnv('API_ORIGIN', 'https://api.example');
    expect(apiAssetUrl('/api/donations/d1/image?v=1')).toBe('/api/donations/d1/image?v=1');
    expect(apiAssetUrl('api/donations/d1/image')).toBe('/api/donations/d1/image');
  });

  it('gives the same URL in the browser and without API_ORIGIN (no hydration mismatch)', () => {
    vi.stubEnv('API_ORIGIN', '');
    const serverUrl = apiAssetUrl('/api/donations/d1/image');
    vi.stubGlobal('window', {});
    expect(apiAssetUrl('/api/donations/d1/image')).toBe(serverUrl);
    expect(serverUrl).toBe('/api/donations/d1/image');
  });

  it('leaves absolute URLs unchanged', () => {
    expect(apiAssetUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
  });
});
