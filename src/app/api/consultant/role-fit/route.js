import { route, z, HttpError } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const schema = z.object({ roleIds: z.array(z.number().int().positive()).min(1).max(10) });

export const POST = route({ page: 'consultant_role_fit', mode: 'write', schema }, async ({ user, body }) => {
  const [form] = await q("SELECT id FROM ctq_forms WHERE code = 'consultant_ctq'");
  const [sub] = await q("SELECT id FROM ctq_submissions WHERE user_id = ? AND form_id = ? AND status = 'submitted' ORDER BY id DESC LIMIT 1", [user.id, form.id]);
  if (!sub) return Response.json({ error: 'Submit the CTQ first' }, { status: 400 });
  const scores = await q('SELECT scoring_role_id id, score FROM ctq_submission_role_scores WHERE submission_id = ?', [sub.id]);
  const best = Math.max(...scores.map((s) => s.score));
  const allowed = new Set(scores.filter((s) => s.score >= best * 0.85).map((s) => s.id));
  if (body.roleIds.some((id) => !allowed.has(id))) return Response.json({ error: 'Low-fit roles cannot be selected' }, { status: 400 });
  const result = await tx(async (c) => {
    await c.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [user.id]);
    const [existing] = await c.execute(
      "SELECT scoring_role_id FROM user_selected_roles WHERE user_id = ? AND origin = 'role_fit' ORDER BY scoring_role_id",
      [user.id]);
    if (existing.length) {
      const currentIds = existing.map((r) => Number(r.scoring_role_id));
      const requestedIds = [...body.roleIds].sort((a, b) => a - b);
      if (currentIds.length !== requestedIds.length || currentIds.some((id, i) => id !== requestedIds[i])) {
        throw new HttpError(409, 'Your role selection has already been saved and cannot be changed.');
      }
      return { created: false, roleIds: currentIds };
    }
    for (const id of body.roleIds) {
      await c.execute(
        `INSERT INTO user_selected_roles (user_id, scoring_role_id, origin) VALUES (?,?,'role_fit')
         ON DUPLICATE KEY UPDATE origin = 'role_fit'`, [user.id, id]);
    }
    return { created: true, roleIds: [...body.roleIds].sort((a, b) => a - b) };
  });
  return { ok: true, saved: true, roleIds: result.roleIds };
});
