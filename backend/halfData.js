// The data of one half of the year: has anything been done in it, what the switch of the half leaves unfinished, and whether the
// previous half can be brought back. No Node or Apps Script objects here.
import { OPEN_REQUESTS } from '../core/schema.js';
import { inSemester } from '../core/topics.js';
import { semesterHalf, syllabusFor } from '../core/syllabus.js';
import { compareNames } from '../core/names.js';
import { readPrevHalf } from '../core/settings.js';
import { halfOrder, yearOf } from '../core/year.js';
import { FINAL_UNIT } from '../core/ledger.js';
import { closedOfSubject } from './journalData.js';
import { isLiveRequest } from './requestData.js';

const TABLES = ['settings', 'subjects', 'groups', 'staff', 'pairs', 'topics', 'syllabi', 'syllabusLines', 'unitResults', 'assignments',
  'closures', 'subjectExams', 'examAttempts', 'finalResults', 'requests'];
// The records of a half besides the pairs, with the column that dates a row without a semester of the plan.
const RECORDS = [['unitResults', 'updatedAt'], ['assignments', 'createdAt'], ['closures', 'closedAt'], ['subjectExams', 'updatedAt'], ['examAttempts', 'updatedAt']];

// Every sheet is read on the first use and once.
export function halfRows(store) {
  const rows = {};
  for (const name of TABLES) {
    const keep = (value) => Object.defineProperty(rows, name, { configurable: true, enumerable: true, writable: true, value });
    Object.defineProperty(rows, name, { configurable: true, enumerable: true, get: () => { const list = store.list(name); keep(list); return list; }, set: keep });
  }
  return rows;
}

// The subjects of a study year; one without a year counts as of any. `year` null: all.
export const ofYear = (subjects, year) => subjects.filter((s) => year === null || s.year === null || s.year === year);

// half, other: { semester, semesterStart, semesterEnd } | null; half null: the whole year. A pair (and a record without a semester of
// the plan) dated inside both halves is of `half` only when its topic is; without a topic it is of `other`.
export function hasData(rows, subjectIds, half, other = null) {
  const byDate = (date) => inSemester(date, half) && !(other && inSemester(date, other));
  const ofTopic = (pair) => {
    const topic = rows.topics.find((t) => t.id === pair.topicId);
    return !!topic && rows.syllabi.find((s) => s.id === topic.syllabusId)?.semester === half.semester;
  };
  const held = rows.pairs.some((p) => subjectIds.has(p.subjectId) && p.status !== 'planned' && p.status !== 'cancelled'
    && (!half || byDate(p.date) || (inSemester(p.date, half) && ofTopic(p))));
  return held || RECORDS.some(([table, stamp]) => rows[table].some((r) => subjectIds.has(r.subjectId)
    && (!half || (Number.isInteger(r.planSemester) ? semesterHalf(r.planSemester) === half.semester : byDate(String(r[stamp]).slice(0, 10))))));
}

// What the half being left (`settings`, of the study year `year`) leaves unfinished.
export function switchInfo(rows, settings, year) {
  const subjects = ofYear(rows.subjects, year);
  const nameOf = (list, id, field) => list.find((r) => r.id === id)?.[field] ?? '';
  const unclosed = subjects.filter((subject) => {
    const all = rows.pairs.filter((p) => p.subjectId === subject.id && inSemester(p.date, settings));
    return all.some((p) => p.status !== 'cancelled') && !closedOfSubject(rows, subject, settings, all).closed.final;
  }).map((s) => ({ groupName: nameOf(rows.groups, s.groupId, 'name'), name: s.name, teacherName: nameOf(rows.staff, s.teacherId, 'fullName') }))
    .sort((a, b) => compareNames(a.groupName, b.groupName) || compareNames(a.name, b.name));
  const inForce = new Set(rows.closures.filter((c) => c.unit === FINAL_UNIT && c.reopenedAt === '').map((c) => c.id));
  const noExam = rows.finalResults.filter((r) => inForce.has(r.closureId) && r.year === year && r.half === settings.semester && r.status === 'none').length;
  const requests = rows.requests.filter((r) => OPEN_REQUESTS.includes(r.status)
    && isLiveRequest(r, rows.subjects.find((s) => s.id === r.subjectId), { year, semester: settings.semester })).length;
  return { unclosed, noExam, requests };
}

export const PREV_HALF_TO = 'prevHalfTo';
export const halfKey = (settings) => String(halfOrder({ year: yearOf(settings.semesterStart), semester: settings.semester }));
export const keptFor = (rows, settings) => rows.find((r) => r.key === PREV_HALF_TO)?.value === halfKey(settings);

// The previous half, while nothing is done in the current one. -> { year, semester, start, end } | null
export function backOf(rows, settings) {
  const prev = readPrevHalf(rows.settings);
  // Only from the half the row was kept for: an older version moves the half and leaves both rows as they were.
  if (!prev || !keptFor(rows.settings, settings)) return null;
  const current = new Set(ofYear(rows.subjects, yearOf(settings.semesterStart)).map((s) => s.id));
  if (hasData(rows, current, settings, prev)) return null;
  // Closings, unit results and exam rows are looked up by the semester of the plan: a syllabus that changed it since would lose them from
  // sight. A row without one is of the previous half unless it is dated before that half.
  const before = new Map(ofYear(rows.subjects, prev.year).map((s) => [s.id, s]));
  const stored = [...rows.closures.filter((c) => c.reopenedAt === ''), ...rows.unitResults, ...rows.subjectExams, ...rows.examAttempts];
  const lost = stored.some((r) => {
    const subject = before.get(r.subjectId);
    if (!subject) return false;
    const number = Number.isInteger(r.planSemester) ? r.planSemester : null;
    if (number === null ? String(r.closedAt ?? r.updatedAt).slice(0, 10) < prev.semesterStart : semesterHalf(number) !== prev.semester) return false;
    const syllabus = syllabusFor(subject, rows.syllabi, prev.semester, rows.syllabusLines);
    return !!syllabus && (syllabus.planSemester ?? null) !== number;
  });
  return lost ? null : { year: prev.year, semester: prev.semester, start: prev.semesterStart, end: prev.semesterEnd };
}
