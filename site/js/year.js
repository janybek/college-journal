// Small pure helpers of the academic year on the settings screen (no DOM).
import { shortName } from './lesson.js';

// The year begins in July (a copy of yearOf in core/year.js; only site/ is published): 2027-09-01 and 2028-01-11 are both 2027.
export function yearOfDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const month = Number(date.slice(5, 7));
  return month >= 1 && month <= 12 ? Number(date.slice(0, 4)) - (month >= 7 ? 0 : 1) : null;
}

// 2027 -> '2027–2028'; no year -> ''.
export function yearLabel(year) {
  return Number.isInteger(year) ? year + '–' + (year + 1) : '';
}

// '2027-09-01' -> '01.09.2027'
export const dotDate = (date) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(8, 10) + '.' + date.slice(5, 7) + '.' + date.slice(0, 4) : '');

// The window of the switch from the field `{ field: 'half', code: 'switch', year, semester, unclosed, noExam, requests }`
// of the needs_confirm answer; currentYear: the year that runs now.
export function switchLines(field, currentYear) {
  const newYear = Number.isInteger(field?.year) && Number.isInteger(currentYear) && field.year !== currentYear;
  const title = newYear
    ? { key: 'settings.switch.titleYear', params: { years: yearLabel(field.year) } }
    : { key: 'settings.switch.titleSemester', params: { n: field?.semester } };
  const unclosed = (Array.isArray(field?.unclosed) ? field.unclosed : [])
    .map((row) => [row.groupName, row.name, shortName(row.teacherName)].filter((part) => part).join(' · '));
  const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);
  return { title, unclosed, noExam: count(field?.noExam), requests: count(field?.requests) };
}

// The question and the line under the button of the way back: `back` is { year, semester, start, end } or null.
export function backLines(back) {
  if (!back || !Number.isInteger(back.year)) return null;
  const params = { n: back.semester, years: yearLabel(back.year), start: dotDate(back.start), end: dotDate(back.end) };
  return { question: { key: 'settings.back.confirm', params }, dates: { key: 'settings.back.dates', params } };
}
