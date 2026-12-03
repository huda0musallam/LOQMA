'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { NAV_ITEMS } from '@/config/site';
import { useAuth } from '@/features/auth/context';
import styles from './Header.module.css';

function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks() {
  const pathname = usePathname();
  const { user, status } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        menuToggleRef.current?.focus();
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  useEffect(() => setIsOpen(false), [pathname]);
  const dashboardHref = user?.role === 'CHARITY'
    ? '/charity/dashboard'
    : user?.role === 'RESTAURANT' || user?.role === 'BAKERY'
      ? '/restaurant/dashboard'
      : '/profile';

  return (
    <div className={isOpen ? `${styles.navigation} ${styles.navigationOpen}` : styles.navigation}>
      <button
        ref={menuToggleRef}
        type="button"
        className={styles.menuToggle}
        aria-label={isOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
        aria-expanded={isOpen}
        aria-controls="primary-navigation"
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className={styles.menuIcon} aria-hidden="true" />
      </button>
      <nav id="primary-navigation" className={styles.navMenu} aria-label="التنقل الرئيسي">
        <ul className={styles.navList}>
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={active ? `${styles.navLink} ${styles.active}` : styles.navLink}
                  onClick={() => setIsOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
          {status === 'authenticated' && user ? (
            <li className={styles.loginItem}>
              <Link className={styles.joinLink} href={dashboardHref} onClick={() => setIsOpen(false)}>
                لوحة التحكم
              </Link>
            </li>
          ) : status !== 'loading' ? (
            <>
              <li className={styles.loginItem}>
                <Link
                  href="/login"
                  aria-current={isActive(pathname, '/login') ? 'page' : undefined}
                  className={styles.navLink}
                  onClick={() => setIsOpen(false)}
                >
                  تسجيل الدخول
                </Link>
              </li>
              <li>
                <Link className={styles.joinLink} href="/join" onClick={() => setIsOpen(false)}>
                  انضم إلينا
                </Link>
              </li>
            </>
          ) : null}
        </ul>
      </nav>
    </div>
  );
}
