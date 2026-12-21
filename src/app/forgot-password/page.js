import Link from 'next/link';
import PasswordRecovery from '@/components/PasswordRecovery/PasswordRecovery.js';
import styles from './page.module.css';

export const metadata = { title: 'Forgot password | OptimIQ Consultus' };

export default async function ForgotPasswordPage({ searchParams }) {
  const params = await searchParams;
  return (
    <main className={styles.page}>
      <PasswordRecovery sent={params?.sent === '1'} requestError={params?.error === '1'} />
      <Link className={styles.back} href="/login">Back to sign in</Link>
    </main>
  );
}
