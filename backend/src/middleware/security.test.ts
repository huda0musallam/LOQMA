import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './errorHandler.js';
import { originCheck } from './originCheck.js';
import { rateLimit } from './rateLimit.js';

const ALLOWED = 'http://localhost:3000';

function buildApp() {
  const app = express();
  app.use(originCheck([ALLOWED]));
  app.get('/read', (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/write', (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/limited', rateLimit({ windowMs: 60_000, max: 2 }), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('originCheck', () => {
  const app = buildApp();

  it('lets safe methods through from any origin', async () => {
    const response = await request(app).get('/read').set('Origin', 'https://evil.example');
    expect(response.status).toBe(200);
  });

  it('accepts state-changing requests from an allowed origin', async () => {
    const response = await request(app).post('/write').set('Origin', ALLOWED).set('Cookie', 'a=b');
    expect(response.status).toBe(200);
  });

  it('accepts an allowed Referer when Origin is missing', async () => {
    const response = await request(app)
      .post('/write')
      .set('Referer', `${ALLOWED}/some/page`)
      .set('Cookie', 'a=b');
    expect(response.status).toBe(200);
  });

  it('rejects state-changing requests from another origin', async () => {
    const response = await request(app).post('/write').set('Origin', 'https://evil.example');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_REJECTED');
  });

  it('rejects cookie-bearing requests without Origin or Referer', async () => {
    const response = await request(app).post('/write').set('Cookie', 'a=b');
    expect(response.status).toBe(403);
  });

  it('accepts requests without cookies or Origin (non-browser clients)', async () => {
    const response = await request(app).post('/write');
    expect(response.status).toBe(200);
  });

  // The frontend's /api proxy forwards the browser's Origin unchanged; Host is the API's own.
  it('accepts a proxied request carrying the allowed frontend Origin', async () => {
    const response = await request(app)
      .post('/write')
      .set('Host', 'loqma-api.onrender.com')
      .set('Origin', ALLOWED)
      .set('Cookie', 'loqma_session=tok');
    expect(response.status).toBe(200);
  });

  it('never trusts forwarded headers in place of Origin', async () => {
    const spoofed = await request(app)
      .post('/write')
      .set('Origin', 'https://evil.example')
      .set('X-Forwarded-Host', 'localhost:3000')
      .set('X-Forwarded-Proto', 'http')
      .set('Forwarded', 'host=localhost:3000;proto=http')
      .set('Cookie', 'loqma_session=tok');
    expect(spoofed.status).toBe(403);

    const withoutOrigin = await request(app)
      .post('/write')
      .set('X-Forwarded-Host', 'localhost:3000')
      .set('Cookie', 'loqma_session=tok');
    expect(withoutOrigin.status).toBe(403);
  });

  it('rejects the opaque "null" Origin', async () => {
    const response = await request(app)
      .post('/write')
      .set('Origin', 'null')
      .set('Cookie', 'loqma_session=tok');
    expect(response.status).toBe(403);
  });
});

describe('rateLimit', () => {
  it('returns 429 with Retry-After once the limit is exceeded', async () => {
    const app = buildApp();
    expect((await request(app).post('/limited')).status).toBe(200);
    expect((await request(app).post('/limited')).status).toBe(200);

    const response = await request(app).post('/limited');
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });
});
