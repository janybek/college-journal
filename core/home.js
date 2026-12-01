// Rules of the home screen: the first steps of an empty journal and the phase of a pair today. Pure functions over rows.
import { mainLine, waitingHalves } from './disciplineSyllabus.js';
import { roleList } from './progress.js';

export const SETUP_STEPS = ['settings', 'rooms', 'groups', 'staff', 'students', 'disciplines', 'subjects', 'responsible', 'template'];

const arr = (rows) => (Array.isArray(rows) ? rows : []);

export function setupSteps({ settings, rooms, groups, staff, students, disciplines, subjects, syllabusLines, weekTemplate }) {
  const count = (key, n) => ({ key, done: n > 0, n });
  const withSubject = arr(disciplines).filter((d) => arr(subjects).some((s) => s.disciplineId === d.id));
  const lines = arr(syllabusLines);
  const ready = withSubject.filter((d) => waitingHalves(lines, d.id).length === 0 && typeof mainLine(lines, d.id)?.responsibleId === 'string' && mainLine(lines, d.id).responsibleId !== '').length;
  const start = settings.semesterStart;
  const end = settings.semesterEnd;
  return [
    { key: 'settings', done: start !== '' && end !== '', start, end, semester: settings.semester },
    count('rooms', arr(rooms).length),
    count('groups', arr(groups).length),
    count('staff', arr(staff).filter((s) => s.active === true && roleList(s.roles).includes('teacher')).length),
    count('students', arr(students).filter((s) => s.active === true).length),
    count('disciplines', arr(disciplines).length),
    count('subjects', arr(subjects).length),
    { key: 'responsible', done: withSubject.length > 0 && ready === withSubject.length, n: ready, of: withSubject.length },
    count('template', arr(weekTemplate).length),
  ];
}

export function setupOf(steps) {
  const done = steps.filter((s) => s.done).length;
  return done === steps.length ? null : { done, steps };
}

export function pairPhase(pair, time) {
  if (pair.status === 'closed') return 'done';
  if (pair.status === 'running') return 'running';
  if (pair.status === 'missed') return 'missed';
  if (pair.status === 'planned') return time < pair.startTime ? 'ahead' : 'late';
  return null;
}
