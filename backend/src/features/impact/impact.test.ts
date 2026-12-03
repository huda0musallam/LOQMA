import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import {
  freezeClock,
  inHours,
  ORIGIN,
  OTHER_CHARITY_ORG,
  resetStore,
  seedListing,
  seedReservation,
} from '../../testing/memoryStore.js';

// Tests never touch a real database: the repository is replaced by the in-memory store in
// testing/memoryStore.ts, which adds up the same rows the real query does.
vi.mock('./impact.repository.js', async () => ({
  impactRepository: (await import('../../testing/memoryStore.js')).impactRepositoryFake,
}));

const app = createApp({ CORS_ORIGINS: [ORIGIN] });

// 09:00 in Syria on 3 December 2026: the day started 9 hours ago.
freezeClock();

const NOTHING = { MEAL: 0, PIECE: 0, KILOGRAM: 0, BUNDLE: 0, BOX: 0 };

/** A receipt the charity confirmed `hoursAgo` hours ago. */
function received(quantityUnit: string, quantity: number, receivedQuantity: number, hoursAgo = 1) {
  return seedReservation(seedListing({ quantityUnit }), {
    status: 'COMPLETED',
    quantity,
    receivedQuantity,
    completedAt: inHours(-hoursAgo),
  });
}

function today() {
  return request(app).get('/api/impact/today');
}

beforeEach(resetStore);

describe('GET /api/impact/today', () => {
  it('is public and may be cached for a minute', async () => {
    const response = await today();

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
  });

  it('returns zero for every unit when nothing was received today', async () => {
    const response = await today();

    expect(response.body).toEqual({
      data: { date: '2026-12-03', meals: 0, received: NOTHING, completedReservations: 0 },
    });
  });

  it('counts what was actually received, not what was reserved', async () => {
    received('MEAL', 20, 18);

    const response = await today();

    expect(response.body.data).toMatchObject({ meals: 18, completedReservations: 1 });
  });

  it('adds up the receipts of the day, of every charity', async () => {
    received('MEAL', 20, 18);
    received('MEAL', 10, 10, 3);
    seedReservation(seedListing(), {
      organizationId: OTHER_CHARITY_ORG,
      status: 'COMPLETED',
      quantity: 5,
      receivedQuantity: 4,
      completedAt: inHours(-2),
    });

    const response = await today();

    expect(response.body.data).toMatchObject({ meals: 32, completedReservations: 3 });
  });

  it('keeps the units apart: kilograms and pieces are never added to the meals', async () => {
    received('MEAL', 20, 18);
    received('KILOGRAM', 6, 5);
    received('PIECE', 40, 40);
    received('BOX', 3, 2);

    const response = await today();

    expect(response.body.data).toEqual({
      date: '2026-12-03',
      meals: 18,
      received: { MEAL: 18, PIECE: 40, KILOGRAM: 5, BUNDLE: 0, BOX: 2 },
      completedReservations: 4,
    });
  });

  it('counts a receipt of zero as a completed reservation that delivered nothing', async () => {
    received('MEAL', 10, 0);

    const response = await today();

    expect(response.body.data).toMatchObject({ meals: 0, completedReservations: 1 });
  });

  it.each(['RESERVED', 'PICKED_UP', 'CANCELLED', 'EXPIRED'])(
    'ignores a reservation that is %s: only a confirmed receipt counts',
    async (status) => {
      seedReservation(seedListing(), { status, quantity: 10 });

      const response = await today();

      expect(response.body.data).toMatchObject({ meals: 0, completedReservations: 0 });
    },
  );

  it('counts the Syrian day: from midnight, not the last 24 hours', async () => {
    received('MEAL', 10, 7, 8.5); // 00:30 today
    received('MEAL', 10, 9, 9.5); // 23:30 yesterday

    const response = await today();

    expect(response.body.data).toMatchObject({ meals: 7, completedReservations: 1 });
  });

  it('does not need a session and ignores one', async () => {
    received('MEAL', 20, 18);

    const response = await today().set('Cookie', 'loqma_session=forged-token');

    expect(response.status).toBe(200);
    expect(response.body.data.meals).toBe(18);
  });
});
