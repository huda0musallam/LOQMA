'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/context';
import { apiFieldErrors, apiMessage } from '@/features/auth/form-errors';
import { LoadingState } from '@/components';
import styles from '../auth.module.css';

function dashboardFor(role: string) {
  if (role === 'CHARITY') return '/charity/dashboard';
  if (role === 'ADMIN') return '/admin';
  return '/restaurant/dashboard';
}

function LoginForm() {
  const { login, status, user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
      setFieldErrors({ email: 'أدخل بريداً إلكترونياً صالحاً.' });
      return;
    }
    if (!password) {
      setFieldErrors({ password: 'أدخل كلمة المرور.' });
      return;
    }
    setBusy(true);
    try {
      const loggedIn = await login(email.trim(), password);
      const target = params.get('returnTo');
      const safeTarget = target?.startsWith('/') && !target.startsWith('//') && !target.startsWith('/login') && !target.startsWith('/register')
        ? target : dashboardFor(loggedIn.role);
      router.replace(safeTarget);
    } catch (reason) {
      setFieldErrors(apiFieldErrors(reason));
      setError(apiMessage(reason, 'تعذر تسجيل الدخول. حاول مرة أخرى.'));
    } finally {
      setBusy(false);
    }
  }

  if (status === 'loading') return <LoadingState label="جارٍ استعادة الجلسة…" />;
  if (status === 'authenticated' && user) return <section className={styles.authPage}><h1>أهلاً بعودتك</h1><p>أنت مسجل الدخول بالفعل.</p><Link className={styles.inlineLink} href={dashboardFor(user.role)}>الانتقال إلى لوحة التحكم</Link></section>;

  return (
    <section className={styles.authPage}>
      <p className={styles.authKicker}>مساحتك في لقمة</p>
      <h1>أهلاً بعودتك.</h1>
      <p className={styles.authLead}>سجّل الدخول لمتابعة التبرعات والاستلامات.</p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <label className={styles.field}>
          <span>البريد الإلكتروني</span>
          <input type="email" name="email" autoComplete="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'login-email-error' : undefined} />
          {fieldErrors.email && <small id="login-email-error" className={styles.error}>{fieldErrors.email}</small>}
        </label>
        <label className={styles.field}>
          <span>كلمة المرور</span>
          <input type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? 'login-password-error' : undefined} />
          <button className={styles.passwordToggle} type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}</button>
          {fieldErrors.password && <small id="login-password-error" className={styles.error}>{fieldErrors.password}</small>}
        </label>
        {error && <p className={styles.formError} role="alert">{error}</p>}
        <button className={styles.submit} type="submit" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}</button>
      </form>
      <p className={styles.secondary}>ليس لديك حساب؟ <Link href="/register">إنشاء حساب جهة</Link></p>
    </section>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<LoadingState />}><LoginForm /></Suspense>;
}
