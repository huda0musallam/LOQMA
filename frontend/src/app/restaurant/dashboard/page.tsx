'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { EmptyState, ErrorState, LoadingState } from '@/components';
import { useAuth } from '@/features/auth/context';
import { listMyDonations } from '@/features/food/service';
import { getDonorReservations } from '@/features/reservations/service';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../../featurePages.module.css';

export default function RestaurantDashboardPage(){
 const {user}=useAuth();
 const load=useCallback(async(signal:AbortSignal)=>Promise.all([listMyDonations(1,50,undefined,signal),getDonorReservations(1,50,undefined,signal)]),[]);
 const {state,retry}=useAsync(load);
 return <section className={styles.page}><p className={styles.eyebrow}>مساحة المتبرع</p><h1 className={styles.title}>أهلاً {user?.organization?.name}</h1><p className={styles.lead}>تابع الطعام الذي شاركته وحجوزات الجمعيات.</p>
 {state.status==='loading'?<LoadingState/>:state.status==='error'?<ErrorState message="تعذر تحميل بيانات الجهة من الخادم." onRetry={retry}/>:<><dl className={styles.metricStrip}><div><dt>التبرعات</dt><dd>{state.data[0].total}</dd></div><div><dt>الحجوزات</dt><dd>{state.data[1].total}</dd></div><div><dt>طعام متاح</dt><dd>{state.data[0].items.reduce((n,item)=>n+item.availableQuantity,0)}</dd></div></dl>{state.data[0].items.length===0?<EmptyState title="لم تنشر تبرعاً بعد" description="أضف فائض الطعام المتاح بعد اكتمال اعتماد الجهة." action={<Link href="/restaurant/donations/new">إنشاء تبرع</Link>}/>:<div className={styles.actions}><Link className={styles.link} href="/restaurant/donations">إدارة التبرعات</Link><Link className={`${styles.link} ${styles.secondary}`} href="/restaurant/reservations">متابعة الحجوزات</Link></div>}</>}
 </section>;
}
