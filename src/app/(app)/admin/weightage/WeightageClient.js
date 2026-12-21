'use client';
import { useState } from 'react';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';
import { WEIGHT_TOTAL_TOLERANCE } from '@/lib/ctq/engine.mjs';

export default function WeightageClient({ roles, fields, weights, canWrite }) {
  const [w, setW] = useState(weights);
  const [msg, setMsg] = useState({ text: '', err: false });
  const key = (f, r) => `${f}:${r}`;
  const total = (r) => fields.reduce((s, f) => s + (Number(w[key(f.id, r)]) || 0), 0);
  const validTotals = roles.every((r) => Math.abs(total(r.id) - 100) <= WEIGHT_TOTAL_TOLERANCE);

  async function save() {
    const items = [];
    for (const f of fields) for (const r of roles) items.push({ fieldId: f.id, roleId: r.id, weight: Number(w[key(f.id, r.id)]) || 0 });
    try { await api('/api/admin/weightage', { method: 'PUT', body: { items } }); setMsg({ text: 'Saved - applies to new submissions', err: false }); }
    catch (e) { setMsg({ text: e.message, err: true }); }
  }

  return (
    <div className={ui.card}>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>Category</th><th>Question</th>{roles.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead>
          <tbody>
            {fields.map((f) => (
              <tr key={f.id}>
                <td>{f.cat}</td><td>{f.name}</td>
                {roles.map((r) => (
                  <td key={r.id}>
                    <input type="number" min="0" max="100" step="0.000001" style={{ width: 100 }} disabled={!canWrite}
                      aria-label={`${r.name} weight for ${f.name} in ${f.cat}`}
                      value={w[key(f.id, r.id)] ?? 0} onChange={(e) => setW({ ...w, [key(f.id, r.id)]: e.target.value })} />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td /><td><b>Total</b></td>
              {roles.map((r) => { const t = total(r.id); return (<td key={r.id} className={Math.abs(t - 100) <= WEIGHT_TOTAL_TOLERANCE ? ui.ok : ui.err}><b>{t.toFixed(6)}</b></td>); })}
            </tr>
          </tbody>
        </table>
      </div>
      {canWrite && (<div className={ui.bar}>
        <button className={ui.btn} onClick={save} disabled={!validTotals}>Save weightage</button>
        <span className={`${ui.msg} ${!validTotals || msg.err ? ui.err : ui.ok}`} role="status">
          {!validTotals ? 'Each role total must be 100% within 0.001%.' : msg.text}
        </span>
      </div>)}
    </div>
  );
}
