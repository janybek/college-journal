// The study year on the site (no DOM): its label and what the window before a switch of the half lists.
import { isDate } from './dates.js';
import { shortName } from './lesson.js';

// 2027 -> '2027–2028'; nothing -> ''.
export const yearLabel = (year) => (Number.isInteger(year) ? `${year}–${year + 1}` : '');

// The label of a past year only, else ''. shortcut: «now» is the year of `today`, not of the semester dates (the answers do not send it);
// between a switch before July and July 1 the year just left has no label. Send the current year from the server if that matters.
export const pastYearLabel = (year, today) => (Number.isInteger(year) && year < yearOfDate(today) ? yearLabel(year) : '');

// «Семестр 1 · 2025–2026»; nothing is added for the current year.
export const semesterWithYear = (text, year, today) => [text, pastYearLabel(year, today)].filter(Boolean).join(' · ');

// A copy of yearOf in core/year.js (the site does not load core/): July and later starts the year.
export function yearOfDate(date) {
  if (!isDate(date)) return null;
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 7 ? year : year - 1;
}

// field: fields[0] of the `needs_confirm` answer of settings.save; currentYear: the study year that is on now.
export function switchLines(field, currentYear) {
  return {
    title: field.year !== currentYear
      ? { key: 'settings.switch.year', params: { year: yearLabel(field.year) } }
      : { key: 'settings.switch.semester', params: { n: field.semester } },
    unclosed: (field.unclosed ?? []).map((s) => [s.groupName, s.name, shortName(s.teacherName)].filter(Boolean).join(' · ')),
    noExam: field.noExam ?? 0,
    requests: field.requests ?? 0,
  };
}
