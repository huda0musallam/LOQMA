import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

// Kept in its own file: exhausting the limiters here must not affect the other auth tests.
// The requests are invalid on purpose, so they are counted and rejected before any database call.
const app = createApp({ CORS_ORIGINS: ['http://localhost:3000'] });

describe('rate limits on authentication endpoints', () => {
  it('limits login to 20 requests per window', async () => {
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const response = await request(app).post('/api/auth/login').send({});
      expect(response.status).toBe(400);
    }

    const blocked = await request(app).post('/api/auth/login').send({});

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('limits registration to 10 requests per window', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app).post('/api/auth/register').send({});
      expect(response.status).toBe(400);
    }

    const blocked = await request(app).post('/api/auth/register').send({});

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
