import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockUpdateProfile } from '@/features/mock/services';
import { governorateSchema, userSchema } from '@/features/auth/types';
import type { User } from '@/features/auth/types';

export const profileInputSchema = z.strictObject({
  establishmentType: z.enum(['RESTAURANT', 'BAKERY']).optional(),
  phone: z.string().min(1).max(30),
  governorate: governorateSchema,
  district: z.string().trim().min(1).max(80),
  neighborhood: z.string().trim().max(80).nullable().optional(),
  address: z.string().trim().min(5).max(250),
  buildingDetails: z.string().trim().max(200).nullable().optional(),
});

export type ProfileUpdate = z.output<typeof profileInputSchema>;

export async function updateProfile(input: ProfileUpdate): Promise<User> {
  if (isMockMode()) return mockUpdateProfile(input);
  return apiRequest('/api/auth/profile', userSchema, { method: 'PUT', body: input });
}
