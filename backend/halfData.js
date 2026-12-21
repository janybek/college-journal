// The half of the year as the settings see it: is there any data in it, what the switch to the next one leaves unclosed, the way back.
// Every function gets the sheets already read (rows); nothing is read or written here. No Node or Apps Script objects here.
import { syllabusFor, semesterHalf } from '../core/syllabus.js';
import { isDate } from '../core/dates.js';
import { readPrevHalf } from '../core/settings.js';
import { yearOf } from '../core/year.js';
import { closedOfSubject } from './journalData.js';
import { isLiveRequest } from './requestData.js';

// A subject with an empty year belongs to the current year.
export const visibleIn = (subject, year) => !Number.isInteger(subject.year) || subject.year === year;

const inRange = (date, h) => date >= h.semesterStart && date <= h.semesterEnd;
const dayOf = (row) => {
  for (const key of ['date', 'createdAt', 'closedAt', 'updatedAt']) {
    if (typeof row[key] === 'string' && isDate(row[key].slice(0, 10))) return row[key].slice(0, 10);
  }
  return '';
};

// The half a topic belongs to (the half of its syllabus); null: no topic or no syllabus.
function topicHalf(rows, topicId) {
  if (!topicId) return null;
  const topic = (rows.topics || []).find((t) => t.id === topicId);
  const syllabus = topic ? (rows.syllabi || []).find((s) => s.id === topic.syllabusId) : null;
  if (!syllabus) return null;
  if (Number.isInteger(syllabus.planSemester)) return semesterHalf(syllabus.planSemester);
  return syllabus.semester === 1 || syllabus.semester === 2 ? syllabus.semester : null;
}

// half, other: { semester, semesterStart, semesterEnd } | null; half null: the whole year. Is there a trace of work in `half` of these subjects?
// A date inside both halves belongs to the half of its topic; without a topic it belongs to `other` (the half that was before).
export function hasData(rows, subjectIds, half, other = null) {
  const ids = new Set(subjectIds);
  const counts = (date, topicsHalf) => {
    if (half === null) return true;
    if (date === '') return true;                       // no date to judge by: counted, a refusal is safer than a lost sheet
    if (!inRange(date, half)) return false;
    if (other && inRange(date, other)) return topicsHalf === half.semester;
    return true;
  };
  for (const pair of rows.pairs || []) {
    if (!ids.has(pair.subjectId) || pair.status === 'planned' || pair.status === 'cancelled') continue;
    if (counts(pair.date, topicHalf(rows, pair.topicId))) return true;
  }
  const byPlan = (list) => (list || []).some((r) => {
    if (!ids.has(r.subjectId)) return false;
    if (half === null) return true;
    if (Number.isInteger(r.planSemester)) return semesterHalf(r.planSemester) === half.semester;
    return counts(dayOf(r), topicHalf(rows, r.topicId));
  });
  return ['unitResults', 'assignments', 'closures', 'subjectExams', 'examAttempts'].some((name) => byPlan(rows[name]));
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// What the switch from the half that runs leaves behind. settings: the half that runs; year: its year.
export function switchInfo(rows, settings, year) {
  const subjects = rows.subjects.filter((s) => visibleIn(s, year));
  const groupName = (id) => (rows.groups.find((g) => g.id === id) || { name: '' }).name;
  const teacherName = (id) => (rows.staff.find((s) => s.id === id) || { fullName: '' }).fullName;
  const unclosed = [];
  for (const subject of subjects) {
    const mine = rows.pairs.filter((p) => p.subjectId === subject.id);
    if (!mine.some((p) => p.status !== 'cancelled' && inRange(p.date, settings))) continue;
    if (closedOfSubject(rows, subject, settings, mine).closed.final) continue;
    unclosed.push({ groupName: groupName(subject.groupId), name: subject.name, teacherName: teacherName(subject.teacherId) });
  }
  unclosed.sort((a, b) => cmp(a.groupName, b.groupName) || cmp(a.name, b.name));
  const closures = new Map(rows.closures.filter((c) => c.reopenedAt === '').map((c) => [c.id, c]));
  const noExam = (rows.finalResults || []).filter((r) => r.status === 'none' && r.left !== true && r.year === year && r.half === settings.semester && closures.has(r.closureId)).length;
  const now = { year, semester: settings.semester };
  const requests = rows.requests.filter((r) => (r.status === 'dean' || r.status === 'prorector')
    && isLiveRequest(r, rows.subjects.find((s) => s.id === r.subjectId), now)).length;
  return { unclosed, noExam, requests };
}

// The way back to the half before the last switch: { year, semester, start, end } | null.
// Only while the half that runs has no data and no closure of the half before has lost its place (the syllabus got another plan semester).
export function backOf(rows, settings) {
  const prev = readPrevHalf(rows.settings);
  if (prev === null) return null;
  const year = yearOf(settings.semesterStart);
  const now = { semester: settings.semester, semesterStart: settings.semesterStart, semesterEnd: settings.semesterEnd };
  const ids = rows.subjects.filter((s) => visibleIn(s, year)).map((s) => s.id);
  if (hasData(rows, ids, now, { semester: prev.semester, semesterStart: prev.semesterStart, semesterEnd: prev.semesterEnd })) return null;
  for (const subject of rows.subjects.filter((s) => visibleIn(s, prev.year))) {
    const syllabus = syllabusFor(subject, rows.syllabi, prev.semester, rows.syllabusLines);
    if (!syllabus) continue;
    const plan = Number.isInteger(syllabus.planSemester) ? syllabus.planSemester : null;
    for (const c of rows.closures) {
      if (c.subjectId !== subject.id || c.reopenedAt !== '') continue;
      const own = Number.isInteger(c.planSemester) ? c.planSemester : null;
      if (own !== null && semesterHalf(own) !== prev.semester) continue;
      if (own !== plan) return null;
    }
  }
  return { year: prev.year, semester: prev.semester, start: prev.semesterStart, end: prev.semesterEnd };
}
