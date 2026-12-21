// The previous result of a subject half: the halves with a closed final sheet and the result of every student in them.
// Pure functions over the saved final results (the tables are read once by the caller): nothing is counted, nothing is read from the store, nothing is written.
// A half of any year is read the same way: the rows were counted by the rules of the closing day and stay as they were.
import { readSettings } from '../core/settings.js';
import { readFinal, isCurrentHalf } from '../core/finals.js';
import { compareNames } from '../core/names.js';
import { yearOf } from '../core/year.js';
import { savedFinal } from './savedFinals.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function nowOf(rows) {
  const settings = readSettings(rows.settings);
  return { year: yearOf(settings.semesterStart), semester: settings.semester };
}

// The year of a saved row; a row without one has the year of its subject.
const yearOfRow = (row, subject) => (Number.isInteger(row.year) ? row.year : Number.isInteger(subject.year) ? subject.year : null);

// -> [{ planSemester, year, current }] ascending: the halves of the subject whose final sheet is closed now (not reopened) and has saved rows
export function halvesOf(rows, subject) {
  const halves = new Set();
  for (const r of rows.finalResults || []) if (r.subjectId === subject.id && Number.isInteger(r.planSemester)) halves.add(r.planSemester);
  const now = nowOf(rows);
  const out = [];
  for (const planSemester of [...halves].sort((a, b) => a - b)) {
    const saved = savedFinal(rows, subject.id, planSemester);
    if (!saved) continue;
    const first = [...saved.byStudent.values()][0];
    out.push({ planSemester, year: yearOfRow(first, subject), current: isCurrentHalf(first, now) });
  }
  return out;
}

// rows: the tables read once by the caller (closures, finalResults, students, settings).
// -> { current, students: [{ id, fullName, semester, complete, admitted, attempts, status, tries, exam, total, word, next }] }: the students with a saved row, by name
export function halfResults(rows, subject, planSemester) {
  const saved = savedFinal(rows, subject.id, planSemester);
  if (!saved) return { current: false, students: [] };
  const now = nowOf(rows);
  const names = new Map((rows.students || []).map((s) => [s.id, s.fullName]));
  const list = [...saved.byStudent.values()];
  const students = list.map((row) => {
    const f = readFinal(row, saved.rules);
    return {
      id: row.studentId, fullName: names.get(row.studentId) || '', semester: f.semester, complete: f.complete, admitted: f.admitted, attempts: f.attempts,
      status: f.status, tries: f.tries, exam: f.exam, total: f.total, word: f.word, next: f.next,
    };
  }).sort((a, b) => compareNames(a.fullName, b.fullName) || cmp(a.id, b.id));
  return { current: list.length > 0 && isCurrentHalf(list[0], now), students };
}
