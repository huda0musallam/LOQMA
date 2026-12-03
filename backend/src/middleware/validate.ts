import type { RequestHandler } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import type { ParsedQs } from 'qs';
import type { z } from 'zod';
import { HttpError } from '../lib/http.js';

interface RequestSchemas<P, Q, B> {
  params?: P;
  query?: Q;
  body?: B;
}

interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Validates req.params, req.query and req.body against Zod schemas.
 * On success the parsed values replace the originals (unknown keys stripped, values coerced),
 * and handlers declared after it in the same route receive them fully typed:
 *
 *   router.post('/', validate({ body: createItemSchema }), (req, res) => { req.body.name ... });
 *
 * On failure it responds 400 VALIDATION_ERROR with field-level details.
 */
export function validate<
  P extends z.ZodType = z.ZodType<ParamsDictionary>,
  Q extends z.ZodType = z.ZodType<ParsedQs>,
  B extends z.ZodType = z.ZodType<unknown>,
>(
  schemas: RequestSchemas<P, Q, B>,
): RequestHandler<z.output<P>, unknown, z.output<B>, z.output<Q>> {
  return (req, _res, next) => {
    const issues: ValidationIssue[] = [];
    const parsed: Partial<Record<'params' | 'query' | 'body', unknown>> = {};

    for (const part of ['params', 'query', 'body'] as const) {
      const schema: z.ZodType | undefined = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (result.success) {
        parsed[part] = result.data;
      } else {
        issues.push(
          ...result.error.issues.map((issue) => ({
            path: [part, ...issue.path.map(String)].join('.'),
            message: issue.message,
          })),
        );
      }
    }

    if (issues.length > 0) {
      next(
        new HttpError(
          400,
          'VALIDATION_ERROR',
          'البيانات المدخلة غير صحيحة. راجع الحقول المحددة.',
          issues,
        ),
      );
      return;
    }

    // Assigned via defineProperty because Express 5 exposes req.query as a read-only getter;
    // the same is used for params and body to keep one code path.
    for (const [part, value] of Object.entries(parsed)) {
      Object.defineProperty(req, part, {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    next();
  };
}
