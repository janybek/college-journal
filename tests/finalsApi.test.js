// The saved final results: written at the closing of the final sheet, changed by a retake and an applied request only. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setup } from './journalSetup.js';
import { SCHEMA } from '../core/schema.js';
import { createSqliteStore, ensureTables, openDatabase } from '../backend/store/sqliteStore.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';

const rowsOf = (s) => s.store.list('finalResults');
const rowOf = (s, key) => rowsOf(s).filter((r) => r.studentId === s.ids[key]).at(-1);
const unitsOf = (row) => JSON.parse(row.units);
const same = (row) => JSON.stringify(row);

// sb1 ready for the closing through the store: units closed, the exam written
const ready = (over) => {
  const s = setup(over);
  s.at('2026-10-01');
  s.allUnits();
  s.examHead();
  s.examRow(s.ids.a1, { score: 35 });
  s.examRow(s.ids.a2, { score: 20 });
  s.at('2026-12-16');
  return s;
};
const closeByRequest = (s) => s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1);
const closed = () => { const s = ready(); assert.equal(closeByRequest(s).ok, true); s.at('2026-12-17'); return s; };

const apply = (s, data) => {
  const made = s.call('request.create', { subjectId: s.sb1, reason: 'ошибка при вводе', ...data }, s.t.teacher1);
  assert.equal(made.ok, true, JSON.stringify(made));
  const id = made.data.request.id;
  assert.equal(s.call('request.decide', { requestId: id, step: 'dean', verdict: 'approve' }, s.t.dean).ok, true);
  const done = s.call('request.decide', { requestId: id, step: 'prorector', verdict: 'approve' }, s.t.prorector);
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.data.request.status, 'applied', JSON.stringify(done));
};

test('api.js loads in a fresh process (no import cycle breaks it)', () => {
  execFileSync(process.execPath, ['-e', "import('./backend/api.js').then(() => import('./backend/yearUpgrade.js'))"], { cwd: new URL('..', import.meta.url) });
});

test('ledger.closeFinal saves a row of every student of the sheet and the rules of the day', () => {
  const s = ready();
  s.store.insert('syllabi', { disciplineId: s.ds2, teacherId: s.ids.teacher2, semester: 1, planSemester: 1, status: 'approved', version: 1, credits: 9, totalHours: 270 });
  const syllabus = s.store.get('syllabi', s.syllabusId);
  s.store.update('syllabi', syllabus.id, { credits: 3, totalHours: 90 });
  assert.equal(closeByRequest(s).ok, true);
  const [closure] = s.store.list('closures').filter((c) => c.unit === 0);
  const rules = JSON.parse(closure.rules);
  assert.deepEqual([rules.split, rules.scheme.fair], [{ semester: 60, exam: 40, admission: 30 }, 60]);
  assert.equal(rowsOf(s).length, 3);
  const a1 = rowOf(s, 'a1');
  assert.deepEqual(unitsOf(a1), [
    { unit: 1, current: 38, manual: null, self: 16, control: 30, total: 84 },
    { unit: 2, current: 26, manual: 26, self: 15, control: 30, total: 71 },
  ]);
  assert.deepEqual([a1.semester, a1.admitted, a1.exam, a1.total, a1.word, a1.status, a1.left], [47, true, 35, 82, 'good', 'done', false]);
  assert.deepEqual([a1.year, a1.half, a1.planSemester, a1.closureId], [2026, 1, 1, closure.id]);
  assert.deepEqual([a1.disciplineName, a1.groupName, a1.course, a1.teacherName, a1.credits, a1.totalHours], ['Информатика', '01-1', 1, 'Иванова Нургуль', 3, 90]);
  assert.deepEqual([a1.examDate, a1.examiner, a1.attempts, a1.savedAt.slice(0, 10)], ['2026-12-15', '', '1|2026-12-15|35', '2026-12-16']);
  const a2 = rowOf(s, 'a2');
  const a3 = rowOf(s, 'a3');
  assert.deepEqual([a2.semester, a2.total, a2.word, a3.admitted, a3.status, a3.total, a3.word], [38, 58, 'fail', false, 'not_admitted', null, '']);
});

test('the closing and its rows are one transaction: a failed insert of a row leaves no closing', () => {
  const db = openDatabase(':memory:');
  let broken = false;
  const s = ready({
    makeStore: (schema, platform) => {
      ensureTables(schema, db);
      const store = createSqliteStore(schema, platform, db);
      return { ...store, insertMany: (table, rows) => { if (broken && table === 'finalResults') throw new Error('boom'); return store.insertMany(table, rows); } };
    },
  });
  broken = true;
  assert.equal(closeByRequest(s).error.code, 'internal');
  assert.deepEqual([s.store.list('closures').filter((c) => c.unit === 0), rowsOf(s)], [[], []]);
  broken = false;
  assert.equal(closeByRequest(s).ok, true);
  assert.equal(rowsOf(s).length, 3);
  db.close();
});

test('opening by the administrator keeps the rows, a new closing adds new ones; a student or a subject with a saved result is not removed', () => {
  const s = closed();
  const first = rowsOf(s).map(same);
  assert.equal(s.call('ledger.reopen', { subjectId: s.sb1, unit: 0, reason: 'ошибка' }, s.t.admin).ok, true);
  assert.deepEqual(rowsOf(s).map(same), first);
  assert.equal(closeByRequest(s).ok, true);
  assert.deepEqual(rowsOf(s).slice(0, 3).map(same), first);
  assert.equal(rowsOf(s).length, 6);
  assert.notEqual(rowsOf(s)[3].closureId, rowsOf(s)[0].closureId);

  const lone = s.store.insert('students', { fullName: 'Вымышленный Студент', groupId: s.g1, cardNo: 'X1', passwordHash: 'x', lang: 'ky', active: true }).id;
  const sub = s.store.insert('subjects', { name: 'Анатомия', disciplineId: s.ds2, groupId: s.g1, teacherId: s.ids.teacher2, scheme: 'A', year: 2026 }).id;
  s.store.insert('finalResults', { studentId: lone, subjectId: sub, closureId: 'cu_x' });
  assert.equal(s.call('dir.remove', { table: 'students', id: lone }, s.t.admin).error.code, 'in_use');
  assert.equal(s.call('dir.remove', { table: 'subjects', id: sub }, s.t.admin).error.code, 'in_use');
});

test('a retake changes the exam, the total and the word of the saved row by the rules of the closing day', () => {
  const s = closed();
  const before = { a1: same(rowOf(s, 'a1')), a2: rowOf(s, 'a2') };
  s.store.insert('settings', { key: 'scoreFair', value: '70' });
  const res = s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);
  assert.equal(res.ok, true, JSON.stringify(res));
  const a2 = rowOf(s, 'a2');
  assert.deepEqual([a2.id, a2.total, a2.word, a2.semester, a2.exam, a2.savedAt.slice(0, 10)], [before.a2.id, 68, 'fair', 38, 30, '2026-12-17']);
  assert.equal(a2.attempts, '1|2026-12-15|20;2|2026-12-17|30');
  assert.equal(a2.units, before.a2.units);
  assert.equal(same(rowOf(s, 'a1')), before.a1);
  assert.equal(rowsOf(s).length, 3);
});

// Only the named field of the unit and what follows from it change; every other row stays byte for byte.
const changes = (s, key, data, expected) => {
  const before = rowsOf(s);
  apply(s, { studentId: s.ids[key], ...data });
  const after = rowsOf(s);
  assert.equal(after.length, before.length);
  for (const row of before) {
    const now = after.find((r) => r.id === row.id);
    if (row.studentId !== s.ids[key]) { assert.equal(same(now), same(row)); continue; }
    const { unit, fields, ...top } = expected;
    const units = unitsOf(row).map((u) => (u.unit === unit ? { ...u, ...fields } : u));
    assert.deepEqual(unitsOf(now), units);
    assert.deepEqual(now, { ...row, units: now.units, savedAt: now.savedAt, ...top });
  }
};

// sb1 closed, with a self-work assignment of unit 2 that gives a2 18 of 20
const closedWithWork = () => {
  const s = ready();
  s.ids.work = s.task({ unit: 2, maxPoints: 10, dueAt: '2026-10-20 23:59:00' });
  for (const [key, points] of [['a1', 7], ['a2', 9], ['a3', 7]]) s.attempt(s.ids.work, key, { status: 'checked', points });
  assert.equal(closeByRequest(s).ok, true);
  s.at('2026-12-17');
  return s;
};

test('each of the six kinds of request changes the named field of the saved row and what follows from it', () => {
  const s = closedWithWork();
  assert.deepEqual(unitsOf(rowOf(s, 'a2'))[1], { unit: 2, current: 30, manual: 30, self: 18, control: 22, total: 70 });
  const log = () => s.store.list('changeLog').length;
  const from = log();
  changes(s, 'a2', { kind: 'control', unit: 1, before: '25', after: '40' }, { unit: 1, fields: { control: 40, total: 72 }, semester: 43, total: 63, word: 'fair' });
  changes(s, 'a2', { kind: 'self', unit: 1, before: '12', after: '20' }, { unit: 1, fields: { self: 20, total: 80 }, semester: 45, total: 65 });
  changes(s, 'a2', { kind: 'current', unit: 2, before: '30', after: '40' }, { unit: 2, fields: { current: 40, manual: 40, total: 80 }, semester: 48, total: 68 });
  changes(s, 'a2', { kind: 'mark', pairId: s.p0901, before: 'absent|0|', after: 'present|0|' }, { unit: 1, fields: { current: 36, total: 96 }, semester: 53, total: 73 });
  changes(s, 'a2', { kind: 'work', assignmentId: s.ids.work, before: '9', after: '10' }, { unit: 2, fields: { self: 20, total: 82 }, semester: 53 });
  changes(s, 'a2', { kind: 'exam', before: '20', after: '30' }, { unit: 0, fields: {}, exam: 30, total: 83, word: 'good', attempts: '1|2026-12-15|30' });
  assert.equal(log() - from, 6);       // one line of the change log for each request, as before
});

test('a request can admit a student and can take the admission away', () => {
  const s = closed();
  apply(s, { kind: 'self', unit: 1, studentId: s.a3, before: '', after: '20' });
  assert.deepEqual([rowOf(s, 'a3').admitted, rowOf(s, 'a3').status], [false, 'not_admitted']);
  apply(s, { kind: 'control', unit: 1, studentId: s.a3, before: '', after: '40' });
  const a3 = rowOf(s, 'a3');
  assert.deepEqual([a3.admitted, a3.status, a3.semester > 30, a3.total], [true, 'none', true, null]);
  apply(s, { kind: 'control', unit: 1, studentId: s.a1, before: '30', after: '0' });
  apply(s, { kind: 'control', unit: 2, studentId: s.a1, before: '30', after: '0' });
  const a1 = rowOf(s, 'a1');
  assert.deepEqual([a1.admitted, a1.status, a1.total, a1.exam, a1.word], [false, 'not_admitted', null, null, '']);
});

test('a unit 3 of a new syllabus does not change the admission; its request is refused and nothing is written', () => {
  const s = closed();
  s.store.insert('topics', { syllabusId: s.syllabusId, order: 6, unit: 3, lessonKind: 'lecture', name: 'Тема 6', hours: 2 });
  apply(s, { kind: 'control', unit: 1, studentId: s.a2, before: '25', after: '31' });
  assert.deepEqual([rowOf(s, 'a2').admitted, unitsOf(rowOf(s, 'a2')).length], [true, 2]);
  s.closeUnit(3, { closedAt: '2026-12-17 09:00:00' });
  const before = s.snapshot();
  const res = s.call('request.create', { kind: 'control', subjectId: s.sb1, unit: 3, studentId: s.a2, before: '', after: '31', reason: 'ошибка' }, s.t.teacher1);
  assert.deepEqual(res.error.fields, [{ field: 'unit', code: 'bad_value' }]);
  assert.deepEqual(s.snapshot(), before);
});

test('a student who came after the closing has no saved row: a request is refused, nothing is written', () => {
  const s = closed();
  const late = s.store.insert('students', { fullName: 'Вымышленный Новичок', groupId: s.g1, cardNo: 'N1', passwordHash: 'x', lang: 'ky', active: true }).id;
  const before = s.snapshot();
  const res = s.call('request.create', { kind: 'control', subjectId: s.sb1, unit: 1, studentId: late, before: '', after: '31', reason: 'ошибка' }, s.t.teacher1);
  assert.deepEqual(res.error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
  assert.deepEqual(s.snapshot(), before);
});

test('a request of a student moved to another group updates the same row', () => {
  const s = closed();
  const row = rowOf(s, 'a2');
  s.store.update('students', s.a2, { groupId: s.g2 });
  apply(s, { kind: 'control', unit: 1, studentId: s.a2, before: '25', after: '31' });
  assert.equal(rowsOf(s).length, 3);
  assert.deepEqual([rowOf(s, 'a2').id, unitsOf(rowOf(s, 'a2'))[0].control, rowOf(s, 'a2').groupName], [row.id, 31, '01-1']);
});

test('the first held pair without a topic: the saved numbers are the ledger ones; a mark request changes the current control of its unit only', () => {
  const s = ready();
  s.store.update('pairs', s.p0901, { topicId: '' });
  s.closeFinal();
  applyYearUpgrade(s.store, s.platform);
  const sheet = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students;
  for (const x of sheet) {
    const row = rowsOf(s).find((r) => r.studentId === x.id);
    assert.deepEqual([row.semester, row.total, row.word, unitsOf(row).map((u) => [u.current, u.self, u.control, u.total])],
      [x.semester, x.total, x.word ?? '', x.units.map((u) => [u.current, u.self, u.control, u.total])]);
  }
  const before = unitsOf(rowOf(s, 'a2'));
  s.at('2026-12-17');
  apply(s, { kind: 'mark', studentId: s.a2, pairId: s.p0908, before: 'late|0|5', after: 'present|0|9' });
  const now = unitsOf(rowOf(s, 'a2'));
  assert.notEqual(now[0].current, before[0].current);
  assert.deepEqual([{ ...now[0], current: before[0].current, total: before[0].total }, now[1]], before);
});

test('in the spring a request for an autumn work answers past_half; the points stay', () => {
  const s = closedWithWork();
  assert.equal(s.switchSemester().ok, true);
  const before = s.snapshot();
  const res = s.call('request.create', { kind: 'work', subjectId: s.sb1, assignmentId: s.ids.work, studentId: s.a2, before: '9', after: '10', reason: 'ошибка' }, s.t.teacher1);
  assert.notEqual(res.ok, true);
  assert.deepEqual(s.snapshot(), before);
});
