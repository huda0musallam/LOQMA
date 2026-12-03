import { z } from 'zod';
import { apiRequest } from '@/lib/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockGetDonation, mockListDonations } from '@/features/mock/services';
import {
  categorySchema,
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
export const donationPageSchema = pageSchema(donationSchema);
export const nullableDonationSchema = z.union([donationSchema,z.null()]);
