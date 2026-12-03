import { z } from 'zod';

export const categorySchema = z.enum(['PREPARED_MEALS','BREAD','PASTRIES','DESSERTS','OTHER']);
export const donationStatusSchema = z.enum(['AVAILABLE','RESERVED','COMPLETED','EXPIRED','CANCELLED']);
export const donationSchema = z.object({
  id:z.string(),title:z.string(),description:z.string(),category:categorySchema,imageUrl:z.string().nullable(),
  totalQuantity:z.number().int().nonnegative(),availableQuantity:z.number().int().nonnegative(),unit:z.string(),servings:z.number().int().nonnegative().nullable(),
  ingredients:z.string().nullable().optional(),allergens:z.string().nullable().optional(),preparedAt:z.string().nullable().optional(),storageConditions:z.string().nullable().optional(),
  pickupStartAt:z.string().nullable().optional(),pickupDeadline:z.string(),status:donationStatusSchema,
  restaurant:z.object({id:z.string(),name:z.string(),governorate:z.string(),district:z.string()}),createdAt:z.string(),
});
export const pageSchema = <T extends z.ZodType>(item: T) => z.object({items:z.array(item),page:z.number().int(),pageSize:z.number().int(),total:z.number().int()});
export type Donation = z.infer<typeof donationSchema>;
export type Page<T> = {items:T[];page:number;pageSize:number;total:number};
