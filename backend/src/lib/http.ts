import type { Response } from 'express';

/** Successful responses: `{ "data": ... }`. */
export interface ApiSuccess<T> {
  data: T;
}

/** Error responses: `{ "error": { "code", "message", "details"?, "requestId" } }`. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

/**
 * An expected, client-safe error. Throw it from services or controllers; the central
 * error handler turns it into an ApiErrorBody with the given status.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** One invalid field: `path` is where it is in the request, e.g. `body.email`. */
export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * 400 VALIDATION_ERROR with field-level details. The validate middleware throws it for schema
 * failures; services use it for rules that need stored data as well as the request.
 */
export function validationError(issues: ValidationIssue[]): HttpError {
  return new HttpError(
    400,
    'VALIDATION_ERROR',
    'البيانات المدخلة غير صحيحة. راجع الحقول المحددة.',
    issues,
  );
}

export function sendData<T>(res: Response, data: T, status = 200): void {
  const body: ApiSuccess<T> = { data };
  res.status(status).json(body);
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: ApiErrorBody = {
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
      requestId: res.locals.requestId,
    },
  };
  res.status(status).json(body);
}
