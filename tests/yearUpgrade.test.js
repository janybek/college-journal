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
const NOTHING = { subjects: 0, finals: 0, refreshed: 0, repeats: 0 };
const fixture = (makeStore) => {
  const s = setup(makeStore ? { makeStore } : {});
  s.at('2026-12-16');
  s.allUnits();
  s.examHead();
  s.examRow(s.ids.a1, { score: 35 });
  s.examRow(s.ids.a2, { score: 20 });
  s.closeFinalRaw();
  return s;
};
const noWrites = (s) => {
  s.spy.reset();
  return s;
};

for (const [name, makeStore] of STORES) {
  test(`${name}: the sheets closed before get rows with the numbers of the ledger; the second run writes nothing`, () => {
    const s = fixture(makeStore);
    const fresh = s.store.insert('students', { fullName: 'Вымышленный Новичок', groupId: s.g1, cardNo: 'N1', passwordHash: 'x', lang: 'ky', active: true }).id;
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
  noWrites(s);
  assert.deepEqual(applyYearUpgrade(s.store, s.platform), { ...NOTHING, subjects: 2 });
  assert.notEqual(s.store.get('closures', empty.id).rules, '');
  assert.deepEqual([rowsOf(s), applyYearUpgrade(s.store, s.platform)], [[], NOTHING]);
});
