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

let simulationTimeMs = 0;
let activeReplayScenario = null;

function getSimulationTick() {
  return Math.max(0, Math.round(simulationTimeMs / SIMULATION_STEP_MS));
}

function getNextSimulationTick() {
  return getSimulationTick() + 1;
}

function setGameState(nextState, metadata = {}) {
  const previousState = gameState;
  const result = transitionGameState(nextState, { tick: getSimulationTick(), ...metadata });
  if (nextState === GameState.ACT_COMPLETE && previousState !== GameState.ACT_COMPLETE) {
    actHabitSelectionIndex = 0;
    startMenuHover = "";
  }
  return result;
}

function resetSimulationClock(timestamp = null) {
  gameClock.reset(timestamp);
}

function clearInputState() {
  for (const key in keys) setGameplayInputKey(key, false);
}

function debugJumpToLevel(targetLevel, forcedLocationKey) {
  _resetTransientRunEffects();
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
  titleY: 96,
  subtitleY: 144,
  recordY: 184,
  statsY: 224,
  modeLabelY: 272,
  modes: ["tutorial", "normal", "chaos"].map((key, i) => ({
    type:"mode", key, x:135+i*320, y:304, w:290, h:96,
  })),
  play: { type:"play", x:450, y:440, w:300, h:64 },
  primaryHintY: 568,
  secondaryHintY: 608,
};

const ACT_HABIT_CARD_LAYOUT = { y:270, w:300, h:224, gap:24 };

function getActHabitCardTargets(count = 3) {
  const safeCount = clamp(Math.floor(count), 0, 3);
  const totalWidth = safeCount * ACT_HABIT_CARD_LAYOUT.w +
    Math.max(0, safeCount - 1) * ACT_HABIT_CARD_LAYOUT.gap;
  const startX = (WORLD.width - totalWidth) / 2;
  return Array.from({ length:safeCount }, (_, index) => ({
    type:"habit",
    index,
    x:startX + index * (ACT_HABIT_CARD_LAYOUT.w + ACT_HABIT_CARD_LAYOUT.gap),
    y:ACT_HABIT_CARD_LAYOUT.y,
    w:ACT_HABIT_CARD_LAYOUT.w,
    h:ACT_HABIT_CARD_LAYOUT.h,
  }));
}

const SCREEN_UI_LAYOUT = {
  actContinue: { type:"actContinue", x:410, y:350, w:380, h:64 },
  pauseResume: { type:"resume", x:430, y:480, w:340, h:60 },
  pauseExitTutorial: { type:"exitTutorial", x:470, y:556, w:260, h:56 },
  lifeLostContinue: { type:"respawn", x:430, y:478, w:340, h:60 },
  tutorialContinue: { type:"finishTutorial", x:420, y:415, w:360, h:60 },
  replay: { type:"replay", x:330, y:540, w:240, h:54 },
  menu: { type:"menu", x:630, y:540, w:240, h:54 },
};

let startMenuHover = ""; // id наведённой Canvas-кнопки на любом экране
let actHabitSelectionIndex = 0;

function _setStartMenuMode(mode) {
  gameMode = mode;
  difficulty = mode === "chaos" ? "chaos" : "normal";
}

function _changeStartMenuChoice(delta) {
  const order = ["tutorial", "normal", "chaos"];
  const index = Math.max(0, order.indexOf(gameMode));
  _setStartMenuMode(order[(index + delta + order.length) % order.length]);
}

function _changeActHabitSelection(delta) {
  const count = currentHabitChoices.length;
  if (count === 0) return false;
  const current = clamp(actHabitSelectionIndex, 0, count - 1);
  actHabitSelectionIndex = (current + delta + count) % count;
  startMenuHover = "";
  return true;
}

function _startSelectedMode() {
  runMode = "endless";
  startGame();
}

function _startMenuTargetId(target) {
  if (!target) return "";
  if (target.key) return target.type + ":" + target.key;
  if (Number.isInteger(target.index)) return target.type + ":" + target.index;
  return target.type;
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
      START_MENU_LAYOUT.play,
    ];
  }
  if (gameState === GameState.ACT_COMPLETE) {
    return currentHabitChoices.length === 0
      ? [SCREEN_UI_LAYOUT.actContinue]
      : getActHabitCardTargets(currentHabitChoices.length);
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
    return [SCREEN_UI_LAYOUT.replay, SCREEN_UI_LAYOUT.menu];
  }
  return [];
}

function getScreenUiTargetAt(x, y) {
  return _targetAt(getScreenUiTargets(), x, y);
}

function isScreenUiTargetEnabled(target) {
  if (!target) return false;
  if (gameState === GameState.START) return true;
  if (target.type === "habit") return !!currentHabitChoices[target.index];
  return true;
}

function activateScreenUiTarget(target) {
  if (!isScreenUiTargetEnabled(target)) return false;

  if (target.type === "mode") {
    _setStartMenuMode(target.key);
  } else if (target.type === "play") {
    _startSelectedMode();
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
  } else if (target.type === "menu") {
    runMode = "endless";
    setGameState(GameState.START, { reason: "menu" });
  } else {
    return false;
  }

  return true;
}

function _updateScreenUiHover(x, y) {
  const target = getScreenUiTargetAt(x, y);
  startMenuHover = isScreenUiTargetEnabled(target) ? _startMenuTargetId(target) : "";
  if (gameState === GameState.ACT_COMPLETE && target && target.type === "habit" &&
      currentHabitChoices[target.index]) {
    actHabitSelectionIndex = target.index;
  }
  if (canvas.style) canvas.style.cursor = startMenuHover ? "pointer" : "default";
}

// Mouse events остаются включёнными и на гибридных touch-ноутбуках.
canvas.addEventListener("mousemove", event => {
  const point = canvasPoint(event);
  _updateScreenUiHover(point.x, point.y);
});
canvas.addEventListener("mouseleave", () => {
  startMenuHover = "";
  if (canvas.style) canvas.style.cursor = "default";
});
canvas.addEventListener("click", event => {
  const point = canvasPoint(event);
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

function movementKey(e) {
  if (/^Key[WASD]$/.test(e.code)) return e.code[3].toLowerCase();
  if (/^[wasd]$/i.test(e.key)) return e.key.toLowerCase();
  return /^Arrow(Left|Right|Up|Down)$/.test(e.key) ? e.key : null;
}

function handleQaJump(code) {
  if (gameState !== GameState.START && (gameState !== GameState.PLAYING || isTutorialActive())) return false;
  if (code !== "KeyB" && code !== "KeyD" && code !== "KeyC") return false;
  cheatBasement = code === "KeyB";
  cheatDfs = code === "KeyD";
  const target = cheatBasement ? BASEMENT.corridorMinLevel : cheatDfs ? BASEMENT.dfsMinLevel : 25;
  const theme = code === "KeyC" ? "country" : "";
  if (gameState === GameState.START) {
    gameMode = "normal";
    cheatLocationKey = theme;
    startGame(null, null, target);
  } else {
    debugJumpToLevel(theme ? target : Math.max(level, target), theme);
  }
  sessionTelemetry.modified = true;
  return true;
}

window.addEventListener("keydown", e => {
  const qa = isQaMode();
  if (qa && e.code === "KeyJ" && e.ctrlKey && e.altKey && e.shiftKey) {
    e.preventDefault();
    if (!e.repeat) downloadSessionTelemetry();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const shoot = e.key === " " || e.key === "x" || e.key === "X";
  if (e.repeat && !(gameState === GameState.PLAYING && shoot)) return;
  const command = qa && e.shiftKey ? e.code : "";
  if (command && handleQaJump(command)) return;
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
  // F — пять секунд измерять frame pacing и CPU update+draw (debug only).
  if (qa && (e.key === "f" || e.key === "F")) {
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
  if (gameState === GameState.START) {
    if (e.key === "1") _setStartMenuMode("tutorial");
    if (e.key === "2") _setStartMenuMode("normal");
    if (e.key === "3") _setStartMenuMode("chaos");
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      _changeStartMenuChoice(e.key === "ArrowRight" ? 1 : -1);
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      _startSelectedMode();
    }
  } else if (gameState === GameState.PLAYING) {
    if (shoot) shootPoop();
    if (command === "KeyU" || command === "KeyO" || command === "KeyH" ||
        (command === "KeyT" && isTutorialActive()) ||
        ((command === "KeyA" || command === "KeyL") && !isTutorialActive())) {
      sessionTelemetry.modified = true;
    }
    // Debug/QA: Shift+T — перейти к следующему экрану активного обучения.
    if (command === "KeyT" && isTutorialActive()) { completeTutorialStage(); return; }
    // Debug: Shift+G — переключить steering overlay
    if (command === "KeyG") { _debugSteering = !_debugSteering; }
    // QA: Shift+U — пройти три sensory-ступени без ожидания полного таймера.
    if (command === "KeyU") {
      const ratio=player.urge/player.maxUrge;
      player.urge=player.maxUrge*(ratio<0.80 ? 0.80 : ratio<0.90 ? 0.90 : 0.96);
    }
    // QA: Shift+O — поставить кота на лоток для проверки позы/прогресса/звука.
    if (command === "KeyO") {
      player.x=litterBox.x+litterBox.width/2-player.size/2;
      player.y=litterBox.y+litterBox.height/2-player.size/2;
      poopProgress=0; isPooping=false; litterCueStep=-1;
    }
    // QA: Shift+H — подтверждённое попадание без ожидания перезарядки.
    if (command === "KeyH" && owner.active) {
      poops.push({x:owner.x+owner.width/2,y:owner.y+owner.height/2,dx:0,dy:0,r:POOP_RADIUS,alive:true,trail:[]});
      updatePoops();
    }
    // QA: Shift+L — следующий авторский set-piece (5/5 каждой локации).
    if (command === "KeyL" && !isTutorialActive()) {
      const peaks = [5, 10, 15, 20, 25];
      let next = peaks.find(value => value > level);
      if (!next) next = peaks[0];
      debugJumpToLevel(next, getLevelProgression(next).locationTheme.key);
      return;
    }
    // QA: Shift+A — завершить текущий акт и открыть реальный межактовый экран.
    if (command === "KeyA" && !isTutorialActive()) {
      const peakLevel = Math.ceil(level / ACT.length) * ACT.length;
      if (level !== peakLevel) debugJumpToLevel(peakLevel, getLevelProgression(peakLevel).locationTheme.key);
      completeScoredLevel();
      return;
    }
    const key = movementKey(e);
    if (key) setGameplayInputKey(key, true);
  } else if (gameState === GameState.LIFE_LOST) {
    // Enter/пробел — пропустить ожидание и сразу возобновить
    if (e.key === "Enter" || e.key === " ") respawnPlayer();
  } else if (gameState === GameState.PAUSED) {
    if (e.key === "Enter" || e.key === " ") resumeGame();
  } else if (gameState === GameState.TUTORIAL_COMPLETE) {
    if (e.key === "Enter" || e.key === " ") finishTutorialToMenu();
  } else if (gameState === GameState.ACT_COMPLETE) {
    if (currentHabitChoices.length > 0 &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight" ||
         e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
      _changeActHabitSelection(forward ? 1 : -1);
    } else if (e.key === "1") {
      chooseActHabit(0);
    } else if (e.key === "2") {
      chooseActHabit(1);
    } else if (e.key === "3") {
      chooseActHabit(2);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      chooseActHabit(currentHabitChoices.length > 0 ? actHabitSelectionIndex : 0);
    }
  } else if (gameState === GameState.WIN || gameState === GameState.LOSE ||
             gameState === GameState.CAUGHT || gameState === GameState.ACCIDENT) {
    if (e.key === "r" || e.key === "R") {
      const replayRunSeed = globalSeed;
      startGame(replayRunSeed);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      runMode = "endless";
      setGameState(GameState.START, { reason: "terminalEnter" });
    }
  }
});
window.addEventListener("keyup", e => {
  const key = movementKey(e);
  if (key && keys[key]) setGameplayInputKey(key, false);
});
window.addEventListener("blur", () => { pauseGame("blur"); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame("hidden");
});

// ===== СТАРТ ИГРЫ =====
function resetPlayerForLife() {
  player.urge = 0;
  player.visualMotion = 0; player.visualDirX = 1;
  clearLevelVisualEffects();
  _resetTransientRunEffects();
  panicShake = 0; alarmTimer = 0;
  panicFlashAlpha = 0; panicFlashTimer = 0;
  poopProgress = 0; isPooping = false; litterCueStep = -1;
  resetFeedbackState();
}

function startGame(seedOverride = null, replayScenario = null, initialLevel = 1) {
  sessionTelemetry.reset();
  clearInputState();
  if (isQaMode() && seedOverride === null && /^[0-9]{1,10}$/.test(gameOptions.get("seed"))) {
    seedOverride = Number(gameOptions.get("seed"));
  }
  globalSeed = Number.isInteger(seedOverride)
    ? seedOverride & 0x7FFFFFFF
    : Date.now() & 0x7FFFFFFF;
  score = 0; level = initialLevel; lives = 3;
  lifeLostReason = ""; lifeLostTimer = 0;
  difficulty = gameMode === "chaos" ? "chaos" : "normal";
  resetRunProgress();
  resetPlayerForLife();
  lastDir.x = 1; lastDir.y = 0;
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
  if (isQaMode() && gameOptions.get("bath") === "classic") sessionTelemetry.modified = true;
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
  stopMelody();
  startMelody();
}

// ===== ПОТЕРЯ ЖИЗНИ И ВОЗОБНОВЛЕНИЕ =====
function loseLife(reason) {
  if (tutorialHandleFailure()) return;

  if (chaosSurge) endChaosSurge(reason);
  lifeLostReason = reason;
  if (reason === "accident") {
    if (canSaveProgress()) stats.totalAccidents++;
    spawnPuddle(player.x + player.size / 2, player.y + player.size / 2);
  } else {
    if (canSaveProgress()) stats.totalCaught++;
  }
  stats.update(score, level);
  stopMelody();
  lives--;
  recordRunLifeLost();
  if (lives === 0) {
    const outcome = reason === "accident" ? GameState.ACCIDENT : GameState.CAUGHT;
    setGameState(outcome, { reason, lives });
    overlayTimer = 0;
  } else {
    setGameState(GameState.LIFE_LOST, { reason, lives });
    lifeLostTimer = 150;
  }
  if (reason === "caught") sndHit();
  if (lives === 0) sndLose();
  else sndLifeLost();
}

function respawnPlayer() {
  const pos = findRespawnPosition();
  if (!pos) return;
  player.x = pos.x;
  player.y = pos.y;
  resetPlayerForLife();
  resetLocationPlayerState();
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
  // true завершает такт даже при смене комнаты или чекпойнта внутри PLAYING.
  if (player.update()) return;
  updateLocationRule();
  if (owner.update()) return;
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
  return gameClock.advance(timestamp, update);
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
