import { route, z, HttpError } from '@/lib/api.js';
import { tx } from '@/lib/db.js';
import { publishInTransaction } from '@/lib/ctq/service.js';
import { WEIGHT_TOTAL_TOLERANCE } from '@/lib/ctq/engine.mjs';

const schema = z.object({
  items: z.array(z.object({
    fieldId: z.number().int().positive(),
    roleId: z.number().int().positive(),
    weight: z.number().min(0).max(100).refine((value) => Number.isInteger(value * 1_000_000), 'Weight supports at most six decimal places'),
  })).min(1).max(2000),
});

export const PUT = route({ page: 'admin_weightage', mode: 'write', schema }, async ({ user, body }) => {
  const totals = new Map();
  for (const item of body.items) totals.set(item.roleId, (totals.get(item.roleId) || 0) + item.weight);
  const invalid = [...totals].filter(([, total]) => Math.abs(total - 100) > WEIGHT_TOTAL_TOLERANCE);
  if (invalid.length) throw new HttpError(400, 'Each role total must be 100% within 0.001%.');

  const published = await tx(async (c) => {
    for (const i of body.items) {
      await c.execute(
        `INSERT INTO ctq_field_weights (field_id, scoring_role_id, weight_pct) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE weight_pct = VALUES(weight_pct)`, [i.fieldId, i.roleId, i.weight]);
    }
    const result = await publishInTransaction(c, user.id, 'weightage update');
    if (!result.ok) throw new HttpError(400, result.errors.join('; '));
    return result;
  });
  return { ok: true, live: true, version: published.version };
});
