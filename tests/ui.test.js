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

test('scrollToShow: the menu moves only when the current item is out of view', async () => {
  const { scrollToShow } = await import('../site/js/shell.js');
  assert.equal(scrollToShow(120, 300, 150, 190), 120);
  assert.equal(scrollToShow(120, 300, 50, 90), 50);
  assert.equal(scrollToShow(0, 300, 380, 420), 120);
  assert.equal(scrollToShow(0, 300, 380, 420, 48), 168);
  assert.equal(scrollToShow(100, 300, 40, 80, 48), 0);
});

test('navFor: the teacher menu is «Сегодня», «Мои предметы», «Расписание», «Документы»; nothing without rights; the student gets none of it', () => {
  const items = (list) => navFor(list, 'teacher').flatMap((g) => g.items);
  assert.deepEqual(outline(navFor(DEAN, 'teacher')), [[null, ['home', 'mySubjects']]]);
  assert.equal(items(DEAN)[0].textKey, 'nav.today');
  assert.deepEqual(items([...DEAN, 'schedule.mine']).map((i) => i.name), ['home', 'mySubjects', 'mySchedule']);
  assert.deepEqual(items([...DEAN, 'schedule.mine'])[2], { name: 'mySchedule', href: '#/my', textKey: 'nav.schedule', icon: 'calendar' });
  assert.deepEqual(items([...DEAN, 'docs.syllabi', 'syllabus.queue']).find((i) => i.name === 'documents'),
    { name: 'documents', href: '#/documents', textKey: 'docs.title', icon: 'clipboard', count: true });
  assert.equal(items([...DEAN, 'docs.syllabi']).find((i) => i.name === 'documents').count, false);
  assert.equal(items([...DEAN, 'announce.list']).find((i) => i.name === 'documents').href, '#/announcements');
  assert.equal(items(DEAN).some((i) => i.name === 'documents'), false);
  assert.deepEqual(outline(navFor([], 'teacher')), [[null, ['home']]]);
  assert.deepEqual(outline(navFor(['settings.get'], 'teacher')), [[null, ['home']]]);
  assert.equal(items(['settings.get'])[0].textKey, 'nav.home');
  for (const name of ['mySubjects', 'journalList', 'tasks', 'ledgerList', 'repeats', 'stateExams', 'announcements', 'documents']) {
    assert.equal(navFor(['teacher.mySubjects', 'schedule.mine', 'journal.list', 'work.mine', 'repeat.list', 'stateExam.list', 'announce.list'], 'student').flatMap((g) => g.items).some((i) => i.name === name), false, name);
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
