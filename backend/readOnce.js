// A read-only view of the store for requests that only read: every sheet is read once, writes throw. No Node or Apps Script objects here.
const WRITES = ['insert', 'insertMany', 'update', 'updateMany', 'remove', 'removeMany', 'transaction'];

export function readOnce(store) {
  const seen = new Map();
  const view = {
    list(name) {
      if (!seen.has(name)) seen.set(name, store.list(name));
      return [...seen.get(name)];
    },
    get: (...args) => store.get(...args),
  };
  for (const name of new Set([...WRITES, ...Object.keys(store)])) {
    if (!(name in view)) view[name] = () => { throw new Error('read-only'); };
  }
  return view;
}
