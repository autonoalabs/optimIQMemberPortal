import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';

export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  const { page } = await requirePage('admin_dashboard');
  const [u] = await q("SELECT SUM(user_type='consultant') c, SUM(user_type='firm') f, SUM(user_type='client') cl, SUM(user_type='staff') s FROM users");
  const [s] = await q("SELECT SUM(s.status='submitted') sub, SUM(s.status='draft') dr FROM ctq_submissions s JOIN users u ON u.id = s.user_id WHERE u.user_type <> 'staff'");
  const [v] = await q('SELECT version_no, published_at FROM ctq_config_versions WHERE is_current = 1');
  const stats = [
    ['Consultants', u.c], ['Consulting firms', u.f], ['Clients', u.cl], ['Staff', u.s],
    ['Submitted CTQs', s.sub || 0], ['Drafts in progress', s.dr || 0], ['Live scoring version', v ? `v${v.version_no}` : '—'],
  ];
  return (
    <>
      <PageHead title={page.display_name} subtitle="Platform overview" />
      <div className={ui.grid}>
        {stats.map(([k, val]) => (<div key={k} className={ui.stat}><span>{k}</span><b>{val ?? 0}</b></div>))}
      </div>
    </>
  );
}
