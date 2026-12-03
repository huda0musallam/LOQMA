import { z } from 'zod';
import { categorySchema, donationStatusSchema, quantityUnitSchema } from '@/features/food/types';
import { governorateSchema } from '@/features/auth/types';

export const reservationStatusSchema = z.enum(['RESERVED', 'PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED']);
export const reservationSchema = z.object({
  id: z.string().uuid(),
  status: reservationStatusSchema,
  quantity: z.number().int().positive(),
  receivedQuantity: z.number().int().nonnegative().nullable(),
  notes: z.string().nullable(),
  donation: z.object({
    id: z.string().uuid(), title: z.string(), category: categorySchema,
    status: donationStatusSchema, quantityUnit: quantityUnitSchema,
    imageUrl: z.string().nullable(), pickupStartAt: z.string().datetime().nullable(),
    pickupDeadline: z.string().datetime(),
  }),
  restaurant: z.object({
    id: z.string().uuid(), name: z.string(), type: z.enum(['RESTAURANT', 'BAKERY']),
    phone: z.string(), governorate: governorateSchema, district: z.string(),
    neighborhood: z.string().nullable(), address: z.string(), buildingDetails: z.string().nullable(),
  }),
  charity: z.object({
    id: z.string().uuid(), name: z.string(), phone: z.string(),
    governorate: governorateSchema, district: z.string(),
  }),
  createdAt: z.string().datetime(),
  pickedUpAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  expiredAt: z.string().datetime().nullable(),
});
export type Reservation = z.infer<typeof reservationSchema>;
export const reservationPageSchema = z.object({
  items: z.array(reservationSchema), page: z.number().int(), pageSize: z.number().int(), total: z.number().int(),
});
export type ReservationPage = z.infer<typeof reservationPageSchema>;
export type CharityDashboard = {
  totalReservations: number;
  activeReservations: number;
  completedReservations: number;
  totalMealsCollected: number;
  recentReservations: Reservation[];
};
