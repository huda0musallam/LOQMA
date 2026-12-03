'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useAuth } from '@/features/auth/context';
import { ApiModeNotice, StatusBadge } from '@/components/ui';
import styles from './layouts.module.css';

export function AuthLayout({ children }: { children: ReactNode }) {
  const isCenteredAuth = ['/login', '/register'].includes(usePathname());
  return <div className={styles.auth}>
    <a className={styles.skipLink} href="#main-content">انتقل إلى المحتوى الرئيسي</a>
    {!isCenteredAuth && <><Link href="/" className={styles.brand} aria-label="لقمة، الصفحة الرئيسية">لقمة</Link><ApiModeNotice /></>}
    <div className={`${styles.authLayout} ${isCenteredAuth ? styles.authLayoutCentered : ''}`}>
      {!isCenteredAuth && <aside className={styles.authArt} aria-label="مشاركة الطعام تحفظ النعمة">
        <Image src="/assets/illustrations/shared-meal.png" alt="أيدٍ تتشارك الطعام حول مائدة شامية" width={1368} height={912} sizes="(max-width: 767px) 100vw, 540px" />
        <p>نعمةٌ تُحفظ، وخيرٌ يمتد.</p>
      </aside>}
      <main id="main-content" className={`${styles.authPanel} ${isCenteredAuth ? styles.authPanelCentered : ''}`}>{children}</main>
    </div>
  </div>;
}

export function DashboardHeader({ title, onMenu, menuRef, menuOpen }: { title: string; onMenu: () => void; menuRef:Ref<HTMLButtonElement>; menuOpen:boolean }) {
  const { user, logout } = useAuth();const [error,setError]=useState('');
  async function handleLogout(){setError('');try{await logout();}catch{setError('تعذر تسجيل الخروج. حاول مجدداً.');}}
  return <header className={styles.header}><button ref={menuRef} className={styles.menuButton} onClick={onMenu} aria-label="فتح القائمة" aria-expanded={menuOpen}>☰</button><h1>{title}</h1><div className={styles.account}><span>{user?.fullName}</span><button onClick={()=>void handleLogout()}>تسجيل الخروج</button></div>{error&&<span role="alert" className={styles.logoutError}>{error}</span>}</header>;
}

export function DashboardLayout({ role, children }: { role: 'ADMIN' | 'CHARITY' | 'RESTAURANT' | 'BAKERY'; children: ReactNode }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const menuButton=useRef<HTMLButtonElement>(null);const sidebar=useRef<HTMLElement>(null);
  const pathname = usePathname();
  const links: [string, string][] = role === 'ADMIN'
    ? [['/admin/organizations', 'مراجعة الجهات'], ['/admin', 'لوحة الإدارة']]
    : role === 'CHARITY'
      ? [['/charity/dashboard', 'لوحة الجمعية'], ['/food', 'استعراض الطعام'], ['/charity/reservations', 'حجوزاتي'], ['/profile', 'الملف الشخصي']]
      : [['/restaurant/dashboard', 'لوحة المطعم'], ['/restaurant/donations', 'تبرعاتي'], ['/profile', 'الملف الشخصي']];
  useEffect(()=>{if(!open)return;sidebar.current?.querySelector<HTMLAnchorElement>('a[href]')?.focus();function onKey(event:KeyboardEvent){if(event.key==='Escape'){setOpen(false);menuButton.current?.focus();}}document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey);},[open]);
  return <div className={styles.dashboard}>
    {open && <button className={styles.scrim} aria-label="إغلاق القائمة" onClick={() => setOpen(false)} />}
    <aside ref={sidebar} className={`${styles.sidebar} ${open ? styles.sidebarOpen : ''}`} aria-label="القائمة الرئيسية"><Link className={styles.brand} href="/">لقمة</Link><nav>{links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>)}</nav></aside>
    <section className={styles.mainColumn}><a className={styles.skipLink} href="#dashboard-content">تجاوز إلى المحتوى</a><DashboardHeader title={links.find(([href]) => href === pathname || pathname.startsWith(`${href}/`))?.[1] ?? 'لوحة التحكم'} onMenu={() => setOpen(value=>!value)} menuRef={menuButton} menuOpen={open} />{user?.organization && (!user.profileCompleted || user.organization.status !== 'APPROVED') && <aside className={styles.verificationNotice} role="status"><div><strong>{user.profileCompleted ? 'حالة اعتماد الجهة' : 'أكمل بيانات الجهة'}</strong> {user.profileCompleted && <StatusBadge status={user.organization.status} />}</div><p>{!user.profileCompleted ? 'يمكنك استكشاف لوحة التحكم. أكمل بيانات الجهة لإرسالها إلى المراجعة؛ تبقى الإجراءات المقيدة خاضعة لصلاحيات الخادم.' : user.organization.status === 'PENDING' ? 'الملف مكتمل والجهة قيد المراجعة. يمكنك استكشاف لوحة التحكم، وتبقى الإجراءات المتاحة خاضعة لصلاحيات الخادم.' : user.organization.status === 'REJECTED' ? 'لم تتم الموافقة على الجهة. راجع تفاصيل الحالة قبل متابعة الإجراءات المقيدة.' : user.organization.status === 'SUSPENDED' ? 'حساب الجهة موقوف حالياً. الإجراءات المقيدة غير متاحة لهذا الحساب.' : 'حالة الاعتماد الحالية هي ما أرسله الخادم.'}</p><Link href="/profile">{user.profileCompleted ? 'عرض الملف الشخصي' : 'إكمال بيانات الجهة'}</Link></aside>}<ApiModeNotice/><main id="dashboard-content" className={styles.content}>{children}</main></section>
  </div>;
}
