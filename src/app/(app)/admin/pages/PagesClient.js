'use client';
import { useState } from 'react';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';

export default function PagesClient({ roles, pages: initial, map: initialMap, canWrite }) {
  const [pages, setPages] = useState(initial);
  const [map, setMap] = useState(initialMap);
  const [msg, setMsg] = useState({ text: '', err: false });
  const setPage = (id, patch) => setPages((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  async function save() {
    const body = {
      pages: pages.map((p) => ({ id: p.id, displayName: p.display_name, showInNav: p.show_in_nav, active: p.is_active })),
      perms: roles.flatMap((r) => pages.map((p) => ({ roleId: r.id, pageId: p.id, level: map[`${r.id}:${p.id}`] || '' }))),
    };
    try { await api('/api/admin/pages', { method: 'PUT', body }); setMsg({ text: 'Saved', err: false }); }
    catch (e) { setMsg({ text: e.message, err: true }); }
  }

  return (
    <div className={ui.card}>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>Route</th><th>Display name</th><th>In nav</th><th>Active</th>{roles.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead>
          <tbody>
            {pages.map((p) => (
              <tr key={p.id}>
                <td className={ui.mono}>{p.route}</td>
                <td><input value={p.display_name} maxLength={100} disabled={!canWrite} onChange={(e) => setPage(p.id, { display_name: e.target.value })} /></td>
                <td><input type="checkbox" disabled={!canWrite} checked={p.show_in_nav} onChange={(e) => setPage(p.id, { show_in_nav: e.target.checked })} /></td>
                <td><input type="checkbox" disabled={!canWrite} checked={p.is_active} onChange={(e) => setPage(p.id, { is_active: e.target.checked })} /></td>
                {roles.map((r) => (
                  <td key={r.id}>
                    <select disabled={!canWrite} value={map[`${r.id}:${p.id}`] || ''} onChange={(e) => setMap({ ...map, [`${r.id}:${p.id}`]: e.target.value })}>
                      <option value="">None</option><option value="r">Read</option><option value="w">Read + Write</option>
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canWrite && (<div className={ui.bar}><button className={ui.btn} onClick={save}>Save</button><span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span></div>)}
    </div>
  );
}
