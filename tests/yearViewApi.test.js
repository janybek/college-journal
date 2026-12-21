// Every request sees the subjects of the current year only (task 2). Fictional people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { ACTIONS, can } from '../core/permissions.js';
import { ALL_YEARS, yearView } from '../backend/yearView.js';

const code = (r) => (r.ok ? 'ok' : r.error.code);
const ROLES = ['admin', 'dean', 'prorector', 'teacher1', 'a1'];
const ROLE_OF = { admin: 'admin', dean: 'dean', prorector: 'prorector', teacher1: 'teacher', a1: 'student' };
const TABLES = [undefined, 'subjects', 'weekTemplate', 'groups', 'students', 'staff', 'disciplines', 'rooms'];

// the rows of the last year in the snapshot: by their own ids
function pastRows(s, past) {
  const mine = new Set([past.subjectId, past.templateId, past.closedPair, past.plannedPair, past.assignmentId, past.closureId]);
  const out = {};
  for (const [table, rows] of Object.entries(s.snapshot())) {
    if (Array.isArray(rows)) out[table] = rows.filter((r) => mine.has(r.id) || mine.has(r.subjectId) || mine.has(r.pairId) || mine.has(r.assignmentId));
  }
  return out;
}

test('every action of the matrix: a subject of the last year is neither shown nor changed', () => {
  const s = setup();
  const past = s.pastYear();
  const ids = [past.subjectId, past.templateId, past.closedPair, past.plannedPair, past.assignmentId];
  const values = { subjectId: past.subjectId, pairId: past.closedPair, assignmentId: past.assignmentId, id: past.subjectId };
  s.at('2026-12-01');
  for (const action of ACTIONS.filter((a) => !ALL_YEARS.includes(a))) {
    for (const who of ROLES) {
      const table = TABLES.find((tb) => can([ROLE_OF[who]], action, tb));
      if (table === undefined && !can([ROLE_OF[who]], action, undefined)) continue;
      for (const [key, value] of [...Object.entries(values), ['id', past.plannedPair], ['pairId', past.plannedPair], ['id', past.templateId]]) {
        const was = pastRows(s, past);
        const r = s.call(action, { table, groupId: s.g1, unit: 1, planSemester: 1, [key]: value }, s.t[who]);
        const text = JSON.stringify(r);
        for (const id of ids) {
          if (r.ok) assert.equal(text.includes(id), false, `${action} ${who} ${key}: ${id} in ${text.slice(0, 200)}`);
        }
        assert.deepEqual(pastRows(s, past), was, `${action} ${who} ${key}`);
      }
    }
  }
});

test('by name: a subject of the last year answers past_year, a missing one not_found, someone else\'s current one forbidden', () => {
  const s = setup();
  const past = s.pastYear();
  s.at('2026-12-01');
  const calls = [
    ['journal.get', { subjectId: past.subjectId }],
    ['ledger.get', { subjectId: past.subjectId }],
    ['journal.savePair', { pairId: past.closedPair, items: [] }],
    ['ledger.closeUnit', { subjectId: past.subjectId, planSemester: 2, unit: 2 }],
    ['work.get', { assignmentId: past.assignmentId }],
    ['request.create', { kind: 'control', subjectId: past.subjectId, unit: 1, studentId: s.a1, before: '1', after: '2', reason: 'ошибка при вводе' }],
    ['schedule.changePair', { pairId: past.plannedPair, date: '2026-12-09', slot: 2 }],
  ];
  for (const who of ['teacher1', 'dean', 'admin']) {
    for (const [action, data] of calls) {
      if (!can([ROLE_OF[who]], action)) continue;
      assert.equal(code(s.call(action, data, s.t[who])), 'past_year', `${action} ${who}`);
    }
  }
  assert.equal(code(s.call('journal.get', { subjectId: 'sb_00000000' }, s.t.teacher1)), 'not_found');
  assert.equal(code(s.call('journal.get', { subjectId: s.sb2 }, s.t.teacher1)), 'forbidden');
});

test('subjects.add of the same discipline and group after the last year: ok in the current year, then duplicate', () => {
  const s = setup();
  s.pastYear();
  for (const id of s.store.list('pairs').filter((p) => p.subjectId === s.sb1).map((p) => p.id)) s.store.remove('pairs', id);
  s.store.remove('weekTemplate', s.store.list('weekTemplate').find((w) => w.subjectId === s.sb1).id);
  s.store.remove('subjects', s.sb1);
  s.at('2026-12-01');
  const add = () => s.call('subjects.add', { disciplineId: s.ds1, items: [{ teacherId: s.ids.teacher1, groupId: s.g1 }] }, s.t.dean);
  assert.equal(code(add()), 'ok');
  assert.deepEqual(s.store.list('subjects').filter((x) => x.groupId === s.g1 && x.disciplineId === s.ds1).map((x) => x.year).sort(), [2025, 2026]);
  const second = add();
  assert.equal(second.ok, false);
  assert.equal(JSON.stringify(second.error).includes('duplicate'), true);
});

test('the year is set by the server: dir.save and import.apply drop the year of the request', () => {
  const s = setup();
  s.at('2026-12-01');
  const g = s.store.insert('groups', { name: '05-1', course: 1 }).id;
  const ds = s.store.insert('disciplines', { name: 'Физика' }).id;
  const saved = s.call('dir.save', { table: 'subjects', row: { disciplineId: ds, groupId: g, teacherId: s.ids.teacher2, scheme: 'A', year: 2025, name: 'х' } }, s.t.dean);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(s.store.get('subjects', saved.data.row.id).year, 2026);
  const edited = s.call('dir.save', { table: 'subjects', row: { id: saved.data.row.id, teacherId: s.ids.teacher3, year: 2020 } }, s.t.dean);
  assert.equal(edited.ok, true, JSON.stringify(edited));
  assert.equal(s.store.get('subjects', saved.data.row.id).year, 2026);
  const wrapped = yearView(s.store);
  const row = wrapped.insert('subjects', { name: 'Химия', disciplineId: ds, groupId: g, teacherId: s.ids.teacher2, scheme: 'A', year: 1999 });
  assert.equal(row.year, 2026);
  assert.equal(wrapped.update('subjects', row.id, { year: 2001, scheme: 'A' }).year, 2026);
});

test('the week template: the same Wednesday slot 1 of the same teacher is free; schedule.generate leaves the pairs of the last year', () => {
  const s = setup();
  const past = s.pastYear();
  s.at('2026-12-01');
  const g = s.store.insert('groups', { name: '06-1', course: 1 }).id;
  const ds = s.store.insert('disciplines', { name: 'Физика' }).id;
  const sb = s.call('dir.save', { table: 'subjects', row: { disciplineId: ds, groupId: g, teacherId: s.ids.teacher1, scheme: 'A' } }, s.t.dean).data.row.id;
  const wt = s.call('dir.save', { table: 'weekTemplate', row: { weekday: 3, slot: 1, subjectId: sb, roomId: '' } }, s.t.dean);
  assert.equal(wt.ok, true, JSON.stringify(wt));
  const was = s.store.get('pairs', past.plannedPair);
  assert.equal(s.call('schedule.generate', {}, s.t.dean).ok, true);
  assert.deepEqual(s.store.get('pairs', past.plannedPair), was);
  assert.equal(s.store.list('pairs').filter((p) => p.subjectId === past.subjectId).length, 2);
});

test('a student, a schedule and an announcement do not see the last year', () => {
  const s = setup();
  const past = s.pastYear();
  s.at('2026-12-01');
  const grades = s.call('student.grades', {}, s.t.a1);
  assert.equal(grades.ok, true);
  assert.equal(grades.data.subjects.every((x) => x.subjectId !== past.subjectId), true);
  assert.equal(JSON.stringify(s.call('student.subjects', {}, s.t.a1)).includes(past.subjectId), false);
  assert.equal(JSON.stringify(s.call('work.mine', {}, s.t.a1)).includes(past.assignmentId), false);
  const mine = JSON.stringify(s.call('schedule.mine', {}, s.t.a1));
  assert.equal(mine.includes(past.plannedPair) || mine.includes(past.subjectId), false);
  // teacher2 led the group 07-1 only in the last year: its announcement is refused
  const old = s.store.insert('groups', { name: '07-1', course: 1 }).id;
  s.store.insert('subjects', { name: 'Информатика', disciplineId: s.ds1, groupId: old, teacherId: s.ids.teacher2, scheme: 'A', year: 2025 });
  const announce = s.call('announce.save', { audience: 'group', groupId: old, title: 'Собрание', text: 'В 15:00', expiresOn: '' }, s.t.teacher2);
  assert.equal(announce.ok, false);
});

test('removing: a group, a teacher, a discipline and a room of the last year only are in_use; the subject and its template row are past_year', () => {
  const s = setup();
  const past = s.pastYear();
  const g = s.store.insert('groups', { name: '08-1', course: 1 }).id;
  const ds = s.store.insert('disciplines', { name: 'Физика' }).id;
  const room = s.store.insert('rooms', { name: '301' }).id;
  const staff = s.store.insert('staff', { fullName: 'Прежняя Преподаватель', login: 'oldt', passwordHash: 'x', roles: 'teacher', lang: 'ky', mustChangePassword: false, active: true }).id;
  const old = s.store.insert('subjects', { name: 'Физика', disciplineId: ds, groupId: g, teacherId: staff, scheme: 'A', year: 2025 }).id;
  s.store.insert('weekTemplate', { weekday: 4, slot: 2, subjectId: old, roomId: room });
  s.at('2026-12-01');
  for (const [table, id] of [['groups', g], ['staff', staff], ['disciplines', ds], ['rooms', room]]) {
    assert.equal(code(s.call('dir.remove', { table, id }, s.t.admin)), 'in_use', table);
  }
  assert.equal(code(s.call('dir.remove', { table: 'subjects', id: past.subjectId }, s.t.admin)), 'past_year');
  assert.equal(code(s.call('dir.remove', { table: 'weekTemplate', id: past.templateId }, s.t.dean)), 'past_year');
  assert.equal(s.store.get('subjects', past.subjectId) !== null, true);
});

test('journal.log of the deanery shows the subject name of the last year', () => {
  const s = setup();
  const past = s.pastYear();
  s.store.insert('changeLog', {
    at: '2026-03-04 09:00:00', actorId: s.ids.teacher1, subjectId: past.subjectId, pairId: past.closedPair, assignmentId: '', studentId: s.a1, entity: 'mark', field: 'status',
    unit: null, before: 'absent', after: 'present', reason: 'ошибка при вводе', late: true, requestId: '',
  });
  s.at('2026-12-01');
  const log = s.call('journal.log', {}, s.t.dean);
  assert.equal(log.ok, true, JSON.stringify(log));
  assert.equal(JSON.stringify(log.data).includes('Информатика'), true);
});

test('Review Focus 1: no dates yet, the subject has no year and stays visible; a row without a year stays visible once the dates are set', () => {
  const s = setup();
  s.store.remove('settings', s.store.list('settings').find((r) => r.key === 'semesterStart').id);
  s.store.remove('settings', s.store.list('settings').find((r) => r.key === 'semesterEnd').id);
  s.at('2026-12-01');
  const g = s.store.insert('groups', { name: '09-1', course: 1 }).id;
  const ds = s.store.insert('disciplines', { name: 'Физика' }).id;
  const add = s.call('subjects.add', { disciplineId: ds, items: [{ teacherId: s.ids.teacher2, groupId: g }] }, s.t.dean);
  assert.equal(add.ok, true, JSON.stringify(add));
  const row = s.store.list('subjects').find((x) => x.groupId === g);
  assert.equal(row.year, null);
  assert.equal(yearView(s.store).list('subjects').some((x) => x.id === row.id), true);
  s.store.insert('settings', { key: 'semesterStart', value: '2026-09-01' });
  s.store.insert('settings', { key: 'semesterEnd', value: '2026-12-20' });
  assert.equal(yearView(s.store).list('subjects').some((x) => x.id === row.id), true);
  assert.equal(yearView(s.store).year(), 2026);
});

test('home.office: with only subjects of the last year the steps Subjects and Week template are not done', () => {
  const s = setup();
  s.pastYear();
  for (const id of s.store.list('pairs').filter((p) => p.subjectId === s.sb1 || p.subjectId === s.sb2).map((p) => p.id)) s.store.remove('pairs', id);
  for (const w of s.store.list('weekTemplate').filter((x) => x.subjectId === s.sb1 || x.subjectId === s.sb2)) s.store.remove('weekTemplate', w.id);
  s.store.update('subjects', s.sb1, { year: 2025 });
  s.store.update('subjects', s.sb2, { year: 2025 });
  s.at('2026-12-01');
  const steps = s.call('home.office', {}, s.t.admin).data.setup.steps;
  assert.deepEqual(steps.filter((x) => ['subjects', 'template'].includes(x.key)).map((x) => [x.key, x.done]), [['subjects', false], ['template', false]]);
});

test('the wrapper reads settings and subjects once; no read of settings when no subject has a year; a write drops the memory', () => {
  const s = setup();
  const counts = {};
  s.store.updateMany('subjects', s.store.list('subjects').map((x) => ({ id: x.id, patch: { year: null } })));      // before the dates the subjects have no year
  const counting = { ...s.store, list: (name) => { counts[name] = (counts[name] || 0) + 1; return s.store.list(name); } };
  const view = yearView(counting);
  view.list('subjects'); view.list('pairs'); view.list('weekTemplate'); view.every('assignments'); view.list('subjects');
  assert.deepEqual([counts.subjects, counts.settings ?? 0, counts.pairs, counts.weekTemplate, counts.assignments], [1, 0, 1, 1, 1]);
  s.pastYear();
  const again = yearView(counting);
  again.list('subjects'); again.list('subjects'); again.year(); again.list('pairs');
  assert.deepEqual([counts.subjects, counts.settings], [2, 1]);
  again.update('subjects', s.sb1, { scheme: 'A' });
  again.list('subjects');
  assert.equal(counts.subjects, 2);
  assert.equal(again.list('subjects').every((x) => x.year !== 2025), true);
  assert.equal(again.every('subjects').some((x) => x.year === 2025), true);
});
