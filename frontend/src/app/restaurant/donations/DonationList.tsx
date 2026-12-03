'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '@/components';
import { listMyDonations } from '@/features/food/service';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from '../../featurePages.module.css';

export function DonationList() {
  const load = useCallback((signal: AbortSignal) => listMyDonations(1, 50, undefined, signal), []);
  const { state, retry } = useAsync(load);
  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') return <ErrorState message="تعذر تحميل التبرعات من الخادم." onRetry={retry} />;
  if (!state.data.items.length) return <EmptyState title="لا توجد تبرعات حتى الآن" description="أضف أول تبرع بعد إكمال بيانات الجهة والحصول على اعتمادها." action={<Link href="/restaurant/donations/new">إنشاء تبرع</Link>} />;
  return <div className={styles.donationList}>{state.data.items.map((donation) => <article className={styles.donationRow} key={donation.id}>
    <div><h2><Link href={`/restaurant/donations/${donation.id}`}>{donation.title}</Link></h2><p>{donation.availableQuantity} متاح من {donation.totalQuantity} · {donation.restaurant.name}</p></div>
    <StatusBadge status={donation.status} />
  </article>)}</div>;
}
