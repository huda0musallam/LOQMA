import Link from 'next/link';
import Image from 'next/image';
import { APP_NAME } from '@/config/site';
import styles from './Header.module.css';
import { NavLinks } from './NavLinks';

export function Header() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          <Image src="/assets/logo.png" width={850} height={832} alt={APP_NAME} preload />
        </Link>
        <NavLinks />
      </div>
    </header>
  );
}
