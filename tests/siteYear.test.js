import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearLabel, yearOfDate, switchLines, backLines, dotDate } from '../site/js/year.js';
import ru from '../site/js/i18n/ru.js';
import ky from '../site/js/i18n/ky.js';
import en from '../site/js/i18n/en.js';

test('the label of the year and the year of a typed date', () => {
  assert.deepEqual([yearLabel(2027), yearLabel(null), yearLabel(undefined), yearLabel('2027')], ['2027–2028', '', '', '']);
  assert.deepEqual([yearOfDate('2027-09-01'), yearOfDate('2028-01-11'), yearOfDate('2027-07-01'), yearOfDate('2027-06-30'), yearOfDate(''), yearOfDate('2027-13-01')],
    [2027, 2027, 2027, 2026, null, null]);
  assert.equal(dotDate('2027-09-01'), '01.09.2027');
});

test('the window of the switch: a full list, an empty one, only requests, the half or the year', () => {
  const full = switchLines({
    field: 'half', code: 'switch', year: 2027, semester: 1, noExam: 2, requests: 1,
    unclosed: [{ groupName: '01-1', name: 'Анатомия', teacherName: 'Иванова Нурия Петровна' }, { groupName: '01-2', name: 'Физика', teacherName: '' }],
  }, 2026);
  assert.deepEqual(full, { title: { key: 'settings.switch.titleYear', params: { years: '2027–2028' } }, unclosed: ['01-1 · Анатомия · Иванова Н.', '01-2 · Физика'], noExam: 2, requests: 1 });
  const half = switchLines({ year: 2026, semester: 2, unclosed: [], noExam: 0, requests: 0 }, 2026);
  assert.deepEqual(half, { title: { key: 'settings.switch.titleSemester', params: { n: 2 } }, unclosed: [], noExam: 0, requests: 0 });
  assert.deepEqual(switchLines({ year: 2026, semester: 2, unclosed: [], noExam: 0, requests: 3 }, 2026).requests, 3);
  assert.equal(switchLines({ year: 2026, semester: 2 }, null).title.key, 'settings.switch.titleSemester');
  assert.deepEqual(switchLines(undefined, 2026).unclosed, []);
});

test('the way back', () => {
  assert.equal(backLines(null), null);
  const lines = backLines({ year: 2026, semester: 1, start: '2026-09-01', end: '2027-01-20' });
  assert.deepEqual(lines.question, { key: 'settings.back.confirm', params: { n: 1, years: '2026–2027', start: '01.09.2026', end: '20.01.2027' } });
});

test('the texts of the year are in every language', () => {
  const keys = ['settings.year', 'settings.switch.titleYear', 'settings.switch.titleSemester', 'settings.switch.unclosed', 'settings.switch.noExam',
    'settings.switch.requests', 'settings.switch.closed', 'settings.switch.yes', 'settings.back.button', 'settings.back.dates', 'settings.back.confirm',
    'settings.back.yes', 'settings.back.done', 'error.past_half', 'error.past_year'];
  for (const [lang, dict] of Object.entries({ ru, ky, en })) {
    for (const key of keys) assert.ok(dict[key], lang + ' ' + key);
    assert.ok(dict['settings.switch.unclosed'].includes('{n}'), lang);
    assert.ok(dict['settings.switch.titleYear'].includes('{years}'), lang);
    assert.ok(dict['settings.back.confirm'].includes('{years}') && dict['settings.back.confirm'].includes('{n}'), lang);
    assert.ok(!('settings.semesterSwitch.confirm' in dict), lang);
  }
});
