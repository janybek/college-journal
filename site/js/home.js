import { t, tCount } from './i18n.js';
import { overdue, shortFio } from './documents.js';

// The home screen of the office without the DOM: the first steps of an empty journal and the things to do today.

// step key -> [the permission of the screen that does it, where it is done]
export const SETUP_LINKS = { settings: ['settings.save', '#/settings'], rooms: ['dir.save:rooms', '#/dir/rooms'], groups: ['dir.save:groups', '#/dir/groups'],
  staff: ['dir.save:staff', '#/dir/staff'], students: ['dir.save:students', '#/dir/students'], disciplines: ['dir.save:disciplines', '#/dir/disciplines'],
  subjects: ['subjects.add', '#/subjects'], responsible: ['syllabus.assign', '#/documents/syllabi/development'], template: ['dir.save:weekTemplate', '#/template'] };

export const PHASE_TONES = { done: 'success', running: 'primary', late: 'danger', ahead: 'warning', missed: 'neutral' };

// null -> null; else the nine steps; the first undone step that the person may open is the blue button.
export function setupView(setup, permissions) {
  if (!setup) return null;
  const granted = Array.isArray(permissions) ? permissions : [];
  let primary = false;
  const items = (setup.steps ?? []).map((step) => {
    const link = SETUP_LINKS[step.key];
    const href = link && granted.includes(link[0]) ? link[1] : null;
    const first = !step.done && !primary;
    if (first) primary = true;   // the blue one does not move on to the next step when it has no link
    return { key: step.key, done: step.done === true, href, primary: first && href !== null, step };
  });
  return { done: setup.done, total: items.length, items };
}

// The rows of «Дела на сегодня», only those with something in them, in the order of the plan.
export function officeRows(data, permissions) {
  const rows = [];
  const today = data?.today;
  if (data?.requests && data.requests.waiting > 0) rows.push({ key: 'requests', count: data.requests.waiting, href: '#/requests' });
  const dev = data?.syllabi ? data.syllabi.development.filter((r) => overdue(r.dueDate, today)) : [];
  const review = data?.syllabi ? data.syllabi.review : [];
  const late = dev.length + review.filter((r) => overdue(r.reviewDue, today)).length;
  if (late > 0) rows.push({ key: 'overdue', count: late, href: dev.length > 0 ? '#/documents/syllabi/development' : '#/documents/syllabi/review', tone: 'danger' });
  if (review.length > 0) rows.push({ key: 'review', count: review.length, href: '#/documents/syllabi/review' });
  if (data?.unfilled && data.unfilled.length > 0) rows.push({ key: 'unfilled', count: data.unfilled.length, href: null });
  return rows;
}

// Whole days from `today` to the date; null without a date (negative: the date has passed).
export function daysLeft(dueDate, today) {
  if (!dueDate || !today) return null;
  return Math.round((Date.parse(dueDate) - Date.parse(today)) / 86400000);
}

// The rows of «Сегодня» of the teacher, only those with something in them. «Не заполнено» opens in place (href null).
export function teacherRows(data) {
  if (!data) return [];
  const rows = [];
  const toCheck = data.toCheck ?? [];
  const sum = toCheck.reduce((n, x) => n + x.toCheck, 0);
  if (sum > 0) rows.push({ key: 'toCheck', count: sum, href: toCheck.length === 1 ? '#/tasks/' + encodeURIComponent(toCheck[0].subjectId) : '#/tasks' });
  const gaps = (data.unfilled?.pairs.length ?? 0) + (data.unfilled?.units.length ?? 0);
  if (gaps > 0) rows.push({ key: 'unfilled', count: gaps, href: null });
  for (const s of data.syllabi ?? []) {
    rows.push({ key: 'syllabus', count: daysLeft(s.dueDate, data.today), href: '#/documents/discipline/' + encodeURIComponent(s.disciplineId), tone: overdue(s.dueDate, data.today) ? 'danger' : 'warning', syllabus: s });
  }
  return rows;
}

// '2026-09-01' -> '1.09'
export function dayMonth(date) {
  const [, month, day] = String(date ?? '').split('-');
  return month && day ? Number(day) + '.' + month : '';
}

// The one line under the name of a row.
export function rowDetail(row, data) {
  const more = (shown, total) => (total > shown ? [t('home.row.more', { n: total - shown })] : []);
  if (row.key === 'requests') {
    const first = data.requests.first ?? [];
    return [...first.map((r) => t('request.kind.' + r.kind) + ' — ' + shortFio(r.studentName)), ...more(first.length, row.count)].join(', ');
  }
  if (row.key === 'overdue') {
    const dev = data.syllabi.development.find((r) => overdue(r.dueDate, data.today));
    if (dev) return t('home.row.devDue', { name: dev.disciplineName, date: dayMonth(dev.dueDate) });
    const rev = data.syllabi.review.find((r) => overdue(r.reviewDue, data.today));
    return t('home.row.reviewDue', { name: rev.disciplineName, date: dayMonth(rev.reviewDue) });
  }
  if (row.key === 'review') return data.syllabi.review.map((r) => r.disciplineName).join(', ');
  if (row.key === 'unfilled') {
    const first = data.unfilled.slice(0, 2);
    return [...first.map((x) => unfilledLine(x)), ...more(first.length, row.count)].join(', ');
  }
  return '';
}

// «Иванов И. — 2 пары, 1 юн.»: a part that is zero is not written.
export function unfilledLine(x) {
  const parts = [x.pairs > 0 ? tCount('home.row.pairsN', x.pairs) : null, x.units > 0 ? tCount('home.row.unitsN', x.units) : null].filter(Boolean);
  return parts.length > 0 ? t('home.row.teacher', { name: shortFio(x.fullName), parts: parts.join(', ') }) : shortFio(x.fullName);
}

// «пар без отметок: 2, юнитов: 1» of the teacher's own row, without the zero part.
export function ownUnfilledLine(pairs, units) {
  return [pairs > 0 ? t('home.row.unfilledPairs', { count: pairs }) : null, units > 0 ? t('home.row.unfilledUnits', { count: units }) : null].filter(Boolean).join(', ');
}

// What a done step says about itself («12 аудиторий», «1.09–31.12, первая половина года»); '' when there is nothing to say.
export function stepSummary(step) {
  if (!step.done) return '';
  if (step.key === 'settings') {
    return t('home.setup.dates', { start: dayMonth(step.start), end: dayMonth(step.end), half: t('home.setup.half.' + (step.semester % 2 === 1 ? 1 : 2)) });
  }
  if (step.key === 'responsible') return t('home.setup.n.responsible', { n: step.n, of: step.of });
  if (step.key === 'template') return '';
  return tCount('home.setup.n.' + step.key, step.n);
}

// The words under the name of a step that is not done («Преподаватели, деканат»), or ''.
export function stepHint(step) {
  const key = 'home.setup.hint.' + step.key;
  const text = t(key);
  return text === key ? '' : text;
}

// The label of the button of an undone step.
export function stepAction(step, primary) {
  if (!primary) return t('home.setup.open');
  if (step.key === 'settings' || step.key === 'template') return t('home.setup.act.fill');
  return step.key === 'responsible' ? t('home.setup.act.assign') : t('home.setup.act.add');
}
