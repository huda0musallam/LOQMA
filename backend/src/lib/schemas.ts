import { z } from 'zod';

// Generic Zod building blocks shared by features. Messages are Arabic because the frontend
// shows validation messages to users as they are. Domain-specific schemas belong in
// features/<name>/<name>.schemas.ts.

/** Route params with a UUID `id`, e.g. validate({ params: idParamSchema }). */
export const idParamSchema = z.object({ id: z.uuid({ error: 'المعرّف غير صالح.' }) });

/** Spread into a query schema: z.object({ ...paginationShape, status: ... }). */
export const paginationShape = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
};

/** Paginated list response body: sendData(res, page). */
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Prisma skip/take for a page number and size. */
export function toSkipTake(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Required trimmed text with Arabic messages, e.g. requiredText('الاسم', 100). */
export function requiredText(label: string, max: number) {
  return z
    .string({ error: `${label} مطلوب.` })
    .trim()
    .min(1, `${label} مطلوب.`)
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`);
}

/** Optional trimmed text; an empty or missing value becomes null. */
export function optionalText(label: string, max: number) {
  return z
    .string({ error: `${label} يجب أن يكون نصاً.` })
    .trim()
    .max(max, `${label} يجب ألا يتجاوز ${max} حرفاً.`)
    .nullish()
    .transform((value) => (value ? value : null));
}
