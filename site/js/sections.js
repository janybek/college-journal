// Sections of the office menu and the strip of tabs over a screen. Pure: no DOM. The server checks every right itself;
// the tabs only leave out what `permissions` do not allow.

// Menu parts each staff role works with; inside a part only what `permissions` allow is shown.
const MENU_BY_ROLE = new Map([['admin', ['office']], ['dean', ['office']], ['prorector', ['office']], ['teacher', ['subjects']]]);
export const menuParts = (role) => MENU_BY_ROLE.get(role) ?? [];

// [name, href, textKey, need]; need 'import.apply:*' is any right with that start. The hrefs of the group end before the id.
const rows = (list) => list.map(([name, href, textKey, need]) => ({ name, href, textKey, need }));
export const SECTIONS = {
  people: rows([['students', '#/dir/students', 'dir.students', 'dir.list:students'], ['staff', '#/dir/staff', 'dir.staff', 'dir.list:staff']]),
  documents: rows([['syllabi', '#/documents', 'docs.syllabi', 'docs.syllabi'], ['requests', '#/requests', 'request.queue.title', 'request.queue'],
    ['ledgers', '#/ledger', 'ledger.title', 'ledger.list'], ['repeats', '#/repeats', 'repeat.title', 'repeat.list'], ['tasks', '#/tasks', 'tasks.title', 'work.overview'],
    ['stateExams', '#/state-exams', 'stateExam.title', 'stateExam.list'], ['announcements', '#/announcements', 'announce.title', 'announce.list'],
    ['journalLog', '#/journal-log', 'journalLog.title', 'journal.log']]),
  setup: rows([['settings', '#/settings', 'settings.title', 'settings.get'], ['weekTemplate', '#/template', 'template.title', 'dir.list:weekTemplate'],
    ['disciplines', '#/dir/disciplines', 'dir.disciplines', 'dir.list:disciplines'], ['rooms', '#/dir/rooms', 'dir.rooms', 'dir.list:rooms'],
    ['subjects', '#/subjects', 'subjects.title', 'subjects.overview'], ['import', '#/import', 'import.title', 'import.apply:*']]),
  group: rows([['overview', '#/dir/groups/', 'group.tab.overview', 'dir.card:groups'], ['journals', '#/journal/group/', 'group.tab.journal', 'journal.list'],
    ['ledgers', '#/ledger/group/', 'group.tab.ledger', 'ledger.list'], ['schedule', '#/schedule/group/', 'group.tab.schedule', 'schedule.list'],
    ['students', '#/dir/students/group/', 'group.tab.students', 'dir.list:students'], ['repeats', '#/repeats/group/', 'group.tab.repeats', 'repeat.list']]),
  teacherDocuments: rows([['syllabi', '#/documents', 'docs.syllabi', 'docs.syllabi'], ['requests', '#/requests', 'request.mine.title', 'request.mine'],
    ['repeats', '#/repeats', 'repeat.mine.title', 'repeat.list'], ['stateExams', '#/state-exams', 'stateExam.title', 'stateExam.list'],
    ['announcements', '#/announcements', 'announce.title', 'announce.list']]),
  mySubjects: rows([['mySubjects', '#/my-subjects', 'home.mySubjects', 'teacher.mySubjects'], ['journals', '#/journal', 'journal.list.title', 'journal.list'],
    ['tasks', '#/tasks', 'tasks.title', 'work.overview'], ['ledgers', '#/ledger', 'ledger.title', 'ledger.list']]),
};

const allowed = (need, list) => (need.endsWith(':*') ? list.some((p) => p.startsWith(need.slice(0, -1))) : list.includes(need));

export function tabsOf(section, permissions, groupId) {
  const list = Array.isArray(permissions) ? permissions : [];
  const suffix = section === 'group' ? encodeURIComponent(groupId ?? '') : '';
  return (SECTIONS[section] ?? []).filter((tab) => allowed(tab.need, list))
    .map(({ name, href, textKey }) => ({ name, href: href + suffix, textKey }));
}

// The menu item of a screen.
export function menuCurrent(view, params, role) {
  if (!menuParts(role).includes('office')) return teacherCurrent(view, params);
  const table = params.table;
  switch (view) {
    case 'home': return 'home';
    case 'journalList': case 'journal': case 'ledger': return 'groups';
    case 'ledgerList': case 'repeats': if (params.groupId !== undefined) return 'groups'; return 'documents';
    case 'schedule': return params.groupId !== undefined ? 'groups' : 'schedule';
    case 'directory': case 'dirCard':
      if (table === 'groups' || (table === 'students' && params.groupId !== undefined)) return 'groups';
      return table === 'rooms' || table === 'disciplines' ? 'setup' : 'people';
    case 'personCard': return 'people';
    case 'journalLog': return params.subjectId !== undefined ? 'groups' : 'documents';
    case 'settings': case 'weekTemplate': case 'subjects': case 'import': return 'setup';
    case 'documents': case 'docCard': case 'requests': case 'repeat': case 'tasks': case 'task':
    case 'stateExams': case 'stateExam': case 'announcements': case 'syllabus': case 'syllabusForm': return 'documents';
    default: return view;
  }
}

// The menu item of a screen of the teacher: «Мои предметы», «Расписание» or «Документы» (the home and the rest are named after the screen).
function teacherCurrent(view, params) {
  switch (view) {
    case 'mySubjects': case 'journalList': case 'journal': case 'tasks': case 'task': case 'ledgerList': case 'ledger': case 'syllabusForm': case 'journalLog': return 'mySubjects';
    case 'syllabus': return params.disciplineId !== undefined ? 'documents' : 'mySubjects';
    case 'documents': case 'docCard': case 'requests': case 'repeats': case 'repeat': case 'stateExams': case 'stateExam': case 'announcements': return 'documents';
    default: return view;
  }
}

const DOCUMENT_TABS = {
  documents: 'syllabi', docCard: 'syllabi', syllabus: 'syllabi', syllabusForm: 'syllabi', requests: 'requests', repeat: 'repeats', repeats: 'repeats',
  task: 'tasks', tasks: 'tasks', stateExam: 'stateExams', stateExams: 'stateExams', announcements: 'announcements',
};
const SETUP_TABS = { settings: 'settings', weekTemplate: 'weekTemplate', subjects: 'subjects', import: 'import' };

// The strips of the teacher: the lists of «Мои предметы» (not the screens of one subject) and the tabs of «Документы».
const TEACHER_SUBJECTS_TABS = { mySubjects: 'mySubjects', journalList: 'journals', tasks: 'tasks', ledgerList: 'ledgers' };
function teacherSection(view, params) {
  if (TEACHER_SUBJECTS_TABS[view] && !(view === 'tasks' && params.subjectId !== undefined)) return { section: 'mySubjects', tab: TEACHER_SUBJECTS_TABS[view] };
  if (view === 'syllabus' && params.disciplineId === undefined) return null;
  return DOCUMENT_TABS[view] && view !== 'syllabusForm' && view !== 'task' && view !== 'tasks' ? { section: 'teacherDocuments', tab: DOCUMENT_TABS[view] } : null;
}

// Which strip of tabs stands over the screen and which tab is chosen; null for none. The strip of a group also names the group.
export function sectionOf(view, params, role) {
  if (!menuParts(role).includes('office')) return teacherSection(view, params);
  const group = (tab, groupId) => ({ section: 'group', tab, groupId });
  const table = params.table;
  if (view === 'dirCard' && table === 'groups') return group('overview', params.id);
  if (params.groupId !== undefined) {
    if (view === 'journalList') return group('journals', params.groupId);
    if (view === 'schedule') return group('schedule', params.groupId);
    if (view === 'directory') return group('students', params.groupId);
    if (view === 'ledgerList') return group('ledgers', params.groupId);
    if (view === 'repeats') return group('repeats', params.groupId);
  }
  if (view === 'directory' && (table === 'students' || table === 'staff')) return { section: 'people', tab: table };
  if (view === 'personCard') return { section: 'people', tab: table };
  if (view === 'directory' && (table === 'disciplines' || table === 'rooms')) return { section: 'setup', tab: table };
  if (SETUP_TABS[view]) return { section: 'setup', tab: SETUP_TABS[view] };
  if (view === 'ledgerList') return { section: 'documents', tab: 'ledgers' };
  if (view === 'journalLog' && params.subjectId === undefined) return { section: 'documents', tab: 'journalLog' };
  if (DOCUMENT_TABS[view]) return { section: 'documents', tab: DOCUMENT_TABS[view] };
  return null;
}

// The id of the group whose strip stands over the screen, or null. Whoever may not open the card of a group has no strip.
export function groupOf(view, params, role, permissions) {
  const section = sectionOf(view, params, role);
  const list = Array.isArray(permissions) ? permissions : [];
  return section?.section === 'group' && list.includes('dir.card:groups') ? section.groupId : null;
}
