'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { cancelDonation, getDonation } from '@/features/food/service';
import { useAsync } from '@/lib/hooks/useAsync';
import { ErrorState, LoadingState, StatusBadge } from '@/components';
import styles from '../../featurePages.module.css';

export function DonationDetail({id}:{id:string}){
 const router=useRouter();const load=useCallback((signal:AbortSignal)=>getDonation(id,signal),[id]);const {state,retry}=useAsync(load);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 async function cancel(){if(!window.confirm('هل تريد إلغاء هذا التبرع؟'))return;setBusy(true);try{await cancelDonation(id);setMessage('أُلغِي التبرع حسب تأكيد الخادم.');router.refresh();retry();}catch(error){setMessage(error instanceof ApiError?error.message:'تعذر إلغاء التبرع.');}finally{setBusy(false);}}
 if(state.status==='loading')return <LoadingState/>;if(state.status==='error')return <ErrorState message="تعذر تحميل تفاصيل التبرع." onRetry={retry}/>;
 const item=state.data;
 return <article className={styles.page}><p className={styles.eyebrow}>تفاصيل المشاركة</p><header className={styles.pageHeading}><h1 className={styles.title}>{item.title}</h1><StatusBadge status={item.status}/></header><p className={styles.lead}>{item.description||'لم يضف المتبرع وصفاً.'}</p>{item.removal&&<aside role="status" className={styles.detailText}><h2>سبب إزالة التبرع</h2><p>{item.removal.reason}</p><p><time dateTime={item.removal.removedAt}>{new Intl.DateTimeFormat('ar-SY',{dateStyle:'full',timeStyle:'short'}).format(new Date(item.removal.removedAt))}</time></p></aside>}<dl className={styles.metricStrip}><div><dt>المتاح</dt><dd>{item.availableQuantity} {item.quantityUnit}</dd></div><div><dt>المحجوز</dt><dd>{item.reservedQuantity}</dd></div><div><dt>الحصص</dt><dd>{item.servings}</dd></div></dl><section className={styles.detailText}><h2>مكونات الطعام</h2><p>{item.ingredients??'غير محددة'}</p><h2>مسببات الحساسية</h2><p>{item.allergens??'لم تُذكر؛ يرجى الاستفسار من المتبرع.'}</p><h2>شروط الحفظ</h2><p>{item.storageConditions??'غير محددة'}</p><h2>موعد الاستلام النهائي</h2><p><time dateTime={item.pickupDeadline}>{new Intl.DateTimeFormat('ar-SY',{dateStyle:'full',timeStyle:'short'}).format(new Date(item.pickupDeadline))}</time></p></section><div className={styles.actions}>{(item.status==='AVAILABLE'||item.status==='RESERVED')&&<Link className={styles.link} href={`/restaurant/donations/${id}/edit`}>تعديل</Link>}{(item.status==='AVAILABLE'||item.status==='RESERVED')&&<button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={()=>void cancel()}>إلغاء التبرع</button>}<Link className={`${styles.link} ${styles.secondary}`} href="/restaurant/donations">العودة للتبرعات</Link></div>{message&&<p role="status">{message}</p>}</article>;
}
