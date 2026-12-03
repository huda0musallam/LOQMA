// @vitest-environment node
import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readApiOrigin } from '@/config/apiOrigin';
import { GET as routeGet } from '@/app/api/[...path]/route';
import { buildUpstreamUrl, pickSessionCookie, proxyToApi } from './proxy';

interface Captured {
  method: string;
  url: string;
  headers: IncomingMessage['headers'];
  body: Buffer;
}

// A stand-in for the Express API that records what it received.
let server: Server;
let apiOrigin: string;
let captured: Captured[] = [];
let respond: (req: IncomingMessage, res: ServerResponse) => void;

function jsonReply(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    captured.push({
      method: req.method ?? '',
      url: req.url ?? '',
      headers: req.headers,
      body: Buffer.concat(chunks),
    });
    respond(req, res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  apiOrigin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

afterEach(() => {
  captured = [];
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const FRONTEND = 'https://loqma.example';

function browserRequest(path: string, init: RequestInit = {}): Request {
  return new Request(`${FRONTEND}${path}`, init);
}

function lastRequest(): Captured {
  const request = captured.at(-1);
  if (!request) throw new Error('the API received no request');
  return request;
}

describe('proxyToApi', () => {
  it('forwards method, path, query and JSON body, and returns status and body', async () => {
    respond = (_req, res) => jsonReply(res, 201, { data: { id: 'r1' } });

    const response = await proxyToApi(
      browserRequest('/api/reservations?page=2&q=%D8%AE%D8%A8%D8%B2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: FRONTEND },
        body: JSON.stringify({ listingId: 'l1', quantity: 3 }),
      }),
      ['reservations'],
      apiOrigin,
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { id: 'r1' } });
    const received = lastRequest();
    expect(received.method).toBe('POST');
    expect(received.url).toBe('/api/reservations?page=2&q=%D8%AE%D8%A8%D8%B2');
    expect(received.headers['content-type']).toBe('application/json');
    expect(JSON.parse(received.body.toString())).toEqual({ listingId: 'l1', quantity: 3 });
  });

  it('forwards only the session cookie, and no cookie when there is none', async () => {
    respond = (_req, res) => jsonReply(res, 200, { data: null });

    await proxyToApi(
      browserRequest('/api/auth/me', {
        headers: { Cookie: '_vercel_jwt=platform-secret; loqma_session=tok123; theme=dark' },
      }),
      ['auth', 'me'],
      apiOrigin,
    );
    expect(lastRequest().headers.cookie).toBe('loqma_session=tok123');

    await proxyToApi(
      browserRequest('/api/auth/me', { headers: { Cookie: '_vercel_jwt=platform-secret' } }),
      ['auth', 'me'],
      apiOrigin,
    );
    expect(lastRequest().headers.cookie).toBeUndefined();
  });

  it('passes Origin and Referer through unchanged and forwards no other client headers', async () => {
    respond = (_req, res) => jsonReply(res, 200, { data: null });

    await proxyToApi(
      browserRequest('/api/auth/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          Referer: 'https://evil.example/page',
          Authorization: 'Bearer leaked',
          'X-Forwarded-For': '6.6.6.6',
          'X-Forwarded-Host': 'loqma.example',
          'X-Custom': 'nope',
        },
      }),
      ['auth', 'logout'],
      apiOrigin,
    );

    const { headers } = lastRequest();
    // A hostile origin reaches the API as-is, where originCheck rejects it.
    expect(headers.origin).toBe('https://evil.example');
    expect(headers.referer).toBe('https://evil.example/page');
    expect(headers.authorization).toBeUndefined();
    expect(headers['x-forwarded-for']).toBeUndefined();
    expect(headers['x-forwarded-host']).toBeUndefined();
    expect(headers['x-custom']).toBeUndefined();
    expect(headers.host).toBe(new URL(apiOrigin).host);
  });

  it('preserves every Set-Cookie header separately, with its attributes', async () => {
    const cookies = [
      'loqma_session=newtoken; Path=/; Expires=Thu, 10 Dec 2026 10:00:00 GMT; HttpOnly; Secure; SameSite=Lax',
      'other=1; Path=/; HttpOnly',
    ];
    respond = (_req, res) => {
      res.setHeader('Set-Cookie', cookies);
      res.setHeader('X-Request-Id', 'req-1');
      jsonReply(res, 200, { data: { ok: true } });
    };

    const response = await proxyToApi(
      browserRequest('/api/auth/login', { method: 'POST', headers: { Origin: FRONTEND } }),
      ['auth', 'login'],
      apiOrigin,
    );

    expect(response.headers.getSetCookie()).toEqual(cookies);
    expect(response.headers.get('x-request-id')).toBe('req-1');
  });

  it('passes through the cookie that clears the session on logout', async () => {
    const clear =
      'loqma_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    respond = (_req, res) => {
      res.setHeader('Set-Cookie', clear);
      res.writeHead(204);
      res.end();
    };

    const response = await proxyToApi(
      browserRequest('/api/auth/logout', {
        method: 'POST',
        headers: { Origin: FRONTEND, Cookie: 'loqma_session=tok' },
      }),
      ['auth', 'logout'],
      apiOrigin,
    );

    expect(response.status).toBe(204);
    expect(response.body).toBeNull();
    expect(response.headers.getSetCookie()).toEqual([clear]);
  });

  it('keeps API error responses as they are', async () => {
    respond = (_req, res) =>
      jsonReply(res, 403, { error: { code: 'CSRF_REJECTED', message: 'تم رفض الطلب' } });

    const response = await proxyToApi(
      browserRequest('/api/donations', { method: 'POST' }),
      ['donations'],
      apiOrigin,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'CSRF_REJECTED', message: 'تم رفض الطلب' },
    });
  });

  it('forwards binary uploads and binary responses byte for byte', async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    respond = (_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
      });
      res.end(bytes);
    };

    const response = await proxyToApi(
      browserRequest('/api/donations/abc/image', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', Origin: FRONTEND },
        body: bytes,
      }),
      ['donations', 'abc', 'image'],
      apiOrigin,
    );

    expect(lastRequest().body.equals(bytes)).toBe(true);
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('cache-control')).toBe('private, max-age=3600');
  });

  it('does not follow redirects', async () => {
    respond = (_req, res) => {
      res.writeHead(302, { Location: 'https://elsewhere.example/' });
      res.end();
    };

    const response = await proxyToApi(browserRequest('/api/x'), ['x'], apiOrigin);

    expect(response.status).toBe(302);
    expect(captured).toHaveLength(1);
  });

  it('answers 502 with an API error envelope when the API is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await proxyToApi(
      browserRequest('/api/health'),
      ['health'],
      'http://127.0.0.1:1',
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: 'UPSTREAM_UNAVAILABLE' } });
  });

  it('answers 504 when the API does not reply in time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    respond = (_req, res) => setTimeout(() => jsonReply(res, 200, { data: null }), 500);

    const response = await proxyToApi(browserRequest('/api/health'), ['health'], apiOrigin, 50);

    expect(response.status).toBe(504);
    expect(await response.json()).toMatchObject({ error: { code: 'UPSTREAM_TIMEOUT' } });
  });

  it('refuses paths that would leave /api/ without calling the API', async () => {
    const response = await proxyToApi(browserRequest('/api/x'), ['..', 'secret'], apiOrigin);

    expect(response.status).toBe(404);
    expect(captured).toHaveLength(0);
  });
});

describe('buildUpstreamUrl', () => {
  const origin = 'https://api.example';

  it('keeps the target on the API origin under /api/', () => {
    expect(buildUpstreamUrl(origin, ['donations', 'a b'], '?x=1')?.href).toBe(
      'https://api.example/api/donations/a%20b?x=1',
    );
    // A segment cannot add path levels or change the host.
    expect(buildUpstreamUrl(origin, ['a/b', '@evil.example'], '')?.href).toBe(
      'https://api.example/api/a%2Fb/%40evil.example',
    );
  });

  it('rejects empty and dot segments', () => {
    expect(buildUpstreamUrl(origin, [], '')).toBeUndefined();
    expect(buildUpstreamUrl(origin, ['.'], '')).toBeUndefined();
    expect(buildUpstreamUrl(origin, ['a', '..'], '')).toBeUndefined();
    expect(buildUpstreamUrl(origin, ['a', ''], '')).toBeUndefined();
  });
});

describe('pickSessionCookie', () => {
  it('extracts only loqma_session', () => {
    expect(pickSessionCookie('a=1; loqma_session=xyz; b=2')).toBe('loqma_session=xyz');
    expect(pickSessionCookie('xloqma_session=bad')).toBeUndefined();
    expect(pickSessionCookie('loqma_session=')).toBeUndefined();
    expect(pickSessionCookie(null)).toBeUndefined();
  });
});

describe('readApiOrigin', () => {
  it('accepts an http(s) origin and drops a trailing slash', () => {
    expect(readApiOrigin('https://loqma-api.onrender.com/')).toBe('https://loqma-api.onrender.com');
    expect(readApiOrigin(' http://localhost:4000 ')).toBe('http://localhost:4000');
  });

  it('rejects missing values, other protocols, paths and credentials', () => {
    expect(() => readApiOrigin(undefined)).toThrow('API_ORIGIN');
    expect(() => readApiOrigin('')).toThrow('API_ORIGIN');
    expect(() => readApiOrigin('ftp://api.example')).toThrow('API_ORIGIN');
    expect(() => readApiOrigin('https://api.example/api')).toThrow('API_ORIGIN');
    expect(() => readApiOrigin('https://user:pass@api.example')).toThrow('API_ORIGIN');
  });
});

describe('the /api/[...path] Route Handler', () => {
  const context = (path: string[]) => ({ params: Promise.resolve({ path }) });

  it('forwards to API_ORIGIN', async () => {
    vi.stubEnv('API_ORIGIN', apiOrigin);
    respond = (_req, res) => jsonReply(res, 200, { data: { status: 'ok' } });

    const response = await routeGet(browserRequest('/api/health'), context(['health']));

    expect(response.status).toBe(200);
    expect(lastRequest().url).toBe('/api/health');
  });

  it('answers 500 CONFIG_ERROR without details when API_ORIGIN is not set', async () => {
    vi.stubEnv('API_ORIGIN', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await routeGet(browserRequest('/api/health'), context(['health']));

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: 'CONFIG_ERROR' } });
    expect(captured).toHaveLength(0);
  });
});
