import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session.js';
import PasswordChangeForm from '@/components/PasswordChange/PasswordChangeForm.js';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Update password | OptimIQ Consultus' };

export default async function ChangePasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!user.must_change_password) redirect('/home');
  return (
    <main className={styles.page}>
      <div className={styles.brand} aria-label="OptimIQ Consultus">
        <img src="/logo.png" alt="OptimIQ Consultus" className={styles.logo} />
      </div>
      <PasswordChangeForm />
    </main>
  );
}
