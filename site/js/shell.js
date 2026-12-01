import { t, tCount, getLang, LANGS } from './i18n.js';
import { getUser, getPref, setPref } from './session.js';
import { el, avatar, iconButton, refresh } from './ui.js';
import { icon } from './icons.js';
import { currentTheme, toggleTheme } from './theme.js';
import { menuParts, tabsOf, menuCurrent, sectionOf, groupOf, SECTIONS } from './sections.js';
import { groupInfo, loadGroupInfo } from './groupHead.js';
import { isTestSite } from './env.js';
import { reviewCount, onReviewCount } from './reviewCount.js';

// The frame around the screens: sign-in pages (a centred card), the student's phone bar, and the staff layout
// with a sidebar (a drawer on narrow screens) and a top bar. The server checks every right itself; the
// navigation only leaves out what the person's `permissions` do not allow.

const HOME = { name: 'home', href: '#/', textKey: 'nav.home', icon: 'home' };
// «Документы»; the number of the versions on approval only for whoever has the queue.
const documentsItem = (list) => ({ name: 'documents', href: '#/documents', textKey: 'docs.title', icon: 'clipboard', count: list.includes('syllabus.queue') });
const ANNOUNCEMENTS = { name: 'announcements', href: '#/announcements', textKey: 'announce.title', icon: 'bell' };
// Keep in step with the breakpoint in app.css where the sidebar becomes a drawer.
const WIDE = '(min-width: 900px)';

export function permissions() {
  const user = getUser();
  return user && Array.isArray(user.permissions) ? user.permissions : [];
}

export { menuParts };

// The id of the group whose strip stands over this screen of the signed-in person, or null.
export const stripGroup = (view, params) => {
  const user = getUser();
  return user && user.kind !== 'student' ? groupOf(view, params, activeRole(user), user.permissions) : null;
};

// The role whose menu is shown: the one chosen on this device if the person still has it, else the first.
export function activeRole(user) {
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const saved = getPref('role');
  return roles.includes(saved) ? saved : roles[0];
}

// Navigation groups for a role: [{ titleKey, items: [{ name, href, textKey, icon, hintKey, count? }] }]. Pure, for tests.
// hintKey: the line under the item's tile on the home screen; count: the item shows the number of reviewCount.js.
// The teacher's home is the list of their subjects, so their first item is named after it.
export function navFor(permissionList, role) {
  const list = Array.isArray(permissionList) ? permissionList : [];
  const parts = menuParts(role);
  if (parts.includes('subjects') && list.includes('teacher.mySubjects')) {
    const items = [{ ...HOME, textKey: 'home.mySubjects', icon: 'book' }];
    if (list.includes('schedule.mine')) items.push({ name: 'mySchedule', href: '#/my', textKey: 'my.title', icon: 'calendar' });
    if (list.includes('journal.list')) items.push({ name: 'journalList', href: '#/journal', textKey: 'journal.title', icon: 'table' });
    if (list.includes('work.overview')) items.push({ name: 'tasks', href: '#/tasks', textKey: 'tasks.title', icon: 'clipboard' });
    if (list.includes('ledger.list')) items.push({ name: 'ledgerList', href: '#/ledger', textKey: 'ledger.title', icon: 'sheet' });
    if (list.includes('repeat.list')) items.push({ name: 'repeats', href: '#/repeats', textKey: 'repeat.mine.title', icon: 'sheet' });
    if (list.includes('request.mine')) items.push({ name: 'requests', href: '#/requests', textKey: 'request.mine.title', icon: 'clipboard' });
    if (list.includes('stateExam.list')) items.push({ name: 'stateExams', href: '#/state-exams', textKey: 'stateExam.title', icon: 'sheet' });
    if (list.includes('docs.syllabi')) items.push({ ...documentsItem(list), hintKey: 'docs.hint' });
    if (list.includes('announce.list')) items.push(ANNOUNCEMENTS);
    return [{ titleKey: 'nav.teaching', items }];
  }
  const groups = [{ titleKey: null, items: [HOME] }];
  if (!parts.includes('office')) return groups;
  // A section's item leads to its first tab; without tabs there is no item.
  const first = (section, item) => { const [tab] = tabsOf(section, list); return tab ? { ...item, href: tab.href } : null; };
  const items = groups[0].items;
  if (list.includes('dir.list:groups')) items.push({ name: 'groups', href: '#/dir/groups', textKey: 'dir.groups', icon: 'layers' });
  items.push(first('people', { name: 'people', textKey: 'nav.people', icon: 'cap' }));
  if (list.includes('schedule.list')) items.push({ name: 'schedule', href: '#/schedule', textKey: 'nav.schedule', icon: 'calendar' });
  items.push(first('documents', { name: 'documents', textKey: 'docs.title', icon: 'clipboard', count: list.includes('syllabus.queue') }));
  groups[0].items = items.filter(Boolean);
  const setup = first('setup', { name: 'setup', textKey: 'nav.setup', icon: 'settings' });
  if (setup) groups.push({ titleKey: null, divider: true, items: [setup] });
  return groups;
}

// Drawer (narrow screens). Its state outlives a redraw, so a role switch inside it keeps it open; any change of
// address closes it.

let drawerOpen = false;
let drawerHash = null;
let listening = false;

function setDrawer(open, returnFocus) {
  drawerOpen = open;
  const shell = document.querySelector('.shell');
  if (!shell) return;
  shell.classList.toggle('is-drawer-open', open);
  shell.querySelector('.shell__body').inert = open;
  const menuButton = document.getElementById('menu-open');
  menuButton.setAttribute('aria-expanded', String(open));
  if (open) (shell.querySelector('.nav-link[aria-current="page"]') ?? shell.querySelector('.nav-link')).focus();
  else if (returnFocus) menuButton.focus();
}

const closeDrawer = () => { if (drawerOpen) setDrawer(false, true); };

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawerOpen && !document.querySelector('dialog[open]')) closeDrawer();
  });
  // Widening the window turns the drawer back into a sidebar: nothing may stay inert.
  const wide = window.matchMedia(WIDE);
  wide.addEventListener('change', () => { if (wide.matches && drawerOpen) setDrawer(false, false); });
  // A new number of versions under review changes the menu and the home tile in place.
  onReviewCount(() => {
    for (const shown of document.querySelectorAll('[data-review-count]')) shown.replaceWith(countBadge(shown.dataset.reviewCount));
  });
}

// The number of versions under review beside an item of the menu (or its tile on the home screen). Nothing for 0
// and while the number is not known yet: an empty placeholder keeps the place to fill in.
export function countBadge(className = 'nav-count') {
  const n = reviewCount();
  if (n === null || n === 0) return el('span', { 'data-review-count': className, hidden: true });
  return el('span', { class: className, 'data-review-count': className }, String(n));
}

// Builds the frame for this screen into `host` and returns the <main> element the screen draws into.
// handlers: { onLang(lang), onLogout() }.
export function renderShell(host, { user, view, params }, handlers) {
  listen();
  if (location.hash !== drawerHash) {
    drawerOpen = false;
    drawerHash = location.hash;
  }
  const main = el('main', { id: 'app', class: 'content' + (view === 'lesson' ? ' lp' : ''), tabindex: '-1' });
  let frame;
  // the screen of a pair is a whole-window panel for the projector: no menu, no top bar
  if (view === 'lesson') frame = el('div', { class: 'lesson-frame' }, main);
  else if (view === 'login' || view === 'changePassword') frame = authFrame(user, main, handlers);
  else if (user.kind === 'student') frame = studentFrame(main, handlers);
  else frame = staffFrame(user, view, params, main, handlers);
  const savedScroll = host.querySelector('.sidebar__nav')?.scrollTop ?? 0;
  host.replaceChildren(frame);
  keepMenuScroll(frame.querySelector('.sidebar__nav'), savedScroll);
  return main;
}

// The menu is drawn again with every screen: put it back where it was scrolled, and only if the current item is then
// out of view (a direct link, a reload) move the menu just far enough to show it.
// `margin` leaves some room beside the item, as the menu may still grow a little (a count arrives later).
export function scrollToShow(scrollTop, viewHeight, itemTop, itemBottom, margin = 0) {
  if (itemTop < scrollTop) return Math.max(0, itemTop - margin);
  if (itemBottom > scrollTop + viewHeight) return itemBottom - viewHeight + margin;
  return scrollTop;
}

function keepMenuScroll(nav, saved) {
  if (!nav) return;
  nav.scrollTop = saved;
  const link = nav.querySelector('.nav-link[aria-current="page"]');
  if (!link || nav.clientHeight === 0) return;
  const navTop = nav.getBoundingClientRect().top;
  const box = link.getBoundingClientRect();
  nav.scrollTop = scrollToShow(nav.scrollTop, nav.clientHeight, box.top - navTop + nav.scrollTop, box.bottom - navTop + nav.scrollTop, 48);
}

// Pieces shared by every frame

// A small orange dot after the name, only on the test journal; no visible words, the hint is for hover and screen readers.
function testDot() {
  if (!isTestSite(globalThis.location && location.hostname)) return null;
  return el('span', { class: 'env-dot', role: 'img', title: t('env.test.hint'), 'aria-label': t('env.test.hint') });
}

function brand(href) {
  const parts = [el('span', { class: 'brand__mark' }, icon('journal')), el('span', { class: 'brand__name' }, t('app.name')), testDot()];
  return href ? el('a', { class: 'brand', href, onclick: closeDrawer }, parts) : el('p', { class: 'brand' }, parts);
}

function langSwitch(onLang) {
  return el('div', { class: 'segmented langs', role: 'group', 'aria-label': t('lang.label') }, LANGS.map((lang) => el('button', {
    type: 'button', id: 'lang-' + lang, class: 'segmented__button', lang,
    title: t('lang.name.' + lang), 'aria-pressed': String(lang === getLang()),
    onclick: () => onLang(lang),
  }, t('lang.short.' + lang))));
}

function themeToggle() {
  const dark = currentTheme() === 'dark';
  return iconButton({
    id: 'theme-toggle', iconName: dark ? 'sun' : 'moon', label: t(dark ? 'theme.toLight' : 'theme.toDark'),
    className: 'icon-button--outline', onClick: () => { toggleTheme(); refresh(); },
  });
}

const logoutButton = (onLogout, className) => iconButton({ id: 'logout', iconName: 'logout', label: t('common.logout'), className, onClick: onLogout });

// Sign-in and password change: a centred card under the name of the journal.
function authFrame(user, main, { onLang, onLogout }) {
  return el('div', { class: 'auth' },
    el('div', { class: 'auth__tools' }, langSwitch(onLang), themeToggle(), user ? logoutButton(onLogout, 'icon-button--outline') : null),
    el('div', { class: 'auth__center' }, brand(null), main));
}

// The student's phone: one compact bar, no sidebar.
function studentFrame(main, { onLang, onLogout }) {
  return el('div', { class: 'student' },
    el('header', { class: 'topbar topbar--student' },
      brand('#/'),
      el('div', { class: 'topbar__tools' }, langSwitch(onLang), themeToggle(), logoutButton(onLogout, 'icon-button--outline'))),
    main);
}

// Staff

function staffFrame(user, view, params, main, { onLang, onLogout }) {
  const role = activeRole(user);
  const groups = navFor(user.permissions, role);
  const current = menuCurrent(view, params, role);
  const groupId = groupOf(view, params, role, user.permissions);
  const section = sectionOf(view, params, role);
  const strip = tabStrip(section?.section === 'group' && groupId === null ? null : section, user.permissions);
  if (strip) main.append(...(groupId === null ? [strip] : [groupLine(groupId), strip]));
  const body = el('div', { class: 'shell__body' }, topbar(groups, view, params, current, role, onLang), main);
  body.inert = drawerOpen;
  return el('div', { class: 'shell' + (drawerOpen ? ' is-drawer-open' : '') },
    el('a', { class: 'skip-link', href: '#app', onclick: (event) => { event.preventDefault(); main.focus(); } }, t('nav.skip')),
    el('aside', { class: 'sidebar', id: 'sidebar' },
      el('div', { class: 'sidebar__head' },
        brand('#/'),
        iconButton({ id: 'menu-close', iconName: 'close', label: t('nav.close'), className: 'sidebar__close', onClick: closeDrawer })),
      el('nav', { class: 'sidebar__nav', 'aria-label': t('nav.label') }, groups.map((group, i) => navGroup(group, i, current))),
      el('div', { class: 'sidebar__foot' }, roleSwitch(user, role), userBlock(user, role, onLogout))),
    el('div', { class: 'shell__backdrop', 'aria-hidden': 'true', onclick: closeDrawer }),
    body);
}

function navGroup(group, index, current) {
  const titleId = 'nav-group-' + index;
  return el('div', { class: 'nav-group' + (group.divider ? ' nav-group--divider' : '') },
    group.titleKey ? el('p', { class: 'nav-group__title', id: titleId }, t(group.titleKey)) : null,
    el('ul', { class: 'nav-group__list', 'aria-labelledby': group.titleKey ? titleId : null }, group.items.map((item) => el('li', {},
      el('a', { class: 'nav-link', href: item.href, 'aria-current': item.name === current ? 'page' : null, onclick: closeDrawer },
        icon(item.icon), el('span', { class: 'nav-link__text' }, t(item.textKey)), item.count ? countBadge() : null)))));
}

// Several roles: a switcher that changes which menu is shown (and what the home screen offers).
function roleSwitch(user, active) {
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (roles.length < 2) return null;
  return el('div', { class: 'role-switch' },
    el('p', { class: 'role-switch__caption', id: 'role-caption' }, t('home.role')),
    el('div', { class: 'segmented segmented--wrap', role: 'group', 'aria-labelledby': 'role-caption' }, roles.map((role) => el('button', {
      type: 'button', id: 'role-' + role, class: 'segmented__button', 'aria-pressed': String(role === active),
      onclick: () => { setPref('role', role); refresh(); },
    }, t('role.' + role)))));
}

function userBlock(user, role, onLogout) {
  return el('div', { class: 'user' },
    avatar(user.fullName),
    el('div', { class: 'user__text' },
      el('p', { class: 'user__name' }, user.fullName),
      role ? el('p', { class: 'user__role' }, t('role.' + role)) : null),
    logoutButton(onLogout, 'user__logout'));
}

function topbar(groups, view, params, current, role, onLang) {
  return el('header', { class: 'topbar' },
    iconButton({
      id: 'menu-open', iconName: 'menu', label: t('nav.menu'), className: 'topbar__menu',
      onClick: () => setDrawer(true, false), attrs: { 'aria-controls': 'sidebar', 'aria-expanded': String(drawerOpen) },
    }),
    crumbs(groups, view, params, current, role),
    el('div', { class: 'topbar__tools' }, langSwitch(onLang), themeToggle()));
}

// Where the person is: the menu group and the page. A page opened by its address may be outside this role's menu.
const PAGE_KEYS = { journal: 'journal.list.title', ledger: 'ledger.title', journalLog: 'journalLog.title' };

// The office: «menu item › tab» (Документы › Заявки); on a card the word of its directory leads back to the list.
function officeCrumbs(groups, view, params, current, role) {
  const item = groups.flatMap((group) => group.items).find((candidate) => candidate.name === current);
  const menuKey = item ? item.textKey : 'nav.home';
  const section = sectionOf(view, params, role);
  const tab = section && SECTIONS[section.section].find((candidate) => candidate.name === section.tab);
  const card = view === 'dirCard' || view === 'personCard';
  const groupName = section?.section === 'group' ? groupInfo(section.groupId)?.name : null;
  const pageKey = groupName ? null : tab ? tab.textKey : card ? 'dir.' + params.table : PAGE_KEYS[view];
  const listed = card && params.table !== 'groups' && permissions().includes('dir.list:' + params.table);
  const hide = !groupName && (!pageKey || t(pageKey) === t(menuKey));
  if (groupName) return el('p', { class: 'crumbs' }, el('span', { class: 'crumbs__group' }, t(menuKey)), icon('chevron', 'crumbs__sep'), el('span', { class: 'crumbs__page' }, groupName));
  return el('p', { class: 'crumbs' },
    el('span', { class: hide ? 'crumbs__page' : 'crumbs__group' }, t(menuKey)),
    hide ? null : [icon('chevron', 'crumbs__sep'),
      listed ? el('a', { class: 'crumbs__page crumbs__link', href: '#/dir/' + params.table }, t(pageKey)) : el('span', { class: 'crumbs__page' }, t(pageKey))]);
}

const groupLineText = (info) => (info ? t('group.head', { name: info.name }) + ' · ' + tCount('group.students', info.students) : t('group.title'));

// «Группа 01-1 · 22 студента» over the tabs of a group; the words come on the place when the group is known.
function groupLine(id) {
  const line = el('p', { class: 'group-line' }, groupLineText(groupInfo(id)));
  if (!groupInfo(id)) loadGroupInfo(id).then((info) => { if (info) line.textContent = groupLineText(info); });
  return line;
}

// The strip of tabs over a screen, only when the section has more than one tab the person may open.
function tabStrip(section, permissionList) {
  if (!section) return null;
  const tabs = tabsOf(section.section, permissionList, section.groupId);
  if (tabs.length < 2) return null;
  return el('nav', { class: 'tabs', 'aria-label': t('nav.tabs') },
    tabs.map((tab) => el('a', { class: 'tabs__link', href: tab.href, 'aria-current': tab.name === section.tab ? 'page' : null }, t(tab.textKey))));
}

// The teacher's menu keeps its old crumbs until task 7.
function crumbs(groups, view, params, current, role) {
  if (menuParts(role).includes('office')) return officeCrumbs(groups, view, params, current, role);
  let groupKey = null;
  let pageKey = null;
  if ((view === 'syllabus' && params.disciplineId !== undefined) || view === 'documents' || view === 'docCard') {
    [groupKey, pageKey] = ['docs.title', 'docs.syllabi'];
  } else if (view === 'syllabus' || view === 'syllabusForm') {
    [groupKey, pageKey] = ['home.mySubjects', 'syllabus.title'];
  } else {
    for (const group of groups) {
      const item = group.items.find((candidate) => candidate.name === current);
      if (item) [groupKey, pageKey] = [group.titleKey, item.textKey];
    }
  }
  if (!pageKey) {
    if (view === 'mySchedule') [groupKey, pageKey] = ['nav.teaching', 'my.title'];
    else if (view === 'journalLog') [groupKey, pageKey] = ['nav.journal', 'journalLog.title'];
    else if (view === 'journalList' || view === 'journal') [groupKey, pageKey] = ['nav.journal', 'journal.list.title'];
    else pageKey = 'nav.home';
  }
  if (groupKey && t(groupKey) === t(pageKey)) groupKey = null;
  return el('p', { class: 'crumbs' },
    groupKey ? [el('span', { class: 'crumbs__group' }, t(groupKey)), icon('chevron', 'crumbs__sep')] : null,
    el('span', { class: 'crumbs__page' }, t(pageKey)));
}
