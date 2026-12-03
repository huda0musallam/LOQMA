import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const ALLOWED_ORIGIN = 'http://localhost:3000';
const app = createApp({ CORS_ORIGINS: [ALLOWED_ORIGIN] });

describe('GET /api/health', () => {
  it('returns 200 with the health status envelope', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
    expect(response.body).toEqual({
      data: { status: 'ok', uptimeSeconds: expect.any(Number), timestamp: expect.any(String) },
    });
  });
});

describe('unknown routes', () => {
  it('returns 404 with the error envelope', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'المسار المطلوب غير موجود.',
        requestId: response.headers['x-request-id'],
      },
    });
  });
});

describe('malformed JSON bodies', () => {
  it('returns 400 without leaking parser details', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'صيغة الطلب غير صحيحة.',
    });
  });
});

describe('CORS', () => {
  it('allows configured origins', async () => {
    const response = await request(app).get('/api/health').set('Origin', ALLOWED_ORIGIN);
    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
  });

  it('does not allow other origins', async () => {
    const response = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
