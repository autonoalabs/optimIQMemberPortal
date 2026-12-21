import 'server-only';
import { q, tx } from '../db.js';
import { evaluate, validateConfig } from './engine.mjs';
import { buildSnapshot } from './snapshot.mjs';
import { isRequiredQuestion } from './priority.mjs';

export async function currentVersion() {
  const [v] = await q('SELECT id, version_no, snapshot FROM ctq_config_versions WHERE is_current = 1 ORDER BY id DESC LIMIT 1');
  if (!v) throw new Error('No published CTQ configuration');
  return v;
}

export async function versionById(id) {
  const [v] = await q('SELECT id, version_no, snapshot FROM ctq_config_versions WHERE id = ?', [id]);
  return v;
}

export async function formByCode(code) {
  const [f] = await q('SELECT * FROM ctq_forms WHERE code = ? AND is_active = 1', [code]);
  return f;
}

export async function latestSubmission(userId, formId) {
  const [s] = await q('SELECT * FROM ctq_submissions WHERE user_id = ? AND form_id = ? ORDER BY id DESC LIMIT 1', [userId, formId]);
  return s;
}

// A draft pins the configuration version that was current when it was started.
export async function ensureDraft(userId, form) {
  const existing = await latestSubmission(userId, form.id);
  if (existing && existing.status === 'draft') return existing;
  const v = await currentVersion();
  const res = await q('INSERT INTO ctq_submissions (user_id, form_id, config_version_id) VALUES (?,?,?)', [userId, form.id, v.id]);
  return (await q('SELECT * FROM ctq_submissions WHERE id = ?', [res.insertId]))[0];
}

export async function loadAnswers(submissionId) {
  const rows = await q('SELECT field_id, option_id FROM ctq_answers WHERE submission_id = ?', [submissionId]);
  return Object.fromEntries(rows.map((r) => [r.field_id, r.option_id]));
}

// Unscored forms (firm/client) are not versioned; their live questions come straight from the DB.
export async function liveFields(formId) {
  const fields = await q(`SELECT f.id, f.code, f.name, f.priority_tier tier, c.code cat, c.name cat_name, c.description cat_desc FROM ctq_fields f
    JOIN ctq_categories c ON c.id = f.category_id WHERE c.form_id = ? AND f.is_active = 1 ORDER BY c.sort_order, f.sort_order, f.id`, [formId]);
  const opts = await q(`SELECT o.id, o.field_id, o.label, o.rating FROM ctq_field_options o JOIN ctq_fields f ON f.id = o.field_id
    JOIN ctq_categories c ON c.id = f.category_id WHERE c.form_id = ? AND o.is_active = 1 ORDER BY o.sort_order, o.id`, [formId]);
  return fields.map((f) => ({
    id: f.id, code: f.code, name: f.name, tier: f.tier, active: true, cat: f.cat, catName: f.cat_name, catDesc: f.cat_desc,
    options: opts.filter((o) => o.field_id === f.id).map((o) => ({ id: o.id, label: o.label, rating: Number(o.rating) })),
  }));
}

export async function saveAnswers(sub, snap, answers, step) {
  const fields = new Map(snap.fields.filter((f) => f.active).map((f) => [f.id, f]));
  await tx(async (c) => {
    for (const [fid, oid] of Object.entries(answers)) {
      const f = fields.get(Number(fid));
      const o = f?.options.find((x) => x.id === Number(oid));
      if (!o) throw Object.assign(new Error('Invalid answer'), { status: 400 });
      await c.execute(
        `INSERT INTO ctq_answers (submission_id, field_id, option_id, rating) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE option_id = VALUES(option_id), rating = VALUES(rating)`, [sub.id, f.id, o.id, o.rating]);
    }
    await c.execute('UPDATE ctq_submissions SET current_step = ? WHERE id = ?', [step, sub.id]);
  });
}

export async function loadInputs(submissionId) {
  const rows = await q('SELECT component_code, score FROM ctq_component_inputs WHERE submission_id = ?', [submissionId]);
  return Object.fromEntries(rows.map((r) => [r.component_code, r.score]));
}

// Recomputes and stores every derived score for a submission using its pinned configuration.
export async function recompute(submissionId) {
  const [sub] = await q('SELECT * FROM ctq_submissions WHERE id = ?', [submissionId]);
  const ver = await versionById(sub.config_version_id);
  const snap = ver.snapshot;
  const answers = await loadAnswers(submissionId);
  const inputs = await loadInputs(submissionId);
  const [declared] = await q('SELECT scoring_role_id FROM user_selected_roles WHERE user_id = ? ORDER BY created_at LIMIT 1', [sub.user_id]);
  const r = evaluate(snap, answers, inputs, declared?.scoring_role_id ?? sub.declared_role_id ?? null);
  await tx(async (c) => {
    for (const [rid, v] of Object.entries(r.perRole)) {
      await c.execute(
        `INSERT INTO ctq_submission_role_scores (submission_id, scoring_role_id, score, fast_track_score) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE score = VALUES(score), fast_track_score = VALUES(fast_track_score)`,
        [submissionId, Number(rid), v.score, v.fastTrack]);
    }
    await c.execute(
      `INSERT INTO ctq_scores (submission_id, best_role_id, ctq_score, role_alignment, composite_score, cert_tier_id) VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE best_role_id = VALUES(best_role_id), ctq_score = VALUES(ctq_score),
         role_alignment = VALUES(role_alignment), composite_score = VALUES(composite_score), cert_tier_id = VALUES(cert_tier_id)`,
      [submissionId, r.bestRoleId, r.ctqScore, r.alignment, r.composite, r.tier.id]);
  });
  return r;
}

export async function submit(sub, snap, isScored, form) {
  if (isScored) {
    const answers = await loadAnswers(sub.id);
    const missing = snap.fields.filter((f) => f.active && isRequiredQuestion(f) && !answers[f.id]).length;
    if (missing) throw Object.assign(new Error(`${missing} question(s) still unanswered`), { status: 400 });
  }
  if (!isScored && form?.is_required) {
    const answers = await loadAnswers(sub.id);
    const missing = (await liveFields(form.id)).filter((f) => isRequiredQuestion(f) && !answers[f.id]).length;
    if (missing) throw Object.assign(new Error(`${missing} required question(s) still unanswered`), { status: 400 });
  }
  await q("UPDATE ctq_submissions SET status = 'submitted', submitted_at = UTC_TIMESTAMP() WHERE id = ? AND status = 'draft'", [sub.id]);
  if (isScored) await recompute(sub.id);
}

// Called after every config save so new submissions pick up the change; invalid configs stay unpublished.
export async function autoPublish(userId, notes) {
  try { return await publish(userId, notes); } catch { return { ok: false, errors: ['publish failed'] }; }
}

// Publishes the live master tables as a new immutable version. Existing submissions keep their pinned version.
export async function publish(userId, notes) {
  return tx((c) => publishInTransaction(c, userId, notes));
}

export async function publishInTransaction(c, userId, notes) {
  const snap = await buildSnapshot(c);
  const errors = validateConfig(snap);
  if (errors.length) return { ok: false, errors };
  const [[{ n }]] = await c.query('SELECT COALESCE(MAX(version_no),0) n FROM ctq_config_versions');
  await c.query('UPDATE ctq_config_versions SET is_current = 0');
  const [res] = await c.execute(
    'INSERT INTO ctq_config_versions (version_no, snapshot, notes, published_by, is_current) VALUES (?,?,?,?,1)',
    [n + 1, JSON.stringify(snap), notes || null, userId]);
  return { ok: true, version: n + 1, id: res.insertId };
}
