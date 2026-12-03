'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import Link from 'next/link';
import { useAuth } from '@/features/auth/context';
import { createDonation, getDonation, updateDonation, uploadDonationImage, type DonationInput } from '@/features/food/service';
import type { Donation } from '@/features/food/types';
import { useAsync } from '@/lib/hooks/useAsync';
import { ErrorState, LoadingState } from '@/components';
import styles from '../../featurePages.module.css';

const categories = [['PREPARED_MEALS','وجبات محضّرة'],['BREAD','خبز'],['PASTRIES','معجنات'],['DESSERTS','حلويات'],['OTHER','أخرى']];
const units = [['MEAL','وجبة'],['PIECE','قطعة'],['KILOGRAM','كيلوغرام'],['BUNDLE','ربطة'],['BOX','صندوق']];
const localDate = (value?: string | null) => value ? new Date(value).toISOString().slice(0,16) : '';

export function DonationForm({ id }: { id?: string }) {
  const {user}=useAuth();
  const router=useRouter();
  const load=async(signal:AbortSignal)=>id?getDonation(id,signal):null;
  const {state}=useAsync(load);
  const original: Donation|null = state.status==='success' ? state.data : null;
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  if(state.status==='loading')return <LoadingState />;
  if(state.status==='error')return <ErrorState message="تعذر تحميل بيانات التبرع." onRetry={()=>router.refresh()} />;
  if(!id&&(!user?.profileCompleted||user.organization?.status!=='APPROVED'))return <aside className={styles.notice} role="status"><p>يتطلب نشر التبرع إكمال الملف الشخصي واعتماد الجهة من الخادم. يمكنك استكشاف مساحة المتبرع حتى ذلك الحين.</p><Link href="/profile">إكمال الملف الشخصي</Link></aside>;
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    const data=new FormData(event.currentTarget);
    const value={title:String(data.get('title')),description:String(data.get('description')||'')||null,category:String(data.get('category')) as DonationInput['category'],totalQuantity:Number(data.get('totalQuantity')),quantityUnit:String(data.get('quantityUnit')) as DonationInput['quantityUnit'],servings:Number(data.get('servings')),ingredients:String(data.get('ingredients')),allergens:String(data.get('allergens')||'')||null,preparedAt:(data.get('preparedAt')?new Date(String(data.get('preparedAt'))).toISOString():null),storageConditions:String(data.get('storageConditions')||'')||null,pickupStartAt:(data.get('pickupStartAt')?new Date(String(data.get('pickupStartAt'))).toISOString():null),pickupDeadline:new Date(String(data.get('pickupDeadline'))).toISOString()} satisfies DonationInput;
    try{
      let result:Donation;
      if(id){result=await updateDonation(id,value);}else{result=await createDonation(value);}
      const photo=data.get('photo');if(photo instanceof File&&photo.size)result=await uploadDonationImage(result.id,photo);
      router.push(`/restaurant/donations/${result.id}`);router.refresh();
    }catch(reason){setError(reason instanceof ApiError?reason.message:reason instanceof Error?reason.message:'تعذر حفظ التبرع. تحقق من الحقول وحاول مجدداً.');}
    finally{setBusy(false);}
  }
  const field=(name:string,label:string,type='text',required=false,defaultValue='')=><label className={styles.formField} key={name}>{label}<input name={name} type={type} required={required} defaultValue={defaultValue} /></label>;
  return <form className={styles.donationForm} onSubmit={submit}>
    {field('title','عنوان التبرع','text',true,original?.title??'')}
    <label className={styles.formField}>التصنيف<select name="category" defaultValue={original?.category??'PREPARED_MEALS'}>{categories.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
    <label className={styles.formField}>الوصف<textarea name="description" maxLength={1000} defaultValue={original?.description??''}/></label>
    <div className={styles.formGrid}>{field('totalQuantity','الكمية الكلية','number',true,String(original?.totalQuantity??1))}<label className={styles.formField}>وحدة الكمية<select name="quantityUnit" defaultValue={original?.quantityUnit??'MEAL'}>{units.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>{field('servings','عدد الحصص','number',true,String(original?.servings??1))}</div>
    <label className={styles.formField}>المكونات<textarea name="ingredients" required maxLength={1000} defaultValue={original?.ingredients??''}/></label>
    <div className={styles.formGrid}>{field('allergens','مسببات الحساسية','text',false,original?.allergens??'')}{field('storageConditions','شروط الحفظ','text',false,original?.storageConditions??'')}</div>
    <div className={styles.formGrid}>{field('preparedAt','وقت التحضير','datetime-local',false,localDate(original?.preparedAt))}{field('pickupStartAt','بداية الاستلام','datetime-local',false,localDate(original?.pickupStartAt))}{field('pickupDeadline','آخر موعد للاستلام','datetime-local',true,localDate(original?.pickupDeadline))}</div>
    <label className={styles.formField}>صورة الطعام (JPEG أو PNG أو WebP، حتى ٢ ميغابايت)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
    {error&&<p role="alert">{error}</p>}<button className={styles.primaryAction} disabled={busy}>{busy?'جارٍ الحفظ…':id?'حفظ التعديلات':'نشر التبرع'}</button>
  </form>;
}
