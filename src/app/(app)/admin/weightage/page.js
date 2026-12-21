import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import WeightageClient from './WeightageClient.js';

export const dynamic = 'force-dynamic';

export default async function WeightagePage() {
  const { page, canWrite } = await requirePage('admin_weightage');
  const roles = await q('SELECT id, name FROM ctq_scoring_roles ORDER BY sort_order');
  const fields = await q('SELECT f.id, f.name, c.name cat FROM ctq_fields f JOIN ctq_categories c ON c.id = f.category_id JOIN ctq_forms fm ON fm.id = c.form_id AND fm.is_scored = 1 ORDER BY f.sort_order');
  const w = await q('SELECT field_id, scoring_role_id, weight_pct FROM ctq_field_weights');
  const weights = {};
  for (const r of w) weights[`${r.field_id}:${r.scoring_role_id}`] = Number(r.weight_pct);
  return (
    <>
      <PageHead title={page.display_name} subtitle="Each role's weights must total 100. Changes apply automatically to new submissions." readOnly={!canWrite} />
      <WeightageClient roles={roles} fields={fields} weights={weights} canWrite={canWrite} />
    </>
  );
}
