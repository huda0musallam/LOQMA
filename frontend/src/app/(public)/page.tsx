import Image from 'next/image';
import Link from 'next/link';
import { HomeDonationData, HomeImpactData } from '../_components/HomeData';
import { HomeIllustration } from '../_components/HomeIllustration';
import styles from './page.module.css';

const steps = [
  { number: '١', title: 'تبرّع', text: 'يعرض المتبرع الطعام المتاح ووقت استلامه.', image: '/assets/illustrations/packing-food.png', alt: 'يد تضع الطعام بعناية في صندوق' },
  { number: '٢', title: 'احجز', text: 'تختار الجمعية الكمية المناسبة وتؤكد الحجز.', image: '/assets/illustrations/shared-meal.png', alt: 'مائدة شامية يجتمع حولها أشخاص' },
  { number: '٣', title: 'استلم', text: 'يؤكد المتبرع التسليم، ثم تسجل الجمعية ما استلمته.', image: '/assets/illustrations/food-handover.png', alt: 'يدان تتبادلان صندوق طعام' },
];

const faqs = [
  { question: 'من يمكنه استخدام لقمة؟', answer: 'تربط لقمة متبرعي الطعام بالجمعيات التي تستلمه. ينشئ كل طرف حساباً، ثم يكمل بيانات الجهة المطلوبة.' },
  { question: 'هل تفحص لقمة الطعام أو تضمن سلامته؟', answer: 'لا تفحص لقمة الطعام ولا تصادق على سلامته. يقدّم المتبرع معلوماته، وتتحقق الجمعية عند الاستلام وفق إجراءاتها.' },
  { question: 'متى يُحتسب أثر التبرع؟', answer: 'يُحتسب ما تؤكد الجمعية استلامه فعلياً فقط، وفق وحدة التبرع. لا تُجمع الوجبات مع القطع أو الكيلوغرامات.' },
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <h1 id="home-heading" className={styles.heroTitle}>نعمةٌ تُحفظ،<br /><span>وخيرٌ يمتد.</span></h1>
            <p className={styles.heroLead}>نصل فائض الطعام بالجمعيات، لنحفظ النعمة ونوسّع أثر الخير.</p>
            <div className={styles.heroActions}>
              <Link className={styles.buttonPrimary} href="/join">تبرّع بالطعام</Link>
              <Link className={styles.buttonSecondary} href="/food">استعرض الطعام</Link>
            </div>
            <p className={styles.heroNote}>تنسيق واضح من عرض التبرع إلى تأكيد الاستلام.</p>
          </div>
          <div className={styles.heroArtwork}>
            <HomeIllustration />
            <span className={styles.artworkCaption}>من فائض اليوم، إلى مائدةٍ أخرى</span>
          </div>
        </div>
        <div className={styles.heroRule} aria-hidden="true"><span>حفظ النعمة</span><span>كرامة · وضوح · أثر</span></div>
      </section>

      <section className={`${styles.impactSection} ${styles.reveal}`} aria-labelledby="impact-heading">
        <div className={`${styles.container} ${styles.impactLayout}`}>
          <div className={styles.impactCopy}>
            <h2 id="impact-heading">الأثر يبدأ<br />حين يصل الطعام.</h2>
            <p>لا نحتسب ما عُرض أو حُجز. نعرض ما أكدته الجمعيات من استلام، كما سجّله الخادم اليوم.</p>
            <Link href="/impact" className={styles.textLink}>اكتشف كيف يُحتسب الأثر</Link>
          </div>
          <HomeImpactData />
        </div>
      </section>

      <section className={`${styles.stepsSection} ${styles.reveal}`} aria-labelledby="steps-heading">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <p className={styles.sectionOverline}>مسارٌ واحد، وأدوار واضحة</p>
            <h2 id="steps-heading">من العطاء إلى الاستلام</h2>
          </div>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li className={styles.step} key={step.number}>
                <div className={styles.stepImage}><Image src={step.image} alt={step.alt} width={960} height={640} sizes="(max-width: 639px) 84vw, (max-width: 1023px) 42vw, 340px" /></div>
                <div className={styles.stepTitle}><span>{step.number}</span><h3>{step.title}</h3></div>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${styles.foodSection} ${styles.reveal}`} aria-labelledby="food-heading">
        <div className={`${styles.container} ${styles.foodLayout}`}>
          <div className={styles.foodIntro}>
            <p className={styles.sectionOverline}>المتاح الآن</p>
            <h2 id="food-heading">لقماتٌ تنتظر<br />من يلتقط أثرها.</h2>
            <p>معلومات التبرع وموعده ظاهرة للجميع. عنوان الاستلام الدقيق لا يظهر إلا لأطراف الحجز.</p>
            <Link className={styles.textLink} href="/food">تصفّح جميع التبرعات</Link>
          </div>
          <div className={styles.foodData}><HomeDonationData /></div>
        </div>
      </section>

      <section className={`${styles.faqSection} ${styles.reveal}`} aria-labelledby="faq-heading">
        <div className={`${styles.container} ${styles.faqLayout}`}>
          <div><p className={styles.sectionOverline}>بكل وضوح</p><h2 id="faq-heading">أسئلة قبل<br />أن نبدأ.</h2></div>
          <div className={styles.faqList}>
            {faqs.map((faq) => <details className={styles.faqItem} key={faq.question}><summary>{faq.question}<span aria-hidden="true" /></summary><p>{faq.answer}</p></details>)}
          </div>
        </div>
      </section>

      <section className={`${styles.volunteerSection} ${styles.reveal}`} aria-labelledby="volunteer-heading">
        <div className={`${styles.container} ${styles.volunteerLayout}`}>
          <div className={styles.volunteerCopy}>
            <p className={styles.sectionOverline}>الخير يمتد بأيدٍ كثيرة</p>
            <h2 id="volunteer-heading">كن جزءاً<br />من الطريق.</h2>
            <p>تعرّف على فرص التطوع والمساهمة في تنسيق فائض الطعام.</p>
            <Link className={styles.buttonAccent} href="/volunteer">تطوّع معنا</Link>
          </div>
          <Image className={styles.volunteerImage} src="/assets/illustrations/volunteers.png" alt="متطوعان يجهزان صناديق الطعام" width={1368} height={912} sizes="(max-width: 767px) 100vw, 560px" />
        </div>
      </section>
    </div>
  );
}
