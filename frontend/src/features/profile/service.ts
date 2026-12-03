import { apiRequest } from '@/shared/api/client';
import { userSchema, type User } from '@/features/auth/types';
export type ProfileUpdate={fullName?:string;phone?:string;organizationName?:string;governorate?:string;district?:string;neighborhood?:string|null;address?:string;buildingDetails?:string|null};
export async function updateProfile(input:ProfileUpdate):Promise<User>{return apiRequest('/api/profile',userSchema,{method:'PATCH',body:input});}
