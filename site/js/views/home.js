import { call } from '../api.js';
import { getUser } from '../session.js';
import { t } from '../i18n.js';
import { el, errorKey, avatar, badge, emptyState, note, pageHeader } from '../ui.js';
import { icon } from '../icons.js';
import { activeRole, menuParts, navFor, countBadge } from '../shell.js';
import { pairCard, weekdayDate, lessonPieces } from './pairParts.js';
import { inExamWeek } from '../pairs.js';
import { todayAction, clockText, cameMark } from '../lesson.js';
import { homeCardLines } from '../work.js';
import { topItems, firstLine, dayText } from '../announce.js';
import { homeRepeats, homeRepeat, dayOf } from '../repeat.js';
import { setupView, officeRows, teacherRows, dayMonth, rowDetail, unfilledLine, ownUnfilledLine, stepSummary, stepHint, stepAction, PHASE_TONES } from '../home.js';

// The student's pairs of «today» (the server says which day that is), kept the same way.
const today = { owner: null, date: null, pairs: null, exam: null, errorKey: null, pending: null };
// The counts of the student's assignments (work.mine), kept the same way.
const work = { owner: null, data: null, errorKey: null, pending: null };
// The subjects of the student's group, kept the same way.
const groupSubjects = { owner: null, list: null, errorKey: null, pending: null };

export function render(root) {
  const user = getUser();
  if (user.kind === 'student') renderStudent(root, user);
  else renderStaff(root, user);
}

function renderStudent(root, user) {
  root.append(
    el('section', { class: 'card profile', 'aria-labelledby': 'home-name' },
      avatar(user.fullName, 'lg'),
      el('div', { class: 'profile__text' },
        el('h1', { class: 'profile__name', id: 'home-name' }, user.fullName),
        el('p', { class: 'profile__role' }, t('role.student')),
        el('p', { class: 'profile__group' },
          el('span', { class: 'muted' }, t('home.group')),
          user.groupName ? badge(user.groupName, 'primary') : el('span', { class: 'muted' }, t('home.noGroup'))))),
    hereSection(user),
    studentAnnounce(user),
    studentRepeat(user),
    homeworkSection(user),
    todaySection(user),
    studentSubjectsSection(user),
    el('a', { class: 'card soon soon--link', href: '#/grades' },
      el('span', { class: 'soon__icon' }, icon('chart')),
      el('div', { class: 'soon__body' },
        el('h2', { class: 'soon__title' }, t('home.grades')),
        el('p', { class: 'soon__text' }, t('home.gradesLead'))),
      icon('chevron', 'soon__go')));
}

// ---- «Я на паре»: a pair of the group whose check-in is open now ----

const HERE_EVERY_MS = 15000;
const here = { owner: null, pair: null, at: 0, pending: null, poll: null, clock: null };

function hereLeft() {
  return here.pair.checkinLeftMs - (performance.now() - here.at);
}

// Asks the server once when the home screen opens, then every 15 s while it is open and visible, but only if the
// student's pairs of today include one that is planned or running. The clock of the device decides nothing.
function hereSection(user) {
  clearInterval(here.poll);
  clearInterval(here.clock);
  const host = el('div', { class: 'here-host', 'aria-live': 'polite' });
  const draw = () => host.replaceChildren(...hereCard());
  if (here.owner !== user.id) Object.assign(here, { owner: user.id, pair: null });
  draw();
  const load = () => {
    if (!here.pending) {
      const owner = user.id;
      here.pending = call('checkin.current', {})
        .then((data) => { if (here.owner === owner) Object.assign(here, { pair: data.pair, at: performance.now() }); }, () => {})
        .finally(() => { here.pending = null; });
    }
    return here.pending.then(() => { if (host.isConnected) draw(); });
  };
  load();
  here.poll = setInterval(() => {
    const planned = today.owner === user.id && today.pairs && today.pairs.some((pair) => pair.date === today.date && ['planned', 'running'].includes(pair.status));
    if (!document.hidden && host.isConnected && planned) load();
  }, HERE_EVERY_MS);
  here.clock = setInterval(() => {
    const left = document.getElementById('home-here-left');
    if (!left || !here.pair) return;
    left.textContent = t('checkin.left', { time: clockText(hereLeft()) });
    if (hereLeft() <= 0 && !here.pending) { here.pair = null; load(); }
  }, 1000);
  return host;
}

function hereCard() {
  const pair = here.pair;
  if (!pair || pair.phase !== 'checkin') return [];
  const place = [pair.subjectName, pair.roomName ? t('lesson.room', { room: pair.roomName }) : null, pair.startTime].filter(Boolean).join(' · ');
  if (cameMark(pair.mark)) {
    return [el('section', { class: 'card here-card is-marked', 'aria-label': t('checkin.title') },
      el('span', { class: 'here-card__tick' }, icon('check')),
      el('div', { class: 'here-card__text' },
        el('p', { class: 'here-card__now' }, t('checkin.now', { place })),
        el('p', { class: 'here-card__done' }, t('checkin.marked', { at: pair.mark.at }))))];
  }
  return [el('section', { class: 'card here-card', 'aria-label': t('checkin.title') },
    el('div', { class: 'here-card__text' },
      el('p', { class: 'here-card__now' }, t('checkin.now', { place })),
      el('p', { class: 'here-card__left', id: 'home-here-left' }, t('checkin.left', { time: clockText(hereLeft()) }))),
    el('a', { class: 'button button--primary here-card__go', href: '#/here' }, icon('checkCircle'), t('checkin.go')))];
}

// «Задания»: how many assignments are new, due by tomorrow, overdue or sent back, and the way to the whole list.
function homeworkSection(user) {
  const body = el('div', { class: 'homework__body', 'aria-live': 'polite' });
  const draw = () => body.replaceChildren(...homeworkBody(user, draw));
  draw();
  loadWork(user).then(draw);
  return el('section', { class: 'card homework', 'aria-labelledby': 'home-homework' },
    el('header', { class: 'today__head' },
      el('span', { class: 'soon__icon homework__icon' }, icon('clipboard')),
      el('h2', { class: 'soon__title', id: 'home-homework' }, t('home.homework'))),
    body,
    el('a', { class: 'button button--primary homework__all', id: 'home-homework-all', href: '#/tasks' }, t('work.home.all')));
}

function homeworkBody(user, redraw) {
  if (work.data) {
    const lines = homeCardLines(work.data.counts);
    if (lines.length === 0) return [el('p', { class: 'homework__none', id: 'home-homework-none' }, t('work.home.none'))];
    return [el('ul', { class: 'homework__lines', id: 'home-homework-lines' }, lines.map((line) => el('li', { class: 'homework__line homework__line--' + line.tone }, t(line.key, line.params))))];
  }
  if (work.errorKey && !work.pending) {
    return [el('div', { class: 'today__failed', role: 'alert' },
      el('p', {}, t(work.errorKey)),
      el('button', {
        type: 'button', class: 'button button--secondary',
        onclick: () => { loadWork(user).then(redraw); redraw(); },
      }, t('common.retry')))];
  }
  return [el('p', { class: 'loading' }, t('common.loading'))];
}

function loadWork(user) {
  if (work.owner !== user.id) Object.assign(work, { owner: user.id, data: null, errorKey: null, pending: null });
  if (!work.pending) {
    const owner = user.id;
    const mine = () => work.owner === owner;
    work.pending = call('work.mine', {})
      .then(
        (data) => { if (mine()) Object.assign(work, { data, errorKey: null }); },
        (error) => { if (mine()) work.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) work.pending = null; });
  }
  return work.pending;
}

// «Сегодня»: the pairs of the student's group today, as on the week, and the way to the whole week.
function todaySection(user) {
  const body = el('div', { class: 'today__body', 'aria-live': 'polite' });
  const date = el('p', { class: 'today__date' });
  const draw = () => {
    date.textContent = today.date ? weekdayDate(today.date) : '';
    body.replaceChildren(...examLine(), todayBody(user, draw));
  };
  draw();
  loadToday(user).then(draw);
  return el('section', { class: 'card today', 'aria-labelledby': 'home-today' },
    el('header', { class: 'today__head' },
      el('span', { class: 'soon__icon today__icon' }, icon('calendar')),
      el('div', { class: 'today__title' }, el('h2', { class: 'soon__title', id: 'home-today' }, t('home.today')), date)),
    body,
    el('a', { class: 'button button--primary today__week', href: '#/my' }, icon('calendar'), t('home.toWeek')));
}

// «Идёт зачётная неделя»: one line when today (the server's day) is inside the credit week.
function examLine() {
  return today.date && inExamWeek(today.date, today.exam)
    ? [el('p', { class: 'today__exam', id: 'home-exam-week' }, icon('calendarOff'), t('schedule.exam.now'))] : [];
}

function todayBody(user, redraw) {
  if (today.pairs) {
    if (today.pairs.length === 0) return el('p', { class: 'today__none' }, t('home.todayNone'));
    return el('ul', { class: 'today__pairs' }, today.pairs.map((pair) => el('li', {}, pairCard(pair, { show: ['teacher'] }))));
  }
  if (today.errorKey && !today.pending) {
    return el('div', { class: 'today__failed', role: 'alert' },
      el('p', {}, t(today.errorKey)),
      el('button', {
        type: 'button', class: 'button button--secondary',
        onclick: () => { loadToday(user).then(redraw); redraw(); },
      }, t('common.retry')));
  }
  return el('p', { class: 'loading' }, t('common.loading'));
}

function loadToday(user) {
  if (today.owner !== user.id) Object.assign(today, { owner: user.id, date: null, pairs: null, exam: null, errorKey: null, pending: null });
  if (!today.pending) {
    const owner = user.id;
    const mine = () => today.owner === owner;
    // Without `from` the server answers with the week of its «today».
    today.pending = call('schedule.mine', {})
      .then(
        (data) => {
          if (!mine()) return;
          const pairs = data.pairs.filter((pair) => pair.date === data.today).sort((a, b) => a.slot - b.slot);
          Object.assign(today, { date: data.today, pairs, exam: data.exam ?? null, errorKey: null });
        },
        (error) => { if (mine()) today.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) today.pending = null; });
  }
  return today.pending;
}

// «Предметы»: the subjects of the group and who teaches them; a subject with a syllabus opens its page.
function studentSubjectsSection(user) {
  const body = el('div', { class: 'courses__body', 'aria-live': 'polite' });
  const draw = () => body.replaceChildren(studentSubjectsBody(user, draw));
  draw();
  loadGroupSubjects(user).then(draw);
  return el('section', { class: 'card courses', 'aria-labelledby': 'home-courses' },
    el('header', { class: 'today__head' },
      el('span', { class: 'soon__icon courses__icon' }, icon('book')),
      el('h2', { class: 'soon__title', id: 'home-courses' }, t('home.subjects'))),
    body);
}

function studentSubjectsBody(user, redraw) {
  if (groupSubjects.list) {
    if (groupSubjects.list.length === 0) return el('p', { class: 'today__none' }, t('home.subjectsNone'));
    return el('ul', { class: 'courses__list' }, groupSubjects.list.map((subject) => {
      // a syllabus hidden while its new version is under review still leads to its page, which says «updating»
      const link = subject.hasSyllabus || subject.updating;
      const note = subject.hasSyllabus ? null : subject.updating ? t('home.syllabusUpdating') : t('home.noSyllabus');
      const text = el('span', { class: 'course__text' },
        el('span', { class: 'course__name' }, subject.name),
        subject.teacherName ? el('span', { class: 'course__teacher' }, subject.teacherName) : null,
        note ? el('span', { class: 'course__none' }, note) : null);
      return el('li', {}, link
        ? el('a', { class: 'course is-link', href: '#/syllabus/' + subject.id }, text, icon('chevron', 'course__go'))
        : el('div', { class: 'course' }, text));
    }));
  }
  if (groupSubjects.errorKey && !groupSubjects.pending) {
    return el('div', { class: 'today__failed', role: 'alert' },
      el('p', {}, t(groupSubjects.errorKey)),
      el('button', {
        type: 'button', class: 'button button--secondary',
        onclick: () => { loadGroupSubjects(user).then(redraw); redraw(); },
      }, t('common.retry')));
  }
  return el('p', { class: 'loading' }, t('common.loading'));
}

function loadGroupSubjects(user) {
  if (groupSubjects.owner !== user.id) Object.assign(groupSubjects, { owner: user.id, list: null, errorKey: null, pending: null });
  if (!groupSubjects.pending) {
    const owner = user.id;
    const mine = () => groupSubjects.owner === owner;
    groupSubjects.pending = call('student.subjects', {})
      .then(
        (data) => { if (mine()) Object.assign(groupSubjects, { list: data.subjects, errorKey: null }); },
        (error) => { if (mine()) groupSubjects.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) groupSubjects.pending = null; });
  }
  return groupSubjects.pending;
}

// Staff: an overview of what the active role works with. The role is switched in the sidebar.
function renderStaff(root, user) {
  const role = activeRole(user);
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  const parts = menuParts(role);
  const sections = [];
  const teacher = parts.includes('subjects') && permissions.includes('teacher.mySubjects');
  const announce = permissions.includes('announce.list') ? announceBlock(user) : null;
  if (announce && !teacher) sections.push(announce);   // the teacher's pairs stand above the announcements
  const board = parts.includes('office') && permissions.includes('home.office');
  const head = pageHeader({ id: 'home-name', title: teacher ? t('nav.today') : user.fullName, lead: board || teacher || !role ? null : t('role.' + role) });
  if (board) sections.push(officeHome(user, permissions, head.querySelector('h1')));
  else if (parts.includes('office')) {
    // an older server without home.office: the tiles of the menu
    sections.push(...menuTiles(permissions, role));
  }
  if (teacher) {
    if (permissions.includes('schedule.mine')) sections.push(examDayCard(user));
    sections.push(teacherHome(user, permissions, role, head.querySelector('h1')));
    if (announce) sections.push(announce);
  }
  root.append(
    head,
    ...(sections.length > 0 ? sections : [emptyState('info', el('p', {}, t('home.nothing')))]));
}

function menuTiles(permissions, role) {
  const items = navFor(permissions, role).flatMap((group) => group.items).filter((item) => item.name !== 'home');
  return items.length > 0 ? [el('ul', { class: 'tiles' }, items.map(tile))] : [];
}

// ---- «Сегодня» of the teacher: «Мои пары» on the left, the things to do on the right ----
// One home.teacher each time the screen is opened (leave() forgets the answer).
const teacherData = { owner: null, data: null, errorKey: null, pending: null };

function loadTeacher(user) {
  if (teacherData.owner !== user.id) Object.assign(teacherData, { owner: user.id, data: null, errorKey: null, pending: null });
  if (!teacherData.pending && !teacherData.data) {
    const owner = user.id;
    const mine = () => teacherData.owner === owner;
    teacherData.pending = call('home.teacher', {})
      .then(
        (data) => { if (mine()) Object.assign(teacherData, { data, errorKey: null }); },
        (error) => { if (mine()) teacherData.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) teacherData.pending = null; });
  }
  return teacherData.pending ?? Promise.resolve();
}

function teacherHome(user, permissions, role, title) {
  const rows = el('div', { 'aria-live': 'polite' });
  const draw = () => {
    const date = teacherData.data?.today ?? today.date;
    title.textContent = date ? t('home.teacher.title', { date: weekdayDate(date) }) : t('nav.today');
    rows.replaceChildren(...teacherBody(user, permissions, role, () => { teacherData.errorKey = null; loadTeacher(user).then(draw); draw(); }));
  };
  draw();
  if (permissions.includes('home.teacher')) loadTeacher(user).then(() => { if (rows.isConnected) draw(); });
  return el('div', { class: 'office-grid' },
    permissions.includes('lesson.mine') ? lessonsSection(user) : null,
    el('div', { class: 'office-side' }, rows, permissions.includes('repeat.list') ? repeatsBlock(user) : null));
}

function teacherBody(user, permissions, role, retry) {
  const data = teacherData.data;
  if (!data) {
    if (!permissions.includes('home.teacher') || (teacherData.errorKey && !teacherData.pending)) {
      return [el('div', { class: 'today__failed', role: 'alert' }, el('p', {}, t('home.unavailable')),
        permissions.includes('home.teacher') ? el('button', { type: 'button', class: 'button button--secondary', onclick: retry }, t('common.retry')) : null),
      ...menuTiles(permissions, role)];
    }
    return [el('p', { class: 'loading' }, t('common.loading'))];
  }
  const rows = teacherRows(data);
  return rows.length > 0 ? [el('ul', { class: 'office-rows' }, rows.map((row) => el('li', {}, teacherRow(row, data))))]
    : [el('p', { class: 'office-done' }, t('home.today.done'))];
}

// The line under the name of a row of the teacher.
function teacherDetail(row, data) {
  if (row.key === 'toCheck') {
    const shown = data.toCheck.slice(0, 2).map((x) => x.name + ' · ' + x.groupName);
    return [...shown, ...(data.toCheck.length > 2 ? [t('home.row.more', { n: data.toCheck.length - 2 })] : [])].join(', ');
  }
  if (row.key === 'unfilled') return ownUnfilledLine(data.unfilled.pairs.length, data.unfilled.units.length);
  return row.syllabus.disciplineName + (row.tone === 'danger' ? ' · ' + t('home.row.late') : '');
}

// The big figure of a row: the days left for a syllabus, «!» when its date has passed, «–» without a date.
function teacherCount(row) {
  if (row.key !== 'syllabus') return String(row.count);
  return row.count === null ? '–' : row.tone === 'danger' ? '!' : t('home.row.days', { n: row.count });
}

function teacherRow(row, data) {
  const name = row.key === 'unfilled' ? t('home.row.myUnfilled')
    : row.key === 'syllabus' ? (row.syllabus.dueDate ? t('home.row.syllabus', { date: dayMonth(row.syllabus.dueDate) }) : t('home.row.syllabusNoDue'))
      : t('home.row.' + row.key);
  const link = (href, text) => ({ href, text });
  const gaps = row.href === null ? [
    ...data.unfilled.pairs.map((x) => link('#/journal/' + encodeURIComponent(x.subjectId), `${dayMonth(x.date)} · ${x.groupName} · ${x.subjectName}`)),
    ...data.unfilled.units.map((x) => link('#/ledger/' + encodeURIComponent(x.subjectId), `${x.name} · ${x.groupName} · ${t('dir.card.unitN', { n: x.unit })}`))] : null;
  return rowCard({ ...row, count: teacherCount(row) }, name, teacherDetail(row, data), gaps);
}

// The teacher's line about the credit week, above «Пары сегодня»: a card only on a day of the credit week.
function examDayCard(user) {
  const host = el('div', { class: 'exam-day-host' });
  const draw = () => host.replaceChildren(...examLine());
  draw();
  loadToday(user).then(() => { if (host.isConnected) draw(); });
  return host;
}

// ---- «Пары сегодня» of the teacher: start a pair or open the screen of a started one ----

const LESSONS_EVERY_MS = 60000;
const lessons = { owner: null, pairs: null, errorKey: null, pending: null, timer: null, message: {} };

// Stops what the home screen keeps running (called by main.js when another screen replaces it).
export function leave() {
  clearInterval(lessons.timer);
  lessons.timer = null;
  clearInterval(here.poll);
  clearInterval(here.clock);
  here.pair = null;
  Object.assign(office, { owner: null, data: null, errorKey: null, pending: null });
  Object.assign(teacherData, { owner: null, data: null, errorKey: null, pending: null });
  Object.assign(repeatHome, { owner: null, count: null, pending: null });
  Object.assign(repeatOwn, { owner: null, home: undefined, pending: null });
  Object.assign(announceHome, { owner: null, items: null, error: null, pending: null });
}

// «Мои пары»: the pairs of today or the line that there are none; it asks again every minute while the page is open and visible.
function lessonsSection(user) {
  const host = el('div', { class: 'lessons-host' });
  const draw = () => host.replaceChildren(...lessonsBody(user, draw));
  draw();
  const load = () => loadLessons(user).then(() => { if (host.isConnected) draw(); });
  load();
  clearInterval(lessons.timer);
  lessons.timer = setInterval(() => { if (!document.hidden) load(); }, LESSONS_EVERY_MS);
  return host;
}

function lessonsBody(user, redraw) {
  if (lessons.owner === user.id && lessons.pairs) {
    return [section('home-lessons', t('home.teacher.pairs'), lessons.pairs.length > 0
      ? el('ul', { class: 'lessons', 'aria-live': 'polite' }, lessons.pairs.map((pair) => el('li', {}, lessonCard(pair, redraw))))
      : el('p', { class: 'office-wait' }, t('home.todayNone')))];
  }
  if (lessons.owner === user.id && lessons.errorKey && !lessons.pairs && !lessons.pending) {
    return [section('home-lessons', t('home.teacher.pairs'), el('div', { class: 'today__failed', role: 'alert' },
      el('p', {}, t(lessons.errorKey)),
      el('button', { type: 'button', class: 'button button--secondary', onclick: () => { loadLessons(user).then(redraw); redraw(); } }, t('common.retry'))))];
  }
  return [];
}

function lessonCard(pair, redraw) {
  const action = todayAction(pair);
  const hint = pair.status === 'closed' ? 'home.lessons.closed'
    : pair.problem === 'start_early' ? 'home.lessons.from'
      : pair.problem === 'start_late' ? 'home.lessons.late' : null;
  const failed = lessons.message[pair.id];
  const open = () => { location.hash = '#/lesson/' + encodeURIComponent(pair.id); };
  const start = el('button', {
    type: 'button', class: 'button button--primary lesson-card__act', id: 'home-lesson-' + pair.id, 'data-help': 'lesson-start',
    onclick: async () => {
      if (start.getAttribute('aria-disabled') === 'true') return;
      start.setAttribute('aria-disabled', 'true');
      try {
        await call('lesson.start', { pairId: pair.id });
        delete lessons.message[pair.id];
        open();
      } catch (error) {
        lessons.message[pair.id] = errorKey(error.code);
        redraw();
      }
    },
  }, icon('grid'), t('home.lessons.start'));
  return el('article', { class: 'card lesson-card' + (pair.status === 'running' ? ' is-running' : '') },
    el('p', { class: 'lesson-card__time' }, pair.startTime, el('span', { class: 'lesson-card__end' }, pair.endTime)),
    el('div', { class: 'lesson-card__main' },
      el('h3', { class: 'lesson-card__subject' }, pair.subjectName),
      el('p', { class: 'lesson-card__meta' },
        pair.groupName ? badge(pair.groupName, 'primary') : null,
        pair.roomName ? el('span', {}, t('lesson.room', { room: pair.roomName })) : null),
      el('p', { class: 'lesson-card__topic' }, pair.topic ? lessonPieces(pair.topic) : t('home.lessons.noTopic'))),
    el('div', { class: 'lesson-card__side' },
      action === 'start' ? start : null,
      action === 'open' ? el('a', { class: 'button button--primary lesson-card__act', href: '#/lesson/' + encodeURIComponent(pair.id) }, icon('grid'), t('home.lessons.open')) : null,
      !action && hint ? el('p', { class: 'lesson-card__hint' }, t(hint, { time: pair.startFrom })) : null,
      failed ? el('p', { class: 'lesson-card__hint lesson-card__hint--error', role: 'alert' }, t(failed, { time: pair.startFrom })) : null));
}

function loadLessons(user) {
  if (lessons.owner !== user.id) Object.assign(lessons, { owner: user.id, pairs: null, errorKey: null, pending: null, message: {} });
  if (!lessons.pending) {
    const owner = user.id;
    const mine = () => lessons.owner === owner;
    lessons.pending = call('lesson.mine', {})
      .then(
        (data) => { if (mine()) Object.assign(lessons, { pairs: data.pairs, errorKey: null }); },
        (error) => { if (mine()) lessons.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) lessons.pending = null; });
  }
  return lessons.pending;
}

// «Мои повторники: N (срок вышел: M)»: one repeat.list each time the home screen is opened (leave() forgets the answer); with no open
// cards of their own, or no answer, there is no block.
const repeatHome = { owner: null, count: null, pending: null };

function repeatsBlock(user) {
  const holder = el('div', { class: 'home-requests', id: 'home-repeats' });
  const draw = () => {
    holder.replaceChildren();
    if (repeatHome.count && repeatHome.count.open > 0) {
      const { open, overdue } = repeatHome.count;
      holder.append(el('a', { class: 'card home-requests__link', id: 'home-repeats-link', href: '#/repeats' },
        el('span', { class: 'tile__icon' }, icon('sheet')),
        el('span', { class: 'home-requests__text' }, t('home.repeat.mine', { n: open }), overdue > 0 ? ' ' + t('home.repeat.overdue', { n: overdue }) : null),
        icon('chevron', 'tile__go')));
    }
  };
  if (repeatHome.owner !== user.id) Object.assign(repeatHome, { owner: user.id, count: null, pending: null });
  if (repeatHome.count === null && !repeatHome.pending) {
    const owner = user.id;
    repeatHome.pending = call('repeat.list', {})
      .then((data) => { if (repeatHome.owner === owner) repeatHome.count = homeRepeats(Array.isArray(data.repeats) ? data.repeats : []); }, () => {})
      .finally(() => { if (repeatHome.owner === owner) repeatHome.pending = null; });
    repeatHome.pending.then(draw);
  }
  draw();
  return holder;
}

// The student's card «Повторный курс»: only while a repeat goes; one repeat.mine each time the home screen is opened (leave() forgets it).
const repeatOwn = { owner: null, home: undefined, pending: null };

function studentRepeat(user) {
  const holder = el('div', { class: 'home-repeat', id: 'home-repeat' });
  const draw = () => {
    holder.replaceChildren();
    const info = repeatOwn.home;
    if (!info) return;
    const { subjectName, deadline, overdue } = info.nearest;
    holder.append(el('section', { class: 'card home-repeat__card' + (overdue ? ' is-overdue' : ''), 'aria-labelledby': 'home-repeat-title' },
      el('h2', { class: 'section__title home-repeat__title', id: 'home-repeat-title' }, t('home.repeat.title')),
      el('p', { class: 'home-repeat__subject' }, subjectName),
      el('p', { class: 'home-repeat__deadline' }, overdue ? badge(t('home.repeat.late'), 'warning') : t('home.repeat.until', { date: dayOf(deadline) })),
      info.count > 1 ? el('p', { class: 'muted home-repeat__others' }, t('home.repeat.others', { n: info.count - 1 })) : null,
      el('a', { class: 'button button--secondary home-repeat__more', id: 'home-repeat-more', href: '#/grades' }, t('home.repeat.more'), icon('chevron'))));
  };
  if (repeatOwn.owner !== user.id) Object.assign(repeatOwn, { owner: user.id, home: undefined, pending: null });
  if (repeatOwn.home === undefined && !repeatOwn.pending) {
    const owner = user.id;
    repeatOwn.pending = call('repeat.mine', {})
      .then((data) => { if (repeatOwn.owner === owner) repeatOwn.home = homeRepeat(Array.isArray(data.repeats) ? data.repeats : []); }, () => {})
      .finally(() => { if (repeatOwn.owner === owner) repeatOwn.pending = null; });
    repeatOwn.pending.then(draw);
  }
  draw();
  return holder;
}

// «Объявления»: the last three at the top of the home screen, one announce.list each time the screen is opened (leave() forgets them);
// with none, or no answer, there is no block. Title and the first line are only text.
const announceHome = { owner: null, items: null, error: null, pending: null };

function announceBlock(user) {
  const holder = el('div', { class: 'home-announce', id: 'home-announce' });
  const draw = () => {
    holder.replaceChildren();
    if (!announceHome.items || announceHome.items.length === 0) return;
    holder.append(el('section', { class: 'card home-announce__card', 'aria-labelledby': 'home-announce-title' },
      el('header', { class: 'home-announce__head' },
        el('span', { class: 'tile__icon' }, icon('bell')),
        el('h2', { class: 'section__title home-announce__title', id: 'home-announce-title' }, t('announce.title'))),
      el('ul', { class: 'home-announce__list' }, topItems(announceHome.items).map((item) => el('li', { class: 'home-announce__item' },
        el('a', { class: 'home-announce__link', href: '#/announcements' },
          el('span', { class: 'home-announce__name' }, item.title),
          firstLine(item.text) ? el('span', { class: 'home-announce__line' }, firstLine(item.text)) : null)))),
      el('a', { class: 'home-announce__all', id: 'home-announce-all', href: '#/announcements' }, t('announce.home.all'), icon('chevron'))));
  };
  if (announceHome.owner !== user.id) Object.assign(announceHome, { owner: user.id, items: null, error: null, pending: null });
  if (announceHome.items === null && !announceHome.pending) {
    const owner = user.id;
    announceHome.pending = call('announce.list', {})
      .then((data) => { if (announceHome.owner === owner) announceHome.items = Array.isArray(data.items) ? data.items : []; }, () => {})
      .finally(() => { if (announceHome.owner === owner) announceHome.pending = null; });
    announceHome.pending.then(draw);
  }
  draw();
  return holder;
}

// The student's block «Объявления»: the last three (announce.list gives him only what is for him), a tap opens the text in place.
function studentAnnounce(user) {
  const holder = el('section', { class: 'card home-announce__card home-announce--student', id: 'home-announce', 'aria-labelledby': 'home-announce-title' });
  const open = new Set();
  const draw = () => {
    const items = announceHome.items;
    holder.replaceChildren(el('header', { class: 'home-announce__head' },
      el('span', { class: 'tile__icon' }, icon('bell')),
      el('h2', { class: 'section__title home-announce__title', id: 'home-announce-title' }, t('home.news'))));
    if (announceHome.error) { holder.append(note('error', t(announceHome.error), { role: 'alert', id: 'home-announce-error' })); return; }
    if (items === null) { holder.append(el('p', { class: 'loading' }, t('announce.loading'))); return; }
    if (items.length === 0) holder.append(el('p', { class: 'homework__none', id: 'home-announce-none' }, t('announce.home.empty')));
    else {
      holder.append(el('ul', { class: 'home-announce__list' }, topItems(items).map((item) => {
        const full = open.has(item.id);
        return el('li', { class: 'home-announce__item' },
          el('button', {
            type: 'button', class: 'home-announce__link home-announce__toggle', id: 'home-announce-item-' + item.id, 'aria-expanded': String(full),
            onclick: () => { if (open.has(item.id)) open.delete(item.id); else open.add(item.id); draw(); document.getElementById('home-announce-item-' + item.id)?.focus(); },
          },
          el('span', { class: 'home-announce__name' }, item.title),
          el('span', { class: 'home-announce__by' }, t('announce.by', { name: item.authorName || '—', date: dayText(item.createdAt) })),
          item.text ? el('span', { class: 'home-announce__line' + (full ? ' is-full' : ' is-two') }, item.text) : null));
      })));
    }
    holder.append(el('a', { class: 'home-announce__all', id: 'home-announce-all', href: '#/announcements' }, t('announce.home.all'), icon('chevron')));
  };
  if (announceHome.owner !== user.id) Object.assign(announceHome, { owner: user.id, items: null, error: null, pending: null });
  if (announceHome.items === null && !announceHome.pending) {
    const owner = user.id;
    announceHome.pending = call('announce.list', {})
      .then((data) => { if (announceHome.owner === owner) { announceHome.items = Array.isArray(data.items) ? data.items : []; announceHome.error = null; } },
        (failure) => { if (announceHome.owner === owner) announceHome.error = errorKey(failure && failure.code); })
      .finally(() => { if (announceHome.owner === owner) announceHome.pending = null; });
    announceHome.pending.then(() => { if (holder.isConnected) draw(); });
  }
  draw();
  return holder;
}

// ---- The home screen of the office: «С чего начать» while the journal is empty, «Дела на сегодня» and the pairs of today ----
// One home.office each time the screen is opened (leave() forgets the answer).
const office = { owner: null, data: null, errorKey: null, pending: null };

function loadOffice(user) {
  if (office.owner !== user.id) Object.assign(office, { owner: user.id, data: null, errorKey: null, pending: null });
  if (!office.pending && !office.data) {
    const owner = user.id;
    const mine = () => office.owner === owner;
    office.pending = call('home.office', {})
      .then(
        (data) => { if (mine()) Object.assign(office, { data, errorKey: null }); },
        (error) => { if (mine()) office.errorKey = errorKey(error.code); },
      )
      .finally(() => { if (mine()) office.pending = null; });
  }
  return office.pending ?? Promise.resolve();
}

function officeHome(user, permissions, title) {
  const host = el('div', { class: 'office-home', 'aria-live': 'polite' });
  const draw = () => {
    host.replaceChildren(...officeBody(user, permissions, title, () => { office.errorKey = null; loadOffice(user).then(draw); draw(); }));
  };
  title.textContent = user.fullName;
  draw();
  loadOffice(user).then(() => { if (host.isConnected) draw(); });
  return host;
}

function officeBody(user, permissions, title, retry) {
  const data = office.data;
  if (!data) {
    if (office.errorKey && !office.pending) {
      return [el('div', { class: 'today__failed', role: 'alert' }, el('p', {}, t('home.unavailable')),
        el('button', { type: 'button', class: 'button button--secondary', onclick: retry }, t('common.retry'))),
      ...menuTiles(permissions, activeRole(user))];
    }
    return [el('p', { class: 'loading' }, t('common.loading'))];
  }
  const setup = setupView(data.setup, permissions);
  const date = weekdayDate(data.today);
  title.textContent = setup ? t('home.greeting', { name: firstName(user.fullName) }) : t('home.today.title', { date });
  const rows = officeRows(data, permissions);
  const todayRows = rows.length > 0
    ? el('ul', { class: 'office-rows' }, rows.map((row) => el('li', {}, officeRow(row, data))))
    : el('p', { class: setup ? 'office-wait' : 'office-done' }, setup ? t('home.today.wait') : t('home.today.done'));
  const pairs = data.pairs ? pairsCard(data.pairs, permissions) : null;
  const second = setup
    ? [el('section', { class: 'card office-card', 'aria-labelledby': 'office-today' },
      el('h2', { class: 'section__title', id: 'office-today' }, t('home.today.title', { date })), todayRows), pairs]
    : [pairs];
  return [el('div', { class: 'office-grid' },
    setup ? setupCard(setup) : todayRows,
    el('div', { class: 'office-side' }, ...second))];
}

function firstName(fullName) {
  const words = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return words[1] ?? words[0] ?? '';
}

function setupCard(setup) {
  return el('section', { class: 'card office-card office-setup', 'aria-labelledby': 'office-setup' },
    el('h2', { class: 'section__title', id: 'office-setup' }, t('home.setup.title')),
    el('p', { class: 'office-setup__progress' }, t('home.setup.progress', { done: setup.done, total: setup.total })),
    el('div', {
      class: 'office-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(setup.total), 'aria-valuenow': String(setup.done),
    }, el('span', { class: 'office-bar__fill', style: 'width:' + Math.round((setup.done / setup.total) * 100) + '%' })),
    el('ol', { class: 'office-steps' }, setup.items.map((item, index) => setupRow(item, index))));
}

function setupRow(item, index) {
  const text = item.done ? stepSummary(item.step) : stepHint(item.step);
  return el('li', { class: 'office-step' + (item.done ? ' is-done' : '') + (item.primary ? ' is-first' : '') },
    el('span', { class: 'office-step__mark', 'aria-hidden': 'true' }, item.done ? icon('check') : String(index + 1)),
    el('span', { class: 'office-step__text' },
      el('span', { class: 'office-step__name' }, t('home.setup.step.' + item.key)),
      text ? el('span', { class: 'office-step__hint' }, text) : null),
    !item.done && item.href
      ? el('a', { class: 'office-step__go' + (item.primary ? ' button button--primary' : ''), href: item.href }, stepAction(item.step, item.primary))
      : null);
}

function officeRow(row, data) {
  const unfilled = row.href ? null : data.unfilled.map((x) => ({ href: '#/dir/staff/' + encodeURIComponent(x.staffId), text: unfilledLine(x) }));
  return rowCard(row, t('home.row.' + row.key), rowDetail(row, data), unfilled);
}

// A row of «Дела на сегодня»: the figure, the name and the line under it. The whole row is a link, or, when `items`
// ([{ href, text }]) is given, opens that list in place.
function rowCard(row, name, detail, items) {
  const body = [
    el('span', { class: 'office-row__count office-row__count--' + (row.tone ?? row.key) }, String(row.count)),
    el('span', { class: 'office-row__text' },
      el('span', { class: 'office-row__name' }, name),
      el('span', { class: 'office-row__detail' }, detail))];
  if (!items) return el('a', { class: 'card office-row', href: row.href }, ...body, el('span', { class: 'office-row__go' }, t('home.setup.open'), icon('chevron')));
  const list = el('ul', { class: 'office-unfilled', hidden: true }, items.map((x) => el('li', {}, el('a', { href: x.href }, x.text))));
  const toggle = el('button', {
    type: 'button', class: 'card office-row', 'aria-expanded': 'false',
    onclick: () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      list.hidden = !open;
    },
  }, ...body, el('span', { class: 'office-row__go' }, icon('chevron', 'office-row__caret')));
  return el('div', { class: 'office-row-wrap' }, toggle, list);
}

function pairsCard(pairs, permissions) {
  const link = permissions.includes('journal.get');
  const body = pairs.length === 0
    ? el('p', { class: 'office-wait' }, t('home.pairs.none'))
    : el('div', { class: 'table-scroll' }, el('table', { class: 'table office-pairs' },
      el('thead', {}, el('tr', {}, ['time', 'group', 'subject'].map((c) => el('th', { scope: 'col' }, t('home.pairs.col.' + c))), el('th', { scope: 'col' }, el('span', { class: 'visually-hidden' }, t('home.pairs.title'))))),
      el('tbody', {}, pairs.map((pair) => el('tr', {},
        el('td', {}, pair.startTime),
        el('td', {}, pair.groupName),
        el('td', {}, link ? el('a', { class: 'office-pairs__link', href: '#/journal/' + encodeURIComponent(pair.subjectId) }, pair.subjectName) : pair.subjectName),
        el('td', {}, badge(t('home.phase.' + pair.phase), PHASE_TONES[pair.phase])))))));
  return el('section', { class: 'card office-card', 'aria-labelledby': 'office-pairs' },
    el('h2', { class: 'section__title', id: 'office-pairs' }, t('home.pairs.title')), body);
}

function section(id, title, body) {
  return el('section', { class: 'section', 'aria-labelledby': id }, el('h2', { class: 'section__title', id }, title), body);
}

function tile(item) {
  return el('li', {}, el('a', { class: 'card tile' + (item.name === 'import' ? ' tile--accent' : ''), href: item.href },
    el('span', { class: 'tile__icon' }, icon(item.icon)),
    el('span', { class: 'tile__text' },
      el('span', { class: 'tile__title' }, t(item.textKey), item.count ? countBadge('nav-count tile__count') : null),
      item.hintKey ? el('span', { class: 'tile__hint' }, t(item.hintKey)) : null),
    icon('chevron', 'tile__go')));
}
