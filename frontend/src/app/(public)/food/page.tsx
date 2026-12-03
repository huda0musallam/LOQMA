'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { useAsync } from '@/lib/hooks/useAsync';
import { EmptyState, ErrorState, FoodCard, LoadingState } from '@/components';
import { listDonations } from '@/features/food/service';
import { categorySchema } from '@/features/food/types';
import { governorateSchema } from '@/features/auth/types';
import { governorates } from '@/features/locations';
import styles from './food.module.css';

const categories:[string,string][]=[['','كل الفئات'],['PREPARED_MEALS','وجبات محضّرة'],['BREAD','خبز'],['PASTRIES','معجنات'],['DESSERTS','حلويات'],['OTHER','أخرى']];
export default function FoodPage(){
 const [draft,setDraft]=useState({search:'',governorate:'',district:'',category:'',minimumQuantity:''});const [filters,setFilters]=useState(draft);const [page,setPage]=useState(1);
 const load=useCallback((signal:AbortSignal)=>{
  const category=categorySchema.safeParse(filters.category);
  const governorate=governorateSchema.safeParse(filters.governorate);
  const minimum=Number(filters.minimumQuantity);
  return listDonations({page,pageSize:20,status:'AVAILABLE',...(filters.search.trim()?{search:filters.search.trim()}:{}),...(category.success?{category:category.data}:{}),...(governorate.success?{governorate:governorate.data}:{}),...(filters.district.trim()?{district:filters.district.trim()}:{}),...(Number.isInteger(minimum)&&minimum>0?{minQuantity:minimum}:{})},signal);
 },[filters,page]);const {state,retry}=useAsync(load);
 function filter(event:FormEvent<HTMLFormElement>){event.preventDefault();setPage(1);setFilters({...draft});}
 return <section className={styles.page}><header><p className={styles.kicker}>التبرعات المتاحة</p><h1>طعام ينتظر من يستفيد منه</h1><p>استعرض التبرعات المتاحة في منطقتك وتعرّف على تفاصيل الاستلام.</p></header>
 <form className={styles.filters} onSubmit={filter}><label>ابحث عن تبرع<input maxLength={100} value={draft.search} onChange={e=>setDraft({...draft,search:e.target.value})} /></label><label>الفئة<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{categories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>المحافظة<select value={draft.governorate} onChange={e=>setDraft({...draft,governorate:e.target.value})}><option value="">كل المحافظات</option>{governorates.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label><label>المدينة أو المنطقة<input maxLength={80} value={draft.district} onChange={e=>setDraft({...draft,district:e.target.value})} /></label><label>الحد الأدنى للكمية في النتائج<input type="number" min="1" step="1" value={draft.minimumQuantity} onChange={e=>setDraft({...draft,minimumQuantity:e.target.value})} /></label><button type="submit">تطبيق البحث</button></form>
 {state.status==='loading'?<LoadingState />:state.status==='error'?<ErrorState message="تعذر تحميل التبرعات المتاحة. حاول مجدداً." onRetry={retry} />:(()=>{const visible=state.data.items;return visible.length===0?<EmptyState title="لم نعثر على تبرعات مطابقة" description="جرّب تغيير كلمات البحث أو الكمية المتاحة." />:<><p aria-live="polite">تظهر {new Intl.NumberFormat('ar').format(visible.length)} نتيجة في هذه الصفحة من أصل {new Intl.NumberFormat('ar').format(state.data.total)}.</p><div className={styles.grid}>{visible.map(item=><FoodCard key={item.id} donation={item} />)}</div><nav className={styles.pagination} aria-label="صفحات التبرعات"><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>السابق</button><span>الصفحة {new Intl.NumberFormat('ar').format(page)}</span><button disabled={page*20>=state.data.total} onClick={()=>setPage(p=>p+1)}>التالي</button></nav></>;})()}
 </section>;
}
