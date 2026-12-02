import { APP_NAME } from '@/config/site';
import { ApiStatus } from './_components/ApiStatus';
import styles from './page.module.css';

export default function HomePage() {
  return (
    <div className={styles.page}>
      <h1>{APP_NAME}</h1>
      <p className={styles.lead}>
        The frontend is running. Replace this page with the project&apos;s first screen.
      </p>
      <ApiStatus />
    </div>
  );
}
