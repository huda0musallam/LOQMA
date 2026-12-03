import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockGetDonation, mockListDonations } from '@/features/mock/services';
import {
  categorySchema,
  quantityUnitSchema,
  donationSchema,
  donationStatusSchema,
  pageSchema,
  type Donation,
  type Page,
} from './types';
import { governorateSchema } from '@/features/auth/types';

export type DonationQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  category?: z.infer<typeof categorySchema>;
  governorate?: z.infer<typeof governorateSchema>;
  district?: string;
  minQuantity?: number;
  status?: z.infer<typeof donationStatusSchema>;
};
export async function listDonations(query: DonationQuery = {}, signal?:AbortSignal): Promise<Page<Donation>> {
  if(isMockMode())return mockListDonations(query);
  const params=new URLSearchParams(); for(const [key,value] of Object.entries(query)) if(value!==undefined&&value!=='') params.set(key,String(value));
  return apiRequest(`/api/donations${params.size?`?${params.toString()}`:''}`,pageSchema(donationSchema),{signal});
}
export async function getDonation(id:string,signal?:AbortSignal):Promise<Donation>{if(isMockMode())return mockGetDonation(id);return apiRequest(`/api/donations/${encodeURIComponent(id)}`,donationSchema,{signal});}

export const createDonationSchema = z.strictObject({
  title: z.string().trim().min(1).max(120), description: z.string().max(1000).nullable().optional(),
  category: categorySchema, totalQuantity: z.number().int().min(1).max(10_000),
  quantityUnit: quantityUnitSchema, servings: z.number().int().min(1).max(100_000),
  ingredients: z.string().min(1).max(1000), allergens: z.string().max(500).nullable().optional(),
  preparedAt: z.string().datetime({ offset: true }).nullable().optional(), storageConditions: z.string().max(500).nullable().optional(),
  pickupStartAt: z.string().datetime({ offset: true }).nullable().optional(), pickupDeadline: z.string().datetime({ offset: true }),
});
export type DonationInput = z.input<typeof createDonationSchema>;
export async function listMyDonations(page=1,pageSize=20,status?:z.infer<typeof donationStatusSchema>,signal?:AbortSignal):Promise<Page<Donation>> {
  if(isMockMode())return mockListDonations({page,pageSize,status});
  const params=new URLSearchParams({page:String(page),pageSize:String(pageSize)});if(status)params.set('status',status);
  return apiRequest(`/api/donations/my?${params}`,pageSchema(donationSchema),{signal});
}
export async function createDonation(input:DonationInput):Promise<Donation>{
  const body=createDonationSchema.parse(input);return apiRequest('/api/donations',donationSchema,{method:'POST',body});
}
export async function updateDonation(id:string,input:Partial<DonationInput>):Promise<Donation>{
  const body=createDonationSchema.partial().strict().parse(input);return apiRequest(`/api/donations/${encodeURIComponent(id)}`,donationSchema,{method:'PATCH',body});
}
export async function cancelDonation(id:string):Promise<Donation>{return apiRequest(`/api/donations/${encodeURIComponent(id)}/cancel`,donationSchema,{method:'PATCH'});}
export async function uploadDonationImage(id:string,file:File):Promise<Donation>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2_097_152)throw new Error('اختر صورة JPEG أو PNG أو WebP لا يتجاوز حجمها ٢ ميغابايت.');
  return apiRequest(`/api/donations/${encodeURIComponent(id)}/image`,donationSchema,{method:'PUT',rawBody:file,contentType:file.type});
}
export const donationPageSchema = pageSchema(donationSchema);
export const nullableDonationSchema = z.union([donationSchema,z.null()]);
