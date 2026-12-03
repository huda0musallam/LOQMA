import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
const volunteerResponseSchema=z.object({id:z.string(),status:z.literal('PENDING')});
export type VolunteerInput={fullName:string;phone:string;email?:string;governorate:string;district:string;notes?:string};
export async function applyAsVolunteer(input:VolunteerInput){return apiRequest('/api/volunteers',volunteerResponseSchema,{method:'POST',body:input});}
