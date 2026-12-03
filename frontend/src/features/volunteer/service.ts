import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockVolunteer } from '@/features/mock/services';
const volunteerResponseSchema=z.object({id:z.string(),status:z.literal('PENDING')});
export type VolunteerInput={fullName:string;phone:string;email?:string;governorate:string;district:string;notes?:string};
export async function applyAsVolunteer(input:VolunteerInput){if(isMockMode())return mockVolunteer(input);return apiRequest('/api/volunteers',volunteerResponseSchema,{method:'POST',body:input});}
