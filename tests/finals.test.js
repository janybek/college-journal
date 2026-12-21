import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCHEME, DEFAULT_SPLIT } from '../core/scoring.js';
import { rulesText, parseRules, finalFields, readFinal, recount, isCurrentHalf } from '../core/finals.js';
import { triesOf } from '../core/exam.js';

const { editDays, ...scheme } = DEFAULT_SCHEME;
const rules = { scheme, split: DEFAULT_SPLIT };
const units = [
  { unit: 1, current: 38, manual: null, self: 16, control: 30, total: 84 },
  { unit: 2, current: 26, manual: 26, self: 15, control: 30, total: 71 },
];
const A = (no, outcome, score = null) => ({ no, outcome, score, date: '2027-01-15' });
const fields = (over = {}) => finalFields({ units, semester: 47, admitted: true, attempts: [A(1, 'score', 35)], rules, ...over });

test('rulesText and parseRules', () => {
  const text = rulesText(scheme, DEFAULT_SPLIT);
  assert.deepEqual(parseRules(text), rules);
  assert.equal(parseRules(''), null);
  assert.equal(parseRules('{bad'), null);
  assert.equal(parseRules('{"scheme":{},"split":{}}'), null);
  assert.equal(parseRules(null), null);
});

test('finalFields and readFinal', () => {
  const f = fields();
  assert.equal(f.semester, 47);
  assert.equal(f.admitted, true);
  assert.equal(f.status, 'done');
  assert.equal(f.exam, 35);
  assert.equal(f.total, 82);
  assert.equal(f.word, 'good');
  assert.equal(f.attempts, '1|2027-01-15|35');
  const r = readFinal(f, rules);
  assert.deepEqual(r.units.map(({ unit, current, manual, self, control, total }) => ({ unit, current, manual, self, control, total })), units);
  assert.equal(r.units[0].word, 'good');
  assert.equal(r.units[1].word, 'fair');
  assert.equal(r.preliminary, 78);
  assert.equal(r.complete, true);
  assert.equal(r.semester, 47);
  assert.equal(r.total, 82);
  assert.equal(r.word, 'good');
  assert.equal(r.next, null);
  assert.equal(r.tries, 1);
  assert.deepEqual(r.attempts, [{ no: 1, date: '2027-01-15', outcome: 'score', score: 35 }]);
});

test('readFinal: low current and control are marked', () => {
  const low = [{ unit: 1, current: 10, manual: null, self: 20, control: 5, total: 35 }];
  const r = readFinal(finalFields({ units: low, semester: 21, admitted: false, attempts: [], rules }), rules);
  assert.equal(r.units[0].currentLow, true);
  assert.equal(r.units[0].controlLow, true);
  assert.equal(r.status, 'not_admitted');
  assert.equal(r.total, null);
});

test('recount: a changed control', () => {
  const f = recount(fields(), { changes: [{ unit: 2, field: 'control', value: 10 }] }, rules);
  const r = readFinal(f, rules);
  assert.equal(r.units[1].total, 51);
  assert.equal(r.semester, 41);
  assert.equal(r.total, 76);
  assert.equal(r.word, 'fair');
  assert.equal(r.admitted, true);
});

test('recount: a manual current and new attempts', () => {
  const f = recount(fields(), { changes: [{ unit: 1, field: 'current', value: 20, manual: 20 }], attempts: [A(1, 'score', 35), A(2, 'score', 40)] }, rules);
  const r = readFinal(f, rules);
  assert.equal(r.units[0].current, 20);
  assert.equal(r.units[0].manual, 20);
  assert.equal(r.units[0].total, 66);
  assert.equal(r.semester, Math.round(((66 + 71) * 60) / 200));
  assert.equal(r.exam, 40);
});

test('recount: semester at the admission threshold', () => {
  const f = recount(fields(), { changes: [{ unit: 1, field: 'control', value: 0 }, { unit: 2, field: 'control', value: 0 }, { unit: 1, field: 'current', value: 10 }, { unit: 2, field: 'current', value: 10 }, { unit: 1, field: 'self', value: 0 }, { unit: 2, field: 'self', value: 0 }] }, rules);
  const r = readFinal(f, rules);
  assert.equal(r.semester, 6);
  assert.equal(r.admitted, false);
  assert.equal(r.status, 'not_admitted');
  assert.equal(r.total, null);
  assert.equal(r.next, null);
});

test('readFinal: a unit without a total is not complete and not admitted', () => {
  const part = [units[0], { unit: 2, current: 26, manual: null, self: null, control: 30, total: null }];
  const f = finalFields({ units: part, semester: 25, admitted: false, attempts: [], rules });
  const r = readFinal(f, rules);
  assert.equal(r.complete, false);
  assert.equal(r.admitted, false);
  assert.equal(r.preliminary, 84);
});

test('other thresholds change the word', () => {
  const strict = { scheme: { ...scheme, fair: 70, good: 85, excellent: 95 }, split: DEFAULT_SPLIT };
  assert.equal(readFinal(fields(), strict).units[1].word, 'fair');
  const f = recount(fields(), { changes: [] }, strict);
  assert.equal(f.word, 'fair');
  assert.equal(fields().word, 'good');
});

test('absent and incomplete attempts', () => {
  assert.equal(fields({ attempts: [A(1, 'absent')] }).status, 'absent');
  assert.equal(fields({ attempts: [A(1, 'incomplete')] }).status, 'incomplete');
  assert.equal(fields({ attempts: [A(1, 'incomplete')] }).attempts, '1|2027-01-15|incomplete');
  const r = readFinal(fields({ attempts: [A(1, 'absent')] }), rules);
  assert.equal(r.tries, 1);
  assert.deepEqual(r.next, { no: 2, retake: true, commission: false });
});

test('triesOf', () => {
  assert.deepEqual(triesOf([], { status: 'not_admitted', word: null }), { tries: 0, next: null });
  assert.deepEqual(triesOf([], { status: 'none', word: null }), { tries: 0, next: { no: 1, retake: false, commission: false } });
  assert.deepEqual(triesOf([A(1, 'score', 10)], { status: 'done', word: 'fail' }), { tries: 1, next: { no: 2, retake: true, commission: false } });
  assert.deepEqual(triesOf([A(1, 'score', 10), A(2, 'score', 10)], { status: 'done', word: 'fail' }).next, { no: 3, retake: true, commission: true });
  assert.equal(triesOf([A(1, 'score', 30)], { status: 'done', word: 'good' }).next, null);
});

test('isCurrentHalf', () => {
  assert.equal(isCurrentHalf({ year: 2026, half: 1 }, { year: 2026, semester: 1 }), true);
  assert.equal(isCurrentHalf({ year: 2026, half: 1 }, { year: 2026, semester: 2 }), false);
  assert.equal(isCurrentHalf({ year: 2025, half: 1 }, { year: 2026, semester: 1 }), false);
});
