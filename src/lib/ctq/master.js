import { q } from '@/lib/db.js';

export const FORM_CODE = 'consultant_ctq';

export async function loadMaster(formCode = FORM_CODE) {
  const cats = await q(`SELECT c.code, c.name FROM ctq_categories c JOIN ctq_forms f ON f.id = c.form_id WHERE f.code = ? ORDER BY c.sort_order`, [formCode]);
  const fields = await q(`SELECT f.id, f.code, f.name, f.priority_tier tier, f.is_active, c.code category
    FROM ctq_fields f JOIN ctq_categories c ON c.id = f.category_id JOIN ctq_forms fm ON fm.id = c.form_id WHERE fm.code = ? ORDER BY f.sort_order, f.id`, [formCode]);
  const opts = await q('SELECT id, field_id, label, rating, is_active FROM ctq_field_options WHERE is_active = 1 ORDER BY field_id, sort_order, id');
  return {
    categories: cats.map((c) => ({ ...c })),
    fields: fields.map((f) => ({
      id: f.id, code: f.code, name: f.name, tier: f.tier, active: !!f.is_active, category: f.category,
      options: opts.filter((o) => o.field_id === f.id).map((o) => ({ id: o.id, label: o.label, rating: Number(o.rating) })),
    })),
  };
}
