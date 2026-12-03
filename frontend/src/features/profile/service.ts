import { ApiError } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockUpdateProfile } from '@/features/mock/services';
import type { User } from '@/features/auth/types';
export type ProfileUpdate={fullName?:string;phone?:string;organizationName?:string;governorate?:string;district?:string;neighborhood?:string|null;address?:string;buildingDetails?:string|null};
export async function updateProfile(input: ProfileUpdate): Promise<User> {
  if (isMockMode()) return mockUpdateProfile(input);
  throw new ApiError(501, 'ENDPOINT_NOT_IMPLEMENTED', 'تعديل بيانات الجهة غير متاح من الخادم حالياً.');
}
