import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearOf, halfOrder, switchKind } from '../core/year.js';

test('yearOf: the study year starts in July', () => {
  assert.equal(yearOf('2027-07-01'), 2027);
  assert.equal(yearOf('2027-06-30'), 2026);
  assert.equal(yearOf('2027-09-01'), 2027);
  assert.equal(yearOf('2027-12-31'), 2027);
  assert.equal(yearOf('2028-01-01'), 2027);
  assert.equal(yearOf('2028-01-11'), 2027);
  assert.equal(yearOf(''), null);
  assert.equal(yearOf('2027-13-01'), null);
  assert.equal(yearOf(undefined), null);
});

test('halfOrder', () => {
  assert.ok(halfOrder({ year: 2026, semester: 1 }) < halfOrder({ year: 2026, semester: 2 }));
  assert.ok(halfOrder({ year: 2026, semester: 2 }) < halfOrder({ year: 2027, semester: 1 }));
});

test('switchKind', () => {
  const H = (year, semester) => ({ year, semester });
  const none = { prev: null, yearHasData: true, targetHasSubjects: false, targetHasData: false };
  const kind = (before, after, over = {}) => switchKind({ ...none, before, after, ...over });
  assert.equal(kind(null, H(2026, 1)), 'first');
  assert.equal(kind(H(2026, 1), H(2026, 1)), 'same');
  assert.equal(kind(H(2026, 1), H(2026, 2)), 'switch');
  assert.equal(kind(H(2026, 2), H(2027, 1)), 'switch');
  assert.equal(kind(H(2026, 1), H(2027, 1), { yearHasData: false }), 'fix');
  assert.equal(kind(H(2026, 1), H(2026, 2), { yearHasData: false }), 'fix');
  assert.equal(kind(H(2028, 1), H(2027, 1), { yearHasData: false, prev: H(2026, 1) }), 'fix');
  assert.equal(kind(H(2027, 1), H(2026, 1), { yearHasData: false, targetHasSubjects: true, targetHasData: true }), 'past');
  assert.equal(kind(H(2026, 2), H(2026, 1), { prev: H(2026, 1) }), 'past');
  assert.equal(kind(H(2027, 1), H(2026, 2), { yearHasData: false, prev: H(2026, 2) }), 'past');
  assert.equal(kind(H(2027, 2), H(2027, 1), { yearHasData: false, prev: H(2026, 2), targetHasSubjects: true }), 'fix');
  assert.equal(kind(H(2026, 1), H(2027, 1), { yearHasData: false, targetHasSubjects: true }), 'switch');
  assert.equal(kind(H(2026, 2), H(2026, 1)), 'switch');
});
