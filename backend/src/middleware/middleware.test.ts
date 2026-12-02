import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from './errorHandler.js';
import { requestLogger } from './requestLogger.js';
import { validate } from './validate.js';

const bodySchema = z.object({ name: z.string().trim().min(1) });
const querySchema = z.object({ limit: z.coerce.number().int().positive().default(10) });

function buildTestApp() {
  const app = express();
  app.use(requestLogger);
  app.use(express.json());
  app.post('/echo', validate({ body: bodySchema, query: querySchema }), (req, res) => {
    // Typed by validate(): req.body.name is string, req.query.limit is number.
    res.json({ body: { name: req.body.name }, query: { limit: req.query.limit } });
  });
  app.get('/boom', () => {
    throw new Error('database password is hunter2');
  });
  app.use(errorHandler);
  return app;
}

describe('validate middleware', () => {
  const app = buildTestApp();

  it('passes parsed, coerced and stripped values to the handler', async () => {
    const response = await request(app)
      .post('/echo?limit=5')
      .send({ name: '  Ada  ', role: 'admin' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ body: { name: 'Ada' }, query: { limit: 5 } });
  });

  it('returns 400 with field-level details for invalid input', async () => {
    const response = await request(app).post('/echo?limit=-1').send({ name: '' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'query.limit' }),
        expect.objectContaining({ path: 'body.name' }),
      ]),
    );
  });
});

describe('errorHandler', () => {
  it('returns a generic 500 without exposing the internal error message', async () => {
    const response = await request(buildTestApp()).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
  });
});
