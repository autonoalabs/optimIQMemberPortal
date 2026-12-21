import Link from 'next/link';
import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';
import UsersClient from './UsersClient.js';
import Pagination from '@/components/ui/Pagination.js';
import { PAGE_SIZE, pagination, searchPattern } from '@/lib/pagination.mjs';
import { accessRoleOptions } from '@/lib/roles.mjs';

export const dynamic = 'force-dynamic';

export default async function UsersPage({ searchParams }) {
  const { page, canWrite } = await requirePage('admin_users');
  const sp = await searchParams;
  const type = ['consultant', 'staff', 'firm', 'client'].includes(sp?.type) ? sp.type : '';
  const status = ['active', 'disabled'].includes(sp?.status) ? sp.status : '';
  const roles = await q('SELECT id, code, name FROM roles ORDER BY id');
  const bestRoles = await q('SELECT id, name FROM ctq_scoring_roles ORDER BY sort_order, id');
  const availableRoles = accessRoleOptions(roles, type);
  const accessRole = availableRoles.some((r) => String(r.id) === sp?.accessRole) ? sp.accessRole : '';
  const bestRole = bestRoles.some((r) => String(r.id) === sp?.bestRole) ? sp.bestRole : '';
  const { text: search, pattern } = searchPattern(sp?.q);
  const conditions = [];
  const args = [];
  if (type) { conditions.push('u.user_type = ?'); args.push(type); }
  if (status) { conditions.push('u.status = ?'); args.push(status); }
  if (accessRole) { conditions.push('EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role_id = ?)'); args.push(accessRole); }
  if (bestRole) { conditions.push('sc.best_role_id = ?'); args.push(bestRole); }
  if (search) {
    conditions.push("(u.full_name LIKE ? ESCAPE '=' OR u.email LIKE ? ESCAPE '=' OR o.name LIKE ? ESCAPE '=')");
    args.push(pattern, pattern, pattern);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const joins = `FROM users u LEFT JOIN organizations o ON o.id = u.organization_id
       LEFT JOIN ctq_submissions ls ON ls.id = (SELECT MAX(s2.id) FROM ctq_submissions s2 WHERE s2.user_id = u.id AND s2.status = 'submitted')
       LEFT JOIN ctq_scores sc ON sc.submission_id = ls.id`;
  const [{ total }] = await q(`SELECT COUNT(*) total ${joins} ${where}`, args);
  const paging = pagination(sp?.page, Number(total));
  const users = await q(
    `SELECT u.id, u.full_name, u.email, u.user_type, u.status, u.last_login_at, o.name org,
            (SELECT GROUP_CONCAT(r.name ORDER BY r.name SEPARATOR ', ') FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) access_roles,
            (SELECT COUNT(*) FROM ctq_submissions s WHERE s.user_id = u.id AND s.status = 'submitted') submitted,
            ls.id sub_id, sc.ctq_score, sc.composite_score, br.name best_role, t.short_code tier
       ${joins}
       LEFT JOIN ctq_scoring_roles br ON br.id = sc.best_role_id
       LEFT JOIN cert_tiers t ON t.id = sc.cert_tier_id
      ${where} ORDER BY u.id DESC LIMIT ? OFFSET ?`, [...args, PAGE_SIZE, paging.offset]);
  const filters = { q: search, type, status, accessRole, bestRole };
  const typeHref = (nextType) => {
    const nextAccessRole = accessRoleOptions(roles, nextType).some((r) => String(r.id) === accessRole) ? accessRole : '';
    const params = new URLSearchParams(Object.entries({ ...filters, type: nextType, accessRole: nextAccessRole }).filter(([, value]) => value));
    return `/admin/users${params.size ? `?${params}` : ''}`;
  };
  const fmt = (n) => (n == null ? '—' : Number(n).toFixed(3));
  return (
    <>
      <PageHead title={page.display_name} subtitle="All users live in one table, distinguished by user type." readOnly={!canWrite} />
      <nav className={ui.bar} aria-label="User type">
        {[['', 'All'], ['consultant', 'consultant'], ['firm', 'firm'], ['client', 'client'], ['staff', 'staff']].map(([value, label]) => (
          <Link key={value} href={typeHref(value)} className={type === value ? ui.btn : ui.btnGhost} aria-current={type === value ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      <form key={JSON.stringify(filters)} className={ui.bar} action="/admin/users">
        {type && <input type="hidden" name="type" value={type} />}
        <label>Search <input className={ui.input} name="q" defaultValue={search} maxLength={100} placeholder="Name, email or organisation" /></label>
        <label>Status <select className={ui.input} name="status" defaultValue={status}><option value="">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option></select></label>
        {(!type || type === 'staff') && <label>Access role <select className={ui.input} name="accessRole" defaultValue={accessRole}><option value="">All access roles</option>{availableRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
        <label>Best role <select className={ui.input} name="bestRole" defaultValue={bestRole}><option value="">All best roles</option>{bestRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <button className={ui.btn} type="submit">Search</button>
        <Link className={ui.btnGhost} href="/admin/users">Clear</Link>
      </form>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>Name</th><th>Email</th><th>Type</th><th>Access roles</th><th>Organisation</th><th>Status</th><th>Best role</th><th>CTQ</th><th>Composite</th><th>Tier</th><th>Submitted CTQs</th><th>Last login</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                          <td><Link href={`/admin/users/${u.id}`}>{u.full_name}</Link></td><td>{u.email}</td><td><span className={ui.pill}>{u.user_type}</span></td>
                <td>{u.access_roles || '—'}</td><td>{u.org || '—'}</td><td>{u.status}</td>
                          <td>{u.best_role || '—'}</td><td>{fmt(u.ctq_score)}</td><td>{fmt(u.composite_score)}</td><td>{u.tier || '—'}</td>
                          <td>{u.submitted ? <Link href={`/admin/submissions?user=${u.id}&type=${u.user_type}`}>{u.submitted} view</Link> : 0}</td>
                <td>{u.last_login_at ? new Date(u.last_login_at).toISOString().slice(0, 16).replace('T', ' ') : '—'}</td>
              </tr>
            ))}
            {!users.length && <tr><td colSpan={12}>No users match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/admin/users" filters={filters} {...paging} />
      {canWrite && <UsersClient roles={roles} />}
    </>
  );
}
