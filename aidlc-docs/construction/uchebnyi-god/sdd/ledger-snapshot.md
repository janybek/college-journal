# Учебный год — журнал хода

Ruling: сборка в облаке, ветка claude/project-thread-ncdbt8, push после каждой задачи (владелец 21.12). Памяток прежнего плана нет в облаке — поручение пишется прямо.
Task 1 (Л, sonnet): started 21.12
Task 1: done 255ecf2. 1537 тестов, 36 падений — окружение облака (supervisor, процессы, xlsx), те же до правок. build:gas ок (esbuild во /tmp/eb, ссылка в node_modules).
Ruling: строгая проверка (sonnet) — принять.
minor (deferred): switchKind(after=null) бросает — потребитель проверяет; parseUnits без total -> complete true на битой строке; recount не проверяет диапазон value — передать в задачи 3/4 (сервер проверяет баллы до recount).
Task 2: done 491aa16. 1548 тестов, 36 падений окружения. Отличия: кэш yearView держит pairs/weekTemplate/assignments, строки без копии; store.get не фильтрует (в обработчиках не используется для предметов).
Ruling: строгая проверка (sonnet, перебор /tmp/review-t2/fuzz.test.js) — принять.
minor (deferred): dir.save с прошлогодним row.id -> not_found, не past_year; смешанные id -> not_found/forbidden. Данные не страдают.
Task 3: done 8ec605e. 1563 тестов, 36 падений окружения. Отличия: closeFinal сам зовёт journalView (круг импортов); writeUnitResult/applyPoints/writeExamResult возвращают saved; refreshFinal(counts?); finalResults не в LEDGER_TABLES (задача 4).
Ruling: строгая проверка (sonnet, /tmp/review-t3/) — принять.
minor (deferred): refreshFinal без counts пересчитывает всё полугодие на каждую заявку — только скорость.
Task 4: done 1ca7c54. 1571 тестов, 36 падений окружения. Отличия: left из строки; посещаемость живая; попытки в ledger.get живые (комиссия), итог из строки; teacherName в dir.person нынешний; closedUnitApi/repeatSeenApi — попытки до закрытия.
Ruling: строгая проверка (sonnet, /tmp/review-t4/) — принять.
minor -> task 5: слова дня закрытия (дисциплина, преподаватель) в dir.person (dirInfo.js:186, dirStudents.js:108) и student.grades — по дизайну раздел 4; в finalsApi.test.js:76 проверить ответ ledger.get (total, next) после addAttempt; в тесте names не обнулять progress/person/grades.
Task 5: done 7ed64c9. 1576 тестов, 36 падений окружения (проверяющий прогнал целиком).
Ruling: строгая проверка (sonnet, /tmp/review-t5/) — принять.
note (owner): закрытия ДО доработки — при обновлении строки только студентам со следами (план, задача 3 шаг 2); активный студент без единой отметки такого закрытия не получит долга/повтора. Настоящие итоговые не закрывали до выкладки (правило) — сказать владельцу на приёмке.
minor (deferred): repeatCandidates сортировка года через ?? -Infinity || 0 — хрупко.
Task 6: done d3ed657. 1592 тестов, 36 падений окружения. settings:1 в ~10 тестах «лист один раз» (yearView читает год).
Ruling: строгая проверка (sonnet) — принять. Сценарий плана «осень 2027 при семестре 2 + пара без темы -> back есть» невыполним при непересекающихся датах; код отказывает чаще плана — безопасно, правка не нужна.
minor (deferred, в общую проверку): пара прошлогоднего предмета, шедшая при переключении, остаётся running, пока не нажали «Вернуть» — «не был» неотметившимся не ставится.
Task 7: done c086b03. Облегчённая проверка — координатор: полный npm test на Node 24 (/tmp/n24): 1595, 1593 прошли, 2 падают — excel (нет xlsx в облаке) и supervisor.test.js:54 (известное падение на Linux). Все «36 по окружению» были из-за Node 22.
Ruling: принять. Серверная часть (задачи 1–7) готова.
Task 8: done fc6314a. 1597/1599 на Node 24 (excel, supervisor). Скриншоты task-8-shots (24). Координатор посмотрел 3 — в порядке.
Ruling: принять до приёмки владельца. Не проверено на стенде: «нет кнопки после пары/отметки», строка «Допущены без экзамена», тексты past_half/past_year. На телефоне подписи «1 пара» в звонках переносятся по буквам — не трогали, проверить, было ли так раньше.
