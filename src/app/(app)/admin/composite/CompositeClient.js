'use client';
import { useState } from 'react';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';

export default function CompositeClient({ comps: initial, canWrite }) {
  const [comps, setComps] = useState(initial);
  const [msg, setMsg] = useState({ text: '', err: false });
  const total = comps.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const set = (id, v) => setComps((cs) => cs.map((c) => (c.id === id ? { ...c, weight: v } : c)));

  async function save() {
    try {
      await api('/api/admin/composite', { method: 'PUT', body: { comps: comps.map((c) => ({ id: c.id, weight: Number(c.weight) })) } });
      setMsg({ text: 'Saved - applies to new submissions', err: false });
    } catch (e) { setMsg({ text: e.message, err: true }); }
  }

  return (
    <div className={ui.card}>
      <table className={ui.table}>
        <thead><tr><th>Code</th><th>Component</th><th>Source</th><th>Weight</th></tr></thead>
        <tbody>
          {comps.map((c) => (
            <tr key={c.id}><td>{c.code}</td><td>{c.name}</td><td>{c.source_note}</td>
              <td><input type="number" min="0" max="1" step="0.01" style={{ width: 90 }} disabled={!canWrite} aria-label={`Weight for ${c.name}`} value={c.weight} onChange={(e) => set(c.id, e.target.value)} /></td></tr>
          ))}
          <tr><td /><td colSpan={2}><b>Total</b></td><td className={Math.abs(total - 1) < 0.0001 ? ui.ok : ui.err}><b>{total.toFixed(2)}</b></td></tr>
        </tbody>
      </table>
      {canWrite && (<div className={ui.bar}><button className={ui.btn} onClick={save}>Save weights</button><span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span></div>)}
    </div>
  );
}
