'use client';
import { useState } from 'react';
import Link from 'next/link';
import styles from './PasswordRecovery.module.css';

export default function PasswordRecovery({ token = '', mode = 'request', sent = false, requestError = false }) {
  const [message, setMessage] = useState(sent ? 'If an account exists for that email, recovery instructions will be sent.' : '');
  const [error, setError] = useState(requestError ? 'Unable to process the request. Please try again later.' : '');
  const [busy, setBusy] = useState(false);
  const [pwVisible, setPwVisible] = useState(false);

  function togglePw() { setPwVisible((p) => !p); }

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    const form = event.currentTarget;
    const values = new FormData(form);
    const body = mode === 'reset'
      ? { token, password: values.get('password') }
      : { email: values.get('email') };
    if (mode === 'reset' && values.get('password') !== values.get('confirmPassword')) {
      setError('The passwords do not match.');
      form.elements.namedItem('confirmPassword').focus();
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/auth/password-reset/${mode === 'reset' ? 'complete' : 'request'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to process the request.');
      setMessage(result.message);
      form.reset();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'reset' && message) {
    return (
      <section className={styles.card}>
        <h1>Password updated</h1>
        <p role="status">{message}</p>
        <Link href="/login">Return to sign in</Link>
      </section>
    );
  }

  if (mode === 'reset' && !token) {
    return (
      <section className={styles.card}>
        <h1>Reset link unavailable</h1>
        <p>This password reset link is invalid or incomplete. Request a new link to continue.</p>
        <Link href="/forgot-password">Request a new link</Link>
      </section>
    );
  }

  return (
    <form className={styles.card} method="post" action={mode === 'request' ? '/api/auth/password-reset/request' : undefined} onSubmit={submit}>
      <h1>{mode === 'reset' ? 'Set a new password' : 'Forgot password?'}</h1>
      <p>{mode === 'reset' ? 'Choose a new password for your account.' : 'Enter your email and we will send recovery instructions if an account exists.'}</p>
      {mode === 'reset' ? (
        <>
          <label htmlFor="password">New password</label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input id="password" name="password" type={pwVisible ? 'text' : 'password'} autoComplete="new-password" minLength={12} maxLength={100} required style={{ paddingRight: 34 }} />
            <button type="button" style={{ position: 'absolute', right: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Show password" onClick={togglePw}>{pwVisible ? '🙈' : '👁'}</button>
          </div>
          <label htmlFor="confirmPassword">Confirm new password</label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input id="confirmPassword" name="confirmPassword" type={pwVisible ? 'text' : 'password'} autoComplete="new-password" minLength={12} maxLength={100} required style={{ paddingRight: 34 }} />
            <button type="button" style={{ position: 'absolute', right: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Show password" onClick={togglePw}>{pwVisible ? '🙈' : '👁'}</button>
          </div>
        </>
      ) : (
        <>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" maxLength={255} required />
        </>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.message} role="status">{message}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'reset' ? 'Reset password' : 'Send instructions'}</button>
      <Link href="/login">Return to sign in</Link>
    </form>
  );
}
