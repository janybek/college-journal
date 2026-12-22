import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCHEME, DEFAULT_SPLIT } from '../core/scoring.js';
import { rulesText, parseRules, finalFields, readFinal, recount, isCurrentHalf } from '../core/finals.js';

const rules = parseRules(rulesText(DEFAULT_SCHEME, DEFAULT_SPLIT));
const U = (unit, current, self, control, manual = null) => ({
  unit, current, manual, self, control, total: current === null || self === null || control === null ? null : current + self + control,
});
const attempt = (no, outcome, score = null) => ({ no, date: '2027-01-15', outcome, score });
const base = () => finalFields({ units: [U(1, 38, 16, 30), U(2, 26, 15, 30)], semester: 47, admitted: true, attempts: [attempt(1, 'score', 35)], rules });

test('rulesText and parseRules', () => {
  const { editDays, ...points } = DEFAULT_SCHEME;                                      // the editing window is not a rule of grading
  assert.deepEqual(rules, { scheme: points, split: { ...DEFAULT_SPLIT } });
  for (const bad of ['', 'x', '{}', 'null', undefined]) assert.equal(parseRules(bad), null, String(bad));
});

test('finalFields and readFinal', () => {
  const fields = base();
  assert.deepEqual([fields.semester, fields.admitted, fields.status, fields.exam, fields.total, fields.word, fields.attempts],
    [47, true, 'done', 35, 82, 'good', '1|2027-01-15|35']);
  const read = readFinal(fields, rules);
  assert.deepEqual(read.units, [
    { ...U(1, 38, 16, 30), word: 'good', currentLow: false, controlLow: false },
    { ...U(2, 26, 15, 30), word: 'fair', currentLow: false, controlLow: false },
  ]);
  assert.deepEqual([read.preliminary, read.semester, read.complete, read.admitted, read.status, read.exam, read.total, read.word, read.tries, read.next],
    [78, 47, true, true, 'done', 35, 82, 'good', 1, null]);
  assert.deepEqual(read.attempts, [attempt(1, 'score', 35)]);
});

test('recount: a changed control mark moves the semester and the total', () => {
  const next = recount(base(), { changes: [{ unit: 2, field: 'control', value: 10 }] }, rules);
  assert.equal(readFinal(next, rules).units[1].total, 51);
  assert.deepEqual([next.semester, next.total, next.word], [41, 76, 'fair']);
});

test('recount: manual current and a new attempt', () => {
  const next = recount(base(), { changes: [{ unit: 1, field: 'current', value: 20, manual: 20 }] }, rules);
  assert.deepEqual([readFinal(next, rules).units[0].current, readFinal(next, rules).units[0].manual], [20, 20]);
  const retake = recount(base(), { attempts: [attempt(1, 'score', 35), attempt(2, 'score', 40)] }, rules);
  assert.deepEqual([retake.semester, retake.admitted, retake.exam, retake.total], [47, true, 40, 87]);
});

test('recount: semester at the admission is not admitted, the semester stays', () => {
  const next = recount(base(), { changes: [{ unit: 1, field: 'control', value: 0 }, { unit: 1, field: 'current', value: 0 }, { unit: 2, field: 'current', value: 0 }, { unit: 2, field: 'control', value: 0 }] }, rules);
  assert.deepEqual([next.semester, next.admitted, next.status, next.total, next.word], [9, false, 'not_admitted', null, '']);
});

test('a unit without a total: not complete and not admitted', () => {
  const fields = finalFields({ units: [U(1, 38, 16, 30), U(2, 26, null, 30)], semester: 50, admitted: false, attempts: [], rules });
  const read = readFinal(fields, rules);
  assert.deepEqual([read.complete, read.admitted, read.status, read.word], [false, false, 'not_admitted', null]);
  const counted = recount(fields, { changes: [] }, rules);
  assert.equal(counted.admitted, false);
});

test('other thresholds change the word', () => {
  const strict = { ...rules, scheme: { ...rules.scheme, good: 85 } };
  const next = recount(base(), { changes: [] }, strict);
  assert.equal(next.word, 'fair');
});

test('attempts "I" and "absent"', () => {
  const make = (outcome) => finalFields({ units: [U(1, 38, 16, 30)], semester: 50, admitted: true, attempts: [attempt(1, outcome)], rules }).status;
  assert.equal(make('incomplete'), 'incomplete');
  assert.equal(make('absent'), 'absent');
});

test('isCurrentHalf', () => {
  assert.equal(isCurrentHalf({ year: 2026, half: 1 }, { year: 2026, semester: 1 }), true);
  assert.equal(isCurrentHalf({ year: 2026, half: 2 }, { year: 2026, semester: 1 }), false);
  assert.equal(isCurrentHalf({ year: 2025, half: 1 }, { year: 2026, semester: 1 }), false);
});
