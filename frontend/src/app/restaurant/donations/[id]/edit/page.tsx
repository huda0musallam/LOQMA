import type { Metadata } from 'next';
import { DonationForm } from '../../DonationForm';
import styles from '../../../../featurePages.module.css';

export const metadata: Metadata = { title: 'تعديل التبرع' };
export default async function EditDonationPage({params}:{params:Promise<{id:string}>}){const {id}=await params;return <section className={styles.page}><p className={styles.eyebrow}>تحديث التبرع</p><h1 className={styles.title}>تعديل التفاصيل</h1><DonationForm id={id}/></section>;}
