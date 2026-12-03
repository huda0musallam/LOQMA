import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../../featurePages.module.css';

export const metadata: Metadata = { title: 'تبرعات المطعم' };

export default function RestaurantDonationsPage() {
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>إدارة المطعم</p><h1 className={styles.title}>تبرعاتي</h1>
      <p className={styles.lead}>لا توجد بيانات يمكن تحميلها بعد، لأن مسار قائمة تبرعات المطعم غير متوفر في API الحالية.</p>
      <div className={styles.notice} role="status">لن نعرض قائمة فارغة على أنها نتيجة ناجحة أو نستخدم بيانات تجريبية. أضف نقاط API الفعلية لعرض الحالات والتفاصيل.</div>
      <div className={styles.actions}><Link className={styles.link} href="/restaurant/donations/new">إضافة تبرع</Link><Link className={`${styles.link} ${styles.secondary}`} href="/restaurant">لوحة المطعم</Link></div>
    </section>
  );
}
