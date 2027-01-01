import Link from 'next/link';
import styles from './forbidden.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Access denied | OptimIQ Consultus' };

export default function Forbidden() {
  return (
    <main className={styles.wrap}>
      <h1>Access denied</h1>
      <p>You do not have permission to view this page.</p>
      <Link href="/home">Go to my workspace</Link>
    </main>
  );
}
