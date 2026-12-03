import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './statusPage.module.css';

export const metadata: Metadata = { title: 'الصفحة غير موجودة' };

export default function NotFound() {
  return (
    <div className={styles.page}>
      <p className={styles.code}>404</p>
      <h1>الصفحة غير موجودة</h1>
      <p>تعذر العثور على الصفحة المطلوبة، وربما نُقلت أو لم تعد متاحة.</p>
      <Link href="/">العودة إلى الرئيسية</Link>
    </div>
  );
}
