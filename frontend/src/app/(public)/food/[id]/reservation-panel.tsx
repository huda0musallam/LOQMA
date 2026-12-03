'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { useAuth } from '@/features/auth/context';
import type { Donation } from '@/features/food/types';
import { createReservation } from '@/features/reservations/service';
import type { Reservation } from '@/features/reservations/types';
import { quantityUnitLabel, StatusBadge } from '@/components';
import styles from './detail.module.css';

export function ReservationPanel({donation,onChanged}:{donation:Donation;onChanged:()=>void}){
 const {user,status}=useAuth();const [quantity,setQuantity]=useState('1');const [notes,setNotes]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [needsRefresh,setNeedsRefresh]=useState(false);const [created,setCreated]=useState<Reservation|null>(null);
 const expired=donation.status==='EXPIRED';
 if(created)return <section className={styles.success} role="status"><h2>تم تأكيد الحجز</h2><p>حُجزت الكمية المطلوبة بنجاح.</p><StatusBadge status={created.status}/><p>رقم الحجز: <bdi dir="ltr">{created.id}</bdi></p><Link href={`/charity/reservations/${created.id}`}>عرض تفاصيل الحجز</Link></section>;
 if(expired||donation.status!=='AVAILABLE'||donation.availableQuantity<1)return <section className={styles.notice} role="status">{expired?'انتهت مهلة الاستلام لهذا التبرع.':'لم تعد هناك كمية متاحة لهذا التبرع.'}<button type="button" onClick={onChanged}>تحديث التوفر</button></section>;
 if(status==='loading')return <section className={styles.reserve}>جارٍ التحقق من الحساب…</section>;
 if(!user)return <section className={styles.reserve}><p>سجّل الدخول بحساب جمعية للمتابعة إلى الحجز.</p><Link href={`/login?returnTo=${encodeURIComponent(`/food/${donation.id}?reserve=1`)}`}>تسجيل الدخول للمتابعة</Link></section>;
 if(user.role!=='CHARITY')return <section className={styles.reserve}>الحجز متاح للجمعيات الخيرية فقط.</section>;
 if(user.organization?.status!=='APPROVED')return <section className={styles.notice} role="status">حساب الجهة {user.organization?.status==='SUSPENDED'?'موقوف':'قيد المراجعة أو غير معتمد'}، ولا يمكنه حجز التبرعات حالياً.</section>;
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setError('');setNeedsRefresh(false);const requested=Number(quantity);if(Date.parse(donation.pickupDeadline)<=Date.now()){setError('انتهت مهلة الاستلام لهذا التبرع.');return;}if(!Number.isInteger(requested)||requested<1||requested>donation.availableQuantity){setError(`اختر كمية من ١ إلى ${donation.availableQuantity}.`);return;}if(notes.length>500){setError('يجب ألا تتجاوز الملاحظات ٥٠٠ حرف.');return;}setBusy(true);try{setCreated(await createReservation({donationId:donation.id,quantity:requested,...(notes.trim()?{notes:notes.trim()}:{})}));}catch(reason){if(reason instanceof ApiError&&reason.status===409){const messages:Record<string,string>={INSUFFICIENT_QUANTITY:'الكمية المطلوبة لم تعد متاحة.',DONATION_UNAVAILABLE:'لم يعد التبرع متاحاً.',DONATION_EXPIRED:'انتهت مهلة الاستلام لهذا التبرع.',ORGANIZATION_NOT_APPROVED:'يجب اعتماد الجمعية قبل الحجز.'};setError(messages[reason.code]||reason.message||'تغيرت حالة التبرع. حدّث البيانات وحاول مجدداً.');setNeedsRefresh(true);}else setError(reason instanceof ApiError&&reason.status>0?reason.message:'تعذر إنشاء الحجز. تحقق من اتصالك وحاول مجدداً.');}finally{setBusy(false);}}
 return <form className={styles.reserve} onSubmit={submit}><h2>حجز هذا التبرع</h2><label>الكمية ({quantityUnitLabel[donation.quantityUnit] ?? donation.quantityUnit})<input type="number" min={1} max={donation.availableQuantity} step={1} value={quantity} onChange={e=>setQuantity(e.target.value)} /></label><label>ملاحظات (اختياري)<textarea maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)} /></label>{error&&<p role="alert" className={styles.error}>{error}</p>}{needsRefresh&&<button type="button" onClick={()=>{setNeedsRefresh(false);onChanged();}}>تحديث التوفر</button>}<button disabled={busy} type="submit">{busy?'جارٍ تأكيد الحجز…':'تأكيد الحجز'}</button></form>;
}
