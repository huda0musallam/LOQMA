import type { Metadata } from 'next';
import styles from '../../featurePages.module.css';

export const metadata: Metadata = { title: 'من نحن' };

const values = [
  {
    title: 'وضوح المعلومات',
    text: 'تُعرض تفاصيل الطعام والكمية وموعد الاستلام كما يقدمها المتبرع، مع توضيح ما لا نعرفه.',
  },
  {
    title: 'حفظ الكرامة',
    text: 'نركز على التعاون بين الجهات ونحافظ على خصوصية الأشخاص الذين تصل إليهم التبرعات.',
  },
  {
    title: 'أثر موثوق',
    text: 'لا يُحتسب الطعام المعروض أو المحجوز ضمن الأثر؛ الأساس هو ما تؤكد الجمعية استلامه.',
  },
];

export default function AboutPage() {
  return (
    <article className={styles.aboutPage}>
      <header className={styles.aboutHero}>
        <p className={styles.eyebrow}>من نحن</p>
        <h1 className={styles.title}>مسار أوضح من فائض الطعام إلى استلامه</h1>
        <p className={styles.lead}>
          لقمة تنسق بين المطاعم والمخابز التي تعرض فائض الطعام والجمعيات المؤهلة لاستلامه، لتصبح
          المعلومات والحجز والتأكيد أكثر وضوحاً.
        </p>
        <span className={styles.aboutSun} aria-hidden="true" />
      </header>

      <div className={styles.aboutBody}>
        <section className={styles.aboutStory} aria-labelledby="story-heading">
          <p className={styles.eyebrow}>الفكرة</p>
          <h2 id="story-heading">مشاركة منظمة، ومسؤوليات معروفة</h2>
          <p>
            قد يتوفر لدى المطعم أو المخبز طعام فائض في وقت تحتاج فيه الجمعيات إلى طريقة عملية لمعرفة
            ما يمكن استلامه. تساعد لقمة الطرفين على مشاركة تفاصيل التبرع وتنسيق حجزه وتسجيل الكمية
            التي وصلت فعلياً.
          </p>
        </section>

        <section className={styles.aboutPurpose} aria-labelledby="purpose-heading">
          <p className={styles.eyebrow}>رسالتنا</p>
          <h2 id="purpose-heading">تيسير التعاون حول الطعام المتاح</h2>
          <p>
            نعمل على جعل معلومات التبرع والاستلام أسهل وصولاً للجهات المشاركة، مع إبقاء الدقة
            والخصوصية والمسؤولية في صميم التجربة.
          </p>
        </section>

        <section className={styles.aboutPurpose} aria-labelledby="vision-heading">
          <p className={styles.eyebrow}>رؤيتنا</p>
          <h2 id="vision-heading">تنسيق يجعل كل خطوة مفهومة</h2>
          <p>
            نطمح إلى تجربة تساعد الجهات المشاركة على معرفة ما عُرض وما حُجز وما استُلم، من دون مبالغة
            في النتائج أو إخفاء لما لا تتوفر عنه معلومات.
          </p>
        </section>

        <section className={styles.aboutValues} aria-labelledby="values-heading">
          <p className={styles.eyebrow}>مبادئنا</p>
          <h2 id="values-heading">ما يوجّه طريقة عملنا</h2>
          <div className={styles.aboutValueList}>
            {values.map((value, index) => (
              <div className={styles.aboutValue} key={value.title}>
                <span aria-hidden="true">{['٠١', '٠٢', '٠٣'][index]}</span>
                <div>
                  <h3>{value.title}</h3>
                  <p>{value.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <aside className={styles.safetyNote}>
          <h2>مسؤولية سلامة الطعام</h2>
          <p>
            لا تفحص لقمة الطعام ولا تصادق على سلامته. يقدّم المتبرع معلومات دقيقة عن الطعام، وتتحقق
            الجمعية منه عند الاستلام وفق إجراءاتها. تظل المعلومات غير المعروفة موضّحة على أنها غير
            معروفة.
          </p>
        </aside>
      </div>
    </article>
  );
}
