'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { getImpactScene, getImpactSentence, type ImpactScene } from './impactLevels';
import styles from './DailyImpactAnimation.module.css';

type ImpactStatus = 'loading' | 'error' | 'unavailable';

interface DailyImpactAnimationProps {
  meals?: number | null;
  status?: ImpactStatus;
  compact?: boolean;
}

const ARCHITECTURE: Record<Exclude<ImpactScene, 'landscape'>, string> = {
  house: '/assets/impact/house.webp',
  building: '/assets/impact/building.webp',
  village: '/assets/impact/village.webp',
  city: '/assets/impact/city.webp',
};

const numberFormat = new Intl.NumberFormat('ar-SY');
const COUNTER_DURATION_MS = 1500;
const COUNTER_DELAY_MS = 300;

function useReveal(ref: RefObject<HTMLElement | null>) {
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window) || !ref.current) {
      setHasEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setHasEntered(true);
        observer.disconnect();
      },
      { threshold: 0.25 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return hasEntered;
}

export function DailyImpactAnimation({
  meals = null,
  status,
  compact = false,
}: DailyImpactAnimationProps) {
  const rootRef = useRef<HTMLElement>(null);
  const validMeals =
    typeof meals === 'number' && Number.isSafeInteger(meals) && meals >= 0 ? meals : null;
  const hasValue = validMeals !== null;
  const hasEntered = useReveal(rootRef);
  const [displayedMeals, setDisplayedMeals] = useState<number | null>(null);
  const scene = hasValue ? getImpactScene(validMeals) : 'landscape';

  useEffect(() => {
    if (!hasEntered || !hasValue) return;

    const target = validMeals;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !('IntersectionObserver' in window) || target === 0) {
      const frame = window.requestAnimationFrame(() => setDisplayedMeals(target));
      return () => window.cancelAnimationFrame(frame);
    }

    let frame = 0;
    let timeout = 0;
    let startedAt = 0;
    const duration = COUNTER_DURATION_MS;

    const animateCount = (time: number) => {
      if (!startedAt) startedAt = time;
      const progress = Math.min((time - startedAt) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      setDisplayedMeals(Math.round(target * eased));
      if (progress < 1) frame = window.requestAnimationFrame(animateCount);
    };

    timeout = window.setTimeout(() => {
      frame = window.requestAnimationFrame(animateCount);
    }, COUNTER_DELAY_MS);
    return () => {
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
    };
  }, [hasEntered, hasValue, validMeals]);

  const sentence = hasValue
    ? getImpactSentence(validMeals)
    : status === 'loading'
      ? 'جارٍ تحميل بيانات الأثر.'
      : status === 'error'
        ? 'تعذر تحميل بيانات الأثر الآن.'
        : 'ستظهر بيانات الأثر بعد تأكيد الاستلام فعلياً.';

  return (
    <section
      ref={rootRef}
      className={compact ? `${styles.impact} ${styles.compact}` : styles.impact}
      aria-label="أثر الوجبات المستلمة اليوم"
      data-entered={hasEntered}
      data-scene={scene}
      data-has-value={hasValue}
    >
      <p
        className={styles.count}
        aria-live="off"
        aria-label={hasValue ? `${numberFormat.format(validMeals)} وجبة مستلمة اليوم` : sentence}
      >
        <span className={styles.countValue}>
          {hasValue
            ? numberFormat.format(hasEntered ? (displayedMeals ?? validMeals) : validMeals)
            : '—'}
        </span>
        <span className={styles.countLabel}>وجبة مستلمة اليوم</span>
      </p>

      <div className={styles.scene} role="img" aria-label="مشهد رمزي لأثر الطعام">
        <Image
          className={styles.landscape}
          src="/assets/impact/landscape.webp"
          alt=""
          fill
          sizes={compact ? '(max-width: 768px) 100vw, 560px' : '100vw'}
          preload={!compact}
          onError={(event) => {
            event.currentTarget.style.visibility = 'hidden';
          }}
        />
        {hasValue && scene !== 'landscape' && (
          <span className={styles.architecture} data-kind={scene}>
            <Image
              className={styles.architectureBase}
              src={ARCHITECTURE[scene]}
              alt=""
              width={985}
              height={550}
              sizes={compact ? '(max-width: 768px) 70vw, 440px' : '(max-width: 768px) 85vw, 760px'}
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden';
              }}
            />
            <Image
              className={styles.architectureLit}
              src={ARCHITECTURE[scene]}
              alt=""
              aria-hidden="true"
              width={985}
              height={550}
              sizes={compact ? '(max-width: 768px) 70vw, 440px' : '(max-width: 768px) 85vw, 760px'}
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden';
              }}
            />
          </span>
        )}
      </div>

      <p className={styles.sentence} aria-live="polite">
        {sentence}
      </p>
    </section>
  );
}
