import { route, z } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';
import { recompute } from '@/lib/ctq/service.js';

const schema = z.object({
  inputs: z.array(z.object({ code: z.string().regex(/^[A-Za-z0-9_]{1,10}$/), score: z.number().min(0).max(1) })).max(10),
});

export const POST = route({ page: 'admin_submissions', mode: 'write', schema }, async ({ user, body, params }) => {
  const id = Number.parseInt(params.id, 10);
  const [s] = await q('SELECT id FROM ctq_submissions WHERE id = ?', [id]);
  if (!s) return Response.json({ error: 'Not found' }, { status: 404 });
  await tx(async (c) => {
    for (const i of body.inputs) {
      await c.execute(
        `INSERT INTO ctq_component_inputs (submission_id, component_code, score, entered_by) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE score = VALUES(score), entered_by = VALUES(entered_by)`, [id, i.code, i.score, user.id]);
    }
  });
  await recompute(id);
  return { ok: true };
});
