// The store as one request sees it: the subjects of the current year only, and the pairs, the week template and the assignments of those subjects.
// A subject with an empty year always counts (no dates yet, or a row of an older version). No Node or Apps Script objects here.
import { readSettings } from '../core/settings.js';
import { yearOf } from '../core/year.js';

// The actions that need every year: the repeat course, the change log, removing, the settings and the half switch.
export const ALL_YEARS = ['repeat.list', 'repeat.mine', 'repeat.get', 'repeat.candidates', 'repeat.enrol', 'repeat.save', 'repeat.cancel', 'repeat.saveWorks',
  'repeat.saveAttempt', 'repeat.close', 'repeat.reopen', 'journal.log', 'dir.remove', 'settings.get', 'settings.save', 'settings.restoreHalf'];

const BY_SUBJECT = ['weekTemplate', 'pairs', 'assignments'];
const WRITES = ['insert', 'insertMany', 'update', 'updateMany', 'remove', 'removeMany'];

// Every row of a sheet, whatever the year: the view has `every`, a plain store has only `list`.
export const everyYear = (store, name) => (store.every ? store.every(name) : store.list(name));

export function yearView(store) {
  const memory = new Map();   // 'subjects', 'settings' and the sheets by subject -> the rows as the store gave them, read once
  const read = (name) => {
    if (!memory.has(name)) memory.set(name, store.list(name));
    return memory.get(name);
  };
  // After a write the sheet is read again, except the subjects: their memory takes the written rows (a handler reads them again after it writes them).
  const forget = (table) => { memory.delete(table); };
  const keep = (table, change) => {
    if (table === 'subjects' && memory.has('subjects')) memory.set('subjects', change(memory.get('subjects')));
    else forget(table);
  };

  const year = () => yearOf(readSettings(read('settings')).semesterStart);
  // The ids of the subjects of other years; settings are read only when some subject carries a year.
  const hiddenIds = () => {
    const subjects = read('subjects');
    if (!subjects.some((s) => Number.isInteger(s.year))) return new Set();
    const now = year();
    if (now === null) return new Set();
    return new Set(subjects.filter((s) => Number.isInteger(s.year) && s.year !== now).map((s) => s.id));
  };

  const view = { ...store };
  view.list = (name) => {
    if (name === 'subjects') {
      const hidden = hiddenIds();
      const rows = [...read('subjects')];
      return hidden.size === 0 ? rows : rows.filter((s) => !hidden.has(s.id));
    }
    if (name === 'settings') return [...read('settings')];
    if (BY_SUBJECT.includes(name)) {
      const hidden = hiddenIds();
      const rows = [...read(name)];
      return hidden.size === 0 ? rows : rows.filter((r) => !hidden.has(r.subjectId));
    }
    return store.list(name);
  };
  view.every = (name) => (name === 'subjects' || name === 'settings' || BY_SUBJECT.includes(name) ? [...read(name)] : store.list(name));
  view.year = year;

  // The year is set by the wrapper only: what the request sends is dropped.
  const stamped = (row) => ({ ...row, year: year() });
  const unstamped = (patch) => { const { year: dropped, ...rest } = patch || {}; return rest; };
  view.insert = (table, row) => {
    const saved = store.insert(table, table === 'subjects' ? stamped(row) : row);
    keep(table, (rows) => [...rows, saved]);
    return saved;
  };
  view.insertMany = (table, rows) => {
    const saved = store.insertMany(table, table === 'subjects' ? rows.map(stamped) : rows);
    keep(table, (all) => [...all, ...saved]);
    return saved;
  };
  view.update = (table, id, patch) => {
    const saved = store.update(table, id, table === 'subjects' ? unstamped(patch) : patch);
    keep(table, (rows) => rows.map((r) => (r.id === saved.id ? saved : r)));
    return saved;
  };
  view.updateMany = (table, items) => {
    const saved = store.updateMany(table, table === 'subjects' ? items.map((item) => ({ ...item, patch: unstamped(item.patch) })) : items);
    keep(table, (rows) => rows.map((r) => saved.find((x) => x.id === r.id) || r));
    return saved;
  };
  for (const name of WRITES) {
    if (['insert', 'insertMany', 'update', 'updateMany'].includes(name) || typeof store[name] !== 'function') continue;
    view[name] = (table, ...rest) => { const out = store[name](table, ...rest); forget(table); return out; };
  }

  // Does the request point at a subject of another year, at its pair or at its assignment? Only strings count.
  view.hides = (data) => {
    const hidden = hiddenIds();
    if (hidden.size === 0 || data === null || typeof data !== 'object') return false;
    const pairs = new Set(read('pairs').filter((p) => hidden.has(p.subjectId)).map((p) => p.id));
    const tasks = new Set(read('assignments').filter((a) => hidden.has(a.subjectId)).map((a) => a.id));
    return ['subjectId', 'pairId', 'assignmentId', 'id'].some((key) => {
      const v = data[key];
      return typeof v === 'string' && (hidden.has(v) || pairs.has(v) || tasks.has(v));
    });
  };
  return view;
}
