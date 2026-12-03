'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '@/components';
import { getAdminOrganizations } from '@/features/admin/service';
import { governorateLabels } from '@/features/locations';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../admin.module.css';

const PAGE_SIZE = 20;

export default function AdminOrganizationsPage() {
  const [page, setPage] = useState(1);
  const load = useCallback((signal: AbortSignal) => getAdminOrganizations(page, PAGE_SIZE, signal), [page]);
  const { state, retry } = useAsync(load);

  return (
    <section className={styles.page}>
      <header className={styles.heading}>
        <h1>مراجعة الجهات</h1>
        <p>تحقق من بيانات الجهة قبل اعتماد الحساب. لا يمكن اعتماد ملف غير مكتمل.</p>
      </header>

      {state.status === 'loading' ? <LoadingState label="جارٍ تحميل طلبات المراجعة…" />
        : state.status === 'error' ? <ErrorState message="تعذر تحميل طلبات المراجعة." onRetry={retry} />
          : state.data.items.length === 0 ? <EmptyState title="لا توجد جهات بانتظار المراجعة" description="ستظهر هنا الجهات التي أرسلت ملفاتها للمراجعة." />
            : <>
              <p className={styles.note}>عدد الجهات قيد المراجعة: {new Intl.NumberFormat('ar').format(state.data.total)}</p>
              <div className={styles.organizationList}>
                {state.data.items.map((organization) => (
                  <article className={styles.organizationRow} key={organization.id}>
                    <div className={styles.organizationHeading}>
                      <h2>{organization.name}</h2>
                      <StatusBadge status={organization.status} />
                    </div>
                    <dl className={styles.organizationMeta}>
                      <div><dt>نوع الحساب</dt><dd>{organization.type === 'CHARITY' ? 'جمعية' : organization.type === 'DONOR' ? 'متبرع بالطعام' : organization.type === 'BAKERY' ? 'مخبز' : 'مطعم'}</dd></div>
                      <div><dt>الملف</dt><dd>{organization.profileCompleted ? 'مكتمل' : 'غير مكتمل'}</dd></div>
                      <div><dt>الموقع</dt><dd>{organization.governorate ? governorateLabels[organization.governorate] : 'غير محدد'}{organization.district ? `، ${organization.district}` : ''}</dd></div>
                      <div><dt>تاريخ التسجيل</dt><dd><time dateTime={organization.createdAt}>{new Intl.DateTimeFormat('ar', { dateStyle: 'medium' }).format(new Date(organization.createdAt))}</time></dd></div>
                    </dl>
                    <Link className={styles.reviewLink} href={`/admin/organizations/${organization.id}`}>مراجعة الملف والقرار</Link>
                  </article>
                ))}
              </div>
              <nav className={styles.pagination} aria-label="صفحات الجهات">
                <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>السابق</button>
                <span>الصفحة {new Intl.NumberFormat('ar').format(page)}</span>
                <button type="button" disabled={page * PAGE_SIZE >= state.data.total} onClick={() => setPage((current) => current + 1)}>التالي</button>
              </nav>
            </>}
    </section>
  );
}
