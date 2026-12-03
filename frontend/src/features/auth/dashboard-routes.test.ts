import { describe, expect, it } from 'vitest';
import { dashboardRouteForRole } from './dashboard-routes';

describe('dashboardRouteForRole', () => {
  it.each([
    ['DONOR', '/restaurant/dashboard'],
    ['RESTAURANT', '/restaurant/dashboard'],
    ['BAKERY', '/restaurant/dashboard'],
    ['CHARITY', '/charity/dashboard'],
    ['ADMIN', '/admin'],
  ] as const)('routes %s users to %s', (role, route) => {
    expect(dashboardRouteForRole(role)).toBe(route);
  });
});
