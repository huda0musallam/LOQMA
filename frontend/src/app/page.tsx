import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { ApiStatus } from './_components/ApiStatus';
import styles from './page.module.css';

/** Foundation page: confirms the frontend renders in Arabic/RTL and can reach the API. */
export default function HomePage() {
  return (
    <div className={styles.page}>
      <h1>{APP_NAME}</h1>
      <p className={styles.lead}>{APP_DESCRIPTION}</p>
      <p className={styles.note}>
        المشروع في مرحلة البنية الأساسية. تُبنى صفحات المنصة لاحقاً ضمن مهام فريق التطوير.
      </p>
      <ApiStatus />
    </div>
  );
}
