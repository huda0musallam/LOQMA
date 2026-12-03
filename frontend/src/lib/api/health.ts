import { z } from 'zod';
import { apiRequest } from './client';

const healthSchema = z.object({
  status: z.literal('ok'),
  uptimeSeconds: z.number(),
  timestamp: z.string(),
});

export type Health = z.infer<typeof healthSchema>;

export function getHealth(signal?: AbortSignal): Promise<Health> {
  return apiRequest('/api/health', healthSchema, { signal });
}
