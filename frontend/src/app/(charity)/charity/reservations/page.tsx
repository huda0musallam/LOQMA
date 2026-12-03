'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { ApiError } from '@/shared/api/client';
import { cancelReservation, getReservations } from '@/features/reservations/service';
import { useAsync } from '@/shared/hooks/useAsync';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '@/shared/components';
import styles from '../charity.module.css';

const filters:[string,string][]=[['','الكل'],['RESERVED','محجوز'],['PICKED_UP','بانتظار تأكيد الاستلام'],['COMPLETED','مكتمل'],['CANCELLED','ملغى'],['EXPIRED','انتهت المهلة']];
export default function ReservationsPage(){
 const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [actionId,setActionId]=useState('');const [actionError,setActionError]=useState('');
 const load=useCallback((signal:AbortSignal)=>getReservations(page,20,status||undefined,signal),[page,status]);const {state,retry}=useAsync(load);
 async function cancel(id:string){if(!window.confirm('هل تريد إلغاء هذا الحجز؟ ستُعاد الكمية المتاحة وفق سياسة المنصة.'))return;setActionId(id);setActionError('');try{await cancelReservation(id);retry();}catch(reason){setActionError(reason instanceof ApiError&&reason.code==='INVALID_RESERVATION_STATUS'?'لا يمكن إلغاء الحجز بعد تأكيد التسليم. حدّث الحالة للاطلاع على آخر المعلومات.':'تعذر إلغاء الحجز. حاول مجدداً.');}finally{setActionId('');}}
 return <section className={styles.page}><header className={styles.heading}><h1>حجوزات الجمعية</h1><p>تابع مواعيد الاستلام وحالة كل حجز.</p></header><nav className={styles.filters} aria-label="تصفية الحجوزات">{filters.map(([value,label])=><button className={styles.filterButton} type="button" key={value} aria-pressed={status===value} onClick={()=>{setStatus(value);setPage(1);}}>{label}</button>)}</nav>
 {actionError&&<p role="alert" className={styles.notice}>{actionError}</p>}{state.status==='loading'?<LoadingState />:state.status==='error'?<ErrorState message="تعذر تحميل الحجوزات. حاول مجدداً." onRetry={retry} />:state.data.items.length===0?<EmptyState title="لا توجد حجوزات في هذه القائمة" description="يمكنك استعراض الطعام المتاح وحجز ما يناسب جمعيتك." action={<Link href="/food">استعراض الطعام</Link>} />:<><div className={styles.list}>{state.data.items.map(item=><article className={styles.item} key={item.id}><div className={styles.itemTitle}><Link href={`/charity/reservations/${item.id}`}>{item.donation.title}</Link><StatusBadge status={item.status}/></div><p>{item.quantity} وحدة · {item.restaurant.name}</p><p>موعد الاستلام النهائي: <time dateTime={item.donation.pickupDeadline}>{new Intl.DateTimeFormat('ar',{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.donation.pickupDeadline))}</time></p><div className={styles.actions}><Link className={`${styles.button} ${styles.secondary}`} href={`/charity/reservations/${item.id}`}>تفاصيل الحجز</Link>{item.status==='RESERVED'&&<button className={styles.button} type="button" disabled={actionId===item.id} onClick={()=>void cancel(item.id)}>{actionId===item.id?'جارٍ الإلغاء…':'إلغاء الحجز'}</button>}</div></article>)}</div><div className={styles.pagination}><button className={styles.button} disabled={page<=1} onClick={()=>setPage(p=>p-1)}>السابق</button><span>الصفحة {new Intl.NumberFormat('ar').format(page)}</span><button className={styles.button} disabled={page*20>=state.data.total} onClick={()=>setPage(p=>p+1)}>التالي</button></div></>}
 </section>;
}
