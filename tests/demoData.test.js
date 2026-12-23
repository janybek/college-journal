import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { handleRequest } from '../backend/api.js';
import { seed, seedDemo } from '../dev/seed.js';
import { PASSWORD_FILE } from '../backend/node/demo.js';
import { createMemoryStore } from '../backend/store/memoryStore.js';
import { createNodePlatform } from '../backend/platform/nodePlatform.js';
import { addDays, localDate, weekday } from '../core/dates.js';
import { readExtra, readSettings } from '../core/settings.js';
import { scheduleFit, subjectScope, syllabusIndex } from '../core/syllabus.js';
import { SCHEMA } from '../core/schema.js';
import { initBase } from '../backend/node/base.js';
import { main, EXIT } from '../backend/node/server.js';
import { envOf, open, tempConfig } from './serverSetup.js';

const NOW = () => Date.UTC(2026, 10, 22, 6);                 // as in tests/demo.test.js
const AUTUMN = () => Date.UTC(2026, 9, 14, 6);
const WEDNESDAY = () => Date.UTC(2026, 11, 23, 6);
const PASSWORD = 'demo-password-1234';

const GIVEN = ['Айдар', 'Айзада', 'Бакыт', 'Бегимай', 'Чынгыз', 'Динара', 'Эльдар', 'Эльмира', 'Канат', 'Мээрим', 'Нурлан',
  'Нурзат', 'Руслан', 'Сезим', 'Талант', 'Улан', 'Жылдыз', 'Адилет', 'Гульнара', 'Искендер', 'Кымбат', 'Тилек'];
const SURNAMES = ['Асанов', 'Беков', 'Чыныбеков', 'Дуйшенов', 'Эрмеков', 'Исаев', 'Жумабаев', 'Касымов', 'Мамытов', 'Орозов', 'Садыков', 'Токтогулов', 'Усенов'];
const JANUARY = () => Date.UTC(2027, 0, 12, 6);
const NO_SYLLABUS = ['Химия', 'Биология', 'Акушерство и гинекология'];

const isSurname = (s) => SURNAMES.includes(s) || SURNAMES.includes(s.replace(/а$/, ''));

function demo(now) {
  const platform = createNodePlatform({ now });
  const store = createMemoryStore(SCHEMA, platform);
  store.insert('staff', { login: 'admin', fullName: 'Admin Demo', roles: 'admin', passwordHash: 'x', mustChangePassword: false, active: true, lang: 'ru' });
  assert.equal(seedDemo(store, platform, { password: PASSWORD }), true);
  return { store, platform };
}
const made = new Map();
const demoAt = (now) => { if (!made.has(now)) made.set(now, demo(now)); return made.get(now); };
const counts = (store) => Object.fromEntries(Object.keys(SCHEMA).map((t) => [t, store.list(t).length]).filter(([, n]) => n));

for (const [label, now, start, end] of [
  ['November', NOW, '2026-07-27', '2026-12-12'],
  ['mid-October', AUTUMN, '2026-06-22', '2026-11-07'],
  ['late December', WEDNESDAY, '2026-08-31', '2027-01-16'],
]) {
  test(`demo data (${label}): the half, the credit week, holidays, no ordinary pairs on the credit week`, () => {
    const { store } = demoAt(now);
    const settings = readSettings(store.list('settings'));
    const extra = readExtra(store.list('settings'));
    assert.deepEqual([settings.semesterStart, settings.semesterEnd, settings.semester], [start, end, 1]);
    assert.deepEqual([extra.examStart, extra.examEnd], [addDays(end, -5), end]);
    assert.deepEqual([weekday(start), weekday(end)], [1, 6]);
    assert.deepEqual(settings.holidays, [end.slice(0, 4) + '-01-01', end.slice(0, 4) + '-01-07'].filter((d) => d >= start && d <= end));
    assert.equal(new Set(store.list('settings').map((r) => r.key)).size, store.list('settings').length);
    assert.equal(store.list('pairs').some((p) => p.date >= extra.examStart || settings.holidays.includes(p.date)), false);
  });

  test(`demo data (${label}): every past pair is marked and has a topic where the syllabus is approved; enough topics for the half`, () => {
    const { store, platform } = demoAt(now);
    const today = localDate(platform.now());
    const subjects = new Map(store.list('subjects').map((s) => [s.id, s]));
    const marked = new Set(store.list('attendance').map((r) => r.pairId));
    const past = store.list('pairs').filter((p) => p.date < today && p.status !== 'cancelled');
    assert.equal(past.length > 200, true);
    for (const pair of past) {
      const { name } = subjects.get(pair.subjectId);
      assert.equal(marked.has(pair.id), true, `no marks: ${name} ${pair.date}`);
      if (!NO_SYLLABUS.includes(name)) assert.notEqual(pair.topicId, '', `no topic: ${name} ${pair.date}`);
    }
  });
}

for (const [label, now] of [['mid-October', AUTUMN], ['late December', WEDNESDAY], ['mid-January', JANUARY]]) {
  test(`demo data (${label}): no lesson of an approved plan is left without a pair, at most 3 pairs of a subject are left without a topic`, () => {
    const { store } = demoAt(now);
    const settings = readSettings(store.list('settings'));
    const index = syllabusIndex(store.list('syllabi'), store.list('topics'), store.list('syllabusLines'));
    for (const subject of store.list('subjects').filter((s) => !NO_SYLLABUS.includes(s.name))) {
      const { topics } = subjectScope(subject, [], index, settings);
      const fit = scheduleFit(topics, store.list('pairs').filter((p) => p.subjectId === subject.id), settings);
      assert.equal(topics.length > 0 && fit.unplaced === 0 && fit.withoutTopic <= 3, true, `${subject.name}: ${JSON.stringify(fit)}`);
    }
  });

  test(`demo data (${label}): exams, the final closing and the orders are on days of classes; approvals before the half; anatomy is substituted by physiology`, () => {
    const { store } = demoAt(now);
    const { semesterStart } = readSettings(store.list('settings'));
    const today = localDate(now());
    const dates = [
      ...store.list('subjectExams').map((r) => r.date), ...store.list('stateExams').map((r) => r.date), ...store.list('examAttempts').map((r) => r.date),
      ...store.list('closures').map((r) => r.closedAt.slice(0, 10)), ...store.list('repeats').map((r) => r.orderDate),
    ].filter((d) => d !== today);
    for (const date of dates) assert.equal(weekday(date) <= 5 && !/-01-0[17]$/.test(date), true, date);
    for (const v of store.list('syllabi').filter((s) => s.status === 'approved')) assert.equal(v.decidedAt < semesterStart, true, v.decidedAt);
    const [swapped] = store.list('pairs').filter((p) => p.note === 'Замена');
    assert.equal(store.list('staff').find((p) => p.id === swapped.teacherId).login, 'teacher4');
  });
}

test('demo data: the people are fictional, 10 teachers, each with a subject; the administrator is untouched', () => {
  const { store } = demoAt(NOW);
  const staff = store.list('staff');
  assert.deepEqual(staff.map((s) => s.login), ['admin', 'dean', 'prorector', ...Array.from({ length: 10 }, (_, i) => `teacher${i + 1}`)]);
  assert.equal(staff[0].fullName, 'Admin Demo');
  assert.equal(staff[1].roles, 'dean,teacher');
  for (const { fullName } of staff.slice(1)) {
    const [surname, given, patronymic, ...rest] = fullName.split(' ');
    assert.deepEqual([isSurname(surname), GIVEN.includes(given), GIVEN.includes((patronymic || '').replace(/(ович|овна)$/, '')), rest.length], [true, true, true, 0], fullName);
  }
  assert.equal(new Set(staff.map((s) => s.fullName)).size, staff.length);
  const students = store.list('students');
  assert.equal(students.length, 66);
  for (const { fullName } of students) {
    const [surname, given, ...rest] = fullName.split(' ');
    assert.deepEqual([isSurname(surname), GIVEN.includes(given), rest.length], [true, true, 0], fullName);
  }
  for (const t of staff.filter((s) => s.login.startsWith('teacher'))) {
    const own = new Set(store.list('subjects').filter((s) => s.teacherId === t.id).map((s) => s.disciplineId));
    assert.equal(own.size >= 1 && own.size <= 3, true, t.login);
  }
  const names = JSON.stringify([store.list('subjectExams'), store.list('examAttempts')]);
  assert.equal(/Стендов/.test(names), false);
});

test('demo data: 14 medical disciplines, their syllabi, 24 subjects, rooms', () => {
  const { store } = demoAt(NOW);
  const disciplines = store.list('disciplines');
  assert.equal(disciplines.length, 14);
  assert.equal(store.list('subjects').length, 24);
  assert.equal(store.list('rooms').length, 8);
  const lines = store.list('syllabusLines');
  assert.equal(lines.length, 14);
  assert.equal(lines.every((l) => l.kind === 'main' && l.responsibleId !== ''), true);
  const statuses = (name) => {
    const id = disciplines.find((d) => d.name === name).id;
    return [...new Set(store.list('syllabi').filter((s) => s.disciplineId === id && s.status !== 'archived').map((s) => s.status))].sort();
  };
  for (const { name } of disciplines) {
    const want = name === 'Химия' ? ['review'] : name === 'Биология' ? [] : name === 'Акушерство и гинекология' ? ['returned'] : ['approved'];
    assert.deepEqual(statuses(name), want, name);
  }
  assert.notEqual(store.list('syllabi').find((s) => s.status === 'returned').remark, '');
});

test('demo data: the week has 11-14 pairs of a group, 2-3 a day, no teacher, group or room twice in a cell', () => {
  const { store } = demoAt(NOW);
  const subjects = new Map(store.list('subjects').map((s) => [s.id, s]));
  const week = store.list('weekTemplate').map((w) => ({ ...w, ...subjects.get(w.subjectId), cell: `${w.weekday}-${w.slot}` }));
  for (const field of ['teacherId', 'groupId', 'roomId']) assert.equal(new Set(week.map((w) => w.cell + w[field])).size, week.length, field);
  for (const group of store.list('groups')) {
    const own = week.filter((w) => w.groupId === group.id);
    assert.equal(own.length >= 11 && own.length <= 14, true, group.name);
    for (const day of [1, 2, 3, 4, 5]) {
      const n = own.filter((w) => w.weekday === day).length;
      assert.equal(n >= 2 && n <= 3, true, `${group.name} day ${day}: ${n}`);
    }
  }
});

test('demo data: unit 1 is closed for some subjects, self-study works, the first steps are done, the deanery has things to do', () => {
  const { store, platform } = demoAt(WEDNESDAY);
  const closed = store.list('closures').filter((c) => c.unit === 1);
  assert.equal(closed.length >= 6 && closed.length < store.list('subjects').length / 2, true);
  assert.equal(store.list('assignments').length, 7);
  const login = handleRequest({ action: 'auth.login', data: { login: 'dean', password: PASSWORD } }, { store, platform });
  const home = handleRequest({ action: 'home.office', data: {}, token: login.data.token }, { store, platform });
  assert.equal(home.ok, true, JSON.stringify(home.error));
  assert.equal(home.data.setup, null);
  assert.equal(home.data.requests.waiting > 0, true);
  assert.equal(home.data.syllabi.review.length > 0 && home.data.syllabi.development.length > 0, true);
  assert.equal(home.data.pairs.length > 0, true);
});

test('the stand is not changed by the demo data: the same number of rows in every table', () => {
  const platform = createNodePlatform({ now: NOW });
  const store = createMemoryStore(SCHEMA, platform);
  seed(store, platform);
  assert.deepEqual(counts(store), {
    groups: 3, students: 66, staff: 6, disciplines: 6, subjects: 11, rooms: 3, settings: 8, weekTemplate: 11, syllabi: 9, topics: 92, units: 14, outcomes: 36,
    selfWork: 12, literature: 21, software: 6, grading: 9, rules: 24, pairs: 195, attendance: 2398, unitResults: 66, changeLog: 128, assignments: 3,
    submissions: 7, closures: 4, requests: 4, announcements: 3, stateExams: 1, stateExamResults: 20, subjectExams: 1, examAttempts: 21, repeats: 4,
    repeatAttempts: 2, syllabusLines: 6, finalResults: 22,
  });
});

test('demo data: a second filling of the same base refuses', () => {
  const { store, platform } = demoAt(NOW);
  const before = counts(store);
  assert.equal(seedDemo(store, platform, { password: PASSWORD }), false);
  assert.deepEqual(counts(store), before);
});

test('--demo, then --demo refuses; --demo --wipe twice gives the same number of rows in every table', async (t) => {
  const config = tempConfig(t);
  initBase(config);
  const run = (args) => main(args, { env: envOf(config), root: config.root, out: () => {}, now: NOW });
  const rows = () => {
    const base = open(t, config);
    const result = counts(base.store);
    base.close();
    return result;
  };
  const seen = [];
  assert.equal((await run(['--demo'])).code, EXIT.ok);
  seen.push(rows());
  assert.equal((await run(['--demo'])).code, EXIT.config);
  for (let i = 0; i < 2; i++) {
    fs.rmSync(path.join(config.alertDir, PASSWORD_FILE));
    assert.equal((await run(['--demo', '--wipe'])).code, EXIT.ok);
    seen.push(rows());
  }
  assert.deepEqual(seen.slice(1), [seen[0], seen[0]]);
});
