import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { donationSchema, pageSchema, type Donation, type Page } from './types';

export type DonationQuery = {page?:number;pageSize?:number;search?:string;category?:string;governorate?:string;district?:string;status?:string};
export async function listDonations(query: DonationQuery = {}, signal?:AbortSignal): Promise<Page<Donation>> {
  const params=new URLSearchParams(); for(const [key,value] of Object.entries(query)) if(value!==undefined&&value!=='') params.set(key,String(value));
  return apiRequest(`/api/donations${params.size?`?${params.toString()}`:''}`,pageSchema(donationSchema),{signal});
}
export async function getDonation(id:string,signal?:AbortSignal):Promise<Donation>{return apiRequest(`/api/donations/${encodeURIComponent(id)}`,donationSchema,{signal});}
export const donationPageSchema = pageSchema(donationSchema);
export const nullableDonationSchema = z.union([donationSchema,z.null()]);
