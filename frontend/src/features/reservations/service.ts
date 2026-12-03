import { ApiError } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import {
  mockCancelReservation,
  mockCharityDashboard,
  mockCreateReservation,
  mockGetReservation,
  mockGetReservations,
} from '@/features/mock/services';
import type { CharityDashboard, Reservation } from './types';

function reservationsUnavailable(signal?: AbortSignal): never {
  if (signal?.aborted) throw signal.reason;
  throw new ApiError(501, 'ENDPOINT_NOT_IMPLEMENTED', 'خدمات الحجز غير متاحة من الخادم حالياً.');
}

export async function createReservation(input: {
  donationId: string;
  quantity: number;
  notes?: string;
}): Promise<Reservation> {
  if (isMockMode()) return mockCreateReservation(input);
  return reservationsUnavailable();
}

export async function getReservations(page = 1, pageSize = 20, status?: string, signal?: AbortSignal) {
  if (isMockMode()) return mockGetReservations(page, pageSize, status);
  return reservationsUnavailable(signal);
}

export async function getReservation(id: string, signal?: AbortSignal): Promise<Reservation> {
  if (isMockMode()) return mockGetReservation(id);
  return reservationsUnavailable(signal);
}

export async function cancelReservation(id: string): Promise<Reservation> {
  if (isMockMode()) return mockCancelReservation(id);
  return reservationsUnavailable();
}

export async function getCharityDashboard(signal?: AbortSignal): Promise<CharityDashboard> {
  if (isMockMode()) return mockCharityDashboard();
  return reservationsUnavailable(signal);
}
