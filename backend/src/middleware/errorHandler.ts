import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError, sendError } from '../lib/http.js';
import { logger } from '../lib/logger.js';

/** Errors raised by express.json() (malformed JSON, body too large) carry a client-safe status. */
function isClientRequestError(error: unknown): error is { status: number; type?: string } {
  if (typeof error !== 'object' || error === null || !('status' in error)) return false;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500;
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, 'NOT_FOUND', 'المسار المطلوب غير موجود.');
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    sendError(res, error.status, error.code, error.message, error.details);
    return;
  }

  if (isClientRequestError(error)) {
    if (error.status === 413) {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'حجم البيانات المرسلة أكبر من المسموح.');
    } else {
      sendError(res, error.status, 'BAD_REQUEST', 'صيغة الطلب غير صحيحة.');
    }
    return;
  }

  // Unexpected failure: log details server-side only, return a generic message to the client.
  logger.error('unhandled error', {
    requestId: res.locals.requestId,
    method: req.method,
    path: req.originalUrl.split('?')[0],
    error:
      error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack }
        : String(error),
  });
  sendError(res, 500, 'INTERNAL_ERROR', 'حدث خطأ غير متوقع. حاول مجدداً لاحقاً.');
};
