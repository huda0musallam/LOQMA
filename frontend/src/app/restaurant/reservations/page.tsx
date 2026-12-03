'use client';

import Link from 'next/link';
import { useCallback,useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { handoverReservation,getDonorReservations } from '@/features/reservations/service';
import { ErrorState,LoadingState,StatusBadge,EmptyState } from '@/components';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../../featurePages.module.css';

export default function DonorReservationsPage(){
 const load=useCallback((signal:AbortSignal)=>getDonorReservations(1,50,undefined,signal),[]);const {state,retry}=useAsync(load);const [busy,setBusy]=useState('');const [message,setMessage]=useState('');
 async function confirm(id:string){if(!window.confirm('هل تؤكد تسليم الطعام للجمعية؟'))return;setBusy(id);setMessage('');try{await handoverReservation(id);setMessage('سُجل التسليم من الخادم.');retry();}catch(error){setMessage(error instanceof ApiError?error.message:'تعذر تأكيد التسليم.');}finally{setBusy('');}}
 if(state.status==='loading')return <LoadingState/>;if(state.status==='error')return <ErrorState message="تعذر تحميل الحجوزات." onRetry={retry}/>;
 return <section className={styles.page}><p className={styles.eyebrow}>تنسيق الاستلام</p><h1 className={styles.title}>حجوزات الجمعيات</h1>{message&&<p role="status">{message}</p>}{!state.data.items.length?<EmptyState title="لا توجد حجوزات حالياً" description="ستظهر حجوزات الجمعيات المرتبطة بتبرعاتك هنا."/>:<div className={styles.donationList}>{state.data.items.map(item=><article className={styles.donationRow} key={item.id}><div><h2><Link href={`/restaurant/reservations/${item.id}`}>{item.donation.title}</Link></h2><p>{item.charity.name} · {item.quantity} {item.donation.quantityUnit}</p><StatusBadge status={item.status}/></div>{item.status==='RESERVED'&&<button className={styles.button} disabled={busy===item.id} onClick={()=>void confirm(item.id)}>{busy===item.id?'جارٍ التأكيد…':'تأكيد التسليم'}</button>}</article>)}</div>}</section>;
}
