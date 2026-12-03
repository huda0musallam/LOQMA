import Link from 'next/link';
import styles from './RestaurantNavigation.module.css';

export function RestaurantNavigation() {
  return (
    <nav className={styles.navigation} aria-label="إدارة المطعم">
      <Link href="/restaurant" className={styles.brand}>
        مساحة المطعم
      </Link>
      <div className={styles.links}>
        <Link href="/restaurant/donations">التبرعات</Link>
        <Link href="/restaurant/donations/new" className={styles.action}>
          إضافة تبرع
        </Link>
      </div>
    </nav>
  );
}
