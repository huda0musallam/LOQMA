'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/context';
import { apiFieldErrors, apiMessage } from '@/features/auth/form-errors';
import { LoadingState } from '@/shared/components';
import styles from '../auth.module.css';

function LoginForm() {
  const { login, status, user } = useAuth(); const router = useRouter(); const params = useSearchParams();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [fieldErrors,setFieldErrors]=useState<Record<string,string>>({});const [showPassword,setShowPassword]=useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');setFieldErrors({});
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) { setFieldErrors({email:'أدخل بريداً إلكترونياً صالحاً'}); return; }
    if (!password) { setFieldErrors({password:'أدخل كلمة المرور'}); return; }
    setBusy(true);
    try { const user = await login(email.trim(), password); const target = params.get('returnTo'); const safeTarget = target?.startsWith('/') && !target.startsWith('//') && !target.startsWith('/login') && !target.startsWith('/register') ? target : user.role === 'CHARITY' ? '/charity/dashboard' : user.role==='ADMIN'?'/': '/restaurant/dashboard'; router.replace(safeTarget); }
    catch (reason) { setFieldErrors(apiFieldErrors(reason));setError(apiMessage(reason, 'تعذر تسجيل الدخول. حاول مرة أخرى.')); }
    finally { setBusy(false); }
  }
  if (status === 'loading') return <LoadingState label="جارٍ استعادة الجلسة…" />;
  if (status === 'authenticated') return <p>أنت مسجل الدخول بالفعل. <Link href={user?.role === 'CHARITY' ? '/charity/dashboard' : '/restaurant/dashboard'}>الانتقال إلى لوحة التحكم</Link></p>;
  return <><h1>تسجيل الدخول</h1><p>أدخل بيانات حسابك للمتابعة.</p><form className={styles.form} onSubmit={submit} noValidate>
    <label>البريد الإلكتروني<input type="email" name="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email?'login-email-error':undefined} />{fieldErrors.email&&<span id="login-email-error" className={styles.error}>{fieldErrors.email}</span>}</label>
    <label>كلمة المرور<input type={showPassword?'text':'password'} name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password?'login-password-error':undefined} /><button className={styles.passwordToggle} type="button" aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?'إخفاء كلمة المرور':'إظهار كلمة المرور'}</button>{fieldErrors.password&&<span id="login-password-error" className={styles.error}>{fieldErrors.password}</span>}</label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button type="submit" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}</button>
  </form><p className={styles.secondary}>ليس لديك حساب؟ <Link href="/register">إنشاء حساب</Link></p></>;
}

export default function LoginPage() { return <Suspense fallback={<LoadingState />}><LoginForm /></Suspense>; }
