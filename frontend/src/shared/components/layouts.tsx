'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useAuth } from '@/features/auth/context';
import { ApiModeNotice } from '@/shared/components/ui';
import styles from './layouts.module.css';

export function AuthLayout({ children }: { children: ReactNode }) {
  return <div className={styles.auth}><a className={styles.skipLink} href="#auth-content">تجاوز إلى المحتوى</a><Link href="/" className={styles.brand}>لقمة</Link><ApiModeNotice/><main id="auth-content" className={styles.authPanel}>{children}</main></div>;
}

export function DashboardHeader({ title, onMenu, menuRef, menuOpen }: { title: string; onMenu: () => void; menuRef:Ref<HTMLButtonElement>; menuOpen:boolean }) {
  const { user, logout } = useAuth();const [error,setError]=useState('');
  async function handleLogout(){setError('');try{await logout();}catch{setError('تعذر تسجيل الخروج. حاول مجدداً.');}}
  return <header className={styles.header}><button ref={menuRef} className={styles.menuButton} onClick={onMenu} aria-label="فتح القائمة" aria-expanded={menuOpen}>☰</button><h1>{title}</h1><div className={styles.account}><span>{user?.fullName}</span><button onClick={()=>void handleLogout()}>تسجيل الخروج</button></div>{error&&<span role="alert" className={styles.logoutError}>{error}</span>}</header>;
}

export function DashboardLayout({ role, children }: { role: 'CHARITY' | 'RESTAURANT' | 'BAKERY'; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const menuButton=useRef<HTMLButtonElement>(null);const sidebar=useRef<HTMLElement>(null);
  const pathname = usePathname();
  const links: [string, string][] = role === 'CHARITY'
    ? [['/charity/dashboard', 'لوحة الجمعية'], ['/food', 'استعراض الطعام'], ['/charity/reservations', 'حجوزاتي'], ['/profile', 'الملف الشخصي']]
    : [['/restaurant/dashboard', 'لوحة المطعم'], ['/restaurant/donations', 'تبرعاتي'], ['/profile', 'الملف الشخصي']];
  useEffect(()=>{if(!open)return;sidebar.current?.querySelector<HTMLAnchorElement>('a[href]')?.focus();function onKey(event:KeyboardEvent){if(event.key==='Escape'){setOpen(false);menuButton.current?.focus();}}document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey);},[open]);
  return <div className={styles.dashboard}>
    {open && <button className={styles.scrim} aria-label="إغلاق القائمة" onClick={() => setOpen(false)} />}
    <aside ref={sidebar} className={`${styles.sidebar} ${open ? styles.sidebarOpen : ''}`} aria-label="القائمة الرئيسية"><Link className={styles.brand} href="/">لقمة</Link><nav>{links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>)}</nav></aside>
    <section className={styles.mainColumn}><a className={styles.skipLink} href="#dashboard-content">تجاوز إلى المحتوى</a><DashboardHeader title={links.find(([href]) => href === pathname || pathname.startsWith(`${href}/`))?.[1] ?? 'لوحة التحكم'} onMenu={() => setOpen(value=>!value)} menuRef={menuButton} menuOpen={open} /><ApiModeNotice/><main id="dashboard-content" className={styles.content}>{children}</main></section>
  </div>;
}
