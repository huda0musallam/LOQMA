'use client';

import Link from 'next/link';
import { useCallback, useState, type FormEvent } from 'react';
import { ErrorState, LoadingState, StatusBadge } from '@/components';
import { decideAdminOrganization, getAdminOrganization } from '@/features/admin/service';
import { governorateLabels } from '@/features/locations';
import { ApiError } from '@/lib/api/client';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../../admin.module.css';

export default function AdminOrganizationReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [organizationId, setOrganizationId] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal: AbortSignal) => {
    const { id } = await params;
    setOrganizationId(id);
    return getAdminOrganization(id, signal);
  }, [params]);
  const { state, retry } = useAsync(load);

  async function submitDecision(status: 'APPROVED' | 'REJECTED', event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setBusy(true);
    setFeedback('');
    try {
      await decideAdminOrganization(organizationId, status === 'APPROVED' ? { status } : { status, reason });
      setFeedback(status === 'APPROVED' ? 'تم اعتماد الجهة وفق قرار الخادم.' : 'تم رفض الطلب وتسجيل السبب.');
      setReason('');
      retry();
    } catch (error) {
      const message = error instanceof ApiError && error.code === 'PROFILE_INCOMPLETE'
        ? 'لا يمكن اعتماد الجهة قبل إكمال ملفها.'
        : error instanceof ApiError && error.code === 'INVALID_ORGANIZATION_STATUS'
          ? 'تغيرت حالة الجهة. حدّث البيانات قبل اتخاذ قرار جديد.'
          : error instanceof ApiError ? error.message : 'تعذر حفظ القرار. حاول مجدداً.';
      setFeedback(message);
      if (error instanceof ApiError && error.code === 'INVALID_ORGANIZATION_STATUS') retry();
    } finally {
      setBusy(false);
    }
  }

  if (state.status === 'loading') return <LoadingState label="جارٍ تحميل ملف الجهة…" />;
  if (state.status === 'error') return <ErrorState message="تعذر تحميل ملف الجهة." onRetry={retry} />;
  const organization = state.data;
  const canReview = organization.status === 'PENDING';

  return (
    <section className={styles.page}>
      <Link className={styles.backLink} href="/admin/organizations">العودة إلى الجهات بانتظار المراجعة</Link>
      <header className={styles.heading}>
        <div className={styles.organizationHeading}><h1>{organization.name}</h1><StatusBadge status={organization.status} /></div>
        <p>{organization.type === 'CHARITY' ? 'جمعية' : organization.type === 'DONOR' ? 'متبرع بالطعام' : organization.type === 'BAKERY' ? 'مخبز' : 'مطعم'}</p>
      </header>

      <section className={styles.reviewSection} aria-labelledby="organization-data-heading">
        <h2 id="organization-data-heading">بيانات الجهة</h2>
        <dl className={styles.organizationMeta}>
          <div><dt>اكتمال الملف</dt><dd>{organization.profileCompleted ? 'مكتمل' : 'غير مكتمل'}</dd></div>
          <div><dt>الهاتف</dt><dd>{organization.phone ?? 'غير متوفر'}</dd></div>
          <div><dt>المحافظة</dt><dd>{organization.governorate ? governorateLabels[organization.governorate] : 'غير محددة'}</dd></div>
          <div><dt>المنطقة</dt><dd>{organization.district ?? 'غير محددة'}</dd></div>
          <div><dt>الحي</dt><dd>{organization.neighborhood ?? 'غير محدد'}</dd></div>
          <div><dt>العنوان</dt><dd>{organization.address ?? 'غير مكتمل'}</dd></div>
          <div><dt>تفاصيل البناء</dt><dd>{organization.buildingDetails ?? 'لا توجد تفاصيل إضافية'}</dd></div>
        </dl>
      </section>

      <section className={styles.reviewSection} aria-labelledby="organization-members-heading">
        <h2 id="organization-members-heading">ممثلو الجهة</h2>
        <ul className={styles.memberList}>{organization.users.map((member) => <li key={member.id}><strong>{member.fullName}</strong><a href={`mailto:${member.email}`} dir="ltr">{member.email}</a></li>)}</ul>
      </section>

      {organization.history.length > 0 && <section className={styles.reviewSection} aria-labelledby="organization-history-heading">
        <h2 id="organization-history-heading">سجل القرارات</h2>
        <ul className={styles.historyList}>{organization.history.map((entry) => <li key={entry.id}><strong>{entry.type === 'ORGANIZATION_APPROVED' ? 'اعتماد' : entry.type === 'ORGANIZATION_REJECTED' ? 'رفض' : entry.type === 'ORGANIZATION_SUSPENDED' ? 'إيقاف' : 'إزالة تبرع'}</strong><span>{entry.reason ?? 'دون سبب مسجل'}</span><span>بواسطة {entry.admin.fullName}</span><time dateTime={entry.createdAt}>{new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt))}</time></li>)}</ul>
      </section>}

      {canReview ? <section className={styles.reviewSection} aria-labelledby="review-actions-heading">
        <h2 id="review-actions-heading">قرار المراجعة</h2>
        {!organization.profileCompleted && <p className={styles.incompleteNotice}>ملف الجهة غير مكتمل؛ يمكن رفض الطلب مع توضيح السبب، ولا يمكن اعتماده حتى يستكمل بياناته.</p>}
        <label className={styles.reasonField} htmlFor="review-reason">سبب الرفض <span>(مطلوب من ٥ إلى ٥٠٠ حرف)</span>
          <textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} required />
        </label>
        <div className={styles.reviewActions}>
          <form onSubmit={(event) => void submitDecision('APPROVED', event)}><button type="submit" disabled={busy || !organization.profileCompleted}>{busy ? 'جارٍ الحفظ…' : 'اعتماد الحساب'}</button></form>
          <form onSubmit={(event) => void submitDecision('REJECTED', event)}><button className={styles.rejectButton} type="submit" disabled={busy || reason.trim().length < 5}>{busy ? 'جارٍ الحفظ…' : 'رفض الطلب'}</button></form>
        </div>
      </section> : <p className={styles.note}>لا يتاح اتخاذ قرار جديد على هذه الحالة. حالة الحساب المعروضة مرسلة من الخادم.</p>}

      {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
    </section>
  );
}
