// Builds an immutable snapshot of all scoring master data. Used by publish + seed.
export async function buildSnapshot(conn) {
  const q = async (sql) => (await conn.query(sql))[0];
  const roles = await q('SELECT id, code, name FROM ctq_scoring_roles ORDER BY sort_order');
  const fields = await q(`SELECT f.id, f.code, f.name, f.priority_tier tier, f.is_active active, f.sort_order,
      c.code cat, c.name cat_name FROM ctq_fields f JOIN ctq_categories c ON c.id=f.category_id
      JOIN ctq_forms fm ON fm.id=c.form_id AND fm.is_scored=1 ORDER BY f.sort_order`);
  const weights = await q('SELECT field_id, scoring_role_id, weight_pct FROM ctq_field_weights');
  const options = await q('SELECT id, field_id, code, label, rating, sort_order, is_active FROM ctq_field_options ORDER BY sort_order');
  const tiers = await q('SELECT id, code, sort_order, min_score, short_code, name, badge, is_floor FROM cert_tiers ORDER BY sort_order');
  const components = await q('SELECT code, name, weight FROM composite_components ORDER BY sort_order');
  const rates = await q('SELECT scoring_role_id, cert_tier_id, min_usd_day, max_usd_day FROM rate_card');
  return {
    roles: roles.map((r) => ({ ...r })),
    fields: fields.map((f) => ({
      id: f.id, code: f.code, name: f.name, tier: f.tier, active: !!f.active, cat: f.cat, catName: f.cat_name,
      weights: Object.fromEntries(weights.filter((w) => w.field_id === f.id).map((w) => [w.scoring_role_id, Number(w.weight_pct)])),
      options: options.filter((o) => o.field_id === f.id && o.is_active)
        .map((o) => ({ id: o.id, code: o.code, label: o.label, rating: Number(o.rating) })),
    })),
    tiers: tiers.map((t) => ({ ...t, min_score: Number(t.min_score), is_floor: !!t.is_floor })),
    components: components.map((c) => ({ ...c, weight: Number(c.weight) })),
    rates,
  };
}
