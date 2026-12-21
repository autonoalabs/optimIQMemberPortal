import Link from 'next/link';
import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';
import Pagination from '@/components/ui/Pagination.js';
import { PAGE_SIZE, pagination, searchPattern } from '@/lib/pagination.mjs';

export const dynamic = 'force-dynamic';

export default async function SubmissionsPage({ searchParams }) {
  const { page } = await requirePage('admin_submissions');
  const sp = await searchParams;
  const uid = typeof sp?.user === 'string' && /^[1-9]\d{0,14}$/.test(sp.user) ? sp.user : '';
  const TABS = [['consultant', 'Consultant'], ['client', 'Client'], ['firm', 'Firm']];
  const type = TABS.some(([c]) => c === sp?.type) ? sp.type : 'consultant';
  const status = ['draft', 'submitted'].includes(sp?.status) ? sp.status : '';
  const bestRoles = await q('SELECT id, name FROM ctq_scoring_roles ORDER BY sort_order, id');
  const bestRole = bestRoles.some((r) => String(r.id) === sp?.bestRole) ? sp.bestRole : '';
  const { text: search, pattern } = searchPattern(sp?.q);
  const conditions = [
    'u.user_type = ?',
    `s.id = (SELECT MAX(s2.id) FROM ctq_submissions s2 WHERE s2.user_id = s.user_id AND s2.form_id = s.form_id
               AND s2.status = s.status)`,
  ];
  const args = [type];
  if (uid) { conditions.push('s.user_id = ?'); args.push(uid); }
  if (status) { conditions.push('s.status = ?'); args.push(status); }
  if (bestRole) { conditions.push('sc.best_role_id = ?'); args.push(bestRole); }
  if (search) { conditions.push("(u.full_name LIKE ? ESCAPE '=' OR u.email LIKE ? ESCAPE '=' OR f.title LIKE ? ESCAPE '=')"); args.push(pattern, pattern, pattern); }
  const where = `WHERE ${conditions.join(' AND ')}`;
  const joins = `FROM ctq_submissions s
       JOIN users u ON u.id = s.user_id JOIN ctq_forms f ON f.id = s.form_id
       JOIN ctq_config_versions v ON v.id = s.config_version_id
       LEFT JOIN ctq_scores sc ON sc.submission_id = s.id`;
  const [{ total }] = await q(`SELECT COUNT(*) total ${joins} ${where}`, args);
  const paging = pagination(sp?.page, Number(total));
  const rows = await q(
    `SELECT s.id, s.status, s.submitted_at, s.config_version_id, u.full_name, u.email, u.user_type, f.title form,
            sc.ctq_score, sc.composite_score, r.name best_role, t.short_code tier, v.version_no
       ${joins}
       LEFT JOIN ctq_scoring_roles r ON r.id = sc.best_role_id
       LEFT JOIN cert_tiers t ON t.id = sc.cert_tier_id
      ${where}
      ORDER BY s.updated_at DESC, s.id DESC LIMIT ? OFFSET ?`, [...args, PAGE_SIZE, paging.offset]);
  const f = (n) => (n == null ? '—' : Number(n).toFixed(3));
  return (
    <>
      <PageHead title={page.display_name} subtitle="Every user's selections and computed scores." />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {TABS.map(([code, label]) => (
          <Link key={code} href={`/admin/submissions?${new URLSearchParams({ type: code, ...(search ? { q: search } : {}), ...(status ? { status } : {}), ...(bestRole ? { bestRole } : {}) })}`} style={{ padding: '6px 14px', borderRadius: 999, border: '1px solid var(--line)', fontWeight: type === code ? 700 : 400 }}>{label}</Link>
        ))}
      </div>
      <form key={JSON.stringify([type, uid, search, status, bestRole])} className={ui.bar} action="/admin/submissions">
        <input type="hidden" name="type" value={type} />
        {uid && <input type="hidden" name="user" value={uid} />}
        <label>Search <input className={ui.input} name="q" defaultValue={search} maxLength={100} placeholder="Name, email or form" /></label>
        <label>Status <select className={ui.input} name="status" defaultValue={status}><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option></select></label>
        <label>Best role <select className={ui.input} name="bestRole" defaultValue={bestRole}><option value="">All best roles</option>{bestRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <button className={ui.btn} type="submit">Search</button>
        <Link className={ui.btnGhost} href={`/admin/submissions?type=${type}`}>Clear</Link>
      </form>
      {uid && <p>Showing submissions for user #{uid}. <Link href={`/admin/submissions?type=${type}`}>Show all users</Link></p>}
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>User</th><th>Type</th><th>Form</th><th>Status</th><th>Best role</th><th>CTQ</th><th>Composite</th><th>Tier</th><th>Config</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.full_name}<div className={ui.mono}>{r.email}</div></td>
                <td><span className={ui.pill}>{r.user_type}</span></td>
                <td>{r.form}</td><td>{r.status}</td><td>{r.best_role || '—'}</td>
                <td>{f(r.ctq_score)}</td><td>{f(r.composite_score)}</td><td>{r.tier || '—'}</td>
                <td>v{r.version_no}</td>
                <td><Link href={`/admin/submissions/${r.id}`}>Open</Link></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={10}>No {type} submissions match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/admin/submissions" filters={{ type, user: uid, q: search, status, bestRole }} {...paging} />
    </>
  );
}
