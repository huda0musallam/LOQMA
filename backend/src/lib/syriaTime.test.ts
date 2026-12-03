import { describe, expect, it } from 'vitest';
import { endOfSyrianDay, startOfSyrianDay, syrianDate } from './syriaTime.js';

// Syria is UTC+3 all year: its day runs from 21:00 UTC to 21:00 UTC.
describe('the Syrian day', () => {
  it('starts and ends at midnight in Syria', () => {
    const now = new Date('2026-12-03T09:00:00+03:00');

    expect(startOfSyrianDay(now).toISOString()).toBe('2026-12-02T21:00:00.000Z');
    expect(endOfSyrianDay(now).toISOString()).toBe('2026-12-03T21:00:00.000Z');
    expect(syrianDate(now)).toBe('2026-12-03');
  });

  it('is already the next day in Syria late in the UTC evening', () => {
    const now = new Date('2026-12-03T22:30:00Z'); // 01:30 on the 4th in Syria

    expect(startOfSyrianDay(now).toISOString()).toBe('2026-12-03T21:00:00.000Z');
    expect(endOfSyrianDay(now).toISOString()).toBe('2026-12-04T21:00:00.000Z');
    expect(syrianDate(now)).toBe('2026-12-04');
  });

  it('puts midnight itself at the start of the new day', () => {
    const midnight = new Date('2026-12-04T00:00:00+03:00');

    expect(startOfSyrianDay(midnight).getTime()).toBe(midnight.getTime());
    expect(syrianDate(midnight)).toBe('2026-12-04');
  });

  it('handles the turn of the year', () => {
    expect(syrianDate(new Date('2026-12-31T21:30:00Z'))).toBe('2027-01-01');
  });
});
