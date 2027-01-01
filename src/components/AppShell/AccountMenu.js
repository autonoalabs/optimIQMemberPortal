'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import LogoutButton from './LogoutButton.js';
import styles from './AppShell.module.css';

export default function AccountMenu({ name, email, initials, dashboardHref, roleAction, selectedRoles = [] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <div className={styles.account} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.accountTrigger}
        aria-label={`Account menu for ${name}`}
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.avatar} aria-hidden="true">{initials}</span>
        <span className={styles.who}><strong>{name}</strong><small>{email}</small></span>
        <span className={styles.accountChevron} aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <nav className={styles.accountMenu} id="account-menu" aria-label="Account options" role="menu">
          <div className={styles.menuIdentity}>
            <strong>{name}</strong>
            <small>{email}</small>
            {selectedRoles.length > 0 && <small>Selected roles: {selectedRoles.join(', ')}</small>}
          </div>
          <Link className={styles.menuLink} href="/profile" onClick={closeMenu} role="menuitem">My Profile</Link>
          <Link className={styles.menuLink} href={dashboardHref} onClick={closeMenu} role="menuitem">Dashboard</Link>
          {roleAction && (
            <Link className={styles.menuLink} href={roleAction.href} onClick={closeMenu} role="menuitem">
              {roleAction.label}
            </Link>
          )}
          <div className={styles.menuDivider} role="none" />
          <LogoutButton />
        </nav>
      )}
    </div>
  );
}
