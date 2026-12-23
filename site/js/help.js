// The questions of «Помощь»: pure data and rules, no DOM and no storage. A new question is one entry here and its
// lines in the three dictionaries (help.q.<key>, help.q.<key>.<step from 1>).
// part: the menu part of the role (menuParts); need: the right without which the question is not shown.
// onScreen: the targets are looked for only on the screen of the first step (other lists have the same buttons).
// A step: href (the screen), target ('#id' or '[data-help="name"]'), names ({ placeholder: key of the text on the button }),
// stay (pressing the target does not finish the step: it is pressed again and again, as «Сохранить» of each tab).

export const HELP_SECTIONS = ['start', 'people', 'schedule', 'lesson', 'syllabus', 'journal', 'tasks', 'results'];

export const HELP = [
  { key: 'settings', section: 'start', part: 'office', need: 'settings.save', steps: [
    { href: '#/settings', names: { menu: 'nav.setup', tab: 'settings.title' } },
    { target: '[data-help="semester-start"]', names: { start: 'settings.start', end: 'settings.end' } },
    { target: '[data-help="first-bell"]', names: { bells: 'settings.bells' } },
    { target: '#settings-save', names: { button: 'common.save' } },
  ] },
  { key: 'groupAdd', section: 'start', part: 'office', need: 'dir.save:groups', onScreen: true, steps: [
    { href: '#/dir/groups', names: { menu: 'dir.groups' } },
    { target: '#dir-add', names: { button: 'dir.groups.add' } },
    { target: '[data-help="name"]', names: { name: 'field.name', course: 'field.course' } },
    { target: '#dir-save', names: { button: 'common.save' } },
  ] },
  { key: 'studentAdd', section: 'people', part: 'office', need: 'dir.save:students', onScreen: true, steps: [
    { href: '#/dir/students', names: { menu: 'nav.people', tab: 'dir.students' } },
    { target: '#dir-add', names: { button: 'dir.students.add' } },
    { target: '[data-help="full-name"]', names: { name: 'field.fullName', card: 'field.cardNo' } },
    { target: '#dir-save', names: { button: 'common.save' } },
    { target: '#slip-copy' },
  ] },
  { key: 'studentsImport', section: 'people', part: 'office', need: 'import.apply:students', steps: [
    { href: '#/import', names: { menu: 'nav.setup', tab: 'import.title' } },
    { target: '[data-help="import-students"]', names: { table: 'dir.students' } },
    { target: '#import-template', names: { button: 'import.template.download' } },
    { target: '[data-help="import-choose"]', names: { button: 'import.file.choose' } },
    { target: '#import-apply', names: { section: 'import.step.apply' } },
    { target: '#passwords-download', names: { button: 'import.passwords.download' } },
  ] },
  { key: 'staffAdd', section: 'people', part: 'office', need: 'dir.save:staff', onScreen: true, steps: [
    { href: '#/dir/staff', names: { menu: 'nav.people', tab: 'dir.staff' } },
    { target: '#dir-add', names: { button: 'dir.staff.add' } },
    { target: '[data-help="full-name"]' },
    { target: '#dir-save', names: { button: 'common.save' } },
    { target: '#slip-copy' },
  ] },
  { key: 'password', section: 'people', part: 'office', need: 'dir.resetPassword:students', onScreen: true, steps: [
    { href: '#/dir/students', names: { menu: 'nav.people', tab: 'dir.students' } },
    { target: '#dir-search' },
    { target: '[data-help="password-reset"]', names: { button: 'dir.resetPassword' } },
    { target: '[data-help="password-confirm"]', names: { button: 'dir.resetConfirm' } },
    { target: '#slip-copy' },
  ] },
  { key: 'subjectAdd', section: 'schedule', part: 'office', need: 'subjects.add', steps: [
    { href: '#/subjects', names: { menu: 'nav.setup', tab: 'subjects.title' } },
    { target: '#subjects-add', names: { button: 'subjects.add' } },
    { target: '#subjects-discipline' },
    { target: '#subjects-save', names: { button: 'common.save' } },
  ] },
  { key: 'template', section: 'schedule', part: 'office', need: 'dir.save:weekTemplate', steps: [
    { href: '#/template', names: { menu: 'nav.setup', tab: 'template.title' } },
    { target: '[data-help="template-cell"]' },
    { target: '#template-subject' },
    { target: '#template-save', names: { button: 'common.save' } },
    { target: '#template-generate', names: { button: 'template.generate' } },
    { target: '#template-create', names: { button: 'template.create' } },
  ] },
  { key: 'pairChange', section: 'schedule', part: 'office', need: 'schedule.changePair', steps: [
    { href: '#/schedule', names: { menu: 'nav.schedule' } },
    { target: '[data-help="pair-change"]' },
    { target: '#pair-teacher' },
    { target: '#pair-save', names: { button: 'common.save' } },
  ] },
  { key: 'responsible', section: 'syllabus', part: 'office', need: 'syllabus.assign', steps: [
    { href: '#/documents/syllabi/development', names: { menu: 'docs.title', tab: 'docs.syllabi', part: 'docs.tab.development' } },
    { target: '[data-help="docs-development-card"]' },
    { target: '#docs-assign', names: { button: 'docs.assign', change: 'docs.reassign' } },
    { target: '#docs-assign-teacher', names: { due: 'docs.due' } },
    { target: '#docs-assign-save', names: { button: 'common.save' } },
  ] },
  { key: 'syllabusApprove', section: 'syllabus', part: 'office', need: 'syllabus.approve', steps: [
    { href: '#/documents/syllabi/review', names: { menu: 'docs.title', tab: 'docs.syllabi', part: 'docs.tab.review' } },
    { target: '[data-help="docs-review-card"]' },
    { target: '[data-help="doc-open"]', names: { button: 'docs.open' } },
    { target: '#syllabus-approve', names: { approve: 'syllabus.action.approve', back: 'syllabus.action.giveBack' } },
    { target: '#syllabus-approve-go', names: { button: 'syllabus.approve.go' } },
  ] },
  { key: 'officeMarks', section: 'journal', part: 'office', need: 'journal.savePair', steps: [
    { href: '#/dir/groups', names: { menu: 'dir.groups' } },
    { target: '[data-help="group-open"]' },
    { target: '[data-help="group-journal"]', names: { tab: 'group.tab.journal' } },
    { target: '[data-help="journal-open"]' },
    { target: '[data-help="journal-pair"]', names: { prev: 'journal.view.prev.week' } },
    { target: '#journal-marks-save', names: { activity: 'journal.marks.activity', button: 'common.save' } },
  ] },
  { key: 'officeClose', section: 'journal', part: 'office', need: 'ledger.closeFinal', steps: [
    { href: '#/ledger', names: { menu: 'docs.title', tab: 'ledger.title' } },
    { target: '[data-help="ledger-open"]' },
    { target: '[data-help="ledger-close"]', names: { button: 'ledger.close.confirm' } },
    { target: '#ledger-close-confirm', names: { check: 'ledger.close.accept', button: 'ledger.close.confirm' } },
    { target: '#ledger-final-close', names: { button: 'ledger.final.close' } },
    { target: '#ledger-final-confirm', names: { button: 'ledger.final.closeConfirm' } },
  ] },
  { key: 'lessonStart', section: 'lesson', part: 'subjects', need: 'lesson.start', steps: [
    { href: '#/', names: { menu: 'nav.today' } },
    { target: '[data-help="lesson-start"]', names: { button: 'home.lessons.start' } },
    {},
  ] },
  { key: 'marks', section: 'lesson', part: 'subjects', need: 'journal.savePair', steps: [
    { href: '#/journal', names: { menu: 'home.mySubjects', tab: 'journal.list.title' } },
    { target: '[data-help="journal-open"]' },
    { target: '[data-help="journal-pair"]', names: { prev: 'journal.view.prev.week' } },
    { target: '#journal-marks-save', names: { activity: 'journal.marks.activity', button: 'common.save' } },
  ] },
  { key: 'taskAdd', section: 'tasks', part: 'subjects', need: 'work.save', steps: [
    { href: '#/tasks', names: { menu: 'home.mySubjects', tab: 'tasks.title' } },
    { target: '[data-help="task-subject"]' },
    { target: '#tasks-new', names: { button: 'tasks.new' } },
    { target: '#task-title' },
    { target: '#task-save', names: { button: 'common.save' } },
  ] },
  { key: 'taskGrade', section: 'tasks', part: 'subjects', need: 'work.grade', steps: [
    { href: '#/tasks', names: { menu: 'home.mySubjects', tab: 'tasks.title' } },
    { target: '[data-help="task-subject"]' },
    { target: '[data-help="task-open"]' },
    { target: '[data-help="check-student"]' },
    { target: '#grade-points' },
    { target: '#grade-check', names: { done: 'work.grade.check', back: 'work.grade.return' } },
  ] },
  { key: 'syllabusFill', section: 'syllabus', part: 'subjects', need: 'syllabus.saveSection', steps: [
    { href: '#/my-subjects', names: { menu: 'home.mySubjects' } },
    { target: '[data-help="subject-syllabus"]', names: { button: 'home.syllabus', open: 'docs.open' } },
    { target: '#syllabus-form-open', names: { fill: 'sform.fill', resume: 'sform.continue', change: 'sform.change' } },
    { target: '#sf-save', stay: true, names: { button: 'common.save' } },
    { target: '#sf-submit', names: { button: 'sform.submit' } },
    { target: '#sf-send', names: { button: 'sform.submit.go', anyway: 'sform.submit.anyway' } },
  ] },
  { key: 'exam', section: 'results', part: 'subjects', need: 'ledger.saveExam', steps: [
    { href: '#/ledger', names: { menu: 'home.mySubjects', tab: 'ledger.title' } },
    { target: '[data-help="ledger-open"]' },
    { target: '#ledger-exam-date', names: { date: 'ledger.exam.date' } },
    { target: '#ledger-exam-enter', names: { button: 'ledger.exam.enter' } },
    { target: '#ledger-exam-save', names: { button: 'ledger.exam.save' } },
  ] },
  { key: 'close', section: 'results', part: 'subjects', need: 'ledger.closeUnit', steps: [
    { href: '#/ledger', names: { menu: 'home.mySubjects', tab: 'ledger.title' } },
    { target: '[data-help="ledger-open"]' },
    { target: '[data-help="ledger-close"]', names: { button: 'ledger.close.confirm' } },
    { target: '#ledger-close-confirm', names: { check: 'ledger.close.accept', button: 'ledger.close.confirm' } },
    { target: '#ledger-final-close', names: { button: 'ledger.final.close' } },
    { target: '#ledger-final-confirm', names: { button: 'ledger.final.closeConfirm' } },
  ] },
  { key: 'request', section: 'results', part: 'subjects', need: 'request.create', steps: [
    { href: '#/requests', names: { menu: 'docs.title', tab: 'request.mine.title' } },
    { href: '#/ledger', names: { menu: 'home.mySubjects', tab: 'ledger.title' } },
    { target: '[data-help="ledger-open"]' },
    { target: '[data-help="request-cell"]' },
    { target: '#request-after' },
    { target: '#request-submit', names: { button: 'request.submit' } },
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

// The part of the questions for the role in the switch; the vice-rector and a student have none.
export const helpPart = (role) => ({ admin: 'office', dean: 'office', teacher: 'subjects' }[role] ?? null);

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
