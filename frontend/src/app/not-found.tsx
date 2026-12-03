import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './statusPage.module.css';

export const metadata: Metadata = { title: 'الصفحة غير موجودة' };

export default function NotFound() {
  return (
    <div className={styles.page}>
      <p className={styles.code}>404</p>
      <h1>الصفحة غير موجودة</h1>
      <p>الصفحة التي تبحث عنها غير موجودة أو تم نقلها.</p>
      <Link href="/">العودة إلى الصفحة الرئيسية</Link>
    </div>
  );
}
