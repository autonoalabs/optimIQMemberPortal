import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import TermsAdminClient from './TermsAdminClient.js';

export const dynamic = 'force-dynamic';

export default async function TermsAdmin() {
  const { page, canWrite } = await requirePage('admin_terms');
  const docs = await q('SELECT id, audience, code, title, summary, body, version, is_visible FROM terms_documents WHERE is_current = 1 ORDER BY audience, sort_order');
  return (
    <>
      <PageHead title={page.display_name} subtitle="Editing creates a new version, so every user must accept it again." readOnly={!canWrite} />
      <TermsAdminClient docs={docs} canWrite={canWrite} />
    </>
  );
}
