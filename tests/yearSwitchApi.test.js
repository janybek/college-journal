// Switching the half of the year and the study year in settings.save, and the way back (settings.restoreHalf).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { DEFAULT_BELLS } from '../core/settings.js';

const half = (semesterStart, semesterEnd, semester) => ({ semesterStart, semesterEnd, holidays: [], bells: DEFAULT_BELLS, semester });
const AUTUMN = half('2026-09-01', '2026-12-20', 1);
const SPRING = half('2027-01-11', '2027-05-30', 2);
const NEXT = half('2027-09-01', '2027-12-20', 1);
const OLD_WEEK = { examStart: '2026-12-14', examEnd: '2026-12-20', collegeName: 'Колледж' };

const save = (s, settings, more = {}) => s.call('settings.save', { settings, ...more }, s.t.dean);
const get = (s) => s.call('settings.get', {}, s.t.dean).data;
const restore = (s, token = s.t.dean) => s.call('settings.restoreHalf', {}, token);
const ledger = (s) => s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data;
const prevRow = (s) => s.store.list('settings').find((r) => r.key === 'prevHalf')?.value;
const pairsOf = (s, subjectId) => s.store.list('pairs').filter((p) => p.subjectId === subjectId);

// every row that belongs to the subjects sb1 and sb2 of the first year
function firstYear(s) {
  const mine = (id) => id === s.sb1 || id === s.sb2;
  const snap = s.snapshot();
  const pairs = snap.pairs.filter((p) => mine(p.subjectId));
  const pairIds = new Set(pairs.map((p) => p.id));
  const out = { pairs, attendance: snap.attendance.filter((r) => pairIds.has(r.pairId)) };
  for (const t of ['subjects']) out[t] = snap[t].filter((r) => mine(r.id));
  for (const t of ['weekTemplate', 'assignments', 'unitResults', 'closures', 'finalResults', 'subjectExams', 'examAttempts']) out[t] = snap[t].filter((r) => mine(r.subjectId));
  return out;
}

test('a new year starts from an empty sheet; the rows of the past year stay byte for byte', () => {
  const s = setup();
  s.failed();
  assert.equal(s.switchSemester().ok, true);
  const before = firstYear(s);
  const done = s.newYear();
  assert.deepEqual([done.ok, done.data.year, done.data.back], [true, 2027, { year: 2026, semester: 2, start: SPRING.semesterStart, end: SPRING.semesterEnd }]);
  assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects, []);
  const id = s.addYearSubject();
  assert.equal(s.store.get('subjects', id).year, 2027);
  s.at('2027-09-07');
  const journal = s.call('journal.get', { subjectId: id }, s.t.teacher1).data.journal;
  assert.deepEqual([journal.closed.units, journal.closed.final, journal.pairs[0].topicName], [[], false, 'Тема 1']);
  for (const pair of journal.pairs.slice(0, 2)) {
    s.at(pair.date);
    const marks = [s.a1, s.a2, s.a3].map((studentId) => ({ studentId, status: 'present', noCoat: false, activity: pair.lessonType === 'lecture' ? null : 5 }));
    assert.equal(s.call('journal.savePair', { pairId: pair.id, marks }, s.t.teacher1).error, undefined);
  }
  for (const field of ['self', 'control']) {
    const items = [s.a1, s.a2, s.a3].map((studentId) => ({ studentId, value: field === 'self' ? 12 : 25 }));
    assert.equal(s.call('journal.saveResults', { subjectId: id, unit: 1, field, items }, s.t.teacher1).error, undefined);
  }
  assert.equal(s.call('ledger.closeUnit', { subjectId: id, unit: 1 }, s.t.teacher1).error, undefined);
  assert.deepEqual(firstYear(s), before);
});

test('without confirm: true nothing is written and the answer lists what is left unfinished', () => {
  const s = setup();
  s.failed();
  s.request();
  const rows = s.store.list('finalResults');
  s.store.update('finalResults', rows[0].id, { status: 'none' });
  const noExam = s.store.list('finalResults').filter((r) => r.status === 'none').length;
  s.at('2027-01-11');
  const before = s.snapshot();
  for (const confirm of [undefined, 'true', 1, [true], { yes: true }]) {
    const res = save(s, SPRING, { confirm });
    assert.deepEqual(res.error, {
      code: 'needs_confirm', fields: [{ field: 'half', code: 'switch', year: 2026, semester: 2,
        unclosed: [{ groupName: '02-1', name: 'Анатомия', teacherName: 'Петров Эрмек' }], noExam, requests: 1 }],
    });
    assert.deepEqual(s.snapshot(), before);
  }
});

test('the way back gives the previous half again, and the pairs of the new year wait for the next switch', () => {
  const s = setup();
  s.failed();
  s.request();
  s.at('2027-08-25');
  const seen = () => ({ settings: get(s), ledger: ledger(s), grades: s.call('student.grades', {}, s.t.a1).data, queue: s.call('request.queue', {}, s.t.dean).data });
  const before = seen();
  assert.equal(before.queue.requests[0].status, 'dean');
  assert.equal(s.newYear().ok, true);
  const id = s.addYearSubject();
  const next = pairsOf(s, id);
  assert.equal(next.length > 0, true);
  assert.deepEqual(get(s).back, { year: 2026, semester: 1, start: AUTUMN.semesterStart, end: AUTUMN.semesterEnd });
  const res = restore(s);
  assert.deepEqual([res.ok, res.data.year, res.data.back, res.data.settings.semester], [true, 2026, null, 1]);
  assert.deepEqual(seen(), before);
  assert.deepEqual(pairsOf(s, id), next);
  assert.equal(restore(s).error.code, 'past_half');
  assert.equal(s.newYear().ok, true);
  assert.equal(s.call('journal.get', { subjectId: id }, s.t.dean).ok, true);
});

test('the way back is closed once anything is done in the new half, or a syllabus changed its semester of the plan', () => {
  const stamp = '2027-09-10 12:00:00';
  const done = {
    pair: (s, id) => s.store.update('pairs', pairsOf(s, id)[0].id, { status: 'closed' }),
    score: (s, id) => s.store.insert('unitResults', { subjectId: id, studentId: s.a1, planSemester: 1, unit: 1, self: 10, updatedAt: stamp }),
    assignment: (s, id) => s.task({ subjectId: id, createdAt: stamp }),
    closure: (s, id) => s.closeUnit(1, { subjectId: id, closedAt: stamp }),
    exam: (s, id) => s.examRow(s.a1, { subjectId: id }),
    syllabus: (s) => s.store.update('syllabi', s.syllabusId, { planSemester: 3 }),
  };
  for (const [name, act] of Object.entries(done)) {
    const s = setup();
    s.failed();
    s.newYear();
    const id = s.addYearSubject();
    assert.notEqual(get(s).back, null, name);
    act(s, id);
    assert.equal(get(s).back, null, name);
    const before = s.snapshot();
    assert.equal(restore(s).error.code, 'past_half', name);
    assert.deepEqual(s.snapshot(), before, name);
  }
});

test('the dates of the past half typed by hand answer past_half, even while the new one is empty; the roles of the way back', () => {
  const s = setup();
  s.failed();
  s.newYear();
  const before = s.snapshot();
  for (const confirm of [undefined, true]) assert.equal(save(s, AUTUMN, { confirm }).error.code, 'past_half');
  for (const key of ['teacher1', 'a1', 'prorector']) assert.equal(restore(s, s.t[key]).error.code, 'forbidden', key);
  assert.deepEqual(s.snapshot(), before);
});

test('only the semester was switched: the way back restores the ledger; a held pair counts by its topic', () => {
  const s = setup();
  s.failed();
  s.at('2026-12-17');
  const before = ledger(s);
  assert.equal(save(s, { ...AUTUMN, semester: 2 }, { confirm: true }).ok, true);
  assert.notEqual(get(s).back, null);
  const spring = s.store.insert('syllabi', { disciplineId: s.ds1, semester: 2, planSemester: 2, status: 'draft', version: 1 }).id;
  const topicId = s.store.insert('topics', { syllabusId: spring, order: 1, unit: 1, lessonKind: 'lecture', name: 'Весна', hours: 2 }).id;
  const free = pairsOf(s, s.sb1).find((p) => p.status === 'planned');
  s.store.update('pairs', free.id, { status: 'closed', topicId: '' });
  assert.notEqual(get(s).back, null);
  s.store.update('pairs', free.id, { topicId });
  assert.equal(get(s).back, null);
  s.store.update('pairs', free.id, { status: free.status, topicId: free.topicId });
  assert.equal(restore(s).ok, true);
  assert.deepEqual(ledger(s), before);
});

test('the semester forgotten at the new year: the correction asks nothing and the way back leads to the spring', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  s.at('2027-08-25');
  assert.equal(save(s, { ...NEXT, semester: 2 }, { confirm: true }).ok, true);
  const id = s.addYearSubject();
  const fixed = save(s, NEXT);
  assert.deepEqual([fixed.ok, fixed.data.back], [true, { year: 2026, semester: 2, start: SPRING.semesterStart, end: SPRING.semesterEnd }]);
  assert.equal(s.store.get('subjects', id).year, 2027);
  assert.deepEqual([restore(s).ok, get(s).settings.semester, get(s).year], [true, 2, 2026]);
});

test('the half was wrong from the start: the correction is a switch with a confirmation, not past_half', () => {
  const s = setup();
  for (const p of s.store.list('pairs')) s.store.update('pairs', p.id, { status: 'planned', topicId: '' });
  s.store.update('settings', s.store.list('settings').find((r) => r.key === 'semester').id, { value: '2' });
  s.store.update('pairs', s.p0901, { status: 'closed' });
  assert.equal(save(s, AUTUMN).error.code, 'needs_confirm');
  assert.equal(save(s, AUTUMN, { confirm: true }).ok, true);
});

test('a homework without a syllabus belongs to the half of its day', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  const id = s.task({ subjectId: s.sb2, kind: 'hw', planSemester: null, unit: null, createdAt: '2026-10-01 12:00:00' });
  assert.notEqual(get(s).back, null);
  s.store.update('assignments', id, { createdAt: '2027-02-01 12:00:00' });
  assert.equal(get(s).back, null);
});

test('a typo in the year is corrected without a window, there and back; the previous half is not touched', () => {
  const s = setup();
  for (const p of s.store.list('pairs')) s.store.update('pairs', p.id, { status: 'planned' });
  const years = () => s.store.list('subjects').map((x) => x.year);
  assert.equal(save(s, NEXT).ok, true);
  assert.deepEqual([years(), s.call('journal.list', {}, s.t.dean).data.subjects.length, prevRow(s)], [[2027, 2027], 2, undefined]);
  assert.equal(save(s, AUTUMN).ok, true);
  assert.deepEqual(years(), [2026, 2026]);

  const w = setup();
  w.failed();
  w.newYear();
  const id = w.addYearSubject();
  const prev = prevRow(w);
  assert.equal(save(w, half('2028-09-01', '2028-12-20', 1)).ok, true);
  assert.equal(w.store.get('subjects', id).year, 2028);
  assert.equal(save(w, NEXT).ok, true);
  assert.deepEqual([w.store.get('subjects', id).year, prevRow(w), w.store.get('subjects', w.sb1).year], [2027, prev, 2026]);
});

test('two presses of the same switch: the second one switches nothing and keeps the way back', () => {
  const s = setup();
  s.failed();
  s.at('2027-08-25');
  assert.equal(save(s, NEXT, { confirm: true }).ok, true);
  const before = s.snapshot();
  assert.equal(save(s, NEXT, { confirm: true }).ok, true);
  assert.deepEqual(s.snapshot(), before);
  assert.deepEqual([JSON.parse(prevRow(s)).year, JSON.parse(prevRow(s)).semester], [2026, 1]);
});

test('the old credit week sent with the new dates is cleared; a new one is kept or checked', () => {
  const ready = () => {
    const s = setup();
    s.failed();
    assert.equal(save(s, AUTUMN, { extra: OLD_WEEK }).ok, true);
    s.at('2027-08-25');
    return s;
  };
  const stale = ready();
  assert.deepEqual(save(stale, NEXT, { extra: OLD_WEEK }).error.code, 'needs_confirm');
  assert.deepEqual(save(stale, NEXT, { extra: OLD_WEEK, confirm: true }).data.extra, { examStart: '', examEnd: '', collegeName: 'Колледж' });
  assert.equal(restore(stale).data.extra.examStart, OLD_WEEK.examStart);
  assert.deepEqual(save(ready(), NEXT, { confirm: true }).data.extra, { examStart: '', examEnd: '', collegeName: 'Колледж' });
  const week = { examStart: '2027-12-13', examEnd: '2027-12-18', collegeName: 'Колледж' };
  assert.deepEqual(save(ready(), NEXT, { extra: week, confirm: true }).data.extra, week);
  const wrong = ready();
  const before = wrong.snapshot();
  const res = save(wrong, NEXT, { extra: { ...week, examEnd: '2027-12-25' }, confirm: true });
  assert.deepEqual(res.error.fields, [{ field: 'examEnd', code: 'out_of_semester' }]);
  for (const junk of ['', 'x', 5, null, ['2027-09-01']]) assert.equal(save(wrong, { ...NEXT, semesterStart: junk }, { confirm: true }).error.code, 'invalid');
  assert.deepEqual(wrong.snapshot(), before);
});

test('a switch while a pair is running: nothing fails, and after the way back the pair is settled', () => {
  const s = setup();
  s.at('2026-09-22', '08:01');
  s.running(s.p0922, '2026-09-22 08:00:00');
  s.mark(s.p0922, 'a1', 'present', null, '2026-09-22 08:01:00');
  assert.equal(save(s, NEXT, { confirm: true }).ok, true);
  assert.equal(s.call('lesson.get', { pairId: s.p0922 }, s.t.teacher1).error.code, 'past_year');
  assert.equal(restore(s).ok, true);
  s.at('2026-09-22', '12:00');
  assert.equal(s.call('journal.get', { subjectId: s.sb1 }, s.t.teacher1).ok, true);
  assert.equal(s.store.get('pairs', s.p0922).status, 'closed');
});

test('a new syllabus approved in the new year leaves every pair of the past year as it was', () => {
  const s = setup();
  s.failed();
  s.newYear();
  s.addYearSubject();
  const before = firstYear(s);
  const syllabusId = s.call('syllabus.startDraft', { subjectId: s.store.list('subjects').at(-1).id, semester: 1 }, s.t.dean).data.syllabusId;
  s.store.update('syllabi', syllabusId, { department: 'Кафедра', academicYear: '2027–2028', course: 1, credits: 2 });
  s.store.update('topics', s.store.list('topics').find((t) => t.syllabusId === syllabusId && t.order === 1).id, { name: 'Новая тема' });
  const sent = s.call('syllabus.submit', { syllabusId }, s.t.dean);
  assert.deepEqual([sent.ok, sent.data?.submitted, sent.data?.checks.errors], [true, true, []]);
  assert.equal(s.call('syllabus.approve', { syllabusId }, s.t.dean).data.approved, true);
  assert.deepEqual(firstYear(s), before);
});

test('the way back is closed when a changed syllabus would hide unit results, exam rows or closings without a semester of the plan', () => {
  const cases = {
    scores: (s) => { s.unitNumbers(); },
    attempts: (s) => { s.examRow(s.a1); },
    head: (s) => { s.examHead(); },
    'closing without a semester of the plan': (s) => { s.closeUnit(1, { planSemester: null }); },
  };
  for (const [name, fill] of Object.entries(cases)) {
    const s = setup();
    fill(s);
    s.at('2026-12-17');
    assert.equal(save(s, SPRING, { confirm: true }).ok, true, name);
    if (name !== 'closing without a semester of the plan') {
      assert.notEqual(get(s).back, null, name);
      s.store.update('syllabi', s.syllabusId, { planSemester: 3 });
    }
    assert.equal(get(s).back, null, name);
    const before = s.snapshot();
    assert.equal(restore(s).error.code, 'past_half', name);
    assert.deepEqual(s.snapshot(), before, name);
  }
});

test('a past half typed by hand with the current credit week answers past_half', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  assert.equal(save(s, SPRING, { extra: { examStart: '2027-05-24', examEnd: '2027-05-30', collegeName: '' } }).ok, true);
  const before = s.snapshot();
  assert.equal(save(s, AUTUMN, { extra: get(s).extra, confirm: true }).error.code, 'past_half');
  assert.deepEqual(s.snapshot(), before);
});

// ---- the fix wave after the final review ----

const scoring = (s, scheme = {}, split = {}) => {
  const now = s.call('scoring.get', {}, s.t.admin).data;
  return s.call('scoring.save', { scheme: { ...now.scheme, ...scheme }, split: { ...now.split, ...split } }, s.t.admin);
};
const PAIRS = { attendance: 10, activity: 20 };

for (const [name, typo] of [['forward', half('2028-01-11', '2028-05-30', 2)], ['backward', half('2026-01-11', '2026-05-30', 2)]]) {
  test(`a typo ${name} in the year, then the right spring: the way back still opens the autumn`, () => {
    const s = setup();
    s.failed();
    s.at('2027-01-11');
    const students = ledger(s).ledger.students;
    assert.equal(save(s, typo, { confirm: true }).ok, true);
    assert.equal(save(s, SPRING, { confirm: true }).ok, true);
    assert.deepEqual(get(s).back, { year: 2026, semester: 1, start: AUTUMN.semesterStart, end: AUTUMN.semesterEnd });
    assert.equal(restore(s).ok, true);
    assert.equal(get(s).settings.semesterStart, AUTUMN.semesterStart);
    assert.deepEqual(s.call('journal.list', {}, s.t.dean).data.subjects.map((x) => x.subjectId).sort(), [s.sb1, s.sb2].sort());
    assert.deepEqual(ledger(s).ledger.students, students);
  });
}

test('the autumn typed by dates from a typo backward is a return: nothing is kept as a previous half', () => {
  const s = setup();
  s.failed();
  s.at('2027-01-11');
  assert.equal(save(s, half('2026-01-11', '2026-05-30', 2), { confirm: true }).ok, true);
  assert.equal(save(s, AUTUMN, { confirm: true }).ok, true);
  assert.equal(prevRow(s), '');
});

test('a previous half kept from long ago is never offered: an older version moved the half without knowing of it', () => {
  const s = setup();
  s.failed();
  s.switchSemester();
  for (const [key, value] of [['semesterStart', '2028-01-11'], ['semesterEnd', '2028-05-30']]) {
    s.store.update('settings', s.store.list('settings').find((r) => r.key === key).id, { value });
  }
  s.at('2028-01-11');
  assert.equal(get(s).back, null);
  const before = s.snapshot();
  assert.equal(restore(s).error.code, 'past_half');
  assert.deepEqual(s.snapshot(), before);
});

test('while the previous half can be brought back, its closed units keep the points for a pair', () => {
  const s = setup();
  s.unitNumbers();
  s.at('2026-12-17');
  s.closeUnit(1);
  const students = ledger(s).ledger.students;
  assert.equal(scoring(s, PAIRS).error.code, 'units_closed');
  assert.equal(s.switchSemester().ok, true);
  assert.equal(scoring(s, PAIRS).error.code, 'units_closed');
  assert.equal(restore(s).ok, true);
  assert.deepEqual(ledger(s).ledger.students, students);

  s.switchSemester();
  s.call('schedule.generate', {}, s.t.dean);
  s.store.update('pairs', s.store.list('pairs').find((p) => p.date >= SPRING.semesterStart).id, { status: 'closed' });
  assert.equal(get(s).back, null);
  assert.equal(scoring(s, PAIRS).error, undefined);
});

test('the closed final of the returnable half does not hold the words and the split; a final of the current half does', () => {
  const s = setup();
  s.failed();
  const saved = () => s.store.list('finalResults');
  const before = saved();
  s.switchSemester();
  assert.equal(scoring(s, { good: 85 }, { semester: 50, exam: 50, admission: 25 }).error, undefined);
  assert.equal(scoring(s, PAIRS).error.code, 'units_closed');
  assert.equal(restore(s).ok, true);
  assert.deepEqual(saved(), before);
  s.switchSemester();
  s.closeUnit(0, { planSemester: 2, closedAt: '2027-01-11 12:00:00' });
  assert.equal(scoring(s, {}, { semester: 60, exam: 40, admission: 30 }).error.code, 'final_closed');
  assert.equal(scoring(s, { good: 80 }).error.code, 'final_closed');
});

test('an exam score of a past year does not hold the maximum of the exam; one of the returnable half does', () => {
  const s = setup();
  s.at('2026-10-01');
  s.examHead();
  s.examRow(s.a1, { score: 38 });
  const lower = () => scoring(s, {}, { semester: 65, exam: 35 });
  const tooSmall = [{ field: 'exam', code: 'too_small' }];
  assert.deepEqual(lower().error.fields, tooSmall);
  s.switchSemester();
  assert.deepEqual(lower().error.fields, tooSmall);
  s.newYear();
  s.addYearSubject();
  assert.equal(lower().error, undefined);
});

test('pairs and assignments are read once when a request of a past year is in the base', () => {
  const s = setup();
  s.failed();
  s.request();
  s.newYear();
  const id = s.addYearSubject();
  s.request({ subjectId: id, createdAt: '2027-08-25 10:00:00' });
  for (const [action, who] of [['home.office', 'admin'], ['request.queue', 'dean'], ['request.mine', 'teacher1']]) {
    s.spy.reset();
    assert.equal(s.call(action, {}, s.t[who]).error, undefined, action);
    assert.deepEqual([action, s.spy.lists.pairs <= 1, s.spy.lists.assignments <= 1], [action, true, true]);
  }
});

test('the answers about repeats, grades and a person carry the year of the journal', () => {
  const s = setup();
  s.failed();
  const repeatId = s.repeatCard();
  s.newYear();
  for (const [action, data, who] of [['repeat.list', {}, 'dean'], ['repeat.get', { repeatId }, 'dean'], ['repeat.candidates', {}, 'dean'],
    ['repeat.candidates', { subjectId: s.sb1 }, 'dean'], ['repeat.mine', {}, 'a2'], ['student.grades', {}, 'a2'],
    ['dir.person', { table: 'students', id: s.a2 }, 'dean'], ['dir.person', { table: 'staff', id: s.ids.teacher1 }, 'dean']]) {      // a person who teaches
    s.spy.reset();
    const res = s.call(action, data, s.t[who]);
    assert.equal(res.error, undefined, action);
    const answer = action === 'repeat.get' ? res.data.repeat : res.data;
    assert.deepEqual([action, answer.year, s.spy.lists.settings <= 1], [action, 2027, true]);
  }
});
