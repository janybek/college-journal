# Доработка «Помощь»: план сборки

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** у сотрудника на любом экране есть кнопка «?»: страница с вопросами «как это сделать» и памятка в углу, которая остаётся при работе и обводит нужную кнопку.

**Architecture:** только сайт. Список вопросов — чистые данные в `site/js/help.js` (права и роль, как меню); страница `#/help` — обычный экран; памятка `site/js/helpMemo.js` живёт вне перерисовываемой страницы, запоминает вопрос и шаг в `sessionStorage` и одним `MutationObserver` после каждой перерисовки и открытия окна заново находит цель и своё место (внутри открытого `dialog`). Названия кнопок в текстах шагов подставляются из тех же ключей словаря, что стоят на кнопках.

**Tech Stack:** сайт без сборки и фреймворков, ES-модули, `node --test`; новых зависимостей нет.

**Spec:** `aidlc-docs/construction/pomoshch/design.md` (согласован владельцем 23.12.2026, «Да вариант Б»), макеты `mockups/1-help.png`, `mockups/2b-pamyatka.png`.

**Исходное состояние:** `HEAD 45cfa0c` плюс коммит этих документов; `npm test` — 1648, 0 падений.

**Сверка плана.** Сделана 23.12.2026 (проверяющий sonnet, права посчитаны настоящим `listPermissions`, адреса — настоящим `resolveRoute`): 5 находок внесены в этот файл (права преподавателя на два вопроса части `office`; роли в тесте «адреса»; нажатие на цель следующего шага; `settle`; где стоит имя экрана).

**Порядок.** Задачи 1 → 3 по одной, без остановки; после каждой `npm test` зелёное, `npm run build:gas` собирается, координатор смотрит 1–2 скриншота. Затем задача 4 и показ владельцу на стенде.

| № | Кто | Задача | Проверка ИИ |
| --- | --- | --- | --- |
| 1 | Э | Механизм: данные, страница, «?», памятка, 3 вопроса | облегчённая (кому какой вопрос виден, чужая памятка) |
| 2 | Э | Вопросы деканата и администратора (ещё 11) | нет: проход по стенду в отчёте |
| 3 | Э | Вопросы преподавателя (ещё 7) | нет: проход по стенду в отчёте |
| 4 | — | Общая проверка (opus), одна волна исправлений, приёмка владельца; выкладка только по просьбе | — |

Модели: «Экраны» и проверяющий задачи — sonnet; общая проверка — opus. Отчёт проверяющего — не длиннее 15 строк.

## Global Constraints

Памятки (`implementer-contract.md`, `reviewer-contract.md`, `rereview-contract.md`) копируются из `.superpowers/sdd/plan-uchebnyi-god/` в `.superpowers/sdd/plan-pomoshch/` с этим разделом вместо прежнего.

- **Только `site/` и `tests/`.** `core/`, `backend/`, `dev/`, `scripts/`, база, права и запросы не меняются; памятка и страница не делают ни одного запроса к серверу.
- **Прежнее не меняется:** меню из 6 и 4 пунктов, прежние адреса, все прежние проверки `tests/router.test.js` и остальных тестов — зелёные без правок.
- **Человек видит только вопрос, у которого есть право `need` и чья часть меню совпадает с его ролью в переключателе**; студент и проректор без других ролей кнопку «?» не видят, адрес `#/help` у них открывает главную (ни одного права `need` у них нет).
- **Экран не затемняется и не блокируется;** памятка ничего не нажимает и не заполняет сама; нет цели на экране — нет обводки и нет ошибки в консоли.
- **Экран пары и печать чистые:** при открытии экрана `lesson` (проектор) памятка закрывается; в `@media print` памятка, обводка, надпись и «?» скрыты.
- Любая фраза — в `site/js/i18n/{ru,ky,en}.js` с одинаковыми ключами; шаг — одно предложение; название кнопки или раздела в тексте шага — только подстановкой ключа, который стоит на самой кнопке (`names`).
- На страницу — только текст (`el`, `textContent`), без `innerHTML`; цвета и размеры — переменными `site/css/app.css`, hex/rgb без `oklch()`; ничего с чужих адресов; обе темы.
- Настоящих людей нет в тестах, отчётах и на скриншотах. `dev/data/real.json`, порты 5173 и 5373, папки сервера, данных и `C:\JournalBackups` не открывать.
- Стенд — только 5273, свой (`npm run dev:reset`). Браузер — только headless Chrome с временным профилем и `--disable-sync --disable-extensions`, не Edge. Процессы останавливать только по своему PID.
- Коммиты на английском, свои файлы по имени; `git push` и выкладка — только по прямой просьбе владельца. `.codex/` и `AGENTS.md` в корне — чужие: не читать, не менять, не коммитить.

## Review Focus

1. **Открыто окно** (`dialog[open]`, их открывают 16 мест прямым `showModal()`): памятка видна поверх окна и нажимается; окно закрыли — она снова в углу. → задача 1, проба «окно».
2. **Наблюдатель не зацикливается:** с открытой памяткой на стоящей странице за 2 секунды нет ни одной мутации DOM. → задача 1, проба «покой».
3. **В той же вкладке вошёл другой человек** (или у вопроса нет права): сохранённая памятка не показывается и стирается. → задача 1, тест `findHelp` и проба «другой вход».
4. **Цель появляется позже** (список грузится) или её нет вовсе: без ошибки; появилась — обводится. → задача 1, проба «загрузка».
5. **Цель под карточкой или вне видимой части** (кнопка «Сохранить» внизу формы): страница прокручивается к цели, карточка уходит в левый угол. → задача 1, проба «не закрывает».
6. **Человек пропустил шаг** (нажал сразу «Сохранить», не тронув обведённое поле) или у шага нет цели: нажатие на цель любого следующего шага переводит памятку за него, памятка не застревает. → задача 1, проба «пропуск».

---

### Task 1: механизм «Помощи» и три вопроса

**Files:**
- Create: `site/js/help.js`, `site/js/helpMemo.js`, `site/js/views/help.js`, `tests/siteHelp.test.js`
- Modify: `site/js/router.js` (адрес), `site/js/main.js` (экран `help`, `initMemo()`, `stopMemo()` при выходе и конце сессии), `site/js/shell.js` (кнопка «?» в `topbar`, `PAGE_KEYS.help`), `site/js/i18n/ru.js`, `ky.js`, `en.js`, `site/css/app.css` (памятка, обводка, «?»), `site/css/screens.css` (страница), `tests/router.test.js` (новые проверки)

**Interfaces — Produces** (задачи 2 и 3 только добавляют записи в `HELP` и строки в словари):

```js
// site/js/help.js — без DOM и хранилища
export const HELP_SECTIONS = ['start', 'people', 'schedule', 'syllabus', 'journal', 'lesson', 'tasks', 'results'];
export const HELP = [/* { key, section, part: 'office' | 'subjects', need, steps: [{ href?, target?, names? }] } */];
export function hasHelp(permissions)          // есть ли хоть один разрешённый вопрос любой части
export function helpFor(permissions, part)    // [{ section, items: [вопрос] }]: только непустые темы, порядок HELP_SECTIONS и HELP
export function findHelp(key, permissions)    // вопрос или null (нет такого ключа или нет права need)
export function stepText(question, index, t)  // t('help.q.<key>.<index + 1>', names, где каждое значение пропущено через t)
export function atScreen(href, hash)          // hash — этот экран или глубже; '' и '#' считаются '#/'
export function settle(question, step, hash)  // пропускает вперёд шаги «только адрес», если экран открыт; не дальше последнего
export function nextStep(question, step)      // step + 1 или null после последнего

// site/js/helpMemo.js — DOM
export function initMemo()      // один раз из main.js: восстановить, запустить наблюдатель
export function startMemo(key)  // со страницы «Помощь»: шаг 0, переход на steps[0].href
export function stopMemo()      // закрыть карточку, снять обводку, стереть запомненное
```

Словарь: `help.title` «Помощь», `help.search` «Что нужно сделать?», `help.show` «Показать на сайте», `help.none` «Ничего не найдено», `help.here` «Нажмите сюда», `help.step` «Шаг {n} из {total}», `help.close` «Закрыть памятку», `help.s.<section>` (8 тем: «Начало», «Люди», «Предметы и расписание», «Силлабус», «Журнал и ведомость», «Пара», «Задания», «Итоги»), вопрос — `help.q.<key>`, шаг — `help.q.<key>.<n>` (с 1).

Разметка (на неё опираются пробы и задачи 2–3): кнопка «?» — `a#help-open`; страница — `#help-search`, `#help-q-<key>` (кнопка вопроса, `aria-expanded`), `#help-show-<key>`; карточка — `aside#help-memo` (класс `help-memo`, слева — `help-memo--left`, раскрытая на узком экране — `is-open`), `#help-memo-close`, шаги — `button#help-memo-step-<n>` (текущий с `aria-current="step"`), строка «Шаг 2 из 4» с `aria-live="polite"`; цель получает класс `help-target` и атрибут `data-help-tag` с текстом `help.here`. Запомненное — `sessionStorage['journal.help']` = `{"key":"studentAdd","step":1}`, чтение и запись в `try/catch` (как `site/js/session.js`).

Вопросы этой задачи: `studentAdd` (`people`, `office`, `dir.save:students`), `settings` (`start`, `office`, `settings.save`), `lessonStart` (`lesson`, `subjects`, `lesson.start`). Черновик `studentAdd`: 1) `href: '#/dir/students'`, `names: { menu: 'nav.people', tab: 'dir.students' }` — «Откройте «{menu}» → «{tab}».»; 2) `target: '#dir-add'`, `names: { button: 'dir.students.add' }` — «Нажмите «{button}».»; 3) цель — поле ФИО в окне (его `id` или `'data-help'`) — «Впишите ФИО и выберите группу.»; 4) `target: '#dir-save'`, `names: { button: 'common.save' }` — «Нажмите «{button}».». Шаги двух других — по настоящим экранам. Шагу «впишите…» давать целью первое поле: тогда на каждом шаге что-то обведено.

- [ ] **Step 1: тесты `tests/siteHelp.test.js` (сначала красные)**

```js
const q = { key: 'x', section: 'people', part: 'office', need: 'dir.save:students',
  steps: [{ href: '#/dir/students' }, { target: '#dir-add' }, {}, { target: '#x' }] };
// atScreen
assert.equal(atScreen('#/', ''), true); assert.equal(atScreen('#/', '#'), true); assert.equal(atScreen('#/', '#/journal'), false);
assert.equal(atScreen('#/dir/students', '#/dir/students/group/g1'), true); assert.equal(atScreen('#/dir/students', '#/dir/students-x'), false);
// settle, nextStep
assert.equal(settle(q, 0, '#/dir/students'), 1); assert.equal(settle(q, 0, '#/dir/staff'), 0); assert.equal(settle(q, 2, '#/dir/students'), 2);
assert.equal(settle({ ...q, steps: [{ href: '#/a' }, { href: '#/a' }] }, 0, '#/a'), 1);
assert.equal(nextStep(q, 0), 1); assert.equal(nextStep(q, 3), null);
// stepText: имя кнопки берётся из словаря через t
assert.equal(stepText({ key: 'k', steps: [{ names: { button: 'b' } }] }, 0, (key, p) => (key === 'b' ? 'Добавить' : key + ':' + p.button)), 'help.q.k.1:Добавить');
```

Ещё четыре теста по настоящему `HELP` (имена тестов — как у соседних `site*.test.js`):
- **запись:** ключи не повторяются; `section` из `HELP_SECTIONS`; `part` — `office` или `subjects`; действие из `need` (до двоеточия) есть в `ACTIONS` из `core/permissions.js`; шагов от 2 до 6; у первого шага есть `href`; `target` — только `#id` или `[data-help="имя"]`, и строка `id: '<id>'` либо `'data-help': '<имя>'` встречается в файлах `site/js/` (кроме `help.js`).
- **словари** (`ru`, `ky`, `en`): есть `help.q.<key>` и ровно по строке на шаг (нет `help.q.<key>.<steps.length + 1>`); каждое значение `names` — существующий ключ; набор `{имя}` в тексте шага равен ключам `names`.
- **права:** `helpFor(listPermissions(['dean']), 'office')` содержит `studentAdd` и `settings`, и все вопросы в ответе — части `office`; с `'subjects'` у него нет `lessonStart` (после задачи 3 там будут `marks`, `syllabusFill`, `exam`, `close`: права общие с преподавателем, в роли деканата эта часть не показывается); у `teacher` в `'subjects'` — `lessonStart`; `hasHelp(listPermissions(['prorector']))` и `hasHelp(listPermissions(['student']))` — `false`; `findHelp('studentAdd', listPermissions(['teacher']))` — `null`; `findHelp('нет', …)` — `null`.
- **адреса:** для каждого шага с `href` у каждой роли части вопроса (`office` — `admin` и `dean`, `subjects` — `teacher`), у которой есть право `need`, `resolveRoute(href, { mustChangePassword: false, roles: [роль], permissions: listPermissions([роль]) }).view` не `'home'` (кроме `href === '#/'`).

В `tests/router.test.js` добавить: `#/help` → `help` у `dean` и `teacher`; → `home` у `student` и `prorector`.

- [ ] **Step 2:** `node --test tests/siteHelp.test.js tests/router.test.js` — падают на отсутствии `site/js/help.js`.
- [ ] **Step 3: `site/js/help.js`** по блоку Interfaces. `atScreen`: равенство или начало с `href + '/'`; для `'#/'` — только равенство после приведения `''` и `'#'` к `'#/'`.
- [ ] **Step 4: адрес и экран.** `router.js`: `path === '/help' && hasHelp(permissions)` → `{ view: 'help', params: {} }`. `views/help.js`: `render(root, params)`, `leave()`; состояние `{ query, open }`; поиск — подстрока без учёта регистра по названию и шагам на текущем языке; пусто — `emptyState` с `help.none`; часть меню — `menuParts(activeRole(getUser()))[0]`; `#help-show-<key>` вызывает `startMemo(key)`. Вид — макет `mockups/1-help.png`, вся строка вопроса нажимается, без вводных абзацев.
- [ ] **Step 5: кнопка «?»** в `topbar` (`shell.js`) перед выбором языка, только если `helpFor(permissions(), menuParts(role)[0])` не пуст; на экране `help` — `aria-current="page"`. `PAGE_KEYS.help = 'help.title'`.
- [ ] **Step 6: `site/js/helpMemo.js`.** Вид — макет `mockups/2b-pamyatka.png`: сделанные шаги зачёркнуты, текущий жирный. Экран пары (`document.getElementById('app').dataset.view === 'lesson'`: имя экрана стоит на `<main id="app">`, его ставит `site/js/main.js`) — `stopMemo()`. Карточка добавляется в `document.body` (не в `#page`), при открытом окне — в последний `dialog[open]`; если её вынесло из документа вместе с окном — возвращается в `body`. Один `sync()`: `findHelp` по запомненному ключу и правам текущего человека (нет — `stopMemo()`), `settle`, перерисовка карточки только при смене вопроса, шага или языка, поиск цели, обводка, прокрутка к цели один раз на шаг, `help-memo--left` при пересечении с целью. `sync` идемпотентен: повторный вызов без изменений ничего в DOM не трогает — этим и гасится наблюдатель (`MutationObserver` на `document.body`: `childList`, `subtree`, атрибут `open`; плюс `hashchange`; вызов через `requestAnimationFrame`). Нажатие на цель текущего или любого следующего шага — ближайшего по порядку, чья цель (`target`) содержит нажатый элемент (слушатель на `document`, фаза перехвата, действие не отменяется), — этот шаг сделан: `nextStep` от него, после последнего — `stopMemo()`. Так человек, который пропустил шаг, и шаг без цели не застревают. Нажатие на шаг в карточке — он текущий и, если у него есть `href`, переход на него; шаг «только адрес», чей экран уже открыт, `settle` тут же считает сделанным, и текущим становится следующий — так задумано (`settle` вызывается в каждом `sync`). Узкий экран (`max-width: 36rem`): одна строка, нажатие раскрывает (`is-open`).
- [ ] **Step 7: `main.js`:** экран `help` в `VIEWS`, `initMemo()` при старте, `stopMemo()` в `logout()` и в обработчике конца сессии.
- [ ] **Step 8:** три вопроса в `HELP`, строки во всех трёх словарях; `node --test tests/siteHelp.test.js tests/router.test.js tests/i18n.test.js` — зелёные; `npm test` — 0 падений; `npm run build:gas` — собран.
- [ ] **Step 9: стенд** (`npm run dev:reset`, вход `dean`, затем `teacher1`; скриншоты в `.superpowers/sdd/plan-pomoshch/task-1-shots/`, скрипт проб — в `.superpowers/sdd/plan-pomoshch/walk/`): `01-help-1366-dark`, `02-help-1366-light`, `03-memo-students` (шаг 2, `#dir-add` обведена), `04-memo-over-dialog`, `05-memo-390`, `06-help-teacher`. Пробы с числом в отчёте: **окно** — после нажатия «Добавить студента» `#help-memo` внутри `dialog[open]`, шаг 3 текущий, после закрытия окна — в `body`; **покой** — свой `MutationObserver` на `body` за 2 с без действий насчитал 0 мутаций; **другой вход** — выйти, войти `teacher1` в той же вкладке: `#help-memo` нет, `sessionStorage['journal.help']` пуст; **загрузка** — переход на `#/dir/students` обновлением страницы: обводка появляется после загрузки списка, в консоли нет ошибок; **не закрывает** — на шаге с кнопкой сохранения прямоугольники цели и карточки не пересекаются; **пропуск** — на шаге 3 (обведено поле ФИО), не трогая поле, нажать `#dir-save`: памятка закрывается, `sessionStorage['journal.help']` пуст; **обновление** — F5 на шаге 2 оставляет памятку на шаге 2; **язык** — переключение на «КЫ» меняет тексты карточки; **пара и печать** — `dev:lesson`, `teacher1`: после «Начать пару» `#help-memo` нет; при `emulateMedia print` на ведомости `#help-memo`, `#help-open` и надпись у цели не видны.
- [ ] **Step 10: commit** — `feat: help - the page of questions, the memo that stays beside the work, three questions`

### Task 2: вопросы деканата и администратора

**Files:** Modify: `site/js/help.js`, `site/js/i18n/ru.js`, `ky.js`, `en.js`, `tests/siteHelp.test.js`; экраны из `site/js/views/` — только чтобы дать `id` кнопке, у которой его нет.

**Interfaces — Consumes:** запись `HELP` и ключи словаря из задачи 1; пробы и скрипт из `.superpowers/sdd/plan-pomoshch/walk/`.

Добавить (ключ — тема — право — первый экран): `groupAdd` — `start` — `dir.save:groups` — `#/dir/groups`; `studentsImport` — `people` — `import.apply:students` — `#/import`; `staffAdd` — `people` — `dir.save:staff` — `#/dir/staff`; `password` — `people` — `dir.resetPassword:students` — `#/dir/students`; `subjectAdd` — `schedule` — `subjects.add` — `#/subjects`; `template` — `schedule` — `dir.save:weekTemplate` — `#/template`; `pairChange` — `schedule` — `schedule.changePair` — `#/schedule`; `responsible` — `syllabus` — `syllabus.assign` — `#/documents/syllabi/development`; `syllabusApprove` — `syllabus` — `syllabus.approve` — `#/documents/syllabi/review`; `officeMarks` — `journal` — `journal.savePair` — `#/dir/groups`; `officeClose` — `journal` — `ledger.closeFinal` — `#/ledger`. Все — `part: 'office'`. Названия вопросов — таблица в `design.md`.

- [ ] **Step 1:** в тест «права» добавить: у `admin` в `'office'` 13 вопросов, у `dean` — 12 (нет `staffAdd`). Запустить — красный.
- [ ] **Step 2:** для каждого вопроса пройти экран на стенде и записать 2–6 шагов: что человек нажимает на самом деле, одно предложение на шаг, имена кнопок — через `names`. Цель — `#id`; у строки списка или кнопки без `id` — добавить `id` или `'data-help'` в экран, ничего больше в нём не меняя.
- [ ] **Step 3:** `node --test tests/siteHelp.test.js tests/i18n.test.js`, `npm test`, `npm run build:gas` — зелёные.
- [ ] **Step 4: проход по стенду** скриптом из `walk/` (вход `admin`): для каждого из 13 вопросов — `#help-q-<key>`, `#help-show-<key>`, затем по шагам: есть цель — дождаться `.help-target` (до 3 с) и нажать; нет — нажать следующий шаг в карточке. В отчёте таблица «вопрос — шаг — цель найдена»; шаг, до которого нельзя дойти на данных стенда, назвать с причиной. Скриншоты трёх вопросов в `task-2-shots/`: `template`, `responsible`, `officeClose`.
- [ ] **Step 5: commit** — `feat: help - the questions of the dean's office and the administrator`

### Task 3: вопросы преподавателя

**Files:** как в задаче 2.

Добавить (`part: 'subjects'`): `marks` — `lesson` — `journal.savePair` — `#/journal`; `taskAdd` — `tasks` — `work.save` — `#/tasks`; `taskGrade` — `tasks` — `work.grade` — `#/tasks`; `syllabusFill` — `syllabus` — `syllabus.saveSection` — `#/my-subjects` (решение координатора 23.12 при сборке: на карточке дисциплины из «В разработке» у ответственного нет кнопки начать силлабус, путь идёт через «Мои предметы»); `exam` — `results` — `ledger.saveExam` — `#/ledger`; `close` — `results` — `ledger.closeUnit` — `#/ledger`; `request` — `results` — `request.create` — `#/requests`.

- [ ] **Step 1:** в тест «права» добавить: у `teacher` в `'subjects'` 8 вопросов, в `'office'` — ровно `officeMarks` и `officeClose` (права `journal.savePair` и `ledger.closeFinal` у преподавателя есть; часть `office` его роль не показывает); всего в `HELP` 21 запись. Запустить — красный.
- [ ] **Step 2–3:** как шаги 2–3 задачи 2. Для `lessonStart` и `marks` стенд — `npm run dev:lesson` (пара на текущее время).
- [ ] **Step 4: проход по стенду** (вход `teacher1`), как в задаче 2; скриншоты `lessonStart`, `syllabusFill`, `close` при ширине 1366 и `marks` при 390 в `task-3-shots/`.
- [ ] **Step 5: commit** — `feat: help - the questions of the teacher`

### Task 4: общая проверка и приёмка

- [ ] Проверяющий (opus) с пробами против настоящего кода: повторить проход всех 21 вопроса (`admin`, `dean`, `teacher1`); пять пунктов Review Focus; кому что видно (`admin` 13, `dean` 12, `teacher` 8, проректор и студент — без «?», `#/help` открывает главную; сотрудник с двумя ролями видит вопросы роли в переключателе; «проректор + преподаватель» в роли проректора видит «?» с двумя вопросами `officeMarks` и `officeClose` — пройти оба его входом и убедиться, что шаги выполнимы для его предмета, иначе находка); прежние адреса и меню не изменились; тексты шагов на кыргызском и английском называют кнопки так же, как сами кнопки; светлая тема и ширина 390.
- [ ] Находки — одной волной тому же агенту «Экраны», короткая повторная проверка только правок.
- [ ] Показ владельцу: `journal-dev-reset`, вход `dean`, список «что посмотреть» и скриншоты; затем вход `teacher1`.
- [ ] Записи: `aidlc-docs/aidlc-state.md`, правило в `CLAUDE.md`, копия журнала хода в `aidlc-docs/construction/pomoshch/sdd/ledger-snapshot.md`. Выкладка на тестовый — только по прямой просьбе владельца; откат — прежний коммит сайта (`git revert`), сервер и база не затронуты.
