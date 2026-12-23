// The questions of «Помощь»: pure data and rules, no DOM and no storage. A new question is one entry here and its
// lines in the three dictionaries (help.q.<key>, help.q.<key>.<step from 1>).
// part: the menu part of the role (menuParts); need: the right without which the question is not shown.
// A step: href (the screen), target ('#id' or '[data-help="name"]'), names ({ placeholder: key of the text on the button }).

export const HELP_SECTIONS = ['start', 'people', 'schedule', 'syllabus', 'journal', 'lesson', 'tasks', 'results'];

export const HELP = [
  { key: 'settings', section: 'start', part: 'office', need: 'settings.save', steps: [
    { href: '#/settings', names: { menu: 'nav.setup', tab: 'settings.title' } },
    { target: '[data-help="semester-start"]', names: { start: 'settings.start', end: 'settings.end' } },
    { target: '[data-help="first-bell"]', names: { bells: 'settings.bells' } },
    { target: '#settings-save', names: { button: 'common.save' } },
  ] },
  { key: 'studentAdd', section: 'people', part: 'office', need: 'dir.save:students', steps: [
    { href: '#/dir/students', names: { menu: 'nav.people', tab: 'dir.students' } },
    { target: '#dir-add', names: { button: 'dir.students.add' } },
    { target: '[data-help="full-name"]' },
    { target: '#dir-save', names: { button: 'common.save' } },
  ] },
  { key: 'lessonStart', section: 'lesson', part: 'subjects', need: 'lesson.start', steps: [
    { href: '#/', names: { menu: 'nav.today' } },
    { target: '[data-help="lesson-start"]', names: { button: 'home.lessons.start' } },
  ] },
];

// part: the menu part of the role in the switch; left out, any part will do.
export function findHelp(key, permissions, part) {
  return HELP.find((q) => q.key === key && permissions.includes(q.need) && (part === undefined || q.part === part)) ?? null;
}

// The memo as remembered in the tab, or null when it is broken or names no step of a question there is.
export function readMemo(raw) {
  try {
    const saved = JSON.parse(raw);
    const steps = HELP.find((q) => q.key === saved?.key)?.steps.length ?? 0;
    return Number.isInteger(saved?.step) && saved.step >= 0 && saved.step < steps ? saved : null;
  } catch (error) {
    return null;
  }
}

export const hasHelp = (permissions) => HELP.some((q) => permissions.includes(q.need));

export function helpFor(permissions, part) {
  return HELP_SECTIONS.map((section) => ({ section, items: HELP.filter((q) => q.section === section && q.part === part && permissions.includes(q.need)) }))
    .filter((group) => group.items.length > 0);
}

export function stepText(question, index, t) {
  const names = Object.fromEntries(Object.entries(question.steps[index].names ?? {}).map(([name, key]) => [name, t(key)]));
  return t(`help.q.${question.key}.${index + 1}`, names);
}

export function atScreen(href, hash) {
  const here = hash === '' || hash === '#' ? '#/' : hash;
  return here === href || (href !== '#/' && here.startsWith(href + '/'));
}

// A step that is only an address is done once that screen is open; the last step stays.
export function settle(question, step, hash) {
  let i = step;
  while (i < question.steps.length - 1 && question.steps[i].href && !question.steps[i].target && atScreen(question.steps[i].href, hash)) i += 1;
  return i;
}

export const nextStep = (question, step) => (step + 1 < question.steps.length ? step + 1 : null);
