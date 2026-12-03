import Link from 'next/link';
import styles from './join.module.css';

export default function JoinPage(){return <section className={styles.page}><p className={styles.kicker}>انضم إلينا</p><h1>مكانك في رحلة حفظ الطعام</h1><p>تربط لقمة الجهات المانحة بالجمعيات الخيرية لتنسيق التبرع والاستلام.</p><div className={styles.choices}><article><h2>مطعم أو مخبز</h2><p>سجّل جهتك وقدّم معلومات التبرعات المتاحة للاستلام.</p><Link href="/register">إنشاء حساب جهة مانحة</Link></article><article><h2>جمعية خيرية</h2><p>سجّل جمعيتك لاستعراض التبرعات وحجز الكميات المناسبة.</p><Link href="/register">إنشاء حساب جمعية</Link></article><article><h2>متطوع</h2><p>أرسل طلب اهتمام بالتطوع، وسيتواصل الفريق عند توفر فرصة مناسبة.</p><Link href="/volunteer">تقديم طلب تطوع</Link></article></div></section>;}
