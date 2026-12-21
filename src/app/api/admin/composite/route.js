import { route, z } from '@/lib/api.js';
import { tx } from '@/lib/db.js';
import { autoPublish } from '@/lib/ctq/service.js';

const schema = z.object({ comps: z.array(z.object({ id: z.number().int().positive(), weight: z.number().min(0).max(1) })).min(1).max(20) });

export const PUT = route({ page: 'admin_composite', mode: 'write', schema }, async ({ user, body }) => {
  await tx(async (c) => {
    for (const x of body.comps) await c.execute('UPDATE composite_components SET weight = ? WHERE id = ?', [x.weight, x.id]);
  });
  const p = await autoPublish(user.id, 'composite update');
  return { ok: true, live: p.ok, errors: p.errors };
});
