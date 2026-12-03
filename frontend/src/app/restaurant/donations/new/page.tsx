import type { Metadata } from 'next';
import { DonationForm } from '../DonationForm';
import styles from '../../../featurePages.module.css';

export const metadata: Metadata = { title: 'إضافة تبرع' };
export default function NewDonationPage(){return <section className={styles.page}><p className={styles.eyebrow}>مشاركة الطعام</p><h1 className={styles.title}>تبرع جديد</h1><p className={styles.lead}>أدخل تفاصيل الطعام ووقت الاستلام بوضوح للجمعيات.</p><DonationForm /></section>;}
