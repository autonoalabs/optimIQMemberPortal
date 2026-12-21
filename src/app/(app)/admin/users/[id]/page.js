import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';

export const dynamic = 'force-dynamic';

const fmt = (n) => (n == null ? '—' : Number(n).toFixed(3));
const when = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace('T', ' ') : '—');

export default async function UserDetail({ params }) {
  const { canWrite } = await requirePage('admin_users');
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) notFound();
  const [u] = await q(
    `SELECT u.id, u.public_id, u.full_name, u.email, u.phone, u.user_type, u.status, u.country_of_origin,
            u.country_of_residence, u.source_system, u.source_ref, u.last_login_at, u.created_at, o.name org
       FROM users u LEFT JOIN organizations o ON o.id = u.organization_id WHERE u.id = ?`, [id]);
  if (!u) notFound();
  const roles = await q('SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?', [id]);
  const selected = await q(
    `SELECT r.name, x.origin FROM user_selected_roles x JOIN ctq_scoring_roles r ON r.id = x.scoring_role_id WHERE x.user_id = ?`, [id]);
  const terms = await q(
    `SELECT d.title, d.version, a.accepted_at FROM user_terms_acceptances a
       JOIN terms_documents d ON d.id = a.terms_document_id WHERE a.user_id = ? ORDER BY a.accepted_at DESC`, [id]);
  const subs = await q(
    `SELECT s.id, s.status, s.submitted_at, v.version_no, f.title form, sc.ctq_score, sc.composite_score,
            br.name best_role, t.short_code tier
       FROM ctq_submissions s JOIN ctq_forms f ON f.id = s.form_id
       JOIN ctq_config_versions v ON v.id = s.config_version_id
       LEFT JOIN ctq_scores sc ON sc.submission_id = s.id
       LEFT JOIN ctq_scoring_roles br ON br.id = sc.best_role_id
       LEFT JOIN cert_tiers t ON t.id = sc.cert_tier_id
      WHERE s.user_id = ? ORDER BY s.id DESC`, [id]);
  const roleScores = subs.length
    ? await q(
      `SELECT r.name, x.score, x.fast_track_score FROM ctq_submission_role_scores x
         JOIN ctq_scoring_roles r ON r.id = x.scoring_role_id WHERE x.submission_id = ? ORDER BY r.sort_order`, [subs[0].id])
    : [];

  const rows = [
    ['Name', u.full_name], ['Email', u.email], ['Phone', u.phone || '—'], ['User type', u.user_type],
    ['Status', u.status], ['Organisation', u.org || '—'], ['Country of origin', u.country_of_origin || '—'],
    ['Country of residence', u.country_of_residence || '—'], ['Access roles', roles.map((r) => r.name).join(', ') || '—'],
    ['Source', u.source_system ? `${u.source_system} #${u.source_ref ?? ''}` : 'optimiq-consultus'],
    ['Created', when(u.created_at)], ['Last login', when(u.last_login_at)],
  ];
  return (
    <>
      <PageHead title={u.full_name} subtitle={`${u.email} · ${u.user_type}`} readOnly={!canWrite} />
      <p><Link href="/admin/users">← All users</Link></p>
      <div className={ui.card}>
        <h3>Profile</h3>
        <table className={ui.table}><tbody>{rows.map(([k, v]) => (<tr key={k}><th>{k}</th><td>{v}</td></tr>))}</tbody></table>
      </div>
      <div className={ui.card}>
        <h3>Selected roles</h3>
        {selected.length
          ? <table className={ui.table}><thead><tr><th>Role</th><th>Chosen via</th></tr></thead>
            <tbody>{selected.map((s) => (<tr key={s.name}><td>{s.name}</td><td>{s.origin}</td></tr>))}</tbody></table>
          : <p>No role selection yet.</p>}
      </div>
      <div className={ui.card}>
        <h3>Terms accepted</h3>
        {terms.length
          ? <table className={ui.table}><thead><tr><th>Document</th><th>Version</th><th>Accepted</th></tr></thead>
            <tbody>{terms.map((t) => (<tr key={`${t.title}${t.version}`}><td>{t.title}</td><td>v{t.version}</td><td>{when(t.accepted_at)}</td></tr>))}</tbody></table>
          : <p>Not accepted yet.</p>}
      </div>
      <div className={ui.card}>
        <h3>CTQ submissions &amp; scores</h3>
        {subs.length
          ? <table className={ui.table}>
            <thead><tr><th>Form</th><th>Status</th><th>Best role</th><th>CTQ</th><th>Composite</th><th>Tier</th><th>Config</th><th>Submitted</th><th /></tr></thead>
            <tbody>{subs.map((s) => (
              <tr key={s.id}><td>{s.form}</td><td>{s.status}</td><td>{s.best_role || '—'}</td><td>{fmt(s.ctq_score)}</td>
                <td>{fmt(s.composite_score)}</td><td>{s.tier || '—'}</td><td>v{s.version_no}</td><td>{when(s.submitted_at)}</td>
                <td><Link href={`/admin/submissions/${s.id}`}>Open</Link></td></tr>))}</tbody></table>
          : <p>No CTQ activity yet.</p>}
        {roleScores.length > 0 && (
          <>
            <h4>Latest role scores</h4>
            <table className={ui.table}><thead><tr><th>Role</th><th>CTQ score</th><th>Fast-track</th></tr></thead>
              <tbody>{roleScores.map((r) => (<tr key={r.name}><td>{r.name}</td><td>{fmt(r.score)}</td><td>{fmt(r.fast_track_score)}</td></tr>))}</tbody></table>
          </>
        )}
      </div>
    </>
  );
}
