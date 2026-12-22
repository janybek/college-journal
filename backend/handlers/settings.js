import { AppError } from '../../core/errors.js';
import { relayout } from '../scheduleData.js';
import { closedUnitsOf } from '../../core/ledger.js';
import { syllabusFor } from '../../core/syllabus.js';
import { switchKind, halfOrder, yearOf } from '../../core/year.js';
import { settleLessons } from '../lessonSettle.js';
import { PREV_HALF_TO, backOf, halfKey, halfRows, hasData, keptFor, ofYear, switchInfo } from '../halfData.js';
import {
  DEFAULT_BELLS, PAIR_MINUTES, readSettings, validateSettings, settingsToRows, readExtra, validateExtra, extraToRows, inExam,
  readPrevHalf, prevHalfRow,
} from '../../core/settings.js';

// The answer of settings.get; the sheets behind `back` are read only when a previous half is kept.
function answer(rows, settings, extra) {
  return { settings, extra, year: yearOf(settings.semesterStart), back: backOf(rows, settings) };
}

function get(data, ctx) {
  const rows = halfRows(ctx.store);
  return { ...answer(rows, readSettings(rows.settings), readExtra(rows.settings)), defaultBells: DEFAULT_BELLS, pairMinutes: PAIR_MINUTES };
}

// The extra object must be a plain object whose dates, when given, are strings: validateExtra reads anything else as
// "empty", which would silently wipe the credit week that is saved.
function checkExtraShape(extra) {
  if (extra === null || typeof extra !== 'object' || Array.isArray(extra)) throw new AppError('bad_request');
  return ['examStart', 'examEnd']
    .filter((field) => extra[field] !== undefined && typeof extra[field] !== 'string')
    .map((field) => ({ field, code: 'bad_value' }));
}

// A held pair of a unit that is closed in the current half must stay inside the semester dates.
function cutsClosedUnit(pairs, rows, settings) {
  const closed = new Map();
  const subjects = new Map(rows.subjects.map((s) => [s.id, s]));
  const topics = new Map(rows.topics.map((t) => [t.id, t]));
  for (const pair of pairs) {
    if (pair.status !== 'closed' || (pair.date >= settings.semesterStart && pair.date <= settings.semesterEnd)) continue;
    const topic = topics.get(pair.topicId);
    const subject = subjects.get(pair.subjectId);
    if (!topic || !Number.isInteger(topic.unit) || !subject) continue;
    if (!closed.has(subject.id)) {
      const syllabus = syllabusFor(subject, rows.syllabi, settings.semester, rows.syllabusLines);
      const planSemester = syllabus && Number.isInteger(syllabus.planSemester) ? syllabus.planSemester : null;
      closed.set(subject.id, closedUnitsOf(rows.closures, subject.id, planSemester).units);
    }
    if (closed.get(subject.id).includes(topic.unit)) return true;
  }
  return false;
}

// Updates the row of each key whose value changed, adds missing keys; one batch each. -> the rows of the sheet as they are now
function writeSettings(store, rowsNow, entries) {
  const existing = new Map();
  for (const row of rowsNow) if (!existing.has(row.key)) existing.set(row.key, row);
  const updates = [];
  const inserts = [];
  for (const { key, value } of entries) {
    const row = existing.get(key);
    if (!row) inserts.push({ key, value });
    else if (row.value !== value) updates.push({ id: row.id, patch: { value } });
  }
  if (updates.length > 0) store.updateMany('settings', updates);
  if (inserts.length > 0) store.insertMany('settings', inserts);
  const patched = new Map(updates.map((u) => [u.id, u.patch]));
  return [...rowsNow.map((r) => (patched.has(r.id) ? { ...r, ...patched.get(r.id) } : r)), ...inserts];
}

// The kind of the change of the half (core/year.js); the data of the year is read only when the half changes.
function kindOf(rows, before, settings) {
  const year = yearOf(before.semesterStart);
  if (year === null) return 'first';
  const from = { year, semester: before.semester };
  const to = { year: yearOf(settings.semesterStart), semester: settings.semester };
  if (halfOrder(from) === halfOrder(to)) return 'same';
  const ids = (list) => new Set(list.map((s) => s.id));
  const mine = ids(ofYear(rows.subjects, year));
  const target = to.year === year ? mine : ids(rows.subjects.filter((s) => s.year === to.year));
  return switchKind({
    before: from, after: to, prev: readPrevHalf(rows.settings),
    yearHasData: hasData(rows, mine, null),
    targetHasSubjects: target.size > 0,
    targetHasData: hasData(rows, target, settings, before),
  });
}

// Settles the started pairs of the subjects of `year` before the half is left (of other years nothing is written).
function settleYear(store, platform, rows, year) {
  const mine = new Set(ofYear(rows.subjects, year).map((s) => s.id));
  const own = rows.pairs.filter((p) => mine.has(p.subjectId));
  const settled = new Map(settleLessons(store, platform, { pairs: own }).pairs.map((p) => [p.id, p]));
  rows.pairs = rows.pairs.map((p) => settled.get(p.id) ?? p);
}

// Lays the syllabi over the pairs of the subjects of the year of `settings` only.
function layYear(store, rows, settings) {
  const { syllabi, syllabusLines, topics, pairs } = rows;
  const subjects = ofYear(rows.subjects, yearOf(settings.semesterStart));
  rows.pairs = relayout(store, null, { subjects, syllabi, syllabusLines, topics, pairs, settings }).pairs;
}

// `extra` (the credit week and the college name) is saved only when the request has it, or when the half is switched.
function save(data, ctx) {
  const { store } = ctx;
  const hasExtra = data.extra !== undefined;
  const { value, errors } = validateSettings(data.settings);
  const shapeErrors = hasExtra ? checkExtraShape(data.extra) : [];
  const rows = halfRows(store);
  const rowsNow = rows.settings;
  const before = readSettings(rowsNow);
  const settings = { ...before, ...value };
  const kind = errors.length > 0 ? null : kindOf(rows, before, settings);
  // before the field errors: the form sends the current credit week with a past half
  if (kind === 'past') throw new AppError('past_half');
  const old = readExtra(rowsNow);
  let extraInput = hasExtra ? data.extra : old;
  // The credit week of the half being left goes with it: the form sends it along with the new dates.
  if (kind === 'switch' && ['examStart', 'examEnd'].every((k) => String(extraInput[k] ?? '').trim() === old[k])) {
    extraInput = { ...extraInput, examStart: '', examEnd: '' };
  }
  const extraCheck = validateExtra(extraInput, settings);
  const all = [...errors, ...shapeErrors, ...extraCheck.errors.filter((e) => !shapeErrors.some((s) => s.field === e.field))];
  if (all.length > 0) throw new AppError('invalid', { fields: all });
  const extra = hasExtra || kind === 'switch' ? extraCheck.value : old;

  const year = yearOf(before.semesterStart);
  const next = yearOf(settings.semesterStart);
  const datesMoved = ['semesterStart', 'semesterEnd'].some((k) => before[k] !== settings[k]);
  const moved = datesMoved || before.semester !== settings.semester;
  if (kind === 'switch' && data.confirm !== true) {
    throw new AppError('needs_confirm', { fields: [{ field: 'half', code: 'switch', year: next, semester: settings.semester, ...switchInfo(rows, before, year) }] });
  }
  if (kind === 'same' && datesMoved) {
    const { pairs, syllabi, syllabusLines, topics, closures } = rows;
    const subjects = ofYear(rows.subjects, year);
    if (cutsClosedUnit(pairs, { subjects, syllabi, syllabusLines, topics, closures }, settings)) throw new AppError('unit_closed');
  }

  // Which subjects get a year: the ones without it, and after a typo in the year (`fix`) all of the current one.
  let stamped = [];
  let stamp = null;
  if (kind === 'first') [stamped, stamp] = [rows.subjects.filter((s) => s.year === null), next];
  if (kind === 'switch') [stamped, stamp] = [rows.subjects.filter((s) => s.year === null), year];
  if (kind === 'fix' && next !== year) [stamped, stamp] = [ofYear(rows.subjects, year), next];

  if (kind === 'switch') settleYear(store, ctx.platform, rows, year);
  if (stamped.length > 0) {
    store.updateMany('subjects', stamped.map((s) => ({ id: s.id, patch: { year: stamp } })));
    const ids = new Set(stamped.map((s) => s.id));
    rows.subjects = rows.subjects.map((s) => (ids.has(s.id) ? { ...s, year: stamp } : s));
  }
  // The previous half kept for the way back. A return to it by dates forgets it; an empty half being left (a typo in the year) does
  // not replace the one that is still right before the new half.
  let left = [];
  if (kind === 'switch') {
    const kept = readPrevHalf(rowsNow);
    const steps = kept ? halfOrder({ year: next, semester: settings.semester }) - halfOrder(kept) : null;
    const mine = new Set(ofYear(rows.subjects, year).map((s) => s.id));
    if (steps === 0) left = [prevHalfRow(null)];
    else if (steps !== 1 || hasData(rows, mine, before, kept)) left = [prevHalfRow({
      year, semester: before.semester, semesterStart: before.semesterStart, semesterEnd: before.semesterEnd, holidays: before.holidays,
      examStart: old.examStart, examEnd: old.examEnd,
    })];
  }
  // The way back follows the half: after a switch, and after a typo corrected without one.
  if (kind === 'switch' || (kind === 'fix' && keptFor(rowsNow, before))) left.push({ key: PREV_HALF_TO, value: halfKey(settings) });
  rows.settings = writeSettings(store, rowsNow, [...settingsToRows(value), ...(hasExtra || kind === 'switch' ? extraToRows(extra) : []), ...left]);
  if (moved) layYear(store, rows, settings);
  let examPairs = 0;
  if ((hasExtra || moved) && extra.examStart !== '') {
    const mine = new Set(ofYear(rows.subjects, next).map((s) => s.id));
    examPairs = rows.pairs.filter((p) => mine.has(p.subjectId) && p.status === 'planned' && p.changed === false && p.substitute !== true
      && inExam(p.date, extra)).length;
  }
  return { ...answer(rows, settings, extra), examPairs };
}

// 'settings.restoreHalf' {}: the dates, the half, the holidays and the credit week of before the switch; the bells and the name stay.
function restoreHalf(data, ctx) {
  const { store } = ctx;
  const rows = halfRows(store);
  const rowsNow = rows.settings;
  const before = readSettings(rowsNow);
  if (!backOf(rows, before)) throw new AppError('past_half');
  const prev = readPrevHalf(rowsNow);
  const value = { semesterStart: prev.semesterStart, semesterEnd: prev.semesterEnd, holidays: prev.holidays, semester: prev.semester };
  const settings = { ...before, ...value };
  const extra = { ...readExtra(rowsNow), examStart: prev.examStart, examEnd: prev.examEnd };
  rows.settings = writeSettings(store, rowsNow, [...settingsToRows(value), ...extraToRows(extra), prevHalfRow(null)]);
  settleYear(store, ctx.platform, rows, prev.year);
  layYear(store, rows, settings);
  return { ...answer(rows, settings, extra), defaultBells: DEFAULT_BELLS, pairMinutes: PAIR_MINUTES };
}

export const settingsHandlers = {
  'settings.get': get,
  'settings.save': save,
  'settings.restoreHalf': restoreHalf,
};
