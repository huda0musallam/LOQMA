'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { getReservation } from '@/features/reservations/service';
import { useAsync } from '@/lib/hooks/useAsync';
import { ErrorState,LoadingState,StatusBadge } from '@/components';
import styles from '../../../featurePages.module.css';

export default function DonorReservationDetail(){
 const {id}=useParams<{id:string}>();const load=useCallback((signal:AbortSignal)=>getReservation(id,signal),[id]);const {state,retry}=useAsync(load);
 if(state.status==='loading')return <LoadingState/>;
 if(state.status==='error')return <section className={styles.page}><ErrorState message="تعذر تحميل الحجز من الخادم." onRetry={retry}/><Link href="/restaurant/reservations">العودة للحجوزات</Link></section>;
 const item=state.data;
 return <section className={styles.page}><p className={styles.eyebrow}>حجز مرتبط بتبرعك</p><h1 className={styles.title}>{item.donation.title}</h1><StatusBadge status={item.status}/><dl className={styles.metricStrip}><div><dt>الجمعية</dt><dd>{item.charity.name}</dd></div><div><dt>الكمية</dt><dd>{item.quantity} {item.donation.quantityUnit}</dd></div><div><dt>تاريخ الحجز</dt><dd>{new Intl.DateTimeFormat('ar-SY',{dateStyle:'medium'}).format(new Date(item.createdAt))}</dd></div></dl><p>تواصل الجمعية: <bdi dir="ltr">{item.charity.phone}</bdi></p><p>موقع الجمعية: {item.charity.governorate}، {item.charity.district}</p><Link href="/restaurant/reservations">العودة للحجوزات</Link></section>;
}
