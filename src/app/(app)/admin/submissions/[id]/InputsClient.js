'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient.js';
import { groupCompositeInputs } from '@/lib/ctq/input-groups.mjs';
import ui from '@/components/ui/ui.module.css';

export default function InputsClient({ submissionId, comps, values, canWrite }) {
  const router = useRouter();
  const [v, setV] = useState(() => Object.fromEntries(comps.map((c) => [c.code, values[c.code] ?? ''])));
  const [messages, setMessages] = useState({});
  const [busy, setBusy] = useState(false);
  const groups = groupCompositeInputs(comps);

  async function save(event, group) {
    event.preventDefault();
    const inputs = group.comps.filter((c) => v[c.code] !== '').map((c) => ({ code: c.code, score: Number(v[c.code]) }));
    if (!inputs.length) {
      setMessages((old) => ({ ...old, [group.id]: { text: 'Enter at least one score to save.', err: true } }));
      return;
    }
    setBusy(true);
    try {
      await api(`/api/admin/submissions/${submissionId}/inputs`, { method: 'POST', body: { inputs } });
      setMessages((old) => ({ ...old, [group.id]: { text: 'Saved and rescored', err: false } }));
      router.refresh();
    } catch (e) {
      setMessages((old) => ({ ...old, [group.id]: { text: e.message, err: true } }));
    } finally { setBusy(false); }
  }

  return (
    <div className={ui.card}>
      <h3>Staff-entered composite inputs (0–1)</h3>
      {groups.map((group) => (
        <form key={group.id} onSubmit={(event) => save(event, group)}>
          <h4>{group.title}</h4>
          <div className={ui.formGrid}>
            {group.comps.map((c) => (
              <label key={c.code}>{c.name} ({Math.round(c.weight * 100)}%)
                <input type="number" min="0" max="1" step="0.01" disabled={!canWrite || busy} value={v[c.code]}
                  onChange={(e) => setV((old) => ({ ...old, [c.code]: e.target.value }))} />
              </label>
            ))}
          </div>
          {canWrite && <div className={ui.bar}>
            <button type="submit" className={ui.btn} disabled={busy}>Save &amp; rescore</button>
            {messages[group.id] && <span role={messages[group.id].err ? 'alert' : 'status'} className={`${ui.msg} ${messages[group.id].err ? ui.err : ui.ok}`}>{messages[group.id].text}</span>}
          </div>}
        </form>
      ))}
    </div>
  );
}
