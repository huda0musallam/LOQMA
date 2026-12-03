import Link from 'next/link';
import Image from 'next/image';
import { APP_NAME, NAV_ITEMS } from '@/config/site';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandBlock}>
          <Link className={styles.brand} href="/" aria-label={`${APP_NAME} - الرئيسية`}>
            <Image src="/assets/logo.png" width={850} height={832} alt="" />
          </Link>
          <p>تنسيق التبرع بالطعام، مع إبقاء المسؤوليات واضحة.</p>
        </div>
        <nav aria-label="روابط الصفحات">
          <ul className={styles.footerLinks}>
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.footerMeta}>
          <p>لقمة لا تفحص الطعام ولا تصادق على سلامته.</p>
          <span>
            © {new Date().getFullYear()} {APP_NAME}
          </span>
        </div>
      </div>
    </footer>
  );
}
