import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import CompositeClient from './CompositeClient.js';

export const dynamic = 'force-dynamic';

export default async function CompositePage() {
  const { page, canWrite } = await requirePage('admin_composite');
  const comps = await q('SELECT id, code, name, weight, source_note FROM composite_components ORDER BY sort_order');
  return (
    <>
      <PageHead title={page.display_name} subtitle="Weights of each component in the composite score. They must total 1.0." readOnly={!canWrite} />
      <CompositeClient comps={comps.map((c) => ({ ...c, weight: Number(c.weight) }))} canWrite={canWrite} />
    </>
  );
}
