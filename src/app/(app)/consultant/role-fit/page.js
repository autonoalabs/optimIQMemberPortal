import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import RoleFitClient from './RoleFitClient.js';

export const dynamic = 'force-dynamic';

// Members only see a fit category, never numeric scores.
function category(score, best) {
  if (score >= best - 1e-9) return 'best';
  return score >= best * 0.85 ? 'moderate' : 'low';
}

export default async function RoleFitPage() {
  const { user, page, canWrite } = await requirePage('consultant_role_fit');
  const [form] = await q("SELECT id FROM ctq_forms WHERE code = 'consultant_ctq'");
  const [sub] = await q("SELECT id FROM ctq_submissions WHERE user_id = ? AND form_id = ? AND status = 'submitted' ORDER BY id DESC LIMIT 1", [user.id, form.id]);
  if (!sub) return (<><PageHead title={page.display_name} /><p>Complete the CTQ form to see your role fit.</p></>);
  const scores = await q(
    `SELECT r.id, r.name, s.score FROM ctq_submission_role_scores s JOIN ctq_scoring_roles r ON r.id = s.scoring_role_id
      WHERE s.submission_id = ? ORDER BY r.sort_order`, [sub.id]);
  const best = Math.max(...scores.map((s) => s.score));
  const chosen = await q("SELECT scoring_role_id FROM user_selected_roles WHERE user_id = ? AND origin = 'role_fit'", [user.id]);
  return (
    <>
      <PageHead title={page.display_name} subtitle="Choose the role(s) you want to be considered for." readOnly={!canWrite} />
      <RoleFitClient canWrite={canWrite}
        roles={scores.map((s) => ({ id: s.id, name: s.name, fit: category(s.score, best) }))}
        selected={chosen.map((c) => c.scoring_role_id)} />
    </>
  );
}
