import { z } from 'zod';
export const reservationStatusSchema=z.enum(['RESERVED','PICKED_UP','COMPLETED','CANCELLED','EXPIRED']);
export const reservationSchema=z.object({
 id:z.string(),quantity:z.number().int().positive(),status:reservationStatusSchema,notes:z.string().nullable(),receivedQuantity:z.number().int().nonnegative().nullable(),
 donation:z.object({id:z.string(),title:z.string(),imageUrl:z.string().nullable(),pickupStartAt:z.string().nullable().optional(),pickupDeadline:z.string()}),
 restaurant:z.object({id:z.string(),name:z.string(),phone:z.string(),address:z.string(),governorate:z.string(),district:z.string(),neighborhood:z.string().nullable().optional(),buildingDetails:z.string().nullable().optional()}),
 createdAt:z.string(),pickedUpAt:z.string().nullable().optional(),completedAt:z.string().nullable().optional(),cancelledAt:z.string().nullable(),
});
export type Reservation=z.infer<typeof reservationSchema>;
export const dashboardSchema=z.object({totalReservations:z.number().int().nonnegative(),activeReservations:z.number().int().nonnegative(),completedReservations:z.number().int().nonnegative(),cancelledReservations:z.number().int().nonnegative(),totalMealsCollected:z.number().int().nonnegative(),recentReservations:z.array(reservationSchema)});
export type CharityDashboard=z.infer<typeof dashboardSchema>;
