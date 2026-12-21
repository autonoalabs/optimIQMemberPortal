import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session.js';
import { homeFor } from '@/lib/rbac.js';
import LoginForm from './LoginForm.js';
import styles from './login.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in | OptimIQ Consultus' };

export default async function LoginPage({ searchParams }) {
  const user = await getSessionUser();
  if (user) redirect(await homeFor(user));
  const params = await searchParams;
  return (
    <main className={styles.page}>
      <section className={styles.brand} aria-label="OptimIQ Consultus">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="OptimIQ Consultus" className={styles.logo} />
      </section>
      <section className={styles.formPanel}>
        <LoginForm passwordUpdated={params?.passwordUpdated === '1'} />
      </section>
    </main>
  );
}
