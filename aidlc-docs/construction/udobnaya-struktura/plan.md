# Доработка «Удобная структура сайта», блок 1: план сборки

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** журнал открывается делом, а не плитками: у админа и деканата — «С чего начать» (9 шагов с галочками по данным) и «Дела на сегодня», у преподавателя — «Сегодня»; меню деканата из 6 пунктов (Главная · Группы · Люди · Расписание · Документы | Настройка), меню преподавателя из 4; карточка группы с вкладками Обзор · Журнал · Ведомость · Расписание · Студенты · Повторы. Права, расчёты и база не меняются.

**Architecture:** путь 1 дизайна — обёртка над готовыми экранами. Сервер получает два запроса **только для чтения**: `home.office` (главная админа, деканата, проректора) и `home.teacher` (главная преподавателя); каждая главная делает **один** такой запрос. Числа в них считаются **теми же функциями**, что экраны, куда ведут строки: `requestQueue`, `documentsBoard`, `workOverview`, «не заполнено» карточки сотрудника (выносится в общий `backend/unfilledData.js`). Чтобы каждая таблица читалась один раз, эти функции получают обёртку хранилища `readOnce(store)`. Правила без хранилища (шаги «С чего начать», метка пары) — в `core/home.js`. Сайт: чистые помощники `site/js/home.js` и `site/js/sections.js` (без DOM, с тестами), новое меню в `shell.js`, полоска вкладок раздела и группы рисуется оболочкой над экраном, новый экран «Мои предметы».

**Tech Stack:** Node 24, ES-модули, `node --test`, сайт без сборки; новых зависимостей нет.

**Spec:** `aidlc-docs/construction/udobnaya-struktura/design.md` (согласован владельцем 01.12.2026, с «Уточнениями» координатора), основа — `idea.md`, макеты `mockups/m1–m4.png` рядом. Поле поиска на макетах **не делается** (шаг 6, вне блока). Общие правила — `CLAUDE.md`.

**Исходное состояние:** `HEAD 1232562`; число тестов `npm test` записывает сверка плана. Тестовый журнал стёрт до администратора (сервер `dd56963`), владелец заполняет его руками — поэтому «С чего начать» идёт первым блоком.

**Сверка плана.** До задачи 1 — opus: имена, поля ответов, ключи словарей, сломанные прежние тесты — против готового кода; находки правит отдельный агент в этом файле.

**Порядок.** Задачи 1 → 8 строго по одной; после каждой `npm test` зелёное и `npm run build:gas` собирается. Задачи 1–3 без остановки; после задачи 3 — итоги в `aidlc-state.md` и журнал хода, новый чат координатора (правило 6б). Задача 4 — **блок владельца 1** (главная деканата), остановка. Задачи 5–6 — **блок 2** (меню и карточка группы), остановка после 6. Задача 7 — **блок 3** (преподаватель), остановка. Потом задача 8.

| № | Кто | Задача | Проверка ИИ |
| --- | --- | --- | --- |
| 1 | Л | `core/home.js` (шаги «С чего начать», метка пары); права `home.office`, `home.teacher` | облегчённая |
| 2 | С | `readOnce`, общий счёт «не заполнено», `home.office`; стенд `dev:empty` | **строгая** (права, ФИО студентов в заявках) |
| 3 | С | `home.teacher` | **строгая** (права: только своё) |
| 4 | Э | Главная админа, деканата, проректора — **блок 1, остановка** | облегчённая |
| 5 | Э | Меню из 6 пунктов, вкладки разделов, подсветка, проверка «никто не потерял экран» | **строгая** (доступ к экранам) |
| 6 | Э | Вкладки карточки группы — **блок 2, остановка** | облегчённая |
| 7 | Э | «Сегодня» и «Мои предметы» преподавателя, его меню из 4 — **блок 3, остановка** | **строгая** (доступ к экранам) |
| 8 | — | Общая проверка (opus), одна волна исправлений, выкладка на тестовый только по просьбе | — |

Модели: «Логика», «Сервер», «Экраны», проверяющий задач — sonnet; сверка плана и общая проверка — opus. Отчёт проверяющего — не длиннее 15 строк.

## Global Constraints

Памятки (`implementer-contract.md`, `reviewer-contract.md`, `rereview-contract.md`) копируются из `.superpowers/sdd/plan-spravochniki-2/` в `.superpowers/sdd/plan-udobnaya-struktura/` с этим разделом вместо прежнего. Журнал хода — `.superpowers/sdd/plan-udobnaya-struktura/progress.md`, копия — `aidlc-docs/construction/udobnaya-struktura/sdd/ledger-snapshot.md`.

- **Права не меняются.** Новые только `home.office` (admin, dean, prorector) и `home.teacher` (teacher); ни одно прежнее право не добавляется и не убирается. Строка главной видна тому, у кого есть право на экран, куда она ведёт (`can(user.roles, …)` на сервере, `permissions` на сайте).
- **Ничего не пишется.** `home.office` и `home.teacher` не вызывают `settleLessons`, `readSettledRows`, `readLedgerRows`, не пишут ни в одну таблицу; каждая таблица читается не больше одного раза за запрос (`store.list`), `store.get` — только токен.
- **Числа — функциями экранов, новых формул нет:** заявки — `requestQueue`; силлабусы — строки `documentsBoard`, «просрочен» — `overdue()` из `site/js/documents.js` (та же, что красит дату в «Документах»); «не заполнено» — `unfilledOf` (та же, что `dir.person` сотрудника); работы на проверку — `toCheck` из `workOverview`.
- **Прежние ответы не меняются**: все прежние запросы — те же байт в байт; `dir.person` сотрудника после выноса «не заполнено» — тот же (прежние `tests/dirStaffApi.test.js` без правок).
- **Старые адреса работают**: все прежние проверки `tests/router.test.js` остаются зелёными без правок; новые адреса только добавляются.
- Студент не меняется: его рамка, главная и маршруты те же.
- `core/` и `backend/` без зависимостей из npm; обработчики синхронные; `handleRequest` никогда не бросает; ошибки — `AppError`. Сборка Apps Script чистая (`tests/gasBundle.test.js`), `npm run build:gas` собирается.
- Время — только `platform.now()`; «сегодня» и «сейчас» — `localDate` / `localTime`; сайт берёт `today` и `time` из ответа.
- Любая фраза — через `site/js/i18n/{ru,ky,en}.js` с одинаковыми ключами (кыргызские — на вычитку), слова с числом — `tCount` с формами `one`, `few`, `many`, `other`; готовые ключи переиспользуются, прежние не удаляются.
- Данные с сервера — только текстом (`textContent`, помощники `site/js/ui.js`), никогда `innerHTML`. Цвета — hex или rgb из переменных `site/css/app.css`; обе темы; окно 1366 px без прокрутки вбок; телефон сотрудника (меню-ящик) не ломается.
- **Лаконично** (26.11.2026): без поясняющих абзацев, вся строка нажимается, нулевые строки не показываются.
- Настоящих людей нет ни в тестах, ни в отчётах, ни на скриншотах. `dev/data/real.json`, рабочий сервер (5373), `D:\Журнал колледжа — сервер`, `D:\Журнал колледжа — данные`, `C:\JournalBackups` агенты не открывают.
- Стенд — только 5273, свой; стенд координатора перед экранными задачами остановлен. Браузер — только headless Chrome с временным профилем и `--disable-sync --disable-extensions`, не Edge. Процессы останавливаются **только по своему PID**.
- Коммиты на английском, только свои файлы по имени (не `git add -A`), `git status` после — чистый. `git push` и выкладка — только по прямой просьбе владельца.

## Review Focus

1. **Чужие роли.** `home.office` студентом и преподавателем — `forbidden`, `home.teacher` студентом, деканатом без роли преподавателя и проректором — `forbidden`; без токена — `unauthorized`; сотрудник `dean,teacher` получает оба. Мусор в `data` (`table: '__proto__'`, массив, число) ответ не меняет. Ни одного `internal`. Тесты — задачи 2, 3.
2. **Ничего не пишется и читается по разу**, в том числе пока идёт пара с закончившимся окном отметки (журнал её досчитал бы): снимок таблиц до и после одинаков, `spy.writes` пуст, каждое значение `spy.lists` — 1. Тесты — задачи 2, 3.
3. **Те же числа, что экран строки:** заявки = `request.queue` того же человека (деканат и проректор — каждый свою очередь); «не заполнено» каждого преподавателя = плитка его `dir.person`; работы на проверку = `work.overview`; силлабусы = строки `docs.syllabi`; пары = пары `schedule.list` сегодняшнего дня без отменённых. Тесты — задачи 2, 3; на сайте (`overdue`) — задача 4.
4. **Пустой журнал не ломается:** только администратор, без групп, пар, предметов — `home.office` `ok`, все 9 шагов не сделаны, списки пустые; преподаватель без предметов — `home.teacher` `ok` с пустыми частями. Тесты — задачи 1, 2, 3.
5. **Никто не потерял экран и старые адреса:** для admin, dean, prorector, teacher и `dean,teacher` в каждой роли каждый прежний пункт меню открывается из нового меню, вкладки раздела или вкладки группы; каждый пункт и вкладка нового меню ведут на открывающийся экран; полоска группы не появляется у преподавателя на `#/journal/group/<id>`. Тесты — задачи 5, 7.
6. **Чужие данные:** в ответах нет `passwordHash`, `mustChangePassword`, `lang`, `login`; ФИО студентов (заявки) — только у того, у кого `request.queue`; в `home.teacher` нет чужих пар, юнитов и силлабусов. Тесты — задачи 2, 3.

## Чего в блоке нет

Поиска (поле на макетах не делается), прохода по экранам изнутри, изменений у студента, новых таблиц и настроек, кнопки «Скрыть» у «С чего начать», «Загрузить из Excel» в каждом списке (остаётся вкладкой «Настройки»).

## Решения плана

Дизайн решил главное; ниже — то, что он оставил плану или не уточнил. У каждого — вариант по умолчанию; владелец может поправить на приёмке (простыми словами — `owner-summary.md`). Координатор переносит их в таблицу решений `aidlc-state.md` (задача 8).

| № | Решение (по умолчанию) | Почему |
| --- | --- | --- |
| 1 | **Два запроса главной**: `home.office` и `home.teacher`; каждая главная делает один из них (по роли меню). Остальные блоки главной, которые уже есть (объявления, «Пары сегодня» преподавателя с «Начать пару» и обновлением раз в минуту, строка зачётной недели, «Мои повторники»), остаются своими прежними запросами | дизайн: «один запрос главной по роли»; права на `table`-параметр не изобретаются |
| 2 | **Главная — по роли, выбранной в переключателе; строки внутри — по правам.** Проректор видит «Заявки ждут решения», если у него есть очередь; сотрудник `dean,teacher` в роли «Деканат» видит главную деканата, в роли «Преподаватель» — «Сегодня» | «Уточнения» 1 |
| 3 | **Шаг сделан:** 1 Настройки — заданы обе даты семестра; 2 Аудитории, 3 Группы, 6 Дисциплины, 7 Предметы, 9 Шаблон — есть хоть одна запись; 4 Сотрудники — есть хоть один **активный сотрудник с ролью «преподаватель»** (администратор есть всегда, поэтому «хоть одна запись» сделала бы шаг сразу); 5 Студенты — хоть один активный; 8 Ответственные — у **каждой** дисциплины, у которой есть предметы, назначен ответственный и нет ожидания выбора силлабуса, и такая дисциплина есть хоть одна | дизайн оставил плану; поправка к шагу 4 |
| 4 | **Кнопка шага — только у того, кто может его сделать**: 1 `settings.save`, 2–6 `dir.save` своего справочника, 7 `subjects.add`, 8 `syllabus.assign`, 9 `dir.save:weekTemplate`. Деканат не добавляет сотрудников (это право только администратора) — у него шаг 4 без кнопки, с галочкой по данным | дизайн: «у кого нет права на экран шага — без кнопки» |
| 5 | Кнопка у первого несделанного шага — «Добавить» (2–7), «Заполнить» (1, 9), «Назначить» (8); у остальных несделанных — «Открыть». Сводка сделанного: даты и половина года, «12 аудиторий», «3 группы», «5 преподавателей», «66 студентов», «4 дисциплины», «12 предметов», «назначены 4 из 4», «14 пар в неделю» | макет 1 |
| 6 | **Пока «С чего начать» не закрыт**, справа надпись «Появятся, когда журнал заполнен…» — только если все строки дел нулевые; если дело уже есть (например, заявка), строки показываются: ничего не прячется | анти-цель 1 |
| 7 | **«Силлабус просрочен»** — разработка, срок которой прошёл, плюс рассмотрение, срок которого прошёл (`overdue()` «Документов»); строка открывает вкладку «В разработке» (или «На утверждении», если просрочено только рассмотрение). «На утверждении» — все версии вкладки «На утверждении» | «Уточнения» 5 |
| 8 | **«Преподаватели: не заполнено»** — число = сколько преподавателей; нажатие раскрывает строку на месте: «Фамилия И. — 5 пар, 1 юнит», каждое имя ведёт в карточку сотрудника (там та же цифра). Строка есть только у того, кто открывает карточки сотрудников | дизайн не сказал, какой «свой список» у этой строки |
| 9 | **Метки пар сегодня:** «проведена» (`closed`), «идёт» (`running`), «не начата» (звонок прошёл, пару не начали), «впереди», «не проведена» (деканат отметил «Не проведена»); отменённые не показываются; строка ведёт в журнал предмета. Главная пары не досчитывает: закончившаяся пара с QR может ещё несколько минут быть «идёт» | макет 2; ничего не пишется |
| 10 | **Преподаватель, «Мой силлабус»** — только дисциплины, где он ответственный и силлабус в разработке (вкладка «В разработке»); большое число — дней до срока, после срока — красное «срок вышел»; строка ведёт в карточку дисциплины в «Документах» | макет 4 |
| 11 | **Меню деканата и админа:** Главная · Группы · Люди · Расписание · Документы, под чертой Настройка. **Вкладки:** Люди — Студенты, Сотрудники; Документы — Силлабусы, Заявки, Ведомости, Повторный курс, Задания, Гос. экзамены, Объявления, Журнал изменений; Настройка — Настройки семестра, Шаблон недели, Дисциплины, Аудитории, Предметы, Импорт из Excel. Вкладки без права не показываются; пункт без единой вкладки не показывается. Общий список «Журналы» всех групп в меню больше не стоит — журналы открываются вкладкой группы (адрес `#/journal` работает) | дизайн, «Уточнения» 2; слова вкладок — прежние названия экранов |
| 12 | **Меню преподавателя:** Сегодня · Мои предметы · Расписание · Документы (Силлабусы, Заявки, Мои повторники, Гос. экзамены, Объявления). На «Моих предметах» вкладки Предметы · Журналы · Задания · Ведомости — прежние списки `#/journal`, `#/tasks`, `#/ledger`; у каждого предмета кнопки Журнал, Задания, Ведомость, Силлабус | «Уточнения» 4 |
| 13 | **Подсветка меню:** экраны одного предмета и группы (журнал, ведомость предмета, журнал изменений предмета, всё с `/group/<id>`, карточка группы) — «Группы»; списки без группы (`#/ledger`, `#/repeats`, `#/tasks`) и карточки документов (повтор, задание, гос. экзамен, силлабус) — «Документы»; Студенты, Сотрудники и их карточки — «Люди»; настроечные экраны и карточки аудитории и дисциплины — «Настройка». У преподавателя журнал, задания, ведомость, силлабус — «Мои предметы» | «Уточнения» 6; `#/ledger/<предмет>` — «Группы», как в дизайне, хотя список ведомостей — в «Документах» |
| 14 | **Внутри вкладки группы** экран не рисует свою строку заголовка и выбор группы (кнопки экрана остаются): заголовок «Группа 01-1 · 22 студента» один, над вкладками. Ведомость и Повторы группы — прежние списки с отбором по названию группы (на сайте, сервер не нужен) | макет 3, «Уточнения» 3 |
| 15 | Название и число студентов группы над вкладками берутся из `dir.card` один раз за сессию (Обзор обновляет их при каждом открытии) — после добавления студента число может отставать, пока не открыт Обзор | без нового запроса |
| 16 | **Стенд `npm run dev:empty`** — пустой журнал (только `admin`) для показа «С чего начать»; каждый запуск начинается с пустого файла `dev/data/empty.json` | показать блок 1 владельцу на стенде |
| 17 | **Старый сервер с новым сайтом** (минуты выкладки или откат сервера): без прав `home.*` главная показывает пункты нового меню плитками; меню и вкладки работают (все их экраны — прежние) | раздел «Откат» |

## Скорость

`home.office` читает через `readOnce` около 25 листов по одному разу и считает «не заполнено» по всем предметам текущей половины (как карточки всех преподавателей сразу). На стенде (`dev:reset`) — быстрее 1 секунды (тест задачи 2), `home.teacher` — тоже. Для запасного Google достаточно, что каждый лист читается один раз и `npm run build:gas` собирается.

## Откат

База не меняется: ни таблиц, ни колонок, ни строк «Настроек»; новые запросы только читают.

- **Прежний сервер, новый сайт:** в `auth.me` нет `home.office` / `home.teacher` — главная показывает плитки пунктов меню (решение 17); со старой сессией запрос отвечает `bad_request` — одна строка «Дела сейчас недоступны.» и те же плитки. Меню, вкладки, «Мои предметы» (данные из прежнего `teacher.mySubjects`) работают. Требование задач 4 и 7.
- **Новый сервер, прежний сайт:** прежний сайт новых запросов не зовёт; всё как раньше.
- **Откат целиком** — обычный порядок `CLAUDE.md` на прежние коммиты сервера и сайта (`git revert`, не `push --force`); копия базы для отката не нужна, `serve:backup` перед выкладкой — как всегда.

## Файлы

```
core/home.js                     шаги «С чего начать», метка пары сегодня                                 новый
core/permissions.js              + home.office, home.teacher
backend/readOnce.js              обёртка хранилища: каждый лист один раз, запись запрещена                новый
backend/unfilledData.js          «не заполнено»: одного преподавателя и всех сразу (вынесено из dirStaff)  новый
backend/homeData.js              ответы home.office и home.teacher                                         новый
backend/handlers/home.js         два действия                                                              новый
backend/api.js  backend/dirStaff.js
dev/server.js  dev/seed.js(без правок, если seedAdmin подходит)  .claude/launch.json  package.json
site/js/home.js                  помощники главной без DOM                                                 новый
site/js/sections.js              вкладки разделов и группы, подсветка меню, путь вверху                    новый
site/js/groupHead.js             название и число студентов группы над вкладками                           новый
site/js/views/mySubjects.js      «Мои предметы» преподавателя                                              новый
site/js/views/home.js  shell.js  router.js  main.js  ui.js(pageHeader hideTitle)
site/js/views/dirCard.js  journalList.js  ledgerList.js  schedule.js  directory.js  repeats.js
site/js/i18n/{ru,ky,en}.js  site/css/app.css  site/css/screens.css
tests/home.test.js  homeOfficeApi.test.js  homeTeacherApi.test.js  siteHome.test.js  siteSections.test.js   новые
tests/permissions.test.js  router.test.js  devServer.test.js  ui.test.js (названо в задачах)
```

Кто делает: **Л** — `journal-logic`, **С** — `journal-server`, **Э** — `journal-screens`. Общие файлы правит только задача, которая сейчас в работе.

---

### Task 1 (Л): правила главной и права

**Files:** Create `core/home.js`, `tests/home.test.js`. Modify `core/permissions.js`, `tests/permissions.test.js`. **Проверка — облегчённая.**

**Interfaces — Consumes:** `mainLine`, `waitingHalves` (`core/disciplineSyllabus.js`); `roleList` (`core/progress.js`).

**Produces** (`core/home.js`):

```js
export const SETUP_STEPS = ['settings', 'rooms', 'groups', 'staff', 'students', 'disciplines', 'subjects', 'responsible', 'template'];
export function setupSteps({ settings, rooms, groups, staff, students, disciplines, subjects, syllabusLines, weekTemplate });
// settings — readSettings(...); остальное — строки листов. -> 9 объектов по SETUP_STEPS:
// { key: 'settings', done: start !== '' && end !== '', start: settings.semesterStart, end: settings.semesterEnd, semester: settings.semester }
// rooms, groups, disciplines, subjects: { key, done: n > 0, n: длина }; template: n — длина weekTemplate
// staff: n — active === true и roleList(roles) содержит 'teacher'; students: n — active === true
// responsible: of — дисциплины, у которых есть предмет; n — из них те, где waitingHalves(lines, id) пуст и mainLine(lines, id)?.responsibleId — непустая строка;
//              { key, done: of > 0 && n === of, n, of }
export function setupOf(steps);       // все done -> null; иначе { done: число сделанных, steps }
export function pairPhase(pair, time); // 'cancelled' -> null; 'closed' -> 'done'; 'running' -> 'running'; 'missed' -> 'missed';
                                       // 'planned': time < pair.startTime ? 'ahead' : 'late'
```

Права (`core/permissions.js`): `'home.office': { admin: true, dean: true, prorector: true }`, `'home.teacher': { teacher: true }`.

- [ ] **Step 1: тесты** (`tests/home.test.js`):

```js
const empty = { settings: readSettings([]), rooms: [], groups: [], staff: [{ roles: 'admin', active: true }], students: [], disciplines: [], subjects: [], syllabusLines: [], weekTemplate: [] };
const steps = setupSteps(empty);
assert.deepEqual(steps.map((s) => s.key), SETUP_STEPS);
assert.deepEqual(steps.map((s) => s.done), Array(9).fill(false));       // админ не делает шаг «Сотрудники»
assert.deepEqual(steps.find((s) => s.key === 'responsible'), { key: 'responsible', done: false, n: 0, of: 0 });
assert.equal(setupOf(steps).done, 0);
const full = { settings: { ...readSettings([]), semesterStart: '2026-09-01', semesterEnd: '2026-12-20' },
  rooms: [{ id: 'r1' }], groups: [{ id: 'g1' }], staff: [{ roles: 'admin', active: true }, { roles: 'dean, teacher', active: true }, { roles: 'teacher', active: false }],
  students: [{ active: true }, { active: false }], disciplines: [{ id: 'd1' }, { id: 'd2' }], subjects: [{ id: 's1', disciplineId: 'd1' }],
  syllabusLines: [{ id: 'l1', kind: 'main', disciplineId: 'd1', responsibleId: 'st2', createdAt: '2026-09-01 10:00:00' }], weekTemplate: [{ id: 'w1' }] };
assert.equal(setupOf(setupSteps(full)), null);                          // d2 без предметов не мешает шагу 8
assert.deepEqual(setupSteps(full).find((s) => s.key === 'staff'), { key: 'staff', done: true, n: 1 });
assert.deepEqual(setupSteps(full).find((s) => s.key === 'settings'), { key: 'settings', done: true, start: '2026-09-01', end: '2026-12-20', semester: 1 });
const noResp = { ...full, syllabusLines: [{ ...full.syllabusLines[0], responsibleId: '' }] };
assert.deepEqual(setupSteps(noResp).find((s) => s.key === 'responsible'), { key: 'responsible', done: false, n: 0, of: 1 });
assert.equal(setupOf(setupSteps(noResp)).done, 8);
const P = (status, startTime = '09:40') => ({ status, startTime });
assert.deepEqual(['cancelled', 'closed', 'running', 'missed'].map((s) => pairPhase(P(s), '10:00')), [null, 'done', 'running', 'missed']);
assert.deepEqual([pairPhase(P('planned'), '09:39'), pairPhase(P('planned'), '09:40'), pairPhase(P('planned'), '23:00')], ['ahead', 'late', 'late']);
```

Ещё один случай ожидания выбора (строка `own` двух преподавателей одной половины, `waitingHalves` не пуст) — шаг 8 не сделан, даже если у `main` есть ответственный.

`tests/permissions.test.js`: новый `test` — `can([admin|dean|prorector], 'home.office')` `true`, `can(['teacher'|'student'], 'home.office')` `false`; `can(['teacher'], 'home.teacher')` `true`, `can([admin|dean|prorector|student], 'home.teacher')` `false`. **Прежний тест правится одной строкой:** `deepEqual(listPermissions(['teacher']), …)` (строки 106–114) — в список добавляется `'home.teacher'`; список студента не меняется. Других правок прежних тестов нет.

- [ ] **Step 2:** `node --test tests/home.test.js tests/permissions.test.js` падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: rules of the home screen - the nine first steps of an empty journal and the phase of a pair today; rights of home.office and home.teacher`.

---

### Task 2 (С): `readOnce`, общий счёт «не заполнено», `home.office`, стенд `dev:empty`

**Files:** Create `backend/readOnce.js`, `backend/unfilledData.js`, `backend/homeData.js`, `backend/handlers/home.js`, `tests/homeOfficeApi.test.js`. Modify `backend/dirStaff.js` (вынос без изменения ответа), `backend/api.js` (`registerHandlers(homeHandlers)`), `dev/server.js`, `package.json` (`"dev:empty": "node dev/server.js --empty"`), `.claude/launch.json` (`journal-dev-empty`), `tests/devServer.test.js` (только новые проверки). **Проверка — строгая** (Review Focus 1–4, 6).

**Interfaces — Consumes:** задача 1; `requestQueue` (`backend/requestData.js`); `documentsBoard` (`backend/documentsData.js`); `readSettings`; `readScheme`; `halfOf`, `readSheets`, `subjectProgress` (`backend/progressData.js`); `pairUnitClosed` (`backend/journalData.js`); `unfilledPair`, `unitGap` (`core/progress.js`); `can` (`core/permissions.js`); `compareNames`.

**Produces:**

```js
// backend/readOnce.js
export function readOnce(store);
// -> { list(name): каждый лист читается из store один раз, отдаётся копия массива ([...rows]); get: store.get;
//      insert, insertMany, update, updateMany, remove и прочие методы записи — throw new Error('read-only') }
// backend/unfilledData.js — то, что сейчас считает staffCard, без изменения чисел и полей
export const UNFILLED_SHEETS;   // прежний TEACHER_SHEETS из dirStaff.js
export function unfilledOf(rows, platform, user, teacherId, { today, time, settings, scheme });
// -> { pairs: [ строки как teacher.unfilledPairs dir.person ], units: [ строки как teacher.unfilledUnits ] }, тот же порядок
export function unfilledCounts(rows, platform, user, clock);
// -> [{ staffId, pairs: число, units: число }] для каждого сотрудника, у которого в `roleList(roles)` есть `teacher` (как в `staffCard`), с pairs + units > 0; subjectProgress — по разу на предмет
// backend/homeData.js
export function homeOffice(store, platform, user);   // store оборачивается readOnce внутри
// backend/handlers/home.js
export const homeHandlers = { 'home.office': (data, ctx, user) => homeOffice(ctx.store, ctx.platform, user), 'home.teacher': … /* задача 3 */ };
```

`staffCard` берёт `unfilledPairs`, `unfilledUnits` и `unfilled` из `unfilledOf` — ответ `dir.person` тот же.

**Ответ `home.office`** (ровно эти ключи; часть без права — `null`):

```js
{ today, time,
  setup,     // can(roles, 'settings.save') ? setupOf(setupSteps(...)) : null
  requests,  // can(roles, 'request.queue') ? { waiting /* requestQueue(...).waiting */, first: [{ kind, studentName }] /* первые 2 открытые заявки очереди, которые человек решает (can.decide), в порядке очереди */ } : null
  syllabi,   // can(roles, 'docs.syllabi') ? { development: [{ disciplineId, disciplineName, dueDate }] /* строки development documentsBoard с dueDate !== '' */,
             //                                review: [{ disciplineId, disciplineName, reviewDue }] /* все строки review */ } : null
  unfilled,  // can(roles, 'dir.person', 'staff') ? [{ staffId, fullName, pairs, units }] — unfilledCounts, по убыванию pairs + units, затем compareNames(fullName) : null
  pairs }    // can(roles, 'schedule.list') ? [{ id, subjectId, startTime, groupName, subjectName, phase }] — пары с date === today, phase = pairPhase(p, time), null не попадают; по slot, затем compareNames(groupName) : null
```

`clock` для «не заполнено» — `{ today, time, settings: readSettings, scheme: readScheme }`; `user` — сам спрашивающий (офис видит весь журнал).

**Стенд `dev:empty`:** `DATA_FILES.empty = 'dev/data/empty.json'`; `standArgs(['--empty'])` удаляет этот файл (и его папку файлов `empty-files`) и даёт `{ mode: 'empty', dataFile: DATA_FILES.empty }`; `--empty` с `--real` — `{ error: 'empty_refused' }`; свежий файл заполняется `seedAdmin` (только `admin`, пароль стенда); папка файлов — `empty-files` (не `real-files`). Режимы `demo`, `real`, `lesson-now` не меняются.

- [ ] **Step 1: тесты** (`tests/homeOfficeApi.test.js`, `setup()` из `tests/journalSetup.js`; там нет аудиторий и ответственных):

```js
const o = call('home.office', {}, t.admin).data;
assert.deepEqual(Object.keys(o).sort(), ['pairs', 'requests', 'setup', 'syllabi', 'time', 'today', 'unfilled']);
assert.deepEqual(o.setup.steps.map((x) => [x.key, x.done, x.n ?? null]), [['settings', true, null], ['rooms', false, 0], ['groups', true, 2],
  ['staff', true, 4], ['students', true, 4], ['disciplines', true, 2], ['subjects', true, 2], ['responsible', false, 1], ['template', true, 2]]);
// аудитория и ответственные у обеих дисциплин -> список исчезает
store.insert('rooms', { name: '101' });
for (const id of [s.ds1, s.ds2]) call('syllabus.assign', { disciplineId: id, teacherId: s.ids.teacher1, dueDate: '2026-09-20' }, t.dean);
assert.equal(call('home.office', {}, t.dean).data.setup, null);
assert.equal(call('home.office', {}, t.prorector).data.setup, null);   // у проректора нет settings.save — части нет вовсе
```

(Точные числа шагов сверка плана подтверждает пробой на `journalSetup.js`; если `applyLinesUpgrade` уже ставит ответственного — ожидание шага 8 правится в этом файле плана, не в коде.)

Ещё в этом файле:
- **Те же числа (Review Focus 3):** `s.request(...)` две заявки → `home.office` деканата `requests.waiting === call('request.queue', {}, t.dean).data.waiting`, у проректора — `=== request.queue` проректора; `first` — `{ kind, studentName }` первых двух из `request.queue.requests` с `can.decide`. Для каждого преподавателя `x` из `unfilled`: `x.pairs + x.units === call('dir.person', { table: 'staff', id: x.staffId }, t.dean).data.teacher.unfilled`, и каждый преподаватель с `teacher.unfilled > 0` есть в `unfilled` (`s.at('2026-09-30')`, юнит без оценок — `s.unitNumbers()` не вызывать). `syllabi.development` / `review` — те же `disciplineId` и даты, что строки `docs.syllabi` деканата (вкладки «В разработке» с датой и «На утверждении»). `pairs` в день `'2026-09-15'` — те же `id`, что пары этого дня `schedule.list` без `cancelled`; у пары до звонка `phase` `'ahead'`, после звонка без старта — `'late'`, после `s.running(...)` — `'running'`.
- **Права (Review Focus 1):** `t.a1`, `t.teacher1` → `forbidden`; без токена → `unauthorized`; `t.dean` (`dean,teacher`), `t.prorector`, `t.admin` → `ok`; `data` `{ table: '__proto__' }`, `{ table: ['x'] }`, `{ id: 5 }` — тот же ответ, что `{}`. Проректор: `setup === null`, `requests !== null`, `syllabi !== null`, `unfilled !== null`, `pairs !== null`.
- **Ничего не пишется (Review Focus 2):** `s.running(s.p0922, '2026-09-22 08:05:00')`, `s.at('2026-09-22', '09:00')`; снимок `s.snapshot()` и копии `store.list` всех листов `UNFILLED_SHEETS`, `requests`, `syllabusLines`, `disciplines`, `staff` до и после одинаковы; `s.spy.writes` — `{}`; каждое значение `s.spy.lists` — 1.
- **`readOnce`:** `readOnce(store).insert(...)` бросает; два `list('groups')` — один вызов `store.list`; правка возвращённого массива не меняет следующий `list`.
- **Чужие данные (Review Focus 6):** в `JSON.stringify(ответа)` нет `passwordHash`, `mustChangePassword`, `lang`, `login`.
- **Пустой журнал (Review Focus 4):** новый memory-store с одним `admin` (как `seedAdmin`) через `handleRequest` → `ok`, `setup.done === 0`, `requests.waiting === 0`, `syllabi` — пустые массивы, `unfilled` и `pairs` — `[]`.
- **Скорость:** на сиде стенда (`seed` из `dev/seed.js` с `{ progress: true }`) `home.office` админом — меньше 1000 мс.
- `tests/devServer.test.js` (новые проверки): `standArgs(['--empty'], tmp)` удаляет `dev/data/empty.json` в `tmp` и отвечает `{ mode: 'empty', dataFile: 'dev/data/empty.json' }`; `['--empty', '--real']` → `{ error: 'empty_refused' }`; `dev/data/real.json` в `tmp` не тронут ни одним вызовом.
- Прежние `tests/dirStaffApi.test.js` — без правок, зелёные.

- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: home.office - the first steps, requests, syllabi, unfilled and pairs of today in one read-only request; an empty stand`.

---

### Task 3 (С): `home.teacher`

**Files:** Modify `backend/homeData.js`, `backend/handlers/home.js`. Create `tests/homeTeacherApi.test.js`. **Проверка — строгая** (Review Focus 1–4, 6).

**Interfaces — Consumes:** задачи 1–2; `workOverview` (`backend/workData.js`); `documentsBoard`.

**Produces:** `export function homeTeacher(store, platform, user)`; ответ (ровно эти ключи):

```js
{ today, time,
  toCheck: [{ subjectId, name, groupName, toCheck }],   // строки workOverview с own === true и toCheck > 0, в порядке workOverview
  unfilled: { pairs, units },                           // unfilledOf(rows, platform, user, user.id, clock)
  syllabi: [{ disciplineId, disciplineName, dueDate, state }] }  // строки development documentsBoard с responsibleId === user.id
```

- [ ] **Step 1: тесты** (`tests/homeTeacherApi.test.js`):
- **Те же числа:** `s.task(...)` и две сданные работы `s.attempt(..., { status: 'submitted' })` по `sb1` → у `t.teacher1` `toCheck` — одна строка, `toCheck` = строка `sb1` из `work.overview` `t.teacher1`; у `t.teacher2` — `[]`. `s.at('2026-09-30')`: `unfilled.pairs` и `unfilled.units` `t.teacher1` deepEqual `teacher.unfilledPairs` и `teacher.unfilledUnits` из `call('dir.person', { table: 'staff', id: s.ids.teacher1 }, t.admin)`; то же для `t.teacher2`. `call('syllabus.assign', { disciplineId: s.ds2, teacherId: s.ids.teacher2, dueDate: '2026-09-20' }, t.dean)` → у `t.teacher2` `syllabi` `[{ disciplineId: s.ds2, disciplineName: 'Анатомия', dueDate: '2026-09-20', state }]` (`state` — как в строке `docs.syllabi`), у `t.teacher1` в `syllabi` нет `s.ds2`.
- **Только своё (Review Focus 6):** у `t.teacher1` в `JSON.stringify` нет `'Анатомия'` и `s.sb2`; `t.dean` (`dean,teacher`, предметов не ведёт) — `toCheck: []`, `unfilled: { pairs: [], units: [] }`, `syllabi` — только где он ответственный.
- **Права (Review Focus 1):** `t.a1`, `t.admin`, `t.prorector` → `forbidden`; без токена → `unauthorized`; ни одного `internal`.
- **Ничего не пишется и по разу (Review Focus 2):** как в задаче 2.
- **Пустое (Review Focus 4):** `t.teacher3` (без предметов) → `{ toCheck: [], unfilled: { pairs: [], units: [] }, syllabi: [] }` и `today`, `time`.

- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5:** коммит `feat: home.teacher - works to check, unfilled pairs and units, own syllabus deadlines in one read-only request`.
- [ ] **Step 6 (координатор):** итоги задач 1–3 — в `aidlc-state.md` и журнал хода; новый чат координатора (правило 6б).

---

### Task 4 (Э): главная админа, деканата, проректора — блок владельца 1

**Files:** Create `site/js/home.js`, `tests/siteHome.test.js`. Modify `site/js/views/home.js` (часть сотрудника с меню «office»), `site/js/i18n/{ru,ky,en}.js`, `site/css/screens.css`. **Проверка ИИ — облегчённая.**

**Interfaces — Consumes:** ответ `home.office` (задача 2); `overdue` (`site/js/documents.js`); `shortFio` (`site/js/documents.js`).

**Produces** (`site/js/home.js`, без DOM):

```js
export const SETUP_LINKS = { settings: ['settings.save', '#/settings'], rooms: ['dir.save:rooms', '#/dir/rooms'], groups: ['dir.save:groups', '#/dir/groups'],
  staff: ['dir.save:staff', '#/dir/staff'], students: ['dir.save:students', '#/dir/students'], disciplines: ['dir.save:disciplines', '#/dir/disciplines'],
  subjects: ['subjects.add', '#/subjects'], responsible: ['syllabus.assign', '#/documents/syllabi/development'], template: ['dir.save:weekTemplate', '#/template'] };
export function setupView(setup, permissions);
// null -> null; иначе { done, total: 9, items: [{ key, done, href /* строка или null — нет права */, primary /* первый несделанный и у него есть href */ }] }
export function officeRows(data, permissions);
// -> строки с count > 0 в порядке: { key: 'requests', count: waiting, href: '#/requests' };
// { key: 'overdue', count, href: есть просроченная разработка ? '#/documents/syllabi/development' : '#/documents/syllabi/review', tone: 'danger' }
//   count — development с overdue(dueDate, today) + review с overdue(reviewDue, today);
// { key: 'review', count: review.length, href: '#/documents/syllabi/review' }; { key: 'unfilled', count: unfilled.length, href: null }
// часть null — строки нет
export const PHASE_TONES = { done: 'success', running: 'primary', late: 'danger', ahead: 'warning', missed: 'neutral' };
```

Экран (макеты 1 и 2): заголовок «Добрый день, <имя>» пока есть `setup`, иначе «Дела на сегодня · <день недели, дата>»; блок «Объявления» — как сейчас, сверху. Слева «С чего начать» (если `setupView` не `null`): «Сделано N из 9», полоска, 9 строк: сделанный — зелёная галочка, серый зачёркнутый текст и сводка (решение плана 5); первый несделанный с `href` — синяя кнопка (решение 5); остальные — ссылка «Открыть»; без `href` — без кнопки. Справа (или под ним на узком окне) «Дела на сегодня»: строки `officeRows` — большое число, название, одна строка подробностей (заявки — `request.kind.*` и `shortFio` из `first`, «ещё N»; просроченные — «Анатомия — срок разработки 28.11»; на утверждении — названия через запятую; «не заполнено» — «Сидоров К. — 5 пар, 1 юнит», «ещё N»), вся строка — ссылка; строка `unfilled` раскрывается на месте списком со ссылками `#/dir/staff/<id>` (`aria-expanded`). Нет строк: при `setup` — надпись `home.today.wait`, иначе одна строка «Всё сделано». «Пары сегодня» (если `pairs` не `null`): время, группа, предмет, метка `PHASE_TONES`; строка — ссылка `#/journal/<subjectId>` при `journal.get`; пусто — «Сегодня пар нет». Ошибка запроса — `home.unavailable` и «Повторить»; без права `home.office` (старый сервер) — плитки пунктов меню `navFor` (решение плана 17). Прежний блок «Заявки: ждут вашего решения» и плитки разделов офиса больше не рисуются (их место — строки дел и меню). Один `home.office` на открытие главной (`leave()` забывает ответ).

Словари (ru; ky и en — те же ключи): `home.greeting` «Добрый день, {name}», `home.setup.title` «С чего начать», `home.setup.progress` «Сделано {done} из {total}», `home.setup.step.<9 ключей>` («Настройки семестра», «Аудитории», «Группы», «Сотрудники», «Студенты», «Дисциплины», «Предметы — кто ведёт», «Ответственные за силлабусы», «Шаблон недели»), `home.setup.hint.staff` «Преподаватели, деканат», `.students` «Можно загрузить из Excel», `.subjects` «Дисциплина + группа + преподаватель», `.responsible` «В карточке дисциплины», `.template` «Пары пн–пт», `home.setup.half.1` «первая половина года», `.2` «вторая половина года», `home.setup.dates` «{start}–{end}, {half}», `home.setup.n.<rooms|groups|staff|students|disciplines|subjects>` (формы `one/few/many/other`: аудитория, группа, преподаватель, студент, дисциплина, предмет), `home.setup.n.responsible` «назначены {n} из {of}», `home.setup.act.add` «Добавить», `home.setup.act.fill` «Заполнить», `home.setup.act.assign` «Назначить», `home.setup.open` «Открыть», `home.today.title` «Дела на сегодня · {date}», `home.today.wait` «Появятся, когда журнал заполнен: заявки, силлабусы, «не заполнено», пары сегодня.», `home.today.done` «Всё сделано», `home.row.requests` «Заявки ждут решения», `home.row.overdue` «Силлабусы просрочены», `home.row.review` «Силлабусы на утверждении», `home.row.unfilled` «Преподаватели: «не заполнено»», `home.row.more` «ещё {n}», `home.row.devDue` «{name} — срок разработки {date}», `home.row.reviewDue` «{name} — срок рассмотрения {date}», `home.row.teacher` «{name} — {pairs} пар, {units} юн.», `home.pairs.title` «Пары сегодня», `home.pairs.none` «Сегодня пар нет», `home.pairs.col.time` «Время», `.group` «Группа», `.subject` «Предмет», `home.phase.done` «проведена», `.running` «идёт», `.late` «не начата», `.ahead` «впереди», `.missed` «не проведена», `home.unavailable` «Дела сейчас недоступны.».
Сверка 01.12: ключей `request.kind.*` в словарях нет (есть только `request.target.*`) — добавить шесть: `request.kind.mark|current|self|control|work|exam` (ru, ky, en).

- [ ] **Step 1: тесты** (`tests/siteHome.test.js`):

```js
const ALL = Object.values(SETUP_LINKS).map(([p]) => p);
const setup = { done: 3, steps: SETUP_STEPS_FIXTURE };   // 1–3 сделаны, 4–9 нет (фикстура файла)
assert.deepEqual(setupView(setup, ALL).items.map((i) => [i.key, i.href !== null, i.primary]).slice(2, 5),
  [['groups', true, false], ['staff', true, true], ['students', true, false]]);
const dean = ALL.filter((p) => p !== 'dir.save:staff');
assert.deepEqual(setupView(setup, dean).items.slice(3, 5).map((i) => [i.key, i.href, i.primary]),
  [['staff', null, false], ['students', '#/dir/students', false]]);      // без права — без кнопки; синяя не переходит на следующий
assert.equal(setupView(null, ALL), null);
const data = { today: '2026-12-01', requests: { waiting: 2, first: [] }, unfilled: [{ staffId: 'x', fullName: 'А Б', pairs: 5, units: 0 }],
  syllabi: { development: [{ disciplineId: 'd1', disciplineName: 'Анатомия', dueDate: '2026-11-28' }, { disciplineId: 'd2', disciplineName: 'Химия', dueDate: '2026-12-01' }],
             review: [{ disciplineId: 'd3', disciplineName: 'Биология', reviewDue: '2026-11-30' }] }, pairs: [] };
assert.deepEqual(officeRows(data, []).map((r) => [r.key, r.count, r.href]), [['requests', 2, '#/requests'],
  ['overdue', 2, '#/documents/syllabi/development'], ['review', 1, '#/documents/syllabi/review'], ['unfilled', 1, null]]);   // срок сегодня — не просрочен
assert.deepEqual(officeRows({ ...data, requests: { waiting: 0, first: [] }, unfilled: [], syllabi: { development: [], review: [] } }, []), []);
assert.deepEqual(officeRows({ ...data, requests: null, unfilled: null, syllabi: null }, []), []);
```

Ещё: `overdue` из `documents.js` — та же функция (импорт, не копия: проверка `officeRows` при `dueDate === today` и `today - 1`); в `ru.js` у `home.setup.n.*` есть четыре формы; ключи новых строк есть во всех трёх словарях.

- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5: стенд.** Скриншоты headless Chrome 1366×768, обе темы, и 390×844 (телефон сотрудника), в `.superpowers/sdd/plan-udobnaya-struktura/task-4-shots/`: `npm run dev:empty` — главная `admin` (9 шагов, первый с синей кнопкой); там же завести аудиторию и группу — галочки двух шагов; `npm run dev:reset` — главная `dean` (дела, пары сегодня, раскрытая строка «не заполнено»), `prorector` (без «С чего начать», с заявками, если есть очередь). Остановить свой стенд по своему PID.
- [ ] **Step 6:** коммит `feat: the home screen of the office - first steps of an empty journal and the things to do today`.
- [ ] **Step 7 (координатор): приёмка блока 1** — 1–2 скриншота, стенд `journal-dev-empty` и `journal-dev-reset`, список «что посмотреть» из `owner-summary.md` (блок 1).

---

### Task 5 (Э): меню из 6 пунктов, вкладки разделов, подсветка

**Files:** Create `site/js/sections.js`, `tests/siteSections.test.js`. Modify `site/js/shell.js` (`navFor` для меню «office», `currentName` → `menuCurrent`, путь вверху, полоска вкладок над экраном), `site/js/router.js` и `tests/router.test.js` (два адреса группы, см. шаг 1), `site/js/views/home.js` (плитки отката — из нового `navFor`), `site/js/i18n/{ru,ky,en}.js`, `site/css/app.css` (черта перед «Настройкой», полоска вкладок). **Tests to replace:** в `tests/ui.test.js` тесты `navFor` для офиса (строки 44–158, 170–236 — всё, что проверяет группы `nav.journal`, `nav.schedule`, `home.directories`, `nav.data`, подсказки `hintKey` и порядок пунктов офиса) **заменяются** проверками нового меню; проверки меню преподавателя и студента в нём остаются без правок до задачи 7. **Проверка ИИ — строгая** (Review Focus 5).

**Interfaces — Produces** (`site/js/sections.js`, без DOM):

```js
// need: право из permissions; 'import.apply:*' — любое право с этим началом
export const SECTIONS = {
  people: [['students', '#/dir/students', 'dir.students', 'dir.list:students'], ['staff', '#/dir/staff', 'dir.staff', 'dir.list:staff']],
  documents: [['syllabi', '#/documents', 'docs.syllabi', 'docs.syllabi'], ['requests', '#/requests', 'request.queue.title', 'request.queue'],
    ['ledgers', '#/ledger', 'ledger.title', 'ledger.list'], ['repeats', '#/repeats', 'repeat.title', 'repeat.list'], ['tasks', '#/tasks', 'tasks.title', 'work.overview'],
    ['stateExams', '#/state-exams', 'stateExam.title', 'stateExam.list'], ['announcements', '#/announcements', 'announce.title', 'announce.list'],
    ['journalLog', '#/journal-log', 'journalLog.title', 'journal.log']],
  setup: [['settings', '#/settings', 'settings.title', 'settings.get'], ['weekTemplate', '#/template', 'template.title', 'dir.list:weekTemplate'],
    ['disciplines', '#/dir/disciplines', 'dir.disciplines', 'dir.list:disciplines'], ['rooms', '#/dir/rooms', 'dir.rooms', 'dir.list:rooms'],
    ['subjects', '#/subjects', 'subjects.title', 'subjects.overview'], ['import', '#/import', 'import.title', 'import.apply:*']],
  group: [/* список — в задаче 6, вносится уже здесь */], teacherDocuments: [/* задача 7 */], mySubjects: [/* задача 7 */],
};   // строки: [name, href, textKey, need] — в коде объекты { name, href, textKey, need }
export function tabsOf(section, permissions, groupId);   // -> [{ name, href, textKey }] доступные по праву; group — href + encodeURIComponent(groupId)
export function menuCurrent(view, params, role);          // -> имя пункта меню (решение плана 13)
export function sectionOf(view, params, role);            // -> { section, tab } | null: какая полоска над экраном и какая вкладка выбрана
```

Сверка 01.12: в `tests/ui.test.js` тесты на строках ~137, 170, 182 проверяют меню преподавателя и офиса вместе — проверки преподавателя переносятся без изменений. До задачи 7 `menuCurrent` и `sectionOf` для роли teacher отдают прежние значения `currentName` (меню преподавателя меняет только задача 7).

`navFor(permissions, role)` для меню «office» → `[{ titleKey: null, items: [home, groups?, people?, schedule?, documents?] }, { titleKey: null, divider: true, items: [setup] }]` (вторая группа — только если у «Настройки» есть вкладка): `groups` — `#/dir/groups`, `dir.groups`, значок `layers`, право `dir.list:groups`; `people` — href первой вкладки, `nav.people`, `cap`; `schedule` — `#/schedule`, `nav.schedule`, `calendar`, право `schedule.list`; `documents` — href первой вкладки, `docs.title`, `clipboard`, `count: list.includes('syllabus.queue')` (число на утверждении — как сейчас); `setup` — href первой вкладки, `nav.setup`, `settings`. Без вкладок пункт не показывается. Меню преподавателя и студента не меняется (задача 7).

Оболочка: над экраном (первым элементом `main`) — полоска вкладок `sectionOf(...)`, если в ней больше одной вкладки (ссылки, `aria-current="page"` у выбранной); путь вверху — «Пункт меню › вкладка» (`Документы › Заявки`), у карточек записи — прежнее правило: слово справочника — ссылка на список. Ключи словарей: `nav.people` «Люди», `nav.setup` «Настройка».

- [ ] **Step 1: тесты** (`tests/siteSections.test.js`; права — `listPermissions` из `core/permissions.js`, адреса — `resolveRoute`):

```js
const ROLESETS = [['admin'], ['dean'], ['prorector'], ['teacher'], ['dean', 'teacher']];
// прежние пункты меню (снимок navFor до этой задачи): office — '#/announcements', '#/journal', '#/ledger', '#/repeats', '#/tasks', '#/requests',
// '#/state-exams', '#/journal-log', '#/schedule', '#/template', '#/subjects', '#/documents', '#/settings', '#/dir/groups', '#/dir/students',
// '#/dir/staff', '#/dir/disciplines', '#/dir/rooms', '#/import'; teacher — '#/', '#/my', '#/journal', '#/tasks', '#/ledger', '#/repeats',
// '#/requests', '#/state-exams', '#/documents', '#/announcements'
const key = (href, user) => { const r = resolveRoute(href, user); return r.view + ':' + (r.params.table ?? ''); };
for (const roles of ROLESETS) for (const role of roles) {
  const user = { roles, permissions: listPermissions(roles), mustChangePassword: false };
  const part = menuParts(role).includes('office') ? 'office' : 'teacher';
  const old = OLD[part].filter((href) => href === '#/' || resolveRoute(href, user).view !== 'home').map((href) => key(href, user));
  const hrefs = reachable(navFor(user.permissions, role), user.permissions);   // пункты + вкладки их разделов + вкладки группы с groupId 'g1'
  const now = new Set(hrefs.map((href) => key(href, user)));
  for (const k of old) assert.ok(now.has(k), `${roles}/${role}: ${k}`);
  for (const href of hrefs) assert.ok(href === '#/' || resolveRoute(href, user).view !== 'home', href);   // нет мёртвых пунктов
}
assert.deepEqual(navFor(listPermissions(['dean']), 'dean').map((g) => g.items.map((i) => i.name)), [['home', 'groups', 'people', 'schedule', 'documents'], ['setup']]);
assert.deepEqual(navFor(listPermissions(['prorector']), 'prorector')[0].items.map((i) => i.name), ['home', 'groups', 'people', 'schedule', 'documents']);
assert.deepEqual(tabsOf('setup', listPermissions(['prorector'])).map((x) => x.name), ['settings', 'weekTemplate', 'disciplines', 'rooms', 'subjects']);   // без импорта
assert.equal(navFor(['dir.list:groups'], 'dean').some((g) => g.divider), false);   // нет вкладок «Настройки» — нет и черты
```

`reachable` и `OLD` — помощники теста. `SECTIONS.group` (список задачи 6) и два новых адреса задачи 6 (`#/ledger/group/<id>`, `#/repeats/group/<id>` — только `router.js` и их проверки в `tests/router.test.js`) вносятся **в этой задаче**, чтобы проверка была полной сразу (`#/journal` офиса доступен через вкладку группы); экраны с отбором по группе — задача 6, до неё эти адреса показывают весь список. Подсветка — таблица `menuCurrent` (роль `dean`): `home` → `home`; `directory` `groups` → `groups`; `dirCard` `groups` → `groups`; `journalList` (с `groupId` и без) → `groups`; `journal` → `groups`; `ledger` → `groups`; `schedule` с `groupId` → `groups`, без → `schedule`; `directory` `students` с `groupId` → `groups`, без → `people`; `personCard` → `people`; `documents`, `docCard`, `requests`, `ledgerList`, `repeats`, `repeat`, `tasks`, `task`, `stateExams`, `stateExam`, `announcements`, `syllabus`, `syllabusForm` → `documents`; `journalLog` без `subjectId` → `documents`, с ним → `groups`; `settings`, `weekTemplate`, `subjects`, `import`, `directory`/`dirCard` `rooms`|`disciplines` → `setup`. `sectionOf`: `requests` → `{ section: 'documents', tab: 'requests' }`; `directory` `staff` → `{ section: 'people', tab: 'staff' }`; `settings` → `{ section: 'setup', tab: 'settings' }`; `dirCard` `rooms` → `null`; `home` → `null`.

- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test` (прежние `tests/router.test.js` — без правок), `npm run build:gas`.
- [ ] **Step 5: стенд** (`dev:reset`), скриншоты 1366×768 обе темы и 390×844 (ящик меню) в `task-5-shots/`: меню `dean`, `admin`, `prorector`; «Документы › Заявки», «Настройка › Шаблон недели», «Люди › Сотрудники» с полоской вкладок; старый адрес `#/journal` — подсвечены «Группы»; `dean` в роли «Преподаватель» — прежнее меню. Остановить свой стенд по PID.
- [ ] **Step 6:** коммит `feat: the office menu of six items with tabs of people, documents and setup; every old item stays reachable`.

---

### Task 6 (Э): вкладки карточки группы — блок владельца 2

**Files:** Create `site/js/groupHead.js`. Modify `site/js/sections.js` (`groupOf`, `sectionOf` для группы; `SECTIONS.group` уже внесён задачей 5), `site/js/shell.js` (заголовок группы над вкладками), `site/js/ui.js` (`pageHeader` — `hideTitle`), `site/js/views/dirCard.js`, `journalList.js`, `ledgerList.js`, `schedule.js`, `directory.js`, `repeats.js`, словари, `site/css/screens.css`, `tests/siteSections.test.js`, `tests/router.test.js` (только новые проверки). **Проверка ИИ — облегчённая.**

**Interfaces — Produces:**

```js
// site/js/sections.js
SECTIONS.group = [['overview', '#/dir/groups/', 'group.tab.overview', 'dir.card:groups'], ['journal', '#/journal/group/', 'group.tab.journal', 'journal.list'],
  ['ledger', '#/ledger/group/', 'group.tab.ledger', 'ledger.list'], ['schedule', '#/schedule/group/', 'group.tab.schedule', 'schedule.list'],
  ['students', '#/dir/students/group/', 'group.tab.students', 'dir.list:students'], ['repeats', '#/repeats/group/', 'group.tab.repeats', 'repeat.list']];
export function groupOf(view, params, role, permissions);   // -> groupId, если над экраном полоска группы, иначе null:
// меню «office» и право 'dir.card:groups'; dirCard groups -> params.id; journalList, ledgerList, schedule, repeats, directory students -> params.groupId
// site/js/groupHead.js
export function groupInfo(id);            // -> { name, students } | null (из памяти)
export function loadGroupInfo(id);        // Promise<{ name, students } | null>: dir.card { table: 'groups', id } — не больше одного запроса на id за сессию
export function rememberGroupInfo(id, data);   // dirCard кладёт свой ответ (data.group.name, data.students.length)
// site/js/ui.js
export function pageHeader({ id, title, lead, actions, hideTitle = false });   // hideTitle: h1 с классом visually-hidden, lead не рисуется, actions остаются
```

Адреса (`router.js`, внесены задачей 5): `#/ledger/group/<id>` (право `ledger.list`) → `{ view: 'ledgerList', params: { groupId } }`; `#/repeats/group/<id>` (`repeat.list`) → `{ view: 'repeats', params: { groupId } }`; `idOf`, битый escape — главная.

Экран: если `groupOf(...)` не `null` — над экраном «Группа 01-1 · 22 студента» (из `groupInfo`, пока нет — только «Группа», текст дописывается на месте после `loadGroupInfo`, без перерисовки экрана) и вкладки `tabsOf('group', …, groupId)`; экран вкладки рисует `pageHeader` с `hideTitle: true` и не рисует выбор группы; `ledgerList` и `repeats` показывают только строки с `groupName === groupInfo(id).name` (пока имени нет — «Загрузка…»). `dirCard` группы — так же, `rememberGroupInfo` после загрузки. Путь вверху — «Группы › 01-1». У преподавателя (`#/journal/group/<id>` в роли «Преподаватель») ничего не меняется. Словари: `group.head` «Группа {name}», `group.students` (формы: студент, студента, студентов, студента), `group.tab.overview` «Обзор», `.journal` «Журнал», `.ledger` «Ведомость», `.schedule` «Расписание», `.students` «Студенты», `.repeats` «Повторы».

- [ ] **Step 1: тесты.** (В задаче 5 уже есть `tests/router.test.js`: `#/ledger/group/g1` с `ledger.list` → `{ view: 'ledgerList', params: { groupId: 'g1' } }`, без права — главная; `#/repeats/group/g%201` с `repeat.list` → `groupId: 'g 1'`; `#/ledger/g1` — прежний `{ view: 'ledger', … }`.) `tests/siteSections.test.js`: `tabsOf('group', listPermissions(['prorector']), 'g1').map((x) => x.href)` — шесть адресов по порядку; `groupOf('journalList', { groupId: 'g1' }, 'dean', listPermissions(['dean']))` → `'g1'`; та же роль `teacher` → `null`; `groupOf('journalList', {}, 'dean', …)` → `null`; `menuCurrent('ledgerList', { groupId: 'g1' }, 'dean')` → `'groups'`, без `groupId` → `'documents'`; `menuCurrent('repeats', { groupId: 'g1' }, 'dean')` → `'groups'`.
- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5: стенд** (`dev:reset`), скриншоты 1366×768 обе темы в `task-6-shots/`: группа 01-1 — все шесть вкладок деканатом; Обзор проректором (без «Изменить»); старый адрес `#/journal/group/<id>` — с полоской; тот же адрес `dean` в роли «Преподаватель» — без неё. Остановить стенд по PID.
- [ ] **Step 6:** коммит `feat: the group card has tabs - overview, journal, ledger, schedule, students, repeats`.
- [ ] **Step 7 (координатор): приёмка блока 2** (задачи 5–6) — `owner-summary.md`, блок 2.

---

### Task 7 (Э): «Сегодня» и «Мои предметы» преподавателя — блок владельца 3

**Files:** Create `site/js/views/mySubjects.js`. Modify `site/js/sections.js` (`teacherDocuments`, `mySubjects`), `site/js/shell.js` (`navFor` для меню «subjects»), `site/js/router.js` (`#/my-subjects`), `site/js/main.js` (`VIEWS.mySubjects`), `site/js/views/home.js` (часть «subjects»), `site/js/home.js` (`teacherRows`, `daysLeft`), словари, CSS, `tests/siteSections.test.js`, `tests/siteHome.test.js`, `tests/router.test.js` (новые проверки). **Tests to replace:** оставшиеся проверки меню преподавателя в `tests/ui.test.js` (`nav.teaching`, порядок пунктов `home`, `mySchedule`, `journalList`, `tasks`, `ledgerList`, `repeats`, `requests`, `stateExams`, `documents`, `announcements`) заменяются новыми. **Проверка ИИ — строгая** (Review Focus 5).

**Interfaces — Produces:**

```js
SECTIONS.teacherDocuments = [['syllabi', '#/documents', 'docs.syllabi', 'docs.syllabi'], ['requests', '#/requests', 'request.mine.title', 'request.mine'],
  ['repeats', '#/repeats', 'repeat.mine.title', 'repeat.list'], ['stateExams', '#/state-exams', 'stateExam.title', 'stateExam.list'],
  ['announcements', '#/announcements', 'announce.title', 'announce.list']];
SECTIONS.mySubjects = [['mySubjects', '#/my-subjects', 'home.mySubjects', 'teacher.mySubjects'], ['journals', '#/journal', 'journal.list.title', 'journal.list'],
  ['tasks', '#/tasks', 'tasks.title', 'work.overview'], ['ledgers', '#/ledger', 'ledger.title', 'ledger.list']];
// site/js/home.js
export function daysLeft(dueDate, today);   // '' -> null; иначе целое (dueDate - today) в днях
export function teacherRows(data);
// -> строки с count > 0: { key: 'toCheck', count: сумма toCheck, href: одна строка ? '#/tasks/' + id : '#/tasks' };
// { key: 'unfilled', count: pairs.length + units.length, href: null /* раскрывается: пары -> #/journal/<subjectId>, юниты -> #/ledger/<subjectId> */ };
// по каждому syllabi: { key: 'syllabus', count: daysLeft(dueDate, today), href: '#/documents/discipline/' + id, tone: overdue(dueDate, today) ? 'danger' : 'warning' } (без dueDate — count null, строка есть)
```

Меню «subjects» (с `teacher.mySubjects`): `[{ titleKey: null, items: [{ ...HOME, textKey: 'nav.today', icon: 'home' }, mySubjects ('#/my-subjects', 'home.mySubjects', 'book'), mySchedule ('#/my', 'nav.schedule', 'calendar', право schedule.mine), documents (первая вкладка teacherDocuments, 'docs.title', count: syllabus.queue)] }]`. Подсветка (роль `teacher`): `mySubjects`, `journalList`, `journal`, `tasks`, `task`, `ledgerList`, `ledger`, `syllabus` (предмета), `syllabusForm`, `journalLog` → `mySubjects`; `mySchedule` → `mySchedule`; `documents`, `docCard`, `syllabus` (дисциплины), `requests`, `repeats`, `repeat`, `stateExams`, `stateExam`, `announcements` → `documents`. Полоска «Мои предметы» — над `mySubjects`, `journalList`, `tasks` (список), `ledgerList` у преподавателя.

Экраны: `#/my-subjects` (право `teacher.mySubjects`) → `{ view: 'mySubjects', params: {} }`: строки предметов — прежний `subjectRow` главной (переносится без изменения вида), у каждого кнопки Журнал (`journal.get`), Задания (`#/tasks/<id>`, `work.list`), Ведомость (`#/ledger/<id>`, `ledger.get`), Силлабус — как сейчас. Главная «Сегодня» (макет 4): «Сегодня · <день, дата>»; объявления и строка зачётной недели — как сейчас; слева «Мои пары» — прежние карточки `lesson.mine` с «Начать пару» (обновление раз в минуту — как сейчас), пар нет — «Сегодня пар нет»; справа строки `teacherRows` (вся строка — ссылка; «не заполнено» раскрывается) и прежняя строка «Мои повторники». Плиток предметов на главной больше нет. Без права `home.teacher` или при ошибке — правая колонка: `home.unavailable` и плитки пунктов меню (решение плана 17). Словари: `nav.today` «Сегодня», `home.teacher.title` «Сегодня · {date}», `home.teacher.pairs` «Мои пары», `home.row.toCheck` «Работ на проверку», `home.row.myUnfilled` «Не заполнено», `home.row.unfilledLine` «пар без отметок: {pairs}, юнитов: {units}», `home.row.syllabus` «Мой силлабус: срок {date}», `home.row.days` «{n} д», `home.row.late` «срок вышел».

- [ ] **Step 1: тесты.** `tests/siteSections.test.js`: в общей проверке задачи 5 ожидание прежнего `'#/'` у части teacher меняется с `home` на `mySubjects` (единственная правка этой проверки) — она проходит для всех `ROLESETS`; `navFor(listPermissions(['teacher']), 'teacher')[0].items.map((i) => i.name)` → `['home', 'mySubjects', 'mySchedule', 'documents']`; `tabsOf('teacherDocuments', listPermissions(['teacher'])).map((x) => x.name)` → все пять; таблица `menuCurrent` роли `teacher` (выше). `tests/router.test.js`: `#/my-subjects` с `teacher.mySubjects` → `{ view: 'mySubjects', params: {} }`, без — главная. `tests/siteHome.test.js`: `daysLeft('2026-12-06', '2026-12-01') === 5`, `daysLeft('', '2026-12-01') === null`; `teacherRows` — одна строка задания → `href '#/tasks/sb1'`, две → `'#/tasks'`; пустые части → `[]`; просроченный силлабус — `tone: 'danger'`.
- [ ] **Step 2:** падает. **Step 3:** написать. **Step 4:** `npm test`, `npm run build:gas`.
- [ ] **Step 5: стенд** (`dev:lesson` — пара «сейчас» у `teacher1`), скриншоты 1366×768 обе темы и 390×844 в `task-7-shots/`: «Сегодня» `teacher1` (кнопка «Начать пару»), раскрытое «не заполнено»; «Мои предметы» и вкладка «Журналы»; «Документы» преподавателя; `dean` в роли «Преподаватель». Остановить стенд по PID.
- [ ] **Step 6:** коммит `feat: the teacher's menu of four items - today, my subjects, schedule, documents`.
- [ ] **Step 7 (координатор): приёмка блока 3** — `owner-summary.md`, блок 3.

---

### Task 8 (координатор и владелец): общая проверка, выкладка на тестовый

- [ ] **Step 1: общая проверка** — opus, строго, от коммита плана до `HEAD`, по Review Focus 1–6, пробными скриптами во временной папке сессии: `home.office` и `home.teacher` каждой ролью, без входа, с мусором в `data`; снимок таблиц и счёт `list` / `get` на данных стенда; числа против `request.queue`, `docs.syllabi`, `dir.person` всех преподавателей, `work.overview`, `schedule.list` на `dev:reset`; общая проверка доступа (задачи 5, 7) — ещё и для сотрудника с ролями `admin,teacher` и `prorector,teacher`; все прежние адреса `tests/router.test.js` руками на стенде (подсветка и полоска); прежний сервер (`dd56963`, `git archive` во временную папку) с новым сайтом — раздел «Откат»; `dev:empty` не трогает `real.json` и `real-files`; прежние тесты без правок, кроме названных (`permissions.test.js` строка преподавателя, `ui.test.js` тесты меню); `npm run build:gas`; строки `minor (deferred)`. Находки — в `.superpowers/sdd/plan-udobnaya-struktura/final-fix-brief.md`.
- [ ] **Step 2:** одна волна исправлений одним агентом; повторная проверка тем же проверяющим — только этих правок.
- [ ] **Step 3:** новые кыргызские ключи (`home.setup.*`, `home.today.*`, `home.row.*`, `home.pairs.*`, `home.phase.*`, `home.teacher.*`, `nav.people`, `nav.setup`, `nav.today`, `group.*`) — в список на вычитку. Стенд остановить.
- [ ] **Step 4:** решения 1–17 (с поправками владельца) — в таблицу решений `aidlc-state.md`; `design.md` — статус «собрано»; `CLAUDE.md` — новое меню, запросы `home.office` / `home.teacher`, команда `npm run dev:empty` и окно `journal-dev-empty`; копия журнала хода.
- [ ] **Step 5 (только по прямой просьбе владельца): выкладка на тестовый** — порядок «Обновление сервера» из `CLAUDE.md` (`serve:backup` → `serve:stop` → `checkout --detach` → `serve:start` → `serve:status` → `git push`); выложенный и прежний коммиты — в `aidlc-state.md`. Боевой не трогаем, тег айтишнику не называется без просьбы владельца.
- [ ] **Step 6: проверка на тестовом** — владелец заполняет пустой тестовый журнал по «С чего начать»: галочки ставятся сами, список исчезает после 9-го шага. Главная дольше 2 секунд — находка.
