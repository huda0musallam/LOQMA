import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import {
  mockCancelReservation, mockCharityDashboard, mockCreateReservation, mockGetReservation,
  mockGetReservations,
} from '@/features/mock/services';
import { reservationPageSchema, reservationSchema, type CharityDashboard, type Reservation } from './types';

const createSchema = z.strictObject({
  donationId: z.string().uuid(), quantity: z.number().int().min(1).max(10_000), notes: z.string().max(500).nullable().optional(),
});

export async function createReservation(input: z.input<typeof createSchema>): Promise<Reservation> {
  const body = createSchema.parse(input);
  if (isMockMode()) return mockCreateReservation({ donationId: body.donationId, quantity: body.quantity, ...(body.notes ? { notes: body.notes } : {}) });
  return apiRequest('/api/reservations', reservationSchema, { method: 'POST', body });
}

export async function getReservations(page = 1, pageSize = 20, status?: string, signal?: AbortSignal) {
  if (isMockMode()) return mockGetReservations(page, pageSize, status);
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) params.set('status', status);
  return apiRequest(`/api/reservations/my?${params}`, reservationPageSchema, { signal });
}

export async function getReservation(id: string, signal?: AbortSignal): Promise<Reservation> {
  if (isMockMode()) return mockGetReservation(id);
  return apiRequest(`/api/reservations/${encodeURIComponent(id)}`, reservationSchema, { signal });
}

export async function cancelReservation(id: string): Promise<Reservation> {
  if (isMockMode()) return mockCancelReservation(id);
  return apiRequest(`/api/reservations/${encodeURIComponent(id)}/cancel`, reservationSchema, { method: 'PATCH' });
}

export async function handoverReservation(id: string): Promise<Reservation> {
  return apiRequest(`/api/reservations/${encodeURIComponent(id)}/handover`, reservationSchema, { method: 'PATCH' });
}

export async function confirmReservationReceipt(id: string, receivedQuantity: number): Promise<Reservation> {
  return apiRequest(`/api/reservations/${encodeURIComponent(id)}/receive`, reservationSchema, {
    method: 'PATCH', body: { receivedQuantity },
  });
}

async function listAllReservations(signal?: AbortSignal): Promise<Reservation[]> {
  const first = await getReservations(1, 50, undefined, signal);
  const items = [...first.items];
  for (let page = 2; items.length < first.total; page += 1) {
    const next = await getReservations(page, 50, undefined, signal);
    if (next.items.length === 0) break;
    items.push(...next.items);
  }
  return items;
}

export async function getCharityDashboard(signal?: AbortSignal): Promise<CharityDashboard> {
  if (isMockMode()) return mockCharityDashboard();
  const all = await listAllReservations(signal);
  const completed = all.filter((item) => item.status === 'COMPLETED');
  return {
    totalReservations: all.length,
    activeReservations: all.filter((item) => item.status === 'RESERVED' || item.status === 'PICKED_UP').length,
    completedReservations: completed.length,
    totalMealsCollected: completed.reduce((sum, item) => sum + (item.donation.quantityUnit === 'MEAL' ? item.receivedQuantity ?? 0 : 0), 0),
    recentReservations: all.slice(0, 5),
  };
}

export async function getDonorReservations(page = 1, pageSize = 20, status?: string, signal?: AbortSignal) {
  return getReservations(page, pageSize, status, signal);
}
