import { ApiError } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockVolunteer } from '@/features/mock/services';

export type VolunteerInput = {
  fullName: string;
  phone: string;
  email?: string;
  governorate: string;
  district: string;
  notes?: string;
};

export async function applyAsVolunteer(input: VolunteerInput) {
  if (isMockMode()) return mockVolunteer(input);
  throw new ApiError(501, 'ENDPOINT_NOT_IMPLEMENTED', 'نموذج التطوع غير متاح من الخادم حالياً.');
}
