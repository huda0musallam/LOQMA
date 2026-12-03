import Link from 'next/link';
import { DailyImpactAnimation } from '../_components/DailyImpactAnimation';
import { HomeIllustration } from '../_components/HomeIllustration';
import styles from './page.module.css';

const steps = [
  {
    number: '١',
    title: 'يعرض المتبرع الفائض',
    description: 'يشارك المطعم أو المخبز تفاصيل الطعام والكمية ووقت الاستلام.',
  },
  {
    number: '٢',
    title: 'تحجز الجمعية الكمية',
    description: 'تطّلع الجمعية على المعلومات المتاحة وتحجز ما يناسب احتياجها.',
  },
  {
    number: '٣',
    title: 'يُؤكَّد الاستلام',
    description: 'تؤكد الجمعية الكمية التي استلمتها ليُحتسب الأثر على أساس واضح.',
  },
];

const faqs = [
  {
    question: 'من يمكنه استخدام لقمة؟',
    answer:
      'تربط المنصة المطاعم والمخابز التي تعرض فائض الطعام بالجمعيات الخيرية التي تحجزه وتنسق استلامه.',
  },
  {
    question: 'هل تفحص لقمة الطعام أو تضمن سلامته؟',
    answer:
      'لا. لقمة تنسق عرض التبرع واستلامه ولا تفحص الطعام أو تصادق على سلامته. يقدّم المتبرع معلومات دقيقة، وتتحقق الجمعية من التبرع عند الاستلام وفق إجراءاتها.',
  },
  {
    question: 'متى يُحتسب أثر التبرع؟',
    answer:
      'بعد تأكيد الجمعية للكمية التي استلمتها فعلياً؛ لا تُحتسب الكميات المعروضة أو المحجوزة وحدها ضمن الأثر.',
  },
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowMark} aria-hidden="true" />
              منصة لتنسيق التبرع بالطعام
            </p>
            <h1 id="home-heading" className={styles.heroTitle}>
              فائض اليوم،
              <br />
              <span>فرصة لوجبة جديدة.</span>
            </h1>
            <p className={styles.heroLead}>
              نسهّل على المطاعم والمخابز عرض فائض الطعام، ونمنح الجمعيات طريقة أوضح لاكتشافه وحجزه
              وتنسيق استلامه.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.buttonPrimary} href="/join">
                ابدأ بالتبرع
                <span aria-hidden="true">←</span>
              </Link>
              <Link className={styles.buttonSecondary} href="/food">
                استعرض الطعام
              </Link>
            </div>
            <p className={styles.heroNote}>
              لقمة تنسّق التبرعات والاستلام، ولا تفحص الطعام أو تصادق على سلامته.
            </p>
          </div>
          <div className={styles.heroArtwork}>
            <HomeIllustration />
            <div className={styles.artworkNote}>
              <span className={styles.noteIcon} aria-hidden="true">
                ↙
              </span>
              <span>من المتبرع إلى الجمعية</span>
            </div>
          </div>
        </div>
        <div className={`${styles.container} ${styles.audienceStrip}`}>
          <span>للمطاعم والمخابز</span>
          <span className={styles.stripDivider} aria-hidden="true" />
          <span>للجمعيات الخيرية</span>
          <span className={styles.stripDivider} aria-hidden="true" />
          <span>تنسيق واضح من العرض إلى الاستلام</span>
        </div>
      </section>

      <section className={styles.impactSection} id="impact" aria-labelledby="impact-heading">
        <div className={`${styles.container} ${styles.impactContent}`}>
          <div>
            <p className={styles.eyebrowLight}>الأثر يبدأ بالتأكيد</p>
            <h2 id="impact-heading" className={styles.impactTitle}>
              كل وجبة مؤكدة
              <br />
              تترك أثراً.
            </h2>
          </div>
          <div className={styles.impactText}>
            <p>لا نحتسب الطعام المعروض أو المحجوز. يبدأ الأثر حين تؤكد الجمعية ما استلمته فعلياً.</p>
            <Link href="/impact" className={styles.impactLink}>
              تعرّف على طريقة احتساب الأثر <span aria-hidden="true">←</span>
            </Link>
          </div>
        </div>
        <div className={`${styles.container} ${styles.homeImpactScene}`}>
          <DailyImpactAnimation compact status="unavailable" />
        </div>
      </section>

      <section className={styles.section} id="how-it-works" aria-labelledby="steps-heading">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>خطوات بسيطة، تنسيق أوضح</p>
            <h2 id="steps-heading" className={styles.sectionTitle}>
              كيف تعمل لقمة؟
            </h2>
            <p className={styles.sectionLead}>
              مسار مباشر يربط فائض الطعام بمن يستطيع استلامه، مع إبقاء المسؤوليات واضحة.
            </p>
          </div>
          <ol className={styles.stepsGrid}>
            {steps.map((step) => (
              <li className={styles.step} key={step.number}>
                <span className={styles.stepNumber}>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        className={`${styles.section} ${styles.listingsSection}`}
        id="available-food"
        aria-labelledby="listings-heading"
      >
        <div className={`${styles.container} ${styles.listingsLayout}`}>
          <div className={styles.listingsIntro}>
            <p className={styles.eyebrow}>التبرعات المتاحة</p>
            <h2 id="listings-heading" className={styles.sectionTitle}>
              تفاصيل واضحة،
              <br />
              قبل الاستلام.
            </h2>
            <p className={styles.sectionLead}>
              تظهر معلومات الطعام والكمية وموعد الاستلام للجمعيات، من دون إظهار عنوان الاستلام
              الدقيق للعامة.
            </p>
            <Link className={styles.textLink} href="/food">
              تصفّح التبرعات <span aria-hidden="true">←</span>
            </Link>
          </div>
          <div className={styles.emptyState} role="status">
            <span className={styles.emptyIllustration} aria-hidden="true">
              <svg viewBox="0 0 96 96" fill="none">
                <circle cx="48" cy="48" r="44" fill="var(--brand-sun)" />
                <path
                  d="M22 49c2 15 11 24 26 24s24-9 26-24H22Z"
                  fill="var(--card)"
                  stroke="var(--brand-slate)"
                  strokeWidth="2"
                />
                <path
                  d="M28 42c0-11 9-20 20-20s20 9 20 20H28Z"
                  fill="var(--brand-olive)"
                  stroke="var(--brand-slate)"
                  strokeWidth="2"
                />
                <path d="M48 22c1-8 7-12 14-13" stroke="var(--brand-slate)" strokeWidth="2" />
                <path d="M42 72h12" stroke="var(--brand-slate)" strokeWidth="2" />
              </svg>
            </span>
            <h3>لا توجد بيانات تبرعات موصولة للعرض الآن</h3>
            <p>لن نعرض أمثلة أو أرقاماً تجريبية على أنها تبرعات حقيقية.</p>
          </div>
        </div>
      </section>

      <section className={styles.section} id="faq" aria-labelledby="faq-heading">
        <div className={`${styles.container} ${styles.faqLayout}`}>
          <div className={styles.faqIntro}>
            <p className={styles.eyebrow}>إجابات واضحة</p>
            <h2 id="faq-heading" className={styles.sectionTitle}>
              أسئلة شائعة
            </h2>
            <p className={styles.sectionLead}>
              معلومات أساسية عن التنسيق والاستلام ومسؤولية كل طرف.
            </p>
          </div>
          <div className={styles.faqList}>
            {faqs.map((faq) => (
              <details className={styles.faqItem} key={faq.question}>
                <summary>
                  <span>{faq.question}</span>
                  <span className={styles.faqIcon} aria-hidden="true" />
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.volunteerSection} aria-labelledby="volunteer-heading">
        <div className={`${styles.container} ${styles.volunteerContent}`}>
          <div>
            <p className={styles.eyebrowLight}>خطوة تصنع فرقاً</p>
            <h2 id="volunteer-heading">هل ترغب في المساهمة؟</h2>
            <p>تعرّف على طرق المشاركة في تنسيق فائض الطعام مع الجمعيات.</p>
          </div>
          <Link className={styles.buttonSun} href="/volunteer">
            كن جزءاً من الأثر <span aria-hidden="true">←</span>
          </Link>
          <span className={styles.volunteerShape} aria-hidden="true" />
        </div>
      </section>
    </div>
  );
}
