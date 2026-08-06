import { GameClock } from "./game-clock.js";

// Первый ESM-остров проекта. Пока остальные файлы остаются classic scripts,
// bootstrap публикует одну явную границу и только затем загружает game.js.
globalThis.GameClock = GameClock;

const gameScript = document.createElement("script");
gameScript.src = "js/game.js?v=17";
gameScript.async = false;
document.body.appendChild(gameScript);
