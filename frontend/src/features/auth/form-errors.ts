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
    if (error.code === 'CONFIG_ERROR') return 'إعداد الاتصال بالخادم غير مكتمل.';
    if (error.code === 'NETWORK_ERROR' || error.code === 'SERVER_UNAVAILABLE' || error.code === 'INTERNAL_ERROR') return 'تعذر الاتصال بالخادم حالياً. حاول مجدداً.';
    if (error.code === 'VALIDATION_ERROR') return 'يرجى مراجعة البيانات المدخلة.';
    if (error.code === 'UNAUTHENTICATED') return 'انتهت الجلسة. سجّل الدخول للمتابعة.';
    if (error.code === 'ORGANIZATION_NOT_APPROVED') return 'يجب اعتماد الجهة أولاً لإتمام هذه العملية.';
    return error.message;
  }
  return fallback;
}
