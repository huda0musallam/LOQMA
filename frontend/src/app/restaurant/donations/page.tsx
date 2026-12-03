import type { Metadata } from 'next';
import Link from 'next/link';
import { DonationList } from './DonationList';
import styles from '../../featurePages.module.css';

export const metadata: Metadata = { title: 'تبرعاتي' };
export default function RestaurantDonationsPage(){return <section className={styles.page}><header className={styles.pageHeading}><div><p className={styles.eyebrow}>مشاركات الجهة</p><h1 className={styles.title}>تبرعاتي</h1></div><Link className={styles.primaryAction} href="/restaurant/donations/new">إضافة تبرع</Link></header><DonationList /></section>;}
