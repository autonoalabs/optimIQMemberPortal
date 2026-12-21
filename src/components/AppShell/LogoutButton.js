'use client';
import { useState } from 'react';
import Loader from '@/components/Loader/Loader.js';
import styles from './AppShell.module.css';

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  async function out() {
    if (busy) return;
    setBusy(true);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    // Hard navigation clears client state and keeps the loader visible until the login page loads.
    window.location.replace('/login');
  }
  return (
    <>
      <button className={styles.logout} onClick={out} disabled={busy}>Sign out</button>
      {busy && <div style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(244,248,247,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader label="Signing out" overlay /></div>}
    </>
  );
}
