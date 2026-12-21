// Pure scoring engine: no I/O. Mirrors the CTQ workbook formulas.

const EPS = 1e-6;
export const WEIGHT_TOTAL_TOLERANCE = 0.001;

export function validateConfig(snap) {
  const errors = [];
  for (const role of snap.roles) {
    const total = snap.fields.filter((f) => f.active).reduce((s, f) => s + (f.weights[role.id] || 0), 0);
    if (Math.abs(total - 100) > WEIGHT_TOTAL_TOLERANCE) errors.push(`${role.name} weights total ${total.toFixed(4)}%, must be 100%`);
  }
  const compTotal = snap.components.reduce((s, c) => s + c.weight, 0);
  if (Math.abs(compTotal - 1) > EPS) errors.push(`Composite component weights total ${(compTotal * 100).toFixed(2)}%, must be 100%`);
  const tiers = [...snap.tiers].sort((a, b) => a.sort_order - b.sort_order);
  if (!tiers.length || tiers[0].min_score !== 0) errors.push('Lowest tier must start at 0.00');
  if (tiers.filter((t) => t.is_floor).length !== 1) errors.push('Exactly one tier must be the "not certified" floor');
  for (let i = 1; i < tiers.length; i++) if (tiers[i].min_score <= tiers[i - 1].min_score) errors.push('Tier minimum scores must be strictly ascending');
  for (const f of snap.fields.filter((x) => x.active)) {
    if (!f.options.length) errors.push(`Field ${f.code} has no options`);
    for (const o of f.options) if (o.rating < 0 || o.rating > 1) errors.push(`Option ${o.code} rating must be 0-1`);
  }
  return errors;
}

// answers: { [fieldId]: optionId }
export function scoreCtq(snap, answers) {
  const perRole = {};
  for (const role of snap.roles) {
    let score = 0, crit = 0, critW = 0;
    for (const f of snap.fields) {
      if (!f.active) continue;
      const w = (f.weights[role.id] || 0) / 100;
      const opt = f.options.find((o) => o.id === answers[f.id]);
      const rating = opt ? opt.rating : 0;
      score += rating * w;
      if (f.tier === 'must_have') { crit += rating * w; critW += w; }
    }
    perRole[role.id] = { score, fastTrack: critW ? crit / critW : 0 };
  }
  const ranked = snap.roles.map((r) => ({ id: r.id, code: r.code, ...perRole[r.id] }));
  // Ties resolve in role order (Consultant, Strategic Advisor, Project Manager), as in the workbook.
  const best = ranked.reduce((a, b) => (b.score > a.score + 1e-12 ? b : a));
  return { perRole, bestRoleId: best.id, bestRoleCode: best.code, ctqScore: best.score };
}

export function tierFor(snap, score) {
  const tiers = [...snap.tiers].sort((a, b) => a.sort_order - b.sort_order);
  let hit = tiers[0];
  for (const t of tiers) if (score + 1e-12 >= t.min_score) hit = t;
  return hit;
}

// inputs: { B1, B2, C, D, E } scores 0-1 (missing = 0). A comes from ctqScore.
export function scoreComposite(snap, ctqScore, inputs = {}) {
  let total = 0;
  for (const c of snap.components) total += c.weight * (c.code === 'A' ? ctqScore : Number(inputs[c.code] || 0));
  return { composite: total, tier: tierFor(snap, total) };
}

export function evaluate(snap, answers, inputs = {}, declaredRoleId = null) {
  const ctq = scoreCtq(snap, answers);
  const comp = scoreComposite(snap, ctq.ctqScore, inputs);
  return {
    ...ctq, ...comp,
    alignment: declaredRoleId == null ? null : declaredRoleId === ctq.bestRoleId ? 'aligned' : 'review',
  };
}
