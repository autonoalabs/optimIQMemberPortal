import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, validateConfig, tierFor } from '../src/lib/ctq/engine.mjs';

const snap = {
  roles: [{ id: 1, code: 'consultant', name: 'Consultant' }, { id: 2, code: 'strategic_advisor', name: 'SA' }],
  fields: [
    { id: 10, code: 'A01', active: true, tier: 'must_have', weights: { 1: 60, 2: 20 }, options: [{ id: 100, rating: 1 }, { id: 101, rating: 0.5 }] },
    { id: 11, code: 'A02', active: true, tier: 'luxury', weights: { 1: 40, 2: 80 }, options: [{ id: 110, rating: 1 }, { id: 111, rating: 0 }] },
  ],
  tiers: [
    { sort_order: 0, min_score: 0, is_floor: true, code: 'TC0' }, { sort_order: 1, min_score: 0.5, is_floor: false, code: 'TC1' },
    { sort_order: 2, min_score: 0.65, is_floor: false, code: 'TC2' },
  ],
  components: [{ code: 'A', weight: 0.5 }, { code: 'B1', weight: 0.5 }],
};

test('config validates', () => assert.deepEqual(validateConfig(snap), []));
test('weights not summing to 100 are rejected', () => {
  const bad = structuredClone(snap); bad.fields[0].weights[1] = 50;
  assert.ok(validateConfig(bad).length > 0);
});
test('weight totals use the explicit precision tolerance', () => {
  const within = structuredClone(snap); within.fields[0].weights[1] = 60.0005;
  assert.deepEqual(validateConfig(within), []);
  const outside = structuredClone(snap); outside.fields[0].weights[1] = 60.0011;
  assert.ok(validateConfig(outside).some((error) => error.includes('must be 100%')));
});
test('scores and best role', () => {
  const r = evaluate(snap, { 10: 101, 11: 110 }, {}, 1);
  assert.ok(Math.abs(r.perRole[1].score - 0.7) < 1e-9);
  assert.ok(Math.abs(r.perRole[2].score - 0.9) < 1e-9);
  assert.equal(r.bestRoleId, 2);
  assert.equal(r.alignment, 'review');
});
test('fast-track uses must-have only', () => {
  const r = evaluate(snap, { 10: 101 });
  assert.ok(Math.abs(r.perRole[1].fastTrack - 0.5) < 1e-9);
});
test('composite and tier thresholds are inclusive', () => {
  const r = evaluate(snap, { 10: 100, 11: 110 }, { B1: 0.3 });
  assert.ok(Math.abs(r.composite - 0.65) < 1e-9);
  assert.equal(r.tier.code, 'TC2');
  assert.equal(tierFor(snap, 0.4999).code, 'TC0');
});
test('config change does not alter a pinned snapshot', () => {
  const pinned = structuredClone(snap);
  const live = structuredClone(snap); live.fields[0].options[0].rating = 0;
  assert.equal(evaluate(pinned, { 10: 100 }).perRole[1].score, 0.6);
  assert.equal(evaluate(live, { 10: 100 }).perRole[1].score, 0);
});
