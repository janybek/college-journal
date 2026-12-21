// The saved final result of a student in a subject: the rules of the closing day and the row, written as numbers.
// Pure rules: no storage, files, network or clock.
import { gradeWord, unitTotal, semesterPoints } from './grades.js';
import { subjectResult, triesOf } from './exam.js';
import { attemptsText, parseAttemptsText } from './repeat.js';
import { SCHEME_FIELDS, SPLIT_FIELDS, validateScheme, validateSplit } from './scoring.js';

const RULE_SCHEME_FIELDS = SCHEME_FIELDS.filter((f) => f !== 'editDays');

export function rulesText(scheme, split) {
  const s = {};
  for (const f of RULE_SCHEME_FIELDS) s[f] = scheme[f];
  const p = {};
  for (const f of SPLIT_FIELDS) p[f] = split[f];
  return JSON.stringify({ scheme: s, split: p });
}

export function parseRules(text) {
  if (typeof text !== 'string' || text === '') return null;
  let v;
  try { v = JSON.parse(text); } catch { return null; }
  if (!v || typeof v !== 'object' || !v.scheme || !v.split) return null;
  const scheme = validateScheme({ ...v.scheme, editDays: 0 });
  const split = validateSplit(v.split);
  if (scheme.errors.length || split.errors.length) return null;
  const { editDays, ...rest } = scheme.value;
  return { scheme: rest, split: split.value };
}

const unitOut = ({ unit, current, manual, self, control, total }) => ({ unit, current, manual, self, control, total });

export function finalFields({ units, semester, admitted, attempts, rules }) {
  const res = subjectResult({ semester, admitted, attempts, scheme: rules.scheme });
  return {
    units: JSON.stringify(units.map(unitOut)),
    semester,
    admitted: admitted === true,
    attempts: attemptsText(attempts),
    status: res.status,
    exam: res.exam,
    total: res.total,
    word: res.word === null ? '' : res.word,
  };
}

function parseUnits(text) {
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.map(unitOut) : [];
  } catch { return []; }
}

export function readFinal(row, rules) {
  const { scheme } = rules;
  const units = parseUnits(row.units).map((u) => ({
    ...u,
    word: gradeWord(u.total, scheme),
    currentLow: u.current !== null && u.current < scheme.minimum,
    controlLow: u.control !== null && u.control < scheme.minimum,
  }));
  const totals = units.map((u) => u.total).filter((t) => t !== null);
  const attempts = parseAttemptsText(row.attempts);
  const word = row.word === '' || row.word === undefined ? null : row.word;
  return {
    units,
    preliminary: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    semester: row.semester ?? null,
    complete: units.length > 0 && units.every((u) => u.total !== null),
    admitted: row.admitted === true,
    attempts,
    status: row.status,
    exam: row.exam ?? null,
    total: row.total ?? null,
    word,
    ...triesOf(attempts, { status: row.status, word }),
  };
}

// changes: [{ unit, field: 'current' | 'self' | 'control', value, manual? }]; a changed current is a manual one unless `manual` says otherwise.
export function recount(row, { changes = [], attempts } = {}, rules) {
  const units = parseUnits(row.units);
  for (const ch of changes) {
    const u = units.find((x) => x.unit === ch.unit);
    if (!u) continue;
    u[ch.field] = ch.value;
    if (ch.field === 'current') u.manual = 'manual' in ch ? ch.manual : ch.value;
    u.total = unitTotal(u);
  }
  const totals = units.map((u) => u.total).filter((t) => t !== null);
  const semester = semesterPoints(totals, rules.split);
  const complete = units.length > 0 && units.every((u) => u.total !== null);
  const admitted = complete && semester > rules.split.admission;
  return finalFields({ units, semester, admitted, attempts: attempts || parseAttemptsText(row.attempts), rules });
}

export function isCurrentHalf(row, current) {
  return row.year === current.year && row.half === current.semester;
}
