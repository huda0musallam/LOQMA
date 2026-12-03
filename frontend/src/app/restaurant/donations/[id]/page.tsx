import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../../../featurePages.module.css';

export const metadata: Metadata = { title: 'تفاصيل التبرع' };

export default async function DonationDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>إدارة المطعم</p><h1 className={styles.title}>تفاصيل التبرع</h1>
      <p className={styles.lead}>رقم التبرع: <bdi dir="ltr">{id}</bdi></p>
      <div className={styles.notice} role="status">لا يمكن تحميل التفاصيل أو إظهار إجراء حسب الحالة؛ لا يوجد endpoint للتبرع في API الحالية.</div>
      <div className={styles.actions}><Link className={styles.link} href={`/restaurant/donations/${encodeURIComponent(id)}/edit`}>تعديل التبرع</Link><Link className={`${styles.link} ${styles.secondary}`} href="/restaurant/donations">قائمة التبرعات</Link></div>
    </section>
  );
}
