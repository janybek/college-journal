import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearLabel, pastYearLabel, semesterWithYear, yearOfDate, switchLines } from '../site/js/year.js';
import { yearOf } from '../core/year.js';
import ru from '../site/js/i18n/ru.js';
import ky from '../site/js/i18n/ky.js';
import en from '../site/js/i18n/en.js';

test('the label of a study year', () => {
  assert.equal(yearLabel(2027), '2027–2028');
  assert.equal(yearLabel(null), '');
  assert.equal(yearLabel(undefined), '');
});

test('the label of a past year follows the year of the journal', () => {
  assert.equal(pastYearLabel(2025, 2026), '2025–2026');
  for (const year of [2026, 2027, null, undefined]) assert.equal(pastYearLabel(year, 2026), '');
  for (const journal of [null, undefined]) assert.equal(pastYearLabel(2025, journal), '');
  assert.equal(semesterWithYear('Семестр 1', 2025, 2026), 'Семестр 1 · 2025–2026');
  assert.equal(semesterWithYear('Семестр 1', 2026, 2026), 'Семестр 1');
  // whatever today's date is: a journal switched to 2026 early, or not switched in time, decides by itself
  assert.equal(pastYearLabel(2025, 2026), '2025–2026');
  assert.equal(pastYearLabel(2025, 2025), '');
});

test('the year of a typed date is the one core/year.js counts', () => {
  for (const date of ['', 'x', '2027-06-30', '2027-07-01', '2027-09-01', '2028-01-15']) assert.equal(yearOfDate(date), yearOf(date), date);
});

test('the lines of the switch window: a full list', () => {
  const field = { year: 2027, semester: 1, noExam: 3, requests: 2, unclosed: [
    { groupName: '01-1', name: 'Анатомия', teacherName: 'Иванова Нина Петровна' },
    { groupName: '02-1', name: 'Химия', teacherName: '' },
  ] };
  assert.deepEqual(switchLines(field, 2026), {
    title: { key: 'settings.switch.year', params: { year: '2027–2028' } },
    unclosed: ['01-1 · Анатомия · Иванова Н.', '02-1 · Химия'],
    noExam: 3,
    requests: 2,
  });
});

test('the lines of the switch window: the same year, nothing left', () => {
  assert.deepEqual(switchLines({ year: 2026, semester: 2, unclosed: [], noExam: 0, requests: 0 }, 2026), {
    title: { key: 'settings.switch.semester', params: { n: 2 } }, unclosed: [], noExam: 0, requests: 0,
  });
});

test('the lines of the switch window: only requests, and an answer without lists', () => {
  const lines = switchLines({ year: 2026, semester: 2, requests: 4 }, 2026);
  assert.deepEqual([lines.unclosed, lines.noExam, lines.requests], [[], 0, 4]);
});

test('the phrases of the year are in all three dictionaries', () => {
  const keys = ['settings.year', 'settings.switch.year', 'settings.switch.semester', 'settings.switch.unclosed', 'settings.switch.noExam',
    'settings.switch.requests', 'settings.switch.warning', 'settings.switch.yes', 'settings.back', 'settings.back.confirm',
    'settings.back.yes', 'settings.back.done', 'error.past_half', 'error.past_year'];
  for (const dict of [ru, ky, en]) for (const key of keys) assert.ok(dict[key], key);
});
