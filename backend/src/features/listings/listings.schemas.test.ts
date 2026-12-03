import { describe, expect, it } from 'vitest';
import { scheduleIssues } from './listings.schemas.js';

function deadlineIssues(now: string, pickupDeadline: string) {
  return scheduleIssues(
    { pickupStartAt: null, preparedAt: null, pickupDeadline: new Date(pickupDeadline) },
    new Date(now),
  ).map((issue) => issue.field);
}

// Surplus food is collected on the day it is offered: the deadline may be any time up to the
// midnight that ends that day in Syria (UTC+3), whatever the server's own time zone is.
describe('pickup deadline: by midnight of the same day in Syria', () => {
  it('accepts a deadline later the same evening', () => {
    expect(deadlineIssues('2026-12-03T09:00:00+03:00', '2026-12-03T23:30:00+03:00')).toEqual([]);
  });

  it('accepts midnight itself', () => {
    expect(deadlineIssues('2026-12-03T09:00:00+03:00', '2026-12-04T00:00:00+03:00')).toEqual([]);
  });

  it('refuses one second past midnight', () => {
    expect(deadlineIssues('2026-12-03T09:00:00+03:00', '2026-12-04T00:00:01+03:00')).toEqual([
      'pickupDeadline',
    ]);
  });

  it('refuses a time that is still "today" in UTC but already tomorrow in Syria', () => {
    // 23:30 in Syria is 20:30 UTC; 22:00 UTC the same UTC day is 01:00 the next day in Syria.
    expect(deadlineIssues('2026-12-03T20:30:00Z', '2026-12-03T22:00:00Z')).toEqual([
      'pickupDeadline',
    ]);
  });

  it('counts the day from Syrian midnight: after it, the limit is the next midnight', () => {
    // 22:30 UTC on the 3rd is 01:30 on the 4th in Syria, so the day ends at 21:00 UTC on the 4th.
    expect(deadlineIssues('2026-12-03T22:30:00Z', '2026-12-04T21:00:00Z')).toEqual([]);
    expect(deadlineIssues('2026-12-03T22:30:00Z', '2026-12-04T21:00:01Z')).toEqual([
      'pickupDeadline',
    ]);
  });

  it('still refuses a deadline in the past', () => {
    expect(deadlineIssues('2026-12-03T09:00:00+03:00', '2026-12-03T08:00:00+03:00')).toEqual([
      'pickupDeadline',
    ]);
  });
});
