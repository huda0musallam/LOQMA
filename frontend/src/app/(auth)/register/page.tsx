'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { registerSchema, type RegisterInput } from '@/features/auth/types';
import { apiFieldErrors, apiMessage } from '@/features/auth/form-errors';
import { useAuth } from '@/features/auth/context';
import styles from '../auth.module.css';

const initial: RegisterInput = {
  fullName: '', organizationName: '', email: '', password: '', accountType: 'CHARITY',
};

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  function update<K extends keyof RegisterInput>(key: K, value: RegisterInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const user = await register(parsed.data);
      router.replace(user.role === 'CHARITY' ? '/charity/dashboard' : '/restaurant/dashboard');
    } catch (error) {
      setErrors(apiFieldErrors(error));
      setFormError(apiMessage(error, 'تعذر إنشاء الحساب. حاول مرة أخرى.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.authPage}>
      <p className={styles.authKicker}>خطوة أولى نحو أثرٍ يمتد</p>
      <h1>أنشئ حساب الجهة</h1>
      <p className={styles.authLead}>ابدأ بالأساسيات، وأكمل بيانات الجهة بعد الدخول.</p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <fieldset className={styles.accountTypes}>
          <legend>نوع الحساب</legend>
          <label className={form.accountType === 'DONOR' ? styles.accountTypeSelected : styles.accountType}>
            <input type="radio" name="accountType" value="DONOR" checked={form.accountType === 'DONOR'} onChange={() => update('accountType', 'DONOR')} />
            <span><strong>متبرع بالطعام</strong><small>مطعم أو مخبز يشارك فائض الطعام</small></span>
          </label>
          <label className={form.accountType === 'CHARITY' ? styles.accountTypeSelected : styles.accountType}>
            <input type="radio" name="accountType" value="CHARITY" checked={form.accountType === 'CHARITY'} onChange={() => update('accountType', 'CHARITY')} />
            <span><strong>جمعية</strong><small>تستعرض التبرعات وتنسّق استلامها</small></span>
          </label>
        </fieldset>
        {[
          { key: 'organizationName', label: 'اسم الجهة', type: 'text', autoComplete: 'organization' },
          { key: 'fullName', label: 'اسم المسؤول', type: 'text', autoComplete: 'name' },
          { key: 'email', label: 'البريد الإلكتروني', type: 'email', autoComplete: 'email', dir: 'ltr' },
          { key: 'password', label: 'كلمة المرور', type: 'password', autoComplete: 'new-password', dir: 'ltr' },
        ].map(({ key, label, type, autoComplete, dir }) => (
          <label className={styles.field} key={key}>
            <span>{label}</span>
            <input
              type={type}
              name={key}
              autoComplete={autoComplete}
              dir={dir}
              value={form[key as keyof RegisterInput]}
              onChange={(event) => update(key as keyof RegisterInput, event.target.value as RegisterInput[keyof RegisterInput])}
              aria-invalid={Boolean(errors[key])}
              aria-describedby={errors[key] ? `${key}-error` : undefined}
            />
            {errors[key] && <small id={`${key}-error`} className={styles.error}>{errors[key]}</small>}
          </label>
        ))}
        {formError && <p className={styles.formError} role="alert">{formError}</p>}
        <button className={styles.submit} type="submit" disabled={busy}>
          {busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب'}
        </button>
      </form>
      <p className={styles.secondary}>لديك حساب؟ <Link href="/login">تسجيل الدخول</Link></p>
    </section>
  );
}
