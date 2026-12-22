// The previous result of a subject half: the halves with a closed final sheet and the result of every student in them.
// Pure functions over the ledger tables (read once by the caller); nothing is read from the store and nothing is written.
// The current half is the sheet of the ledger itself; a past half (after the semester was switched) is counted from the same
// rows by the same rules, so the numbers of one student do not change when the semester is switched.
import { readSettings } from '../core/settings.js';
import { readScheme, readSplit } from '../core/scoring.js';
import { syllabusFor } from '../core/syllabus.js';
import { FINAL_UNIT, closedUnitsOf } from '../core/ledger.js';
import { subjectResult } from '../core/exam.js';
import { ledgerView } from './ledgerData.js';
import { pastStudents } from './finalData.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// The half of the plan of the syllabus in force of the subject, or null.
function currentHalf(rows, subject) {
  const syllabus = syllabusFor(subject, rows.syllabi, readSettings(rows.settings).semester, rows.syllabusLines);
  return syllabus && Number.isInteger(syllabus.planSemester) ? syllabus.planSemester : null;
}

// -> [{ planSemester, current }] ascending: the halves of the subject whose final sheet is closed now (not reopened)
export function halvesOf(rows, subject) {
  const halves = new Set();
  for (const c of rows.closures) if (c.subjectId === subject.id && c.unit === FINAL_UNIT && c.reopenedAt === '' && Number.isInteger(c.planSemester)) halves.add(c.planSemester);
  const now = currentHalf(rows, subject);
  return [...halves].sort((a, b) => a - b)
    .filter((planSemester) => closedUnitsOf(rows.closures, subject.id, planSemester).final)
    .map((planSemester) => ({ planSemester, current: planSemester === now }));
}

// One row of the result; `next` is counted from the attempts alone (no `left`, no card of the repeat).
function rowOf({ id, fullName, semester, complete, admitted, attempts }, scheme) {
  const res = subjectResult({ semester, admitted: admitted === true && Number.isInteger(semester), attempts, scheme });
  return { id, fullName, semester, complete, admitted, attempts, status: res.status, tries: res.tries, exam: res.exam, total: res.total, word: res.word, next: res.next };
}

// rows: the tables LEDGER_TABLES (read once by the caller); user: the deanery or the administrator who records.
// -> { current, students: [{ id, fullName, semester, complete, admitted, attempts, status, tries, exam, total, word, next }] }
export function halfResults(rows, platform, subject, planSemester, user) {
  const scheme = readScheme(rows.settings);
  const current = currentHalf(rows, subject) === planSemester;
  if (current) return { current, students: ledgerView(rows, platform, subject.id, user).students.map((s) => rowOf(s, scheme)) };
  return { current, students: pastStudents(rows, platform, subject, planSemester, scheme, readSplit(rows.settings)).map((s) => rowOf(s, scheme)) };
}
