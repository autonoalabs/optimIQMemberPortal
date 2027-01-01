'use client';
import { useState } from 'react';
import styles from './PasswordChangeForm.module.css';

export default function PasswordChangeForm() {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pwVisible, setPwVisible] = useState(false);

  function togglePw() { setPwVisible((p) => !p); }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    const form = event.currentTarget;
    const values = new FormData(form);
    if (values.get('newPassword') !== values.get('confirmPassword')) {
      setError('The new passwords do not match.');
      form.elements.namedItem('confirmPassword').focus();
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: values.get('currentPassword'),
          newPassword: values.get('newPassword'),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to update your password.');
      setMessage(result.message);
      form.reset();
      window.location.replace('/login?passwordUpdated=1');
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  return (
    <form className={styles.card} onSubmit={submit}>
      <p className={styles.eyebrow}>Account security</p>
      <h1>Set your new password</h1>
      <p className={styles.intro}>A new password is required before you can continue to your workspace.</p>
      <label htmlFor="currentPassword">Temporary password</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input id="currentPassword" name="currentPassword" type={pwVisible ? 'text' : 'password'} autoComplete="current-password" required maxLength={100} style={{ paddingRight: 34 }} />
        <button type="button" style={{ position: 'absolute', right: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Show password" onClick={togglePw}>{pwVisible ? '🙈' : '👁'}</button>
      </div>
      <label htmlFor="newPassword">New password</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input id="newPassword" name="newPassword" type={pwVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={100} style={{ paddingRight: 34 }} />
        <button type="button" style={{ position: 'absolute', right: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Show password" onClick={togglePw}>{pwVisible ? '🙈' : '👁'}</button>
      </div>
      <label htmlFor="confirmPassword">Confirm new password</label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input id="confirmPassword" name="confirmPassword" type={pwVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={100} style={{ paddingRight: 34 }} />
        <button type="button" style={{ position: 'absolute', right: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Show password" onClick={togglePw}>{pwVisible ? '🙈' : '👁'}</button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.message} role="status">{message}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
    </form>
  );
}
