'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { cancelReservation, confirmReservationReceipt, getReservation } from '@/features/reservations/service';
import type { Reservation } from '@/features/reservations/types';
import { ErrorState, LoadingState, StatusBadge } from '@/components';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../../charity.module.css';

export default function ReservationDetailPage(){
 const {id}=useParams<{id:string}>();const [updated,setUpdated]=useState<Reservation|null>(null);const [busy,setBusy]=useState(false);const [feedback,setFeedback]=useState('');const [receivedQuantity,setReceivedQuantity]=useState('');
 const load=useCallback((signal:AbortSignal)=>getReservation(id,signal),[id]);const {state,retry}=useAsync(load);const reservation=updated??(state.status==='success'?state.data:null);
 async function cancel(){if(!reservation||!window.confirm('هل تريد إلغاء هذا الحجز؟'))return;setBusy(true);setFeedback('');try{setUpdated(await cancelReservation(reservation.id));setFeedback('تم إلغاء الحجز.');}catch(reason){setFeedback(reason instanceof ApiError&&reason.code==='INVALID_RESERVATION_STATUS'?'لا يمكن إلغاء الحجز بعد تأكيد التسليم.':'تعذر إلغاء الحجز. حدّث الحالة وحاول مجدداً.');}finally{setBusy(false);}}
 async function receive(){if(!reservation)return;const quantity=Number(receivedQuantity);if(!Number.isInteger(quantity)||quantity<0||quantity>reservation.quantity){setFeedback(`أدخل كمية صحيحة من ٠ إلى ${reservation.quantity}.`);return;}setBusy(true);setFeedback('');try{setUpdated(await confirmReservationReceipt(reservation.id,quantity));setFeedback('تم تسجيل الكمية المستلمة لدى الخادم.');}catch(reason){setFeedback(reason instanceof ApiError?reason.message:'تعذر تسجيل الاستلام.');}finally{setBusy(false);}}
 if(state.status==='loading')return <LoadingState />;if(state.status==='error')return <ErrorState message={state.error.code==='RESERVATION_NOT_FOUND'?'لم نعثر على هذا الحجز.':'تعذر تحميل تفاصيل الحجز. حاول مجدداً.'} onRetry={retry} />;if(!reservation)return <LoadingState />;
 return <section className={styles.page}><Link href="/charity/reservations">العودة إلى الحجوزات</Link><header className={styles.heading}><div className={styles.itemTitle}><h1>{reservation.donation.title}</h1><StatusBadge status={reservation.status}/></div><p>رقم الحجز: <bdi dir="ltr">{reservation.id}</bdi></p></header><dl className={styles.details}><div><dt>الكمية المحجوزة</dt><dd>{reservation.quantity}</dd></div><div><dt>الكمية المستلمة والمؤكدة</dt><dd>{reservation.receivedQuantity??'لم يتم التأكيد بعد'}</dd></div><div><dt>المطعم</dt><dd>{reservation.restaurant.name}</dd></div>{reservation.donation.pickupStartAt&&<div><dt>بداية الاستلام</dt><dd><time dateTime={reservation.donation.pickupStartAt}>{new Intl.DateTimeFormat('ar',{dateStyle:'medium',timeStyle:'short'}).format(new Date(reservation.donation.pickupStartAt))}</time></dd></div>}<div><dt>موعد الاستلام النهائي</dt><dd><time dateTime={reservation.donation.pickupDeadline}>{new Intl.DateTimeFormat('ar',{dateStyle:'full',timeStyle:'short'}).format(new Date(reservation.donation.pickupDeadline))}</time></dd></div>{reservation.status!=='CANCELLED'&&reservation.status!=='EXPIRED'&&<><div><dt>هاتف المطعم</dt><dd><bdi dir="ltr">{reservation.restaurant.phone}</bdi></dd></div><div><dt>عنوان الاستلام</dt><dd>{reservation.restaurant.governorate}، {reservation.restaurant.district}{reservation.restaurant.neighborhood?`، ${reservation.restaurant.neighborhood}`:''}، {reservation.restaurant.address}{reservation.restaurant.buildingDetails?`، ${reservation.restaurant.buildingDetails}`:''}</dd></div></>}</dl>
 {reservation.status==='RESERVED'&&<div className={styles.actions}><button type="button" className={styles.button} disabled={busy} onClick={()=>void cancel()}>إلغاء الحجز</button></div>}
 {reservation.status==='PICKED_UP'&&<form className={styles.actions} onSubmit={(event)=>{event.preventDefault();void receive();}}><label>الكمية التي استلمتها<input type="number" min={0} max={reservation.quantity} step={1} required value={receivedQuantity} onChange={(event)=>setReceivedQuantity(event.target.value)}/></label><button type="submit" className={styles.button} disabled={busy}>تأكيد الاستلام</button></form>}
 {feedback&&<p role="status">{feedback}</p>}{reservation.notes&&<section className={styles.item}><h2>ملاحظات الحجز</h2><p>{reservation.notes}</p></section>}<p className={styles.notice}>على الجمعية فحص الطعام عند الاستلام وفق إجراءاتها. لا تفحص لقمة الطعام ولا تضمن سلامته.</p>
 </section>;
}
