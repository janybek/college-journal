// The upgrade of the base at the start of a server: the year of the subjects made before, the saved results of the final sheets closed
// before, what an earlier version wrote after a saving (a rollback) and the results of the repeat cards closed by it. A second run writes nothing. No Node or Apps Script objects here.
import { AppError } from '../core/errors.js';
import { localDateTime } from '../core/dates.js';
import { readSettings } from '../core/settings.js';
import { readScheme, readSplit } from '../core/scoring.js';
import { semesterHalf } from '../core/syllabus.js';
import { FINAL_UNIT, activeClosure } from '../core/ledger.js';
import { finalFields, parseRules, rulesText } from '../core/finals.js';
import { isMain, repeatResult } from '../core/repeat.js';
import { halfOrder, yearOf } from '../core/year.js';
import { LEDGER_TABLES, examRowsOf } from './ledgerData.js';
import { pairKeyOf } from './journalData.js';
import { attemptsOfCard } from './repeatData.js';
import { countHalf, refreshFinal } from './finalData.js';
import { finalWords, saveFinal, savedFinal } from './savedFinals.js';

const UNIT_KINDS = ['current', 'self', 'control'];

// A request for a work belongs to the half of its assignment: an earlier version filed it under the half of the day.
function halfOfRequest(rows, request) {
  const assignment = request.kind === 'work' ? rows.assignments.find((a) => a.id === request.assignmentId) : undefined;
  return (assignment ?? request).planSemester ?? null;
}

// The field of the saved row that an applied request names; a mark without a unit and an exam name none.
function changeOf(rows, request) {
  if (UNIT_KINDS.includes(request.kind)) return { unit: request.unit, field: request.kind };
  if (request.kind === 'work') return { unit: request.unit, field: 'self' };
  if (request.kind !== 'mark') return null;
  const pair = rows.pairs.find((p) => p.id === request.pairId);
  const key = pair ? pairKeyOf(rows, pair) : null;
  return key ? { unit: key.unit, field: 'current' } : null;
}

// -> { subjects, finals, refreshed, repeats }: the rows written; skipped: what was passed over (a closing without its subject, a
// request for a unit that is not on the sheet, a saved row that cannot be recounted)
export function applyYearUpgrade(store, platform) {
  const run = () => upgrade(store, platform);
  return typeof store.transaction === 'function' ? store.transaction(run) : run();
}

function upgrade(store, platform) {
  const done = { subjects: 0, finals: 0, refreshed: 0, repeats: 0, skipped: 0 };
  const rows = {};
  for (const table of [...LEDGER_TABLES, 'requests']) rows[table] = store.list(table);
  const settings = readSettings(rows.settings);
  const now = { year: yearOf(settings.semesterStart), semester: settings.semester };
  const at = localDateTime(platform.now());

  const fresh = now.year === null ? [] : rows.subjects.filter((s) => s.year === null);
  if (fresh.length > 0) {
    store.updateMany('subjects', fresh.map((s) => ({ id: s.id, patch: { year: now.year } })));
    rows.subjects = rows.subjects.map((s) => (s.year === null ? { ...s, year: now.year } : s));
    done.subjects = fresh.length;
  }

  const rules = { scheme: readScheme(rows.settings), split: readSplit(rows.settings) };
  for (const closure of rows.closures) {
    if (closure.unit !== FINAL_UNIT || closure.reopenedAt !== '' || closure.rules) continue;
    const subject = rows.subjects.find((s) => s.id === closure.subjectId);
    if (!subject) { done.skipped += 1; continue; }
    const planSemester = closure.planSemester ?? null;
    const half = planSemester === null ? settings.semester : semesterHalf(planSemester);
    let { year } = subject;
    // a half that has not come yet this year was closed a year ago
    if (now.year !== null && year !== null && halfOrder({ year, semester: half }) > halfOrder(now)) year -= 1;
    const { head } = examRowsOf(rows, subject.id, planSemester);
    const students = [...countHalf(rows, platform, subject, planSemester, rules)].filter(([, n]) => n.traced).map(([studentId, n]) => {
      const student = rows.students.find((s) => s.id === studentId);
      return {
        studentId, left: !student || student.active !== true || student.groupId !== subject.groupId,
        examDate: head ? head.date : '', examiner: head ? head.examiner : '',
        ...finalFields({ units: n.units, semester: n.semester, admitted: n.admitted, attempts: n.attempts, rules }),
      };
    });
    done.finals += saveFinal(store, { subject, closure, students, rules, year, half, words: finalWords(rows, subject, half), at }).length;
  }

  // Attempts and applied requests written after a saving by a version that does not know the saved rows.
  rows.closures = store.list('closures');
  rows.finalResults = store.list('finalResults');
  for (const row of rows.finalResults) {
    const planSemester = row.planSemester ?? null;
    const closure = activeClosure(rows.closures, row.subjectId, planSemester, FINAL_UNIT);
    if (!closure || closure.id !== row.closureId) continue;
    const mine = (r) => r.studentId === row.studentId && r.subjectId === row.subjectId && (r.planSemester ?? null) === planSemester;
    // strictly later: what this version applied is stamped with the same time
    const requests = rows.requests.filter((r) => mine({ ...r, planSemester: halfOfRequest(rows, r) }) && r.status === 'applied' && r.closedAt > row.savedAt);
    if (requests.length === 0 && !rows.examAttempts.some((r) => mine(r) && r.updatedAt > row.savedAt)) continue;
    const subject = rows.subjects.find((s) => s.id === row.subjectId);
    if (!subject || !savedFinal(rows, subject.id, planSemester)) { done.skipped += 1; continue; }
    // shortcut: what cannot reach the saved row is counted in `skipped` and passed over, a refusal here would stop the start of the
    // server. A unit not on the sheet drops its request; a student the journal of the half no longer lists drops his row's whole update.
    const kept = new Set(JSON.parse(row.units || '[]').map((u) => u.unit));
    const named = requests.map((r) => changeOf(rows, r)).filter(Boolean);
    const changes = named.filter((c) => kept.has(c.unit));
    done.skipped += named.length - changes.length;
    try {
      refreshFinal(store, platform, rows, { subject, planSemester, studentId: row.studentId, changes, at });
      done.refreshed += 1;
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      done.skipped += 1;
    }
  }

  // Closed repeat cards without a saved result, or closed again since it was saved: counted once by the rules of today. A saved
  // one without the rules of its closing (a version before them) gets those of today, its numbers stay.
  const stale = (c) => (c.finalAt || '') !== (c.closedAt || '');
  const cards = rows.repeats.filter((c) => isMain(c) && (stale(c) || !parseRules(c.finalRules)));
  if (cards.length > 0) {
    const finalRules = rulesText(rules.scheme, rules.split);
    store.updateMany('repeats', cards.map((card) => {
      if (!stale(card)) return { id: card.id, patch: { finalRules } };
      const r = repeatResult({ card, attempts: attemptsOfCard(rows, card), ...rules });
      return { id: card.id, patch: { finalSemester: r.semester, finalStatus: r.status, finalExam: r.exam, finalTotal: r.total, finalWord: r.word || '', finalAt: card.closedAt, finalRules } };
    }));
    done.repeats = cards.length;
  }
  return done;
}
