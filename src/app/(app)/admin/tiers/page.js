import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import TiersClient from './TiersClient.js';

export const dynamic = 'force-dynamic';

export default async function TiersPage() {
  const { page, canWrite } = await requirePage('admin_tiers');
  const tiers = await q('SELECT id, short_code, name, meaning, min_score FROM cert_tiers ORDER BY sort_order');
  return (
    <>
      <PageHead title={page.display_name} subtitle="A composite score maps to the highest tier whose minimum it reaches." readOnly={!canWrite} />
      <TiersClient tiers={tiers.map((t) => ({ ...t, min_score: Number(t.min_score) }))} canWrite={canWrite} />
    </>
  );
}
