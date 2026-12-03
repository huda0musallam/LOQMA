import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../../../featurePages.module.css';

export const metadata: Metadata = { title: 'إضافة تبرع' };

export default function NewDonationPage() {
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>إدارة المطعم</p><h1 className={styles.title}>إضافة تبرع</h1>
      <p className={styles.lead}>تعذر تفعيل نموذج الإرسال لأن عقد إنشاء التبرع ومساره غير موجودين في الخادم أو التوثيق الحالي.</p>
      <div className={styles.notice} role="status">لن نطلب بيانات ثم نتجاهلها. عند توفر العقد سنبني الحقول والتحقق وفقه ونوصل الإرسال بعميل API المركزي.</div>
      <div className={styles.actions}><Link className={styles.link} href="/restaurant/donations">العودة إلى التبرعات</Link></div>
    </section>
  );
}
