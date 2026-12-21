'use client';
import { useState } from 'react';
import Loader from '@/components/Loader/Loader.js';
import { api } from '@/lib/apiClient.js';
import styles from './TermsGate.module.css';

export default function TermsGate({ title, docs, history = [], canWrite, reviewOnly = false }) {
  const [open, setOpen] = useState(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function accept() {
    setBusy(true);
    setError('');
    try {
      const r = await api('/api/terms/accept', { method: 'POST', body: { documentIds: docs.map((d) => d.id) } });
      window.location.replace(r.redirect);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      {busy && !error && <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(244,248,247,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader label="Saving" overlay /></div>}
      <p className={styles.eyebrow}>Account setup</p>
      <h1>{title}</h1>
      <p className={styles.lead}>Please review each item below. These acknowledgements are recorded with the document version and the date you accept them.</p>
      <div className={styles.sectionTitle}><h2>Required for your account</h2><span>{docs.length} item{docs.length === 1 ? '' : 's'}</span></div>
      <div className={styles.docs}>
        {docs.map((d) => (
          <article key={d.id} className={styles.doc}>
            <span className={styles.icon} aria-hidden="true">{d.title.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('')}</span>
            <div className={styles.copy}>
              <strong>{d.title}</strong>
              <small>Version {d.version}</small>
              {d.summary && <small>{d.summary}</small>}
              {d.accepted && <span className={styles.accepted}>Accepted</span>}
            </div>
            {history.length > 0 && (
              <section>
                <div className={styles.sectionTitle}><h2>Previously accepted versions</h2></div>
                <div className={styles.docs}>
                  {history.map((d) => (
                    <article key={d.id} className={styles.doc}>
                      <span className={styles.icon} aria-hidden="true">✓</span>
                      <div className={styles.copy}><strong>{d.title}</strong><small>Version {d.version}</small><span className={styles.accepted}>Accepted {d.accepted_at}</span></div>
                      <button type="button" className={styles.toggle} aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>{open === d.id ? 'Close' : 'Review'}</button>
                      {open === d.id && <div className={styles.detail}>{d.body}</div>}
                    </article>
                  ))}
                </div>
              </section>
            )}
            <button type="button" className={styles.toggle} aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
              {open === d.id ? 'Close' : 'Review'}
            </button>
            {open === d.id && <div className={styles.detail}>{d.body}</div>}
          </article>
        ))}
      </div>
      {reviewOnly ? (
        <p className={styles.reviewNotice} role="status">You have accepted these documents. You can review them here at any time.</p>
      ) : (
        <>
          <label className={styles.confirm}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span><b>I confirm that I have reviewed and accept the required terms and declarations listed above.</b></span>
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <div className={styles.bottom}>
            <div className={styles.save}>Your acceptance date and the version of each document will be saved to your account.</div>
            <button className={styles.cta} disabled={!agree || busy || !canWrite} aria-busy={busy} onClick={accept}>
              {busy ? 'Saving…' : 'Continue'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
