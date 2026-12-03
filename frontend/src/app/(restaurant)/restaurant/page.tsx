import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../../featurePages.module.css';

export const metadata: Metadata = { title: 'مساحة المطعم' };

export default function RestaurantDashboardPage() {
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>مساحة المطعم</p>
      <h1 className={styles.title}>إدارة التبرعات</h1>
      <p className={styles.lead}>ستظهر هنا ملخصات التبرعات وحالاتها بعد ربط واجهات المطاعم في الخادم.</p>
      <div className={styles.notice} role="status">واجهة API الحالية لا تحتوي على مسارات تسجيل الدخول أو التبرعات. لذلك لا يمكن تحميل بيانات حسابك أو إرسال تغييرات الآن.</div>
      <div className={styles.actions}><Link className={styles.link} href="/restaurant/donations">عرض التبرعات</Link><Link className={`${styles.link} ${styles.secondary}`} href="/restaurant/donations/new">إضافة تبرع</Link></div>
    </section>
  );
}
