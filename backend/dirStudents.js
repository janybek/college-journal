// The students of the directories: the list with attendance and average, the card with subjects, works, debts and repeats. Read-only.
// The numbers are the ones of the journal (progressData.js) and of the past halves (repeatSnapshot.js); the new rules are in core/progress.js.
import { AppError } from '../core/errors.js';
import { localDate } from '../core/dates.js';
import { readSettings } from '../core/settings.js';
import { compareNames } from '../core/names.js';
import { currentAttempt, workState } from '../core/work.js';
import { debtOf, figuresOf, meanOf, workCounts } from '../core/progress.js';
import { isCurrentHalf, readFinal } from '../core/finals.js';
import { yearOf } from '../core/year.js';
import { EXAM_SHEETS, PROGRESS_SHEETS, halfOf, readSheets, subjectProgress } from './progressData.js';
import { savedFinal } from './savedFinals.js';
import { studentRepeats } from './repeatData.js';
import { isCurrent } from './workData.js';
import { everyYear } from './yearView.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byName = (a, b) => compareNames(a.name, b.name) || cmp(a.id, b.id);

// The subjects of the group of the student that count in the current half, each counted once.
function halfSubjects(rows, platform, user, settings, groupId) {
  return rows.subjects.filter((s) => s.groupId === groupId && halfOf(rows, s, settings) !== null).sort(byName)
    .map((subject) => ({ subject, progress: subjectProgress(rows, platform, subject, user) }));
}

// The row of the student in the subject; a student who is not in the journal (switched off, no marks) has an empty one.
function rowOf(progress, studentId) {
  return progress.students.find((x) => x.id === studentId) || {
    id: studentId, left: true, units: progress.units.map((unit) => ({ unit, total: null, control: null, self: null })),
    semester: null, attendance: { marked: 0, attended: 0, absent: 0, percent: null }, state: 'going', total: null,
  };
}

// The list takes from the subjects only the risk, the attendance and the average; the final sheets (EXAM_SHEETS) are not read here:
// the state and the total of a closed final sheet may be wrong in this count, and the risk is not affected by them.
export function studentsList(store, platform, user) {
  const rows = readSheets(store, PROGRESS_SHEETS);
  const settings = readSettings(rows.settings);
  const byGroup = new Map();
  const subjectsOf = (groupId) => {
    if (!byGroup.has(groupId)) byGroup.set(groupId, halfSubjects(rows, platform, user, settings, groupId));
    return byGroup.get(groupId);
  };
  return {
    table: 'students', semester: settings.semester,
    rows: rows.students.map((student) => {
      const figures = figuresOf(subjectsOf(student.groupId).map((item) => rowOf(item.progress, student.id)));
      return { id: student.id, attendance: figures.attendance.percent, average: figures.average, risk: figures.risk };
    }),
  };
}

// Assignments of the subjects of the group (any half) in the counts of the student.
function worksOf(rows, student, settings, nowMs) {
  const out = [];
  for (const subject of rows.subjects.filter((s) => s.groupId === student.groupId)) {
    const items = [];
    for (const a of rows.assignments) {
      if (a.subjectId !== subject.id || !isCurrent(a, settings)) continue;
      const attempt = currentAttempt(rows.submissions.filter((x) => x.assignmentId === a.id && x.studentId === student.id));
      items.push(workState(a, attempt, nowMs));
    }
    const counts = workCounts(items);
    if (counts.checked + counts.submitted + counts.returned + counts.missing > 0) out.push({ id: subject.id, subjectId: subject.id, name: subject.name, ...counts });
  }
  return out.sort(byName).map(({ id, ...rest }) => rest);
}

// The saved final results of the student of the past halves (any year) that ended badly, unless a repeat card has passed (core/progress.js debtOf).
// The name and the group are the words of the closing day. A student without a row (a newcomer) has no debt.
function debtsOf(rows, student, settings) {
  const now = { year: yearOf(settings.semesterStart), semester: settings.semester };
  const out = [];
  for (const row of rows.finalResults) {
    if (row.studentId !== student.id || isCurrentHalf(row, now)) continue;
    const saved = savedFinal(rows, row.subjectId, row.planSemester ?? null);
    if (!saved || saved.closure.id !== row.closureId) continue;
    const final = readFinal(row, saved.rules);
    const cards = rows.repeats.filter((c) => c.studentId === student.id && c.subjectId === row.subjectId && c.planSemester === row.planSemester);
    const debt = debtOf(final, cards);
    if (debt) out.push({ subjectId: row.subjectId, name: row.disciplineName, groupName: row.groupName, planSemester: row.planSemester, year: row.year ?? null, ...debt });
  }
  return out.sort((a, b) => ((a.year ?? 0) - (b.year ?? 0)) || (a.planSemester - b.planSemester) || compareNames(a.name, b.name) || cmp(a.subjectId, b.subjectId));
}

export function studentCard(store, platform, user, id) {
  const rows = readSheets(store, [...PROGRESS_SHEETS, ...EXAM_SHEETS, 'repeats', 'repeatAttempts']);
  const student = rows.students.find((r) => r.id === id);
  if (!student) throw new AppError('not_found');
  const settings = readSettings(rows.settings);
  const staffName = new Map(rows.staff.map((r) => [r.id, r.fullName]));
  const group = rows.groups.find((g) => g.id === student.groupId);
  const items = halfSubjects(rows, platform, user, settings, student.groupId).map(({ subject, progress }) => ({ subject, progress, row: rowOf(progress, student.id) }));
  const figures = figuresOf(items.map((i) => i.row));
  const repeats = studentRepeats(rows, platform, student.id, everyYear(store, 'subjects'));
  const debts = debtsOf(rows, student, settings);
  return {
    table: 'students', today: localDate(platform.now()), semester: settings.semester,
    student: { id: student.id, fullName: student.fullName, cardNo: student.cardNo, groupId: student.groupId, groupName: group ? group.name : '', active: student.active === true },
    totals: { attendance: figures.attendance.percent, absent: figures.attendance.absent, average: figures.average, risk: figures.risk, repeats: repeats.length, debts: debts.length },
    subjects: items.map(({ subject, progress, row }) => {
      // a subject with a saved result of the student: the discipline and the teacher of the closing day
      const saved = progress.finalClosed ? savedFinal(rows, subject.id, progress.planSemester) : null;
      const kept = saved ? saved.byStudent.get(student.id) : undefined;
      return {
        subjectId: subject.id, name: kept ? kept.disciplineName : subject.name, teacherName: kept ? kept.teacherName : (staffName.get(subject.teacherId) || ''), planSemester: progress.planSemester,
        attendance: { percent: row.attendance.percent, absent: row.attendance.absent, marked: row.attendance.marked },
        units: row.units.map((u) => ({ unit: u.unit, total: u.total })),
        average: meanOf(row.units.map((u) => u.total).filter((t) => t !== null)), state: row.state, total: row.total,
      };
    }),
    works: worksOf(rows, student, settings, platform.now()),
    debts, repeats,
  };
}
