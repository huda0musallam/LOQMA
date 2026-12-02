import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { pingDatabase } from '../../db/prisma.js';

// Tests never touch a real database: the ping is replaced per test.
vi.mock('../../db/prisma.js', () => ({ pingDatabase: vi.fn() }));

const app = createApp({ CORS_ORIGINS: ['http://localhost:3000'] });

describe('GET /api/health/ready', () => {
  beforeEach(() => {
    vi.mocked(pingDatabase).mockReset();
  });

  it('returns 200 when the database answers', async () => {
    vi.mocked(pingDatabase).mockResolvedValue();

    const response = await request(app).get('/api/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: 'ready', database: 'up' } });
  });

  it('returns 503 without leaking connection details when the database is down', async () => {
    vi.mocked(pingDatabase).mockRejectedValue(
      new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret'),
    );

    const response = await request(app).get('/api/health/ready');

    expect(response.status).toBe(503);
    expect(response.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'The database is not reachable.',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/ECONNREFUSED|secret/);
  });
});

describe('GET /api/health', () => {
  it('does not depend on the database', async () => {
    vi.mocked(pingDatabase).mockRejectedValue(new Error('down'));

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(pingDatabase).not.toHaveBeenCalled();
  });
});
