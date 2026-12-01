// The home screen of the office (admin, deanery, vice-rector): the first steps, requests, syllabi, unfilled and the pairs of today in one read-only request.
// The numbers are those of the screens (requestQueue, documentsBoard, unfilledOf); nothing is settled or written.
import { can } from '../core/permissions.js';
import { localDate, localTime } from '../core/dates.js';
import { readSettings } from '../core/settings.js';
import { readScheme } from '../core/scoring.js';
import { compareNames } from '../core/names.js';
import { pairPhase, setupOf, setupSteps } from '../core/home.js';
import { readSheets } from './progressData.js';
import { readOnce } from './readOnce.js';
import { requestQueue } from './requestData.js';
import { documentsBoard } from './documentsData.js';
import { UNFILLED_SHEETS, unfilledCounts, unfilledOf } from './unfilledData.js';
import { workOverview } from './workData.js';

const SHEETS = [...UNFILLED_SHEETS, 'staff', 'disciplines'];
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function homeOffice(rawStore, platform, user) {
  const store = readOnce(rawStore);
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const nowMs = platform.now();
  const today = localDate(nowMs);
  const time = localTime(nowMs);
  const rows = readSheets(store, SHEETS);
  const settings = readSettings(rows.settings);
  const scheme = readScheme(rows.settings);

  let queue = null;
  if (can(roles, 'request.queue')) {
    const q = requestQueue(store, platform, user);
    queue = { waiting: q.waiting, first: q.requests.filter((r) => r.can.decide).slice(0, 2).map((r) => ({ kind: r.kind, studentName: r.studentName })) };
  }
  let syllabi = null;
  if (can(roles, 'docs.syllabi')) {
    const board = documentsBoard(store, platform, user);
    syllabi = {
      development: board.development.filter((r) => r.dueDate !== '').map((r) => ({ disciplineId: r.disciplineId, disciplineName: r.disciplineName, dueDate: r.dueDate })),
      review: board.review.map((r) => ({ disciplineId: r.disciplineId, disciplineName: r.disciplineName, reviewDue: r.reviewDue })),
    };
  }
  let unfilled = null;
  if (can(roles, 'dir.person', 'staff')) {
    const names = new Map(rows.staff.map((p) => [p.id, p.fullName]));
    unfilled = unfilledCounts(rows, platform, user, { today, time, settings, scheme })
      .map((x) => ({ staffId: x.staffId, fullName: names.get(x.staffId) || '', pairs: x.pairs, units: x.units }))
      .sort((a, b) => (b.pairs + b.units) - (a.pairs + a.units) || compareNames(a.fullName, b.fullName));
  }
  let pairs = null;
  if (can(roles, 'schedule.list')) {
    const groups = new Map(rows.groups.map((g) => [g.id, g.name]));
    const subjects = new Map(rows.subjects.map((s) => [s.id, s.name]));
    pairs = rows.pairs.filter((p) => p.date === today && pairPhase(p, time) !== null)
      .map((p) => ({ id: p.id, subjectId: p.subjectId, startTime: p.startTime, slot: p.slot, groupName: groups.get(p.groupId) || '', subjectName: subjects.get(p.subjectId) || '', phase: pairPhase(p, time) }))
      .sort((a, b) => a.slot - b.slot || compareNames(a.groupName, b.groupName) || cmp(a.id, b.id))
      .map(({ slot, ...p }) => p);
  }
  return {
    today, time,
    setup: can(roles, 'settings.save') ? setupOf(setupSteps({ ...rows, settings })) : null,
    requests: queue, syllabi, unfilled, pairs,
  };
}

// The home screen of a teacher: the works to check, the own unfilled and the own syllabus deadlines. Only what is the user's own.
export function homeTeacher(rawStore, platform, user) {
  const store = readOnce(rawStore);
  const nowMs = platform.now();
  const today = localDate(nowMs);
  const time = localTime(nowMs);
  const rows = readSheets(store, [...UNFILLED_SHEETS, 'staff']);
  const clock = { today, time, settings: readSettings(rows.settings), scheme: readScheme(rows.settings) };
  const toCheck = workOverview(store, platform, user).subjects.filter((x) => x.own && x.toCheck > 0)
    .map((x) => ({ subjectId: x.subjectId, name: x.name, groupName: x.groupName, toCheck: x.toCheck }));
  const syllabi = documentsBoard(store, platform, user).development.filter((r) => r.responsibleId === user.id)
    .map((r) => ({ disciplineId: r.disciplineId, disciplineName: r.disciplineName, dueDate: r.dueDate, state: r.state }));
  return { today, time, toCheck, unfilled: unfilledOf(rows, platform, user, user.id, clock), syllabi };
}
