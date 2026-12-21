import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import PagesClient from './PagesClient.js';

export const dynamic = 'force-dynamic';

export default async function PagesAdmin() {
  const { page, canWrite } = await requirePage('admin_pages');
  const roles = await q('SELECT id, name, is_full_access FROM roles ORDER BY id');
  const pages = await q('SELECT id, code, route, display_name, show_in_nav, is_active FROM pages ORDER BY section, nav_order, id');
  const perms = await q('SELECT role_id, page_id, can_read, can_write FROM role_page_permissions');
  const map = {};
  for (const p of perms) map[`${p.role_id}:${p.page_id}`] = p.can_write ? 'w' : p.can_read ? 'r' : '';
  return (
    <>
      <PageHead title={page.display_name} subtitle="Pages live in the database; only the display names below appear in the app. Full-access roles bypass this matrix." readOnly={!canWrite} />
      <PagesClient roles={roles.filter((r) => !r.is_full_access)} pages={pages.map((p) => ({ ...p, show_in_nav: !!p.show_in_nav, is_active: !!p.is_active }))} map={map} canWrite={canWrite} />
    </>
  );
}
