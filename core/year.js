// The study year and the order of its halves. Pure functions.
import { isDate } from './dates.js';

// The year that started: July and later is this year, June and earlier is the previous one.
export function yearOf(date) {
  if (!isDate(date)) return null;
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 7 ? year : year - 1;
}

export function halfOrder({ year, semester }) {
  return year * 2 + (semester === 2 ? 1 : 0);
}

// What saving new dates means: before, after, prev are { year, semester } or null.
export function switchKind({ before, after, prev, yearHasData, targetHasSubjects, targetHasData }) {
  if (before === null) return 'first';
  if (halfOrder(after) === halfOrder(before)) return 'same';
  if (halfOrder(after) < halfOrder(before) && (targetHasData || (prev !== null && halfOrder(after) === halfOrder(prev)))) return 'past';
  if (!yearHasData && (after.year === before.year || !targetHasSubjects)) return 'fix';
  return 'switch';
}
