'use client';

import Link from 'next/link';
import { ErrorState, LoadingState } from '@/components';
import { useAuth } from '@/features/auth/context';
import { getAdminOverview } from '@/features/admin/service';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from './admin.module.css';

const metrics = [
  ['pendingOrganizations', 'جهات بانتظار المراجعة'],
  ['openReports', 'بلاغات مفتوحة'],
  ['donations', 'إجمالي التبرعات'],
  ['reservations', 'إجمالي الحجوزات'],
] as const;

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { state, retry } = useAsync(getAdminOverview);

  return (
    <section className={styles.page}>
      <header className={styles.heading}>
        <h1>لوحة الإدارة</h1>
        <p>مرحباً {user?.fullName}. تابع مراجعة الجهات والبلاغات ونشاط المنصة.</p>
      </header>

      {state.status === 'loading' ? (
        <LoadingState label="جارٍ تحميل ملخص الإدارة…" />
      ) : state.status === 'error' ? (
        <ErrorState message="تعذر تحميل ملخص الإدارة. تحقق من اتصال الخادم ثم أعد المحاولة." onRetry={retry} />
      ) : (
        <>
          <dl className={styles.metrics} aria-label="ملخص المنصة">
            {metrics.map(([key, label]) => (
              <div className={styles.metric} key={key}>
                <dt>{label}</dt>
                <dd>{new Intl.NumberFormat('ar').format(state.data[key])}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.note}>تعكس الأعداد السجلات الحالية في الخادم، ولا تتضمن بيانات تجريبية من الواجهة.</p>
        </>
      )}
      <Link className={styles.reviewLink} href="/admin/organizations">مراجعة الجهات بانتظار الاعتماد</Link>
    </section>
  );
}
