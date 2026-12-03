import { z } from 'zod';
import { governorateSchema } from '@/features/auth/types';

export const categorySchema = z.enum(['PREPARED_MEALS', 'BREAD', 'PASTRIES', 'DESSERTS', 'OTHER']);
export const quantityUnitSchema = z.enum(['MEAL', 'PIECE', 'KILOGRAM', 'BUNDLE', 'BOX']);
export const donationStatusSchema = z.enum([
  'AVAILABLE',
  'RESERVED',
  'COMPLETED',
  'EXPIRED',
  'CANCELLED',
]);

const restaurantSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.enum(['RESTAURANT', 'BAKERY']),
  governorate: governorateSchema,
  district: z.string(),
});

export const donationSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  category: categorySchema,
  status: donationStatusSchema,
  totalQuantity: z.number().int().positive(),
  availableQuantity: z.number().int().nonnegative(),
  reservedQuantity: z.number().int().nonnegative(),
  quantityUnit: quantityUnitSchema,
  servings: z.number().int().positive(),
  pickupStartAt: z.string().datetime().nullable(),
  pickupDeadline: z.string().datetime(),
  imageUrl: z.string().nullable(),
  restaurant: restaurantSchema,
  createdAt: z.string().datetime(),
  ingredients: z.string().optional(),
  allergens: z.string().nullable().optional(),
  preparedAt: z.string().datetime().nullable().optional(),
  storageConditions: z.string().nullable().optional(),
  removal: z.object({ reason: z.string(), removedAt: z.string().datetime() }).nullable().optional(),
  updatedAt: z.string().datetime().optional(),
});

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  });

export type Donation = z.infer<typeof donationSchema>;
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };
