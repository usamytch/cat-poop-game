import { GameClock } from "./game-clock.js";
import { installGameStateRuntime } from "./game-state.js";
import { installGameEventsRuntime } from "./game-events.js";

// Переходный ESM bootstrap: новые runtime-границы принадлежат модулям, а
// classic scripts получают совместимые globals до запуска игрового цикла.
globalThis.GameClock = GameClock;
installGameStateRuntime(globalThis);
installGameEventsRuntime(globalThis);

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

await loadClassicScript("js/game-event-handlers.js?v=1");
await loadClassicScript("js/game.js?v=18");
