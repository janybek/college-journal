import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { setup } from './journalSetup.js';
import { SCHEMA, tableNames } from '../core/schema.js';
import { SCHEME_KEYS } from '../core/scoring.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';
import { ensureTables, createSqliteStore, openDatabase } from '../backend/store/sqliteStore.js';
import { handleRequest } from '../backend/api.js';

// The saved final results: written at the closing, at a retake and at an applied request. Fictional people only.
const rowsOf = (s) => s.store.list('finalResults');
const rowOf = (s, key) => rowsOf(s).find((r) => r.studentId === s.ids[key]);
const unitsOf = (row) => JSON.parse(row.units);
const live = (s, key) => s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students.find((x) => x.id === s.ids[key]);
// a2 failed: 38 + 20 = 58; the final sheet is still open
const toClose = () => { const s = setup(); s.allUnits(); s.examHead(); s.examRow(s.a1, { score: 35 }); s.examRow(s.a2, { score: 20 }); s.at('2026-12-16'); return s; };
const closed = () => { const s = toClose(); assert.equal(s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1).ok, true); return s; };
const maker = (s, base) => (data, token = s.t.teacher1) => s.call('request.create', { ...base, ...data }, token);
const both = (s, id) => {
  const decide = (data, token) => s.call('request.decide', { requestId: id, step: 'dean', verdict: 'approve', ...data }, token);
  return [decide({}, s.t.dean), decide({ step: 'prorector' }, s.t.prorector)];
};

test('the api imports in a fresh process: no import circle', () => {
  const run = spawnSync(process.execPath, ['-e', "import('./backend/api.js').then(() => console.log('ok'))"], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.equal(run.stdout.trim(), 'ok', run.stderr);
});

test('ledger.closeFinal saves the rules of the day and a row of numbers for every student of the sheet', () => {
  const s = closed();
  const closure = s.store.list('closures').find((c) => c.unit === 0);
  assert.ok(JSON.parse(closure.rules).scheme.fair > 0);
  const rows = rowsOf(s);
  assert.deepEqual(rows.map((r) => r.studentId).sort(), [s.a1, s.a2, s.a3].sort());
  assert.ok(rows.every((r) => r.closureId === closure.id && r.subjectId === s.sb1 && r.left === false));
  const a1 = rowOf(s, 'a1');
  assert.deepEqual([a1.semester, a1.exam, a1.total, a1.word, a1.status, a1.admitted, a1.year, a1.half, a1.planSemester], [47, 35, 82, 'good', 'done', true, 2026, 1, 1]);
  assert.deepEqual([a1.disciplineName, a1.groupName, a1.course, a1.teacherName], ['Информатика', '01-1', 1, 'Иванова Нургуль']);
  assert.deepEqual([a1.examDate, a1.attempts], ['2026-12-15', '1|2026-12-15|35']);
  const units = unitsOf(a1);
  assert.deepEqual(units.map((u) => u.unit), [1, 2]);
  assert.equal(units[0].manual, null);                                    // the current of unit 1 is counted from the marks
  assert.equal(units[1].manual, 26);                                      // unit 2 is written by hand
  const a2 = rowOf(s, 'a2');
  assert.deepEqual([a2.semester, a2.exam, a2.total, a2.word], [38, 20, 58, 'fail']);
  const a3 = rowOf(s, 'a3');
  assert.deepEqual([a3.admitted, a3.status, a3.total, a3.word, a3.attempts], [false, 'not_admitted', null, '', '']);
  // the numbers are those of the ledger
  for (const key of ['a1', 'a2', 'a3']) {
    const l = live(s, key);
    const r = rowOf(s, key);
    assert.deepEqual([r.semester, r.exam, r.total, r.status, r.admitted, r.word], [l.semester, l.exam, l.total, l.status, l.admitted, l.word ?? ''], key);
    assert.deepEqual(unitsOf(r).map((u) => [u.unit, u.current, u.self, u.control, u.total]), l.units.map((u) => [u.unit, u.current, u.self, u.control, u.total]), key);
  }
});

test('reopening keeps the rows, the new closing writes new ones; a student or a subject with a saved result is in use', () => {
  const s = closed();
  const first = rowsOf(s).map((r) => r.id);
  assert.equal(s.call('ledger.reopen', { subjectId: s.sb1, unit: 0, reason: 'ошибка в ведомости' }, s.t.admin).ok, true);
  assert.deepEqual(rowsOf(s).map((r) => r.id), first);
  assert.equal(s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1).ok, true);
  assert.equal(rowsOf(s).length, first.length * 2);
  assert.equal(s.call('dir.remove', { table: 'students', id: s.a3 }, s.t.admin).error.code, 'in_use');
  s.store.removeMany('closures', s.store.list('closures').map((c) => c.id));
  s.store.removeMany('unitResults', s.store.list('unitResults').map((r) => r.id));
  s.store.removeMany('examAttempts', s.store.list('examAttempts').map((r) => r.id));
  s.store.removeMany('subjectExams', s.store.list('subjectExams').map((r) => r.id));
  s.store.removeMany('attendance', s.store.list('attendance').map((r) => r.id));
  s.store.removeMany('changeLog', s.store.list('changeLog').map((r) => r.id));
  assert.equal(s.call('dir.remove', { table: 'students', id: s.a3 }, s.t.admin).error.code, 'in_use');
  assert.equal(s.call('dir.remove', { table: 'subjects', id: s.sb1 }, s.t.admin).error.code, 'in_use');
});

test('a retake is written into the row of the student; the thresholds of the day stay', () => {
  const s = closed();
  s.store.insert('settings', { key: SCHEME_KEYS.fair, value: '70' });          // after the closing: 70 would be a fail for 68
  s.at('2027-01-12');
  const add = s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2027-01-12', outcome: 'score', score: 30, commission: '' }, s.t.teacher1);
  assert.equal(add.ok, true, JSON.stringify(add));
  const a2 = rowOf(s, 'a2');
  assert.deepEqual([a2.semester, a2.exam, a2.total, a2.word, a2.status], [38, 30, 68, 'fair', 'done']);
  assert.equal(a2.attempts, '1|2026-12-15|20;2|2027-01-12|30');
  assert.equal(rowOf(s, 'a1').total, 82);
  // the ledger shows the same: the retake moves the total, and a student who passed has no next try; the thresholds of the day decide the word
  const l = live(s, 'a2');
  assert.deepEqual([l.total, l.word, l.status, l.next], [68, 'fair', 'done', null]);
  assert.deepEqual([live(s, 'a1').total, live(s, 'a1').next], [82, null]);
});

test('a failed insert of the rows leaves no closure (SQLite)', () => {
  const s = toClose();
  const db = openDatabase(':memory:');
  ensureTables(SCHEMA, db);
  const sql = createSqliteStore(SCHEMA, s.platform, db);
  for (const table of tableNames()) if (s.store.list(table).length > 0) sql.insertMany(table, s.store.list(table));
  db.exec("CREATE TRIGGER boom BEFORE INSERT ON finalResults BEGIN SELECT RAISE(ABORT, 'boom'); END;");
  const ctx = { store: sql, platform: s.platform, files: s.files, log: () => {} };
  const reply = handleRequest(JSON.stringify({ action: 'ledger.closeFinal', data: { subjectId: s.sb1 }, token: s.t.teacher1 }), ctx);
  assert.equal(reply.ok, false);
  assert.equal(sql.list('closures').filter((c) => c.unit === 0).length, 0);
  db.exec('DROP TRIGGER boom');
  assert.equal(handleRequest(JSON.stringify({ action: 'ledger.closeFinal', data: { subjectId: s.sb1 }, token: s.t.teacher1 }), ctx).ok, true);
  assert.equal(sql.list('finalResults').length, 3);
  db.close();
});

// A closed sheet, one request of the kind, both steps: only the named numbers of the student move.
const scenario = (s, base, setupTasks) => {
  s.at('2026-12-16');
  s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1);
  s.at('2026-12-21');
  const before = Object.fromEntries(['a1', 'a2', 'a3'].map((k) => [k, rowOf(s, k)]));
  const made = maker(s, { subjectId: s.sb1, ...base })({});
  assert.equal(made.ok, true, JSON.stringify(made));
  const [, applied] = both(s, made.data.request.id);
  assert.equal(applied.data.request.status, 'applied', JSON.stringify(applied));
  return { before, after: Object.fromEntries(['a1', 'a2', 'a3'].map((k) => [k, rowOf(s, k)])) };
};
const unitView = (row, unit) => unitsOf(row).find((u) => u.unit === unit);
const same = (s, key, { before, after }, except = []) => {
  const { id, savedAt, ...b } = before[key];
  const { id: id2, savedAt: at2, ...a } = after[key];
  for (const f of except) { delete b[f]; delete a[f]; }
  assert.deepEqual(a, b, key);
};
const matchesLedger = (s, key) => {
  const l = live(s, key);
  const r = rowOf(s, key);
  assert.deepEqual([r.semester, r.exam, r.total, r.status, r.admitted, r.word], [l.semester, l.exam, l.total, l.status, l.admitted, l.word ?? ''], key);
  assert.deepEqual(unitsOf(r).map((u) => [u.unit, u.current, u.self, u.control, u.total]), l.units.map((u) => [u.unit, u.current, u.self, u.control, u.total]), key);
};

test('an applied request of each kind changes the named number and what depends on it, in the row of the student only', () => {
  // control: unit 1 of a2 from 25 to 31
  let s = toClose();
  let r = scenario(s, { kind: 'control', unit: 1, studentId: s.a2, before: '25', after: '31', reason: 'ошибка' });
  assert.equal(unitView(r.after.a2, 1).control, 31);
  assert.deepEqual(unitView(r.after.a2, 1).total, unitView(r.before.a2, 1).total + 6);
  assert.deepEqual(unitView(r.after.a2, 2), unitView(r.before.a2, 2));
  assert.equal(unitView(r.after.a2, 1).current, unitView(r.before.a2, 1).current);
  assert.deepEqual([r.after.a2.exam, r.after.a2.attempts], [r.before.a2.exam, r.before.a2.attempts]);
  for (const k of ['a1', 'a3']) same(s, k, r);
  matchesLedger(s, 'a2');

  // self by hand
  s = toClose();
  r = scenario(s, { kind: 'self', unit: 2, studentId: s.a1, before: '15', after: '18', reason: 'ошибка' });
  assert.equal(unitView(r.after.a1, 2).self, 18);
  assert.equal(unitView(r.after.a1, 2).control, unitView(r.before.a1, 2).control);
  for (const k of ['a2', 'a3']) same(s, k, r);
  matchesLedger(s, 'a1');

  // current by hand
  s = toClose();
  r = scenario(s, { kind: 'current', unit: 1, studentId: s.a1, before: '', after: '30', reason: 'пересчитано' });
  assert.deepEqual([unitView(r.after.a1, 1).current, unitView(r.after.a1, 1).manual], [30, 30]);
  assert.equal(unitView(r.before.a1, 1).manual, null);
  for (const k of ['a2', 'a3']) same(s, k, r);
  matchesLedger(s, 'a1');

  // a mark of a pair of unit 1
  s = toClose();
  r = scenario(s, { kind: 'mark', pairId: s.p0901, unit: 1, studentId: s.a2, before: 'absent|0|', after: 'excused|0|', reason: 'справка' });
  assert.notEqual(unitView(r.after.a2, 1).current, unitView(r.before.a2, 1).current);
  assert.deepEqual(unitView(r.after.a2, 2), unitView(r.before.a2, 2));
  assert.equal(unitView(r.after.a2, 1).control, unitView(r.before.a2, 1).control);
  for (const k of ['a1', 'a3']) same(s, k, r);
  matchesLedger(s, 'a2');

  // the exam
  s = toClose();
  r = scenario(s, { kind: 'exam', unit: null, studentId: s.a2, before: '20', after: '24', reason: 'пересчитана работа' });
  assert.deepEqual([r.after.a2.exam, r.after.a2.total, r.after.a2.word], [24, 62, 'fair']);
  assert.equal(r.after.a2.units, r.before.a2.units);
  for (const k of ['a1', 'a3']) same(s, k, r);
  matchesLedger(s, 'a2');
});

test('the points of a self-work assignment of a closed unit move the self of the unit in the row', () => {
  const s = setup();
  const task = s.task({ unit: 1, maxPoints: 10 });
  s.attempt(task, 'a1', { status: 'checked', points: 8, checkedBy: s.ids.teacher1, checkedAt: '2026-09-19 10:00:00' });
  s.attempt(task, 'a2', { status: 'checked', points: 5, checkedBy: s.ids.teacher1, checkedAt: '2026-09-19 10:00:00' });
  s.allUnits();
  s.examHead();
  s.examRow(s.a1, { score: 35 });
  s.examRow(s.a2, { score: 20 });
  const r = scenario(s, { kind: 'work', unit: 1, assignmentId: task, studentId: s.a1, before: '8', after: '10', reason: 'проверено неверно' });
  assert.equal(unitView(r.after.a1, 1).self, 20);
  assert.notEqual(unitView(r.before.a1, 1).self, 20);
  for (const k of ['a2', 'a3']) same(s, k, r);
  matchesLedger(s, 'a1');
});

test('a request that lifts a student over the admission or drops him under it moves the admission, the result and the status', () => {
  const s = toClose();
  s.at('2026-12-16');
  s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1);
  // a unit added to the syllabus after the closing does not change the admission
  s.store.insert('topics', { syllabusId: s.syllabusId, order: 9, unit: 3, lessonKind: 'lecture', name: 'Новая тема', hours: 2 });
  s.at('2026-12-21');
  const change = (kind, unit, key, before, after) => {
    const made = maker(s, { subjectId: s.sb1, kind, unit, studentId: s.ids[key], before, after, reason: 'ошибка' })({});
    assert.equal(made.ok, true, JSON.stringify(made));
    both(s, made.data.request.id);
  };
  const a3 = rowOf(s, 'a3');
  assert.equal(unitsOf(a3).length, 2);
  assert.deepEqual([a3.admitted, a3.status], [false, 'not_admitted']);
  change('self', 1, 'a3', '', '14');
  assert.equal(rowOf(s, 'a3').admitted, false);                           // unit 1 is still without a total
  change('control', 1, 'a3', '', '30');
  const up = rowOf(s, 'a3');
  assert.deepEqual([up.admitted, up.status, up.total, up.word], [true, 'none', null, '']);
  assert.ok(up.semester > 30);

  change('current', 1, 'a1', '', '0');
  change('self', 1, 'a1', '16', '0');
  change('control', 1, 'a1', '30', '0');
  const down = rowOf(s, 'a1');
  assert.deepEqual([down.admitted, down.status, down.total, down.word], [false, 'not_admitted', null, '']);
  assert.ok(down.semester <= 30);
  assert.equal(unitsOf(down).length, 2);
  assert.deepEqual([rowOf(s, 'a2').total, rowOf(s, 'a2').semester], [58, 38]);
});

test('the first held pair without a topic: the rows of the upgrade equal the ledger and a mark request moves the current of its unit only', () => {
  const s = setup();
  s.store.update('pairs', s.p0901, { topicId: '' });
  s.allUnits();
  s.examHead();
  s.examRow(s.a1, { score: 35 });
  s.examRow(s.a2, { score: 20 });
  s.closeFinalRaw({ closedAt: '2026-12-16 12:00:00' });
  assert.equal(rowsOf(s).length, 0);
  const done = applyYearUpgrade(s.store, s.platform);
  assert.equal(done.finals, 3);
  for (const key of ['a1', 'a2']) matchesLedger(s, key);
  s.at('2026-12-21');
  const before = Object.fromEntries(['a1', 'a2', 'a3'].map((k) => [k, rowOf(s, k)]));
  const made = maker(s, { subjectId: s.sb1, kind: 'mark', pairId: s.p0908, studentId: s.a2, before: 'late|0|5', after: 'present|0|5', reason: 'справка' })({});
  assert.equal(made.ok, true, JSON.stringify(made));
  both(s, made.data.request.id);
  const after = Object.fromEntries(['a1', 'a2', 'a3'].map((k) => [k, rowOf(s, k)]));
  assert.deepEqual(unitView(after.a2, made.data.request.unit ?? 1), unitView(after.a2, 1));
  assert.deepEqual(unitView(after.a2, 2), unitView(before.a2, 2));
  assert.equal(unitView(after.a2, 1).control, unitView(before.a2, 1).control);
  assert.equal(unitView(after.a2, 1).self, unitView(before.a2, 1).self);
  for (const k of ['a1', 'a3']) same(s, k, { before, after });
  matchesLedger(s, 'a2');
  // the change log of the request is what it was before the saved results
  assert.deepEqual(s.store.list('changeLog').filter((r) => r.requestId === made.data.request.id).map((r) => [r.entity, r.field, r.before, r.after]), [['mark', 'status', 'late', 'present']]);
});

test('the student moved to another group after the closing: the request still updates his row', () => {
  const s = toClose();
  s.at('2026-12-16');
  s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1);
  s.store.update('students', s.a2, { groupId: s.g2 });
  s.at('2026-12-21');
  const before = rowOf(s, 'a2');
  const made = maker(s, { subjectId: s.sb1, kind: 'control', unit: 1, studentId: s.a2, before: '25', after: '31', reason: 'ошибка' })({});
  assert.equal(made.ok, true, JSON.stringify(made));
  both(s, made.data.request.id);
  const a2 = rowOf(s, 'a2');
  assert.equal(a2.id, before.id);
  assert.equal(unitView(a2, 1).control, 31);
  assert.equal(rowsOf(s).length, 3);
});

test('a request of the work of another half of the year is refused at the filing', () => {
  const s = setup();
  const task = s.task({ unit: 1, maxPoints: 10, planSemester: 2 });
  s.attempt(task, 'a1', { status: 'checked', points: 8, checkedBy: s.ids.teacher1, checkedAt: '2026-09-19 10:00:00' });
  s.allUnits();
  s.at('2026-12-21');
  const before = s.snapshot();
  const made = maker(s, { subjectId: s.sb1, kind: 'work', unit: 1, assignmentId: task, studentId: s.a1, before: '8', after: '10', reason: 'x' })({});
  assert.equal(made.error.code, 'past_half');
  assert.deepEqual(s.snapshot(), before);
});

// ---- Task 4: a closed final sheet shows the saved numbers everywhere
const person = (s, id, token) => s.call('dir.person', { table: 'students', id }, token).data;
const seen = (s, strip = []) => {
  const drop = (v) => {
    if (Array.isArray(v)) return v.map(drop);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !strip.includes(k)).map(([k, x]) => [k, drop(x)]));
    return v;
  };
  return JSON.parse(JSON.stringify(drop({
    ledger: s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger,
    progress: s.call('dir.progress', { table: 'groups', id: s.g1 }, s.t.dean).data,
    person: person(s, s.a1, s.t.dean),
    grades: s.call('student.grades', {}, s.t.a1).data,
  })));
};
const sbLedger = (s) => s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger;

test('the numbers of a closed sheet stay when the thresholds, the syllabus, the teacher, the names or the marks change', () => {
  const change = {
    thresholds: (s) => { for (const [k, v] of [['scheme.fair', '90'], ['split.admission', '60']]) s.store.insert('settings', { key: k, value: v }); },
    syllabus: (s) => s.store.insert('topics', { syllabusId: s.syllabusId, order: 9, unit: 3, lessonKind: 'lecture', name: 'Новая тема', hours: 2 }),
    teacher: (s) => s.store.update('subjects', s.sb1, { teacherId: s.ids.teacher2 }),
    names: (s) => {
      s.store.update('groups', s.g1, { name: '09-9', course: 3 });
      s.store.update('subjects', s.sb1, { name: 'Информатика-2' });
      s.store.update('students', s.a1, { fullName: 'Асанов Айдар Исправленный' });
    },
    mark: (s) => s.store.update('attendance', s.store.list('attendance').find((r) => r.studentId === s.a2 && r.pairId === s.p0901).id, { status: 'present' }),
  };
  for (const [name, act] of Object.entries(change)) {
    const s = closed();
    // the keys of the thresholds are the real ones
    if (name === 'thresholds') {
      s.store.insert('settings', { key: SCHEME_KEYS.fair, value: '90' });
      s.store.insert('settings', { key: SCHEME_KEYS.good, value: '95' });
    }
    const strip = name === 'mark' ? ['attendance', 'pairs', 'outside', 'attended', 'absent', 'percent', 'marked'] : [];
    const before = seen(s, strip);
    if (name !== 'thresholds') act(s);
    const after = seen(s, strip);
    if (name === 'names') {
      // the words of the day stay: the sheet, the card and the cabinet keep the old discipline, group, course and teacher; the name of the student is the present one
      assert.deepEqual(after.ledger.subject, before.ledger.subject);
      for (const key of ['person', 'grades']) assert.equal(JSON.stringify(after[key]).includes('Информатика-2'), false, key);
      assert.deepEqual(after.person.subjects.map((x) => [x.name, x.teacherName]), [['Информатика', 'Иванова Нургуль']]);
      assert.deepEqual(after.grades.subjects.map((x) => [x.name, x.teacherName]), [['Информатика', 'Иванова Нургуль']]);
      assert.equal(after.person.student.fullName, 'Асанов Айдар Исправленный');
      assert.equal(after.ledger.students.find((x) => x.id === s.a1).fullName, 'Асанов Айдар Исправленный');
      after.ledger.students.find((x) => x.id === s.a1).fullName = before.ledger.students.find((x) => x.id === s.a1).fullName;
      // the group of the student himself is the present one (the card shows where he is now)
      assert.equal(after.person.student.groupName, '09-9');
      after.person.student.fullName = before.person.student.fullName;
      after.person.student.groupName = before.person.student.groupName;
      assert.deepEqual(after.progress, before.progress);
      assert.deepEqual(after.person, before.person);
      assert.deepEqual(after.grades, before.grades);
    }
    assert.deepEqual(after.ledger, before.ledger, name);
    assert.deepEqual(after.grades.subjects, before.grades.subjects, name);
    if (name !== 'names') { assert.deepEqual(after.progress.subjects, before.progress.subjects, name); assert.deepEqual(after.person.subjects, before.person.subjects, name); }
    if (name === 'teacher') assert.equal(after.person.subjects[0].teacherName, 'Иванова Нургуль');
  }
});

test('a student moved to another group keeps his place in the ledger and the progress of the old group; the fixed name is the new one', () => {
  const s = closed();
  const before = seen(s);
  s.store.update('students', s.a1, { groupId: s.g2, fullName: 'Асанов Айдар Исправленный' });
  const after = seen(s);
  assert.equal(after.ledger.students.find((x) => x.id === s.a1).fullName, 'Асанов Айдар Исправленный');
  after.ledger.students.find((x) => x.id === s.a1).fullName = before.ledger.students.find((x) => x.id === s.a1).fullName;
  assert.deepEqual(after.ledger, before.ledger);
  assert.deepEqual(after.progress.subjects, before.progress.subjects);
});

test('ТК counted from the marks is not "manual" after the closing, in the journal and in the cabinet', () => {
  const s = closed();
  s.store.update('attendance', s.store.list('attendance').find((r) => r.studentId === s.a1 && r.pairId === s.p0908).id, { status: 'absent', activity: null });
  const journal = s.call('journal.get', { subjectId: s.sb1 }, s.t.dean).data.journal;
  assert.equal(journal.results[s.a1].units.find((u) => u.unit === 1).manual, null);
  const unit1 = s.call('student.grades', {}, s.t.a1).data.subjects.find((x) => x.subjectId === s.sb1).units.find((u) => u.unit === 1);
  assert.equal(unit1.manual, false);
  assert.equal(unit1.current, unitsOf(rowOf(s, 'a1')).find((u) => u.unit === 1).current);
});

test('a newcomer of a closed sheet is in the journal only; the cabinet shows not_in_final; no retake and no request for him', () => {
  const s = closed();
  s.store.update('students', s.b1, { groupId: s.g1 });
  assert.equal(sbLedger(s).students.some((x) => x.id === s.b1), false);
  const journal = s.call('journal.get', { subjectId: s.sb1 }, s.t.dean).data.journal;
  assert.equal(journal.students.find((x) => x.id === s.b1).newcomer, true);
  assert.equal(journal.students.find((x) => x.id === s.a1).newcomer, undefined);
  const mine = s.call('student.grades', {}, s.t.b1).data.subjects.find((x) => x.subjectId === s.sb1);
  assert.deepEqual(mine.final, { status: 'not_in_final', exam: null, total: null, word: null, tries: 0, canRetake: false, attempts: [] });
  const progress = s.call('dir.progress', { table: 'groups', id: s.g1 }, s.t.dean).data;
  assert.ok(progress);
  s.at('2027-01-12');
  assert.equal(s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.b1, date: '2027-01-12', outcome: 'score', score: 30, commission: '' }, s.t.teacher1).error.code, 'invalid');
  const made = maker(s, { subjectId: s.sb1, kind: 'control', unit: 1, studentId: s.b1, before: '', after: '20', reason: 'ошибка' })({});
  assert.equal(made.error.fields[0].code, 'bad_ref');
  // a2 moved to 02-1: the sheet of 01-1 keeps his row as it was
  s.store.update('students', s.a2, { groupId: s.g2 });
  assert.equal(sbLedger(s).students.find((x) => x.id === s.a2).total, 58);
});

test('reopening by the administrator counts the sheet by the present rules again; a new closing saves new ones', () => {
  const s = closed();
  s.store.insert('settings', { key: SCHEME_KEYS.fair, value: '70' });
  assert.equal(sbLedger(s).students.find((x) => x.id === s.a2).word, 'fail');
  assert.equal(s.call('ledger.reopen', { subjectId: s.sb1, unit: 0, reason: 'ошибка в ведомости' }, s.t.admin).ok, true);
  assert.equal(s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.scheme.fair, 70);
  assert.equal(s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1).ok, true);
  const now = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger;
  assert.equal(now.scheme.fair, 70);
  assert.equal(JSON.parse(s.store.list('closures').filter((c) => c.unit === 0 && !c.reopenedAt)[0].rules).scheme.fair, 70);
  assert.equal(now.final.closed, true);
});

test('a student does not see rows of the others in any answer', () => {
  const s = closed();
  const text = JSON.stringify(s.call('student.grades', {}, s.t.a1).data);
  assert.equal(text.includes(s.a2), false);
  assert.equal(text.includes('Өмүров'), false);
  assert.equal(text.includes('"58"'), false);
  const b = s.call('student.grades', {}, s.t.a2).data.subjects.find((x) => x.subjectId === s.sb1);
  assert.deepEqual([b.final.total, b.final.word, b.rules.exam], [58, 'fail', 40]);
});

test('a request of a half that passed is stale: no decision, no withdraw, not counted; a new one is filed over the limit', () => {
  const s = setup();
  s.allUnits();
  s.at('2026-12-21');
  const id = s.request({ status: 'dean' });
  const old = s.store.get('requests', id);
  assert.equal(s.switchSemester().ok, true);
  const queue = s.call('request.queue', {}, s.t.dean).data;
  assert.equal(queue.waiting, 0);
  const view = queue.requests.find((r) => r.id === id);
  assert.deepEqual([view.status, view.can.decide, view.can.withdraw], ['stale', false, false]);
  assert.equal(s.call('request.decide', { requestId: id, step: 'dean', verdict: 'approve' }, s.t.dean).error.code, 'past_half');
  assert.equal(s.call('request.withdraw', { requestId: id }, s.t.teacher1).error.code, 'past_half');
  assert.equal(s.call('request.mine', {}, s.t.teacher1).data.requests.every((r) => r.status !== 'dean'), true);
  assert.deepEqual(s.store.get('requests', id), old);
  assert.equal(s.call('home.office', {}, s.t.dean).data.requests.waiting, 0);
});

test('open requests of a half that passed do not fill the limit of the author', () => {
  const s = toClose();
  s.at('2026-12-16');
  s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1);
  s.at('2026-12-21');
  for (let i = 0; i < 50; i += 1) s.request({ status: 'dean', planSemester: 2, unit: 1, studentId: s.ids.a3, kind: 'current', before: '', after: String(i % 30) });
  const made = maker(s, { subjectId: s.sb1, kind: 'control', unit: 1, studentId: s.a2, before: '25', after: '31', reason: 'ошибка' })({});
  assert.equal(made.ok, true, JSON.stringify(made));
  assert.equal(s.call('request.queue', {}, s.t.dean).data.waiting, 1);
});
