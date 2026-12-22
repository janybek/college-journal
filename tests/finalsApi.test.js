// The saved final results: written at the closing of the final sheet, changed by a retake and an applied request only. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { PASSWORD, setup } from './journalSetup.js';
import { REQUEST } from '../core/requests.js';
import { SCHEMA } from '../core/schema.js';
import { createSqliteStore, ensureTables, openDatabase } from '../backend/store/sqliteStore.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';
import { applyLinesUpgrade } from '../backend/linesUpgrade.js';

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

// What the screens show of a closed final sheet: the saved numbers. The names of the day are left out where a screen takes them from the base.
const numbers = (s) => {
  const ledger = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger;
  const progress = s.call('dir.progress', { table: 'disciplines', id: s.ds1 }, s.t.dean).data;
  const person = s.call('dir.person', { table: 'students', id: s.a1 }, s.t.dean).data;
  const grades = s.call('student.grades', {}, s.t.a1).data;
  return {
    ledger,
    progress: { units: progress.units, rows: progress.rows.map((r) => ({ average: r.average, counts: r.counts, units: r.units })) },
    person: person.subjects.map((x) => ({ units: x.units, average: x.average, state: x.state, total: x.total })),
    grades: grades.subjects.map((x) => ({
      units: x.units.map((u) => ({ ...u, title: '' })), semester: x.semester, complete: x.complete, admitted: x.admitted, preliminary: x.preliminary, final: x.final, rules: x.rules,
    })),
  };
};

test('the saved numbers do not move: thresholds, a new syllabus, the teacher, the names, a mark written straight into the base', () => {
  const changes = {
    thresholds: (s) => {
      for (const [key, value] of [['scoreAttendance', '1'], ['scoreCurrent', '50'], ['scoreSelf', '10'], ['scoreControl', '40'], ['scoreMinimum', '39'], ['scoreFair', '83'], ['scoreGood', '95'], ['splitSemester', '50'], ['splitExam', '50'], ['splitAdmission', '49']]) {
        s.store.insert('settings', { key, value });
      }
    },
    syllabus: (s) => {
      const next = s.store.insert('syllabi', { disciplineId: s.ds1, teacherId: s.ids.teacher1, semester: 1, planSemester: 1, status: 'approved', version: 2, lineId: s.store.get('syllabi', s.syllabusId).lineId }).id;
      [1, 2, 3].forEach((unit, i) => s.store.insert('topics', { syllabusId: next, order: i + 1, unit, lessonKind: 'lecture', name: `Новая ${unit}`, hours: 2 }));
    },
    teacher: (s) => s.store.update('subjects', s.sb1, { teacherId: s.ids.teacher2 }),
    names: (s) => {
      s.store.update('groups', s.g1, { name: '01-9', course: 2 });
      s.store.update('subjects', s.sb1, { name: 'Другое название' });
    },
    mark: (s) => s.store.list('attendance').filter((r) => r.studentId === s.a1).forEach((r) => s.store.update('attendance', r.id, { status: 'absent', activity: null })),
  };
  for (const [name, change] of Object.entries(changes)) {
    const s = closed();
    const before = numbers(s);
    assert.equal(before.grades[0].final.total, 82);
    assert.deepEqual(before.grades[0].rules, { current: 40, self: 20, control: 40, minimum: before.ledger.scheme.minimum, fair: 60, good: 80, excellent: 90, semester: 60, exam: 40, admission: 30 });
    change(s);
    assert.deepEqual(numbers(s), before, name);
  }
});

test('a transfer after the closing keeps the ledger and the progress; a corrected name is shown', () => {
  const s = closed();
  const before = numbers(s);
  s.store.update('students', s.a1, { groupId: s.g2 });
  const now = numbers(s);
  assert.deepEqual(now.ledger, before.ledger);
  assert.deepEqual(now.progress, before.progress);
  s.store.update('students', s.a1, { fullName: 'Асанов Айдарбек' });
  assert.equal(numbers(s).ledger.students.find((x) => x.id === s.a1).fullName, 'Асанов Айдарбек');
});

test('a retake of a student who left after the closing is refused as before', () => {
  const s = closed();
  s.store.update('students', s.a2, { groupId: s.g2 });
  const row = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students.find((x) => x.id === s.a2);
  assert.deepEqual([row.left, row.next, row.total], [false, null, 58]);
  const before = s.snapshot();
  const res = s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);
  assert.deepEqual(res.error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
  assert.deepEqual(s.snapshot(), before);
});

test('the answer of a retake and of the closing already shows the saved numbers', () => {
  const s = ready();
  const first = closeByRequest(s).data.ledger;
  assert.deepEqual(first, s.call('ledger.get', { subjectId: s.sb1 }, s.t.teacher1).data.ledger);
  s.at('2026-12-17');
  const res = s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);
  const a2 = res.data.ledger.students.find((x) => x.id === s.a2);
  assert.deepEqual([a2.total, a2.word, a2.exam, a2.tries, a2.next], [68, 'fair', 30, 2, null]);
});

test('a current control counted from the marks is not marked as manual after the closing', () => {
  const s = closed();
  const journal = s.call('journal.get', { subjectId: s.sb1 }, s.t.teacher1).data.journal;
  assert.equal(journal.results[s.a1].units[0].manual, null);
  assert.equal(s.call('student.grades', {}, s.t.a1).data.subjects[0].units[0].manual, false);
});

test('a student who came after the closing: not on the ledger, not_in_final, a newcomer of the journal; no retake and no request', () => {
  const s = closed();
  s.store.update('students', s.a2, { groupId: s.g2 });
  s.store.update('students', s.b1, { groupId: s.g1 });
  const ledger = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger;
  assert.equal(ledger.students.some((x) => x.id === s.b1), false);
  s.t.b1 = s.call('auth.login', { login: 'B1', password: PASSWORD }).data.token;
  const mine = s.call('student.grades', {}, s.t.b1).data;
  assert.deepEqual(mine.subjects[0].final, { status: 'not_in_final', exam: null, total: null, word: null, tries: 0, canRetake: false, attempts: [] });
  assert.equal(mine.subjects[0].rules, undefined);
  const journal = s.call('journal.get', { subjectId: s.sb1 }, s.t.teacher1).data.journal;
  assert.deepEqual(journal.students.filter((x) => x.newcomer).map((x) => x.id), [s.b1]);
  const progress = s.call('dir.person', { table: 'students', id: s.b1 }, s.t.dean).data.subjects[0];
  assert.deepEqual([progress.state, progress.total], ['going', null]);
  const before = s.snapshot();
  const retake = s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.b1, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);
  const kinds = [
    { kind: 'mark', pairId: s.p0901, before: '', after: 'present|0|' }, { kind: 'current', unit: 1, before: '', after: '30' },
    { kind: 'self', unit: 1, before: '', after: '10' }, { kind: 'control', unit: 1, before: '', after: '31' },
    { kind: 'work', assignmentId: 'as_x', before: '', after: '5' }, { kind: 'exam', before: '', after: '30' },
  ];
  for (const res of [retake, ...kinds.map((data) => s.call('request.create', { subjectId: s.sb1, studentId: s.b1, reason: 'ошибка', ...data }, s.t.teacher1))]) {
    assert.deepEqual(res.error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
  }
  assert.deepEqual(s.snapshot(), before);

  // the moved a2 is a newcomer of the closed sheet of the other group
  s.store.insert('syllabi', { disciplineId: s.ds2, teacherId: s.ids.teacher2, semester: 1, planSemester: 1, status: 'approved', version: 1 });
  applyLinesUpgrade(s.store, s.platform);
  s.closeUnit(0, { subjectId: s.sb2, closedAt: '2026-12-16 12:00:00' });
  applyYearUpgrade(s.store, s.platform);
  assert.equal(s.call('journal.get', { subjectId: s.sb2 }, s.t.teacher2).data.journal.students.find((x) => x.id === s.a2)?.newcomer, true);
});

test('opening by the administrator counts by the rules of today; a new closing shows the new rows', () => {
  const s = closed();
  s.store.insert('settings', { key: 'scoreGood', value: '83' });
  const word = () => s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students.find((x) => x.id === s.a1).word;
  assert.equal(word(), 'good');
  assert.equal(s.call('ledger.reopen', { subjectId: s.sb1, unit: 0, reason: 'ошибка' }, s.t.admin).ok, true);
  assert.equal(word(), 'fair');
  assert.equal(closeByRequest(s).ok, true);
  s.store.insert('settings', { key: 'scoreFair', value: '83' });
  assert.equal(word(), 'fair');
});

test('a student sees only his own saved row', () => {
  const s = closed();
  const other = rowsOf(s).filter((r) => r.studentId !== s.a1);
  const text = JSON.stringify(s.call('student.grades', {}, s.t.a1));
  for (const x of other) assert.equal(text.includes(x.studentId) || text.includes(x.id), false);
  assert.equal(text.includes('"total":58'), false);
});

test('open requests of a past half are stale: not waiting, not decided, not withdrawn, not counted; the rows stay', () => {
  const s = closed();
  const made = s.call('request.create', { kind: 'control', subjectId: s.sb1, unit: 1, studentId: s.a2, before: '25', after: '31', reason: 'ошибка' }, s.t.teacher1);
  const id = made.data.request.id;
  for (let i = 1; i < REQUEST.openMax; i += 1) s.request({ studentId: `sx_${i}` });
  assert.equal(s.switchSemester().ok, true);
  const rows = s.store.list('requests');
  const queue = s.call('request.queue', {}, s.t.dean).data;
  const mine = queue.requests.find((r) => r.id === id);
  assert.deepEqual([queue.waiting, mine.status, mine.can], [0, 'stale', { decide: false, withdraw: false }]);
  assert.equal(s.call('request.mine', {}, s.t.teacher1).data.requests.find((r) => r.id === id).status, 'stale');
  assert.equal(s.call('home.office', {}, s.t.dean).data.requests.waiting, 0);
  for (const who of ['teacher1', 'teacher2', 'dean', 'prorector', 'admin', 'a1']) {
    for (const verdict of ['approve', 'reject']) {
      const code = s.call('request.decide', { requestId: id, step: 'dean', verdict, note: 'нет' }, s.t[who]).error.code;
      assert.equal(code, who === 'dean' ? 'past_half' : 'forbidden', who);
    }
    assert.equal(s.call('request.withdraw', { requestId: id }, s.t[who]).error.code, who === 'teacher1' ? 'past_half' : 'forbidden', who);
  }
  assert.deepEqual(s.store.list('requests'), rows);

  // a new syllabus of the spring: the author files again although openMax old ones are open
  const next = s.store.insert('syllabi', { disciplineId: s.ds1, teacherId: s.ids.teacher1, semester: 2, planSemester: 2, status: 'approved', version: 1, lineId: s.store.get('syllabi', s.syllabusId).lineId }).id;
  s.store.insert('topics', { syllabusId: next, order: 1, unit: 1, lessonKind: 'lecture', name: 'Весна', hours: 2 });
  s.closeUnit(1, { planSemester: 2, closedAt: '2027-01-11 12:00:00' });
  const again = s.call('request.create', { kind: 'control', subjectId: s.sb1, unit: 1, studentId: s.a2, before: '', after: '31', reason: 'ошибка' }, s.t.teacher1);
  assert.equal(again.ok, true, JSON.stringify(again));
});

// a2 (a fail on the sheet) as every screen shows him
const seen = (s) => {
  const ledger = s.call('ledger.get', { subjectId: s.sb1 }, s.t.teacher1).data.ledger.students.find((x) => x.id === s.a2);
  const group = s.call('dir.progress', { table: 'groups', id: s.g1 }, s.t.dean).data;
  const discipline = s.call('dir.progress', { table: 'disciplines', id: s.ds1 }, s.t.dean).data.rows[0];
  const person = s.call('dir.person', { table: 'students', id: s.a2 }, s.t.dean).data.subjects[0];
  return {
    journal: s.call('journal.get', { subjectId: s.sb1 }, s.t.teacher1).data.journal.students.find((x) => x.id === s.a2).left,
    ledger: [ledger.left, ledger.total, ledger.next !== null],
    person: [person.state, person.total],
    group: [group.subjects[0].counts.fail, group.students.some((x) => x.id === s.a2), group.subjects[0].average],
    discipline: [discipline.counts.fail, discipline.average],
  };
};
const closedWithout = () => {
  const s = ready();
  s.at('2026-12-17');       // before switching off: `at` signs everyone in
  s.store.update('students', s.a2, { active: false });
  assert.equal(closeByRequest(s).ok, true);
  return s;
};
const retakeA2 = (s) => s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);

test('switched off at the closing and still off: left, no retake', () => {
  const s = closedWithout();
  const now = seen(s);
  assert.deepEqual([now.journal, now.ledger, now.group.slice(0, 2), now.discipline[0]], [true, [true, 58, false], [0, false], 0]);
  assert.deepEqual(retakeA2(s).error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
});

test('switched off at the closing and on again: not left, a retake as before, every screen agrees', () => {
  const present = seen(closed());
  const s = closedWithout();
  s.store.update('students', s.a2, { active: true });
  assert.deepEqual(seen(s), present);
  assert.deepEqual([present.journal, present.ledger, present.person, present.group.slice(0, 2), present.discipline[0]], [false, [false, 58, true], ['fail', 58], [1, true], 1]);
  assert.equal(s.call('student.grades', {}, s.t.a2).data.subjects[0].final.canRetake, true);
  const res = retakeA2(s);
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.deepEqual([rowOf(s, 'a2').total, rowOf(s, 'a2').word, rowOf(s, 'a2').attempts], [68, 'fair', '1|2026-12-15|20;2|2026-12-17|30']);
  const after = seen(s);
  assert.deepEqual([after.ledger, after.person, after.group[0], after.discipline[0]], [[false, 68, false], ['passed', 68], 0, 0]);
});

// the closed sheet keeps who was on it that day: he stays counted, only the retake follows today
test('active at the closing and switched off later: the sheet keeps him, no retake', () => {
  const s = closed();
  const before = seen(s);
  s.store.update('students', s.a2, { active: false });
  const now = seen(s);
  assert.deepEqual([now.journal, now.ledger, now.person, now.group.slice(0, 2), now.discipline], [true, [false, 58, false], before.person, [1, false], before.discipline]);
  assert.deepEqual(retakeA2(s).error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
});
