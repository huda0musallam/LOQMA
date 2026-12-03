import { ApiError } from '@/shared/api/client';

export function apiFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const details = Array.isArray(error.details) ? error.details : [];
  return Object.fromEntries(details.flatMap((detail) => {
    if (!detail || typeof detail !== 'object') return [];
    const item = detail as { path?: unknown; message?: unknown };
    const path = typeof item.path === 'string' ? item.path.split('.').at(-1) : undefined;
    return path && typeof item.message === 'string' ? [[path, item.message]] : [];
  }));
}

export function apiMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
    if (error.code === 'EMAIL_ALREADY_EXISTS') return 'هذا البريد الإلكتروني مستخدم مسبقاً';
    return error.message;
  }
  return fallback;
}
