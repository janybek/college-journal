// Every request but the listed ones sees the subjects of the current study year only (backend/yearView.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { ACTIONS, can } from '../core/permissions.js';
import { ALL_YEARS } from '../backend/yearView.js';

const WHO = ['admin', 'dean', 'prorector', 'teacher1', 'a1'];
const rolesOf = (s, who) => (who === 'a1' ? ['student'] : s.store.get('staff', s.ids[who]).roles.split(','));
const world = () => {
  const s = setup();
  s.at('2026-09-15', '08:05');
  return { s, old: s.pastYear() };
};
const pastIds = (old) => Object.values(old);
// what of the last year is stored: no request of the current year may change it
const pastRows = (s, old) => {
  const all = s.snapshot();
  const mine = new Set(pastIds(old));
  return Object.fromEntries(Object.entries(all).filter(([name]) => name !== 'disk')
    .map(([name, rows]) => [name, rows.filter((r) => [r.id, r.subjectId, r.pairId, r.assignmentId].some((id) => mine.has(id)))]));
};
const leaks = (answer, old) => pastIds(old).filter((id) => JSON.stringify(answer.data ?? null).includes(id));

test('every action of the matrix: nothing of a past year is read or written', () => {
  const { s, old } = world();
  const before = pastRows(s, old);
  const payloads = (table) => {
    const base = { table, unit: 1, semester: 1 };
    const keys = {
      subjectId: old.sbOld, pairId: old.planned, assignmentId: old.assignment, id: old.sbOld, groupId: s.g1, disciplineId: s.ds1,
    };
    return [
      { table },
      ...Object.entries(keys).map(([key, value]) => ({ ...base, [key]: value })),
      { ...base, id: old.planned }, { ...base, id: old.assignment }, { ...base, id: old.line }, { ...base, pairId: old.held },
      // not text: an array, spaces, a number
      { ...base, subjectId: [old.sbOld] }, { ...base, subjectId: ` ${old.sbOld} ` }, { ...base, pairId: [old.planned] }, { ...base, id: 1 },
      // a year sent with the request changes nothing
      { ...base, subjectId: old.sbOld, year: 2025 }, { ...base, year: 2025 },
    ];
  };
  let tried = 0;
  for (const action of ACTIONS.filter((a) => !ALL_YEARS.includes(a))) {
    for (const who of WHO) {
      const roles = rolesOf(s, who);
      const tables = ['groups', 'students', 'staff', 'disciplines', 'subjects', 'rooms', 'weekTemplate'].filter((table) => can(roles, action, table));
      if (tables.length === 0) continue;
      const withTable = can(roles, action) ? [undefined] : tables;
      for (const table of withTable) {
        for (const data of payloads(table)) {
          const answer = s.call(action, data, s.t[who]);
          tried += 1;
          assert.deepEqual(answer.ok ? leaks(answer, old) : [], [], `${action} ${who} ${JSON.stringify(data)}`);
          if (!answer.ok) assert.notEqual(answer.error.code, 'internal', `${action} ${who} ${JSON.stringify(data)}`);
        }
      }
    }
  }
  assert.ok(tried > 1000);
  assert.deepEqual(pastRows(s, old), before);
});

test('a past subject answers past_year by name; an unknown id and a foreign subject answer as before', () => {
  const { s, old } = world();
  const calls = [
    ['journal.get', { subjectId: old.sbOld }], ['ledger.get', { subjectId: old.sbOld }], ['journal.savePair', { pairId: old.held, items: [] }],
    ['ledger.closeUnit', { subjectId: old.sbOld, unit: 2 }], ['work.get', { assignmentId: old.assignment }],
    ['request.create', { kind: 'mark', subjectId: old.sbOld, before: '', after: 'x' }], ['schedule.changePair', { id: old.planned, note: 'x' }],
  ];
  for (const [action, data] of calls) {
    for (const who of ['teacher1', 'dean', 'admin']) {
      if (!can(rolesOf(s, who), action)) continue;
      assert.equal(s.call(action, data, s.t[who]).error?.code, 'past_year', `${action} ${who}`);
    }
  }
  // a file of a work of the past subject is not given to anyone
  const submissionId = s.attempt(old.assignment, 'a1');
  const file = s.store.insert('files', { assignmentId: old.assignment, submissionId, ownerId: s.a1, state: 'attached', name: 'a.pdf', kind: 'pdf', size: 1, stored: 'x.bin', at: '2026-03-05 10:00:00' }).id;
  for (const who of ['teacher1', 'dean', 'a1']) assert.equal(s.call('work.file', { fileId: file }, s.t[who]).error?.code, 'not_found', who);
  assert.equal(s.call('journal.get', { subjectId: 'sb_00000000' }, s.t.dean).error.code, 'not_found');
  assert.equal(s.call('journal.get', { subjectId: s.sb2 }, s.t.teacher1).error.code, 'forbidden');
});

test('the same subject may be added again; the year of a subject is set by the server alone', () => {
  const { s } = world();
  s.store.remove('subjects', s.sb1);
  const items = [{ groupId: s.g1, teacherId: s.ids.teacher1 }];
  const added = s.call('subjects.add', { disciplineId: s.ds1, items, year: 2025 }, s.t.dean);
  assert.equal(added.ok, true);
  assert.equal(added.data.rows[0].year, 2026);
  assert.equal(s.call('subjects.add', { disciplineId: s.ds1, items }, s.t.dean).error.fields[0].code, 'duplicate');

  const saved = s.call('dir.save', { table: 'subjects', row: { disciplineId: s.ds2, groupId: s.g1, teacherId: s.ids.teacher2, scheme: 'A', year: 2025 } }, s.t.dean);
  assert.equal(saved.ok, true);
  assert.equal(s.store.get('subjects', saved.data.row.id).year, 2026);
  assert.equal(s.call('dir.save', { table: 'subjects', row: { ...saved.data.row, year: 2025 } }, s.t.dean).ok, true);
  assert.equal(s.store.get('subjects', saved.data.row.id).year, 2026);

  s.store.remove('subjects', saved.data.row.id);
  const cells = [['Дисциплина', 'Группа', 'Преподаватель', 'год'], ['Анатомия', '01-1', 'teacher2', '2025']];
  const imported = s.call('import.apply', { table: 'subjects', cells }, s.t.dean);
  assert.equal(imported.data.inserted, 1, JSON.stringify(imported));
  assert.equal(s.store.list('subjects').find((x) => x.disciplineId === s.ds2 && x.groupId === s.g1).year, 2026);
});

test('the week template and the timetable of the current year do not see the past year', () => {
  const { s, old } = world();
  // the same Wednesday, pair 1, teacher as the hidden line: free
  const line = s.call('dir.save', { table: 'weekTemplate', row: { weekday: 3, slot: 1, subjectId: s.sb1, roomId: '' } }, s.t.dean);
  assert.equal(line.ok, true, JSON.stringify(line));
  const before = s.store.get('pairs', old.planned);
  assert.equal(s.call('schedule.generate', {}, s.t.dean).ok, true);
  assert.deepEqual(s.store.get('pairs', old.planned), before);
});

test('the student and the announcements do not see the past year', () => {
  const { s, old } = world();
  for (const action of ['student.grades', 'student.subjects', 'work.mine', 'schedule.mine']) {
    const answer = s.call(action, { from: '2026-12-02' }, s.t.a1);
    assert.equal(answer.ok, true, action);
    assert.deepEqual(leaks(answer, old), [], action);
  }
  s.store.update('subjects', s.sb1, { teacherId: s.ids.teacher3 });
  const note = s.call('announce.save', { title: 'Тема', text: 'Текст', audience: 'group', groupId: s.g1, until: '2026-09-20' }, s.t.teacher1);
  assert.equal(note.error?.code, 'forbidden');
});

test('a repeat course of a past year keeps the name of its subject for the student and on his card', () => {
  const { s, old } = world();
  s.repeatCard({ studentId: s.a1, subjectId: old.sbOld });
  assert.equal(s.call('student.grades', {}, s.t.a1).data.repeats[0].subjectName, 'Информатика');
  assert.equal(s.call('dir.person', { table: 'students', id: s.a1 }, s.t.dean).data.repeats[0].subjectName, 'Информатика');
});

test('requests of a past subject keep the names; nothing is applied to it', () => {
  const { s, old } = world();
  const id = s.request({ kind: 'mark', subjectId: old.sbOld, pairId: old.held, studentId: s.a1, unit: 1 });
  for (const [action, who] of [['request.queue', 'dean'], ['request.mine', 'teacher1']]) {
    const [row] = s.call(action, {}, s.t[who]).data.requests.filter((r) => r.id === id);
    assert.deepEqual([row.subjectName, row.groupName, row.pairDate], ['Информатика', '01-1', '2026-03-04'], action);
  }
  const marks = s.store.list('attendance');
  const requests = s.store.list('requests');
  assert.equal(s.call('request.decide', { requestId: id, step: 'dean', verdict: 'approve' }, s.t.dean).error?.code, 'past_half');
  assert.equal(s.call('request.withdraw', { requestId: id }, s.t.teacher1).error?.code, 'past_half');
  assert.deepEqual([s.store.list('requests'), s.store.list('attendance')], [requests, marks]);
});

test('deleting: blockers of every year count; the past subject and its template line stay', () => {
  const { s, old } = world();
  const teacher = s.store.insert('staff', { fullName: 'Прошлов Пётр', login: 'old', roles: 'teacher', active: true }).id;
  const group = s.store.insert('groups', { name: '09-1', course: 3 }).id;
  const discipline = s.store.insert('disciplines', { name: 'Химия' }).id;
  const room = s.store.insert('rooms', { name: '301' }).id;
  s.store.update('subjects', old.sbOld, { teacherId: teacher, groupId: group, disciplineId: discipline });
  s.store.update('weekTemplate', old.line, { roomId: room });
  for (const [table, id] of [['staff', teacher], ['groups', group], ['disciplines', discipline], ['rooms', room]]) {
    assert.equal(s.call('dir.remove', { table, id }, s.t.admin).error?.code, 'in_use', table);
  }
  assert.equal(s.call('dir.remove', { table: 'subjects', id: old.sbOld }, s.t.admin).error?.code, 'past_year');
  assert.equal(s.call('dir.remove', { table: 'weekTemplate', id: old.line }, s.t.admin).error?.code, 'past_year');
  const log = s.store.insert('changeLog', { at: '2026-05-30 12:00:00', actorId: teacher, entity: 'unit', field: 'self', subjectId: old.sbOld, studentId: s.a1 }).id;
  assert.equal(s.call('journal.log', {}, s.t.dean).data.rows.find((r) => r.id === log).subjectName, 'Информатика');
});

test('a subject added before the semester dates is seen before and after they are entered', () => {
  const s = setup();
  s.store.removeMany('settings', s.store.list('settings').map((r) => r.id));
  const room = s.call('subjects.add', { disciplineId: s.ds2, items: [{ groupId: s.g1, teacherId: s.ids.teacher2 }] }, s.t.dean);
  const id = room.data.rows[0].id;
  assert.equal(s.store.get('subjects', id).year, null);
  const listed = () => s.call('dir.list', { table: 'subjects' }, s.t.dean).data.rows.some((r) => r.id === id);
  assert.equal(listed(), true);
  s.store.insert('settings', { key: 'semesterStart', value: '2026-09-01' });
  assert.equal(listed(), true);
});

test('the first steps count the subjects and the template of the current year only', () => {
  const s = setup();
  s.pastYear();
  for (const table of ['weekTemplate', 'subjects']) {
    s.store.removeMany(table, s.store.list(table).filter((r) => (table === 'subjects' ? r.year !== 2025 : [s.sb1, s.sb2].includes(r.subjectId))).map((r) => r.id));
  }
  const steps = s.call('home.office', {}, s.t.dean).data.setup.steps;
  for (const key of ['subjects', 'template']) assert.equal(steps.find((x) => x.key === key).done, false, key);
});

test('journal.log is the only reading of the log: a teacher of a past subject only does not get its lines by asking', () => {
  const { s, old } = world();
  const answer = s.call('journal.log', { subjectId: old.sbOld }, s.t.teacher2);
  assert.equal(answer.error?.code, 'forbidden');
});

test('dir.save by the row id of a past subject answers past_year; nothing is written', () => {
  const { s, old } = world();
  const before = s.snapshot();
  const row = s.store.get('subjects', old.sbOld);
  assert.equal(s.call('dir.save', { table: 'subjects', row }, s.t.dean).error?.code, 'past_year');
  for (const id of [[old.sbOld], ` ${old.sbOld} `, 1]) assert.notEqual(s.call('dir.save', { table: 'subjects', row: { ...row, id } }, s.t.dean).error?.code, 'past_year', String(id));
  assert.deepEqual(s.snapshot(), before);
});

test('dir.remove of a current subject reads the subjects once and no sheet twice', () => {
  const { s } = world();
  const free = s.store.insert('subjects', { name: 'Анатомия', disciplineId: s.ds2, groupId: s.g1, teacherId: s.ids.teacher2, scheme: 'A' }).id;
  s.spy.reset();
  assert.equal(s.call('dir.remove', { table: 'subjects', id: free }, s.t.dean).ok, true);
  assert.equal(s.spy.lists.subjects, 1);
  assert.equal(s.spy.gets.subjects, undefined);
  for (const [table, n] of Object.entries(s.spy.lists)) assert.equal(n, 1, table);
});
