// The upgrade of the base at the start of a server for the academic year: the year of the subjects, the saved final results of the sheets closed before
// them, and the rows that missed a retake or an applied request. Each step writes only what is missing, so a second start writes nothing.
// No Node or Apps Script objects here.
import { localDateTime } from '../core/dates.js';
import { readSettings } from '../core/settings.js';
import { readScheme, readSplit } from '../core/scoring.js';
import { FINAL_UNIT } from '../core/ledger.js';
import { finalFields, rulesText } from '../core/finals.js';
import { yearOf } from '../core/year.js';
import { liveAttempts } from '../core/exam.js';
import { isMain, repeatResult } from '../core/repeat.js';
import { LEDGER_TABLES, examRowsOf } from './ledgerData.js';
import { countHalf, refreshFinal, requestChanges } from './finalData.js';
import { placeOf, saveFinal, savedFinal, wordsOf } from './savedFinals.js';

const readTables = (store) => Object.fromEntries(LEDGER_TABLES.map((t) => [t, store.list(t)]));

// -> { subjects, finals, refreshed, repeats }: how many rows were written by each step.
export function applyYearUpgrade(store, platform) {
  const result = { subjects: 0, finals: 0, refreshed: 0, repeats: 0 };
  const run = () => {
    const at = localDateTime(platform.now());

    // 1. The subjects without a year get the current one (the dates are set).
    const year = yearOf(readSettings(store.list('settings')).semesterStart);
    if (year !== null) {
      const patches = store.list('subjects').filter((s) => !Number.isInteger(s.year)).map((s) => ({ id: s.id, patch: { year } }));
      if (patches.length > 0) store.updateMany('subjects', patches);
      result.subjects = patches.length;
    }

    // 2. The sheets closed before the saved results: the rules of today and a row for every student with a trace.
    const open = store.list('closures').filter((c) => c.unit === FINAL_UNIT && c.reopenedAt === '' && !c.rules);
    if (open.length > 0) {
      const rows = readTables(store);
      const settings = readSettings(rows.settings);
      const rules = { scheme: readScheme(rows.settings), split: readSplit(rows.settings) };
      for (const closure of open) {
        const subject = rows.subjects.find((s) => s.id === closure.subjectId);
        if (!subject) continue;
        const planSemester = closure.planSemester ?? null;
        const counts = countHalf(rows, platform, subject, planSemester, rules);
        const { head } = examRowsOf(rows, subject.id, planSemester);
        const own = (student) => student.groupId === subject.groupId && student.active === true;
        const students = [];
        for (const student of rows.students) {
          const c = counts.get(student.id);
          if (!c || !c.traced) continue;
          const fields = finalFields({ units: c.units, semester: c.semester, admitted: c.admitted === true && Number.isInteger(c.semester), attempts: c.attempts, rules });
          students.push({ studentId: student.id, left: !own(student), examDate: head ? head.date : '', examiner: head ? head.examiner : '', ...fields });
        }
        const place = placeOf(subject, planSemester, settings);
        store.updateMany('closures', [{ id: closure.id, patch: { rules: rulesText(rules.scheme, rules.split) } }]);
        result.finals += saveFinal(store, { subject, closure, students, rules, year: place.year, half: place.half, words: wordsOf(rows, subject), at }).length;
      }
    }

    // 3. The rows that missed a retake or an applied request after they were saved: counted again, written when they differ.
    const saved = store.list('finalResults');
    if (saved.length > 0) {
      const rows = { ...readTables(store), finalResults: store.list('finalResults') };
      const requests = store.list('requests').filter((r) => r.status === 'applied');
      const byClosure = new Map();
      for (const row of rows.finalResults) {
        if (!byClosure.has(row.closureId)) byClosure.set(row.closureId, []);
        byClosure.get(row.closureId).push(row);
      }
      for (const [closureId, list] of byClosure) {
        const closure = rows.closures.find((c) => c.id === closureId);
        if (!closure || closure.reopenedAt !== '') continue;
        const subject = rows.subjects.find((s) => s.id === closure.subjectId);
        const found = savedFinal(rows, closure.subjectId, closure.planSemester ?? null);
        if (!subject || !found || found.closure.id !== closureId) continue;
        const planSemester = closure.planSemester ?? null;
        const due = [];
        for (const row of list) {
          const retakes = rows.examAttempts.some((a) => a.subjectId === subject.id && (a.planSemester ?? null) === planSemester && a.studentId === row.studentId && (a.updatedAt || '') >= row.savedAt);
          const mine = requests.filter((r) => r.subjectId === subject.id && (r.planSemester ?? null) === planSemester && r.studentId === row.studentId && (r.closedAt || '') >= row.savedAt);
          if (retakes || mine.length > 0) due.push({ row, changes: mine.flatMap(requestChanges) });
        }
        if (due.length === 0) continue;
        const counts = countHalf(rows, platform, subject, planSemester, found.rules);
        for (const { row, changes } of due) {
          if (refreshFinal(store, platform, rows, { subject, planSemester, studentId: row.studentId, changes, at, counts })) result.refreshed += 1;
        }
      }
    }

    // 4. The closed cards of the repeat course that were closed before the saved result: the result of the rules of today is kept on them.
    const closed = store.list('repeats').filter((c) => isMain(c) && (c.finalAt || '') !== c.closedAt);
    if (closed.length > 0) {
      const settingRows = store.list('settings');
      const scheme = readScheme(settingRows);
      const split = readSplit(settingRows);
      const byCard = new Map();
      for (const a of store.list('repeatAttempts')) {
        if (!byCard.has(a.repeatId)) byCard.set(a.repeatId, []);
        byCard.get(a.repeatId).push(a);
      }
      const patches = closed.map((card) => {
        const r = repeatResult({ card, attempts: liveAttempts(byCard.get(card.id) || []), scheme, split });
        return {
          id: card.id,
          patch: { finalSemester: r.semester, finalStatus: r.status, finalExam: r.exam, finalTotal: r.total, finalWord: r.word === null || r.word === undefined ? '' : r.word, finalAt: card.closedAt },
        };
      });
      store.updateMany('repeats', patches);
      result.repeats = patches.length;
    }
  };
  if (typeof store.transaction === 'function') store.transaction(run);
  else run();
  return result;
}
