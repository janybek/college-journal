// Switching the half of the year and the year, with a confirmation and a way back (task 6). Fictional people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { DEFAULT_BELLS } from '../core/settings.js';

const code = (r) => (r.ok ? 'ok' : r.error.code);
const dates = (semesterStart, semesterEnd, semester) => ({ semesterStart, semesterEnd, holidays: [], bells: DEFAULT_BELLS, semester });
const AUTUMN26 = dates('2026-09-01', '2026-12-20', 1);
const AUTUMN27 = dates('2027-09-01', '2027-12-20', 1);
const save = (s, settings, more = {}) => s.call('settings.save', { settings, ...more }, s.t.dean);
const info = (s, who = 'dean') => s.call('settings.get', {}, s.t[who]).data;
const prevRow = (s) => s.store.list('settings').find((r) => r.key === 'prevHalf');
const byDate = (a, b) => (a.date < b.date ? -1 : 1);

// every row of the two subjects of the first year as the snapshot has it
function pastRows(s) {
  const sn = s.snapshot();
  const subjects = new Set([s.sb1, s.sb2]);
  const pairs = sn.pairs.filter((p) => subjects.has(p.subjectId));
  const pairIds = new Set(pairs.map((p) => p.id));
  return {
    pairs, attendance: sn.attendance.filter((a) => pairIds.has(a.pairId)), unitResults: sn.unitResults.filter((r) => subjects.has(r.subjectId)),
    closures: sn.closures.filter((r) => subjects.has(r.subjectId)), finalResults: sn.finalResults, subjectExams: sn.subjectExams, examAttempts: sn.examAttempts,
    assignments: sn.assignments.filter((r) => subjects.has(r.subjectId)), requests: sn.requests,
    subjects: sn.subjects.filter((r) => subjects.has(r.id)), weekTemplate: sn.weekTemplate.filter((r) => subjects.has(r.subjectId)),
  };
}

// the pairs of the first year emptied of every trace: nothing was held, so the year has no data
const planAll = (s) => s.store.updateMany('pairs', s.store.list('pairs').map((p) => ({ id: p.id, patch: { status: 'planned', topicId: p.topicId } })));

test('criterion 1: a new year starts empty, a subject of it works, the rows of the past year stay byte for byte', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  const was = pastRows(s);
  assert.equal(code(s.newYear()), 'ok');
  assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects, []);
  const id = s.addYearSubject();
  assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects.map((x) => x.subjectId), [id]);
  assert.deepEqual(s.call('journal.get', { subjectId: id }, s.t.teacher1).data.journal.closed, { units: [], final: false });
  const pairs = s.store.list('pairs').filter((p) => p.subjectId === id).sort(byDate);
  assert.equal(s.store.get('topics', pairs[0].topicId).name, 'Тема 1');
  for (const pair of pairs.slice(0, 2)) {
    s.at(pair.date);
    const marks = [s.a1, s.a2, s.a3].map((studentId) => ({ studentId, status: 'present', noCoat: false, activity: null }));
    assert.equal(code(s.call('journal.savePair', { pairId: pair.id, marks }, s.t.teacher1)), 'ok', pair.date);
  }
  assert.equal(code(s.call('journal.saveResults', { subjectId: id, unit: 1, field: 'self', items: [{ studentId: s.a1, value: 10 }] }, s.t.teacher1)), 'ok');
  assert.equal(code(s.call('ledger.closeUnit', { subjectId: id, unit: 1, acceptMissing: true }, s.t.teacher1)), 'ok');
  assert.deepEqual(s.call('journal.get', { subjectId: id }, s.t.teacher1).data.journal.closed, { units: [1], final: false });
  assert.deepEqual(pastRows(s), was);
});

test('without the confirmation (or with anything but true) nothing is written and the window is listed', () => {
  const s = setup();
  s.failed();
  s.store.insert('subjects', { name: 'Химия', disciplineId: s.ds2, groupId: s.g2, teacherId: s.ids.teacher1, scheme: 'A', year: 2026 });   // no pairs: not listed
  const row = s.store.list('finalResults').find((r) => r.studentId === s.a1);
  s.store.update('finalResults', row.id, { status: 'none', exam: null, total: null, word: '' });
  s.request();
  s.at('2027-08-25');
  const was = s.snapshot();
  for (const more of [{}, { confirm: false }, { confirm: 'true' }, { confirm: 1 }, { confirm: 'yes' }, { confirm: [true] }]) {
    const r = save(s, AUTUMN27, more);
    assert.equal(code(r), 'needs_confirm', JSON.stringify(more));
    assert.deepEqual(r.error.fields, [{
      field: 'half', code: 'switch', year: 2027, semester: 1, unclosed: [{ groupName: '02-1', name: 'Анатомия', teacherName: 'Петров Эрмек' }], noExam: 1, requests: 1,
    }]);
    assert.deepEqual(s.snapshot(), was);
  }
  assert.equal(code(save(s, AUTUMN27, { confirm: true })), 'ok');
  assert.deepEqual(info(s).year, 2027);
});

test('criterion 3: «Вернуть» opens the half as it was, the new year waits and comes back', () => {
  const s = setup();
  s.failed();
  s.request();
  s.at('2027-08-25');
  const settingsWas = info(s);
  const ledgerWas = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data;
  const gradesWas = s.call('student.grades', {}, s.t.a1).data;
  const requestsWas = s.call('request.list', {}, s.t.dean).data;
  s.newYear();
  const id = s.addYearSubject();
  const newPairs = s.store.list('pairs').filter((p) => p.subjectId === id);
  assert.deepEqual(info(s).back, { year: 2026, semester: 1, start: '2026-09-01', end: '2026-12-20' });
  const restored = s.call('settings.restoreHalf', {}, s.t.dean);
  assert.equal(code(restored), 'ok');
  assert.deepEqual(restored.data, settingsWas);
  assert.equal(prevRow(s).value, '');
  assert.deepEqual(info(s), settingsWas);
  s.at('2027-08-25');
  assert.deepEqual(s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data, ledgerWas);
  assert.deepEqual(s.call('student.grades', {}, s.t.a1).data, gradesWas);
  assert.deepEqual(s.call('request.list', {}, s.t.dean).data, requestsWas);
  assert.deepEqual(s.store.list('pairs').filter((p) => p.subjectId === id), newPairs);          // the planned pairs of 2027 and their topics are not touched
  assert.equal(code(s.newYear()), 'ok');
  assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects.map((x) => x.subjectId), [id]);
});

test('«Вернуть» is gone after each trace of work in the new half, taken one by one', () => {
  const traces = {
    'a held pair': (s, id) => s.store.update('pairs', s.store.list('pairs').find((p) => p.subjectId === id).id, { status: 'closed' }),
    'a mark of a unit': (s, id) => s.store.insert('unitResults', { subjectId: id, studentId: s.a1, planSemester: 1, unit: 1, control: 30, self: 10, currentManual: 20, updatedBy: s.ids.teacher1, updatedAt: '2027-09-10 10:00:00' }),
    'an assignment': (s, id) => s.task({ subjectId: id, planSemester: 1 }),
    'a closed unit without pairs': (s, id) => s.closeUnit(1, { subjectId: id, closedAt: '2027-09-30 12:00:00' }),
    'an exam': (s, id) => s.examHead({ subjectId: id, date: '2027-12-15', updatedAt: '2027-12-15 09:00:00' }),
    'an attempt of the exam': (s, id) => s.examRow(s.a1, { subjectId: id, date: '2027-12-15', updatedAt: '2027-12-15 12:00:00' }),
  };
  for (const [name, trace] of Object.entries(traces)) {
    const s = setup();
    s.failed();
    s.newYear();
    const id = s.addYearSubject();
    assert.notEqual(info(s).back, null, name);
    trace(s, id);
    assert.equal(info(s).back, null, name);
    const was = s.snapshot();
    assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'past_half', name);
    assert.deepEqual(s.snapshot(), was, name);
  }
  const s = setup();                                       // the syllabus got another semester by the plan: the closures would be lost from view
  s.failed();
  s.newYear();
  assert.notEqual(info(s).back, null);
  s.store.update('syllabi', s.syllabusId, { planSemester: 3 });
  assert.equal(info(s).back, null);
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'past_half');
});

test('the dates of the half that passed by hand: past_half, even while the new half is empty and has no subjects', () => {
  const s = setup();
  s.failed();
  s.newYear();
  const was = s.snapshot();
  assert.equal(code(save(s, AUTUMN26, { confirm: true })), 'past_half');
  assert.deepEqual(s.snapshot(), was);
  const t = setup();
  t.failed();
  t.switchSemester();
  assert.equal(code(save(t, AUTUMN26, { confirm: true })), 'past_half');
});

test('only the half changed with the dates of the autumn: a window, a way back, the ledger as it was', () => {
  const s = setup();
  s.failed();
  s.at('2026-12-21');
  const ledgerWas = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data;
  const spring = { ...AUTUMN26, semester: 2 };
  assert.equal(code(save(s, spring)), 'needs_confirm');
  assert.equal(code(save(s, spring, { confirm: true })), 'ok');
  assert.equal(info(s).settings.semester, 2);
  assert.deepEqual(info(s).back, { year: 2026, semester: 1, start: '2026-09-01', end: '2026-12-20' });
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'ok');
  assert.equal(info(s).settings.semester, 1);
  assert.deepEqual(s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data, ledgerWas);
});

test('the spring turned on with the dates of the autumn: a pair of a spring topic is the data of the spring, a pair without a topic is not', () => {
  const s = setup();
  s.failed();
  s.at('2026-12-21');
  assert.equal(code(save(s, { ...AUTUMN26, semester: 2 }, { confirm: true })), 'ok');
  assert.notEqual(info(s).back, null);
  const spring = s.store.insert('syllabi', { disciplineId: s.ds1, teacherId: s.ids.teacher1, semester: 2, planSemester: 2, status: 'approved', version: 1 }).id;
  const topic = s.store.insert('topics', { syllabusId: spring, order: 1, unit: 1, lessonKind: 'lecture', name: 'Весна 1', hours: 2 }).id;
  const pair = s.store.list('pairs').find((p) => p.subjectId === s.sb1 && p.status === 'planned');
  s.store.update('pairs', pair.id, { status: 'closed', topicId: '' });                       // held without a topic: belongs to the half before
  assert.notEqual(info(s).back, null);
  s.store.update('pairs', pair.id, { topicId: topic });                                      // held by a spring topic: the data of the spring
  assert.equal(info(s).back, null);
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'past_half');
});

test('the dates of the new year typed, the half forgotten: the half is mended without a window and «Вернуть» leads to the spring', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  const spring = info(s).settings;
  assert.equal(code(save(s, { ...AUTUMN27, semester: 2 }, { confirm: true })), 'ok');
  const id = s.addYearSubject();
  assert.equal(code(save(s, AUTUMN27)), 'ok');
  assert.equal(info(s).settings.semester, 1);
  assert.deepEqual(info(s).back, { year: 2026, semester: 2, start: spring.semesterStart, end: spring.semesterEnd });
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'ok');
  assert.deepEqual(info(s).settings, spring);
  assert.equal(s.store.get('subjects', id).year, 2027);
});

test('the half chosen wrong from the very beginning: the change is a switch with a window, not «past half»', () => {
  const s = setup();
  s.store.update('settings', s.store.list('settings').find((r) => r.key === 'semester').id, { value: '2' });
  s.store.updateMany('pairs', s.store.list('pairs').map((p) => ({ id: p.id, patch: { topicId: '' } })));
  assert.equal(prevRow(s), undefined);
  s.at('2026-12-01');
  assert.equal(code(save(s, AUTUMN26)), 'needs_confirm');
  assert.equal(code(save(s, AUTUMN26, { confirm: true })), 'ok');
  assert.equal(info(s).settings.semester, 1);
});

test('an assignment without a syllabus: the one given in the autumn does not stop «Вернуть» from the spring, the one given in the spring does', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  s.task({ planSemester: null, kind: 'hw', unit: null, createdAt: '2026-10-01 12:00:00' });
  assert.notEqual(info(s).back, null);
  s.task({ planSemester: null, kind: 'hw', unit: null, createdAt: '2027-02-01 12:00:00' });
  assert.equal(info(s).back, null);
});

test('a typo in the year: the subjects go along without a window, and back; an empty year goes to another empty one and the way back stays', () => {
  const s = setup();
  planAll(s);
  s.at('2026-08-31');
  assert.equal(code(save(s, AUTUMN27)), 'ok');
  assert.deepEqual(s.store.list('subjects').map((x) => x.year), [2027, 2027]);
  assert.equal(s.call('journal.list', {}, s.t.dean).data.subjects.length, 2);
  assert.equal(code(save(s, AUTUMN26)), 'ok');
  assert.deepEqual(s.store.list('subjects').map((x) => x.year), [2026, 2026]);
  assert.equal(s.call('journal.list', {}, s.t.dean).data.subjects.length, 2);
  assert.equal(prevRow(s), undefined);

  const t = setup();
  t.failed();
  t.newYear();
  const remembered = prevRow(t).value;
  assert.equal(code(save(t, dates('2028-09-01', '2028-12-20', 1))), 'ok');
  assert.equal(code(save(t, AUTUMN27)), 'ok');
  assert.equal(prevRow(t).value, remembered);
  assert.notEqual(info(t).back, null);
});

test('inside the half a closed unit still holds the dates; the way back is for the deanery and the administrator only', () => {
  const s = setup();
  s.unitNumbers();
  s.closeUnit(1);
  assert.equal(code(save(s, { ...AUTUMN26, semesterStart: '2026-09-02' })), 'unit_closed');
  const t = setup();
  t.failed();
  t.newYear();
  for (const who of ['teacher1', 'a1', 'prorector']) assert.equal(code(t.call('settings.restoreHalf', {}, t.t[who])), 'forbidden', who);
  assert.equal(code(t.call('settings.restoreHalf', {}, t.t.admin)), 'ok');
});

test('review 3: the same request twice: the second one changes nothing and does not spoil «Вернуть»', () => {
  const s = setup();
  s.failed();
  s.newYear();
  const remembered = prevRow(s).value;
  assert.deepEqual(JSON.parse(remembered).semesterStart, '2026-09-01');
  const was = s.snapshot();
  assert.equal(code(save(s, AUTUMN27, { confirm: true })), 'ok');
  assert.deepEqual(s.snapshot(), was);
  assert.equal(prevRow(s).value, remembered);
});

test('review 4: the old credit week sent with the new dates is cleared, a new one inside the dates is kept, a new one outside is refused', () => {
  const s = setup();
  s.failed();
  const week = { examStart: '2026-12-14', examEnd: '2026-12-20', collegeName: 'Колледж' };
  assert.equal(code(save(s, AUTUMN26, { extra: week })), 'ok');
  s.at('2027-08-25');
  const r = save(s, AUTUMN27, { extra: week, confirm: true });
  assert.equal(code(r), 'ok');
  assert.deepEqual(r.data.extra, { examStart: '', examEnd: '', collegeName: 'Колледж' });
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'ok');
  assert.deepEqual(info(s).extra, week);                                              // the week of the half that was comes back with it

  const t = setup();
  t.failed();
  t.at('2027-08-25');
  const kept = save(t, AUTUMN27, { extra: { examStart: '2027-12-13', examEnd: '2027-12-20', collegeName: '' }, confirm: true });
  assert.deepEqual([code(kept), kept.data.extra.examStart], ['ok', '2027-12-13']);

  const u = setup();
  u.failed();
  u.at('2027-08-25');
  const was = u.snapshot();
  const outside = save(u, AUTUMN27, { extra: { examStart: '2028-01-10', examEnd: '2028-01-15', collegeName: '' }, confirm: true });
  assert.deepEqual([code(outside), outside.error.fields.map((f) => f.code)], ['invalid', ['out_of_semester', 'out_of_semester']]);
  assert.deepEqual(u.snapshot(), was);
});

test('review 5: a started pair at the moment of the switch: nothing falls, the pair is of the past year, after «Вернуть» it is settled', () => {
  const s = setup();
  s.failed();
  s.at('2026-09-22', '08:30');
  s.running(s.p0922, '2026-09-22 08:29:00');
  s.store.insert('attendance', { pairId: s.p0922, studentId: s.a1, status: 'present', noCoat: false, activity: null, source: 'code', markedBy: s.a1, markedAt: '2026-09-22 08:30:00' });
  assert.equal(code(save(s, AUTUMN27, { confirm: true })), 'ok');
  assert.equal(s.store.get('pairs', s.p0922).status, 'running');
  assert.equal(code(s.call('lesson.get', { pairId: s.p0922 }, s.t.teacher1)), 'past_year');
  assert.equal(code(s.call('settings.restoreHalf', {}, s.t.dean)), 'ok');
  s.at('2026-09-22', '10:30');
  assert.equal(code(s.call('lesson.get', { pairId: s.p0922 }, s.t.teacher1)), 'ok');
  assert.equal(s.store.get('pairs', s.p0922).status, 'closed');
});

test('criterion 7: a syllabus sent and approved in the new year leaves the pairs of the past year as they were', () => {
  const s = setup();
  s.failed();
  s.newYear();
  const id = s.addYearSubject();
  const was = pastRows(s);
  const draft = s.call('syllabus.startDraft', { subjectId: id, semester: 1 }, s.t.dean);
  assert.equal(code(draft), 'ok');
  const syllabusId = draft.data.syllabusId;
  const form = s.call('syllabus.form', { syllabusId }, s.t.dean).data;
  const title = { ...form.doc.title, department: form.doc.title.department || 'Кафедра', academicYear: '2027–2028', course: 1, credits: form.doc.title.credits || 1 };
  s.call('syllabus.saveSection', { syllabusId, section: 'title', data: title }, s.t.dean);
  s.call('syllabus.saveSection', { syllabusId, section: 'goals', data: { ...form.doc.goals, goal: form.doc.goals.goal || 'Цель курса' } }, s.t.dean);
  const units = form.doc.plan.units.map((u) => ({ ...u, lecture: u.lecture.filter((l) => l.name !== 'Тема 1') }));       // the held pair of 2026 has this topic
  assert.equal(code(s.call('syllabus.saveSection', { syllabusId, section: 'plan', data: { units } }, s.t.dean)), 'ok');
  const checks = s.call('syllabus.form', { syllabusId }, s.t.dean).data.checks.errors;
  assert.deepEqual(checks.filter((e) => e.code === 'held_missing'), []);
  assert.equal(code(s.call('syllabus.submit', { syllabusId }, s.t.dean)), 'ok');
  assert.equal(code(s.call('syllabus.approve', { syllabusId }, s.t.dean)), 'ok');
  assert.deepEqual(pastRows(s), was);
});
