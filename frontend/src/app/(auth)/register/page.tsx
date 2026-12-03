'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { normalizeSyrianPhone, registerSchema, type RegisterInput } from '@/features/auth/types';
import { apiFieldErrors, apiMessage } from '@/features/auth/form-errors';
import { useAuth } from '@/features/auth/context';
import styles from '../auth.module.css';

const initial: RegisterInput = { fullName:'', organizationName:'', email:'', password:'', phone:'', role:'CHARITY', governorate:'DAMASCUS', district:'', neighborhood:null, address:'', buildingDetails:null };
const fields: {key: keyof RegisterInput; label: string; type?: string; autoComplete?: string}[] = [
  {key:'fullName',label:'اسم المسؤول',autoComplete:'name'}, {key:'organizationName',label:'اسم الجهة'},
  {key:'email',label:'البريد الإلكتروني',type:'email',autoComplete:'email'}, {key:'password',label:'كلمة المرور',type:'password',autoComplete:'new-password'},
  {key:'phone',label:'رقم الهاتف',type:'tel',autoComplete:'tel'}, {key:'district',label:'المدينة أو المنطقة'}, {key:'neighborhood',label:'الحي'}, {key:'address',label:'الشارع أو أقرب نقطة علّام'}, {key:'buildingDetails',label:'تفاصيل البناء'},
];

const governorates = [['DAMASCUS','دمشق'],['RIF_DIMASHQ','ريف دمشق'],['ALEPPO','حلب'],['HOMS','حمص'],['HAMA','حماة'],['LATAKIA','اللاذقية'],['TARTUS','طرطوس'],['IDLIB','إدلب'],['RAQQA','الرقة'],['DEIR_EZ_ZOR','دير الزور'],['HASAKAH','الحسكة'],['DARAA','درعا'],['SUWAYDA','السويداء'],['QUNEITRA','القنيطرة']];

export default function RegisterPage() {
  const { register } = useAuth(); const router = useRouter(); const [form,setForm] = useState(initial); const [errors,setErrors] = useState<Record<string,string>>({}); const [formError,setFormError] = useState(''); const [busy,setBusy] = useState(false);
  function update(key: keyof RegisterInput, value: string | null) { setForm(current=>({...current,[key]:value})); setErrors(current=>({...current,[key]:''})); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError('');
    const parsed = registerSchema.safeParse({...form, neighborhood: form.neighborhood || null, buildingDetails: form.buildingDetails || null});
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map(issue=>[String(issue.path[0]),issue.message]))); return; }
    setErrors({}); setBusy(true);
    try { const user=await register({...parsed.data,email:parsed.data.email.toLowerCase(),phone:normalizeSyrianPhone(parsed.data.phone)}); router.replace(user.role==='CHARITY'?'/charity/dashboard':user.role==='ADMIN'?'/':'/restaurant/dashboard'); }
    catch(error) { setErrors(apiFieldErrors(error)); setFormError(apiMessage(error,'تعذر إنشاء الحساب. حاول مرة أخرى.')); }
    finally { setBusy(false); }
  }
  return <><h1>إنشاء حساب</h1><p>سجّل جهة مطعم أو جمعية للانضمام إلى لقمة.</p><form className={styles.form} onSubmit={submit} noValidate>
    <fieldset className={styles.roles}><legend>نوع الجهة</legend>{([['CHARITY','جمعية خيرية'],['RESTAURANT','مطعم'],['BAKERY','مخبز']] as const).map(([value,label])=><label key={value}><input type="radio" name="role" checked={form.role===value} onChange={()=>update('role',value)} /> {label}</label>)}</fieldset>
    <label>المحافظة<select value={form.governorate} onChange={e=>update('governorate',e.target.value)}>{governorates.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select>{errors.governorate&&<span className={styles.error}>{errors.governorate}</span>}</label>
    {fields.map(({key,label,type='text',autoComplete})=><label key={key}>{label}<input type={type} name={key} autoComplete={autoComplete} value={form[key] ?? ''} onChange={e=>update(key,e.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key]?`${key}-error`:undefined} />{errors[key]&&<span id={`${key}-error`} className={styles.error}>{errors[key]}</span>}</label>)}
    {formError&&<p className={styles.error} role="alert">{formError}</p>}<p className={styles.hint}>بعد التسجيل، سيُراجع طلب اعتماد الجهة قبل إتاحة الحجز أو نشر التبرعات.</p>
    <button type="submit" disabled={busy}>{busy?'جارٍ إنشاء الحساب…':'إنشاء الحساب'}</button>
  </form><p className={styles.secondary}>لديك حساب؟ <Link href="/login">تسجيل الدخول</Link></p></>;
}
