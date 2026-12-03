import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { governorateLabels } from '@/features/locations';
import { isMockMode } from '@/config/api-mode';
import { apiAssetUrl } from '@/lib/api/client';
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

export function ApiModeNotice(){return isMockMode()?<p className={styles.mockNotice} role="status">تعمل الواجهة ببيانات تجريبية؛ لا تمثل هذه السجلات تبرعات أو حجوزات حقيقية.</p>:null;}

const statusLabels: Record<string, string> = {
  AVAILABLE: 'متاح', RESERVED: 'تم الحجز', PICKED_UP: 'بانتظار تأكيد الاستلام',
  COMPLETED: 'مكتمل', CANCELLED: 'ملغى', EXPIRED: 'انتهت المهلة', PENDING: 'قيد المراجعة',
  APPROVED: 'معتمدة', REJECTED: 'مرفوضة', SUSPENDED: 'موقوفة',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`${styles.badge} ${styles[`status_${status}`] ?? ''}`}>{statusLabels[status] ?? status}</span>;
}

export type FoodCardData = {
  id: string; title: string; description?: string | null; category: string; imageUrl: string | null;
  availableQuantity: number; quantityUnit: string; pickupDeadline: string; status: string;
  restaurant: { name: string; governorate: string; district: string };
};

export const quantityUnitLabel: Record<string, string> = {
  MEAL: 'وجبة',
  PIECE: 'قطعة',
  KILOGRAM: 'كيلوغرام',
  BUNDLE: 'ربطة',
  BOX: 'صندوق',
};

export const foodCategoryLabel: Record<string, string> = {
  PREPARED_MEALS: 'وجبات محضّرة', BREAD: 'خبز', PASTRIES: 'معجنات', DESSERTS: 'حلويات', OTHER: 'أخرى',
};

export function FoodCard({ donation }: { donation: FoodCardData }) {
  return <article className={styles.foodCard}>
    {donation.imageUrl ? <Image className={styles.foodImage} src={apiAssetUrl(donation.imageUrl)} alt={`صورة ${donation.title}`} width={800} height={600} unoptimized /> : <div className={styles.imageFallback} aria-label="لا تتوفر صورة">لقمة</div>}
      <div className={styles.foodBody}><div className={styles.foodMeta}><span>{foodCategoryLabel[donation.category] ?? 'أخرى'}</span><StatusBadge status={donation.status} /></div>
      <h2>{donation.title}</h2><p>{donation.restaurant.name}</p><p>{governorateLabels[donation.restaurant.governorate]??donation.restaurant.governorate}، {donation.restaurant.district}</p>
      <div className={styles.foodMeta}><span>{donation.availableQuantity} {quantityUnitLabel[donation.quantityUnit] ?? 'وحدة'} متاحة</span><time dateTime={donation.pickupDeadline}>حتى {new Intl.DateTimeFormat('ar', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(donation.pickupDeadline))}</time></div>
      <Link href={`/food/${donation.id}`}>عرض التفاصيل</Link>
    </div>
  </article>;
}
