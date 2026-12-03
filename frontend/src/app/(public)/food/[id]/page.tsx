'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { getDonation } from '@/features/food/service';
import { useAsync } from '@/lib/hooks/useAsync';
import { ErrorState, foodCategoryLabel, LoadingState, quantityUnitLabel, StatusBadge } from '@/components';
import { governorateLabels } from '@/features/locations';
import { apiAssetUrl } from '@/lib/api/client';
import { ReservationPanel } from './reservation-panel';
import styles from './detail.module.css';

function unknown(value:string|null|undefined){return value?.trim()||'غير معروف';}
export default function DonationDetailPage(){
 const {id}=useParams<{id:string}>();const load=useCallback((signal:AbortSignal)=>getDonation(id,signal),[id]);const {state,retry}=useAsync(load);
 if(state.status==='loading')return <LoadingState />;if(state.status==='error')return <ErrorState message={state.error.code==='DONATION_NOT_FOUND'?'لم يعد هذا التبرع متاحاً.':'تعذر تحميل تفاصيل التبرع. حاول مجدداً.'} onRetry={retry} />;
 const donation=state.data;
 return <article className={styles.detail}><Link href="/food">العودة إلى التبرعات</Link><div className={styles.columns}><div className={styles.visual}>{donation.imageUrl?<Image src={apiAssetUrl(donation.imageUrl)} alt={`صورة ${donation.title}`} width={1000} height={750} unoptimized />:<div aria-label="لا تتوفر صورة">لقمة</div>}</div><div className={styles.content}><div className={styles.row}><p>{donation.restaurant.name}</p><StatusBadge status={donation.status} /></div><h1>{donation.title}</h1><p>{donation.description ?? ''}</p><dl><div><dt>الفئة</dt><dd>{foodCategoryLabel[donation.category]??'أخرى'}</dd></div><div><dt>الكمية المتاحة</dt><dd>{donation.availableQuantity} {quantityUnitLabel[donation.quantityUnit] ?? donation.quantityUnit}</dd></div><div><dt>عدد الأشخاص الذين تكفيهم</dt><dd>{donation.servings ?? 'غير معروف'}</dd></div><div><dt>المحافظة والمنطقة</dt><dd>{governorateLabels[donation.restaurant.governorate]??donation.restaurant.governorate}، {donation.restaurant.district}</dd></div>{donation.pickupStartAt&&<div><dt>بداية الاستلام</dt><dd><time dateTime={donation.pickupStartAt}>{new Intl.DateTimeFormat('ar',{dateStyle:'medium',timeStyle:'short'}).format(new Date(donation.pickupStartAt))}</time></dd></div>}<div><dt>موعد الاستلام النهائي</dt><dd><time dateTime={donation.pickupDeadline}>{new Intl.DateTimeFormat('ar',{dateStyle:'full',timeStyle:'short'}).format(new Date(donation.pickupDeadline))}</time></dd></div><div><dt>المكونات</dt><dd>{unknown(donation.ingredients)}</dd></div><div><dt>مسببات الحساسية المعروفة</dt><dd>{unknown(donation.allergens)}</dd></div><div><dt>وقت التحضير</dt><dd>{unknown(donation.preparedAt)}</dd></div><div><dt>ظروف التخزين</dt><dd>{unknown(donation.storageConditions)}</dd></div></dl><p className={styles.notice}>المتبرع مسؤول عن دقة المعلومات المقدمة. على الجمعية فحص الطعام عند الاستلام وفق إجراءاتها. لا تفحص لقمة الطعام ولا تضمن سلامته.</p></div></div>
 <ReservationPanel donation={donation} onChanged={retry} />
 </article>;
}
