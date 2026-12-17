# SDD ledger — plan: aidlc-docs/construction/udobnaya-struktura/plan.md

План: `aidlc-docs/construction/udobnaya-struktura/plan.md`. Дизайн: `design.md`. Страница владельца: `owner-summary.md`. Макеты: `mockups/m1–m4.png`.

## 01.12.2026 — дизайн и план

- Владелец ответил на вопросы окном: все варианты «по умолчанию». Выбран путь 1 (обёртка над готовыми экранами). Макеты m1–m4 приняты, дизайн одобрен (`1232562`).
- Проверка строителя (sonnet): 7 вопросов. Все решил координатор, они записаны в дизайн («Уточнения» 1–6).
- План (opus, `6bebec8`): 8 задач. 1 (Л), 2–3 (С), 4–7 (Э): блок 1 — задача 4, блок 2 — задачи 5–6, блок 3 — задача 7. Задача 8 — общая проверка (opus). Строгая проверка — задачи 2, 3, 5, 7. Fable не брали: лимит проверить нельзя.
- Решения плана 1–17 владелец принял по умолчанию (окно вопросов).
- Сверка плана (opus, journal-reviewer): 1 важная находка (ожидание шага 8 в тесте задачи 2: `responsible` false, 1) и 3 мелкие (ключи `request.kind.*` в задаче 4; `unfilledCounts` — только роль teacher; тесты `ui.test.js` и прежние значения teacher до задачи 7). Пробные скрипты: `C:\Users\user\AppData\Local\Temp\claude\78ab27254edccb9a\68a58dba-4f8a-402f-91c1-dac28b68760f\scratchpad\sverka\`.
- Ruling: находки внёс в `plan.md` сам координатор. Это 4 точечные строки, значения подтверждены пробой проверяющего; отдельный агент и повторная сверка не нужны.
- minor (deferred): `tests/stateExamApi.test.js:158` падает случайно: ищет '59' во всём ответе, а '59' может попасться в случайном id. Сейчас 1514 тестов, 1513 прошли.

## Сборка

- Task 1: dispatched (journal-logic, sonnet), BASE 088154b. Работа идёт на main, как во всех прежних планах (с согласия владельца).
- Task 1: implementer DONE_WITH_CONCERNS (a330826, 1519/1519). Concern: home.teacher дописан в tests/api.test.js:192 (список прав преподавателя).
- Ruling: правку принимаю: это не новое право сверх плана, а ожидаемый home.teacher; иначе тест красный. Если неверно — одна строка теста.
- Task 1: review dispatched (journal-reviewer, sonnet), package review-088154b..a330826.diff
- Task 1: complete (commits 088154b..a330826, review clean). minor (deferred): pairPhase сравнивает время строкой ("9:40" без нуля) — формат HH:MM везде, не дефект.
- Task 2: dispatched (journal-server, sonnet), BASE a330826.
- Task 2: implementer DONE (182ffac, 1529/1529). Прежняя проверка DATA_FILES в devServer.test.js дополнена empty (неизбежно).
- Task 2: complete (commits a330826..182ffac, strict review clean; пробы прав, записей, чисел, dir.person против a330826). Пробы: scratchpadeview2\n- Task 3: dispatched (journal-server, sonnet), BASE 182ffac.
- Task 3: implementer DONE (d399094, 1534/1534).
- Task 3: complete (commits 182ffac..d399094, strict review clean). Пробы: scratchpadeview3\n
## 01.12.2026 — серверная часть закончена (задачи 1–3), 1534 теста

**Дальше (новый чат координатора):** ListAgents → задача 4 (Э, journal-screens, sonnet): главная деканата, блок 1, скриншоты в task-4-shots, стенд координатора на 5273 остановлен; после задачи 4 скриншоты владельцу и стоп до его ответа. Лёгкая проверка (sonnet) только если задача касается прав; задачи 5 и 7 — строгая.

## 01.12.2026 — новый чат координатора

- Task 4: dispatched (journal-screens, sonnet), BASE e0bd2c3.
- Task 4: implementer DONE_WITH_CONCERNS (9711ce9, 1539/1539). Concerns: телефон с раскрытым «не заполнено» не снят; ky — на вычитку; старый блок заявок убран (ключ остался); на dev:reset у dean 8 из 9; приветствие берёт второе слово ФИО («Demo» на стенде; у «Фамилия Имя» — имя).
- Ruling: принято координатором без отдельной проверки ИИ — задача не про права/данные, проверка по плану облегчённая; 2 скриншота посмотрены, соответствуют макетам m1/m2. Цена ошибки — правка экрана после приёмки владельца.
- Task 4: complete (commits e0bd2c3..9711ce9). Ждём приёмку блока 1 владельцем.
- Блок 1 принят владельцем 01.12 («Принимаю блок»). Выложено на тестовый: сервер и сайт на e6e4005.
- Task 5: dispatched (journal-screens, sonnet), BASE d22090d. Строгая проверка после.
- Task 5: implementer DONE (f6f7156, 1529/1529 — заменены тесты меню офиса). Убраны hintKey офиса, новый ключ nav.repeats; вкладки ведомостей/повторов группы — весь список до задачи 6.
- Task 5: strict review dispatched (journal-reviewer, sonnet), package review-d22090d..f6f7156.diff
- Task 5: complete (commits d22090d..f6f7156, strict review clean). Пробы: scratchpadeview5\ (p.mjs, q.mjs).
- minor (deferred → задача 6): menuCurrent у ledgerList/repeats с groupId даёт documents, а полоска — группа; подсвечивать «Группы».
- minor (deferred → задача 7): в tests/ui.test.js проверки меню преподавателя сведены в один тест, пропал случай navFor([settings.get],teacher) → только home; вернуть.
- minor (deferred): старые ключи nav.journal/nav.data/home.directories остались (нужны крошкам преподавателя); officeCrumbs без dir.list:groups показывает «Главная» — для текущих ролей не проявляется.
- Task 6: dispatched (journal-screens, sonnet), BASE f6f7156; передан minor 1 из задачи 5 (menuCurrent ledgerList/repeats с groupId → group).
- Task 6: implementer DONE (70db610, 1530/1530). minor задачи 5 (menuCurrent) исправлен. Удалены неиспользуемые nav.overview/nav.repeats (grep чист); ky на вычитку.
- Ruling: принято координатором без проверки ИИ — задача облегчённая, не про права/данные (права экранов те же; проректор без «Изменить» виден на скриншоте); посмотрены 2 скриншота (обзор, ведомость группы — список отфильтрован по группе). Цена ошибки — правка экрана после приёмки.
- Task 6: complete (commits f6f7156..70db610). Блок 2 отправлен владельцу.
- Блок 2 выложен на тестовый по просьбе владельца («Да выложи»): сервер и сайт на 2bff86b. Формальной приёмки блока 2 ещё нет — владелец смотрит на тестовом. Дальше задача 7 (новый чат).
- Task 7: dispatched (journal-screens, sonnet), BASE 54431cb. Строгая проверка после. Передан minor задачи 5 (navFor settings.get teacher).
- Task 7: implementer DONE_WITH_CONCERNS (c8cfa6b, 1532/1532). Доп.: .office-unfilled[hidden] (старая ошибка, и у деканата), перенос кнопок предмета на 390; ключ home.row.syllabusNoDue; крошки преподавателя — общие. «Не заполнено» на стенде видно только на подмене fetch.
- Task 7: strict review dispatched (journal-reviewer, sonnet), package review-54431cb..c8cfa6b.diff
- Task 7: complete (commits 54431cb..c8cfa6b, strict review clean, без проб — чтение кода). minor (deferred): sections.js:85 сотрудник без ролей меню получает teacherSection (ограничено правами); shell.js:44 преподаватель без docs.syllabi — объявления только по адресу (по плану).
- Блок 3 отправлен владельцу.
- Блок 3 принят владельцем 18.12 («Принимаю блок 3»). Блок 2 отдельными словами не принят: владелец смотрел его на тестовом, замечаний не назвал.
- Task 8: final review dispatched (journal-reviewer, opus), brief final-review-brief.md, диапазон 088154b..c8cfa6b.
- Находки с показа блока 3 (чат «Общий силлабус», 18.12), в волну исправлений: (а) метка «Лекция» вплотную к длинной теме в карточке пары — отступ; (б) «Мои пары» поднять над объявлениями у преподавателя — ТОЛЬКО после ответа владельца (меняет вид).
- Решение владельца 18.12 («Да, поднять пары»): у преподавателя на «Сегодня» «Мои пары» — над объявлениями. В волну исправлений; после волны — строкой в таблицу решений aidlc-state.md.
- Владелец 18.12: «выложи на тестовый после проверки» — выкладка (Task 8 Step 5) разрешена после чистой повторной проверки волны; тестовый = сервер владельца + git push сайта. Боевой не трогать.
- Task 8 final review (opus): готово после исправлений — 0 Critical, 2 Important, 3 Minor; находки в final-fix-brief.md. Остальные deferred — оставить. build:gas координатором — собирается.
- Волна исправлений: dispatched (journal-screens, sonnet), BASE c5f6cc0.
- Волна: implementer DONE (f7f1bd1, 1535/1535). Повторная проверка — тот же проверяющий (opus), diff review-c5f6cc0..f7f1bd1.diff.
- Повторная проверка волны (opus): принять. 4 Minor отложены — см. «minor (deferred) после выкладки» ниже.
- minor (deferred) после выкладки: (1) screens.css .office-side — главная деканата на 375 px шире экрана на 4 px, grid-template-columns: minmax(0, 1fr); (2) session.js:37 — память групп стирается и при обновлении того же человека, сбрасывать только при смене; (3) groupHead.js:32 — dir.card, пришедший после сброса, кладёт старое имя: номер поколения; (4) groupHead.js:30 — запомненную ошибку стирать при любой смене экрана.
- Выложено на тестовый 18.12: сервер и сайт f7f1bd1 (прежний 2bff86b). /health локально и через Funnel — f7f1bd1; сайт отдаёт новый код, вход открывается, home.office без входа — unauthorized.
- Владелец 18.12 («Да, исправь»): четыре мелочи — сейчас. Dispatched (тот же агент «Экраны»), brief minor-fix-brief.md, BASE ce6a984. Выкладка — только после отдельной просьбы.
- Мелочи: implementer DONE (76f81d7, 1538/1538). Координатор прогнал пробы re1, ui4, lesson2, width — чисто; своя проба probes/out.mjs (выход при медленном dir.card) нашла новую ошибку: бесконечные dir.card без токена после выхода или истёкшего сеанса. Возвращено тому же агенту.
- Исправление повторной ошибки: 01a3976 (1538/1538). Координатор прочитал diff и сам прогнал out, exp, lesson2, re1, ui4 — чисто. Принято. Мелочи (1)-(4) закрыты (76f81d7 + 01a3976). НЕ выложено: на тестовом f7f1bd1, выкладка — по просьбе владельца.
- Урок: правку памяти и запросов проверять в браузере ещё и выходом и истёкшим сеансом во время медленного ответа; тесты в Node этого не видят.
- Выложено на тестовый 18.12: сервер и сайт 01a3976.
