'use client';

import { useAsync } from '@/lib/hooks/useAsync';
import { getImpactToday } from '@/features/impact/service';
import { DailyImpactAnimation } from './DailyImpactAnimation';
import styles from './ImpactExperience.module.css';

const loadImpact = (signal: AbortSignal) => getImpactToday(signal);
const units = [
  ['MEAL', 'وجبة'], ['PIECE', 'قطعة'], ['KILOGRAM', 'كيلوغرام'], ['BUNDLE', 'ربطة'], ['BOX', 'صندوق'],
] as const;

export function ImpactExperience() {
  const { state, retry } = useAsync(loadImpact);
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <p>الأثر الذي يمكن التحقق منه</p>
        <h1>كل لقمة نحفظها،<br />توسّع دائرة الخير.</h1>
        <span>لا يظهر هنا إلا ما أكدت الجمعية استلامه.</span>
      </header>
      <section className={styles.scene} aria-labelledby="today-heading">
        <div className={styles.sceneIntro}><h2 id="today-heading">أثر اليوم</h2>{state.status === 'success' && <time dateTime={state.data.date}>{state.data.date}</time>}</div>
        <DailyImpactAnimation
          meals={state.status === 'success' ? state.data.meals : null}
          status={state.status === 'loading' ? 'loading' : state.status === 'error' ? 'error' : 'unavailable'}
        />
        {state.status === 'error' && <button className={styles.retry} type="button" onClick={retry}>تعذّر تحميل البيانات · أعد المحاولة</button>}
      </section>
      {state.status === 'success' && (
        <section className={styles.received} aria-label="الكميات المستلمة اليوم حسب الوحدة">
          <h2>استلامات اليوم حسب الوحدة</h2>
          <dl>{units.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{new Intl.NumberFormat('ar-SY').format(state.data.received[key])}</dd></div>)}</dl>
          <p>لا نجمع وحدات الطعام المختلفة في رقم واحد. تاريخ اليوم محسوب وفق توقيت سوريا.</p>
        </section>
      )}
    </div>
  );
}
