// The academic year: which year a date belongs to, the order of halves, the kind of a half switch. Pure rules.
import { isDate } from './dates.js';

// The year begins in July: 2027-09-01 and 2028-01-11 are both the year 2027 ("2027-2028").
export function yearOf(date) {
  if (!isDate(date)) return null;
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= 7 ? year : year - 1;
}

export function halfOrder({ year, semester }) {
  return year * 2 + (semester === 2 ? 1 : 0);
}

const same = (a, b) => a && b && a.year === b.year && a.semester === b.semester;

// before, after, prev: { year, semester } | null. Returns 'first' | 'same' | 'past' | 'fix' | 'switch'.
export function switchKind({ before, after, prev, yearHasData, targetHasSubjects, targetHasData }) {
  if (before === null || before === undefined) return 'first';
  if (same(before, after)) return 'same';
  if (halfOrder(after) < halfOrder(before) && (targetHasData || same(after, prev))) return 'past';
  if (!yearHasData && (after.year === before.year || !targetHasSubjects)) return 'fix';
  return 'switch';
}
