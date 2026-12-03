'use client';

import Link from 'next/link';
import { useAsync } from '@/lib/hooks/useAsync';
import { listDonations } from '@/features/food/service';
import { getImpactToday } from '@/features/impact/service';
import { FoodCard } from '@/components';
import { DailyImpactAnimation } from './DailyImpactAnimation';
import styles from './HomeData.module.css';

const loadDonations = (signal: AbortSignal) => listDonations({ page: 1, pageSize: 3, status: 'AVAILABLE' }, signal);
const loadImpact = (signal: AbortSignal) => getImpactToday(signal);

export function HomeImpactData() {
  const impact = useAsync(loadImpact);
  return (
    <div className={styles.impactWrap}>
        <DailyImpactAnimation
          meals={impact.state.status === 'success' ? impact.state.data.meals : null}
          status={impact.state.status === 'loading' ? 'loading' : impact.state.status === 'error' ? 'error' : 'unavailable'}
          compact
        />
        {impact.state.status === 'error' && <button className={styles.retry} type="button" onClick={impact.retry}>إعادة تحميل الأثر</button>}
        {impact.state.status === 'success' && <p className={styles.date}>بيانات اليوم السوري · {impact.state.data.date}</p>}
    </div>
  );
}

export function HomeDonationData() {
  const donations = useAsync(loadDonations);
  return (
      <div className={styles.donations}>
        {donations.state.status === 'loading' && <p role="status">جارٍ تحميل التبرعات المتاحة…</p>}
        {donations.state.status === 'error' && (
          <div className={styles.dataError} role="alert"><p>تعذر تحميل التبرعات. لم نعرض بيانات تجريبية.</p><button type="button" onClick={donations.retry}>إعادة المحاولة</button></div>
        )}
        {donations.state.status === 'success' && donations.state.data.items.length === 0 && (
          <p className={styles.empty} role="status">لا توجد تبرعات متاحة للعرض الآن.</p>
        )}
        {donations.state.status === 'success' && donations.state.data.items.length > 0 && (
          <div className={styles.foodGrid}>{donations.state.data.items.map((donation) => <FoodCard key={donation.id} donation={donation} />)}</div>
        )}
        {donations.state.status === 'success' && donations.state.data.total > 0 && <Link className={styles.allFood} href="/food">عرض جميع التبرعات</Link>}
      </div>
  );
}
