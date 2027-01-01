'use client';
import { useState } from 'react';
import Loader from '@/components/Loader/Loader.js';
import styles from './login.module.css';

export default function LoginForm({ passwordUpdated = false }) {
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  function togglePassword() {
    setPasswordVisible((prev) => !prev);
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget);
    const emailInput = form.elements.namedItem('email');
    const nextErrors = {};
    const email = String(f.get('email') || '').trim();
    const password = String(f.get('password') || '');

    if (!email) nextErrors.email = 'Enter your email address.';
    else if (!emailInput.validity.valid) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      form.elements.namedItem(Object.keys(nextErrors)[0]).focus();
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Sign in failed');
      window.location.replace(data.redirect || '/home');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
    {busy && <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(244,248,247,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader label="Signing in" overlay /></div>}
    <div className={styles.card}>
      <p className={styles.eyebrow}>Member portal</p>
      <h1>Welcome back</h1>
      <p className={styles.sub}>Sign in to continue to your workspace.</p>
      {passwordUpdated && <p className={styles.success} role="status">Your password has been updated. Sign in with your new password.</p>}
      <form className={styles.form} onSubmit={submit} noValidate>
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@company.com"
          required
          maxLength={255}
          aria-invalid={!!fieldErrors.email}
          aria-describedby={fieldErrors.email ? 'email-error' : undefined}
          onChange={() => setFieldErrors((current) => ({ ...current, email: undefined }))}
        />
        {fieldErrors.email && <p id="email-error" className={styles.error}>{fieldErrors.email}</p>}
        <div className={styles.passwordLabel}>
          <label htmlFor="password">Password</label>
          <button type="button" className={styles.pwToggle} aria-label="Show password" onClick={togglePassword}>●</button>
        </div>
        <input
          id="password"
          name="password"
          type={passwordVisible ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Enter your password"
          required
          maxLength={200}
          aria-invalid={!!fieldErrors.password}
          aria-describedby={fieldErrors.password ? 'password-error' : undefined}
          onChange={() => setFieldErrors((current) => ({ ...current, password: undefined }))}
        />
        <p className={styles.hint}>Minimum 12 characters</p>
        <a href="/forgot-password" className={styles.forgotLink}>Forgot password?</a>
        {fieldErrors.password && <p id="password-error" className={styles.error}>{fieldErrors.password}</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.submit} disabled={busy} aria-busy={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
    </>
  );
}
