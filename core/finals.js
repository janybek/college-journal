// The saved row of a closed final sheet: the rules of the closing day, the row and its recount. Pure functions.
import { gradeWord, semesterPoints, unitTotal } from './grades.js';
import { subjectResult, triesOf } from './exam.js';
import { attemptsText, parseAttemptsText } from './repeat.js';

const SCHEME_KEYS = ['attendance', 'activity', 'current', 'self', 'control', 'minimum', 'fair', 'good', 'excellent'];
const SPLIT_KEYS = ['semester', 'exam', 'admission'];

const pick = (source, keys) => Object.fromEntries(keys.map((key) => [key, source[key]]));
const meanTotal = (totals) => (totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null);
const totalsOf = (units) => units.map((u) => u.total).filter((t) => t !== null);

export function rulesText(scheme, split) {
  return JSON.stringify({ scheme: pick(scheme, SCHEME_KEYS), split: pick(split, SPLIT_KEYS) });
}

export function parseRules(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const ok = (part, keys) => !!part && keys.every((key) => Number.isFinite(part[key]));
  return data && ok(data.scheme, SCHEME_KEYS) && ok(data.split, SPLIT_KEYS) ? { scheme: data.scheme, split: data.split } : null;
}

export function finalFields({ units, semester, admitted, attempts, rules }) {
  const res = subjectResult({ semester, admitted: admitted === true && Number.isInteger(semester), attempts, scheme: rules.scheme });
  return {
    units: JSON.stringify(units.map((u) => pick(u, ['unit', 'current', 'manual', 'self', 'control', 'total']))),
    semester, admitted, attempts: attemptsText(attempts),
    status: res.status, exam: res.exam, total: res.total, word: res.word ?? '',
  };
}

export function readFinal(row, rules) {
  const { scheme } = rules;
  const units = JSON.parse(row.units || '[]').map((u) => ({
    ...u,
    word: gradeWord(u.total, scheme),
    currentLow: u.current !== null && u.current < scheme.minimum,
    controlLow: u.control !== null && u.control < scheme.minimum,
  }));
  const attempts = parseAttemptsText(row.attempts);
  const word = row.word || null;
  return {
    units,
    preliminary: meanTotal(totalsOf(units)),
    semester: row.semester,
    complete: units.length > 0 && units.every((u) => u.total !== null),
    admitted: row.admitted,
    attempts,
    status: row.status,
    exam: row.exam,
    total: row.total,
    word,
    ...triesOf(attempts, { status: row.status, word }),
  };
}

// An approved request or a retake: only what is named changes, then the totals follow the rules of the closing day.
export function recount(row, { changes = [], attempts }, rules) {
  const units = JSON.parse(row.units || '[]');
  for (const change of changes) {
    const unit = units.find((u) => u.unit === change.unit);
    if (!unit) continue;
    unit[change.field] = change.value;
    if (change.manual !== undefined) unit.manual = change.manual;
    unit.total = unitTotal(unit);
  }
  let { semester, admitted } = row;
  if (changes.length) {
    semester = semesterPoints(totalsOf(units), rules.split);
    admitted = units.length > 0 && units.every((u) => u.total !== null) && semester > rules.split.admission;
  }
  return finalFields({ units, semester, admitted, attempts: attempts ?? parseAttemptsText(row.attempts), rules });
}

export function isCurrentHalf({ year, half }, { year: nowYear, semester }) {
  return year === nowYear && half === semester;
}
