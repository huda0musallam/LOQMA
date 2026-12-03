'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { useAuth } from '@/features/auth/context';
import type { Donation } from '@/features/food/types';
import { createReservation } from '@/features/reservations/service';
import type { Reservation } from '@/features/reservations/types';
import { quantityUnitLabel, StatusBadge } from '@/components';
import styles from './detail.module.css';

export function ReservationPanel({ donation, onChanged }: { donation: Donation; onChanged: () => void }) {
  const { user, status } = useAuth();
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Reservation | null>(null);
  const expired = donation.status === 'EXPIRED';

  if (created) return <section className={styles.success} role="status">
    <h2>تم تأكيد الحجز</h2><p>حُجزت الكمية المطلوبة وفق تأكيد الخادم.</p><StatusBadge status={created.status} />
    <p>رقم الحجز: <bdi dir="ltr">{created.id}</bdi></p><Link href={`/charity/reservations/${created.id}`}>عرض تفاصيل الحجز</Link>
  </section>;
  if (expired || donation.status !== 'AVAILABLE' || donation.availableQuantity < 1) return <section className={styles.notice} role="status">
    <p>{expired ? 'انتهت مهلة الاستلام لهذا التبرع.' : 'لم تعد هناك كمية متاحة لهذا التبرع.'}</p><button type="button" onClick={onChanged}>تحديث التوفر</button>
  </section>;
  if (status === 'loading') return <section className={styles.reserve} role="status">جارٍ التحقق من الحساب…</section>;
  if (status === 'error') return <section className={styles.notice} role="alert">تعذر التحقق من الجلسة. أعد تحميل الصفحة قبل متابعة الحجز.</section>;
  if (!user) return <section className={styles.reserve}><p>سجّل الدخول بحساب جمعية للمتابعة إلى الحجز.</p><Link href={`/login?returnTo=${encodeURIComponent(`/food/${donation.id}?reserve=1`)}`}>تسجيل الدخول للمتابعة</Link></section>;
  if (user.role !== 'CHARITY') return <section className={styles.reserve}>الحجز متاح للجمعيات فقط.</section>;
  if (!user.profileCompleted) return <section className={styles.notice} role="status">أكمل بيانات الجمعية قبل الحجز.<Link href="/profile">إكمال الملف الشخصي</Link></section>;
  if (user.organization?.status !== 'APPROVED') return <section className={styles.notice} role="status">لا يمكن للجمعية الحجز قبل اعتمادها. الحالة الحالية: <StatusBadge status={user.organization?.status ?? 'PENDING'} /></section>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const requested = Number(quantity);
    if (Date.parse(donation.pickupDeadline) <= Date.now()) { setError('انتهت مهلة الاستلام لهذا التبرع.'); return; }
    if (!Number.isInteger(requested) || requested < 1 || requested > donation.availableQuantity) { setError(`اختر كمية من ١ إلى ${donation.availableQuantity}.`); return; }
    if (notes.length > 500) { setError('يجب ألا تتجاوز الملاحظات ٥٠٠ حرف.'); return; }
    setBusy(true);
    try {
      const reservation = await createReservation({ donationId: donation.id, quantity: requested, ...(notes.trim() ? { notes: notes.trim() } : {}) });
      setCreated(reservation);
      onChanged();
    } catch (reason) {
      const messages: Record<string, string> = {
        PROFILE_INCOMPLETE: 'أكمل بيانات الجمعية أولاً.',
        ORGANIZATION_NOT_APPROVED: 'لا يمكن الحجز قبل اعتماد الجمعية.',
        INSUFFICIENT_QUANTITY: 'لم تعد الكمية المطلوبة متاحة.',
        DONATION_UNAVAILABLE: 'لم يعد التبرع متاحاً.',
        DONATION_EXPIRED: 'انتهت مهلة الاستلام لهذا التبرع.',
      };
      setError(reason instanceof ApiError ? messages[reason.code] ?? reason.message : 'تعذر إنشاء الحجز. حاول مجدداً.');
      if (reason instanceof ApiError && reason.status === 409) onChanged();
    } finally { setBusy(false); }
  }

  return <form className={styles.reserve} onSubmit={submit}>
    <h2>احجز هذا التبرع</h2>
    <p>المتاح: {new Intl.NumberFormat('ar-SY').format(donation.availableQuantity)} {quantityUnitLabel[donation.quantityUnit] ?? 'وحدة'}</p>
    <label>الكمية
      <input type="number" min={1} max={donation.availableQuantity} step={1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} />
    </label>
    <label>ملاحظات للمتبرع (اختياري)
      <textarea maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
    </label>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <button disabled={busy} type="submit">{busy ? 'جارٍ إرسال الحجز…' : 'تأكيد الحجز'}</button>
  </form>;
}
