'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styles from './AppShell.module.css';

export default function ShellFrame({ rail, userChip, crumb, children }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    document.body.classList.toggle('navigation-open', open);
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('navigation-open'); };
  }, [open]);

  return (
    <div className={styles.shell}>
      <aside className={`${styles.rail} ${open ? styles.railOpen : ''}`} aria-label="Workspace navigation">{rail}</aside>
      {open && <div className={styles.scrim} onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className={styles.body}>
        <header className={styles.topbar}>
          <button type="button" className={styles.burger} aria-expanded={open} aria-label="Open menu" onClick={() => setOpen((v) => !v)}>☰</button>
          <div className={styles.crumb}>{crumb}</div>
          {userChip}
        </header>
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
