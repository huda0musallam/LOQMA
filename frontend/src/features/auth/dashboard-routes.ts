import type { Role } from './types';

export const DASHBOARD_ROUTES: Record<Role, string> = {
  DONOR: '/restaurant/dashboard',
  RESTAURANT: '/restaurant/dashboard',
  BAKERY: '/restaurant/dashboard',
  CHARITY: '/charity/dashboard',
  ADMIN: '/admin',
};

export function dashboardRouteForRole(role: Role): string {
  return DASHBOARD_ROUTES[role];
}
