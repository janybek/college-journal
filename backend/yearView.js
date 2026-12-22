// The store as a request of the current study year sees it: the subjects of other years, with their pairs, lines of the week template
// and assignments, are not there. The one place of the year filter (api.js). No Node or Apps Script objects here.
import { yearOf } from '../core/year.js';
import { readSettings } from '../core/settings.js';

// These requests see every year.
export const ALL_YEARS = ['repeat.list', 'repeat.mine', 'repeat.get', 'repeat.candidates', 'repeat.enrol', 'repeat.save', 'repeat.cancel', 'repeat.saveWorks',
  'repeat.saveAttempt', 'repeat.close', 'repeat.reopen', 'journal.log', 'dir.remove', 'settings.get', 'settings.save', 'settings.restoreHalf'];

const OF_SUBJECT = ['weekTemplate', 'pairs', 'assignments'];
const KEPT = ['settings', 'subjects', 'pairs', 'assignments'];    // read once until written
const WRITES = ['insert', 'insertMany', 'update', 'updateMany', 'remove', 'removeMany'];

// Every year's rows, whether `store` is filtered or not.
export const everyYear = (store, name) => (store.every ? store.every(name) : store.list(name));

// `known`: tables the caller has already read in this request ({ subjects }).
export function yearView(store, known = {}) {
  const seen = new Map(Object.entries(known));        // the rows of KEPT
  const every = (name) => {
    if (!KEPT.includes(name)) return store.list(name);
    if (!seen.has(name)) seen.set(name, store.list(name));
    return [...seen.get(name)];
  };
  const year = () => yearOf(readSettings(every('settings')).semesterStart);

  // Ids of the subjects of another year; settings are read only when some subject has a year.
  const hidden = () => {
    const dated = every('subjects').filter((s) => s.year !== null);
    const now = dated.length > 0 ? year() : null;
    return new Set(now === null ? [] : dated.filter((s) => s.year !== now).map((s) => s.id));
  };
  const shown = (name, rows) => {
    if (name !== 'subjects' && !OF_SUBJECT.includes(name)) return rows;
    const gone = hidden();
    return rows.filter((r) => !gone.has(name === 'subjects' ? r.id : r.subjectId));
  };

  const view = {};
  for (const name of Object.keys(store)) view[name] = (...args) => store[name](...args);
  for (const name of WRITES) {
    view[name] = (table, ...args) => {
      seen.delete(table);
      return store[name](table, ...args);
    };
  }
  // The year of a subject is set here and nowhere else: what a request sends is dropped.
  const stamped = (row) => ({ ...row, year: year() });
  const unstamped = ({ year: dropped, ...patch }) => patch;
  const writeSubjects = (name, change) => {
    const plain = view[name];
    view[name] = (table, ...args) => plain(table, ...(table === 'subjects' ? change(...args) : args));
  };
  writeSubjects('insert', (row) => [stamped(row)]);
  writeSubjects('insertMany', (rows) => [rows.map(stamped)]);
  writeSubjects('update', (id, patch) => [id, unstamped(patch)]);
  writeSubjects('updateMany', (items) => [items.map(({ id, patch }) => ({ id, patch: unstamped(patch) }))]);

  view.list = (name) => shown(name, every(name));
  view.get = (name, id) => {
    const row = store.get(name, id);
    return row && shown(name, [row]).length > 0 ? row : null;
  };
  view.every = every;
  view.year = year;
  // Does an id of the request point at a hidden subject, or at a pair or an assignment of one? Text only.
  view.hides = (data) => {
    const gone = hidden();
    if (gone.size === 0) return false;
    const subject = (id) => gone.has(id);
    const of = (table) => (id) => every(table).some((r) => r.id === id && gone.has(r.subjectId));
    const pair = of('pairs');
    const assignment = of('assignments');
    const checks = { subjectId: [subject], pairId: [pair], assignmentId: [assignment], id: [subject, pair, assignment] };
    const found = (key, value) => typeof value === 'string' && checks[key].some((test) => test(value));
    // `row.id`: the row of dir.save.
    return Object.keys(checks).some((key) => found(key, data[key])) || found('id', data.row?.id);
  };
  return view;
}
