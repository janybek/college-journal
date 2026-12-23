// «Помощь»: the questions «how do I…» of the role chosen in the switcher, by topic, with a search.

import { t } from '../i18n.js';
import { getUser } from '../session.js';
import { el, pageHeader, searchField, emptyState, refresh } from '../ui.js';
import { icon } from '../icons.js';
import { activeRole, menuParts, permissions } from '../shell.js';
import { helpFor, stepText } from '../help.js';
import { startMemo } from '../helpMemo.js';

let state = { query: '', open: null };

export function leave() {
  state = { query: '', open: null };
}

export function render(root) {
  const list = el('div', { class: 'help-list' });
  root.append(
    pageHeader({ id: 'help-title', title: t('help.title') }),
    el('div', { class: 'help-page' },
      searchField({ id: 'help-search', label: t('help.search'), value: state.query, onInput: (value) => { state.query = value; fill(list); } }),
      list));
  fill(list);
}

function fill(list) {
  const needle = state.query.trim().toLocaleLowerCase();
  const matches = (q) => [t('help.q.' + q.key), ...q.steps.map((_, i) => stepText(q, i, t))].join('\n').toLocaleLowerCase().includes(needle);
  const groups = helpFor(permissions(), menuParts(activeRole(getUser()))[0])
    .map((group) => ({ ...group, items: group.items.filter(matches) })).filter((group) => group.items.length > 0);
  list.classList.toggle('help-list--empty', groups.length === 0);
  list.replaceChildren(...(groups.length === 0 ? [emptyState('search', el('p', {}, t('help.none')))] : groups.map(card)));
}

function card({ section, items }) {
  const id = 'help-section-' + section;
  return el('section', { class: 'card help-card', 'aria-labelledby': id },
    el('h2', { class: 'help-card__title', id }, t('help.s.' + section)),
    el('ul', { class: 'help-card__list' }, items.map(question)));
}

function question(q) {
  const open = state.open === q.key;
  return el('li', { class: 'help-item' + (open ? ' is-open' : '') },
    el('button', {
      type: 'button', id: 'help-q-' + q.key, class: 'help-item__question', 'aria-expanded': String(open),
      onclick: () => { state.open = open ? null : q.key; refresh(); },
    }, el('span', {}, t('help.q.' + q.key)), icon('chevron', 'help-item__chevron')),
    open ? el('div', { class: 'help-item__answer' },
      el('ol', { class: 'help-item__steps' }, q.steps.map((_, i) => el('li', {}, emphasised(stepText(q, i, t))))),
      el('button', { type: 'button', id: 'help-show-' + q.key, class: 'button button--primary', onclick: () => startMemo(q.key) }, t('help.show'))) : null);
}

// The names of buttons and screens, in their quotes, are bold.
const emphasised = (text) => text.split(/(«[^»]*»|“[^”]*”)/).map((part, i) => (i % 2 ? el('strong', {}, part) : part));
