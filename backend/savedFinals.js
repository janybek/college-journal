// «Сохранённые итоги»: reading the rows in force and writing the rows of a closing. Imports core/ only: journalData and ledgerData
// import it (an import of anything else would make a cycle).
import { syllabusFor } from '../core/syllabus.js';
import { FINAL_UNIT, activeClosure } from '../core/ledger.js';
import { parseRules, rulesText } from '../core/finals.js';

// The unit numbers of the saved sheet, ascending.
export function savedUnits(saved) {
  return [...new Set([...saved.byStudent.values()].flatMap((r) => JSON.parse(r.units || '[]').map((u) => u.unit)))].sort((a, b) => a - b);
}

// The count of a student with the numbers of his saved row (`final`: readFinal of it) laid over it.
export function overlayResult(result, final) {
  const saved = new Map(final.units.map((u) => [u.unit, u]));
  return {
    ...result, preliminary: final.preliminary, semester: final.semester, complete: final.complete, admitted: final.admitted,
    units: result.units.map((u) => {
      const s = saved.get(u.unit);
      if (!s) return u;
      return { ...u, ...s, ...(u.selfWork ? { selfWork: { ...u.selfWork, value: s.self, pending: 0 } } : {}) };
    }),
  };
}

// -> { closure, rules, byStudent } | null. null: the final sheet is open, its closing has no rules or no rows.
export function savedFinal(rows, subjectId, planSemester) {
  const closure = activeClosure(rows.closures, subjectId, planSemester ?? null, FINAL_UNIT);
  const rules = closure ? parseRules(closure.rules) : null;
  if (!rules) return null;
  const byStudent = new Map((rows.finalResults || []).filter((r) => r.closureId === closure.id).map((r) => [r.studentId, r]));
  return byStudent.size > 0 ? { closure, rules, byStudent } : null;
}

// The words of the day of the saving; the credits and hours of the syllabus in force in `half`.
export function finalWords(rows, subject, half) {
  const group = rows.groups.find((g) => g.id === subject.groupId);
  const teacher = rows.staff.find((p) => p.id === subject.teacherId);
  const syllabus = syllabusFor(subject, rows.syllabi, half, rows.syllabusLines);
  return {
    disciplineName: subject.name, groupName: group ? group.name : '', course: group && Number.isInteger(group.course) ? group.course : null,
    teacherName: teacher ? teacher.fullName : '', credits: syllabus?.credits ?? null, totalHours: syllabus?.totalHours ?? null,
  };
}

// students: [{ studentId, left, examDate, examiner, ...finalFields }]. The closing gets the rules even with no students. -> the inserted rows
export function saveFinal(store, { subject, closure, students, rules, year, half, words, at }) {
  const text = rulesText(rules.scheme, rules.split);
  if (closure.rules !== text) store.updateMany('closures', [{ id: closure.id, patch: { rules: text } }]);
  if (students.length === 0) return [];
  return store.insertMany('finalResults', students.map((s) => ({
    ...s, subjectId: subject.id, closureId: closure.id, year, half, planSemester: closure.planSemester, ...words, savedAt: at,
  })));
}
