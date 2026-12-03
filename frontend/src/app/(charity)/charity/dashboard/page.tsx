'use client';

import Link from 'next/link';
import { useAuth } from '@/features/auth/context';
import { getCharityDashboard } from '@/features/reservations/service';
import { useAsync } from '@/shared/hooks/useAsync';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '@/shared/components';
import styles from '../charity.module.css';

const loadDashboard=(signal:AbortSignal)=>getCharityDashboard(signal);
export default function CharityDashboardPage(){
 const {user}=useAuth();const {state,retry}=useAsync(loadDashboard);
 return <section className={styles.page}><header className={styles.heading}><h1>لوحة الجمعية</h1><p>مرحباً {user?.fullName}، تابع حجوزات جمعيتك وتحديثاتها.</p></header>
 {user?.organization?.status!=='APPROVED'&&<p className={styles.notice} role="status">حالة اعتماد الجهة: {user?.organization?.status==='SUSPENDED'?'موقوفة':user?.organization?.status==='REJECTED'?'مرفوضة':'قيد المراجعة'}. لن تتمكن الجمعية من حجز التبرعات حتى اعتمادها.</p>}
 {state.status==='loading'?<LoadingState />:state.status==='error'?<ErrorState message="تعذر تحميل إحصاءات الجمعية. حاول مجدداً." onRetry={retry} />:<><dl className={styles.stats}>{[['إجمالي الحجوزات',state.data.totalReservations],['الحجوزات النشطة',state.data.activeReservations],['حجوزات مكتملة',state.data.completedReservations],['وجبات تم تأكيد استلامها',state.data.totalMealsCollected]].map(([label,value])=><div className={styles.stat} key={String(label)}><dt>{label}</dt><dd>{new Intl.NumberFormat('ar').format(Number(value))}</dd></div>)}</dl><section><div className={styles.itemTitle}><h2>أحدث الحجوزات</h2><Link href="/charity/reservations">عرض جميع الحجوزات</Link></div>{state.data.recentReservations.length===0?<EmptyState title="لا توجد حجوزات بعد" description="استعرض التبرعات المتاحة للعثور على ما يناسب جمعيتك." action={<Link href="/food">استعراض الطعام المتاح</Link>} />:<div className={styles.list}>{state.data.recentReservations.map(item=><article className={styles.item} key={item.id}><div className={styles.itemTitle}><Link href={`/charity/reservations/${item.id}`}>{item.donation.title}</Link><StatusBadge status={item.status}/></div><p>{item.quantity} وحدة · {item.restaurant.name}</p><time dateTime={item.createdAt}>{new Intl.DateTimeFormat('ar',{dateStyle:'medium'}).format(new Date(item.createdAt))}</time></article>)}</div>}</section></>}
 </section>;
}
