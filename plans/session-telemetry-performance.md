# Session telemetry — performance before/after

Дата: 6 августа 2026. Один браузер, одна машина и одна 120 Гц сессия.
Benchmark: встроенный 5-секундный `perfMonitor`, без DevTools profiler.

| Сцена | Версия | FPS / sim Hz | Frame P95 / P99 / max | CPU mean / P95 / P99 / max | >20 ms / >33.4 ms |
|---|---|---|---|---|---|
| Normal L1, calm | до | 120.0 / 60.2 | 9.3 / 9.4 / 9.4 ms | 0.245 / 0.4 / 0.5 / 0.8 ms | 0 / 0 |
| Normal L1, calm | после | 120.0 / 60.0 | 9.3 / 9.4 / 9.4 ms | 0.249 / 0.4 / 0.5 / 0.6 ms | 0 / 0 |
| DFS L20, calm | до | 120.0 / 60.0 | 9.3 / 9.4 / 9.4 ms | 0.283 / 0.5 / 0.6 / 1.0 ms | 0 / 0 |
| DFS L20, calm | после | 120.0 / 60.1 | 9.3 / 9.4 / 9.4 ms | 0.295 / 0.5 / 0.6 / 0.8 ms | 0 / 0 |

Средний CPU изменился примерно на +1.5% в спокойной сцене и +4.0% в DFS,
что находится внутри шума короткого browser-замера. Более важные хвосты P95 и
P99 не изменились; длинных кадров нет. Performance regression не обнаружена.

## Почему стоимость ограничена

- production buffers фиксированы: 4096 событий, 32768 input actions и 512
  level reports;
- переполнение перезаписывает старейшую запись без роста backing array;
- 100 000-event unit soak проверяет capacity и dropped counters;
- обычный update выполняет только проверку `activeReplayScenario`; сериализация,
  snapshot и обход буферов происходят исключительно по ручному экспорту;
- записи создаются только по доменному событию, state transition или реальному
  изменению клавиши, а не каждый simulation/render frame.

Browser smoke дополнительно прошёл запуск, L1, DFS L20, победный экран на
desktop и touch viewport 844×390. Три финальные кнопки полностью помещаются,
между ними больше 16 px; console errors/warnings отсутствуют.
