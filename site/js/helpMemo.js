// The memo of «Помощь»: a card in the corner with the steps of one question, and the outline of the button the
// current step is about. It lives outside the redrawn screen (inside the open dialog when there is one, or it could not
// be pressed). One sync() puts everything in place and changes nothing when everything already is: that is what stops
// the observer from looping.

import { findHelp, helpPart, readMemo, stepText, settle, nextStep, atScreen } from './help.js';
import { getUser } from './session.js';
import { t } from './i18n.js';
import { el, iconButton } from './ui.js';
import { permissions, activeRole } from './shell.js';

const KEY = 'journal.help';
const MARGIN = 16;
const FIELD = 'input, select, textarea';
const NARROW = '(max-width: 36rem)';   // as in app.css
let memory = null;   // the copy for a blocked storage, as in session.js
let card = null;
let tag = null;
let target = null;
let drawn = '';
let scrolled = '';
let pending = null;   // a button of an open window was pressed: the step is done when it is gone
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
  return user ? findHelp(key, permissions(), helpPart(activeRole(user))) : null;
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
  pending = null;
}

export function initMemo() {
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  for (const type of ['hashchange', 'resize']) window.addEventListener(type, schedule);
  // popstate, not hashchange: it comes first, before the screen is redrawn for the new address
  window.addEventListener('popstate', onLeave);
  for (const type of ['scroll', 'animationend', 'transitionend']) document.addEventListener(type, schedule, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  // Escape closes a window without a press: nothing was saved
  document.addEventListener('cancel', () => { pending = null; }, true);
  schedule();
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; sync(); });
}

const onItsScreen = (question) => !question.onScreen || atScreen(question.steps[0].href, location.hash);

// The target of the current step or of a later one that holds this element. So a skipped step, or a step with nothing
// to press, never holds the memo back.
function hit(from) {
  const saved = read();
  const question = saved && questionOf(saved.key);
  if (!question || !onItsScreen(question)) return null;
  for (let step = saved.step; step < question.steps.length; step += 1) {
    const { target: selector } = question.steps[step];
    const node = selector && from.closest?.(selector);
    if (node) return { question, step, selector, node };
  }
  return null;
}

function advance(question, step) {
  pending = null;
  const next = nextStep(question, step);
  if (next === null) stopMemo();
  else write({ key: question.key, step: next });
  schedule();
}

// the pressed button of a window that is still open
const waited = () => [...document.querySelectorAll('dialog[open]')].map((d) => d.querySelector(pending.selector)).find(Boolean);

// Left by the address with the window open and nothing on its way: the press did not work. A button that is still
// busy belongs to a save that goes to another page itself.
function onLeave() {
  if (pending && waited() && !waited().hasAttribute('aria-busy')) pending = null;
}

// The press itself goes on as usual. In a window it counts only once it has worked: the window stays when the form
// has an error, and another button of the window («Отмена», the cross) gives the waiting up; a press elsewhere does
// not. A field counts when it is changed, not pressed.
function onClick(event) {
  const found = hit(event.target);
  if (found?.node.getAttribute('aria-disabled') === 'true') return;
  const other = event.target.closest?.('button, a');
  if (other?.closest('dialog[open]') && !other.closest('#help-memo')) pending = null;
  if (!found || found.node.matches(FIELD)) return;
  const { question, step, selector, node } = found;
  if (question.steps[step].stay) {
    write({ key: question.key, step });
    schedule();
  } else if (node.closest('dialog[open]') && !node.matches('#slip-copy')) {   // copying saves nothing and leaves the window
    pending = { key: question.key, step, selector };
  } else {
    // shortcut: a «Сохранить» on the page itself (the settings) counts at the press, its errors are not looked at
    advance(question, step);
  }
}

function onChange(event) {
  const found = hit(event.target);
  if (found?.node.matches(FIELD)) advance(found.question, found.step);
}

// The screen redraws an open window while it saves, so the button is looked for by its selector, not as a node.
function settlePending() {
  if (!pending || waited()) return;
  const { key, step } = pending;
  pending = null;
  const question = questionOf(key);
  if (question) advance(question, step);
}

function sync() {
  settlePending();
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
  fold(dialog);
  const selector = onItsScreen(question) ? question.steps[step].target : null;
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
    target.classList.remove('help-target', 'help-target--side');
    target.removeAttribute('data-help-tag');
  }
  target = node;
  if (!node) return;
  if (!node.classList.contains('help-target')) node.classList.add('help-target');
  if (node.getAttribute('data-help-tag') !== t('help.here')) node.setAttribute('data-help-tag', t('help.here'));
}

// One line on a narrow screen, and over a window that reaches the corner of the full card. The width comes from CSS,
// not from the card as it is now, or folding and unfolding would chase each other.
function fold(dialog) {
  const full = parseFloat(getComputedStyle(card).getPropertyValue('--help-memo-w')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const mini = window.matchMedia(NARROW).matches || Boolean(dialog && dialog.getBoundingClientRect().right > document.documentElement.clientWidth - MARGIN - full);
  if (card.classList.contains('help-memo--mini') !== mini) card.classList.toggle('help-memo--mini', mini);
}

// The words «Нажмите сюда» are an element of their own (an input has no ::after and a table cuts what sticks out);
// it follows the target. The card goes to the left corner while it would cover the target in the right one.
function place(host) {
  let box = target?.getBoundingClientRect();
  if (box && (box.width === 0 || box.bottom < 0 || box.top > window.innerHeight)) box = null;
  let tagBox = null;
  let side = false;
  if (box) {
    tag ??= el('div', { class: 'help-tag', 'aria-hidden': 'true' });
    if (tag.textContent !== target.getAttribute('data-help-tag')) tag.textContent = target.getAttribute('data-help-tag');
    if (tag.parentNode !== host) host.append(tag);
    const width = tag.offsetWidth;
    const low = box.bottom + 12 + tag.offsetHeight > window.innerHeight;
    // above a button at the foot of a window are its fields: the words go beside it, into the gap CSS opens there
    side = low && Boolean(target.closest('.dialog__actions')) && !window.matchMedia(NARROW).matches && box.left - 12 - width >= 8;
    target.classList.toggle('help-target--side', side);
    const above = low && !side;
    // at a field they stand by its right edge: the label of the next field is on the left
    const field = target.matches(FIELD);
    const left = Math.max(8, Math.min(field ? box.right - width : box.left + box.width / 2 - width / 2, document.documentElement.clientWidth - width - 8));
    const x = side ? box.left - 12 - width : left;
    const top = side ? box.top + (box.height - tag.offsetHeight) / 2 : above ? box.top - 12 - tag.offsetHeight : box.bottom + 12;
    tag.classList.toggle('help-tag--above', above);
    tag.classList.toggle('help-tag--side', side);
    tag.style.left = x + 'px';
    tag.style.top = top + 'px';
    tag.style.setProperty('--arrow', (field && box.width > width ? width / 2 : box.left + box.width / 2 - left) + 'px');
    tagBox = { left: x, right: x + width, top, bottom: top + tag.offsetHeight };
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
  pending = null;
  write({ key: question.key, step });
  const { href } = question.steps[step];
  if (href && href !== location.hash) location.hash = href;
  schedule();
}
