import test from 'node:test';
import assert from 'node:assert/strict';
import { isRequiredQuestion } from '../src/lib/ctq/priority.mjs';

test('configured question priorities determine required validation', () => {
  assert.equal(isRequiredQuestion({ tier: 'must_have' }), true);
  assert.equal(isRequiredQuestion({ tier: 'good_to_have' }), false);
  assert.equal(isRequiredQuestion({ tier: 'luxury' }), false);
  assert.equal(isRequiredQuestion({}), true);
});
