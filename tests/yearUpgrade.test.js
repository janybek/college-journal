// The upgrade of the base at the start: the years of the subjects and the saved results of the sheets closed before. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';
import { createSqliteStore, ensureTables, openDatabase } from '../backend/store/sqliteStore.js';

const sqlite = (schema, platform) => {
  const db = openDatabase(':memory:');
  ensureTables(schema, db);
  return createSqliteStore(schema, platform, db);
};
const STORES = [['memory', undefined], ['sqlite', sqlite]];
const rowsOf = (s) => s.store.list('finalResults');
const rowOf = (s, key) => rowsOf(s).find((r) => r.studentId === s.ids[key]);
const NOTHING = { subjects: 0, finals: 0, refreshed: 0, repeats: 0, skipped: 0 };
const fixture = (makeStore) => {
  const s = setup(makeStore ? { makeStore } : {});
  s.at('2026-12-16');
  s.allUnits();
  s.examHead();
  s.examRow(s.ids.a1, { score: 35 });
  s.examRow(s.ids.a2, { score: 20 });
  s.closeFinalRaw();
  s.at('2026-12-16', '13:00');       // the helpers above move the clock back
  return s;
};
// closed by this version: the rows are saved by the closing itself
const closedHere = (before = () => {}) => {
  const s = setup();
  s.at('2026-10-01');
  before(s);
  s.allUnits();
  s.examHead();
  s.examRow(s.ids.a1, { score: 35 });
  s.examRow(s.ids.a2, { score: 20 });
  s.at('2026-12-16');
  assert.equal(s.call('ledger.closeFinal', { subjectId: s.sb1 }, s.t.teacher1).ok, true);
  for (const subject of s.store.list('subjects')) s.store.update('subjects', subject.id, { year: 2026 });       // as after the start of the server
  s.at('2026-12-17');
  return s;
};
const apply = (s, data) => {
  const made = s.call('request.create', { subjectId: s.sb1, reason: 'ошибка при вводе', ...data }, s.t.teacher1);
  const id = made.data.request.id;
  s.call('request.decide', { requestId: id, step: 'dean', verdict: 'approve' }, s.t.dean);
  assert.equal(s.call('request.decide', { requestId: id, step: 'prorector', verdict: 'approve' }, s.t.prorector).data.request.status, 'applied');
};
// the upgrade run through a store that records every write: none, and the rows byte for byte
const restartMovesNothing = (s) => {
  const before = JSON.stringify(rowsOf(s));
  const log = [];
  const spy = {};
  for (const method of Object.keys(s.store)) {
    spy[method] = method === 'transaction' ? s.store[method] : (...args) => {
      if (/^(insert|update|remove)/.test(method)) log.push(`${method}:${args[0]}`);
      return s.store[method](...args);
    };
  }
  assert.deepEqual(applyYearUpgrade(spy, s.platform), NOTHING);
  assert.deepEqual(log, []);
  assert.equal(JSON.stringify(rowsOf(s)), before);
};

// settings.save stamps the year: the base of the version before the year of the subjects has none
const noYears = (s) => { for (const x of s.store.list('subjects')) s.store.update('subjects', x.id, { year: null }); };

for (const [name, makeStore] of STORES) {
  test(`${name}: the sheets closed before get rows with the numbers of the ledger; the second run writes nothing`, () => {
    const s = fixture(makeStore);
    const fresh = s.store.insert('students', { fullName: 'Вымышленный Новичок', groupId: s.g1, cardNo: 'N1', passwordHash: 'x', lang: 'ky', active: true }).id;
    noYears(s);
    assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, subjects: 2, finals: 3 });
    assert.deepEqual(s.store.list('subjects').map((x) => x.year), [2026, 2026]);
    assert.equal(rowsOf(s).some((r) => r.studentId === fresh), false);
    const sheet = s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students;
    for (const key of ['a1', 'a2', 'a3']) {
      const x = sheet.find((y) => y.id === s.ids[key]);
      const row = rowOf(s, key);
      assert.deepEqual([row.semester, row.admitted, row.status, row.exam, row.total, row.word, row.year, row.half],
        [x.semester, x.admitted, x.status, x.exam, x.total, x.word ?? '', 2026, 1], key);
    }
    const log = [];
    const spy = {};
    for (const method of Object.keys(s.store)) {
      spy[method] = method === 'transaction' ? s.store[method] : (...args) => {
        if (/^(insert|update|remove)/.test(method)) log.push(`${method}:${args[0]}`);
        return s.store[method](...args);
      };
    }
    assert.deepEqual(applyYearUpgrade(spy, s.platform), NOTHING);
    assert.deepEqual(log, []);
  });

  test(`${name}: an attempt and an applied request written after the saving are both taken by one run`, () => {
    const s = fixture(makeStore);
    applyYearUpgrade(s.store, s.platform);
    const a1 = JSON.stringify(rowOf(s, 'a1'));
    s.at('2026-12-18');
    s.examRow(s.ids.a2, { no: 2, date: '2026-12-18', score: 30, updatedAt: '2026-12-18 09:00:00' });
    s.store.update('unitResults', s.store.list('unitResults').find((r) => r.studentId === s.a2 && r.unit === 1).id, { control: 40 });
    s.request({ status: 'applied', closedAt: '2026-12-18 09:00:00', studentId: s.a2, kind: 'control', unit: 1, after: '40' });
    assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, refreshed: 1 });
    const a2 = rowOf(s, 'a2');
    assert.deepEqual([JSON.parse(a2.units)[0].control, a2.semester, a2.exam, a2.total], [40, 43, 30, 73]);
    assert.equal(JSON.stringify(rowOf(s, 'a1')), a1);
    assert.deepEqual(applyYearUpgrade(s.store, s.platform), NOTHING);
  });
}

test('a half that is ahead of the current one was closed a year ago', () => {
  const s = fixture();
  for (const c of s.store.list('closures')) s.store.update('closures', c.id, { planSemester: 2 });
  s.examRow(s.ids.a1, { planSemester: 2 });
  applyYearUpgrade(s.store, s.platform);
  assert.deepEqual([rowOf(s, 'a1').year, rowOf(s, 'a1').half], [2025, 2]);
});

test('a reopened final sheet gets nothing; a closing without traces gets the rules only', () => {
  const s = setup();
  s.at('2026-12-16');
  s.closeUnit(0, { reopenedAt: '2026-12-16 13:00:00', reopenedBy: s.ids.admin });
  const empty = s.store.insert('closures', { subjectId: s.sb2, planSemester: 1, unit: 0, closedBy: s.ids.teacher2, closedAt: '2026-12-16 12:00:00', reopenedBy: '', reopenedAt: '' });
  s.store.removeMany('attendance', s.store.list('attendance').map((r) => r.id));
  noYears(s);
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, subjects: 2 });
  assert.notEqual(s.store.get('closures', empty.id).rules, '');
  assert.deepEqual([rowsOf(s), applyYearUpgrade(s.store, s.platform)], [[], NOTHING]);
});

test('a restart after a request applied by this version moves nothing, though the data of today count differently', () => {
  const s = closedHere((x) => x.store.update('pairs', x.p0901, { topicId: '' }));
  apply(s, { kind: 'mark', studentId: s.a2, pairId: s.p0908, before: 'late|0|5', after: 'present|0|9' });
  assert.equal(s.switchSemester().ok, true);
  s.at('2027-01-12');
  restartMovesNothing(s);
});

test('a restart after a retake moves nothing', () => {
  const s = closedHere();
  assert.equal(s.call('ledger.addAttempt', { subjectId: s.sb1, studentId: s.a2, date: '2026-12-17', outcome: 'score', score: 30, commission: '' }, s.t.teacher1).ok, true);
  restartMovesNothing(s);
});

test('a request that changes no field of the row still stamps it: the restart writes nothing', () => {
  // the mark of a pair without a topic changes no saved number
  const s = closedHere((x) => x.store.update('pairs', x.p0901, { topicId: '' }));
  const before = rowOf(s, 'a2');
  apply(s, { kind: 'mark', studentId: s.a2, pairId: s.p0901, before: 'absent|0|', after: 'present|0|' });
  const after = rowOf(s, 'a2');
  assert.deepEqual(after, { ...before, savedAt: after.savedAt });
  assert.notEqual(after.savedAt, before.savedAt);
  restartMovesNothing(s);
});

// an earlier version in the spring files the request for an autumn work under the spring half
test('a request for a work is matched by the half of its assignment', () => {
  const s = closedHere((x) => {
    x.ids.work = x.task({ unit: 2, maxPoints: 10, dueAt: '2026-09-30 23:59:00' });
    for (const [key, points] of [['a1', 7], ['a2', 9], ['a3', 7]]) x.attempt(x.ids.work, key, { status: 'checked', points });
  });
  assert.equal(s.switchSemester().ok, true);
  s.at('2027-01-12');
  s.store.update('submissions', s.store.list('submissions').find((r) => r.studentId === s.a2).id, { points: 1 });
  s.request({ kind: 'work', planSemester: 2, unit: 2, assignmentId: s.ids.work, status: 'applied', closedAt: '2027-01-12 09:00:00' });
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, refreshed: 1 });
  assert.equal(JSON.parse(rowOf(s, 'a2').units)[1].self, 2);
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), NOTHING);
});

test('what cannot reach a saved row is counted, not written: a student the journal no longer lists, a unit not on the sheet', () => {
  const s = setup();
  s.at('2026-12-16');
  s.allUnits();
  s.examHead();
  // the only trace of this student is a work: after a move the journal of the half does not list him
  const work = s.task({ unit: 2, maxPoints: 10 });
  s.ids.lone = s.store.insert('students', { fullName: 'Вымышленный Переведённый', groupId: s.g1, cardNo: 'N2', passwordHash: 'x', lang: 'ky', active: true }).id;
  s.attempt(work, 'lone', { status: 'checked', points: 5 });
  s.closeFinalRaw();
  applyYearUpgrade(s.store, s.platform);
  s.store.update('students', s.ids.lone, { groupId: s.g2 });
  s.at('2026-12-18');
  s.examRow(s.ids.lone, { date: '2026-12-18', score: 30, updatedAt: '2026-12-18 09:00:00' });
  s.request({ kind: 'work', unit: 2, assignmentId: work, studentId: s.ids.lone, status: 'applied', closedAt: '2026-12-18 09:00:00' });
  const before = JSON.stringify(rowsOf(s));
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, skipped: 1 });
  assert.equal(JSON.stringify(rowsOf(s)), before);

  s.request({ status: 'applied', closedAt: '2026-12-18 09:00:00', studentId: s.a1, kind: 'control', unit: 9 });
  assert.equal(applyYearUpgrade(s.store, s.platform).skipped, 2);
});

test('a repeat card closed by an earlier version gets its saved result once', () => {
  const s = closedHere();
  const closed = { status: 'failed', works: 45, closedBy: s.ids.dean, closedAt: '2026-12-25 10:00:00' };
  const id = s.repeatCard(closed);
  s.repeatTry(id, { score: 10 });
  const open = s.repeatCard({ studentId: s.ids.a3 });
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, repeats: 1 });
  const card = s.store.get('repeats', id);
  assert.deepEqual([card.finalSemester, card.finalStatus, card.finalExam, card.finalTotal, card.finalWord, card.finalAt], [45, 'done', 10, 55, 'fail', closed.closedAt]);
  assert.equal(s.store.get('repeats', open).finalAt || '', '');
  s.store.insert('settings', { key: 'scoreFair', value: 50 });
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), NOTHING);
  assert.equal(s.store.get('repeats', id).finalWord, 'fail');
});
