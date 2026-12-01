// The name and the number of students of a group, for the line over its tabs. Asked once per group in a session;
// the card of a group hands in its own answer.
const known = new Map();
const asked = new Map();

export const groupInfo = (id) => known.get(id) ?? null;

export function rememberGroupInfo(id, data) {
  known.set(id, { name: String(data.group.name), students: data.students.length });
}

export function loadGroupInfo(id) {
  if (known.has(id)) return Promise.resolve(known.get(id));
  if (!asked.has(id)) {
    // api.js is loaded here, not above: the tests read this file in Node, where it cannot be loaded
    asked.set(id, import('./api.js').then(({ call }) => call('dir.card', { table: 'groups', id })).then((data) => { rememberGroupInfo(id, data); return known.get(id); })
      .catch(() => { asked.delete(id); return null; }));
  }
  return asked.get(id);
}
