import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearOf, halfOrder, switchKind } from '../core/year.js';
import { readPrevHalf, prevHalfRow } from '../core/settings.js';

test('yearOf: the year starts in July', () => {
  assert.equal(yearOf('2027-07-01'), 2027);
  assert.equal(yearOf('2027-06-30'), 2026);
  assert.equal(yearOf('2027-12-31'), 2027);
  assert.equal(yearOf('2028-01-01'), 2027);
  assert.equal(yearOf('2028-01-11'), 2027);
  assert.equal(yearOf(''), null);
  assert.equal(yearOf('abc'), null);
  assert.equal(yearOf(null), null);
});

test('halfOrder', () => {
  assert.equal(halfOrder({ year: 2026, semester: 1 }), 4052);
  assert.equal(halfOrder({ year: 2026, semester: 2 }), 4053);
  assert.ok(halfOrder({ year: 2027, semester: 1 }) > halfOrder({ year: 2026, semester: 2 }));
});

const H = (year, semester) => ({ year, semester });
const none = { prev: null, yearHasData: true, targetHasSubjects: false, targetHasData: false };
const kind = (before, after, over = {}) => switchKind({ ...none, before, after, ...over });

test('switchKind: the table of the plan', () => {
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

test('prevHalf: reading and writing the row', () => {
  const value = { year: 2026, semester: 1, semesterStart: '2026-09-01', semesterEnd: '2027-01-20', holidays: ['2026-11-07'], examStart: '2027-01-11', examEnd: '2027-01-20' };
  const row = prevHalfRow(value);
  assert.equal(row.key, 'prevHalf');
  assert.deepEqual(readPrevHalf([{ key: 'other', value: 'x' }, row]), value);
  assert.deepEqual(prevHalfRow(null), { key: 'prevHalf', value: '' });
  assert.equal(readPrevHalf([]), null);
  assert.equal(readPrevHalf([{ key: 'prevHalf', value: '' }]), null);
  assert.equal(readPrevHalf([{ key: 'prevHalf', value: '{bad' }]), null);
  assert.equal(readPrevHalf([prevHalfRow({ ...value, semesterStart: 'x' })]), null);
  assert.equal(readPrevHalf([prevHalfRow({ ...value, semester: 3 })]), null);
  assert.equal(readPrevHalf(undefined), null);
});
