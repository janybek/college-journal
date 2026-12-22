# Учебный год (простой вариант) — план сборки

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** осенью 2027 года деканат меняет даты, подтверждает, и колледж работает в новом году с чистого листа; итоги закрытых ведомостей лежат готовыми числами и сами не меняются.

**Architecture:** год — одна колонка у предмета. Все запросы получают хранилище через обёртку `yearView`, которая прячет предметы, пары, шаблон недели и задания прошлых лет; запросы, которым нужны все годы, названы списком. При закрытии итоговой в том же запросе пишутся «Сохранённые итоги» и правила дня закрытия; журнал, ведомость, «Оценки», карточки, долги и повтор берут числа оттуда.

**Tech Stack:** Node.js без зависимостей (`core/`, `backend/`), SQLite, сайт без сборки, `node --test`.

**Spec:** `aidlc-docs/construction/uchebnyi-god/design.md` (согласован владельцем 18.12.2026).

Состояние на начало: `main`, 1538 тестов зелёные. План сверен с кодом проверяющим (opus, 18.12.2026): 17 находок, повторная сверка правок — ещё 5; все внесены. Исполнение — `superpowers:subagent-driven-development` по `CLAUDE.md`. Пометки: **Л** — `journal-logic`, **С** — `journal-server`, **Э** — `journal-screens`.

## Global Constraints

- **Права не меняются.** Новое действие одно — `settings.restoreHalf`: `admin`, `dean` (как `settings.save`).
- **Сохранённый итог меняют только** пересдача, одобренная заявка и новое закрытие после открытия администратором. Пороги, даты, силлабус, перевод студента, смена преподавателя, переименование группы — нет.
- **Ничего не удаляется и не переименовывается** в базе: новые колонки, одна новая таблица, новый ключ настроек. Пары, темы, баллы прошлых лет никто не пишет.
- Всё, что меняет ведомость, и обновление сохранённого итога — в одном запросе (одна транзакция). Обновление при запуске — тоже одна транзакция, повторный запуск ничего не пишет.
- Прошлогодний предмет: чтение и запись — `past_year`. Исключение — запросы списка `ALL_YEARS` (задача 2).
- `core/` и `backend/` без npm; обработчики синхронные; `handleRequest` не бросает; ошибки — `AppError`; время — только `platform.now()`. `npm run build:gas` собирается.
- Любая фраза — в `site/js/i18n/{ru,ky,en}.js` с одинаковыми ключами; данные на страницу — только текстом; цвета — переменные `site/css/app.css`; лаконично, без поясняющих абзацев; обе темы, 1366 px и телефон.
- Настоящих людей нет в тестах, отчётах и на скриншотах. `dev/data/real.json`, порты 5173 и 5373, `D:\Журнал колледжа — сервер`, `D:\Журнал колледжа — данные`, `C:\JournalBackups` не открывать.
- Стенд — только 5273, свой. Браузер — только headless Chrome с временным профилем и `--disable-sync --disable-extensions`. Процессы останавливать только по своему PID.
- Коммиты на английском, свои файлы по имени; `git push` и выкладка — только по прямой просьбе владельца.
- Прежний тест правится, только если он проверял отменённое правило или точный список прочитанных листов; каждая такая правка называется в отчёте с причиной.

## Review Focus

1. Предмет заведён **до** ввода дат семестра (или прежней версией после отката): не пропадает ни до, ни после ввода дат — тест в задаче 2.
2. Студента перевели в другую группу **после** закрытия, потом ему внесли заявку: строка та же, число обновилось, в новой группе он новичок — тесты в задачах 3 и 4.
3. Два человека нажали «Включить» друг за другом: второй запрос ничего не переключает и не портит «Вернуть» — тест в задаче 6.
4. Форма присылает вместе с новыми датами **старую зачётную неделю**: не отказ, а очистка — тест в задаче 6.
5. Переключили, пока у кого-то идёт пара: ничего не падает, после «Вернуть» пара досчитывается — тест в задаче 6.

## Решения плана

| № | Решение | Почему |
|---|---|---|
| 1 | **Отбор по году — в одном месте** (`api.js` → `yearView`), а не в 30 файлах. Новый экран по умолчанию видит только нынешний год | забыть экран нельзя; один тест обходит все действия матрицы прав |
| 2 | Год хранится числом: 2027 = «2027–2028»; пусто = «нынешний». Подпись с тире делает сайт | сравнение и сортировка без разбора текста |
| 3 | Год предмету ставит только обёртка при вставке; присланный в запросе год отбрасывается | иначе запросом можно спрятать предмет |
| 4 | Прошлогодний предмет по id — ответ `not_found` заменяется на `past_year` в `api.js` | без лишнего чтения в обычных запросах |
| 5 | Юниты в строке — JSON, попытки — прежний текст `attemptsText` | формат попыток уже есть у повтора |
| 6 | **Число берём не из нового расчёта на экране, а наложением** сохранённой строки на результат `journalView`; ведомость, карточки и «Оценки» получают его сами | одна точка вместо шести |
| 7 | Закрытая итоговая **без** строк (до первого запуска обновления) показывается пересчётом, как сейчас | иначе пусто между выкладкой и обновлением; сервер обновляет базу до приёма запросов |
| 8 | Журнал группы новичка после закрытия показывает, ведомость — нет (`newcomer: true` в `journalView`) | решение координатора 1 дизайна |
| 9 | Отказ без подтверждения — `needs_confirm`, список едет в `fields[0]`; ничего не записано | код ошибки уже есть у выбора силлабуса |
| 10 | Прежнее полугодие — ключ настроек `prevHalf` (JSON), одно, последнее | «Вернуть» нужно только на шаг назад |
| 11 | «Вернуть» недоступно ещё и когда силлабус за это время сменил **семестр по плану**: закрытия ищутся по нему и пропали бы из вида | найдено при составлении плана; редкий случай, отказ безопаснее |
| 12 | Окно не появляется, пока в нынешнем году нет данных: деканат просто поправляет даты или половину. «Вернуть» при этом ведёт туда же, куда вело | первая настройка; иначе поправка пустого полугодия затёрла бы настоящее прежнее |
| 13 | Закрытие, у которого половина года «позже» нынешней (семестр 2, закрыт до осени), при дозаписи получает прошлый год | такие данные мог оставить пилот |
| 14 | **Пара, чья дата входит и в прежнее, и в новое полугодие, относится к половине своей темы** (без темы — к прежней) | иначе «включили весну, забыв сменить даты» не вернуть: осенние пары попали бы в весну |
| 15 | Студента перевели в другую группу: в «Оценках» и в карточке предмет прежней группы не показывается, **как и сейчас**; в ведомости прежней группы его строка стоит, долг после смены полугодия виден | дизайн этого не менял; показать прежний предмет — решение владельца, отдельная мелкая правка |
| 16 | Задача 3 только записывает итоги, задача 4 — показывает | тесты зелёные после каждой |

## Файлы

```
core/year.js                  год по дате, порядок полугодий, вид переключения            новый
core/finals.js                правила дня закрытия, строка итога, пересчёт по строке       новый
core/schema.js  core/settings.js  core/permissions.js  core/exam.js  core/repeat.js  core/progress.js
backend/yearView.js           обёртка хранилища: только нынешний год                       новый
backend/savedFinals.js        чтение и вставка «Сохранённых итогов» (импортирует только core/)  новый
backend/finalData.js          счёт прошлой ведомости, обновление строки                    новый
backend/yearUpgrade.js        обновление базы при запуске                                  новый
backend/halfData.js           данные полугодия, список для окна, «Вернуть»                 новый
backend/api.js  readOnce.js  journalData.js  ledgerData.js  examData.js  requestData.js  studentGrades.js
backend/progressData.js  dirStudents.js  repeatSnapshot.js  repeatData.js  repeatScores.js
backend/handlers/settings.js  handlers/dir.js  node/base.js  gas/main.js   dev/server.js  dev/seed.js
site/js/year.js               подпись года, содержимое окна                                новый
site/js/views/settings.js  repeats.js  repeatEnrol.js  repeat.js  personCard.js  grades.js  requests.js
site/js/journal.js  repeat.js  i18n/{ru,ky,en}.js  css/screens.css
tests/year.test.js  finals.test.js  yearViewApi.test.js  finalsApi.test.js  yearUpgrade.test.js  yearSwitchApi.test.js  siteYear.test.js   новые
tests/journalSetup.js (помощники)
```

---

### Task 1 (Л): правила года, строки итога, схема базы

**Files:** Create `core/year.js`, `core/finals.js`, `tests/year.test.js`, `tests/finals.test.js`. Modify `core/schema.js`, `core/settings.js`, `core/permissions.js`, `core/exam.js`, `core/repeat.js`, `core/progress.js` и их тесты; тесты с точным списком таблиц и колонок (`tests/gasBundle.test.js` — 36 листов, `tests/sheetsStore.test.js`, `tests/schema.test.js`). **Проверка — строгая (баллы).**

**Interfaces — Consumes:** `gradeWord`, `semesterPoints` (`core/grades.js`); `subjectResult` (`core/exam.js`); `attemptsText`, `parseAttemptsText` (`core/repeat.js`).

**Produces:**

```js
// core/schema.js — в КОНЕЦ колонок: subjects + year int; closures + rules string;
// repeats + finalSemester int, finalStatus, finalExam int, finalTotal int, finalWord, finalAt
// новая таблица finalResults, лист «Сохранённые итоги», prefix 'fr': id, studentId, left bool, subjectId, closureId, year int, half int, planSemester int,
// disciplineName, groupName, course int, teacherName, credits int, totalHours int, units, semester int, admitted bool, examDate, examiner, attempts,
// status, exam int, total int, word, savedAt

// core/year.js
export function yearOf(date);                 // '2027-09-01' -> 2027; '2028-01-11' -> 2027; июль -> этот, июнь -> прошлый; не дата -> null
export function halfOrder({ year, semester }); // year * 2 + (semester === 2 ? 1 : 0)
export function switchKind({ before, after, prev, yearHasData, targetHasSubjects, targetHasData });
// before, after, prev — { year, semester } | null. По порядку:
// before === null -> 'first'; равны -> 'same';
// halfOrder(after) < halfOrder(before) && (targetHasData || after равно prev) -> 'past';
// !yearHasData && (after.year === before.year || !targetHasSubjects) -> 'fix'; иначе 'switch'

// core/settings.js
export function readPrevHalf(rows);  // строка key 'prevHalf', JSON -> { year, semester, semesterStart, semesterEnd, holidays, examStart, examEnd } | null (пусто, битый JSON, не даты)
export function prevHalfRow(value);  // объект | null -> { key: 'prevHalf', value: JSON | '' }

// core/exam.js — вынести из subjectResult без изменения ответа
export function triesOf(attempts, { status, word }); // -> { tries, next }; 'not_admitted' -> { tries: 0, next: null }

// core/finals.js
export function rulesText(scheme, split);    // JSON { scheme: {attendance,activity,current,self,control,minimum,fair,good,excellent}, split: {semester,exam,admission} }
export function parseRules(text);            // -> { scheme, split } | null
export function finalFields({ units, semester, admitted, attempts, rules });
// units: [{ unit, current, manual, self, control, total }]; manual — число или null, как в studentResults -> поля строки { units, semester, admitted, attempts, status, exam, total, word }
export function readFinal(row, rules);
// -> { units: [{ unit, current, manual, self, control, total, word, currentLow, controlLow }], preliminary, semester, complete, admitted, attempts, status, exam, total, word, tries, next }
export function recount(row, { changes, attempts }, rules);
// changes: [{ unit, field: 'current'|'self'|'control', value, manual? }] — меняет названное, затем total юнита, semester, admitted и итог по units строки и rules -> поля finalFields
export function isCurrentHalf({ year, half }, { year, semester });

// core/repeat.js: canRepeat(prev, { past = false } = {}) — при past ещё и status 'none'; enrolProblem(… , past = false) передаёт его;
// cardResult({ card, attempts, scheme, split }): card.finalAt !== '' && card.finalAt === card.closedAt && isMain(card)
//   -> { semester, admitted, status, exam, total, word, ...triesOf } из полей final* (admitted = finalStatus !== 'not_admitted'); иначе repeatResult(...)
// core/progress.js: debtOf — status 'none' -> state 'noExam' (а не null)
// core/permissions.js: 'settings.restoreHalf': { admin: true, dean: true }
```

- [ ] **Step 1: тесты.** `tests/year.test.js`: `yearOf` для `2027-07-01` → 2027, `2027-06-30` → 2026, `2027-12-31` → 2027, `2028-01-01` → 2027, `''` → null. `switchKind` — таблица (H = `{year,semester}`):

```js
const H = (year, semester) => ({ year, semester });
const none = { prev: null, yearHasData: true, targetHasSubjects: false, targetHasData: false };
const kind = (before, after, over = {}) => switchKind({ ...none, before, after, ...over });
assert.equal(kind(null, H(2026, 1)), 'first');
assert.equal(kind(H(2026, 1), H(2026, 1)), 'same');
assert.equal(kind(H(2026, 1), H(2026, 2)), 'switch');
assert.equal(kind(H(2026, 2), H(2027, 1)), 'switch');
assert.equal(kind(H(2026, 1), H(2027, 1), { yearHasData: false }), 'fix');                      // опечатка в годе
assert.equal(kind(H(2026, 1), H(2026, 2), { yearHasData: false }), 'fix');                      // первая настройка
assert.equal(kind(H(2028, 1), H(2027, 1), { yearHasData: false, prev: H(2026, 1) }), 'fix');
assert.equal(kind(H(2027, 1), H(2026, 1), { yearHasData: false, targetHasSubjects: true, targetHasData: true }), 'past');
assert.equal(kind(H(2026, 2), H(2026, 1), { prev: H(2026, 1) }), 'past');
assert.equal(kind(H(2027, 1), H(2026, 2), { yearHasData: false, prev: H(2026, 2) }), 'past');     // новое ещё пустое
assert.equal(kind(H(2027, 2), H(2027, 1), { yearHasData: false, prev: H(2026, 2), targetHasSubjects: true }), 'fix'); // забыли сменить половину
assert.equal(kind(H(2026, 1), H(2027, 1), { yearHasData: false, targetHasSubjects: true }), 'switch');
assert.equal(kind(H(2026, 2), H(2026, 1)), 'switch');                                            // половину выбрали неверно с самого начала
```

`tests/finals.test.js`: правила 40/20/40, 60/40/30, пороги 60/80/90. Юниты `{1: 38+16+30=84}`, `{2: 26+15+30=71}`, экзамен 35 → `finalFields`: semester 47, admitted true, status `done`, exam 35, total 82, word `good`; `readFinal(finalFields(...))` возвращает те же юниты, `preliminary` 78, `complete` true, `next` null. `recount` с `{unit: 2, field: 'control', value: 10}`: total юнита 51, semester 41 (сумма 135 × 60 / 200 = 40,5 → 41), итог 76 `fair`. `recount` до semester ≤ 30 → status `not_admitted`, total null, semester сохранён. Один `total` null → `complete` false, `admitted` false. Другие пороги в `rules` меняют слово; `parseRules('')` → null. Попытка «I», «не явился» → status `incomplete` / `absent`.

`tests/repeat.test.js`: `canRepeat({status:'none'})` false, с `past: true` true; `cardResult` закрытой карточки с `finalAt === closedAt` не меняется от других порогов, с `finalAt` другим — равен `repeatResult`. `tests/progress.test.js`: `debtOf({status:'none', total:null}, [])` → `state: 'noExam'`. `tests/permissions.test.js`: `settings.restoreHalf` — только admin, dean.

- [ ] **Step 2:** `node --test tests/year.test.js tests/finals.test.js` падает. **Step 3:** написать. **Step 4:** `npm test`; `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: academic year - rules of the year, of the saved final result and the columns of the base`.

---

### Task 2 (С): только нынешний год — в одном месте

**Files:** Create `backend/yearView.js`, `tests/yearViewApi.test.js`. Modify `backend/api.js`, `backend/readOnce.js`, `backend/handlers/dir.js` (`remove`), `backend/requestData.js` (имена), `backend/studentGrades.js` и `backend/dirStudents.js` (имена повторов), `tests/journalSetup.js`. **Проверка — строгая (права, данные студентов).**

**Interfaces — Consumes:** `yearOf`, `readSettings`.

**Produces:**

```js
// backend/yearView.js
export const ALL_YEARS = ['repeat.list', 'repeat.mine', 'repeat.get', 'repeat.candidates', 'repeat.enrol', 'repeat.save', 'repeat.cancel', 'repeat.saveWorks',
  'repeat.saveAttempt', 'repeat.close', 'repeat.reopen', 'journal.log', 'dir.remove', 'settings.get', 'settings.save', 'settings.restoreHalf'];
export function yearView(store);
// -> все методы store и ещё:
//    list('subjects') — без предметов другого года (year не null и не равен yearOf(semesterStart)); дат нет -> все;
//    list('weekTemplate' | 'pairs' | 'assignments') — без строк спрятанных предметов; остальное — как есть;
//    insert/insertMany('subjects') — year ставит обёртка (нынешний или null), присланный отбрасывается; update/updateMany('subjects') — year из patch выбрасывается;
//    every(name) — без отбора; hides(data) — true, если subjectId | pairId | assignmentId | id запроса (только строки) указывает на спрятанный предмет, его пару или задание;
//    year() — нынешний год | null
export const everyYear = (store, name) => (store.every ? store.every(name) : store.list(name));
```

`settings` и `subjects` обёртка читает не больше одного раза за запрос и отдаёт обработчику из своей памяти (копией массива); запись в лист сбрасывает его. Если у всех предметов `year` пуст, `settings` не читается.

`api.js`, `dispatch`: для действий не из `ALL_YEARS` обработчик получает `{ ...ctx, store: yearView(ctx.store) }`; `AppError('not_found')` при `hides(data)` → `AppError('past_year')`. `readOnce` отдаёт `every` (каждый лист один раз) и `year`. Имена предметов, пар и заданий в заявках и имена предметов в «моих повторах» и карточке студента — через `everyYear`. `dir.remove` для предмета другого года и для строки `weekTemplate` такого предмета → `past_year`; для остальных таблиц запреты видят все годы.

- [ ] **Step 1: помощники** в `tests/journalSetup.js`: в `snapshot()` добавить `subjects`, `weekTemplate`, `topics`, `syllabi`, `finalResults`; `pastYear()` — прямо в базу: предмет `sbOld` («Информатика» группы 01-1, `year: 2025`, преподаватель `teacher1`), его строка шаблона (среда, 1 пара), закрытая пара `2026-03-04` с отметкой a1, запланированная пара `2026-12-02`, задание, `closures` юнита 1; возвращает их id. `switchSemester()` добавляет `confirm: true` (до задачи 6 сервер его не замечает).
- [ ] **Step 2: тесты** (`tests/yearViewApi.test.js`):
  - **«every action of the matrix»:** для каждого действия `ROLE_ACTIONS` (экспортировать имена из `core/permissions.js`: `export const ACTIONS = Object.keys(ROLE_ACTIONS)`) не из `ALL_YEARS`, от каждой роли, у которой оно есть, с данными `{ subjectId, pairId, assignmentId, id, table, groupId, unit: 1, …}` прошлогоднего предмета, отдельно каждый ключ: ответ либо ошибка, либо `JSON.stringify(data)` не содержит ни одного прошлогоднего id; `snapshot()` прошлогодних строк до и после одинаков. Новое действие попадает в этот тест само.
  - по имени: `journal.get`, `ledger.get`, `journal.savePair`, `ledger.closeUnit`, `work.get`, `request.create`, `schedule.changePair` прошлогоднего — `past_year` у teacher1, dean, admin; несуществующий id — по-прежнему `not_found`; чужой нынешний — по-прежнему `forbidden`.
  - `subjects.add` той же дисциплины той же группе при `pastYear()` и удалённом sb1 — `ok`, `year` 2026; второй раз — `duplicate`. `dir.save` и `import.apply` с `year: 2025` в запросе — в базе 2026.
  - `dir.save` шаблона недели: та же среда, 1 пара, тот же преподаватель — не занято. `schedule.generate` не удаляет и не меняет пару `2026-12-02` прошлогоднего предмета.
  - `student.grades`, `student.subjects`, `work.mine`, `schedule.mine` студента a1 — без прошлогоднего; `announce.save` преподавателя группе, которую он вёл только в прошлом году, — отказ.
  - удаление группы, преподавателя, дисциплины, аудитории, занятых только прошлогодним предметом, — `in_use`; прошлогоднего предмета и его строки шаблона — `past_year`. `journal.log` деканата показывает название прошлогоднего предмета.
  - **Review Focus 1:** дат нет → `subjects.add` → `year` null, предмет виден; строка без года при заданных датах видна.
  - `home.office` при `pastYear()` без нынешних предметов: шаги «Предметы» и «Шаблон недели» не сделаны.
- [ ] **Step 3:** тест падает. **Step 4:** написать. **Step 5:** `npm test` (в тестах со шпионом допускается только +1 чтение `settings` или `subjects`), `npm run build:gas`.
- [ ] **Step 6:** коммит `feat: academic year - every request sees the subjects of the current year only`.

---

### Task 3 (С): итоги записываются — при закрытии, пересдаче, заявке и для закрытых раньше

Экраны и ответы в этой задаче не меняются: строки только пишутся.

**Files:** Create `backend/savedFinals.js`, `backend/finalData.js`, `backend/yearUpgrade.js`, `tests/finalsApi.test.js`, `tests/yearUpgrade.test.js`. Modify `backend/journalData.js` (`journalView(rows, platform, subjectId, user, { rules = null } = {})`: данные `rules` заменяют `scheme` и `split` настроек), `backend/ledgerData.js` (`closeFinal`), `backend/examData.js`, `backend/requestData.js` (`applyRequest`), `backend/repeatSnapshot.js` (`pastStudents` уезжает), `backend/handlers/dir.js` (`BLOCKERS`), `backend/node/base.js`, `backend/gas/main.js`, `dev/server.js`, `dev/seed.js`, `tests/journalSetup.js`, `tests/serverBase.test.js` (точный ответ `upgrade()`), `tests/repeatSnapshot.test.js` (если меняется импорт). **Проверка — строгая (баллы).**

**Interfaces — Consumes:** задача 1; `pairKeyOf`, `selfWorkOf`, `lastOf` (`journalData.js`); `examRowsOf` (`ledgerData.js`).

**Produces:**

```js
// backend/savedFinals.js — импортирует только core/: его будут звать journalData и ledgerData (иначе круг импортов роняет сервер)
export function savedFinal(rows, subjectId, planSemester);
// -> { closure, rules, byStudent: Map(studentId -> строка) } | null. null: итоговая открыта, у закрытия нет rules или нет строк
export function saveFinal(store, { subject, closure, students, rules, year, half, words, at });  // -> вставленные строки
// students — [{ studentId, left, examDate, examiner, ...поля finalFields }]; words — { disciplineName, groupName, course, teacherName, credits, totalHours }
// backend/finalData.js — journalData.js и ledgerData.js его НЕ импортируют
export function countHalf(rows, platform, subject, planSemester, { scheme, split });
// -> Map(studentId -> { units, semester, complete, admitted, attempts, traced })
// нынешнее полугодие (предмет нынешнего года, planSemester как в журнале) — числа journalView(…, { rules: { scheme, split } }): те же, что в ведомости;
// прошлое — перенос pastStudents из repeatSnapshot.js (он иначе выбирает первую пару, когда она без темы, поэтому для нынешнего не годится)
export function refreshFinal(store, platform, rows, { subject, planSemester, studentId, changes, at });
// rows — уже после записи действия; changes: [{ unit, field }]. Нет savedFinal или строки студента -> null.
// Значения названных полей — из countHalf по rules строки; дальше recount; пишет строку, только если она изменилась -> строка
// backend/yearUpgrade.js
export function applyYearUpgrade(store, platform);  // -> { subjects, finals, refreshed, repeats, skipped } — сколько строк записано; внутри store.transaction, если она есть
```

- **`closeFinal`:** закрытие получает `rules` (нынешние), затем строка на каждого студента ведомости; баллы юнитов — из `view.results` (там `manual` — число или null; в `ledger.students` это флажок); `left` — как в ведомости; `year` — `yearOf(semesterStart)`, `half` — `settings.semester`; кредиты и часы — из действующего силлабуса; слова — нынешние. Открытие итоговой строк не трогает.
- **`addAttempt`:** после вставки попытки — `refreshFinal(…, changes: [])`.
- **`applyRequest`:** `current | self | control` → `[{ unit, field }]`; `mark` → `[{ unit: юнит пары, field: 'current' }]`, без юнита — `[]`; `work` → `[{ unit, field: 'self' }]`; `exam` → `[]`. Записанные строки подставляются в уже прочитанные `rows`: каждый лист по-прежнему читается один раз (`tests/requestApi.test.js:453`).
- **Заявка `work`** берёт `planSemester` **задания**, а не нынешнего силлабуса; задание другой половины года → `past_half` при подаче (сейчас весной можно изменить СРС закрытого осеннего юнита).
- **`BLOCKERS`:** `students` и `subjects` + `finalResults`.
- **`applyYearUpgrade`**, по порядку: (1) даты заданы → предметам без года ставится нынешний; (2) итоговые закрытия с `reopenedAt === ''` и пустым `rules` → `countHalf` по нынешним правилам, строки только студентам с `traced`, `rules` записываются и при нуле строк; `year` — год предмета, но если `halfOrder` получившегося полугодия больше нынешнего — на год меньше; `half` — `semesterHalf(planSemester)`, без номера — нынешняя; (3) действующие строки, у которых живая попытка с `updatedAt > savedAt` или применённая заявка с `closedAt > savedAt` того же студента, предмета и семестра → тот же пересчёт с полями по видам этих заявок; пишется только отличие. Шаг 4 (повторы) добавляет задача 5. Вызывается в `base.upgrade()` после `applyLinesUpgrade` (ответ — одним полем `year: {…}`), в `backend/gas/main.js` и `dev/server.js` рядом с ним; в `dev/seed.js` — после прямых записей закрытий, до `enrol`, и в конце `fill`.
- `tests/journalSetup.js`: помощник `closeFinal` после вставки вызывает `applyYearUpgrade`; `closeFinalRaw` — прежний, без него.

- [ ] **Step 1: тесты.** Данные `failed()`: a1 47 + 35 = 82 `good`; a2 38 + 20 = 58 `fail`; a3 не допущен.
  - `import('../backend/api.js')` в отдельном процессе не падает (круг импортов).
  - `ledger.closeFinal` запросом → три строки, у закрытия `rules`; a1 — `units` двух юнитов (`manual` null там, где ТК посчитан), `semester` 47, `exam` 35, `total` 82, `word` `good`, `year` 2026, `half` 1, слова «Информатика», «01-1», «Иванова Нургуль»; вставка строк бросает ошибку (SQLite) → закрытия нет.
  - открытие администратором: строки остались; новое закрытие — новые строки. Удаление студента и предмета с сохранённым итогом — `in_use`.
  - a2: `addAttempt` 30 → строка `total` 68, `word` `fair`, `semester` 38, две попытки; порог `fair` в базе сменён на 70 до пересдачи — слово всё равно `fair`.
  - каждый из шести видов заявки после закрытия итоговой меняет в строке ровно названное поле и зависящие от него (`deepEqual` остального), строки других студентов байт в байт; силлабус с юнитом 3 допуск не меняет; «Журнал изменений» — те же строки, что до доработки.
  - заявка поднимает семестр a3 выше 30 → `admitted` true, `status` `none`; a1 до 30 → `not_admitted`, `total` null.
  - первая проведённая пара **без темы**: строки `closeFinalRaw` + обновление равны числам ведомости; заявка на отметку меняет только ТК названного юнита.
  - весной заявка `work` на осеннее задание → `past_half`, баллы не изменились.
  - **Review Focus 2:** a2 переведён в 02-1, затем заявка — строка обновлена.
  - `tests/yearUpgrade.test.js`: `closeFinalRaw` → обновление → строки a1, a2, a3 с теми же числами, что ведомость; активный студент без следов строки не получает; закрытие `planSemester: 2` при осени 2026 → `year` 2025; предметы без года → 2026; попытка и применённая заявка, записанные прямо в базу позже `savedAt`, → одно обновление исправляет обе строки; второй вызов — нули и ни одной записи (шпион); SQLite и память — одинаково.
- [ ] **Step 2:** падают. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: academic year - the final results are saved at the closing, a retake and an applied request`.

---

### Task 4 (С): закрытая ведомость везде показывает сохранённое; заявки прошлых полугодий

**Files:** Modify `backend/journalData.js`, `backend/ledgerData.js`, `backend/studentGrades.js`, `backend/progressData.js`, `backend/examData.js`, `backend/requestData.js`, `tests/finalsApi.test.js`, `tests/requestApi.test.js` и прежние тесты, где проверялись «все активные студенты группы» или точный список прочитанных листов. **Проверка — строгая (баллы, права).**

**Interfaces — Consumes:** `savedFinal` (`savedFinals.js`), `readFinal`. **Produces:**

```js
// backend/requestData.js
export const isLiveRequest = (request, subject, { year, semester });  // предмет нынешнего года (или без года) и половина planSemester — нынешняя (без номера — да)
```

- `JOURNAL_TABLES` + `'finalResults'` (и `EMPTY_SHEETS` в `progressData.js`); чтение через `rows.finalResults || []`.
- **`journalView`** (без `rules` в вызове; с `rules` — чистый счёт, его зовёт `countHalf`): при закрытой итоговой с сохранёнными строками `scheme` и `split` — из `rules` (`editDays` — нынешний), **список юнитов ведомости — из строк** (юнит, добавленный силлабусом потом, в неё не входит), числа студента со строкой — из `readFinal` (у юнита с заданиями `selfWork` → `{ …, value: сохранённое, pending: 0 }`); студент строки есть в списке, даже если перешёл и следов нет; активный студент группы без строки — с `newcomer: true`.
- **`ledgerView`:** без новичков; `units` — из строк, `exam.ready` — true (иначе экран, печать и Excel прячут допуск и итог); `status`, `exam`, `total`, `word`, `tries`, `next` — из `readFinal`; название, группа, курс, преподаватель в шапке — слова из строки.
- **`subjectProgress`:** итог и состояние — из `readFinal`, юниты — из строк; новичок — `state: 'going'`, `total: null`.
- **`studentGrades`:** предмет с сохранённым итогом отдаёт числа и юниты строки и `rules: { current, self, control, minimum, fair, good, excellent, semester, exam, admission }`; новичок — `final: { status: 'not_in_final', exam: null, total: null, word: null, tries: 0, canRetake: false, attempts: [] }`. Предмет прежней группы не показывается, как сейчас (решение 15).
- `addAttempt` и `inspect` (все шесть видов): новичок закрытой ведомости → `bad_ref`.
- **Заявка прошлого полугодия** (`status` `dean | prorector` и не `isLiveRequest`): в ответах `status: 'stale'`, `can.decide` и `can.withdraw` — false, стоит среди закрытых, не входит в `waiting`, `home.office` и предел «открытых у автора»; `request.decide` и `request.withdraw` → `past_half`; в базе не меняется.

- [ ] **Step 1: тесты:**
  - **числа не меняются** (`ledger.get` целиком, `dir.progress`, `dir.person`, `student.grades` a1 — до и после) от каждого действия отдельно: пороги и деление в `settings` прямо в базе; новый утверждённый силлабус с юнитом 3 (`units`, `exam.ready` прежние); смена преподавателя; переименование группы и курса; правка отметки прямо в базе. Перевод a1 в 02-1 — `ledger.get` и `dir.progress` прежние. Исправленное ФИО — новое.
  - ТК, посчитанный по отметкам, после закрытия не помечен «вручную» ни в `journal.get`, ни в `student.grades`.
  - новичок группы после закрытия: в `ledger.get` его нет; `student.grades` — `not_in_final`; в `journal.get` есть, `newcomer: true`; `ledger.addAttempt` и `request.create` — `bad_ref`. a2, переведённый в 02-1, там новичок, если она закрыта.
  - открытие администратором: ведомость снова считается по нынешним правилам; новое закрытие — действуют новые строки.
  - Студент a1 не видит чужих строк ни в одном ответе.
  - `switchSemester()` с открытой заявкой: `request.queue` — `stale`, `waiting` 0, `request.decide` и `withdraw` → `past_half`, строка заявки в базе не изменилась; автор подаёт новую, даже если прошлых открытых `REQUEST.openMax`.
- [ ] **Step 2:** падают. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: academic year - a closed final sheet shows the saved numbers everywhere`.

---

### Task 5 (С): повтор и долги — по сохранённым итогам всех лет

**Files:** Modify `backend/repeatSnapshot.js` (только чтение строк, без счёта), `backend/repeatData.js`, `backend/repeatScores.js`, `backend/dirStudents.js`, `backend/yearUpgrade.js`, `tests/repeatSnapshot.test.js`, `tests/repeatApi.test.js`, `tests/repeatScoresApi.test.js`, `tests/repeatSeenApi.test.js`, `tests/dirStudentsApi.test.js`, `tests/yearUpgrade.test.js`. **Проверка — строгая (баллы, права).**

**Interfaces — Produces:**

```js
// backend/repeatSnapshot.js
export function halvesOf(rows, subject);               // -> [{ planSemester, year, current }] по действующим строкам предмета; current — isCurrentHalf
export function halfResults(rows, subject, planSemester); // -> { current, students: [{ id, fullName, semester, complete, admitted, attempts, status, tries, exam, total, word, next }] }
```

- `repeat.candidates` без предмета: предметы всех лет с действующими строками; название, группа, преподаватель — слова строки; + `year`; порядок — год по убыванию, затем прежний. С предметом и `repeat.enrol`: `past: !half.current` в `enrolProblem`, предлагается и «допущен, экзамена нет».
- `year` (год строки итога, без неё — год предмета) в `repeatList`, `cardView.subject`, `studentRepeats`.
- Все места с `repeatResult` для показа (`cardView`, `repeatMark`, `studentRepeats`, `repeatList`, `previousOf`) берут `cardResult`.
- `closeRepeat` пишет `finalSemester, finalStatus, finalExam, finalTotal, finalWord` и `finalAt = closedAt`; `reopenRepeat` их стирает.
- `debtsOf`: строки `finalResults` студента с действующим закрытием, не `isCurrentHalf`, через `debtOf`; название и группа — слова строки; + `year`; порядок — год, семестр, название.
- `applyYearUpgrade`, шаг 4: закрытые карточки с `finalAt !== closedAt` → `repeatResult` по нынешним правилам, `finalAt = closedAt`.

- [ ] **Step 1: тесты:**
  - осень закрыта → весна → осень 2027 (предметы прошлого года): `repeat.candidates` показывает предмет с `year: 2026`; a2 записан, работы 45, экзамен 35, карточка закрыта → `passed`, итог 80 «хорошо»; строка `finalResults` a2 байт в байт прежняя (58 «неуд.»); в карточке студента долга нет, повтор есть; у a3 долг `notAdmitted`, `year: 2026`.
  - «допущен, экзамена нет»: в нынешнем полугодии `repeat.enrol` → `not_failed`; после переключения — записан обоими видами; долг `noExam`.
  - закрытая карточка не меняется от порогов; открытая администратором — `final*` пусты и снова считается; обновление заполняет закрытую прежней версией.
  - новичок: ни в кандидатах, ни в долгах; `repeat.enrol` — `bad_ref`.
  - преподаватель повтора видит только свою карточку; прежний преподаватель прошлогоднего предмета её не открывает — `forbidden`.
- [ ] **Step 2:** падают. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: academic year - repeat courses and debts read the saved results of all years`.

---

### Task 6 (С): переключение полугодия и года, «Вернуть»

**Files:** Create `backend/halfData.js`, `tests/yearSwitchApi.test.js`. Modify `backend/handlers/settings.js`, `tests/journalSetup.js`, прежние тесты, где `settings.save` меняет полугодие (добавить `confirm: true`); `tests/scheduleApi.test.js` (около строки 184: возврат семестра 2 → 1 руками теперь `past_half` — вернуть через `settings.restoreHalf`), `tests/settingsApi.test.js` (точный ответ `settings.get`). **Проверка — строгая (данные).**

**Interfaces — Consumes:** `switchKind`, `yearOf`, `readPrevHalf`, `prevHalfRow`, `yearView`, `isLiveRequest`, `closedOfSubject`, `settleLessons`, `relayout`.

**Produces:**

```js
// backend/halfData.js
export function hasData(rows, subjectIds, half, other = null);   // half, other: { semester, semesterStart, semesterEnd } | null; half null — весь год
// true: пара не 'planned' и не 'cancelled' (при half — дата внутри half; если она внутри и дат other — только когда тема пары из силлабуса
// семестра half.semester; без темы — относится к other);
// строка unitResults | assignments | closures | subjectExams | examAttempts (при half — semesterHalf(planSemester) === semester;
// planSemester null — по дате записи, тем же правилом, что пара)
// для switchKind: yearHasData = hasData(rows, предметы нынешнего года, null); targetHasData = hasData(rows, предметы года цели, after, before)
export function switchInfo(rows, settings, year);
// -> { unclosed: [{ groupName, name, teacherName }], noExam, requests } уходящего полугодия: предметы с неотменённой парой в датах и без закрытой итоговой
// (порядок: группа, название); noExam — действующие строки этого полугодия со status 'none'; requests — живые открытые заявки
export function backOf(rows, settings);
// -> { year, semester, start, end } | null: prevHalf есть, в нынешнем полугодии !hasData(…, prevHalf), и у каждого действующего закрытия предметов прежнего года
// той половины planSemester равен planSemester действующего силлабуса
```

`settings.get` → прежнее + `year` (int | null), `back` (листы для `backOf` читаются, только если `prevHalf` есть). `settings.save` принимает `confirm` (только `=== true`) и отвечает прежним + `year`, `back`. По `switchKind`:

| Вид | Что делает |
|---|---|
| `first` | сохраняет; предметам без года ставит год |
| `same` | как сейчас, с `cutsClosedUnit` (по предметам нынешнего года) |
| `fix` | сохраняет без окна; если год другой — переписывает `year` предметов нынешнего года; `prevHalf` не трогает |
| `past` | `past_half`, ничего не пишет |
| `switch` | без `confirm` — `needs_confirm`, `fields: [{ field: 'half', code: 'switch', year, semester, ...switchInfo }]`, ничего не пишет; с ним: `settleLessons`, предметам без года — уходящий год, `prevHalf` = прежние даты, семестр, праздники, зачётная неделя, год; зачётная неделя, которой нет в запросе или которая равна прежней, очищается; новые настройки; `relayout` по `yearView` нового года |

`settings.restoreHalf {}`: нет `backOf` → `past_half`; иначе ставит даты, семестр, праздники и зачётную неделю из `prevHalf` (звонки и название колледжа — нынешние), стирает `prevHalf`, `settleLessons` и `relayout` по `yearView`; ответ как у `settings.get`.

- [ ] **Step 1: помощники:** `newYear()` в `tests/journalSetup.js` — `at('2027-08-25')`, `settings.save` `2027-09-01 … 2027-12-20`, семестр 1, `confirm: true`; `addYearSubject()` — `subjects.add` «Информатика» группе 01-1 с `teacher1`, строка шаблона, `schedule.generate`.
- [ ] **Step 2: тесты** (`tests/yearSwitchApi.test.js`):
  - критерий 1: `failed()` → весна → `newYear()` → `journal.list` пуст; `addYearSubject()` → журнал открыт, `closed` пуст, первая пара — «Тема 1»; отметка, баллы и закрытие юнита проходят; строки прошлого года байт в байт.
  - без `confirm` (и с `confirm: 'true'`, `1`) — `needs_confirm`, весь `snapshot()` прежний; список: sb2 не закрыт — «02-1 · Анатомия · Петров Эрмек»; закрытого sb1 нет; предмета без пар нет; `noExam`, `requests` считаются.
  - критерий 3: `newYear()`, `addYearSubject()` → `back` есть → `settings.restoreHalf`: настройки, `ledger.get`, `student.grades` байт в байт как до переключения, заявка живая, все запланированные пары 2027 года целы и темы их не тронуты; потом `newYear()` ещё раз — предмет 2027 года на месте.
  - «Вернуть» недоступно (`back: null`, `past_half`) после каждого по отдельности: проведённая пара, балл юнита, задание, закрытый юнит без пар, экзамен; и когда силлабус получил другой `planSemester`.
  - даты прошлого полугодия руками → `past_half`, даже пока новое пустое и предметов в нём нет.
  - сменили **только семестр**, даты осенние (осень с проведёнными парами и закрытым юнитом): `back` есть → «Вернуть» → `ledger.get` байт в байт прежний.
  - включили осень 2027, забыв сменить семестр 2 → 1, завели предмет, исправили семестр → без окна, `back` ведёт в весну 2026–2027, «Вернуть» её открывает.
  - там же провели пару по весенней теме в осенних датах → `back` null (иначе она попала бы в осенний юнит и изменила закрытую ведомость); без темы — `back` есть.
  - половину выбрали неверно с самого начала (семестр 2, `prevHalf` нет), провели пару, меняем только 2 → 1 → `needs_confirm`, с `confirm` — `ok`, а не `past_half`.
  - домашнее задание без силлабуса, выданное осенью, «Вернуть» из весны не мешает; выданное весной — мешает.
  - опечатка: предметы и пары есть, данных нет, `2027` вместо `2026` → `fix` без окна, предметы видны, обратно — тоже; из пустого 2028 в 2027 — `fix`, `prevHalf` прежний.
  - внутри полугодия `unit_closed` по-прежнему; преподаватель, студент, проректор `settings.restoreHalf` — `forbidden`.
  - **Review Focus 3:** тот же запрос с `confirm` дважды → второй `same`, `prevHalf` — осень 2026. **4:** старая зачётная неделя в `extra` → `ok`, очищена; новая внутри новых дат → сохранена; новая вне дат → `out_of_semester`. **5:** пара `running` в момент переключения → `ok`; `lesson.get` → `past_year`; после «Вернуть» и конца времени — `closed`.
  - критерий 7: новый силлабус отправлен и утверждён в 2027 году → все пары 2026 года байт в байт; `syllabus.submit` не ругается на прошлогодние проведённые пары.
- [ ] **Step 3:** падают. **Step 4:** написать. **Step 5:** `npm test`, `npm run build:gas`.
- [ ] **Step 6:** коммит `feat: academic year - switching the half of the year with a confirmation and a way back`. Координатор: итоги серверной части — в `aidlc-state.md` и журнал хода, новый чат.

---

### Task 7 (С): стенд с прошлым годом

**Files:** Modify `dev/seed.js`, `tests/seedProgress.test.js` (и другие тесты стенда, если меняются числа), `tests/demo.test.js`. **Проверка — облегчённая.**

- Прошлая половина в `seedProgress` (сейчас она лежит у нынешней «Информатики» 03-1 и мешала бы показать «Вернуть») переезжает на **отдельный прошлогодний предмет**: «Информатика» 03-1, `teacher3`, `year` — нынешний − 1, семестр 2; даты записей — на 120 дней раньше начала семестра. S3001 (47, запись на повтор «14-с»), S3002 (не допущен), S3003 (88) — как были; добавляется S3004 — «допущен, экзамена нет». Строки — `applyYearUpgrade`.
- `serve:wipe` и `serve:demo` работают по `SCHEMA` — тест: после wipe `finalResults` пуста, `prevHalf` нет.
- [ ] **Step 1:** тест: на стенде у S3001, S3002, S3004 в `dir.person` по долгу с прошлым годом, у S3003 нет; `repeat.candidates` показывает «Информатику» 03-1 прошлого года; в `journal.list` и `dir.list` `subjects` «Информатика» 03-1 одна, нынешняя; после переключения на весну `settings.get` отдаёт `back`; в ведомостях стенда числа те же, что до доработки. **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`.
- [ ] **Step 5:** коммит `feat: the stand keeps the closed sheet of a past year in a subject of its own`.

---

## Блок экранов 1 — «Настройки семестра» (после него приёмка владельца)

### Task 8 (Э): год, окно переключения, «Вернуть»

**Files:** Create `site/js/year.js`, `tests/siteYear.test.js`. Modify `site/js/views/settings.js`, `site/js/i18n/{ru,ky,en}.js`, `site/css/screens.css`. Скриншоты — `.superpowers/sdd/plan-uchebnyi-god/task-8-shots/` (светлая и тёмная, 1366 и 390 px). **Проверка — координатор по скриншотам.**

**Interfaces — Consumes:** `settings.get`, `settings.save`, `settings.restoreHalf` (задача 6). **Produces:** `yearLabel(2027)` → `'2027–2028'`, `null` → `''`; `switchLines(field, currentYear)` → `{ title: { key, params }, unclosed: ['01-1 · Анатомия · Иванова Н.'], noExam, requests }` (имя — готовым `shortName`).

- Под датами — «2027–2028 учебный год» (по введённой дате начала, меняется сразу).
- Нынешний вопрос `settings.semesterSwitch.confirm` убирается. «Сохранить» → `needs_confirm` → окно: «Включить 2027–2028 учебный год?» (год другой) или «Включить 2 семестр?»; «Не закрыты ведомости (N):» со списком (прокрутка внутри окна), «Допущены, но без экзамена: N», «Заявки без решения: N» — нулевые строки не показываются; «Прошлые ведомости, экзамены и пересдачи в журнале не откроются.»; кнопки «Отмена» и «Включить» → тот же запрос с `confirm: true`. «Отмена» — набранное остаётся.
- Есть `back` и право `settings.restoreHalf` → под переключателем семестра кнопка «Вернуть прежнее полугодие» и даты; вопрос «Вернуть 1 семестр 2026–2027?»; после — сообщение «Прежнее полугодие возвращено».
- Тексты ошибок: `error.past_half` «Это прошлое полугодие», `error.past_year` «Предмет прошлого учебного года». Старый сервер (нет `year`, `back`) — год и кнопка не показываются, ничего не падает.

- [ ] **Step 1:** тесты `siteYear.test.js` (подпись, строки окна: полный список, пустой, только заявки; одинаковые ключи словарей). **Step 2:** падают. **Step 3:** написать. **Step 4:** `npm test`; на стенде `dev:reset`: отмена, включение, «Вернуть», после отметки кнопки нет; скриншоты; снова `dev:reset`.
- [ ] **Step 5:** коммит `feat: academic year - the year, the switch window and the way back on the settings screen`. **Стоп: приёмка владельца.**

---

## Блок экранов 2 — повтор, долги, «Оценки» (после него приёмка владельца)

### Task 9 (Э): год у повторов и долгов, новичок, сохранённые правила

**Files:** Modify `site/js/views/repeats.js`, `repeatEnrol.js`, `repeat.js`, `personCard.js`, `grades.js`, `requests.js`, `site/js/repeat.js`, `site/js/journal.js`, `site/js/i18n/{ru,ky,en}.js`, `tests/siteRepeat.test.js`, `tests/siteJournal.test.js`. Скриншоты — `task-9-shots/`. **Проверка — облегчённая (данные студента на его экране).**

- Запись на повтор, список, карточка, «Лист повторного курса», повторы студента, долги: у прошлых лет рядом с «Семестр 1» — «2025–2026»; у нынешнего года подписи нет.
- `prevLine` для `status: 'none'` — «Допущен, экзамена нет: баллы за семестр {semester}».
- «Оценки»: `final.status === 'not_in_final'` → «В ведомости нет» (без кнопок и чисел); максимумы и пороги предмета — из `subject.rules`, если есть, иначе общие.
- Заявки: прошлые показываются «Устарела» (сервер отдаёт `stale`), кнопок нет.

- [ ] **Step 1:** тесты помощников без DOM (`prevLine` `none`, `finalLines` `not_in_final`, максимумы из `rules`). **Step 2:** падают. **Step 3:** написать. **Step 4:** `npm test`; стенд: `dean` — запись S3004 на повтор по прошлому году, карточка S3002 с долгом; `S1001` — «Оценки» на телефоне; скриншоты.
- [ ] **Step 5:** коммит `feat: academic year - the year beside repeat courses and debts, a newcomer in the grades`. **Стоп: приёмка владельца.**

---

### Task 10: проба отката, общая проверка, итоги

- [ ] **Step 1 (С): проба отката** на настоящей `01a3976` — `git worktree` во временной папке, база SQLite с вымышленными данными во временной папке (рабочие папки сервера не открывать): новая версия закрывает итоговую → старая запускается на той же базе, вносит пересдачу, применяет заявку, закрывает повтор, закрывает другую итоговую, заводит предмет → новая запускается: строки и карточка обновлены, вторая ведомость сохранена, предмет получил год, прежние данные байт в байт. Отдельно: после `newYear()` старая версия запускается без ошибок, данные целы (предметы двух лет видны вместе — ожидаемо). Worktree удалить. Отчёт — координатору.
- [ ] **Step 2: общая проверка** — `journal-reviewer`, модель opus: критерии 1–8 дизайна пробными скриптами; попытки обойти (массив, пробелы, число вместо id; `year` в запросах; прошлогодние id по всем действиям; студент); листы читаются не больше одного раза; скорость `journal.get`, `home.office`, `dir.people` на трёх годах данных (40 преподавателей, 3 группы на год) — не хуже чем на 20 % к `01a3976`.
- [ ] **Step 3:** находки — одной волной одному агенту, короткая повторная проверка тем же проверяющим.
- [ ] **Step 4:** `npm test`, `npm run build:gas`. Координатор: `aidlc-state.md` (что сделано, выкладка, откат), `CLAUDE.md` (правила «Учебный год», «прошлая половина», «кого записывают на повтор», снять запрет закрывать итоговые после выкладки), копия журнала хода.
- [ ] **Step 5: выкладка — только по просьбе владельца:** `serve:backup` → сервер → `git push` сайта. До первого включения нового года откат безопасен; после — только с копией базы, снятой до включения.

## Проверка плана по дизайну

| Дизайн | Задача |
|---|---|
| 1. Учебный год | 1, 2, 6, 8 |
| 2. Переключение, «Вернуть», опечатка | 1, 6, 8 |
| 3. Что видно в новом году | 2 |
| 4. Сохранённые итоги, пересдача, заявка | 1, 3, 4 |
| 5. Повтор и долги | 5, 9 |
| 6. Уже закрытые ведомости, работа прежней версии | 3, 5 |
| Решения координатора 1–6 | 4 (1, 4), 6 (2, 3, 5), 5 (6) |
| База и откат | 1, 10 |
| Критерии 1, 3, 7 — 6; 2 — 4; 4 — 5; 5 — 2 и 10; 6 — 3; 8 — 10 | |
| Стенд, очистка, пробные данные | 7 |
