// The card of the repeat course: candidates, enrolment, list, reading, editing, cancelling (task 4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';

const OLD = ['closures', 'subjectExams', 'examAttempts', 'unitResults', 'attendance', 'requests'];

function ready() {
  const s = setup();
  s.failed();
  s.at('2026-12-21');
  const enrol = (data, token = s.t.dean) => s.call('repeat.enrol', {
    subjectId: s.sb1, planSemester: 1, studentId: s.ids.a2, kind: 'full', orderNo: '15-с', orderDate: '2026-12-20', deadline: '2027-02-01', teacherId: s.ids.teacher1, ...data,
  }, token);
  const old = () => { const all = s.snapshot(); return Object.fromEntries(OLD.map((t) => [t, all[t]])); };
  return { s, enrol, old };
}
const logOf = (s, field) => s.store.list('changeLog').filter((r) => r.entity === 'repeat' && r.field === field);

test('repeat.enrol records the card with the snapshot and leaves the finished tables alone', () => {
  const { s, enrol, old } = ready();
  const was = old();
  const r = enrol({});
  assert.deepEqual([r.ok, r.data.repeat.status, r.data.repeat.prev.total, r.data.repeat.prev.word, r.data.repeat.prev.semester, r.data.repeat.result.status], [true, 'open', 58, 'fail', 38, 'not_admitted']);
  assert.deepEqual(old(), was);
  assert.deepEqual(enrol({}).error.fields, [{ field: 'studentId', code: 'has_open' }]);
  assert.deepEqual(enrol({ studentId: s.ids.a1 }).error.fields, [{ field: 'studentId', code: 'not_failed' }]);
  assert.deepEqual(enrol({ studentId: s.ids.a3, kind: 'exam' }).error.fields, [{ field: 'kind', code: 'not_admitted' }]);
  assert.equal(enrol({ studentId: s.ids.a3 }).data.repeat.prev.status, 'not_admitted');
  assert.equal(r.data.repeat.prev.fromRepeat, false);
  assert.deepEqual(s.store.list('repeats').map((c) => [c.studentId, c.status, c.works, c.prevRepeatId]), [[s.ids.a2, 'open', null, ''], [s.ids.a3, 'open', null, '']]);
  const row = logOf(s, 'enrol')[0];
  assert.deepEqual([row.entity, row.field, row.after, row.studentId, row.subjectId], ['repeat', 'enrol', 'full', s.ids.a2, s.sb1]);
  assert.equal(logOf(s, 'enrol').length, 2);
});

test('repeat.enrol: only the deanery and the administrator; a refusal writes nothing', () => {
  const { s, enrol } = ready();
  for (const token of [s.t.teacher1, s.t.prorector, s.t.a1]) {
    const b = s.snapshot();
    assert.equal(enrol({ studentId: s.ids.a3 }, token).error.code, 'forbidden');
    assert.deepEqual(s.snapshot(), b);
  }
  assert.equal(enrol({ studentId: s.ids.a3 }, s.t.admin).ok, true);
});

test('repeat.enrol: bad fields are one invalid and write nothing', () => {
  const { s, enrol } = ready();
  const b = s.snapshot();
  assert.deepEqual(enrol({ planSemester: 2 }).error.fields, [{ field: 'planSemester', code: 'final_open' }]);
  for (const planSemester of ['1', 9, [1], { a: 1 }, null]) {
    const r = enrol({ planSemester });
    assert.deepEqual([r.ok, r.error.code], [false, 'invalid']);
  }
  for (const subjectId of [['x'], 12, {}, ' ' + s.sb1 + ' ', '__proto__', undefined]) assert.equal(enrol({ subjectId }).error.code, 'not_found');
  for (const studentId of [['x'], 12, {}, s.ids.b1, ' ' + s.ids.a2, '__proto__', undefined]) assert.deepEqual(enrol({ studentId }).error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
  assert.equal(enrol({ subjectId: s.sb2 }).error.fields[0].field, 'planSemester');
  s.store.update('staff', s.ids.teacher3, { active: false });
  for (const teacherId of [s.ids.a1, s.ids.teacher3, s.ids.prorector, ['x'], 5, {}, '__proto__', '', undefined]) assert.deepEqual(enrol({ teacherId }).error.fields, [{ field: 'teacherId', code: 'bad_ref' }]);
  assert.deepEqual(enrol({ orderNo: '  ' }).error.fields, [{ field: 'orderNo', code: 'required' }]);
  assert.deepEqual(enrol({ deadline: '2026-12-20' }).error.fields, [{ field: 'deadline', code: 'in_past' }]);
  assert.deepEqual(enrol({ kind: 'x' }).error.fields, [{ field: 'kind', code: 'bad_value' }]);
  assert.deepEqual(s.snapshot(), b);
});

test('repeat.enrol: the final sheet must be closed', () => {
  const s = setup();
  s.allUnits(); s.examHead(); s.examRow(s.ids.a2, { score: 20 });
  s.at('2026-12-17');
  const r = s.call('repeat.enrol', { subjectId: s.sb1, planSemester: 1, studentId: s.ids.a2, kind: 'full', orderNo: '1', orderDate: '2026-12-17', deadline: '2027-02-01', teacherId: s.ids.teacher1 }, s.t.dean);
  assert.deepEqual(r.error.fields, [{ field: 'planSemester', code: 'final_open' }]);
});

test('repeat.list and repeat.get by the rights of the card', () => {
  const { s } = ready();
  const c2 = s.repeatCard();
  const c3 = s.repeatCard({ studentId: s.ids.a3, prevAdmitted: false, prevStatus: 'not_admitted', prevSemester: 12, prevExam: null, prevTotal: null, prevWord: '', prevAttempts: '' });
  const cancelled = s.repeatCard({ studentId: s.ids.a1, status: 'cancelled', closedAt: '2026-12-22 10:00:00', closedBy: s.ids.dean });
  const list = (token) => s.call('repeat.list', {}, token);
  assert.deepEqual(list(s.t.dean).data.repeats.map((r) => r.id).sort(), [c2, c3, cancelled].sort());
  assert.equal(list(s.t.prorector).data.repeats.length, 3);
  assert.equal(list(s.t.admin).data.repeats.length, 3);
  assert.equal(list(s.t.dean).data.can.enrol, true);
  assert.equal(list(s.t.prorector).data.can.enrol, false);
  const mine = list(s.t.teacher1);
  assert.deepEqual([mine.data.repeats.length, mine.data.repeats.every((r) => r.own)], [3 - 1, true]);
  assert.equal(list(s.t.teacher2).data.repeats.length, 0);
  assert.equal(list(s.t.a1).error.code, 'forbidden');
  const row = list(s.t.dean).data.repeats.find((r) => r.id === c2);
  assert.deepEqual([row.studentName, row.groupName, row.subjectName, row.teacherName, row.status, row.kind, row.overdue], ['Өмүров Канат', '01-1', 'Информатика', 'Иванова Нургуль', 'open', 'full', false]);
  assert.equal(JSON.stringify(list(s.t.teacher1).data).includes('passwordHash'), false);

  assert.equal(s.call('repeat.get', { repeatId: c2 }, s.t.teacher2).error.code, 'forbidden');
  assert.equal(s.call('repeat.get', { repeatId: c2 }, s.t.prorector).ok, true);
  assert.equal(s.call('repeat.get', { repeatId: c2 }, s.t.a2).error.code, 'forbidden');
  assert.equal(s.call('repeat.get', { repeatId: cancelled }, s.t.dean).data.repeat.status, 'cancelled');
  for (const repeatId of [['x'], 12, {}, ' ' + c2 + ' ', '__proto__', undefined, null]) assert.equal(s.call('repeat.get', { repeatId }, s.t.dean).error.code, 'not_found');
  const v = s.call('repeat.get', { repeatId: c2 }, s.t.teacher1).data.repeat;
  assert.deepEqual([v.student.fullName, v.student.groupName, v.teacher.fullName, v.subject.name, v.order.no, v.prev.total, v.prev.attempts.length, v.can.works, v.can.attempt, v.can.edit, v.can.cancel, v.can.close, v.can.commission],
    ['Өмүров Канат', '01-1', 'Иванова Нургуль', 'Информатика', '15-с', 58, 1, true, false, false, false, true, false]);
  assert.equal(JSON.stringify(v).includes('passwordHash'), false);
  const d = s.call('repeat.get', { repeatId: c2 }, s.t.dean).data.repeat;
  assert.deepEqual([d.can.edit, d.can.cancel, d.can.commission, d.can.reopen, d.split.semester, d.split.exam, d.split.admission, d.scheme.fair], [true, true, true, false, 60, 40, 30, 60]);
  assert.equal(s.call('repeat.get', { repeatId: c2 }, s.t.admin).data.repeat.can.reopen, false);
});

test('cancelled card: the teacher of the repeat gets forbidden; the current teacher of the subject does not see another card', () => {
  const { s } = ready();
  const c = s.repeatCard({ status: 'cancelled', closedAt: '2026-12-22 10:00:00' });
  assert.equal(s.call('repeat.get', { repeatId: c }, s.t.teacher1).error.code, 'forbidden');
  const d = s.repeatCard({ studentId: s.ids.a3, teacherId: s.ids.teacher2 });
  s.store.update('subjects', s.sb1, { teacherId: s.ids.teacher3 });
  assert.equal(s.call('repeat.get', { repeatId: d }, s.t.teacher3).error.code, 'forbidden');
  assert.equal(s.call('repeat.get', { repeatId: d }, s.t.teacher2).ok, true);
  assert.equal(s.call('repeat.list', {}, s.t.teacher3).data.repeats.length, 0);
  assert.equal(s.call('repeat.list', {}, s.t.teacher1).data.repeats.length, 0);
});

test('repeat.save: the deanery edits, the old deadline may stay, the rights move with the teacher', () => {
  const { s } = ready();
  const c = s.repeatCard();
  const save = (data, token = s.t.dean) => s.call('repeat.save', { repeatId: c, orderNo: '15-с', orderDate: '2026-12-20', deadline: '2027-02-01', teacherId: s.ids.teacher1, ...data }, token);
  const b = s.snapshot();
  assert.equal(save({}).ok, true);
  assert.deepEqual(s.snapshot(), b);
  for (const token of [s.t.teacher1, s.t.prorector, s.t.a2]) { assert.equal(save({ orderNo: 'x' }, token).error.code, 'forbidden'); assert.deepEqual(s.snapshot(), b); }
  const r = save({ deadline: '2027-03-01', teacherId: s.ids.teacher2 });
  assert.equal(r.ok, true);
  assert.deepEqual([r.data.repeat.deadline, r.data.repeat.teacher.id], ['2027-03-01', s.ids.teacher2]);
  assert.deepEqual(logOf(s, 'deadline').map((x) => [x.before, x.after]), [['2027-02-01', '2027-03-01']]);
  assert.deepEqual(logOf(s, 'teacher').map((x) => [x.before, x.after]), [['Иванова Нургуль', 'Петров Эрмек']]);
  assert.equal(s.store.list('changeLog').filter((x) => x.entity === 'repeat').length, 2);
  assert.equal(s.call('repeat.get', { repeatId: c }, s.t.teacher1).error.code, 'forbidden');
  assert.equal(s.call('repeat.get', { repeatId: c }, s.t.teacher2).ok, true);
  const b2 = s.snapshot();
  assert.deepEqual(save({ deadline: '2026-12-20' }).error.fields, [{ field: 'deadline', code: 'in_past' }]);
  assert.deepEqual(save({ teacherId: s.ids.a1 }).error.fields, [{ field: 'teacherId', code: 'bad_ref' }]);
  assert.equal(save({ repeatId: ['x'] }).error.code, 'not_found');
  assert.deepEqual(s.snapshot(), b2);
});

test('repeat.save on a card whose deadline passed; the order date is not after the first attempt', () => {
  const { s } = ready();
  const c = s.repeatCard({ deadline: '2027-01-20' });
  s.repeatTry(c, { date: '2027-01-15' });
  s.at('2027-02-01');
  const save = (data) => s.call('repeat.save', { repeatId: c, orderNo: '15-с', orderDate: '2026-12-20', deadline: '2027-01-20', teacherId: s.ids.teacher1, ...data }, s.t.dean);
  assert.equal(save({ orderNo: '16-с' }).ok, true);
  assert.deepEqual(save({ deadline: '2027-01-31' }).error.fields, [{ field: 'deadline', code: 'in_past' }]);
  assert.deepEqual(save({ orderDate: '2027-01-16' }).error.fields, [{ field: 'orderDate', code: 'after_attempt' }]);
  assert.equal(save({ orderDate: '2027-01-15' }).ok, true);
  assert.equal(s.store.get('repeats', c).orderDate, '2027-01-15');
});

test('repeat.save and repeat.cancel on a closed or cancelled card: repeat_closed', () => {
  const { s } = ready();
  for (const status of ['passed', 'failed', 'cancelled']) {
    const c = s.repeatCard({ status, closedAt: '2026-12-22 10:00:00' });
    const b = s.snapshot();
    assert.equal(s.call('repeat.save', { repeatId: c, orderNo: 'z', orderDate: '2026-12-20', deadline: '2027-02-01', teacherId: s.ids.teacher1 }, s.t.dean).error.code, 'repeat_closed');
    assert.equal(s.call('repeat.cancel', { repeatId: c, reason: 'ошибка' }, s.t.dean).error.code, 'repeat_closed');
    assert.deepEqual(s.snapshot(), b);
  }
});

test('repeat.cancel: reason, no results, the student may be enrolled again', () => {
  const { s, enrol } = ready();
  const first = enrol({}).data.repeat.id;
  const b = s.snapshot();
  for (const token of [s.t.teacher1, s.t.prorector, s.t.a2]) assert.equal(s.call('repeat.cancel', { repeatId: first, reason: 'ошибка' }, token).error.code, 'forbidden');
  for (const reason of [undefined, '', '   ', 5, ['x'], 'я'.repeat(301)]) assert.equal(s.call('repeat.cancel', { repeatId: first, reason }, s.t.dean).error.code, 'invalid');
  assert.equal(s.call('repeat.cancel', { repeatId: ['x'], reason: 'ошибка' }, s.t.dean).error.code, 'not_found');
  assert.deepEqual(s.snapshot(), b);
  const r = s.call('repeat.cancel', { repeatId: first, reason: 'записали по ошибке' }, s.t.dean);
  assert.deepEqual([r.ok, r.data.repeat.status], [true, 'cancelled']);
  const card = s.store.get('repeats', first);
  assert.deepEqual([card.status, card.closedBy, card.closedAt !== ''], ['cancelled', s.ids.dean, true]);
  const row = logOf(s, 'status')[0];
  assert.deepEqual([row.before, row.after, row.reason], ['open', 'cancelled', 'записали по ошибке']);
  assert.equal(s.call('repeat.list', {}, s.t.teacher2).data.repeats.length, 0);
  assert.equal(s.call('repeat.list', {}, s.t.teacher1).data.repeats.length, 0);
  assert.equal(enrol({}).ok, true);
});

test('repeat.cancel is refused when there are works or an attempt', () => {
  const { s } = ready();
  const withWorks = s.repeatCard({ works: 0 });
  const withTry = s.repeatCard({ studentId: s.ids.a3 });
  s.repeatTry(withTry);
  const b = s.snapshot();
  for (const id of [withWorks, withTry]) assert.deepEqual(s.call('repeat.cancel', { repeatId: id, reason: 'ошибка' }, s.t.dean).error.fields, [{ field: 'repeat', code: 'has_results' }]);
  assert.deepEqual(s.snapshot(), b);
  assert.equal(s.call('repeat.get', { repeatId: withTry }, s.t.dean).data.repeat.can.cancel, false);
});

test('the card stays after the semester is switched, and the snapshot of a new enrolment is the same', () => {
  const { s, enrol } = ready();
  const a2 = enrol({}).data.repeat.id;
  const a3 = enrol({ studentId: s.ids.a3 }).data.repeat;
  const prev = a3.prev;
  assert.equal(s.call('repeat.cancel', { repeatId: a3.id, reason: 'пока рано' }, s.t.dean).ok, true);
  assert.equal(s.switchSemester().ok, true);
  assert.equal(s.call('repeat.list', {}, s.t.dean).data.repeats.map((r) => r.id).includes(a2), true);
  const cand = s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data;
  assert.deepEqual([cand.halves[0].planSemester, cand.halves[0].current], [1, false]);
  const again = enrol({ studentId: s.ids.a3, deadline: '2027-03-01', orderDate: '2027-01-11' });
  assert.equal(again.ok, true);
  assert.deepEqual(again.data.repeat.prev, prev);
});

test('a forced close (failed, no attempt) does not stop a new enrolment; a second repeat takes the snapshot of the first', () => {
  const { s, enrol } = ready();
  s.repeatCard({ kind: 'exam', status: 'failed', closedBy: s.ids.dean, closedAt: '2027-02-05 10:00:00', deadline: '2027-02-01' });
  s.at('2027-02-10');
  const r = enrol({ deadline: '2027-03-01' });
  assert.deepEqual([r.ok, r.data.repeat.prev.fromRepeat, r.data.repeat.prev.status], [true, true, 'none']);

  const t = ready();
  const id = t.s.repeatCard({ status: 'failed', works: 45, closedBy: t.s.ids.dean, closedAt: '2027-01-20 10:00:00' });
  t.s.repeatTry(id, { score: 10 });
  t.s.at('2027-01-25');
  const second = t.enrol({ deadline: '2027-03-01' });
  assert.deepEqual([second.ok, second.data.repeat.prev.total, second.data.repeat.prev.semester, second.data.repeat.prev.fromRepeat], [true, 55, 45, true]);
  assert.equal(t.s.store.list('repeats').find((c) => c.prevRepeatId === id).prevRepeatId, id);
});

test('a student who passed the repeat is not enrolled again', () => {
  const { s, enrol } = ready();
  s.repeatCard({ status: 'passed', works: 45, closedBy: s.ids.dean, closedAt: '2026-12-30 10:00:00' });
  assert.deepEqual(enrol({}).error.fields, [{ field: 'studentId', code: 'passed' }]);
});

test('the card is kept when the student moved to another group and left; the group is the one of the subject', () => {
  const { s } = ready();
  const c = s.repeatCard();
  s.store.update('students', s.ids.a2, { groupId: s.g2, active: false });
  const row = s.call('repeat.list', {}, s.t.dean).data.repeats.find((r) => r.id === c);
  assert.deepEqual([row.studentName, row.groupName], ['Өмүров Канат', '01-1']);
  const v = s.call('repeat.get', { repeatId: c }, s.t.dean).data.repeat;
  assert.deepEqual([v.student.fullName, v.student.groupName], ['Өмүров Канат', '01-1']);
});

test('repeat.candidates: subjects with a closed final sheet; students who may repeat', () => {
  const { s, enrol } = ready();
  const all = s.call('repeat.candidates', {}, s.t.dean);
  assert.deepEqual(all.data.subjects.map((x) => [x.subjectId, x.halves, x.groupName, x.teacherName]), [[s.sb1, [1], '01-1', 'Иванова Нургуль']]);
  for (const token of [s.t.teacher1, s.t.prorector, s.t.a1]) assert.equal(s.call('repeat.candidates', {}, token).error.code, 'forbidden');
  assert.equal(s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.teacher1).error.code, 'forbidden');
  for (const subjectId of [['x'], 12, {}, '__proto__', ' ' + s.sb1]) assert.equal(s.call('repeat.candidates', { subjectId }, s.t.dean).error.code, 'not_found');
  enrol({});
  const c = s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data;
  assert.deepEqual([c.subject.id, c.subject.groupName, c.subject.teacherId], [s.sb1, '01-1', s.ids.teacher1]);
  assert.deepEqual(c.teachers.map((t) => t.fullName), ['Деканова Айгуль', 'Иванова Нургуль', 'Петров Эрмек', 'Сидорова Алина']);
  const students = c.halves[0].students;
  assert.equal(students.some((x) => x.id === s.ids.a1), false);
  const a2 = students.find((x) => x.id === s.ids.a2);
  const a3 = students.find((x) => x.id === s.ids.a3);
  assert.deepEqual([a2.blocked, a2.suggest, a2.prev.total, a2.prev.tries, a2.prev.retakesLeft], ['has_open', null, 58, 1, true]);
  assert.deepEqual([a3.blocked, a3.suggest, a3.prev.status, a3.prev.admitted], [null, 'full', 'not_admitted', false]);
  assert.equal(JSON.stringify(c).includes('passwordHash'), false);
});

test('repeat.enrol and repeat.candidates read every table once', () => {
  const { s, enrol } = ready();
  const tables = ['repeats', 'repeatAttempts', 'subjects', 'groups', 'staff', 'students', 'settings', 'syllabi', 'syllabusLines', 'closures', 'pairs', 'attendance', 'unitResults', 'subjectExams', 'examAttempts', 'finalResults'];
  const once = (call, need) => {
    s.spy.reset();
    assert.equal(call().ok, true);
    for (const t of tables) assert.ok((s.spy.lists[t] || 0) <= 1, t);
    for (const t of need) assert.equal(s.spy.lists[t], 1, t);
  };
  once(() => s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean), tables);
  once(() => s.call('repeat.candidates', {}, s.t.dean), ['subjects', 'closures', 'finalResults', 'settings', 'repeats']);
  once(() => enrol({ studentId: s.ids.a3 }), tables);
  once(() => s.call('repeat.list', {}, s.t.dean), ['repeats', 'repeatAttempts', 'subjects', 'groups', 'staff', 'students', 'settings']);
  once(() => s.call('repeat.get', { repeatId: s.store.list('repeats')[0].id }, s.t.dean), ['repeats', 'repeatAttempts', 'settings']);
});

// ---- Task 5: the repeat course and the debts read the saved final results of all years
import { SCHEME_KEYS } from '../core/scoring.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';

// The first half of 2027-2028: the dates of the settings are written straight (the switch of the year is a later task); the subjects keep the year 2026.
const newYear = (s) => {
  s.switchSemester();
  s.at('2027-08-25');
  const put = (key, value) => {
    const row = s.store.list('settings').find((r) => r.key === key);
    s.store.update('settings', row.id, { value: typeof row.value === 'number' ? Number(value) : String(value) });
  };
  put('semesterStart', '2027-09-01'); put('semesterEnd', '2027-12-20'); put('semester', 1);
};
const enrolIn = (s, data = {}, token = s.t.dean) => s.call('repeat.enrol', {
  subjectId: s.sb1, planSemester: 1, studentId: s.ids.a2, kind: 'full', orderNo: '41-с', orderDate: '2027-08-24', deadline: '2027-10-01', teacherId: s.ids.teacher2, ...data,
}, token);
const rowJson = (s, key) => JSON.stringify(s.store.list('finalResults').find((r) => r.studentId === s.ids[key]));
const person = (s, key, token = s.t.dean) => s.call('dir.person', { table: 'students', id: s.ids[key] }, token).data;

test('a new year: a subject of the last year is a candidate with its year; the repeat passes, the saved row and the debts of the others stay', () => {
  const { s } = ready();
  const savedA2 = rowJson(s, 'a2');
  const savedA3 = rowJson(s, 'a3');
  newYear(s);
  assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects ?? [], []);   // the subject of the last year is out of every ordinary answer
  const all = s.call('repeat.candidates', {}, s.t.dean).data.subjects;
  assert.deepEqual(all.map((x) => [x.subjectId, x.year, x.halves, x.groupName, x.name, x.teacherName]), [[s.sb1, 2026, [1], '01-1', 'Информатика', 'Иванова Нургуль']]);
  const c = s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data;
  assert.deepEqual([c.halves[0].planSemester, c.halves[0].year, c.halves[0].current], [1, 2026, false]);
  assert.deepEqual(c.halves[0].students.map((x) => x.id).sort(), [s.a2, s.a3].sort());

  // a3 owes (not admitted), a1 owes nothing; the cards of the debt say the year of the row
  assert.deepEqual(person(s, 'a3').debts.map((d) => [d.state, d.year, d.planSemester, d.name, d.groupName]), [['notAdmitted', 2026, 1, 'Информатика', '01-1']]);
  assert.deepEqual(person(s, 'a1').debts, []);
  assert.equal(person(s, 'a2').debts.length, 1);

  const made = enrolIn(s);
  assert.equal(made.ok, true, JSON.stringify(made));
  assert.equal(made.data.repeat.subject.year, 2026);
  const id = made.data.repeat.id;
  assert.equal(person(s, 'a2').debts[0].repeat, 'open');
  // the repeat teacher works; the old teacher of the subject does not open the card
  assert.equal(s.call('repeat.get', { repeatId: id }, s.t.teacher1).error.code, 'forbidden');
  assert.deepEqual(s.call('repeat.list', {}, s.t.teacher1).data.repeats, []);
  assert.deepEqual(s.call('repeat.list', {}, s.t.teacher2).data.repeats.map((r) => [r.id, r.year]), [[id, 2026]]);
  assert.equal(s.call('repeat.saveWorks', { repeatId: id, works: 45, note: 'Реферат' }, s.t.teacher2).ok, true);
  assert.equal(s.call('repeat.saveAttempt', { repeatId: id, date: '2027-08-25', outcome: 'score', score: 35, commission: '' }, s.t.teacher2).ok, true);
  const closed = s.call('repeat.close', { repeatId: id }, s.t.teacher2);
  assert.equal(closed.ok, true, JSON.stringify(closed));
  assert.deepEqual([closed.data.repeat.status, closed.data.repeat.result.total, closed.data.repeat.result.word], ['passed', 80, 'good']);

  assert.equal(rowJson(s, 'a2'), savedA2);                         // the saved result of the closing day is the same, byte for byte
  assert.equal(rowJson(s, 'a3'), savedA3);
  const a2 = person(s, 'a2');
  assert.deepEqual(a2.debts, []);
  assert.deepEqual(a2.repeats.map((r) => [r.status, r.total, r.word, r.year]), [['passed', 80, 'good', 2026]]);
  assert.equal(s.call('student.grades', {}, s.t.a2).data.repeats[0].year, 2026);
  assert.equal(person(s, 'a3').debts.length, 1);
});

test('"admitted, no exam": not offered in the current half, offered and a debt after the half is past', () => {
  const s = setup();
  s.at('2026-12-21');
  s.allUnits();
  s.examHead();
  s.examRow(s.a1, { score: 35 });
  s.closeFinal();                                        // a2 is admitted and has no exam result
  s.at('2026-12-21');
  assert.equal(rowJson(s, 'a2') !== undefined, true);
  const enrol = (data = {}) => s.call('repeat.enrol', { subjectId: s.sb1, planSemester: 1, studentId: s.ids.a2, kind: 'full', orderNo: '41-с', orderDate: '2026-12-20', deadline: '2027-02-01', teacherId: s.ids.teacher1, ...data }, s.t.dean);
  assert.equal(JSON.parse(s.store.list('finalResults').find((r) => r.studentId === s.ids.a2).units).length > 0, true);
  assert.deepEqual(s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data.halves[0].students.map((x) => x.id), [s.a3]);
  assert.deepEqual(enrol().error.fields, [{ field: 'studentId', code: 'not_failed' }]);
  assert.equal(person(s, 'a2').debts.length, 0);
  s.switchSemester();
  const cand = s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data.halves[0].students.find((x) => x.id === s.a2);
  assert.deepEqual([cand.prev.status, cand.blocked], ['none', null]);
  assert.deepEqual(person(s, 'a2').debts.map((d) => [d.state, d.total]), [['noExam', null]]);
  const r = enrol({ orderDate: '2027-01-11', deadline: '2027-03-01' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.repeat.prev.status, 'none');
});

test('a newcomer of a closed sheet is no candidate, has no debt and cannot be enrolled', () => {
  const { s } = ready();
  const joined = s.store.insert('students', { fullName: 'Новенький Тимур', groupId: s.g1, cardNo: 'N1', passwordHash: '', lang: 'ky', mustChangePassword: false, active: true }).id;
  newYear(s);
  assert.equal(s.call('repeat.candidates', { subjectId: s.sb1 }, s.t.dean).data.halves[0].students.some((x) => x.id === joined), false);
  assert.deepEqual(s.call('dir.person', { table: 'students', id: joined }, s.t.dean).data.debts, []);
  assert.deepEqual(enrolIn(s, { studentId: joined }).error.fields, [{ field: 'studentId', code: 'bad_ref' }]);
});

test('a closed card keeps its result when the thresholds change; reopening clears it; the upgrade fills a card closed before it', () => {
  const { s } = ready();
  newYear(s);
  const id = enrolIn(s).data.repeat.id;
  s.call('repeat.saveWorks', { repeatId: id, works: 45, note: 'Реферат' }, s.t.teacher2);
  s.call('repeat.saveAttempt', { repeatId: id, date: '2027-08-25', outcome: 'score', score: 35, commission: '' }, s.t.teacher2);
  assert.equal(s.call('repeat.close', { repeatId: id }, s.t.teacher2).ok, true);
  const card = () => s.store.list('repeats').find((c) => c.id === id);
  assert.deepEqual([card().finalSemester, card().finalStatus, card().finalExam, card().finalTotal, card().finalWord, card().finalAt === card().closedAt], [45, 'done', 35, 80, 'good', true]);
  const view = () => s.call('repeat.get', { repeatId: id }, s.t.dean).data.repeat.result;
  s.store.insert('settings', { key: SCHEME_KEYS.good, value: '85' });          // after the closing: 80 would only be "fair"
  assert.deepEqual([view().total, view().word], [80, 'good']);
  assert.equal(s.call('repeat.list', {}, s.t.dean).data.repeats[0].word, 'good');
  assert.equal(s.call('dir.person', { table: 'students', id: s.a2 }, s.t.dean).data.repeats[0].word, 'good');

  assert.equal(s.call('repeat.reopen', { repeatId: id, reason: 'ошибка в баллах' }, s.t.admin).ok, true);
  assert.deepEqual([card().finalSemester, card().finalStatus, card().finalExam, card().finalTotal, card().finalWord, card().finalAt], [null, '', null, null, '', '']);
  assert.equal(view().word, 'fair');                     // counted again by the present thresholds
  assert.equal(s.call('repeat.close', { repeatId: id }, s.t.teacher2).ok, true);
  assert.deepEqual([card().finalTotal, card().finalWord], [80, 'fair']);

  // a card closed by an older version: no result on it; the upgrade writes the result of today's rules once
  s.store.update('repeats', id, { finalSemester: null, finalStatus: '', finalExam: null, finalTotal: null, finalWord: '', finalAt: '' });
  s.store.insert('settings', { key: SCHEME_KEYS.fair, value: '82' });          // now 80 is a fail
  const run = applyYearUpgrade(s.store, s.platform);
  assert.equal(run.repeats, 1);
  assert.deepEqual([card().finalTotal, card().finalWord, card().finalAt === card().closedAt], [80, 'fail', true]);
  const snap = JSON.stringify(s.snapshot());
  assert.equal(applyYearUpgrade(s.store, s.platform).repeats, 0);
  assert.equal(JSON.stringify(s.snapshot()), snap);
});
