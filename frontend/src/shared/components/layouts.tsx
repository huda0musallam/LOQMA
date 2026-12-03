'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useAuth } from '@/features/auth/context';
import styles from './layouts.module.css';

export function AuthLayout({ children }: { children: ReactNode }) {
  return <main className={styles.auth}><Link href="/" className={styles.brand}>لقمة</Link><div className={styles.authPanel}>{children}</div></main>;
}

export function DashboardHeader({ title, onMenu }: { title: string; onMenu: () => void }) {
  const { user, logout } = useAuth();
  return <header className={styles.header}><button className={styles.menuButton} onClick={onMenu} aria-label="فتح القائمة">☰</button><h1>{title}</h1><div className={styles.account}><span>{user?.fullName}</span><button onClick={() => void logout()}>تسجيل الخروج</button></div></header>;
}

export function DashboardLayout({ role, children }: { role: 'CHARITY' | 'RESTAURANT'; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const links: [string, string][] = role === 'CHARITY'
    ? [['/charity/dashboard', 'لوحة الجمعية'], ['/food', 'استعراض الطعام'], ['/charity/reservations', 'حجوزاتي'], ['/profile', 'الملف الشخصي']]
    : [['/restaurant/dashboard', 'لوحة المطعم'], ['/restaurant/donations', 'تبرعاتي'], ['/profile', 'الملف الشخصي']];
  return <div className={styles.dashboard}>
    {open && <button className={styles.scrim} aria-label="إغلاق القائمة" onClick={() => setOpen(false)} />}
    <aside className={`${styles.sidebar} ${open ? styles.sidebarOpen : ''}`} aria-label="القائمة الرئيسية"><Link className={styles.brand} href="/">لقمة</Link><nav>{links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>)}</nav></aside>
    <section className={styles.mainColumn}><DashboardHeader title={links.find(([href]) => href === pathname)?.[1] ?? 'لوحة التحكم'} onMenu={() => setOpen(true)} /><main className={styles.content}>{children}</main></section>
  </div>;
}
