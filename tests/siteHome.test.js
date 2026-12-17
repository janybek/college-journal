import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETUP_LINKS, setupView, officeRows, daysLeft, teacherRows, PHASE_TONES, rowDetail, stepSummary, unfilledLine, ownUnfilledLine } from '../site/js/home.js';
import { setLang } from '../site/js/i18n.js';
import ru from '../site/js/i18n/ru.js';
import ky from '../site/js/i18n/ky.js';
import en from '../site/js/i18n/en.js';

const KEYS = Object.keys(SETUP_LINKS);
const SETUP_STEPS_FIXTURE = KEYS.map((key, i) => ({ key, done: i < 3 }));
const ALL = Object.values(SETUP_LINKS).map(([p]) => p);

test('setupView: the first undone step with a link is the blue one, no right - no button and the blue does not move', () => {
  const setup = { done: 3, steps: SETUP_STEPS_FIXTURE };
  assert.deepEqual(setupView(setup, ALL).items.map((i) => [i.key, i.href !== null, i.primary]).slice(2, 5),
    [['groups', true, false], ['staff', true, true], ['students', true, false]]);
  const dean = ALL.filter((p) => p !== 'dir.save:staff');
  assert.deepEqual(setupView(setup, dean).items.slice(3, 5).map((i) => [i.key, i.href, i.primary]),
    [['staff', null, false], ['students', '#/dir/students', false]]);
  assert.equal(setupView(null, ALL), null);
  assert.equal(setupView(setup, ALL).total, 9);
});

const data = { today: '2026-12-01', requests: { waiting: 2, first: [] }, unfilled: [{ staffId: 'x', fullName: 'А Б', pairs: 5, units: 0 }],
  syllabi: { development: [{ disciplineId: 'd1', disciplineName: 'Анатомия', dueDate: '2026-11-28' }, { disciplineId: 'd2', disciplineName: 'Химия', dueDate: '2026-12-01' }],
    review: [{ disciplineId: 'd3', disciplineName: 'Биология', reviewDue: '2026-11-30' }] }, pairs: [] };

test('officeRows: only rows with something, in order; a deadline today is not overdue', () => {
  assert.deepEqual(officeRows(data, []).map((r) => [r.key, r.count, r.href]), [['requests', 2, '#/requests'],
    ['overdue', 2, '#/documents/syllabi/development'], ['review', 1, '#/documents/syllabi/review'], ['unfilled', 1, null]]);
  assert.deepEqual(officeRows({ ...data, requests: { waiting: 0, first: [] }, unfilled: [], syllabi: { development: [], review: [] } }, []), []);
  assert.deepEqual(officeRows({ ...data, requests: null, unfilled: null, syllabi: null }, []), []);
  const dueToday = { ...data, syllabi: { development: [{ disciplineName: 'Х', dueDate: '2026-12-01' }], review: [] } };
  assert.equal(officeRows(dueToday, []).some((r) => r.key === 'overdue'), false);
  const reviewOnly = { ...data, syllabi: { development: [], review: [{ disciplineName: 'Б', reviewDue: '2026-11-30' }] } };
  assert.equal(officeRows(reviewOnly, []).find((r) => r.key === 'overdue').href, '#/documents/syllabi/review');
});

test('details of the rows', () => {
  setLang('ru');
  const rows = officeRows(data, []);
  assert.equal(rowDetail(rows[1], data), 'Анатомия — срок разработки 28.11');
  assert.equal(rowDetail(rows[3], data), 'А Б. — 5 пар');
  const q = { ...data, requests: { waiting: 3, first: [{ kind: 'mark', studentName: 'Иванов Пётр Ильич' }] } };
  assert.match(rowDetail(officeRows(q, [])[0], q), /Иванов П\. И\., ещё 2$/);
  assert.equal(stepSummary({ key: 'settings', done: true, start: '2026-09-01', end: '2026-12-31', semester: 1 }), '1.09–31.12, первая половина года');
  assert.equal(stepSummary({ key: 'rooms', done: true, n: 12 }), '12 аудиторий');
});

test('phase tones and words', () => {
  assert.deepEqual(Object.keys(PHASE_TONES), ['done', 'running', 'late', 'ahead', 'missed']);
  for (const form of ['one', 'few', 'many', 'other']) for (const k of ['rooms', 'groups', 'staff', 'students', 'disciplines', 'subjects']) {
    assert.ok(ru[`home.setup.n.${k}.${form}`], `${k}.${form}`);
  }
});

test('new keys are in all three dictionaries', () => {
  const keys = Object.keys(ru).filter((k) => /^(home\.(greeting|setup|today|row|pairs|phase|unavailable)|request\.kind\.)/.test(k));
  assert.ok(keys.length > 50);
  for (const k of keys) { assert.ok(k in ky, 'ky ' + k); assert.ok(k in en, 'en ' + k); }
  for (const k of ['mark', 'current', 'self', 'control', 'work', 'exam']) assert.ok(ru['request.kind.' + k]);
  assert.ok(ru['home.greeting'] && ru['home.today.wait'] && ru['home.today.done']);
});

test('daysLeft: whole days to the date, nothing without a date', () => {
  assert.equal(daysLeft('2026-12-06', '2026-12-01'), 5);
  assert.equal(daysLeft('2026-11-29', '2026-12-01'), -2);
  assert.equal(daysLeft('', '2026-12-01'), null);
});

test('teacherRows: only rows with something; one task opens its subject, several the list; a deadline in the past is red', () => {
  const base = { today: '2026-12-01', toCheck: [], unfilled: { pairs: [], units: [] }, syllabi: [] };
  assert.deepEqual(teacherRows(base), []);
  const one = teacherRows({ ...base, toCheck: [{ subjectId: 'sb1', name: 'Информатика', groupName: '01-1', toCheck: 4 }] });
  assert.deepEqual(one.map((r) => [r.key, r.count, r.href]), [['toCheck', 4, '#/tasks/sb1']]);
  const two = teacherRows({ ...base, toCheck: [{ subjectId: 'sb1', toCheck: 4 }, { subjectId: 'sb2', toCheck: 2 }] });
  assert.deepEqual(two.map((r) => [r.count, r.href]), [[6, '#/tasks']]);
  const rows = teacherRows({ ...base, unfilled: { pairs: [{ pairId: 'p' }, { pairId: 'q' }], units: [{ subjectId: 'u' }] },
    syllabi: [{ disciplineId: 'd1', dueDate: '2026-12-06' }, { disciplineId: 'd2', dueDate: '2026-11-28' }, { disciplineId: 'd3', dueDate: '' }] });
  assert.deepEqual(rows.map((r) => [r.key, r.count, r.href, r.tone]), [['unfilled', 3, null, undefined],
    ['syllabus', 5, '#/documents/discipline/d1', 'warning'], ['syllabus', -3, '#/documents/discipline/d2', 'danger'],
    ['syllabus', null, '#/documents/discipline/d3', 'warning']]);
  assert.deepEqual(teacherRows(null), []);
});

test('the lines about what is not filled: the words agree with the number, a zero part is not written', () => {
  setLang('ru');
  assert.equal(unfilledLine({ fullName: 'Иванов Иван Иванович', pairs: 0, units: 2 }), 'Иванов И. И. — 2 юн.');
  assert.equal(unfilledLine({ fullName: 'Иванов Иван Иванович', pairs: 1, units: 1 }), 'Иванов И. И. — 1 пара, 1 юн.');
  assert.equal(unfilledLine({ fullName: 'Иванов Иван Иванович', pairs: 5, units: 0 }), 'Иванов И. И. — 5 пар');
  assert.equal(ownUnfilledLine(0, 2), 'юнитов: 2');
  assert.equal(ownUnfilledLine(3, 0), 'пар без отметок: 3');
  assert.equal(ownUnfilledLine(3, 1), 'пар без отметок: 3, юнитов: 1');
});
