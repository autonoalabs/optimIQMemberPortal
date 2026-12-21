'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';

function Doc({ d, canWrite }) {
  const router = useRouter();
  const [v, setV] = useState({ title: d.title, summary: d.summary || '', body: d.body });
  const [msg, setMsg] = useState({ text: '', err: false });
  async function save() {
    try {
      await api('/api/admin/terms', { method: 'PUT', body: { id: d.id, ...v } });
      setMsg({ text: 'New version published', err: false });
      router.refresh();
    } catch (e) { setMsg({ text: e.message, err: true }); }
  }
  const [visible, setVisible] = useState(!!d.is_visible);
  async function toggle() {
    try {
      await api('/api/admin/terms', { method: 'PATCH', body: { id: d.id, isVisible: !visible } });
      setVisible(!visible);
      setMsg({ text: !visible ? 'Now visible to users' : 'Now hidden from users', err: false });
      router.refresh();
    } catch (e) { setMsg({ text: e.message, err: true }); }
  }
  return (
    <div className={ui.card}>
      <h3>{d.audience} · {d.title} <span className={ui.pill}>v{d.version}</span> <span className={ui.pill}>{visible ? 'Visible' : 'Hidden'}</span></h3>
      {canWrite && (<div className={ui.bar}><button className={ui.btn} onClick={toggle}>{visible ? 'Hide from users' : 'Make visible'}</button></div>)}
      <div className={ui.formGrid}>
        <label>Title<input value={v.title} maxLength={255} disabled={!canWrite} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
        <label>Summary<input value={v.summary} maxLength={500} disabled={!canWrite} onChange={(e) => setV({ ...v, summary: e.target.value })} /></label>
      </div>
      <label>Body<textarea rows={6} style={{ width: '100%' }} value={v.body} maxLength={20000} disabled={!canWrite} onChange={(e) => setV({ ...v, body: e.target.value })} /></label>
      {canWrite && (<div className={ui.bar}><button className={ui.btn} onClick={save}>Save as new version</button><span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span></div>)}
    </div>
  );
}

export default function TermsAdminClient({ docs, canWrite }) {
  return <>{docs.map((d) => <Doc key={d.id} d={d} canWrite={canWrite} />)}</>;
}
