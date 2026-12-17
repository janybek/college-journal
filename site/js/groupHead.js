// The name and the number of students of a group, for the line over its tabs. Asked once per group in a session;
// the card of a group hands in its own answer.
const known = new Map();
const asked = new Map();
let generation = 0;         // grows with every drop of the memory: an answer of an earlier generation is not written
const failed = new Map();   // group -> error code of an answer that did not come: not asked again until «Повторить» or a new opening of a screen

export const groupInfo = (id) => known.get(id) ?? null;
export const groupInfoFailed = (id) => failed.get(id) ?? null;

export function rememberGroupInfo(id, data) {
  known.set(id, { name: String(data.group.name), students: data.students.length });
}

// A renamed group, or another person signed in: what was known is dropped.
export function forgetGroupInfo() {
  generation += 1;
  known.clear();
  asked.clear();
  failed.clear();
}

// Another screen is shown: a failure is asked again on the next opening.
export const forgetGroupFailures = () => failed.clear();

export function retryGroupInfo(id) {
  failed.delete(id);
}

export function loadGroupInfo(id) {
  if (known.has(id)) return Promise.resolve(known.get(id));
  if (failed.has(id)) return Promise.resolve(null);
  if (!asked.has(id)) {
    // api.js is loaded here, not above: the tests read this file in Node, where it cannot be loaded
    const mine = generation;
    asked.set(id, import('./api.js').then(({ call }) => call('dir.card', { table: 'groups', id }))
      .then((data) => { if (mine !== generation) return null; rememberGroupInfo(id, data); return known.get(id); },
        (error) => { if (mine !== generation) return null; asked.delete(id); failed.set(id, error?.code ?? 'internal'); return null; }));
  }
  return asked.get(id);
}

// A screen waits for the group: it is redrawn only when the answer is in the memory (or its failure is). A late answer
// of an earlier generation gives null and nothing is redrawn: the screen that dropped the memory asks for itself.
export function loadGroupInfoThen(id, redraw) {
  loadGroupInfo(id).then(() => { if (groupInfo(id) || groupInfoFailed(id)) redraw(); });
}
