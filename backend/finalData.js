// The numbers of a half counted from the journal rows, and the update of a saved final row.
// journalData.js and ledgerData.js do not import this file (they would make an import circle); it reads them.
import { readSettings } from '../core/settings.js';
import { syllabusFor } from '../core/syllabus.js';
import { inSemester } from '../core/topics.js';
import { compareNames } from '../core/names.js';
import { closedUnitsOf } from '../core/ledger.js';
import { studentResults, firstPairId } from '../core/grades.js';
import { recount } from '../core/finals.js';
import { yearOf } from '../core/year.js';
import { examRowsOf } from './ledgerData.js';
import { journalView, lastOf, pairKeyOf, selfWorkOf } from './journalData.js';
import { savedFinal } from './savedFinals.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const OFFICE = { id: '', roles: ['admin'] };
const unitOut = (u) => ({ unit: u.unit, current: u.current, manual: u.manual, self: u.self, control: u.control, total: u.total });

// The half of the plan of the syllabus in force of the subject, or null.
function halfInForce(rows, subject) {
  const syllabus = syllabusFor(subject, rows.syllabi, readSettings(rows.settings).semester, rows.syllabusLines);
  return syllabus && Number.isInteger(syllabus.planSemester) ? syllabus.planSemester : null;
}

// Marks of the students of the pairs `pairIds`: Map(student id -> Map(pair id -> mark)); and the student ids that have a unit row or an attempt.
function marksOf(rows, pairIds) {
  const lists = new Map();
  for (const r of rows.attendance) {
    if (!pairIds.has(r.pairId)) continue;
    const key = r.pairId + '\n' + r.studentId;
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push(r);
  }
  const marks = new Map();
  for (const list of lists.values()) {
    const row = lastOf(list, 'markedAt');
    if (!marks.has(row.studentId)) marks.set(row.studentId, new Map());
    marks.get(row.studentId).set(row.pairId, { status: row.status, noCoat: row.noCoat === true, activity: row.activity });
  }
  return marks;
}

function unitRowsOf(rows, subject, planSemester) {
  const lists = new Map();
  for (const r of rows.unitResults) {
    if (r.subjectId !== subject.id || (r.planSemester ?? null) !== planSemester) continue;
    const key = r.studentId + '\n' + r.unit;
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push(r);
  }
  const unitRows = new Map();           // student id -> Map(unit -> row)
  for (const list of lists.values()) {
    const row = lastOf(list, 'updatedAt');
    if (!unitRows.has(row.studentId)) unitRows.set(row.studentId, new Map());
    unitRows.get(row.studentId).set(row.unit, row);
  }
  return unitRows;
}

// The numbers of a half that is not the current one, counted from the pairs, marks and results that belong to it.
// -> [{ id, fullName, units, semester, complete, admitted, attempts, traced }]: every active student of the group (with or without a trace), the others only with a trace.
export function pastHalf(rows, platform, subject, planSemester, scheme, split) {
  const keyed = [];
  for (const p of rows.pairs) {
    if (p.subjectId !== subject.id) continue;
    const key = pairKeyOf(rows, p);
    if (key && key.planSemester === planSemester) keyed.push({ pair: p, unit: key.unit });
  }
  const first = firstPairId(keyed.map((k) => k.pair));
  const forCount = keyed.map((k) => ({ id: k.pair.id, status: k.pair.status, lessonType: k.pair.lessonType, unit: k.unit, first: k.pair.id === first }));
  const units = closedUnitsOf(rows.closures, subject.id, planSemester).units;
  const marks = marksOf(rows, new Set(keyed.map((k) => k.pair.id)));
  const unitRows = unitRowsOf(rows, subject, planSemester);
  const { attempts } = examRowsOf(rows, subject.id, planSemester);
  const traced = new Set([...marks.keys(), ...unitRows.keys(), ...attempts.keys()]);
  const byName = (a, b) => compareNames(a.fullName, b.fullName) || cmp(a.id, b.id);
  const own = (s) => s.groupId === subject.groupId && s.active === true;
  const listed = rows.students.filter(own).sort(byName);
  const rest = rows.students.filter((s) => !own(s) && traced.has(s.id)).sort(byName);
  const nowMs = platform.now();

  return [...listed, ...rest].map((s) => {
    const selfWork = selfWorkOf(rows, subject, planSemester, s.id, nowMs, scheme.self);
    const r = studentResults({ pairs: forCount, marks: marks.get(s.id) || new Map(), unitRows: unitRows.get(s.id) || new Map(), units, scheme, split, selfWork });
    return {
      id: s.id, fullName: s.fullName, units: r.units.map(unitOut), semester: r.semester, complete: r.complete, admitted: r.admitted,
      attempts: attempts.get(s.id) || [], traced: traced.has(s.id),
    };
  });
}

// The numbers of the current half: the journal itself, by the given rules.
function currentHalf(rows, platform, subject, planSemester, rules) {
  const settings = readSettings(rows.settings);
  const view = journalView(rows, platform, subject.id, OFFICE, { rules });
  const pairIds = new Set(rows.pairs.filter((p) => p.subjectId === subject.id && inSemester(p.date, settings)).map((p) => p.id));
  const marks = marksOf(rows, pairIds);
  const unitRows = unitRowsOf(rows, subject, planSemester);
  const { attempts } = examRowsOf(rows, subject.id, planSemester);
  return view.students.map((s) => {
    const r = view.results[s.id];
    return {
      id: s.id, fullName: s.fullName, units: r.units.map(unitOut), semester: r.semester, complete: r.complete, admitted: r.admitted,
      attempts: attempts.get(s.id) || [], traced: marks.has(s.id) || unitRows.has(s.id) || attempts.has(s.id),
    };
  });
}

// rows: the ledger tables (LEDGER_TABLES, settled or not). -> Map(student id -> { units, semester, complete, admitted, attempts, traced })
// The current half of a subject of the current year gives the numbers of the ledger; any other half is counted from its own pairs.
export function countHalf(rows, platform, subject, planSemester, { scheme, split }) {
  const settings = readSettings(rows.settings);
  const current = halfInForce(rows, subject) === (planSemester ?? null)
    && (!Number.isInteger(subject.year) || subject.year === yearOf(settings.semesterStart));
  const list = current ? currentHalf(rows, platform, subject, planSemester ?? null, { scheme, split }) : pastHalf(rows, platform, subject, planSemester ?? null, scheme, split);
  return new Map(list.map(({ id, ...rest }) => [id, rest]));
}

// The unit and the field a request of the journal changes: [{ unit, field }] (the exam changes the attempts only).
export function requestChanges(request) {
  const unit = Number.isInteger(request.unit) ? request.unit : null;
  if (request.kind === 'current' || request.kind === 'self' || request.kind === 'control') return unit === null ? [] : [{ unit, field: request.kind }];
  if (request.kind === 'mark') return unit === null ? [] : [{ unit, field: 'current' }];
  if (request.kind === 'work') return unit === null ? [] : [{ unit, field: 'self' }];
  return [];
}

const FIELDS = ['units', 'semester', 'admitted', 'attempts', 'status', 'exam', 'total', 'word'];

// rows: the ledger tables after the write of the action, plus `finalResults`; changes: [{ unit, field }].
// The named fields of the units come from the numbers of the half by the rules of the row; the rest is counted again from the row. Writes only a changed row.
// `counts` (a Map of countHalf) saves the second counting of many rows of one subject. -> the row | null (no saved result of the student)
export function refreshFinal(store, platform, rows, { subject, planSemester, studentId, changes, at, counts = null }) {
  const saved = savedFinal(rows, subject.id, planSemester);
  const row = saved ? saved.byStudent.get(studentId) : undefined;
  if (!row) return null;
  const all = counts || countHalf(rows, platform, subject, planSemester, saved.rules);
  const c = all.get(studentId);
  const values = [];
  if (c) {
    for (const ch of changes) {
      const u = c.units.find((x) => x.unit === ch.unit);
      if (!u) continue;
      values.push(ch.field === 'current' ? { unit: ch.unit, field: 'current', value: u.current, manual: u.manual } : { unit: ch.unit, field: ch.field, value: u[ch.field] });
    }
  }
  const next = recount(row, { changes: values, attempts: c ? c.attempts : undefined }, saved.rules);
  if (FIELDS.every((f) => next[f] === row[f] || (next[f] === null && (row[f] === null || row[f] === undefined)))) return null;
  const [updated] = store.updateMany('finalResults', [{ id: row.id, patch: { ...next, savedAt: at } }]);
  return updated;
}
