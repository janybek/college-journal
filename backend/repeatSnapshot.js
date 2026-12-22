// The previous result of a subject half: the halves with saved results of a closed final sheet and the row of every student in them.
// Pure functions over the tables read by the caller; nothing is counted here, so no number moves after the closing.
import { readSettings } from '../core/settings.js';
import { FINAL_UNIT } from '../core/ledger.js';
import { readFinal, isCurrentHalf } from '../core/finals.js';
import { yearOf } from '../core/year.js';
import { compareNames } from '../core/names.js';
import { savedFinal } from './savedFinals.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const nowOf = (rows) => {
  const settings = readSettings(rows.settings);
  return { year: yearOf(settings.semesterStart), semester: settings.semester };
};

// -> [{ planSemester, year, current }] ascending: the halves of the subject with saved rows in force
export function halvesOf(rows, subject) {
  const numbers = new Set(rows.closures.filter((c) => c.subjectId === subject.id && c.unit === FINAL_UNIT && Number.isInteger(c.planSemester)).map((c) => c.planSemester));
  return [...numbers].sort((a, b) => a - b).flatMap((planSemester) => {
    const saved = savedFinal(rows, subject.id, planSemester);
    if (!saved) return [];
    const row = saved.byStudent.values().next().value;
    return [{ planSemester, year: row.year, current: isCurrentHalf(row, nowOf(rows)) }];
  });
}

// -> { current, students: [{ id, fullName, semester, complete, admitted, attempts, status, tries, exam, total, word, next }] }
// `next` is counted from the attempts alone (no `left`, no card of the repeat).
export function halfResults(rows, subject, planSemester) {
  const saved = savedFinal(rows, subject.id, planSemester);
  if (!saved) return { current: false, students: [] };
  const names = new Map(rows.students.map((s) => [s.id, s.fullName]));
  const students = [...saved.byStudent].map(([id, row]) => {
    const { semester, complete, admitted, attempts, status, tries, exam, total, word, next } = readFinal(row, saved.rules);
    return { id, fullName: names.get(id) || '', semester, complete, admitted, attempts, status, tries, exam, total, word, next };
  }).sort((a, b) => compareNames(a.fullName, b.fullName) || cmp(a.id, b.id));
  return { current: isCurrentHalf(saved.byStudent.values().next().value, nowOf(rows)), students };
}
