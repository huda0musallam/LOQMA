import Link from 'next/link';
import { APP_NAME } from '@/config/site';
import styles from './Header.module.css';
import { NavLinks } from './NavLinks';

export function Header() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          {APP_NAME}
        </Link>
        <nav aria-label="Main">
          <NavLinks />
        </nav>
      </div>
    </header>
  );
}
