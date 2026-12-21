'use client';
import { useState } from 'react';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';

export default function TiersClient({ tiers: initial, canWrite }) {
  const [tiers, setTiers] = useState(initial);
  const [msg, setMsg] = useState({ text: '', err: false });
  const set = (id, v) => setTiers((t) => t.map((x) => (x.id === id ? { ...x, min_score: v } : x)));

  async function save() {
    try {
      await api('/api/admin/tiers', { method: 'PUT', body: { tiers: tiers.map((t) => ({ id: t.id, minScore: Number(t.min_score) })) } });
      setMsg({ text: 'Saved - applies to new submissions', err: false });
    } catch (e) { setMsg({ text: e.message, err: true }); }
  }

  return (
    <div className={ui.card}>
      <table className={ui.table}>
        <thead><tr><th>Code</th><th>Tier</th><th>Meaning</th><th>Minimum composite</th></tr></thead>
        <tbody>
          {tiers.map((t) => (
            <tr key={t.id}><td>{t.short_code}</td><td>{t.name}</td><td>{t.meaning}</td>
              <td><input type="number" min="0" max="1" step="0.01" style={{ width: 90 }} disabled={!canWrite} aria-label={`Minimum composite score for ${t.name}`} value={t.min_score} onChange={(e) => set(t.id, e.target.value)} /></td></tr>
          ))}
        </tbody>
      </table>
      {canWrite && (<div className={ui.bar}><button className={ui.btn} onClick={save}>Save tiers</button><span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span></div>)}
    </div>
  );
}
