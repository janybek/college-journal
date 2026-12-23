import { call } from '../api.js';
import { getUser } from '../session.js';
import { t } from '../i18n.js';
import { el, errorKey, badge, emptyState } from '../ui.js';
import { icon } from '../icons.js';
import { teacherBadge, teacherAction } from '../subjects.js';

// «Мои предметы»: the subjects of the teacher with the buttons to their journal, assignments, ledger and syllabus.
// Last known list: shown at once, refreshed in the background on every visit.
const subjects = { owner: null, list: null, errorKey: null, pending: null };

export function render(root) {
  const user = getUser();
  const body = el('div', { 'aria-live': 'polite' });
  const draw = () => body.replaceChildren(subjectsBody(user, draw));
  draw();
  loadSubjects(user).then(draw);
  root.append(el('h1', { class: 'visually-hidden' }, t('home.mySubjects')), body);
}

function subjectsBody(user, redraw) {
  if (subjects.list) {
    if (subjects.list.length === 0) return emptyState('book', el('p', {}, t('home.noSubjects')));
    const granted = Array.isArray(user.permissions) ? user.permissions : [];
    const rights = { plans: granted.includes('syllabus.get'), journal: granted.includes('journal.get'), tasks: granted.includes('work.list'), ledger: granted.includes('ledger.get') };
    return el('ul', { class: 'card list' }, subjects.list.map((subject) => subjectRow(subject, rights)));
  }
  if (subjects.errorKey && !subjects.pending) {
    return emptyState('alert',
      el('p', {}, t(subjects.errorKey)),
      el('button', {
        type: 'button', class: 'button button--secondary',
        onclick: () => { loadSubjects(user).then(redraw); redraw(); },
      }, t('common.retry')));
  }
  return el('p', { class: 'loading' }, t('common.loading'));
}

// A subject of the teacher: the group, the students, the state of the syllabus. A returned syllabus is the one thing
// waiting on the teacher: its row carries the warning colour and says what to do; its button stands out.
function subjectRow(subject, rights) {
  const mark = teacherBadge(subject.syllabus);
  const returned = mark.key === 'home.syllabusState.returned' && teacherAction(subject.syllabus) === 'edit';
  const nameId = 'subject-' + subject.id;
  const markId = 'subject-mark-' + subject.id;
  const go = (right, href, iconName, text) => (right ? el('a', { class: 'button button--secondary subject__plan', href, 'aria-describedby': nameId }, icon(iconName), text) : null);
  const id = encodeURIComponent(subject.id);
  const buttons = [
    go(rights.journal, '#/journal/' + id, 'table', t('journal.title')),
    go(rights.tasks, '#/tasks/' + id, 'clipboard', t('tasks.title')),
    go(rights.ledger, '#/ledger/' + id, 'sheet', t('group.tab.ledger')),
    rights.plans ? el('a', {
      class: 'button subject__plan ' + (returned ? 'button--primary' : 'button--secondary'),
      href: '#/syllabus/' + subject.id, 'data-help': 'subject-syllabus', 'aria-describedby': nameId + ' ' + markId,
    }, icon('clipboard'), t(teacherAction(subject.syllabus) === 'open' ? 'docs.open' : 'home.syllabus')) : null,
  ].filter(Boolean);
  return el('li', { class: 'list__row subject' + (returned ? ' is-returned' : '') },
    el('span', { class: 'list__icon' }, icon('book')),
    el('span', { class: 'subject__main' },
      el('span', { class: 'subject__name', id: nameId }, subject.name),
      returned ? el('span', { class: 'subject__alert' }, t('home.syllabusReturned')) : null),
    subject.groupName ? badge(subject.groupName, 'primary') : null,
    el('span', { class: 'subject__count' }, t('home.studentCount', { count: subject.studentCount })),
    el('span', { class: 'subject__mark', id: markId }, badge(t(mark.key), mark.tone, true)),
    buttons.length > 0 ? el('span', { class: 'subject__actions' }, buttons) : null);
}

function loadSubjects(user) {
  if (subjects.owner !== user.id) Object.assign(subjects, { owner: user.id, list: null, errorKey: null, pending: null });
  if (!subjects.pending) {
    const owner = user.id;
    const mine = () => subjects.owner === owner;
    subjects.pending = call('teacher.mySubjects', {})
      .then(
        (data) => { if (mine()) Object.assign(subjects, { list: data.subjects, errorKey: null }); },
        (error) => { if (mine()) subjects.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) subjects.pending = null; });
  }
  return subjects.pending;
}
