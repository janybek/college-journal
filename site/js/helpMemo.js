// The memo of «Помощь»: a card in the corner with the steps of one question, and the outline of the button the
// current step is about. It lives outside the redrawn screen (inside the open dialog when there is one, or it could not
// be pressed). One sync() puts everything in place and changes nothing when everything already is: that is what stops
// the observer from looping.

import { findHelp, readMemo, stepText, settle, nextStep } from './help.js';
import { menuParts } from './sections.js';
import { getUser } from './session.js';
import { t } from './i18n.js';
import { el, iconButton } from './ui.js';
import { permissions, activeRole } from './shell.js';

const KEY = 'journal.help';
const MARGIN = 16;
let memory = null;   // the copy for a blocked storage, as in session.js
let card = null;
let tag = null;
let target = null;
let drawn = '';
let scrolled = '';
let queued = false;

function read() {
  let raw = memory;
  try { raw = globalThis.sessionStorage.getItem(KEY); } catch (error) { /* storage unavailable */ }
  if (raw === null) return null;
  const saved = readMemo(raw);
  if (!saved) write(null);
  return saved;
}

// the question for this person in the role of the switch; nobody signed in, no question
function questionOf(key) {
  const user = getUser();
  return user ? findHelp(key, permissions(), menuParts(activeRole(user))[0] ?? null) : null;
}

function write(saved) {
  memory = saved && JSON.stringify(saved);
  try {
    if (saved) globalThis.sessionStorage.setItem(KEY, memory);
    else globalThis.sessionStorage.removeItem(KEY);
  } catch (error) { /* the copy in memory serves this page */ }
}

export function startMemo(key) {
  const question = questionOf(key);
  if (!question) return;
  stopMemo();
  write({ key, step: 0 });
  location.hash = question.steps[0].href;
  schedule();
}

export function stopMemo() {
  write(null);
  mark(null);
  card?.remove();
  card = null;
  tag?.remove();
  tag = null;
  drawn = '';
  scrolled = '';
}

export function initMemo() {
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  for (const type of ['hashchange', 'resize']) window.addEventListener(type, schedule);
  for (const type of ['scroll', 'animationend', 'transitionend']) document.addEventListener(type, schedule, true);
  document.addEventListener('click', onClick, true);
  schedule();
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; sync(); });
}

// A press on the target of the current step or of a later one: that step is done. So a skipped step, or a step with
// nothing to press, never holds the memo back. The press itself goes on as usual.
function onClick(event) {
  const saved = read();
  const question = saved && questionOf(saved.key);
  if (!question) return;
  for (let i = saved.step; i < question.steps.length; i += 1) {
    const { target: selector } = question.steps[i];
    if (!selector || !event.target.closest?.(selector)) continue;
    const next = nextStep(question, i);
    if (next === null) stopMemo();
    else write({ key: saved.key, step: next });
    schedule();
    return;
  }
}

function sync() {
  const saved = read();
  if (!saved) {
    if (card) stopMemo();
    return;
  }
  const question = questionOf(saved.key);
  // the screen of a pair stands on the projector: nothing of the memo there
  if (!question || document.getElementById('app')?.dataset.view === 'lesson') {
    stopMemo();
    return;
  }
  const step = settle(question, saved.step, location.hash);
  if (step !== saved.step) write({ key: saved.key, step });
  const dialog = [...document.querySelectorAll('dialog[open]')].pop() ?? null;
  const host = dialog ?? document.body;
  draw(question, step);
  if (card.parentNode !== host) host.append(card);
  const { target: selector } = question.steps[step];
  // the first one that is on the screen: a search hides rows of a list
  mark(selector ? [...(dialog ?? document).querySelectorAll(selector)].find((n) => n.getClientRects().length > 0) ?? null : null);
  const id = question.key + ':' + step;
  if (target && scrolled !== id) {
    scrolled = id;
    const box = target.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight || box.left < 0 || box.right > window.innerWidth) target.scrollIntoView({ block: 'center', inline: 'nearest' });
  }
  place(host);
}

function mark(node) {
  if (target && target !== node) {
    target.classList.remove('help-target');
    target.removeAttribute('data-help-tag');
  }
  target = node;
  if (!node) return;
  if (!node.classList.contains('help-target')) node.classList.add('help-target');
  if (node.getAttribute('data-help-tag') !== t('help.here')) node.setAttribute('data-help-tag', t('help.here'));
}

// The words «Нажмите сюда» are an element of their own (an input has no ::after and a table cuts what sticks out);
// it follows the target. The card goes to the left corner while it would cover the target in the right one.
function place(host) {
  let box = target?.getBoundingClientRect();
  if (box && (box.width === 0 || box.bottom < 0 || box.top > window.innerHeight)) box = null;
  let tagBox = null;
  if (box) {
    tag ??= el('div', { class: 'help-tag', 'aria-hidden': 'true' });
    if (tag.textContent !== target.getAttribute('data-help-tag')) tag.textContent = target.getAttribute('data-help-tag');
    if (tag.parentNode !== host) host.append(tag);
    const width = tag.offsetWidth;
    const above = box.bottom + 12 + tag.offsetHeight > window.innerHeight;
    const left = Math.max(8, Math.min(box.left + box.width / 2 - width / 2, document.documentElement.clientWidth - width - 8));
    const top = above ? box.top - 12 - tag.offsetHeight : box.bottom + 12;
    tag.classList.toggle('help-tag--above', above);
    tag.style.left = left + 'px';
    tag.style.top = top + 'px';
    tag.style.setProperty('--arrow', box.left + box.width / 2 - left + 'px');
    tagBox = { left, right: left + width, top, bottom: top + tag.offsetHeight };
  } else {
    tag?.remove();
  }
  const right = document.documentElement.clientWidth - MARGIN;
  const bottom = window.innerHeight - MARGIN;
  // measured from the corner, not from where the card is now, so it cannot jump to and fro
  const covers = [box, tagBox].some((b) => b && b.right > right - card.offsetWidth && b.left < right && b.bottom > bottom - card.offsetHeight && b.top < bottom);
  if (card.classList.contains('help-memo--left') !== covers) card.classList.toggle('help-memo--left', covers);
}

// The card is built once; after that only what differs is written into it.
function build() {
  const toggle = el('button', {
    type: 'button', class: 'help-memo__now', 'aria-expanded': 'false',
    onclick: () => { toggle.setAttribute('aria-expanded', String(card.classList.toggle('is-open'))); schedule(); },
  }, el('span', { class: 'help-memo__count', 'aria-live': 'polite' }), el('span', { class: 'help-memo__text' }));
  return el('aside', { id: 'help-memo', class: 'help-memo' },
    el('div', { class: 'help-memo__head' },
      el('h2', { class: 'help-memo__title' }),
      iconButton({ id: 'help-memo-close', iconName: 'close', label: t('help.close'), onClick: stopMemo })),
    toggle,
    el('ol', { class: 'help-memo__steps' }));
}

function draw(question, step) {
  const title = t('help.q.' + question.key);
  const texts = question.steps.map((_, i) => stepText(question, i, t));
  const close = t('help.close');
  const signature = JSON.stringify([title, texts, step, close]);
  card ??= build();
  if (signature === drawn) return;
  drawn = signature;
  const focused = card.contains(document.activeElement) && document.activeElement.closest('li');
  card.setAttribute('aria-label', title);
  card.querySelector('.help-memo__title').textContent = title;
  const cross = card.querySelector('#help-memo-close');
  cross.title = close;
  cross.querySelector('.visually-hidden').textContent = close;
  card.querySelector('.help-memo__count').textContent = t('help.step', { n: step + 1, total: texts.length });
  card.querySelector('.help-memo__text').textContent = texts[step];
  card.querySelector('.help-memo__steps').replaceChildren(...texts.map((text, i) => el('li', { class: i < step ? 'is-done' : null }, el('button', {
    type: 'button', id: 'help-memo-step-' + (i + 1), class: 'help-memo__step', 'aria-current': i === step ? 'step' : null,
    onclick: () => goTo(question, i),
  }, text))));
  if (focused) card.querySelector('[aria-current="step"]').focus({ preventScroll: true });
}

function goTo(question, step) {
  write({ key: question.key, step });
  const { href } = question.steps[step];
  if (href && href !== location.hash) location.hash = href;
  schedule();
}
