import { route, z, HttpError } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';
import { loadMaster, FORM_CODE } from '@/lib/ctq/master.js';
import { autoPublish } from '@/lib/ctq/service.js';

const tier = z.enum(['must_have', 'good_to_have', 'luxury']);
const code = z.string().regex(/^[A-Z]{1,3}$/);
const option = z.object({ id: z.number().int().positive().optional(), label: z.string().trim().min(1).max(255), rating: z.number().min(0).max(1) });
const form = z.enum(['consultant_ctq', 'client_ctq', 'firm_ctq']).default('consultant_ctq');
const schema = z.discriminatedUnion('action', [
  z.object({ form, action: z.literal('category.add'), code, name: z.string().trim().min(1).max(200) }),
  z.object({ form, action: z.literal('category.edit'), code, name: z.string().trim().min(1).max(200) }),
  z.object({ form, action: z.literal('category.delete'), code }),
  z.object({ form, action: z.literal('field.save'), id: z.number().int().positive().optional(), category: code, name: z.string().trim().min(1).max(255), tier, options: z.array(option).min(2).max(30) }),
  z.object({ form, action: z.literal('field.delete'), id: z.number().int().positive() }),
]);

export const GET = route({ page: 'admin_ratings', mode: 'read' }, async ({ req }) => loadMaster(['client_ctq', 'firm_ctq'].find((c) => c === new URL(req.url).searchParams.get('form')) || FORM_CODE));

export const POST = route({ page: 'admin_ratings', mode: 'write', schema }, async ({ user, body }) => {
  const [form] = await q('SELECT id, is_scored FROM ctq_forms WHERE code = ?', [body.form]);
  if (!form) throw new HttpError(404, 'Form not found');
  let note;

  if (body.action === 'category.add') {
    const [dup] = await q('SELECT id FROM ctq_categories WHERE form_id = ? AND code = ?', [form.id, body.code]);
    if (dup) throw new HttpError(400, 'Category code already exists');
    const [{ n }] = await q('SELECT COALESCE(MAX(sort_order),0)+1 n FROM ctq_categories WHERE form_id = ?', [form.id]);
    await q('INSERT INTO ctq_categories (form_id, code, name, sort_order) VALUES (?,?,?,?)', [form.id, body.code, body.name, n]);
  } else if (body.action === 'category.edit') {
    await q('UPDATE ctq_categories SET name = ? WHERE form_id = ? AND code = ?', [body.name, form.id, body.code]);
  } else if (body.action === 'category.delete') {
    const [cat] = await q('SELECT id FROM ctq_categories WHERE form_id = ? AND code = ?', [form.id, body.code]);
    if (!cat) throw new HttpError(404, 'Category not found');
    const [used] = await q('SELECT COUNT(*) n FROM ctq_answers a JOIN ctq_fields f ON f.id = a.field_id WHERE f.category_id = ?', [cat.id]);
    if (used.n > 0) {
      await q('UPDATE ctq_fields SET is_active = 0 WHERE category_id = ?', [cat.id]);
      note = 'Category has submitted answers, so its questions were deactivated instead of deleted.';
    } else {
      await q('DELETE FROM ctq_categories WHERE id = ?', [cat.id]);
    }
  } else if (body.action === 'field.delete') {
    const [used] = await q('SELECT COUNT(*) n FROM ctq_answers WHERE field_id = ?', [body.id]);
    if (used.n > 0) {
      await q('UPDATE ctq_fields SET is_active = 0 WHERE id = ?', [body.id]);
      note = 'Question has submitted answers, so it was deactivated instead of deleted.';
    } else {
      await q('DELETE FROM ctq_fields WHERE id = ?', [body.id]);
    }
  } else {
    const [cat] = await q('SELECT id FROM ctq_categories WHERE form_id = ? AND code = ?', [form.id, body.category]);
    if (!cat) throw new HttpError(404, 'Category not found');
    await tx(async (c) => {
      let fieldId = body.id;
      let fcode;
      if (fieldId) {
        const [[f]] = await c.query('SELECT code FROM ctq_fields WHERE id = ?', [fieldId]);
        if (!f) throw new HttpError(404, 'Question not found');
        fcode = f.code;
        await c.execute('UPDATE ctq_fields SET name = ?, priority_tier = ?, category_id = ?, is_active = 1 WHERE id = ?', [body.name, body.tier, cat.id, fieldId]);
      } else {
        const [[{ n }]] = await c.query('SELECT COUNT(*) n FROM ctq_fields WHERE category_id = ?', [cat.id]);
        let seq = n + 1;
        for (;;) {
          fcode = `${body.category}${String(seq).padStart(2, '0')}`;
          const [[dup]] = await c.query('SELECT id FROM ctq_fields WHERE code = ?', [fcode]);
          if (!dup) break;
          seq += 1;
        }
        const [[{ so }]] = await c.query('SELECT COALESCE(MAX(sort_order),0)+1 so FROM ctq_fields');
        const [r] = await c.execute('INSERT INTO ctq_fields (category_id, code, name, priority_tier, sort_order) VALUES (?,?,?,?,?)', [cat.id, fcode, body.name, body.tier, so]);
        fieldId = r.insertId;
        const [roles] = await c.query('SELECT id FROM ctq_scoring_roles');
        if (form.is_scored) for (const ro of roles) await c.execute('INSERT INTO ctq_field_weights (field_id, scoring_role_id, weight_pct) VALUES (?,?,0)', [fieldId, ro.id]);
      }
      const [existing] = await c.query('SELECT id FROM ctq_field_options WHERE field_id = ?', [fieldId]);
      const keep = new Set(body.options.filter((o) => o.id).map((o) => o.id));
      if ([...keep].some((id) => !existing.some((e) => e.id === id))) throw new HttpError(400, 'Invalid option');
      for (const e of existing) {
        if (keep.has(e.id)) continue;
        const [[u]] = await c.query('SELECT COUNT(*) n FROM ctq_answers WHERE option_id = ?', [e.id]);
        if (u.n > 0) await c.execute('UPDATE ctq_field_options SET is_active = 0 WHERE id = ?', [e.id]);
        else await c.execute('DELETE FROM ctq_field_options WHERE id = ?', [e.id]);
      }
      let order = 0;
      for (const o of body.options) {
        order += 1;
        if (o.id) {
          await c.execute('UPDATE ctq_field_options SET label = ?, rating = ?, sort_order = ?, is_active = 1 WHERE id = ?', [o.label, o.rating, order, o.id]);
        } else {
          let seq = order;
          let oc;
          for (;;) {
            oc = `${fcode}-${seq}`;
            const [[dup]] = await c.query('SELECT id FROM ctq_field_options WHERE code = ?', [oc]);
            if (!dup) break;
            seq += 1;
          }
          await c.execute('INSERT INTO ctq_field_options (field_id, code, label, rating, sort_order) VALUES (?,?,?,?,?)', [fieldId, oc, o.label, o.rating, order]);
        }
      }
    });
  }
  const p = form.is_scored ? await autoPublish(user.id, `rating master: ${body.action}`) : { ok: true };
  return { ok: true, note, live: p.ok, ...(await loadMaster(body.form)) };
});
