import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { readOnce } from '../backend/readOnce.js';
import { UNFILLED_SHEETS } from '../backend/unfilledData.js';
import { handleRequest } from '../backend/api.js';
import { createMemoryStore } from '../backend/store/memoryStore.js';
import { createNodePlatform } from '../backend/platform/nodePlatform.js';
import { createMemoryFiles } from './fakes/memoryFiles.js';
import { SCHEMA } from '../core/schema.js';
import { seed, seedAdmin, DEV_PASSWORD } from '../dev/seed.js';

test('home.office: the first steps of the journal and their disappearance', () => {
  const s = setup();
  const { call, t, store } = s;
  const o = call('home.office', {}, t.admin).data;
  assert.deepEqual(Object.keys(o).sort(), ['pairs', 'requests', 'setup', 'syllabi', 'time', 'today', 'unfilled']);
  assert.deepEqual(o.setup.steps.map((x) => [x.key, x.done, x.n ?? null]), [['settings', true, null], ['rooms', false, 0], ['groups', true, 2],
    ['staff', true, 4], ['students', true, 4], ['disciplines', true, 2], ['subjects', true, 2], ['responsible', false, 1], ['template', true, 2]]);
  store.insert('rooms', { name: '101' });
  for (const id of [s.ds1, s.ds2]) call('syllabus.assign', { disciplineId: id, teacherId: s.ids.teacher1, dueDate: '2026-09-20' }, t.dean);
  assert.equal(call('home.office', {}, t.dean).data.setup, null);
  assert.equal(call('home.office', {}, t.prorector).data.setup, null);
});

test('home.office: the numbers are those of the screens', () => {
  const s = setup();
  const { call, t } = s;
  s.at('2026-09-30');
  s.request();
  s.request({ kind: 'current', unit: 2, studentId: s.ids.a1 });
  s.request({ studentId: s.ids.a3 });
  for (const who of ['dean', 'prorector']) {
    const o = call('home.office', {}, t[who]).data;
    const q = call('request.queue', {}, t[who]).data;
    assert.equal(o.requests.waiting, q.waiting);
    assert.deepEqual(o.requests.first, q.requests.filter((r) => r.can.decide).slice(0, 2).map((r) => ({ kind: r.kind, studentName: r.studentName })));
  }

  call('syllabus.assign', { disciplineId: s.ds2, teacherId: s.ids.teacher2, dueDate: '2026-10-05' }, t.dean);
  const board = call('docs.syllabi', {}, t.dean).data;
  const o = call('home.office', {}, t.dean).data;
  assert.deepEqual(o.syllabi.development, board.development.filter((r) => r.dueDate !== '').map((r) => ({ disciplineId: r.disciplineId, disciplineName: r.disciplineName, dueDate: r.dueDate })));
  assert.deepEqual(o.syllabi.review, board.review.map((r) => ({ disciplineId: r.disciplineId, disciplineName: r.disciplineName, reviewDue: r.reviewDue })));
  assert.ok(o.syllabi.development.length > 0);

  const un = o.unfilled;
  assert.ok(un.length > 0);
  for (const x of un) assert.equal(x.pairs + x.units, call('dir.person', { table: 'staff', id: x.staffId }, t.dean).data.teacher.unfilled);
  for (const p of s.store.list('staff')) {
    const card = call('dir.person', { table: 'staff', id: p.id }, t.dean).data.teacher;
    if (card && card.unfilled > 0) assert.ok(un.some((x) => x.staffId === p.id), p.fullName);
  }
  const sums = un.map((x) => x.pairs + x.units);
  assert.deepEqual(sums, [...sums].sort((a, b) => b - a));
});

test('home.office: the pairs of today and their phase', () => {
  const s = setup();
  const { call, t } = s;
  s.at('2026-09-15', '07:00');
  const day = () => call('schedule.list', { from: '2026-09-15', to: '2026-09-15' }, t.dean).data.pairs.filter((p) => p.status !== 'cancelled');
  const o = call('home.office', {}, t.dean).data;
  assert.equal(o.today, '2026-09-15');
  assert.deepEqual(o.pairs.map((p) => p.id).sort(), day().map((p) => p.id).sort());
  assert.equal(o.pairs[0].phase, 'ahead');
  assert.deepEqual(Object.keys(o.pairs[0]).sort(), ['groupName', 'id', 'phase', 'startTime', 'subjectId', 'subjectName']);
  s.at('2026-09-15', '10:00');
  assert.equal(call('home.office', {}, t.dean).data.pairs[0].phase, 'late');
  s.running(s.p0915, '2026-09-15 08:05:00');
  assert.equal(call('home.office', {}, t.dean).data.pairs[0].phase, 'running');
});

test('home.office: rights', () => {
  const s = setup();
  const { call, t } = s;
  for (const who of ['a1', 'teacher1']) assert.equal(call('home.office', {}, t[who]).error.code, 'forbidden');
  assert.equal(call('home.office', {}).error.code, 'unauthorized');
  for (const who of ['dean', 'prorector', 'admin']) assert.equal(call('home.office', {}, t[who]).ok, true);
  const base = JSON.stringify(call('home.office', {}, t.admin).data);
  for (const data of [{ table: '__proto__' }, { table: ['x'] }, { id: 5 }]) assert.equal(JSON.stringify(call('home.office', data, t.admin).data), base);
  const p = call('home.office', {}, t.prorector).data;
  assert.equal(p.setup, null);
  for (const k of ['requests', 'syllabi', 'unfilled', 'pairs']) assert.notEqual(p[k], null, k);
});

test('home.office writes nothing and reads every sheet once', () => {
  const s = setup();
  const { call, t, store } = s;
  s.running(s.p0922, '2026-09-22 08:05:00');
  s.at('2026-09-22', '09:00');
  const sheets = [...UNFILLED_SHEETS, 'requests', 'syllabusLines', 'disciplines', 'staff'];
  const copy = () => JSON.parse(JSON.stringify(sheets.map((n) => store.list(n))));
  const before = [s.snapshot(), copy()];
  s.spy.reset();
  assert.equal(call('home.office', {}, t.dean).ok, true);
  assert.deepEqual(s.spy.writes, {});
  for (const [name, n] of Object.entries(s.spy.lists)) assert.equal(n, 1, name);
  assert.deepEqual([s.snapshot(), copy()], before);
});

test('readOnce', () => {
  const s = setup();
  let n = 0;
  const r = readOnce({ list: (name) => { n += 1; return s.store.list(name); }, get: s.store.get, insert: s.store.insert });
  assert.throws(() => r.insert('groups', { name: 'x' }), /read-only/);
  r.list('groups').pop();
  assert.equal(r.list('groups').length, 2);
  assert.equal(n, 1);
});

test('home.office: no private fields in the answer', () => {
  const s = setup();
  const text = JSON.stringify(s.call('home.office', {}, s.t.admin).data);
  for (const k of ['passwordHash', 'mustChangePassword', 'lang', 'login']) assert.equal(text.includes(k), false, k);
});

function standCall(fill) {
  const platform = createNodePlatform({ now: () => Date.UTC(2026, 10, 20, 6) });
  const store = createMemoryStore(SCHEMA, platform);
  fill(store, platform);
  const ctx = { store, platform, files: createMemoryFiles(), log: () => {} };
  const call = (action, data, token) => handleRequest(JSON.stringify({ action, data, token }), ctx);
  const token = call('auth.login', { login: 'admin', password: DEV_PASSWORD }).data.token;
  return (action) => call(action, {}, token);
}

test('home.office: an empty journal with one admin', () => {
  const r = standCall((store, platform) => seedAdmin(store, platform))('home.office');
  assert.equal(r.ok, true);
  assert.equal(r.data.setup.done, 0);
  assert.equal(r.data.requests.waiting, 0);
  assert.deepEqual(r.data.syllabi, { development: [], review: [] });
  assert.deepEqual(r.data.unfilled, []);
  assert.deepEqual(r.data.pairs, []);
});

test('home.office: fast on the seed of the stand', () => {
  const call = standCall((store, platform) => seed(store, platform, createMemoryFiles(), { progress: true }));
  const from = Date.now();
  const r = call('home.office');
  assert.equal(r.ok, true);
  assert.ok(Date.now() - from < 1000);
});
