import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ACTIONS, listPermissions } from '../core/permissions.js';
import { resolveRoute } from '../site/js/router.js';
import { HELP, HELP_SECTIONS, helpPart, helpFor, findHelp, stepText, atScreen, settle, nextStep, readMemo } from '../site/js/help.js';
import ru from '../site/js/i18n/ru.js';
import ky from '../site/js/i18n/ky.js';
import en from '../site/js/i18n/en.js';

const q = { key: 'x', section: 'people', part: 'office', need: 'dir.save:students',
  steps: [{ href: '#/dir/students' }, { target: '#dir-add' }, {}, { target: '#x' }] };

test('atScreen: this screen or deeper', () => {
  assert.equal(atScreen('#/', ''), true);
  assert.equal(atScreen('#/', '#'), true);
  assert.equal(atScreen('#/', '#/journal'), false);
  assert.equal(atScreen('#/dir/students', '#/dir/students/group/g1'), true);
  assert.equal(atScreen('#/dir/students', '#/dir/students-x'), false);
});

test('settle passes the «only the address» steps of an open screen; nextStep ends after the last', () => {
  assert.equal(settle(q, 0, '#/dir/students'), 1);
  assert.equal(settle(q, 0, '#/dir/staff'), 0);
  assert.equal(settle(q, 2, '#/dir/students'), 2);
  assert.equal(settle({ ...q, steps: [{ href: '#/a' }, { href: '#/a' }] }, 0, '#/a'), 1);
  assert.equal(nextStep(q, 0), 1);
  assert.equal(nextStep(q, 3), null);
});

test('stepText takes the names of the buttons from the dictionary', () => {
  assert.equal(stepText({ key: 'k', steps: [{ names: { button: 'b' } }] }, 0, (key, p) => (key === 'b' ? 'Добавить' : key + ':' + p.button)), 'help.q.k.1:Добавить');
});

const siteCode = readdirSync(new URL('../site/js/', import.meta.url), { recursive: true })
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => name.endsWith('.js') && name !== 'help.js')
  .map((name) => readFileSync(new URL('../site/js/' + name, import.meta.url), 'utf8')).join('\n');

test('HELP: every entry is whole, and every target is in the code of the site', () => {
  assert.equal(new Set(HELP.map((x) => x.key)).size, HELP.length);
  for (const x of HELP) {
    assert.ok(HELP_SECTIONS.includes(x.section), x.key);
    assert.ok(['office', 'subjects'].includes(x.part), x.key);
    assert.ok(ACTIONS.includes(x.need.split(':')[0]), x.key);
    assert.ok(x.steps.length >= 2 && x.steps.length <= 6, x.key);
    assert.ok(x.steps[0].href, x.key);
    for (const { target } of x.steps) {
      if (target === undefined) continue;
      const id = /^#([\w-]+)$/.exec(target);
      const data = /^\[data-help="([\w-]+)"\]$/.exec(target);
      assert.ok(id || data, x.key + ' ' + target);
      assert.ok(siteCode.includes(id ? `id: '${id[1]}'` : `'data-help': '${data[1]}'`), x.key + ' ' + target);
    }
  }
});

test('HELP: every language has the question and exactly a line per step, with the names it asks for', () => {
  for (const [lang, dict] of Object.entries({ ru, ky, en })) for (const x of HELP) {
    assert.ok(dict['help.q.' + x.key], `${lang} ${x.key}`);
    assert.equal(`help.q.${x.key}.${x.steps.length + 1}` in dict, false, `${lang} ${x.key}`);
    x.steps.forEach((step, i) => {
      const text = dict[`help.q.${x.key}.${i + 1}`];
      assert.ok(text, `${lang} ${x.key}.${i + 1}`);
      for (const key of Object.values(step.names ?? {})) assert.ok(dict[key], `${lang} ${key}`);
      assert.deepEqual([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), Object.keys(step.names ?? {}).sort(), `${lang} ${x.key}.${i + 1}`);
    });
  }
  for (const dict of [ru, ky, en]) for (const section of HELP_SECTIONS) assert.ok(dict['help.s.' + section], section);
});

test('HELP: a person sees only the questions of their rights and part', () => {
  const keys = (groups) => groups.flatMap((g) => g.items.map((x) => x.key));
  const dean = listPermissions(['dean']);
  const office = helpFor(dean, 'office');
  assert.ok(keys(office).includes('studentAdd') && keys(office).includes('settings'));
  assert.equal(keys(helpFor(listPermissions(['admin']), 'office')).length, 13);
  assert.equal(keys(office).length, 12);
  assert.equal(keys(office).includes('staffAdd'), false);
  assert.ok(office.every((g) => g.items.every((x) => x.part === 'office' && x.section === g.section)));
  assert.equal(keys(helpFor(dean, 'subjects')).includes('lessonStart'), false);
  assert.ok(keys(helpFor(listPermissions(['teacher']), 'subjects')).includes('lessonStart'));

  const teacher = listPermissions(['teacher']);
  assert.equal(keys(helpFor(teacher, 'subjects')).length, 8);
  assert.deepEqual(keys(helpFor(teacher, 'office')), ['officeMarks', 'officeClose']);
  assert.equal(HELP.length, 21);
  assert.deepEqual(helpFor(listPermissions(['prorector', 'teacher']), helpPart('prorector')), []);
  assert.deepEqual(helpFor(listPermissions(['student']), helpPart('student')), []);
  assert.equal(findHelp('studentAdd', listPermissions(['teacher'])), null);
  assert.equal(findHelp('нет', dean), null);
});

test('HELP: the address of every step opens for whoever sees the question', () => {
  for (const x of HELP) for (const role of x.part === 'office' ? ['admin', 'dean'] : ['teacher']) {
    const permissions = listPermissions([role]);
    if (!permissions.includes(x.need)) continue;
    for (const { href } of x.steps) {
      if (href === undefined || href === '#/') continue;
      assert.notEqual(resolveRoute(href, { mustChangePassword: false, roles: [role], permissions }).view, 'home', `${x.key} ${role} ${href}`);
    }
  }
});

test('readMemo: only a whole memo of an existing question is taken', () => {
  assert.deepEqual(readMemo('{"key":"lessonStart","step":1}'), { key: 'lessonStart', step: 1 });
  for (const raw of ['{oops', '[1,2]', '5', 'null', '{"step":0}', '{"key":5,"step":0}', '{"key":"nope","step":0}',
    '{"key":"lessonStart","step":-1}', '{"key":"lessonStart","step":1.5}', '{"key":"lessonStart","step":99}']) {
    assert.equal(readMemo(raw), null, raw);
  }
});

test('findHelp: a question of another part of the menu is not given', () => {
  const both = listPermissions(['dean', 'teacher']);
  assert.equal(findHelp('lessonStart', both, 'office'), null);
  assert.equal(findHelp('lessonStart', both, null), null);
  assert.equal(findHelp('lessonStart', both, 'subjects').key, 'lessonStart');
  assert.equal(findHelp('lessonStart', both).key, 'lessonStart');
});

test('helpPart: the part of the questions by the role in the switch', () => {
  assert.deepEqual(['admin', 'dean', 'teacher', 'prorector', 'student', 'нет', undefined].map(helpPart),
    ['office', 'office', 'subjects', null, null, null, null]);
});

test('HELP: stay and onScreen are only true; «Удалить» is no target', () => {
  for (const x of HELP) {
    assert.ok(x.onScreen === undefined || x.onScreen === true, x.key);
    if (x.onScreen) assert.deepEqual(x.steps.flatMap((s, i) => (s.href ? [i] : [])), [0], x.key);
    for (const s of x.steps) {
      assert.ok(s.stay === undefined || s.stay === true, x.key);
      assert.notEqual(s.target, '#dir-confirm', x.key);
    }
  }
  assert.deepEqual(HELP.filter((x) => x.onScreen).map((x) => x.key), ['groupAdd', 'studentAdd', 'staffAdd', 'password']);
});

test('HELP: the order of the themes and the steps fixed after the review', () => {
  const of = (key) => HELP.find((x) => x.key === key).steps;
  assert.ok(HELP_SECTIONS.indexOf('lesson') < HELP_SECTIONS.indexOf('syllabus'));
  assert.equal(of('studentAdd').length, 5);
  assert.equal(of('studentAdd').at(-1).target, '#slip-copy');
  assert.equal(of('lessonStart').length, 3);
  assert.equal(of('syllabusFill').length, 6);
  assert.deepEqual(of('syllabusFill').filter((s) => s.stay).map((s) => s.target), ['#sf-save']);
  assert.equal(of('syllabusFill').at(-1).target, '#sf-send');
  assert.equal(of('password')[3].target, '[data-help="password-confirm"]');
});
