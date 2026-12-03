import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../../../../featurePages.module.css';

export const metadata: Metadata = { title: 'تعديل التبرع' };

export default async function EditDonationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>إدارة المطعم</p><h1 className={styles.title}>تعديل التبرع</h1>
      <p className={styles.lead}>رقم التبرع: <bdi dir="ltr">{id}</bdi></p>
      <div className={styles.notice} role="status">لا يمكن تحميل البيانات أو التحقق من السماح بالتعديل لأن endpoint التفاصيل والتعديل غير متوفرين في API الحالية.</div>
      <div className={styles.actions}><Link className={styles.link} href={`/restaurant/donations/${encodeURIComponent(id)}`}>تفاصيل التبرع</Link><Link className={`${styles.link} ${styles.secondary}`} href="/restaurant/donations">قائمة التبرعات</Link></div>
    </section>
  );
}
