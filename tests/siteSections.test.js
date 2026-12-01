import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listPermissions } from '../core/permissions.js';
import { resolveRoute } from '../site/js/router.js';
import { navFor, menuParts } from '../site/js/shell.js';
import { tabsOf, menuCurrent, sectionOf, groupOf } from '../site/js/sections.js';

const ROLESETS = [['admin'], ['dean'], ['prorector'], ['teacher'], ['dean', 'teacher']];
const OLD = {
  office: ['#/announcements', '#/journal', '#/ledger', '#/repeats', '#/tasks', '#/requests', '#/state-exams', '#/journal-log', '#/schedule', '#/template',
    '#/subjects', '#/documents', '#/settings', '#/dir/groups', '#/dir/students', '#/dir/staff', '#/dir/disciplines', '#/dir/rooms', '#/import'],
  teacher: ['#/my-subjects', '#/my', '#/journal', '#/tasks', '#/ledger', '#/repeats', '#/requests', '#/state-exams', '#/documents', '#/announcements'],
};
const key = (href, user) => { const r = resolveRoute(href, user); return r.view + ':' + (r.params.table ?? ''); };
// the items of the menu, the tabs of their sections and the tabs of a group
const reachable = (nav, permissions) => [
  ...nav.flatMap((g) => g.items.map((i) => i.href)),
  ...['people', 'documents', 'setup'].flatMap((s) => tabsOf(s, permissions).map((x) => x.href)),
  ...tabsOf('group', permissions, 'g1').map((x) => x.href),
];

test('every old item of the menu stays reachable and no item is dead', () => {
  for (const roles of ROLESETS) for (const role of roles) {
    const user = { roles, permissions: listPermissions(roles), mustChangePassword: false };
    const part = menuParts(role).includes('office') ? 'office' : 'teacher';
    const old = OLD[part].filter((href) => href === '#/' || resolveRoute(href, user).view !== 'home').map((href) => key(href, user));
    const nav = navFor(user.permissions, role);
    const hrefs = part === 'office' ? reachable(nav, user.permissions)
      : [...nav.flatMap((g) => g.items.map((i) => i.href)), ...['teacherDocuments', 'mySubjects'].flatMap((s) => tabsOf(s, user.permissions).map((x) => x.href))];
    const now = new Set(hrefs.map((href) => key(href, user)));
    for (const k of old) assert.ok(now.has(k), `${roles}/${role}: ${k}`);
    for (const href of hrefs) assert.ok(href === '#/' || resolveRoute(href, user).view !== 'home', href);
  }
});

test('the office menu by role', () => {
  assert.deepEqual(navFor(listPermissions(['dean']), 'dean').map((g) => g.items.map((i) => i.name)), [['home', 'groups', 'people', 'schedule', 'documents'], ['setup']]);
  assert.deepEqual(navFor(listPermissions(['prorector']), 'prorector')[0].items.map((i) => i.name), ['home', 'groups', 'people', 'schedule', 'documents']);
  assert.deepEqual(tabsOf('setup', listPermissions(['prorector'])).map((x) => x.name), ['settings', 'weekTemplate', 'disciplines', 'rooms', 'subjects']);
  assert.equal(navFor(['dir.list:groups'], 'dean').some((g) => g.divider), false);
  assert.equal(navFor(listPermissions(['dean']), 'dean')[1].items[0].href, '#/settings');
  assert.deepEqual(tabsOf('group', ['journal.list', 'dir.card:groups'], 'a b').map((x) => x.href), ['#/dir/groups/a%20b', '#/journal/group/a%20b']);
});

test('menuCurrent and sectionOf for the deanery', () => {
  const m = (view, params = {}) => menuCurrent(view, params, 'dean');
  const expected = [
    ['home', {}, 'home'], ['directory', { table: 'groups' }, 'groups'], ['dirCard', { table: 'groups' }, 'groups'], ['journalList', {}, 'groups'],
    ['journalList', { groupId: 'g' }, 'groups'], ['journal', {}, 'groups'], ['ledger', {}, 'groups'], ['schedule', { groupId: 'g' }, 'groups'], ['schedule', {}, 'schedule'],
    ['directory', { table: 'students', groupId: 'g' }, 'groups'], ['directory', { table: 'students' }, 'people'], ['directory', { table: 'staff' }, 'people'],
    ['personCard', { table: 'staff' }, 'people'], ['journalLog', {}, 'documents'], ['journalLog', { subjectId: 's' }, 'groups'],
    ['settings', {}, 'setup'], ['weekTemplate', {}, 'setup'], ['subjects', {}, 'setup'], ['import', {}, 'setup'],
    ['directory', { table: 'rooms' }, 'setup'], ['dirCard', { table: 'disciplines' }, 'setup'],
  ];
  for (const view of ['documents', 'docCard', 'requests', 'ledgerList', 'repeats', 'repeat', 'tasks', 'task', 'stateExams', 'stateExam', 'announcements', 'syllabus', 'syllabusForm']) expected.push([view, {}, 'documents']);
  for (const [view, params, name] of expected) assert.equal(m(view, params), name, view);
  assert.deepEqual(sectionOf('requests', {}, 'dean'), { section: 'documents', tab: 'requests' });
  assert.deepEqual(sectionOf('directory', { table: 'staff' }, 'dean'), { section: 'people', tab: 'staff' });
  assert.deepEqual(sectionOf('settings', {}, 'dean'), { section: 'setup', tab: 'settings' });
  assert.deepEqual(sectionOf('ledgerList', { groupId: 'g' }, 'dean'), { section: 'group', tab: 'ledgers', groupId: 'g' });
  assert.equal(sectionOf('dirCard', { table: 'rooms' }, 'dean'), null);
  assert.equal(sectionOf('home', {}, 'dean'), null);
});

test('the tabs of a group and the screens under its strip', () => {
  const dean = listPermissions(['dean']);
  assert.deepEqual(tabsOf('group', listPermissions(['prorector']), 'g1').map((x) => x.href),
    ['#/dir/groups/g1', '#/journal/group/g1', '#/ledger/group/g1', '#/schedule/group/g1', '#/dir/students/group/g1', '#/repeats/group/g1']);
  assert.equal(groupOf('journalList', { groupId: 'g1' }, 'dean', dean), 'g1');
  assert.equal(groupOf('journalList', { groupId: 'g1' }, 'teacher', listPermissions(['teacher'])), null);
  assert.equal(groupOf('journalList', {}, 'dean', dean), null);
  assert.equal(groupOf('dirCard', { table: 'groups', id: 'g2' }, 'dean', dean), 'g2');
  assert.equal(groupOf('dirCard', { table: 'rooms', id: 'r' }, 'dean', dean), null);
  assert.equal(groupOf('journalList', { groupId: 'g1' }, 'dean', ['journal.list']), null);
  assert.equal(menuCurrent('ledgerList', { groupId: 'g1' }, 'dean'), 'groups');
  assert.equal(menuCurrent('ledgerList', {}, 'dean'), 'documents');
  assert.equal(menuCurrent('repeats', { groupId: 'g1' }, 'dean'), 'groups');
  assert.equal(menuCurrent('repeats', {}, 'dean'), 'documents');
});

test('the teacher menu is four items; the tabs of «Документы» and «Мои предметы»', () => {
  const perms = listPermissions(['teacher']);
  assert.deepEqual(navFor(perms, 'teacher').map((g) => g.items.map((i) => i.name)), [['home', 'mySubjects', 'mySchedule', 'documents']]);
  assert.deepEqual(navFor(perms, 'teacher')[0].items.map((i) => i.href), ['#/', '#/my-subjects', '#/my', '#/documents']);
  assert.equal(navFor(perms, 'teacher')[0].items[0].textKey, 'nav.today');
  assert.deepEqual(tabsOf('teacherDocuments', perms).map((x) => x.name), ['syllabi', 'requests', 'repeats', 'stateExams', 'announcements']);
  assert.deepEqual(tabsOf('mySubjects', perms).map((x) => x.name), ['mySubjects', 'journals', 'tasks', 'ledgers']);
  assert.deepEqual(navFor(['settings.get'], 'teacher')[0].items.map((i) => i.name), ['home']);
});

test('menuCurrent and sectionOf for the teacher', () => {
  const m = (view, params = {}) => menuCurrent(view, params, 'teacher');
  const mine = ['mySubjects', 'journalList', 'journal', 'tasks', 'task', 'ledgerList', 'ledger', 'journalLog', 'syllabusForm'];
  for (const view of mine) assert.equal(m(view), 'mySubjects', view);
  assert.equal(m('syllabus', { subjectId: 's' }), 'mySubjects');
  assert.equal(m('mySchedule'), 'mySchedule');
  assert.equal(m('home'), 'home');
  for (const view of ['documents', 'docCard', 'requests', 'repeats', 'repeat', 'stateExams', 'stateExam', 'announcements']) assert.equal(m(view), 'documents', view);
  assert.equal(m('syllabus', { disciplineId: 'd' }), 'documents');
  assert.deepEqual(sectionOf('journalList', {}, 'teacher'), { section: 'mySubjects', tab: 'journals' });
  assert.deepEqual(sectionOf('mySubjects', {}, 'teacher'), { section: 'mySubjects', tab: 'mySubjects' });
  assert.deepEqual(sectionOf('tasks', {}, 'teacher'), { section: 'mySubjects', tab: 'tasks' });
  assert.equal(sectionOf('tasks', { subjectId: 's' }, 'teacher'), null);
  assert.deepEqual(sectionOf('ledgerList', {}, 'teacher'), { section: 'mySubjects', tab: 'ledgers' });
  assert.deepEqual(sectionOf('requests', {}, 'teacher'), { section: 'teacherDocuments', tab: 'requests' });
  assert.deepEqual(sectionOf('syllabus', { disciplineId: 'd' }, 'teacher'), { section: 'teacherDocuments', tab: 'syllabi' });
  assert.equal(sectionOf('syllabus', { subjectId: 's' }, 'teacher'), null);
  assert.equal(sectionOf('journal', {}, 'teacher'), null);
  assert.equal(sectionOf('home', {}, 'teacher'), null);
});
