import { AppError } from '../../core/errors.js';
import { relayout } from '../scheduleData.js';
import { closedUnitsOf } from '../../core/ledger.js';
import { syllabusFor } from '../../core/syllabus.js';
import {
  DEFAULT_BELLS, PAIR_MINUTES, readSettings, validateSettings, settingsToRows, readExtra, validateExtra, extraToRows, inExam, readPrevHalf, prevHalfRow,
} from '../../core/settings.js';
import { switchKind, yearOf } from '../../core/year.js';
import { settleLessons } from '../lessonSettle.js';
import { backOf, hasData, switchInfo, visibleIn } from '../halfData.js';

// Every sheet is read once per request: the sheets the half of the year looks at, and the ones the window of the switch names.
const DATA = ['settings', 'subjects', 'pairs', 'topics', 'syllabi', 'syllabusLines', 'unitResults', 'assignments', 'closures', 'subjectExams', 'examAttempts'];
const INFO = ['groups', 'staff', 'requests', 'finalResults'];

function reader(store) {
  const memory = new Map();
  const read = (name) => {
    if (!memory.has(name)) memory.set(name, store.list(name));
    return memory.get(name);
  };
  read.put = (name, rows) => memory.set(name, rows);
  read.rows = (names) => Object.fromEntries(names.map((n) => [n, read(n)]));
  return read;
}

// The answer of `settings.get` and of the ones that change the half of the year: `back` only when a switch is remembered.
function answer(rows, back) {
  const settings = readSettings(rows);
  return { settings, defaultBells: DEFAULT_BELLS, pairMinutes: PAIR_MINUTES, extra: readExtra(rows), year: yearOf(settings.semesterStart), back };
}

function get(data, ctx) {
  const read = reader(ctx.store);
  const rows = read('settings');
  if (readPrevHalf(rows) === null) return answer(rows, null);
  return answer(rows, backOf(read.rows(DATA), readSettings(rows)));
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

// The kind of the change the dates and the half ask for (core/year.js). The sheets are read only when the half or the year really changes.
function kindOf(read, before, settings) {
  if (before.semesterStart === '') return 'first';
  const from = { year: yearOf(before.semesterStart), semester: before.semester };
  const to = { year: yearOf(settings.semesterStart), semester: settings.semester };
  if (from.year === to.year && from.semester === to.semester) return 'same';
  const rows = read.rows(DATA);
  const prevHalf = readPrevHalf(rows.settings);
  const idsOf = (year) => rows.subjects.filter((s) => (Number.isInteger(s.year) ? s.year === year : year === from.year)).map((s) => s.id);
  const half = (h) => ({ semester: h.semester, semesterStart: h.semesterStart, semesterEnd: h.semesterEnd });
  return switchKind({
    before: from, after: to, prev: prevHalf ? { year: prevHalf.year, semester: prevHalf.semester } : null,
    yearHasData: hasData(rows, idsOf(from.year), null),
    targetHasSubjects: rows.subjects.some((s) => s.year === to.year),
    targetHasData: hasData(rows, idsOf(to.year), half(settings), half(before)),
  });
}

// The subjects of one year (and the ones without a year) with their pairs: what the half of that year lays its topics over.
function yearRows(subjects, pairs, year) {
  const mine = subjects.filter((s) => visibleIn(s, year));
  const ids = new Set(mine.map((s) => s.id));
  return { subjects: mine, pairs: pairs.filter((p) => ids.has(p.subjectId)) };
}

// Writes the settings rows that changed (update by id, insert the missing ones); -> the rows as they stand now.
function writeRows(store, rowsNow, wanted) {
  const existing = new Map();
  for (const row of rowsNow) if (!existing.has(row.key)) existing.set(row.key, row);
  const updates = [];
  const inserts = [];
  for (const { key, value: text } of wanted) {
    const row = existing.get(key);
    if (!row) inserts.push({ key, value: text });
    else if (row.value !== text) updates.push({ id: row.id, patch: { value: text } });
  }
  if (updates.length > 0) store.updateMany('settings', updates);
  if (inserts.length > 0) store.insertMany('settings', inserts);
  const patch = new Map(updates.map((u) => [u.id, u.patch.value]));
  return [...rowsNow.map((r) => (patch.has(r.id) ? { ...r, value: patch.get(r.id) } : r)), ...inserts];
}

// The half remembered for the way back: the dates, the half, the holidays and the credit week of the half that was.
function remembered(before, extra, year) {
  return {
    year, semester: before.semester, semesterStart: before.semesterStart, semesterEnd: before.semesterEnd,
    holidays: [...before.holidays], examStart: extra.examStart, examEnd: extra.examEnd,
  };
}

// Updates the row of each key whose value changed, adds missing keys; one batch each. A change of the half or of the year goes by core/year.js.
// `extra` (the credit week and the college name) is saved only when the request has it.
function save(data, ctx) {
  const { store, platform } = ctx;
  const read = reader(store);
  const hasExtra = data.extra !== undefined;
  const { value, errors } = validateSettings(data.settings);
  const shapeErrors = hasExtra ? checkExtraShape(data.extra) : [];
  const rowsNow = read('settings');
  const before = readSettings(rowsNow);
  const settings = { ...before, ...value };
  const extraNow = readExtra(rowsNow);
  const fieldErrors = (list) => { throw new AppError('invalid', { fields: list }); };
  let extraCheck = validateExtra(hasExtra ? data.extra : extraNow, settings);
  const bad = [...errors, ...shapeErrors, ...extraCheck.errors.filter((e) => !shapeErrors.some((s) => s.field === e.field))];
  if (errors.length > 0 || shapeErrors.length > 0) fieldErrors(bad);

  const kind = kindOf(read, before, settings);
  if (kind === 'past') throw new AppError('past_half');
  const fromYear = yearOf(before.semesterStart);
  const toYear = yearOf(settings.semesterStart);
  let writeExtra = hasExtra;
  if (kind === 'switch') {
    // The credit week of the half that ends is not the week of the new one: it is cleared when it is absent or the same, not refused.
    const given = hasExtra ? data.extra : extraNow;
    const old = (given.examStart ?? '') === extraNow.examStart && (given.examEnd ?? '') === extraNow.examEnd;
    const input = { ...given, examStart: '', examEnd: '' };
    if (hasExtra && !old) { input.examStart = given.examStart; input.examEnd = given.examEnd; }
    if (!hasExtra) input.collegeName = extraNow.collegeName;
    extraCheck = validateExtra(input, settings);
    writeExtra = true;
  }
  if (kind !== 'switch' ? bad.length > 0 : extraCheck.errors.length > 0) {
    fieldErrors(kind === 'switch' ? extraCheck.errors : bad);
  }
  if (kind === 'switch' && data.confirm !== true) {
    const info = switchInfo({ ...read.rows([...DATA, ...INFO]) }, before, fromYear);
    throw new AppError('needs_confirm', { fields: [{ field: 'half', code: 'switch', year: toYear, semester: settings.semester, ...info }] });
  }
  const extra = writeExtra ? extraCheck.value : extraNow;

  const datesMoved = ['semesterStart', 'semesterEnd'].some((k) => before[k] !== settings[k]);
  const moved = datesMoved || before.semester !== settings.semester;
  let subjects = null;
  let pairs = null;
  if (hasExtra || moved || kind === 'first' || kind === 'switch' || kind === 'fix') {
    subjects = read('subjects');
    pairs = read('pairs');
  }
  const rowsOf = (year) => yearRows(subjects, pairs, year);
  if (kind === 'same' && datesMoved) {
    const mine = rowsOf(fromYear);
    const rows = { subjects: mine.subjects, syllabi: read('syllabi'), syllabusLines: read('syllabusLines'), topics: read('topics'), closures: read('closures') };
    if (cutsClosedUnit(mine.pairs, rows, settings)) throw new AppError('unit_closed');
  }

  let wanted = [...settingsToRows(value), ...(writeExtra ? extraToRows(extra) : [])];
  if (kind === 'switch') {
    if (pairs.length > 0) {
      const settled = settleLessons(store, platform, { pairs });
      pairs = settled.pairs;
    }
    wanted = [...wanted, prevHalfRow(remembered(before, extraNow, fromYear))];
  }
  // The year of the subjects: the first dates give it to the ones without; the half that ends keeps the ones it has (the ones without get its year);
  // a typo in the year takes the subjects of the year along.
  let patches = [];
  if (kind === 'first') patches = subjects.filter((s) => !Number.isInteger(s.year)).map((s) => ({ id: s.id, patch: { year: toYear } }));
  else if (kind === 'switch') patches = subjects.filter((s) => !Number.isInteger(s.year)).map((s) => ({ id: s.id, patch: { year: fromYear } }));
  else if (kind === 'fix' && fromYear !== toYear) patches = subjects.filter((s) => visibleIn(s, fromYear)).map((s) => ({ id: s.id, patch: { year: toYear } }));
  if (patches.length > 0) {
    store.updateMany('subjects', patches);
    const patchOf = new Map(patches.map((p) => [p.id, p.patch]));
    subjects = subjects.map((s) => (patchOf.has(s.id) ? { ...s, ...patchOf.get(s.id) } : s));
  }
  const settingRows = writeRows(store, rowsNow, wanted);

  let current = null;
  if (pairs !== null) current = rowsOf(toYear);
  const examPairs = current === null ? 0
    : current.pairs.filter((p) => p.status === 'planned' && p.changed === false && p.substitute !== true && inExam(p.date, extra)).length;
  if (moved) {
    const laid = relayout(store, null, { subjects: current.subjects, syllabi: read('syllabi'), syllabusLines: read('syllabusLines'), topics: read('topics'), pairs: current.pairs, settings });
    const byId = new Map(laid.pairs.map((p) => [p.id, p]));
    pairs = pairs.map((p) => byId.get(p.id) || p);
  }

  let back = null;
  if (readPrevHalf(settingRows) !== null) {
    read.put('settings', settingRows);
    if (subjects !== null) read.put('subjects', subjects);
    if (pairs !== null) read.put('pairs', pairs);
    back = backOf(read.rows(DATA), settings);
  }
  return { settings, extra, examPairs, year: toYear, back };
}

// The way back to the half before the last switch: the dates, the half, the holidays and the credit week as they were; the bells and the name stay.
function restoreHalf(data, ctx) {
  const { store, platform } = ctx;
  const read = reader(store);
  const rowsNow = read('settings');
  const prev = readPrevHalf(rowsNow);
  if (prev === null || backOf(read.rows(DATA), readSettings(rowsNow)) === null) throw new AppError('past_half');
  const now = readSettings(rowsNow);
  const settings = { ...now, semesterStart: prev.semesterStart, semesterEnd: prev.semesterEnd, holidays: prev.holidays, semester: prev.semester };
  const subjects = read('subjects');
  let pairs = read('pairs');
  if (pairs.length > 0) pairs = settleLessons(store, platform, { pairs }).pairs;
  const settingRows = writeRows(store, rowsNow, [
    ...settingsToRows({ semesterStart: settings.semesterStart, semesterEnd: settings.semesterEnd, holidays: settings.holidays, semester: settings.semester }),
    { key: 'examStart', value: prev.examStart }, { key: 'examEnd', value: prev.examEnd }, prevHalfRow(null),
  ]);
  const mine = yearRows(subjects, pairs, prev.year);
  relayout(store, null, { subjects: mine.subjects, syllabi: read('syllabi'), syllabusLines: read('syllabusLines'), topics: read('topics'), pairs: mine.pairs, settings });
  return answer(settingRows, null);
}

export const settingsHandlers = {
  'settings.get': get,
  'settings.save': save,
  'settings.restoreHalf': restoreHalf,
};
