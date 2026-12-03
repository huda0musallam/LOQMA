import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { pageSchema } from '@/features/food/types';
import { dashboardSchema, reservationSchema, type Reservation, type CharityDashboard } from './types';
export async function createReservation(input:{donationId:string;quantity:number;notes?:string}):Promise<Reservation>{return apiRequest('/api/reservations',reservationSchema,{method:'POST',body:input});}
export async function getReservations(page=1,pageSize=20,status?:string,signal?:AbortSignal){const q=new URLSearchParams({page:String(page),pageSize:String(pageSize)});if(status)q.set('status',status);return apiRequest(`/api/reservations/my?${q}`,pageSchema(reservationSchema),{signal});}
export async function getReservation(id:string,signal?:AbortSignal):Promise<Reservation>{return apiRequest(`/api/reservations/${encodeURIComponent(id)}`,reservationSchema,{signal});}
export async function cancelReservation(id:string):Promise<Reservation>{return apiRequest(`/api/reservations/${encodeURIComponent(id)}/cancel`,reservationSchema,{method:'PATCH'});}
export async function confirmReceipt(id:string,receivedQuantity:number):Promise<Reservation>{return apiRequest(`/api/reservations/${encodeURIComponent(id)}/receive`,reservationSchema,{method:'PATCH',body:{receivedQuantity}});}
export async function getCharityDashboard(signal?:AbortSignal):Promise<CharityDashboard>{return apiRequest('/api/charity/dashboard',dashboardSchema,{signal});}
export const reservationNullSchema=z.null();
