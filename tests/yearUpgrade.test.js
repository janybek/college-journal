import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './journalSetup.js';
import { SCHEMA, tableNames } from '../core/schema.js';
import { applyYearUpgrade } from '../backend/yearUpgrade.js';
import { ensureTables, createSqliteStore, openDatabase } from '../backend/store/sqliteStore.js';

// The upgrade of the base at the start for the academic year. Fictional people only.
const rowsOf = (s) => s.store.list('finalResults');
const rowOf = (s, key) => rowsOf(s).find((r) => r.studentId === s.ids[key]);
const live = (s, key) => s.call('ledger.get', { subjectId: s.sb1 }, s.t.dean).data.ledger.students.find((x) => x.id === s.ids[key]);
const raw = () => {
  const s = setup();
  s.store.updateMany('subjects', s.store.list('subjects').map((x) => ({ id: x.id, patch: { year: null } })));      // as a base before the year: the upgrade gives it
  s.allUnits();
  s.examHead();
  s.examRow(s.a1, { score: 35 });
  s.examRow(s.a2, { score: 20 });
  s.closeFinalRaw();
  s.at('2026-12-21');
  return s;
};

test('a sheet closed before the saved results: the upgrade writes the rules and the rows with the numbers of the ledger', () => {
  const s = raw();
  s.store.insert('students', { fullName: 'Без Следов', groupId: s.g1, cardNo: 'Z9', passwordHash: 'x', lang: 'ky', mustChangePassword: false, active: true });
  const done = applyYearUpgrade(s.store, s.platform);
  assert.deepEqual(done, { subjects: 2, finals: 3, refreshed: 0, repeats: 0 });
  assert.ok(s.store.list('closures').find((c) => c.unit === 0).rules.startsWith('{'));
  assert.equal(rowsOf(s).length, 3);                                       // the active student without a trace has no row
  for (const key of ['a1', 'a2', 'a3']) {
    const l = live(s, key);
    const r = rowOf(s, key);
    assert.deepEqual([r.semester, r.exam, r.total, r.status, r.admitted, r.word, r.year, r.half, r.left], [l.semester, l.exam, l.total, l.status, l.admitted, l.word ?? '', 2026, 1, false], key);
  }
  assert.deepEqual(s.store.list('subjects').map((x) => x.year), [2026, 2026]);
  assert.deepEqual(rowOf(s, 'a1').examDate, '2026-12-15');
});

test('a sheet of the second half closed in autumn belongs to the year before; rules are written even without a row', () => {
  const s = setup();
  s.store.insert('unitResults', { subjectId: s.sb1, studentId: s.a1, planSemester: 2, unit: 1, control: 30, self: 10, currentManual: 20, updatedBy: s.ids.teacher1, updatedAt: '2026-10-01 10:00:00' });
  s.closeUnit(1, { planSemester: 2 });
  s.store.insert('closures', { subjectId: s.sb2, planSemester: 1, unit: 0, closedBy: s.ids.teacher2, closedAt: '2026-12-16 12:00:00', reopenedBy: '', reopenedAt: '' });
  s.closeUnit(0, { planSemester: 2 });
  s.at('2026-12-21');
  const done = applyYearUpgrade(s.store, s.platform);
  assert.equal(done.finals, 1);
  const row = rowsOf(s)[0];
  assert.deepEqual([row.studentId, row.year, row.half, row.planSemester, row.subjectId], [s.a1, 2025, 2, 2, s.sb1]);
  assert.ok(s.store.list('closures').every((c) => c.unit !== 0 || c.rules !== ''));
});

test('a retake and an applied request written after the row was saved: one upgrade mends both rows; the second changes nothing', () => {
  const s = setup();
  s.failed();
  s.at('2027-01-20');
  s.store.insert('examAttempts', { subjectId: s.sb1, planSemester: 1, studentId: s.a2, no: 2, date: '2027-01-15', outcome: 'score', score: 30, commission: '', updatedBy: s.ids.teacher1, updatedAt: '2027-01-15 12:00:00' });
  const control = s.store.list('unitResults').find((r) => r.studentId === s.a1 && r.unit === 1);
  s.store.update('unitResults', control.id, { control: 20, updatedAt: '2027-01-16 10:00:00' });
  s.request({ kind: 'control', studentId: s.a1, unit: 1, before: '30', after: '20', status: 'applied', closedAt: '2027-01-16 12:00:00' });
  const done = applyYearUpgrade(s.store, s.platform);
  assert.deepEqual([done.finals, done.refreshed], [0, 2]);
  assert.deepEqual([rowOf(s, 'a2').exam, rowOf(s, 'a2').total, rowOf(s, 'a2').word], [30, 68, 'fair']);
  assert.equal(JSON.parse(rowOf(s, 'a1').units)[0].control, 20);
  assert.deepEqual([rowOf(s, 'a1').semester, rowOf(s, 'a1').total], [44, 79]);          // unit 1: 84 -> 74, (74 + 71) * 0.3
  const mid = s.snapshot();
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { subjects: 0, finals: 0, refreshed: 0, repeats: 0 });
  assert.deepEqual(s.snapshot(), mid);
});

test('the same on SQLite and in memory', () => {
  const s = raw();
  const db = openDatabase(':memory:');
  ensureTables(SCHEMA, db);
  const sql = createSqliteStore(SCHEMA, s.platform, db);
  for (const table of tableNames()) if (s.store.list(table).length > 0) sql.insertMany(table, s.store.list(table));
  const memory = applyYearUpgrade(s.store, s.platform);
  const file = applyYearUpgrade(sql, s.platform);
  assert.deepEqual(file, memory);
  assert.equal(memory.finals, 3);
  const bare = (list) => list.map(({ id, ...rest }) => rest);
  assert.deepEqual(bare(sql.list('finalResults')), bare(s.store.list('finalResults')));
  assert.deepEqual(sql.list('closures'), s.store.list('closures'));
  assert.deepEqual(applyYearUpgrade(sql, s.platform), { subjects: 0, finals: 0, refreshed: 0, repeats: 0 });
  db.close();
});

test('step 4: a closed card of the repeat course gets the result of its attempts; an open or a cancelled card and a card with a result are left alone', () => {
  const s = raw();
  applyYearUpgrade(s.store, s.platform);
  const closed = s.repeatCard({ status: 'failed', works: 45, closedBy: s.ids.dean, closedAt: '2027-01-20 10:00:00' });
  s.repeatTry(closed, { score: 10 });
  const open = s.repeatCard({ studentId: s.a3 });
  const cancelled = s.repeatCard({ studentId: s.a1, status: 'cancelled', closedAt: '2027-01-21 10:00:00' });
  const kept = s.repeatCard({ studentId: s.a3, status: 'passed', works: 50, closedAt: '2027-01-22 10:00:00', finalAt: '2027-01-22 10:00:00', finalSemester: 50, finalStatus: 'done', finalExam: 35, finalTotal: 85, finalWord: 'good' });
  const card = (id) => s.store.list('repeats').find((c) => c.id === id);
  const result = applyYearUpgrade(s.store, s.platform);
  assert.equal(result.repeats, 1);
  assert.deepEqual([card(closed).finalSemester, card(closed).finalStatus, card(closed).finalExam, card(closed).finalTotal, card(closed).finalWord, card(closed).finalAt], [45, 'done', 10, 55, 'fail', '2027-01-20 10:00:00']);
  assert.equal(card(open).finalAt === undefined || card(open).finalAt === '' || card(open).finalAt === null, true);
  assert.equal(card(cancelled).finalWord === '' || card(cancelled).finalWord === undefined, true);
  assert.equal(card(kept).finalTotal, 85);
  assert.equal(applyYearUpgrade(s.store, s.platform).repeats, 0);
});
