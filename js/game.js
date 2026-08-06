// ==========================================
// GAME — state, stats, input, loop
// ==========================================

// ===== СОСТОЯНИЕ =====
let score = 0;
let level = 1;
let difficulty = "normal";
let lives = 3;
let lifeLostTimer = 0;   // обратный отсчёт перед возобновлением
let lifeLostReason = ""; // "accident" | "caught"
let pausedFromState = null;
let pauseReason = "";    // "manual" | "hidden" | "blur"

// ===== ИГРОВОЕ ВРЕМЯ =====
// Вся механика проекта настроена в единицах «кадр при 60 FPS». Fixed timestep
// сохраняет этот баланс на дисплеях 60/120/144+ Гц, не ограничивая частоту draw().
const gameClock = new GameClock({
  simulationHz: 60,
  maxFrameDeltaMs: 100,
  maxStepsPerFrame: 5,
});
const SIMULATION_HZ = gameClock.simulationHz;
const SIMULATION_STEP_MS = gameClock.stepMs;
const MAX_FRAME_DELTA_MS = gameClock.maxFrameDeltaMs;
const MAX_SIMULATION_STEPS = gameClock.maxStepsPerFrame;
const SIMULATION_EPSILON_MS = gameClock.epsilonMs;

let simulationLastTimestamp = null;
let simulationAccumulatorMs = 0;
let droppedSimulationTimeMs = 0;
let simulationTimeMs = 0;
let activeReplayScenario = null;

function getSimulationTick() {
  return Math.max(0, Math.round(simulationTimeMs / SIMULATION_STEP_MS));
}

function getNextSimulationTick() {
  return getSimulationTick() + 1;
}

function setGameState(nextState, metadata = {}) {
  return transitionGameState(nextState, { tick: getSimulationTick(), ...metadata });
}

function resetSimulationClock(timestamp = null) {
  gameClock.reset(timestamp);
  _syncSimulationClockCompatState();
}

function _syncSimulationClockCompatState() {
  simulationLastTimestamp = gameClock.lastTimestamp;
  simulationAccumulatorMs = gameClock.accumulatorMs;
  droppedSimulationTimeMs = gameClock.droppedTimeMs;
}

function clearInputState() {
  for (const key in keys) setGameplayInputKey(key, false);
}

function debugJumpToLevel(targetLevel, forcedLocationKey) {
  level = targetLevel;
  cheatLocationKey = forcedLocationKey || "";
  player.urge = 0;
  poopProgress = 0;
  isPooping = false;
  litterCueStep = -1;
  resetFeedbackState();
  generateLevel();
  syncLocationMelody();
  owner.activate();
  levelMessageTimer = 180;
}

function pauseGame(reason = "manual") {
  if (gameState === GameState.PAUSED) return false;
  if (gameState !== GameState.PLAYING && gameState !== GameState.LIFE_LOST) return false;

  pausedFromState = gameState;
  pauseReason = reason;
  setGameState(GameState.PAUSED, { reason });
  clearInputState();
  resetSimulationClock();
  pauseAudio();
  return true;
}

function resumeGame() {
  if (gameState !== GameState.PAUSED) return false;

  const resumeState = pausedFromState || GameState.PLAYING;
  setGameState(resumeState, { reason: "resume", pauseReason });
  pausedFromState = null;
  pauseReason = "";
  clearInputState();
  resetSimulationClock();
  resumeAudio();
  return true;
}

// ===== НАВИГАЦИЯ CANVAS-ЭКРАНОВ =====
// Геометрия едина для renderer, мыши и touch. Любая нарисованная кнопка
// получает такую же прямоугольную hit-зону во всех способах ввода.
const START_MENU_LAYOUT = {
  modes: ["tutorial", "normal", "chaos"].map((key, i) => ({
    type:"mode", key, x:135+i*320, y:250, w:290, h:82,
  })),
  formats: ["campaign", "endless"].map((key, i) => ({
    type:"format", key, x:295+i*320, y:400, w:290, h:76,
  })),
  play: { type:"play", x:460, y:516, w:280, h:56 },
};

const SCREEN_UI_LAYOUT = {
  actContinue: { type:"actContinue", x:410, y:350, w:380, h:64 },
  actHabits: [0, 1, 2].map(i => ({
    type:"habit", index:i, x:126+i*324, y:270, w:300, h:224,
  })),
  pauseResume: { type:"resume", x:430, y:480, w:340, h:60 },
  pauseExitTutorial: { type:"exitTutorial", x:470, y:556, w:260, h:56 },
  lifeLostContinue: { type:"respawn", x:430, y:478, w:340, h:60 },
  tutorialContinue: { type:"finishTutorial", x:420, y:415, w:360, h:60 },
  replay: { type:"replay", x:190, y:540, w:240, h:54 },
  exportTelemetry: { type:"exportTelemetry", x:480, y:540, w:240, h:54 },
  menu: { type:"menu", x:770, y:540, w:240, h:54 },
};

let startMenuFocus = "mode"; // "mode" | "format" | "play"
let startMenuHover = ""; // id наведённой Canvas-кнопки на любом экране

function _setStartMenuMode(mode) {
  gameMode = mode;
  difficulty = mode === "chaos" ? "chaos" : "normal";
  if (gameMode === "tutorial" && startMenuFocus === "format") startMenuFocus = "mode";
}

function _startMenuRows() {
  return gameMode === "tutorial" ? ["mode", "play"] : ["mode", "format", "play"];
}

function _moveStartMenuFocus(delta) {
  const rows = _startMenuRows();
  const index = Math.max(0, rows.indexOf(startMenuFocus));
  startMenuFocus = rows[clamp(index + delta, 0, rows.length - 1)];
}

function _changeStartMenuChoice(delta) {
  if (startMenuFocus === "mode") {
    const order = ["tutorial", "normal", "chaos"];
    const index = Math.max(0, order.indexOf(gameMode));
    _setStartMenuMode(order[(index + delta + order.length) % order.length]);
    return;
  }
  if (startMenuFocus === "format" && gameMode !== "tutorial") {
    if (delta < 0) runMode = "campaign";
    else if (runProfile.unlocks.endless) runMode = "endless";
  }
}

function _activateStartMenuFocus() {
  if (startMenuFocus === "play") {
    startGame();
    return;
  }
  const rows = _startMenuRows();
  const index = rows.indexOf(startMenuFocus);
  startMenuFocus = rows[Math.min(index + 1, rows.length - 1)];
}

function _startMenuTargetAt(x, y) {
  return _targetAt([
    ...START_MENU_LAYOUT.modes,
    ...START_MENU_LAYOUT.formats,
    START_MENU_LAYOUT.play,
  ], x, y);
}

function _startMenuTargetId(target) {
  if (!target) return "";
  if (target.key) return target.type + ":" + target.key;
  if (Number.isInteger(target.index)) return target.type + ":" + target.index;
  return target.type;
}

function _isStartMenuTargetEnabled(target) {
  if (!target) return false;
  if (target.type === "format" && gameMode === "tutorial") return false;
  if (target.type === "format" && target.key === "endless" && !runProfile.unlocks.endless) return false;
  return true;
}

function _canvasPointFromMouse(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}

function _targetAt(targets, x, y) {
  return targets.find(target =>
    x >= target.x && x <= target.x + target.w &&
    y >= target.y && y <= target.y + target.h
  ) || null;
}

function getScreenUiTargets() {
  if (gameState === GameState.START) {
    return [
      ...START_MENU_LAYOUT.modes,
      ...START_MENU_LAYOUT.formats,
      START_MENU_LAYOUT.play,
    ];
  }
  if (gameState === GameState.ACT_COMPLETE) {
    return currentHabitChoices.length === 0
      ? [SCREEN_UI_LAYOUT.actContinue]
      : SCREEN_UI_LAYOUT.actHabits.slice(0, currentHabitChoices.length);
  }
  if (gameState === GameState.PAUSED) {
    return isTutorialActive()
      ? [SCREEN_UI_LAYOUT.pauseResume, SCREEN_UI_LAYOUT.pauseExitTutorial]
      : [SCREEN_UI_LAYOUT.pauseResume];
  }
  if (gameState === GameState.LIFE_LOST) return [SCREEN_UI_LAYOUT.lifeLostContinue];
  if (gameState === GameState.TUTORIAL_COMPLETE) return [SCREEN_UI_LAYOUT.tutorialContinue];
  if (gameState === GameState.WIN || gameState === GameState.LOSE ||
      gameState === GameState.CAUGHT || gameState === GameState.ACCIDENT) {
    return [SCREEN_UI_LAYOUT.replay, SCREEN_UI_LAYOUT.exportTelemetry, SCREEN_UI_LAYOUT.menu];
  }
  return [];
}

function getScreenUiTargetAt(x, y) {
  return _targetAt(getScreenUiTargets(), x, y);
}

function isScreenUiTargetEnabled(target) {
  if (!target) return false;
  if (gameState === GameState.START) return _isStartMenuTargetEnabled(target);
  if (target.type === "habit") return !!currentHabitChoices[target.index];
  return true;
}

function activateScreenUiTarget(target) {
  if (!isScreenUiTargetEnabled(target)) return false;

  if (target.type === "mode") {
    _setStartMenuMode(target.key);
    startMenuFocus = "mode";
  } else if (target.type === "format") {
    runMode = target.key;
    startMenuFocus = "format";
  } else if (target.type === "play") {
    startMenuFocus = "play";
    startGame();
  } else if (target.type === "habit") {
    chooseActHabit(target.index);
  } else if (target.type === "actContinue") {
    chooseActHabit(0);
  } else if (target.type === "resume") {
    resumeGame();
  } else if (target.type === "exitTutorial") {
    exitTutorialToMenu();
  } else if (target.type === "respawn") {
    respawnPlayer();
  } else if (target.type === "finishTutorial") {
    finishTutorialToMenu();
  } else if (target.type === "replay") {
    const replayRunSeed = globalSeed;
    startGame(replayRunSeed);
  } else if (target.type === "exportTelemetry") {
    downloadSessionTelemetry();
  } else if (target.type === "menu") {
    setGameState(GameState.START, { reason: "menu" });
  } else {
    return false;
  }

  return true;
}

function _updateScreenUiHover(x, y) {
  const target = getScreenUiTargetAt(x, y);
  startMenuHover = isScreenUiTargetEnabled(target) ? _startMenuTargetId(target) : "";
  if (canvas.style) canvas.style.cursor = startMenuHover ? "pointer" : "default";
}

// Mouse events остаются включёнными и на гибридных touch-ноутбуках.
canvas.addEventListener("mousemove", event => {
  const point = _canvasPointFromMouse(event);
  _updateScreenUiHover(point.x, point.y);
});
canvas.addEventListener("mouseleave", () => {
  startMenuHover = "";
  if (canvas.style) canvas.style.cursor = "default";
});
canvas.addEventListener("click", event => {
  const point = _canvasPointFromMouse(event);
  activateScreenUiTarget(getScreenUiTargetAt(point.x, point.y));
  _updateScreenUiHover(point.x, point.y);
});

// ===== КЛАВИШИ =====
const keys = {};

function setGameplayInputKey(key, active, tick = getNextSimulationTick()) {
  const next = !!active;
  if (Object.prototype.hasOwnProperty.call(keys, key) && !!keys[key] === next) return false;
  keys[key] = next;
  sessionTelemetry.recordInput(key, next, tick);
  return true;
}

function getSessionTelemetryContext() {
  return { currentTick: getSimulationTick(), simulationHz: SIMULATION_HZ };
}

function exportSessionTelemetry() {
  return sessionTelemetry.exportJSON(getSessionTelemetryContext());
}

function downloadSessionTelemetry() {
  if (!sessionTelemetry.session) return null;
  const json = exportSessionTelemetry();
  if (typeof Blob === "undefined" || typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function" || !document.body) return json;

  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `cat-poop-session-${globalSeed}.json`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return json;
}

function replaySessionScenario(input) {
  const scenario = sessionTelemetry.parseScenario(input);
  gameMode = scenario.gameMode;
  difficulty = scenario.difficulty;
  runMode = scenario.runMode;
  startGame(scenario.seed, scenario);
  return scenario;
}

function applyReplayScenarioInputs() {
  if (!activeReplayScenario) return;
  const tick = getSimulationTick();
  const actions = activeReplayScenario.actions;
  while (activeReplayScenario.index < actions.length &&
         actions[activeReplayScenario.index].tick <= tick) {
    const action = actions[activeReplayScenario.index];
    if ((action.type === "habit" || action.type === "actContinue") &&
        gameState !== GameState.ACT_COMPLETE) return;
    activeReplayScenario.index++;
    if (action.type === "key") setGameplayInputKey(action.key, action.active, action.tick);
    else if (action.type === "shoot") shootPoop(action.tick);
    else if (action.type === "habit") chooseActHabit(action.index);
    else if (action.type === "actContinue") chooseActHabit(0);
  }
  if (activeReplayScenario.index >= actions.length) activeReplayScenario = null;
}

window.addEventListener("keydown", e => {
  if ((e.key === "q" || e.key === "Q") && gameState === GameState.PAUSED && isTutorialActive()) {
    e.preventDefault();
    exitTutorialToMenu();
    return;
  }
  if (e.key === "Escape" || e.key === "p" || e.key === "P") {
    e.preventDefault();
    if (gameState === GameState.PAUSED) resumeGame();
    else pauseGame("manual");
    return;
  }
  setGameplayInputKey(e.key, true);
  // F — пять секунд измерять frame pacing и CPU update+draw (debug only).
  if (e.key === "f" || e.key === "F") {
    const locationKey = typeof currentLocation !== "undefined" ? currentLocation.key : "none";
    const panic = player.urge / player.maxUrge > 0.75 ? "panic" : "calm";
    perfMonitor.start(`${gameState}:${difficulty}:L${level}:${locationKey}:${panic}`);
    return;
  }
  // M — мьют работает в любом состоянии игры
  if (e.key === "m" || e.key === "M") {
    toggleMute();
    return;
  }
  // J — локальный JSON-экспорт текущего playtest. Никаких сетевых запросов.
  if (e.key === "j" || e.key === "J") {
    downloadSessionTelemetry();
    return;
  }
  if (gameState === GameState.START) {
    if (e.key === "1") { _setStartMenuMode("tutorial"); startMenuFocus = "mode"; }
    if (e.key === "2") { _setStartMenuMode("normal"); startMenuFocus = "mode"; }
    if (e.key === "3") { _setStartMenuMode("chaos"); startMenuFocus = "mode"; }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      _moveStartMenuFocus(e.key === "ArrowDown" ? 1 : -1);
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      _changeStartMenuChoice(e.key === "ArrowRight" ? 1 : -1);
    }
    if ((e.key === "e" || e.key === "E") && gameMode !== "tutorial" && runProfile.unlocks.endless) {
      runMode = runMode === "campaign" ? "endless" : "campaign";
      startMenuFocus = "format";
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      _activateStartMenuFocus();
    }
    // QA: Shift+C — сразу открыть финальный CATSTOCK set-piece.
    if (e.key === "C") {
      gameMode = "normal";
      difficulty = "normal";
      startGame();
      debugJumpToLevel(25, "country");
    }
    // Чит-код: Shift+B (латинская) — форсировать подвал (corridor)
    if (e.key === "B") {
      cheatBasement = true;
      gameMode = "normal";
      difficulty = "normal";
      level = 9;
      startGame();
    }
    // Чит-код: Shift+D (латинская) — форсировать подвал (DFS-лабиринт)
    if (e.key === "D") {
      cheatDfs = true;
      gameMode = "normal";
      difficulty = "normal";
      level = 20;
      startGame();
    }
  } else if (gameState === GameState.PLAYING) {
    if (e.key === " " || e.key === "x" || e.key === "X") shootPoop();
    // Debug/QA: Shift+T — перейти к следующему экрану активного обучения.
    if (e.key === "T" && isTutorialActive()) { completeTutorialStage(); return; }
    // Debug: Shift+G — переключить steering overlay
    if (e.key === "G") { _debugSteering = !_debugSteering; }
    // QA: Shift+U — пройти три sensory-ступени без ожидания полного таймера.
    if (e.key === "U") {
      const ratio=player.urge/player.maxUrge;
      player.urge=player.maxUrge*(ratio<0.80 ? 0.80 : ratio<0.90 ? 0.90 : 0.96);
    }
    // QA: Shift+O — поставить кота на лоток для проверки позы/прогресса/звука.
    if (e.key === "O") {
      player.x=litterBox.x+litterBox.width/2-player.size/2;
      player.y=litterBox.y+litterBox.height/2-player.size/2;
      poopProgress=0; isPooping=false; litterCueStep=-1;
    }
    // QA: Shift+H — подтверждённое попадание без ожидания перезарядки.
    if (e.key === "H" && owner.active) {
      poops.push({x:owner.x+owner.width/2,y:owner.y+owner.height/2,dx:0,dy:0,r:POOP_RADIUS,alive:true,trail:[]});
      updatePoops();
    }
    // QA: Shift+L — следующий авторский set-piece (5/5 каждой локации).
    if (e.key === "L") {
      const peaks = [5, 10, 15, 20, 25];
      let next = peaks.find(value => value > level);
      if (!next) next = peaks[0];
      debugJumpToLevel(next, getLevelProgression(next).locationTheme.key);
      return;
    }
    // QA: Shift+A — завершить текущий акт и открыть реальный межактовый экран.
    if (e.key === "A" && !isTutorialActive()) {
      const peakLevel = Math.ceil(level / ACT.length) * ACT.length;
      if (level !== peakLevel) debugJumpToLevel(peakLevel, getLevelProgression(peakLevel).locationTheme.key);
      completeScoredLevel();
      return;
    }
    if (e.key === "C") { debugJumpToLevel(25, "country"); return; }
    // Чит-код: Shift+B — телепорт в подвал (corridor) без сброса счёта/жизней
    if (e.key === "B") {
      cheatBasement = true;
      level = Math.max(level, 9);
      generateLevel();
      syncLocationMelody();
      owner.activate();
      levelMessageTimer = 180;
    }
    // Чит-код: Shift+D — телепорт в подвал (DFS) без сброса счёта/жизней
    if (e.key === "D") {
      cheatDfs = true;
      level = Math.max(level, 20);
      generateLevel();
      syncLocationMelody();
      owner.activate();
      levelMessageTimer = 180;
    }
  } else if (gameState === GameState.LIFE_LOST) {
    // Enter/пробел — пропустить ожидание и сразу возобновить
    if (e.key === "Enter" || e.key === " ") respawnPlayer();
  } else if (gameState === GameState.PAUSED) {
    if (e.key === "Enter" || e.key === " ") resumeGame();
  } else if (gameState === GameState.TUTORIAL_COMPLETE) {
    if (e.key === "Enter" || e.key === " ") finishTutorialToMenu();
  } else if (gameState === GameState.ACT_COMPLETE) {
    if (e.key === "1") chooseActHabit(0);
    if (e.key === "2") chooseActHabit(1);
    if (e.key === "3") chooseActHabit(2);
    if ((e.key === "Enter" || e.key === " ") && currentHabitChoices.length === 0) chooseActHabit(0);
  } else if (gameState === GameState.WIN || gameState === GameState.LOSE ||
             gameState === GameState.CAUGHT || gameState === GameState.ACCIDENT) {
    if (e.key === "r" || e.key === "R") {
      const replayRunSeed = globalSeed;
      startGame(replayRunSeed);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      setGameState(GameState.START, { reason: "terminalEnter" });
    }
  }
});
window.addEventListener("keyup", e => { setGameplayInputKey(e.key, false); });
window.addEventListener("blur", () => { pauseGame("blur"); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame("hidden");
});

// ===== СТАРТ ИГРЫ =====
function startGame(seedOverride = null, replayScenario = null) {
  sessionTelemetry.reset();
  clearInputState();
  globalSeed = Number.isInteger(seedOverride)
    ? seedOverride & 0x7FFFFFFF
    : Date.now() & 0x7FFFFFFF;
  score = 0; level = 1; lives = 3;
  if (runMode === "endless" && !runProfile.unlocks.endless && !replayScenario) runMode = "campaign";
  difficulty = gameMode === "chaos" ? "chaos" : "normal";
  resetRunProgress();
  player.urge = 0; player.pooping = false; player.poopTimer = 0;
  player.visualMotion = 0; player.visualDirX = 1; player.visualDirY = 0;
  poops.length = 0; overlayParticles.length = 0; comboPopups.length = 0; pawTrails.length = 0;
  comboCount = 0; comboTimer = 0;
  lastDir.x = 1; lastDir.y = 0;
  speedBoostTimer = 0; yarnFreezeTimer = 0;
  shootCooldown = 0; panicShake = 0; alarmTimer = 0;
  panicFlashAlpha = 0; panicFlashTimer = 0;
  puddleAlpha = 0;
  poopProgress = 0; isPooping = false; litterCueStep = -1;
  resetFeedbackState();
  pausedFromState = null; pauseReason = "";
  simulationTimeMs = 0;
  resetSimulationClock();
  activeReplayScenario = replayScenario
    ? { actions: replayScenario.actions, index: 0 }
    : null;
  sessionTelemetry.start({
    seed: globalSeed,
    gameMode,
    difficulty,
    runMode,
    replay: !!replayScenario,
  });
  setGameState(GameState.PLAYING, { reason: "startGame" });
  if (gameMode === "tutorial") {
    startTutorial();
  } else {
    tutorialState.active = false;
    generateLevel();
    runActMetrics.startTimeMs = simulationTimeMs;
    owner.activate();
  }
  sndMeow();
  stopPanicMelody();
  startMelody();
}

// ===== ВОЗОБНОВЛЕНИЕ ПОСЛЕ ПОТЕРИ ЖИЗНИ =====
function respawnPlayer() {
  const b = getPlayBounds();
  player.x = b.left + 60;
  player.y = b.top + (b.bottom - b.top) / 2 - player.size / 2;
  player.urge = 0; player.pooping = false; player.poopTimer = 0;
  player.visualMotion = 0; player.visualDirX = 1; player.visualDirY = 0;
  poops.length = 0; pawTrails.length = 0;
  comboCount = 0; comboTimer = 0;
  speedBoostTimer = 0; yarnFreezeTimer = 0;
  shootCooldown = 0; panicShake = 0; alarmTimer = 0;
  panicFlashAlpha = 0; panicFlashTimer = 0;
  puddleAlpha = 0;
  poopProgress = 0; isPooping = false; litterCueStep = -1;
  resetFeedbackState();
  owner.activate();
  sndMeow();
  setGameState(GameState.PLAYING, { reason: "respawn" });
  startMelody();
}

// ===== ОБНОВЛЕНИЕ =====
function update() {
  if (gameState === GameState.PAUSED) return;
  if (gameState === GameState.LIFE_LOST) {
    updateOverlayParticles();
    updateComboPopups();
    lifeLostTimer--;
    if (lifeLostTimer <= 0) respawnPlayer();
    return;
  }
  if (gameState !== GameState.PLAYING) {
    if (gameState === GameState.ACT_COMPLETE) applyReplayScenarioInputs();
    if (gameState !== GameState.PLAYING) {
      updateOverlayParticles();
      updateComboPopups();
      overlayTimer++;
      return;
    }
  }
  if (consumeFeedbackHitStopTick()) return;
  updateFeedbackTimers();
  simulationTimeMs += SIMULATION_STEP_MS;
  applyReplayScenarioInputs();
  player.update();
  updateLocationRule();
  owner.update();
  updatePoops();
  updateBonuses();
  updateObstacles();
  updatePawTrails();
  updateOverlayParticles();
  updateComboPopups();
  updateTutorial();
  if (levelMessageTimer > 0) levelMessageTimer--;
}

// ===== ИГРОВОЙ ЦИКЛ =====
function advanceSimulation(timestamp) {
  const steps = gameClock.advance(timestamp, update);
  _syncSimulationClockCompatState();
  return steps;
}

function gameLoop(timestamp) {
  const measuringPerformance = perfMonitor.enabled;
  if (measuringPerformance) perfMonitor.beginFrame(timestamp);
  const simulationSteps = advanceSimulation(timestamp);
  if (measuringPerformance) perfMonitor.recordSimulationSteps(simulationSteps);
  draw();
  if (measuringPerformance) perfMonitor.endFrame();
  requestAnimationFrame(gameLoop);
}

// ===== ИНИЦИАЛИЗАЦИЯ =====
generateLevel();
resetSimulationClock();
requestAnimationFrame(gameLoop);
