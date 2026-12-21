'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';
import Loader from '@/components/Loader/Loader.js';

const LABEL = { best: 'Best fit', moderate: 'Moderate fit', low: 'Low fit' };

export default function RoleFitClient({ roles, selected, canWrite }) {
  const router = useRouter();
  const [sel, setSel] = useState(selected);
  const [locked, setLocked] = useState(selected.length > 0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState(false);
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function save() {
    setBusy(true);
    setMsg('');
    setError(false);
    try {
      const result = await api('/api/consultant/role-fit', { method: 'POST', body: { roleIds: sel } });
      setSel(result.roleIds);
      setLocked(true);
      router.replace('/consultant');
      router.refresh();
    } catch (e) {
      setError(true);
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const chosenRoles = roles.filter((r) => sel.includes(r.id));

  return (
    <div className={ui.card}>
      {locked && (
        <div>
          <h2>Your selected role{chosenRoles.length === 1 ? '' : 's'}</h2>
          <p>{chosenRoles.length ? chosenRoles.map((r) => r.name).join(', ') : 'No role selection was saved.'}</p>
          <p className={ui.msg}>This selection is final and cannot be changed.</p>
        </div>
      )}
      <table className={ui.table}>
        <thead><tr><th /><th>Role</th><th>Fit</th></tr></thead>
        <tbody>
          {roles.map((r) => (
            <tr key={r.id}>
              <td><input
                type="checkbox"
                aria-labelledby={`role-name-${r.id} role-fit-${r.id}`}
                disabled={!canWrite || locked || busy || r.fit === 'low'}
                checked={sel.includes(r.id)}
                onChange={() => toggle(r.id)}
              /></td>
              <td><span id={`role-name-${r.id}`}>{r.name}</span></td>
              <td><span id={`role-fit-${r.id}`} className={r.fit === 'best' ? ui.pill : r.fit === 'moderate' ? `${ui.pill} ${ui.pillWarn}` : `${ui.pill} ${ui.pillMuted}`}>{LABEL[r.fit]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!locked && <div className={ui.bar}>
        {canWrite && <button className={ui.btn} disabled={!sel.length || busy} aria-busy={busy} onClick={save}>{busy ? 'Saving selection…' : 'Save selection'}</button>}
        {busy && <Loader label="Saving your role selection" fullscreen={false} compact />}
        {msg && <span className={`${ui.msg} ${error ? ui.err : ui.ok}`} role="status">{msg}</span>}
      </div>}
      {locked && msg && <p className={`${ui.msg} ${error ? ui.err : ui.ok}`} role="status">{msg}</p>}
    </div>
  );
}
