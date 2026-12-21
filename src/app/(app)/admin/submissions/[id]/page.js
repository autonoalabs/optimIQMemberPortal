import { notFound } from 'next/navigation';
import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import { versionById, loadInputs, liveFields } from '@/lib/ctq/service.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';
import InputsClient from './InputsClient.js';

export const dynamic = 'force-dynamic';

export default async function SubmissionDetail({ params }) {
  const { canWrite } = await requirePage('admin_submissions');
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) notFound();
  const [s] = await q(
    `SELECT s.*, u.full_name, u.email, u.user_type, f.title form FROM ctq_submissions s
       JOIN users u ON u.id = s.user_id JOIN ctq_forms f ON f.id = s.form_id WHERE s.id = ?`, [id]);
  if (!s) notFound();
  const [fm] = await q('SELECT is_scored FROM ctq_forms WHERE id = ?', [s.form_id]);
  const ver = await versionById(s.config_version_id);
  const snap = ver.snapshot;
  const answers = await q('SELECT field_id, option_id, rating FROM ctq_answers WHERE submission_id = ?', [id]);
  const ans = Object.fromEntries(answers.map((a) => [a.field_id, a]));
  const roleScores = await q('SELECT r.name, x.score, x.fast_track_score FROM ctq_submission_role_scores x JOIN ctq_scoring_roles r ON r.id = x.scoring_role_id WHERE x.submission_id = ? ORDER BY r.sort_order', [id]);
  const [sc] = await q('SELECT sc.*, t.name tier_name, r.name best_role FROM ctq_scores sc LEFT JOIN cert_tiers t ON t.id = sc.cert_tier_id LEFT JOIN ctq_scoring_roles r ON r.id = sc.best_role_id WHERE sc.submission_id = ?', [id]);
  const inputs = await loadInputs(id);
  const comps = (snap.components || []).filter((c) => c.code !== 'A');
  if (!fm.is_scored) {
    const fields = await liveFields(s.form_id);
    return (
      <>
        <PageHead title={`${s.full_name} — ${s.form}`} subtitle={`${s.email} · ${s.status}`} readOnly={!canWrite} />
        <div className={ui.card}>
          <h3>Answers</h3>
          <table className={ui.table}>
            <thead><tr><th>Category</th><th>Question</th><th>Selected</th></tr></thead>
            <tbody>{fields.map((f) => (<tr key={f.id}><td>{f.catName}</td><td>{f.name}</td><td>{f.options.find((o) => o.id === ans[f.id]?.option_id)?.label || '—'}</td></tr>))}</tbody>
          </table>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHead title={`${s.full_name} — ${s.form}`} subtitle={`${s.email} · ${s.status} · scored with config v${ver.version_no}`} readOnly={!canWrite} />
      {sc && (
        <div className={ui.grid}>
          <div className={ui.stat}><span>Best role</span><b>{sc.best_role}</b></div>
          <div className={ui.stat}><span>CTQ score</span><b>{Number(sc.ctq_score).toFixed(3)}</b></div>
          <div className={ui.stat}><span>Composite</span><b>{Number(sc.composite_score).toFixed(3)}</b></div>
          <div className={ui.stat}><span>Tier</span><b>{sc.tier_name}</b></div>
        </div>
      )}
      <div className={ui.card}>
        <h3>Role scores</h3>
        <table className={ui.table}><thead><tr><th>Role</th><th>Score</th><th>Fast-track</th></tr></thead>
          <tbody>{roleScores.map((r) => (<tr key={r.name}><td>{r.name}</td><td>{Number(r.score).toFixed(3)}</td><td>{Number(r.fast_track_score).toFixed(3)}</td></tr>))}</tbody></table>
      </div>
      {comps.length > 0 && <InputsClient submissionId={id} comps={comps} values={inputs} canWrite={canWrite} />}
      <div className={ui.card}>
        <h3>Selections &amp; weighted scores (Rating × Weight % per role, as in the Excel)</h3>
        <table className={ui.table}>
          <thead><tr><th>Category</th><th>Question</th><th>Selected</th><th>Rating</th>
            {snap.roles.map((r) => (<th key={r.id}>{r.name} wt% / score</th>))}</tr></thead>
          <tbody>
            {snap.fields.map((f) => {
              const a = ans[f.id];
              const opt = a && f.options.find((o) => o.id === a.option_id);
              return (
                <tr key={f.id}><td>{f.catName}</td><td>{f.name}</td><td>{opt?.label || '—'}</td><td>{a ? a.rating : '—'}</td>
                  {snap.roles.map((r) => {
                    const w = f.weights[r.id] ?? 0;
                    return (<td key={r.id}>{w.toFixed(3)} / {a ? ((Number(a.rating) * w) / 100).toFixed(4) : '0.0000'}</td>);
                  })}</tr>);
            })}
          </tbody></table>
      </div>
    </>
  );
}
