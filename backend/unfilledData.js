// What a teacher has not filled: the held pairs without marks and the units without results. The numbers of the card of the staff (dirStaff.js)
// and of the home screen of the office are these. Read-only.
import { compareNames } from '../core/names.js';
import { roleList, unfilledPair, unitGap } from '../core/progress.js';
import { halfOf, subjectProgress } from './progressData.js';
import { pairUnitClosed } from './journalData.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const UNFILLED_SHEETS = ['subjects', 'groups', 'rooms', 'weekTemplate', 'pairs', 'settings', 'syllabi', 'syllabusLines', 'students', 'topics',
  'attendance', 'unitResults', 'assignments', 'submissions', 'closures'];

// rows: the sheets of UNFILLED_SHEETS (read by readSheets). clock: { today, time, settings, scheme }.
export function unfilledOf(rows, platform, user, teacherId, { today, time, settings, scheme }) {
  const subjects = new Map(rows.subjects.map((s) => [s.id, s]));
  const groupName = new Map(rows.groups.map((g) => [g.id, g.name]));
  const gname = (groupId) => groupName.get(groupId) || '';
  const pairs = rows.pairs
    .filter((p) => p.teacherId === teacherId && unfilledPair(p, { today, time, settings }) && !pairUnitClosed(rows, subjects.get(p.subjectId), p))
    .sort((a, b) => cmp(b.date, a.date) || b.slot - a.slot)
    .map((p) => ({
      pairId: p.id, subjectId: p.subjectId, date: p.date, slot: p.slot, startTime: p.startTime,
      groupName: gname(p.groupId), subjectName: subjects.get(p.subjectId)?.name || '',
    }));
  const units = [];
  const mine = rows.subjects.filter((s) => s.teacherId === teacherId);
  for (const s of [...mine].sort((a, b) => compareNames(a.name, b.name) || compareNames(gname(a.groupId), gname(b.groupId)))) {
    if (halfOf(rows, s, settings) === null) continue;
    const progress = subjectProgress(rows, platform, s, user);
    for (const unit of progress.units) {
      const gap = unitGap({ unit, pairs: progress.pairs, closedUnits: progress.closedUnits, students: progress.students, today, time, scheme });
      if (gap) units.push({ subjectId: s.id, name: s.name, groupName: gname(s.groupId), unit: gap.unit, control: gap.control, self: gap.self });
    }
  }
  return { pairs, units };
}

// -> [{ staffId, pairs, units }] of every teacher (role `teacher`, as in the card) with something unfilled. rows.staff is the sheet of the staff.
export function unfilledCounts(rows, platform, user, clock) {
  const out = [];
  for (const person of rows.staff) {
    if (!roleList(person.roles).includes('teacher')) continue;
    const { pairs, units } = unfilledOf(rows, platform, user, person.id, clock);
    if (pairs.length + units.length > 0) out.push({ staffId: person.id, pairs: pairs.length, units: units.length });
  }
  return out;
}
