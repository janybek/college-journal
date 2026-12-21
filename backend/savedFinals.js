// The saved final results: the rules of the closing day on the closure and one row of numbers per student.
// Imports only core/: journalData and ledgerData call it, so nothing here may import them (an import circle drops the server).
import { FINAL_UNIT, activeClosure } from '../core/ledger.js';
import { parseRules } from '../core/finals.js';
import { readSettings } from '../core/settings.js';
import { syllabusFor, semesterHalf } from '../core/syllabus.js';
import { halfOrder, yearOf } from '../core/year.js';

// -> { closure, rules, byStudent: Map(student id -> row) } | null.
// null: the final sheet is open, the closure has no rules (closed before the saved results) or has no rows.
export function savedFinal(rows, subjectId, planSemester) {
  const closure = activeClosure(rows.closures || [], subjectId, planSemester ?? null, FINAL_UNIT);
  if (!closure) return null;
  const rules = parseRules(closure.rules);
  if (!rules) return null;
  const mine = (rows.finalResults || []).filter((r) => r.closureId === closure.id);
  if (mine.length === 0) return null;
  return { closure, rules, byStudent: new Map(mine.map((r) => [r.studentId, r])) };
}

// students: [{ studentId, left, examDate, examiner, ...the fields of finalFields }]; words: { disciplineName, groupName, course, teacherName, credits, totalHours }
// -> the inserted rows
export function saveFinal(store, { subject, closure, students, rules, year, half, words, at }) {
  if (students.length === 0) return [];
  return store.insertMany('finalResults', students.map((s) => ({
    studentId: s.studentId, left: s.left === true, subjectId: subject.id, closureId: closure.id, year, half, planSemester: closure.planSemester ?? null,
    disciplineName: words.disciplineName, groupName: words.groupName, course: words.course ?? null, teacherName: words.teacherName,
    credits: words.credits ?? null, totalHours: words.totalHours ?? null,
    units: s.units, semester: s.semester, admitted: s.admitted, examDate: s.examDate || '', examiner: s.examiner || '', attempts: s.attempts,
    status: s.status, exam: s.exam, total: s.total, word: s.word, savedAt: at,
  })));
}

// The words kept with a row: the names of the closing day and the credits and hours of the syllabus in force. rows: the journal tables.
export function wordsOf(rows, subject) {
  const settings = readSettings(rows.settings);
  const group = rows.groups.find((g) => g.id === subject.groupId);
  const teacher = rows.staff.find((s) => s.id === subject.teacherId);
  const syllabus = syllabusFor(subject, rows.syllabi, settings.semester, rows.syllabusLines);
  return {
    disciplineName: subject.name, groupName: group ? group.name : '', course: group && Number.isInteger(group.course) ? group.course : null,
    teacherName: teacher ? teacher.fullName : '',
    credits: syllabus && Number.isInteger(syllabus.credits) ? syllabus.credits : null,
    totalHours: syllabus && Number.isInteger(syllabus.totalHours) ? syllabus.totalHours : null,
  };
}

// The year and the half of the year a closing belongs to. A closing of the half that comes after the current one (a pilot closed it before autumn) is of the year before.
export function placeOf(subject, planSemester, settings) {
  const now = { year: yearOf(settings.semesterStart), semester: settings.semester };
  const year = Number.isInteger(subject.year) ? subject.year : now.year;
  const half = Number.isInteger(planSemester) ? semesterHalf(planSemester) : now.semester;
  if (year === null) return { year: null, half };
  return { year: halfOrder({ year, semester: half }) > halfOrder(now) ? year - 1 : year, half };
}
