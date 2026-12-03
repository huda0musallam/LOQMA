import type { ReactNode } from 'react';
import styles from './ui.module.css';

export function LoadingState({ label = 'جارٍ التحميل…' }: { label?: string }) {
  return <div className={styles.state} role="status"><span className={styles.spinner} aria-hidden="true" />{label}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <section className={styles.state} aria-live="polite"><h2>{title}</h2><p>{description}</p>{action}</section>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <section className={styles.error} role="alert"><p>{message}</p>{onRetry && <button type="button" onClick={onRetry}>إعادة المحاولة</button>}</section>;
}

const statusLabels: Record<string, string> = {
  AVAILABLE: 'متاح', RESERVED: 'تم الحجز', COLLECTED: 'تم الاستلام', PICKED_UP: 'تم التسليم',
  COMPLETED: 'مكتمل', CANCELLED: 'ملغى', EXPIRED: 'انتهت المهلة', PENDING: 'قيد المراجعة',
  APPROVED: 'معتمدة', REJECTED: 'مرفوضة',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`${styles.badge} ${styles[`status_${status}`] ?? ''}`}>{statusLabels[status] ?? status}</span>;
}

export type FoodCardData = {
  id: string; title: string; description?: string; category: string; imageUrl: string | null;
  availableQuantity: number; pickupDeadline: string; status: string;
  restaurant: { name: string; governorate: string; district: string };
};

const categories: Record<string, string> = {
  COOKED_MEALS: 'وجبات مطبوخة', BAKERY: 'مخبوزات ومعجنات', FRUITS_VEGETABLES: 'خضار وفواكه',
  PACKAGED_FOOD: 'أغذية معبأة', OTHER: 'أخرى',
};

export function FoodCard({ donation }: { donation: FoodCardData }) {
  return <article className={styles.foodCard}>
    {donation.imageUrl ? <img className={styles.foodImage} src={donation.imageUrl} alt={`صورة ${donation.title}`} /> : <div className={styles.imageFallback} aria-label="لا تتوفر صورة">لقمة</div>}
    <div className={styles.foodBody}><div className={styles.foodMeta}><span>{categories[donation.category] ?? donation.category}</span><StatusBadge status={donation.status} /></div>
      <h2>{donation.title}</h2><p>{donation.restaurant.name}</p><p>{donation.restaurant.governorate}، {donation.restaurant.district}</p>
      <div className={styles.foodMeta}><span>{donation.availableQuantity} وجبة متاحة</span><time dateTime={donation.pickupDeadline}>حتى {new Intl.DateTimeFormat('ar', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(donation.pickupDeadline))}</time></div>
      <a href={`/food/${donation.id}`}>عرض التفاصيل</a>
    </div>
  </article>;
}
