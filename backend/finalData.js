// The numbers of a subject half for the saved results, and the update of a saved row. journalData and ledgerData do not import it.
// No Node or Apps Script objects here.
import { AppError } from '../core/errors.js';
import { readSettings } from '../core/settings.js';
import { compareNames } from '../core/names.js';
import { closedUnitsOf } from '../core/ledger.js';
import { firstPairId, studentResults } from '../core/grades.js';
import { yearOf } from '../core/year.js';
import { recount } from '../core/finals.js';
import { journalView, lastOf, pairKeyOf, selfWorkOf } from './journalData.js';
import { examRowsOf } from './ledgerData.js';
import { savedFinal } from './savedFinals.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const OFFICE = { id: '', roles: ['admin'] };

// Students with a checked work of the half: points are a trace as a mark, a score and an exam are.
function workedOn(rows, subject, planSemester) {
  const ids = new Set(rows.assignments.filter((a) => a.subjectId === subject.id && (a.planSemester ?? null) === planSemester).map((a) => a.id));
  return new Set(rows.submissions.filter((r) => ids.has(r.assignmentId) && Number.isInteger(r.points)).map((r) => r.studentId));
}

// The numbers of a half that is not the current one, counted from the pairs, marks and results that belong to it.
// -> [{ id, fullName, units, semester, complete, admitted, attempts, traced }]: every active student of the group, then the others with a
// trace (`also`: more of them).
export function pastStudents(rows, platform, subject, planSemester, scheme, split, also = new Set()) {
  const keyed = [];
  for (const p of rows.pairs) {
    if (p.subjectId !== subject.id) continue;
    const key = pairKeyOf(rows, p);
    if (key && key.planSemester === planSemester) keyed.push({ pair: p, unit: key.unit });
  }
  const first = firstPairId(keyed.map((k) => k.pair));
  const forCount = keyed.map((k) => ({ id: k.pair.id, status: k.pair.status, lessonType: k.pair.lessonType, unit: k.unit, first: k.pair.id === first }));
  const pairIds = new Set(keyed.map((k) => k.pair.id));
  const units = closedUnitsOf(rows.closures, subject.id, planSemester).units;

  const markLists = new Map();
  for (const r of rows.attendance) {
    if (!pairIds.has(r.pairId)) continue;
    const key = r.pairId + '\n' + r.studentId;
    if (!markLists.has(key)) markLists.set(key, []);
    markLists.get(key).push(r);
  }
  const marks = new Map();              // student id -> Map(pair id -> mark)
  for (const list of markLists.values()) {
    const row = lastOf(list, 'markedAt');
    if (!marks.has(row.studentId)) marks.set(row.studentId, new Map());
    marks.get(row.studentId).set(row.pairId, { status: row.status, noCoat: row.noCoat === true, activity: row.activity });
  }

  const unitLists = new Map();
  for (const r of rows.unitResults) {
    if (r.subjectId !== subject.id || (r.planSemester ?? null) !== planSemester) continue;
    const key = r.studentId + '\n' + r.unit;
    if (!unitLists.has(key)) unitLists.set(key, []);
    unitLists.get(key).push(r);
  }
  const unitRows = new Map();           // student id -> Map(unit -> row)
  for (const list of unitLists.values()) {
    const row = lastOf(list, 'updatedAt');
    if (!unitRows.has(row.studentId)) unitRows.set(row.studentId, new Map());
    unitRows.get(row.studentId).set(row.unit, row);
  }

  const { attempts } = examRowsOf(rows, subject.id, planSemester);
  const traced = new Set([...marks.keys(), ...unitRows.keys(), ...attempts.keys(), ...also]);
  const byName = (a, b) => compareNames(a.fullName, b.fullName) || cmp(a.id, b.id);
  // Like the ledger: every active student of the group is listed (with or without a trace), the others only with a trace.
  const own = (s) => s.groupId === subject.groupId && s.active === true;
  const listed = rows.students.filter(own).sort(byName);
  const rest = rows.students.filter((s) => !own(s) && traced.has(s.id)).sort(byName);
  const nowMs = platform.now();

  return [...listed, ...rest].map((s) => {
    const selfWork = selfWorkOf(rows, subject, planSemester, s.id, nowMs, scheme.self);
    const r = studentResults({ pairs: forCount, marks: marks.get(s.id) || new Map(), unitRows: unitRows.get(s.id) || new Map(), units, scheme, split, selfWork });
    return { id: s.id, fullName: s.fullName, units: r.units, semester: r.semester, complete: r.complete, admitted: r.admitted, attempts: attempts.get(s.id) || [], traced: traced.has(s.id) };
  });
}

// -> Map(studentId -> { units, semester, complete, admitted, attempts, traced })
// The current half (a subject of the current year, `planSemester` as in its journal) gives the numbers of the journal and the ledger.
export function countHalf(rows, platform, subject, planSemester, { scheme, split }) {
  const year = yearOf(readSettings(rows.settings).semesterStart);
  const worked = workedOn(rows, subject, planSemester);
  if (year === null || (subject.year ?? year) === year) {
    const view = journalView(rows, platform, subject.id, OFFICE, { rules: { scheme, split } });
    if (view.subject.planSemester === planSemester) {
      const { attempts } = examRowsOf(rows, subject.id, planSemester);
      const traced = new Set([
        ...Object.values(view.marks).flatMap((byStudent) => Object.keys(byStudent)),
        ...rows.unitResults.filter((r) => r.subjectId === subject.id && (r.planSemester ?? null) === planSemester).map((r) => r.studentId),
        ...attempts.keys(), ...worked,
      ]);
      return new Map(view.students.map((s) => {
        const r = view.results[s.id];
        return [s.id, { units: r.units, semester: r.semester, complete: r.complete, admitted: r.admitted, attempts: attempts.get(s.id) || [], traced: traced.has(s.id) }];
      }));
    }
  }
  return new Map(pastStudents(rows, platform, subject, planSemester, scheme, split, worked).map(({ id, fullName, ...numbers }) => [id, numbers]));
}

// A retake or an approved request reaches the saved row. `rows` hold what was just written; changes: [{ unit, field }].
// The row is always stamped with `at`, changed or not: the upgrade takes only what was written later, so a restart moves no number.
// No saved final or no row of the student -> null. -> the row
export function refreshFinal(store, platform, rows, { subject, planSemester, studentId, changes, at }) {
  const saved = savedFinal(rows, subject.id, planSemester);
  const row = saved && saved.byStudent.get(studentId);
  if (!row) return null;
  let named = [];
  if (changes.length > 0) {
    const counted = countHalf(rows, platform, subject, planSemester, saved.rules).get(studentId);
    const kept = new Set(JSON.parse(row.units || '[]').map((u) => u.unit));
    named = changes.map(({ unit, field }) => {
      const now = kept.has(unit) ? counted?.units.find((u) => u.unit === unit) : undefined;
      if (!now) throw new AppError('invalid', { fields: [{ field: 'unit', code: 'bad_value' }] });
      return { unit, field, value: now[field], ...(field === 'current' ? { manual: now.manual } : {}) };
    });
  }
  const attempts = examRowsOf(rows, subject.id, planSemester).attempts.get(studentId) || [];
  const next = recount(row, { changes: named, attempts }, saved.rules);
  return store.updateMany('finalResults', [{ id: row.id, patch: { ...next, savedAt: at } }])[0];
}
