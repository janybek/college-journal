import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { UNFILLED_SHEETS } from '../backend/unfilledData.js';

test('home.teacher: the numbers are those of the screens', () => {
  const s = setup();
  const { call, t } = s;
  const task = s.task();
  s.attempt(task, 'a1');
  s.attempt(task, 'a2');
  const o = call('home.teacher', {}, t.teacher1).data;
  assert.deepEqual(Object.keys(o).sort(), ['syllabi', 'time', 'toCheck', 'today', 'unfilled']);
  const row = call('work.overview', {}, t.teacher1).data.subjects.find((x) => x.subjectId === s.sb1);
  assert.equal(row.toCheck, 2);
  assert.deepEqual(o.toCheck, [{ subjectId: s.sb1, name: row.name, groupName: row.groupName, toCheck: 2 }]);
  assert.deepEqual(call('home.teacher', {}, t.teacher2).data.toCheck, []);

  s.at('2026-09-30');
  for (const who of ['teacher1', 'teacher2']) {
    const u = call('home.teacher', {}, t[who]).data.unfilled;
    const card = call('dir.person', { table: 'staff', id: s.ids[who] }, t.admin).data.teacher;
    assert.deepEqual(u.pairs, card.unfilledPairs, who);
    assert.deepEqual(u.units, card.unfilledUnits, who);
  }

  call('syllabus.assign', { disciplineId: s.ds2, teacherId: s.ids.teacher2, dueDate: '2026-09-20' }, t.dean);
  const board = call('docs.syllabi', {}, t.dean).data.development.find((r) => r.disciplineId === s.ds2);
  assert.deepEqual(call('home.teacher', {}, t.teacher2).data.syllabi, [{ disciplineId: s.ds2, disciplineName: 'Анатомия', dueDate: '2026-09-20', state: board.state }]);
  assert.equal(call('home.teacher', {}, t.teacher1).data.syllabi.some((r) => r.disciplineId === s.ds2), false);
});

test('home.teacher: only the own', () => {
  const s = setup();
  const { call, t } = s;
  s.attempt(s.task({ subjectId: s.sb2, createdBy: s.ids.teacher2 }), 'a3');
  s.at('2026-09-30');
  call('syllabus.assign', { disciplineId: s.ds2, teacherId: s.ids.teacher2, dueDate: '2026-09-20' }, t.dean);
  const text = JSON.stringify(call('home.teacher', {}, t.teacher1).data);
  assert.equal(text.includes('Анатомия'), false);
  assert.equal(text.includes(s.sb2), false);
  const d = call('home.teacher', {}, t.dean).data;
  assert.deepEqual(d.toCheck, []);
  assert.deepEqual(d.unfilled, { pairs: [], units: [] });
  assert.deepEqual(d.syllabi, []);
});

test('home.teacher: rights', () => {
  const s = setup();
  const { call, t } = s;
  for (const who of ['a1', 'admin', 'prorector']) assert.equal(call('home.teacher', {}, t[who]).error.code, 'forbidden', who);
  assert.equal(call('home.teacher', {}).error.code, 'unauthorized');
  for (const who of ['teacher1', 'teacher2', 'teacher3', 'dean']) assert.equal(call('home.teacher', {}, t[who]).ok, true, who);
  const base = JSON.stringify(call('home.teacher', {}, t.teacher1).data);
  for (const data of [{ table: '__proto__' }, { table: ['x'] }, { id: 5 }]) assert.equal(JSON.stringify(call('home.teacher', data, t.teacher1).data), base);
});

test('home.teacher writes nothing and reads every sheet once', () => {
  const s = setup();
  const { call, t, store } = s;
  s.attempt(s.task(), 'a1');
  s.at('2026-09-30');
  const sheets = [...UNFILLED_SHEETS, 'staff', 'disciplines', 'units', 'files'];
  const copy = () => JSON.parse(JSON.stringify(sheets.map((n) => store.list(n))));
  const before = [s.snapshot(), copy()];
  s.spy.reset();
  assert.equal(call('home.teacher', {}, t.teacher1).ok, true);
  assert.deepEqual(s.spy.writes, {});
  for (const [name, n] of Object.entries(s.spy.lists)) assert.equal(n, 1, name);
  assert.deepEqual([s.snapshot(), copy()], before);
});

test('home.teacher: nothing to show', () => {
  const s = setup();
  const o = s.call('home.teacher', {}, s.t.teacher3).data;
  assert.deepEqual({ toCheck: o.toCheck, unfilled: o.unfilled, syllabi: o.syllabi }, { toCheck: [], unfilled: { pairs: [], units: [] }, syllabi: [] });
  assert.equal(typeof o.today, 'string');
  assert.equal(typeof o.time, 'string');
});
