'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { StatusBadge } from '@/components';
import { useAuth } from '@/features/auth/context';
import { apiFieldErrors, apiMessage } from '@/features/auth/form-errors';
import { governorates } from '@/features/locations';
import { normalizeSyrianPhone } from '@/features/auth/types';
import { profileInputSchema, updateProfile, type ProfileUpdate } from '@/features/profile/service';
import styles from './profile.module.css';

type ProfileDraft = {
  establishmentType: '' | 'RESTAURANT' | 'BAKERY';
  phone: string; governorate: string; district: string; neighborhood: string; address: string; buildingDetails: string;
};

function initialDraft(user: NonNullable<ReturnType<typeof useAuth>['user']>): ProfileDraft {
  const org = user.organization;
  return {
    establishmentType: user.role === 'RESTAURANT' || user.role === 'BAKERY' ? user.role : '',
    phone: org?.phone ?? '', governorate: org?.governorate ?? 'DAMASCUS', district: org?.district ?? '',
    neighborhood: org?.neighborhood ?? '', address: org?.address ?? '', buildingDetails: org?.buildingDetails ?? '',
  };
}

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState<ProfileDraft | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const canEdit = user?.organization?.status === 'PENDING';

  useEffect(() => {
    if (!user) return;
    let draft = initialDraft(user);
    try {
      const stored = sessionStorage.getItem(`loqma-profile-draft:${user.id}`);
      if (stored) draft = { ...draft, ...JSON.parse(stored) as Partial<ProfileDraft> };
    } catch { /* A damaged draft is ignored; the server profile remains authoritative. */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(draft);
    setDraftReady(true);
  }, [user]);

  useEffect(() => {
    if (user && form && draftReady) sessionStorage.setItem(`loqma-profile-draft:${user.id}`, JSON.stringify(form));
  }, [draftReady, form, user]);

  if (!user || !form) return null;
  const activeUser = user;
  const activeForm = form;
  const organization = activeUser.organization;

  function change(key: keyof ProfileDraft, value: string) {
    setForm((current) => current ? { ...current, [key]: value } : current);
    setErrors((current) => ({ ...current, [key]: '' }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback('');
    const phone = normalizeSyrianPhone(activeForm.phone);
    if (!phone) {
      setErrors({ phone: 'أدخل رقم هاتف سورياً صالحاً، مثل 0944123456.' });
      return;
    }
    const raw: ProfileUpdate = {
      phone,
      governorate: activeForm.governorate as ProfileUpdate['governorate'],
      district: activeForm.district.trim(),
      neighborhood: activeForm.neighborhood.trim() || null,
      address: activeForm.address.trim(),
      buildingDetails: activeForm.buildingDetails.trim() || null,
      ...(activeUser.accountType === 'DONOR' && activeForm.establishmentType ? { establishmentType: activeForm.establishmentType } : {}),
    };
    if (activeUser.accountType === 'DONOR' && !activeForm.establishmentType) {
      setErrors({ establishmentType: 'اختر نوع المنشأة لإكمال الملف.' });
      return;
    }
    const parsed = profileInputSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const updated = await updateProfile(parsed.data);
      updateUser(updated);
      sessionStorage.removeItem(`loqma-profile-draft:${activeUser.id}`);
      setForm(initialDraft(updated));
      setFeedback('تم حفظ بيانات الجهة. حالة الاعتماد الحالية تظهر كما أرسلها الخادم.');
    } catch (error) {
      setErrors(apiFieldErrors(error));
      setFeedback(apiMessage(error, 'تعذر حفظ بيانات الجهة. حاول مجدداً.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.heading}>
        <p className={styles.kicker}>بيانات الجهة</p>
        <h1>الملف الشخصي</h1>
        <p>{user.profileCompleted ? 'يمكن تعديل الملف ما دامت الجهة قيد المراجعة.' : 'أكمل بيانات الجهة لإتاحة الإجراءات التي تتطلب ملفاً مكتملاً.'}</p>
      </header>
      <div className={styles.identity}>
        <div><span>اسم الجهة</span><strong>{organization?.name}</strong></div>
        <div><span>المسؤول</span><strong>{user.fullName}</strong></div>
        <div><span>البريد الإلكتروني</span><bdi dir="ltr">{user.email}</bdi></div>
        {organization && <div><span>حالة الاعتماد</span><StatusBadge status={organization.status} /></div>}
      </div>
      {organization && organization.status !== 'APPROVED' && (
        <p className={styles.notice} role="status">
          {organization.status === 'PENDING' ? 'الجهة قيد التحقق. إكمال هذا الملف لا يغيّر حالة الاعتماد؛ القرار يصدر من الخادم.' : organization.status === 'REJECTED' ? 'الجهة مرفوضة حالياً. لا يمكن تعديل الملف بعد قرار المراجعة.' : 'الجهة موقوفة حالياً. الإجراءات المقيدة يحددها الخادم.'}
        </p>
      )}
      {organization && (
        <form className={styles.form} onSubmit={submit} noValidate>
          {user.accountType === 'DONOR' && <label>نوع المنشأة
            <select disabled={!canEdit || busy} value={activeForm.establishmentType} onChange={(event) => change('establishmentType', event.target.value)} aria-invalid={Boolean(errors.establishmentType)}>
              <option value="">اختر نوع المنشأة</option><option value="RESTAURANT">مطعم</option><option value="BAKERY">مخبز</option>
            </select>{errors.establishmentType && <small className={styles.error}>{errors.establishmentType}</small>}
          </label>}
          <label>رقم الهاتف
            <input type="tel" dir="ltr" autoComplete="tel" disabled={!canEdit || busy} value={activeForm.phone} onChange={(event) => change('phone', event.target.value)} aria-invalid={Boolean(errors.phone)} />
            {errors.phone && <small className={styles.error}>{errors.phone}</small>}
          </label>
          <label>المحافظة
            <select disabled={!canEdit || busy} value={activeForm.governorate} onChange={(event) => change('governorate', event.target.value)} aria-invalid={Boolean(errors.governorate)}>
              {governorates.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>{errors.governorate && <small className={styles.error}>{errors.governorate}</small>}
          </label>
          <label>المدينة أو المنطقة<input disabled={!canEdit || busy} value={activeForm.district} onChange={(event) => change('district', event.target.value)} aria-invalid={Boolean(errors.district)} />{errors.district && <small className={styles.error}>{errors.district}</small>}</label>
          <label>الحي (اختياري)<input disabled={!canEdit || busy} value={activeForm.neighborhood} onChange={(event) => change('neighborhood', event.target.value)} aria-invalid={Boolean(errors.neighborhood)} />{errors.neighborhood && <small className={styles.error}>{errors.neighborhood}</small>}</label>
          <label>الشارع أو أقرب نقطة دالة<input disabled={!canEdit || busy} value={activeForm.address} onChange={(event) => change('address', event.target.value)} aria-invalid={Boolean(errors.address)} />{errors.address && <small className={styles.error}>{errors.address}</small>}</label>
          <label>تفاصيل البناء (اختياري)<input disabled={!canEdit || busy} value={activeForm.buildingDetails} onChange={(event) => change('buildingDetails', event.target.value)} aria-invalid={Boolean(errors.buildingDetails)} />{errors.buildingDetails && <small className={styles.error}>{errors.buildingDetails}</small>}</label>
          {canEdit && <button className={styles.submit} type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : activeUser.profileCompleted ? 'حفظ بيانات الملف' : 'إكمال الملف وإرساله للمراجعة'}</button>}
          {!canEdit && <p className={styles.locked}>الملف مقفل بعد قرار المراجعة. تعرض هذه الصفحة الحالة الحالية فقط.</p>}
          {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
        </form>
      )}
    </section>
  );
}
