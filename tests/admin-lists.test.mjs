import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SIZE, pageNumber, pagination, pageLinks, searchPattern } from '../src/lib/pagination.mjs';
import { groupCompositeInputs } from '../src/lib/ctq/input-groups.mjs';
import { accessRoleOptions } from '../src/lib/roles.mjs';

test('pagination limits and validates page numbers', () => {
  assert.equal(pageNumber('3'), 3);
  for (const invalid of ['0', '-1', '1x', '1.5', '9999999999', undefined]) assert.equal(pageNumber(invalid), 1);
  assert.equal(PAGE_SIZE, 10);
  assert.deepEqual(pagination('3', 21), { page: 3, pages: 3, total: 21, offset: 20 });
  assert.deepEqual(pagination('9', 11), { page: 2, pages: 2, total: 11, offset: 10 });
  assert.deepEqual(pagination('1', 0), { page: 1, pages: 1, total: 0, offset: 0 });
  assert.deepEqual(pageLinks(5, 10), [1, null, 4, 5, 6, null, 10]);
  assert.deepEqual(pageLinks(1, 2), [1, 2]);
});

test('search escapes SQL LIKE wildcards and limits query length', () => {
  assert.deepEqual(searchPattern(' a%_== '), { text: 'a%_==', pattern: '%a=%=_====%' });
  assert.equal(searchPattern('x'.repeat(120)).text.length, 100);
});

test('composite groups contain the requested fields independently', () => {
  const groups = groupCompositeInputs(['B1', 'B2', 'C', 'D', 'E', 'F'].map((code) => ({ code })));
  assert.deepEqual(groups.map((g) => [g.id, g.comps.map((c) => c.code)]), [
    ['competency', ['B1', 'B2']], ['impact', ['C', 'D', 'E']], ['other', ['F']],
  ]);
});

test('access role filters follow the selected user type', () => {
  const roles = ['master_admin', 'super_admin', 'staff_internal', 'staff_external', 'consultant', 'firm', 'client'].map((code) => ({ code }));
  assert.deepEqual(accessRoleOptions(roles, ''), roles);
  assert.deepEqual(accessRoleOptions(roles, 'staff').map((r) => r.code), ['master_admin', 'super_admin', 'staff_internal', 'staff_external']);
  for (const type of ['consultant', 'firm', 'client']) assert.deepEqual(accessRoleOptions(roles, type), []);
});
