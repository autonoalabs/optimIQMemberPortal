import PasswordRecovery from '@/components/PasswordRecovery/PasswordRecovery.js';
import styles from './page.module.css';

export const metadata = { title: 'Reset password | OptimIQ Consultus' };

export default async function ResetPasswordPage({ searchParams }) {
  const params = await searchParams;
  return (
    <main className={styles.page}>
      <div className={styles.brand} aria-label="OptimIQ Consultus">
        <img src="/logo.png" alt="OptimIQ Consultus" className={styles.logo} />
      </div>
      <PasswordRecovery mode="reset" token={typeof params?.token === 'string' ? params.token : ''} />
    </main>
  );
}
