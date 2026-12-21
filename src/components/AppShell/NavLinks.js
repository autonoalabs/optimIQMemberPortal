'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './AppShell.module.css';

export default function NavLinks({ nav, sections, member }) {
  const path = usePathname();
  const match = (r) => path === r || path.startsWith(r + '/');
  const active = nav.filter((n) => match(n.route)).sort((a, b) => b.route.length - a.route.length)[0]?.code;
  const hasLocked = nav.some((n) => n.locked);
  return (
    <nav className={styles.nav}>
      {sections.map((s) => (
        <div key={s} className={styles.group}>
          {!member && sections.length > 1 && <p className={styles.section}>{s}</p>}
          {nav.filter((n) => n.section === s).map((n, i) => {
            const num = member && <span className={styles.num}>{n.locked ? '🔒' : i + 1}</span>;
            if (n.locked) {
              return (
                <span key={n.code} className={styles.locked} aria-disabled="true" title="Accept the Terms & Declarations to unlock this step">
                  {num}{n.display_name}
                </span>
              );
            }
            return (
              <Link key={n.code} href={n.route} className={n.code === active ? styles.on : styles.link} aria-current={n.code === active ? 'page' : undefined}>
                {num}{n.display_name}
              </Link>
            );
          })}
        </div>
      ))}
      {hasLocked && <p className={styles.lockHint}>Accept the Terms &amp; Declarations to unlock the next steps.</p>}
    </nav>
  );
}
