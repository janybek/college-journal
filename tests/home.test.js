import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETUP_STEPS, setupSteps, setupOf, pairPhase } from '../core/home.js';
import { readSettings } from '../core/settings.js';

const empty = { settings: readSettings([]), rooms: [], groups: [], staff: [{ roles: 'admin', active: true }], students: [], disciplines: [], subjects: [], syllabusLines: [], weekTemplate: [] };
const full = { settings: { ...readSettings([]), semesterStart: '2026-09-01', semesterEnd: '2026-12-20' },
  rooms: [{ id: 'r1' }], groups: [{ id: 'g1' }], staff: [{ roles: 'admin', active: true }, { roles: 'dean, teacher', active: true }, { roles: 'teacher', active: false }],
  students: [{ active: true }, { active: false }], disciplines: [{ id: 'd1' }, { id: 'd2' }], subjects: [{ id: 's1', disciplineId: 'd1' }],
  syllabusLines: [{ id: 'l1', kind: 'main', disciplineId: 'd1', responsibleId: 'st2', createdAt: '2026-09-01 10:00:00' }], weekTemplate: [{ id: 'w1' }] };
const find = (input, key) => setupSteps(input).find((s) => s.key === key);

test('an empty journal: nine steps, none done', () => {
  const steps = setupSteps(empty);
  assert.deepEqual(steps.map((s) => s.key), SETUP_STEPS);
  assert.deepEqual(steps.map((s) => s.done), Array(9).fill(false));
  assert.deepEqual(find(empty, 'responsible'), { key: 'responsible', done: false, n: 0, of: 0 });
  assert.equal(setupOf(steps).done, 0);
});

test('a filled journal: nothing left to set up', () => {
  assert.equal(setupOf(setupSteps(full)), null);
  assert.deepEqual(find(full, 'staff'), { key: 'staff', done: true, n: 1 });
  assert.deepEqual(find(full, 'settings'), { key: 'settings', done: true, start: '2026-09-01', end: '2026-12-20', semester: 1 });
});

test('responsible: missing or waiting for a choice means not done', () => {
  const noResp = { ...full, syllabusLines: [{ ...full.syllabusLines[0], responsibleId: '' }] };
  assert.deepEqual(find(noResp, 'responsible'), { key: 'responsible', done: false, n: 0, of: 1 });
  assert.equal(setupOf(setupSteps(noResp)).done, 8);
  const own = (id, teacherId) => ({ id, kind: 'own', disciplineId: 'd1', semester: 1, teacherId, createdAt: '2026-09-01 10:00:00' });
  const waiting = { ...full, syllabusLines: [full.syllabusLines[0], own('o1', 't1'), own('o2', 't2')] };
  assert.deepEqual(find(waiting, 'responsible'), { key: 'responsible', done: false, n: 0, of: 1 });
});

test('pairPhase', () => {
  const P = (status, startTime = '09:40') => ({ status, startTime });
  assert.deepEqual(['cancelled', 'closed', 'running', 'missed'].map((s) => pairPhase(P(s), '10:00')), [null, 'done', 'running', 'missed']);
  assert.deepEqual([pairPhase(P('planned'), '09:39'), pairPhase(P('planned'), '09:40'), pairPhase(P('planned'), '23:00')], ['ahead', 'late', 'late']);
});
