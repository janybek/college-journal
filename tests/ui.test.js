import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTheme } from '../site/js/theme.js';
import { initials, avatarTone, AVATAR_TONES } from '../site/js/ui.js';
import { navFor } from '../site/js/shell.js';

test('pickTheme: only a stored "light" gives the light theme; dark is the default', () => {
  assert.equal(pickTheme('light'), 'light');
  assert.equal(pickTheme('dark'), 'dark');
  assert.equal(pickTheme(null), 'dark');
  assert.equal(pickTheme(undefined), 'dark');
  assert.equal(pickTheme(''), 'dark');
  assert.equal(pickTheme('LIGHT'), 'dark');
  assert.equal(pickTheme('{"theme":"light"}'), 'dark');
});

test('initials: first letters of the first two words, one letter for one word, a fallback for none', () => {
  assert.equal(initials('Asanov Aidar'), 'AA');
  assert.equal(initials('  асанов   айдар  бекович '), 'АА');
  assert.equal(initials('өмүрбек үсөнов'), 'ӨҮ');
  assert.equal(initials('Мээрим'), 'М');
  assert.equal(initials(''), '?');
  assert.equal(initials('   '), '?');
  assert.equal(initials(null), '?');
  assert.equal(initials(undefined), '?');
});

test('avatarTone: the same name always gets the same tone, and names spread over the tones', () => {
  const names = ['Asanov Aidar', 'Bekov Aizada', 'Isaev Bakyt', 'Orozov Meerim', 'Usenov Talant', 'Dean Demo', 'Admin Demo', 'Teacher One'];
  for (const name of names) {
    const tone = avatarTone(name);
    assert.ok(Number.isInteger(tone) && tone >= 0 && tone < AVATAR_TONES, name);
    assert.equal(avatarTone(name), tone, name);
  }
  assert.equal(avatarTone('  asanov   AIDAR '), avatarTone('Asanov Aidar'));
  assert.ok(new Set(names.map(avatarTone)).size > 2);
  assert.equal(avatarTone(''), avatarTone(null));
});

const DEAN = ['dir.list:groups', 'dir.list:rooms', 'dir.list:staff', 'dir.list:students', 'dir.list:subjects',
  'import.apply:groups', 'import.apply:students', 'teacher.mySubjects'];
const outline = (groups) => groups.map((group) => [group.titleKey, group.items.map((item) => item.name)]);

test('navFor: the teacher role sees its subjects; nothing is shown without permissions', () => {
  assert.deepEqual(outline(navFor(DEAN, 'teacher')), [['nav.teaching', ['home']]]);
  assert.equal(navFor(DEAN, 'teacher')[0].items[0].textKey, 'home.mySubjects');
  assert.deepEqual(outline(navFor([], 'teacher')), [[null, ['home']]]);
  assert.deepEqual(outline(navFor([], 'dean')), [[null, ['home']]]);
  assert.deepEqual(outline(navFor(undefined, undefined)), [[null, ['home']]]);
});

test('navFor: a teacher with schedule.mine gets «Моё расписание» after «Мои предметы»', () => {
  assert.deepEqual(outline(navFor([...DEAN, 'schedule.mine'], 'teacher')), [['nav.teaching', ['home', 'mySchedule']]]);
  assert.deepEqual(outline(navFor(DEAN, 'teacher')), [['nav.teaching', ['home']]]);
  assert.deepEqual(navFor([...DEAN, 'schedule.mine'], 'teacher')[0].items[1],
    { name: 'mySchedule', href: '#/my', textKey: 'my.title', icon: 'calendar' });
});

test('scrollToShow: the menu moves only when the current item is out of view', async () => {
  const { scrollToShow } = await import('../site/js/shell.js');
  assert.equal(scrollToShow(120, 300, 150, 190), 120);
  assert.equal(scrollToShow(120, 300, 50, 90), 50);
  assert.equal(scrollToShow(0, 300, 380, 420), 120);
  assert.equal(scrollToShow(0, 300, 380, 420, 48), 168);
  assert.equal(scrollToShow(100, 300, 40, 80, 48), 0);
});

test('navFor: «Заявки» come after «Ведомости» for a teacher with request.mine, and only for the teacher menu', () => {
  const items = navFor([...DEAN, 'schedule.mine', 'journal.list', 'work.overview', 'ledger.list', 'request.mine'], 'teacher')[0].items;
  assert.deepEqual(items.map((i) => i.name), ['home', 'mySchedule', 'journalList', 'tasks', 'ledgerList', 'requests']);
  assert.deepEqual(items[5], { name: 'requests', href: '#/requests', textKey: 'request.mine.title', icon: 'clipboard' });
  assert.equal(navFor([...DEAN, 'journal.list'], 'teacher')[0].items.some((i) => i.name === 'requests'), false);
});


test('navFor: the teacher menu: «Журнал», «Задания», «Ведомости», «Повторный курс», «Гос. экзамены», «Объявления», «Документы» in their order, the student nothing', () => {
  const t = (list) => navFor(list, 'teacher')[0].items;
  assert.deepEqual(t([...DEAN, 'schedule.mine', 'journal.list'])[2], { name: 'journalList', href: '#/journal', textKey: 'journal.title', icon: 'table' });
  assert.deepEqual(t([...DEAN, 'schedule.mine', 'journal.list', 'work.overview'])[3], { name: 'tasks', href: '#/tasks', textKey: 'tasks.title', icon: 'clipboard' });
  assert.deepEqual(t([...DEAN, 'schedule.mine', 'journal.list', 'work.overview', 'ledger.list'])[4], { name: 'ledgerList', href: '#/ledger', textKey: 'ledger.title', icon: 'sheet' });
  const all = t([...DEAN, 'schedule.mine', 'journal.list', 'work.overview', 'ledger.list', 'repeat.list', 'request.mine', 'stateExam.list', 'announce.list']);
  assert.deepEqual(all.map((i) => i.name), ['home', 'mySchedule', 'journalList', 'tasks', 'ledgerList', 'repeats', 'requests', 'stateExams', 'announcements']);
  assert.deepEqual(all[5], { name: 'repeats', href: '#/repeats', textKey: 'repeat.mine.title', icon: 'sheet' });
  assert.deepEqual(all[6], { name: 'requests', href: '#/requests', textKey: 'request.mine.title', icon: 'clipboard' });
  assert.deepEqual(all[7], { name: 'stateExams', href: '#/state-exams', textKey: 'stateExam.title', icon: 'sheet' });
  assert.deepEqual(all[8], { name: 'announcements', href: '#/announcements', textKey: 'announce.title', icon: 'bell' });
  const docs = navFor(['teacher.mySubjects', 'docs.syllabi', 'announce.list'], 'teacher').flatMap((g) => g.items).find((i) => i.name === 'documents');
  assert.equal(docs.href, '#/documents');
  assert.equal(navFor(['teacher.mySubjects', 'journal.log', 'journal.list'], 'teacher').flatMap((g) => g.items).some((i) => i.name === 'journalLog'), false);
  for (const name of ['journalList', 'tasks', 'ledgerList', 'repeats', 'stateExams', 'announcements']) {
    assert.equal(navFor(['schedule.mine', 'journal.list', 'work.mine', 'repeat.list', 'stateExam.list', 'announce.list'], 'student').flatMap((g) => g.items).some((i) => i.name === name), false, name);
  }
});

test('navFor: the office menu is six items; the old groups are gone', async () => {
  const { listPermissions } = await import('../core/permissions.js');
  const nav = navFor(listPermissions(['dean']), 'dean');
  assert.deepEqual(outline(nav), [[null, ['home', 'groups', 'people', 'schedule', 'documents']], [null, ['setup']]]);
  assert.equal(nav[1].divider, true);
  assert.deepEqual(navFor(listPermissions(['dean']), 'dean')[0].items.find((i) => i.name === 'documents').count, true);
  assert.equal(navFor(['docs.syllabi'], 'dean')[0].items.find((i) => i.name === 'documents').count, false);
});
