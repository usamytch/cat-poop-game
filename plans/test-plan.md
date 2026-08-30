# План тестирования — Cat Poop Game

Цель: держать игровую логику, балансные инварианты и ключевой play-feel под повторяемой проверкой в Node.js через Vitest. Canvas, DOM, изображения, localStorage и Web Audio мокируются в `tests/setup.js`.

## Запуск

```bash
npm test
npm run test:monte-carlo
```

Для узкой проверки:

```bash
npx vitest run tests/owner-grid.test.js
npx vitest run tests/integration/play-feel-regression.test.js
```

## Основные группы тестов

| Файл | Назначение |
|---|---|
| `tests/game-clock.test.js` | Чистый fixed-step clock, catch-up/drop counters и 30/60/120/144 FPS |
| `tests/game-state.test.js` | GameState graph, невозможные переходы и transition metadata |
| `tests/game-events.test.js` | Контракт синхронной доменной шины событий |
| `tests/session-telemetry.test.js` | Локальные метрики, JSON/replay и bounded 100 000-event soak |
| `tests/architecture-boundaries.test.js` | Статическая защита state/event границ от обратного срастания |
| `tests/file-launch.test.js` | Finder/`file://` fallback, синхронность с ESM-источниками и порядок classic-скриптов |
| `tests/audio.test.js` | Web Audio моки, звуковые эффекты, темы локаций, reverse panic |
| `tests/feedback.test.js` | Pressure/critical/imminent, гистерезис, 3-tick hit-stop и visual/collision размеры |
| `tests/math.test.js` | `clamp`, RNG, геометрия |
| `tests/utils.test.js` | границы поля, rect helpers, столкновения, `escapeObstacles` |
| `tests/config.test.js` | `DIFF`, `WORLD`, `BONUS_TYPES`, каталоги, `BASEMENT` |
| `tests/bonuses.test.js` | эффекты бонусов и таймеры |
| `tests/particles.test.js` | конфетти, лужи, combo popups, emoji cache и очистка между уровнями |
| `tests/projectiles.test.js` | выстрелы, попадания, промахи, combo |
| `tests/player.test.js` | движение кота, срочность, авария, лоток, паника, бонусы |
| `tests/owner.test.js` | активация хозяина, бегство, поимка, catnip, speed cap |
| `tests/owner-grid.test.js` | grid-node движение, repath hysteresis, self-loop guard |
| `tests/level.test.js` | генерация, крупные зоны механик, визуальные резервы, разнос бонусов, лоток и подвал |
| `tests/location-rules.test.js` | ковры, скольжение, еда, трава, обе фазы и performance contract Дачи |
| `tests/grid.test.js` | сетка, занятость клеток, `aStarPath` |
| `tests/game.test.js` | состояние игры, старт, respawn, ввод |
| `tests/run.test.js` | победа на уровне 25, Endless, отчёты актов, привычки, профиль v2 и раздельные рекорды |
| `tests/touch.test.js` | мобильное управление |
| `tests/tutorial.test.js` | фиксированные этапы обучения, checkpoint, panic и изоляция статистики |
| `tests/hud.test.js` | единая нижняя панель и чистый стартовый экран без селектора формата/вертикального focus-flow |
| `tests/integration/combo-flow.test.js` | полный флоу 3 попаданий |
| `tests/integration/game-events-flow.test.js` | `hit`, `bonusPicked`, `panicStarted`, `levelCompleted` и их adapters |
| `tests/integration/session-telemetry-flow.test.js` | production input/events → telemetry export → tick replay |
| `tests/integration/urge-flow.test.js` | рост срочности, таблетка, авария, паника |
| `tests/integration/level-progression.test.js` | переход уровней и активация хозяина |
| `tests/integration/play-feel-regression.test.js` | повторяемые сценарии ощущения игры |

## Инварианты, которые должны оставаться покрытыми

- Срочность растёт по формуле `urgeRate / 60 * getUrgeScale(level)`, где `getUrgeScale()` использует актовый `effectiveLevel` и мягкий кап.
- Один и тот же gameplay-сценарий даёт одинаковое состояние кота, хозяина,
  бонусов, снарядов и движущихся препятствий при 30/60/120/144 render FPS.
- Runtime меняет `GameState` только через валидируемый transition API; прямых
  production-присваиваний и сравнений со строковыми state literals нет.
- HUD/audio/tutorial-реакции на попадание, подбор, старт panic и завершение
  уровня подключаются подписками и не живут в gameplay emitters.
- Телеметрия не пишет в сеть/localStorage, коллекции имеют жёсткие лимиты, а
  replay принимает только полный валидный сценарий текущей schemaVersion.
- `getLevelProgression()` делит уровни на 5-уровневые акты, даёт sawtooth-инвариант `L5 > L4`, `L6 < L5`, `L6 > L1`.
- Обычные локации идут блоками по 5 уровней и повторяются вариантами `II`, `III`, ...
- Релизное меню запускает только Endless; внутренняя Campaign-ветка всё ещё даёт `win` на уровне 25 для replay/regression, а Endless ведёт к 26-му.
- `←/→` циклически обходят `tutorial/normal/chaos`, `Enter` сразу запускает выбранный режим, `↑/↓` и старая зона формата ничего не переключают.
- После каждого акта Endless появляется отчёт по пяти показателям и до трёх
  детерминированных от seed предложений; шесть двусторонних привычек имеют по
  пять уровней с убывающими эффектами и ценой. На актах 29–30 оставшиеся две и
  одна карточка центрируются вместе с mouse/touch hit-зонами.
- Рекорды `campaign/endless × normal/chaos` не смешиваются; профиль `cpg_profile_v2` не содержит постоянных балансных усилений.
- Daily Seed и Daily-режим отсутствуют: новый забег случаен, `R` повторяет только явно показанный seed завершившегося забега.
- Каждая обычная локация имеет одно правило; Дача перестраивает offscreen-фон только на музыкальной границе и не материализует мебель поверх персонажа.
- Подсказка правила показывается только на `1/5`; на остальных четырёх уровнях
  акта, включая пик, повторной карточки нет.
- Ковёр, мокрая зона и поляна сохраняют минимальные размеры `9×4`, `8×6` и
  `9×6`, не пересекают препятствия, лоток и спавн; во Дворе всегда одна поляна.
- Ковёр Зала набирает полный разгон не дольше 20 simulation ticks, достигает
  как минимум ×1.65 и визуально подтверждает заряд движущимся свечением.
- Лоток не пересекает fixed fixtures и оставляет снизу/по бокам клетку воздуха;
  бонусы не лежат на fixtures/зонах механик и держат дистанцию не менее 4 клеток.
- Частицы завершённого уровня очищаются до появления следующей карты.
- Подвал появляется с вероятностью 8% на уровнях 9–19 и одним взаимоисключающим броском 10% DFS + 8% corridor на 20+.
- Паника начинается при `urge / maxUrge > 0.75`, переходит в critical на 85% и imminent на 95%; авария остаётся при `urge >= maxUrge`.
- Для каждой локации есть обычная тема, pressure ×1.10 с исходным порядком нот и reverse panic ×1.38; переход сохраняет музыкальную долю.
- Визуальные лица `44×44` не меняют collision-box кота и хозяина `36×36`; третий combo-hit останавливает симуляцию ровно на 3 ticks.
- Таблетка снижает срочность по фазам игры, не уводя значение ниже 0.
- 3 попадания подряд вызывают combo, `owner.flee()` и последующую очистку следов после бегства.
- `DIFF` содержит только честные профили `normal` и `chaos`; обучение использует Normal-физику через отдельный `gameMode`.
- Карты трёх экранов обучения не зависят от seed; поимки, аварии и выстрелы в обучении не меняют обычную статистику.
- Бонусы `life` и `catnip` появляются только с нужных уровней, жизнь не чаще 1 раза за уровень.
- На `5/5` гарантированы `pill` и контрольный бонус; `life` чаще при низких жизнях и реже при высоких.
- Хозяин и кот 36x36, `GRID === 40`, оба проходят через 1-клеточные щели.
- Коридорный подвал не оставляет одноклеточные ложные проходы; путь проверяется до свободной клетки у входа в лоток.
- Grid-node движение хозяина сохраняет `moveProgress` монотонным.
- `nextNode` не совпадает с `currentNode`; self-loop узлы пропускаются.
- Repath hysteresis использует `lastRepathGoalCell`, `repathMinDist` и `plannedGoalStillClose`.
- Старые steering-поля (`pathSegments`, `segmentIndex`, `stuckTimer`, `driftAngle`) не возвращаются.

## Play-Feel Checks

`tests/integration/play-feel-regression.test.js` фиксирует сценарии, которые раньше легко ломались визуально:

- открытая погоня должна давать уверенный прогресс без частой смены направления;
- движение в подвале по горизонтальному коридору должно оставаться на оси;
- паника на 95% срочности должна быть сильнее, чем на 80%;
- combo из 3 попаданий должно отправлять хозяина в бегство и очищаться после таймера.

## Когда расширять покрытие

- Любая правка поведения хозяина — `js/owner.js`, его AI/восприятия/навигации,
  скорости, реакций или влияющих на него правил локаций — требует как минимум
  `tests/owner-grid.test.js`, релевантный integration-test и завершающий полный
  `npm run test:monte-carlo`. Owner Monte Carlo обязан пройти и открытое
  преследование, и патруль обеих карт Подвала.
- Любая правка генерации уровня требует `tests/level.test.js`, `tests/grid.test.js`, проверки подвала и обычной reachability-проверки от спавна до лотка.
- Любая правка баланса сложности требует `tests/config.test.js`, `tests/player.test.js` и интеграционных сценариев срочности.
- Любая новая механика бонуса требует unit-теста бонуса, pickup-теста игрока и хотя бы одного интеграционного сценария.
- Любая правка обучения требует `tests/tutorial.test.js`, релевантные `game/player/owner/touch`-тесты и сценарный smoke-test во встроенном браузере.
- Любая правка HUD требует `tests/hud.test.js` и browser screenshots обычного, tutorial, panic и touch-состояний.
- Любая правка формата забега требует `tests/run.test.js`, проверки внутренней победы Campaign L25, перехода Endless L25→L26, стартового меню desktop/touch и межактового выбора.
- Для touch screenshot на desktop используется `?touch=1`: проверить старт,
  playing, panic, safe corridor HUD, карточку правила на `1/5` и пик `5/5` без
  повторной карточки в landscape.
