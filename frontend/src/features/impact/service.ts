import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';

export const impactTodaySchema = z.object({
  date: z.string(),
  meals: z.number().int().nonnegative(),
  received: z.object({ MEAL: z.number(), PIECE: z.number(), KILOGRAM: z.number(), BUNDLE: z.number(), BOX: z.number() }),
  completedReservations: z.number().int().nonnegative(),
});
export type ImpactToday = z.infer<typeof impactTodaySchema>;

export function getImpactToday(signal?: AbortSignal) {
  return apiRequest('/api/impact/today', impactTodaySchema, { signal });
}
