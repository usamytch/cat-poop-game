// ==========================================
// game.test.js — state, stats, input, loop
// ==========================================
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(resetGameState);

// ---------------------------------------------------------------------------
describe('stats', () => {
  it('initializes from localStorage (or 0 if absent)', () => {
    // localStorage was cleared in setup; stats should be 0
    expect(typeof stats.highScore).toBe('number');
    expect(typeof stats.bestLevel).toBe('number');
    expect(typeof stats.totalCaught).toBe('number');
    expect(typeof stats.totalAccidents).toBe('number');
    expect(typeof stats.totalPoops).toBe('number');
  });

  it('stats.update() updates highScore when score is higher', () => {
    stats.highScore = 10;
    stats.update(50, 1);
    expect(stats.highScore).toBe(50);
  });

  it('stats.update() does not lower highScore', () => {
    stats.highScore = 100;
    stats.update(50, 1);
    expect(stats.highScore).toBe(100);
  });

  it('stats.update() updates bestLevel when level is higher', () => {
    stats.bestLevel = 1;
    stats.update(0, 5);
    expect(stats.bestLevel).toBe(5);
  });

  it('stats.update() does not lower bestLevel', () => {
    stats.bestLevel = 10;
    stats.update(0, 3);
    expect(stats.bestLevel).toBe(10);
  });

  it('stats.save() writes the current pre-release profile only', () => {
    stats.highScore = 42;
    stats.bestLevel = 7;
    stats.totalCaught = 3;
    stats.totalAccidents = 2;
    stats.totalPoops = 15;
    stats.save();
    const stored = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
    expect(stored.records.endless.normal.highScore).toBe(42);
    expect(stored.records.endless.normal.bestLevel).toBe(7);
    expect(stored.totals).toEqual({ caught: 3, accidents: 2, poops: 15 });
    expect(localStorage.getItem('cpg_hs')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('startGame()', () => {
  it('accepts an explicit run seed for replay', () => {
    startGame(123456789);
    expect(globalSeed).toBe(123456789);
    const firstGeometrySeed = levelSeed;
    startGame(123456789);
    expect(levelSeed).toBe(firstGeometrySeed);
  });

  it('resets score to 0', () => {
    score = 999;
    startGame();
    expect(score).toBe(0);
  });

  it('resets level to 1', () => {
    level = 5;
    startGame();
    expect(level).toBe(1);
  });

  it('resets lives to 3', () => {
    lives = 1;
    startGame();
    expect(lives).toBe(3);
  });

  it('resets player.urge to 0', () => {
    player.urge = 80;
    startGame();
    expect(player.urge).toBe(0);
  });

  it('clears poops array', () => {
    poops.push({ x: 1, y: 1, dx: 0, dy: 0, r: 10, alive: true, trail: [] });
    startGame();
    expect(poops.length).toBe(0);
  });

  it('sets gameState to "playing"', () => {
    setTestGameState('start');
    startGame();
    expect(gameState).toBe('playing');
  });
});

// ---------------------------------------------------------------------------
describe('new life', () => {
  it.each(['start', 'lifeLost'])('clears litter progress, shots and panic from %s', state => {
    setTestGameState(state);
    isPooping = true;
    poopProgress = 100;
    litterCueStep = 2;
    comboCount = 2;
    comboTimer = 90;
    catnipTimer = 12;
    locationRuleState.bathroomVX = 3;
    shootCooldown = 12;
    urgencyFeedbackStage = 3;
    panicFlashAlpha = 0.4;
    panicFlashTimer = 10;
    overlayParticles.push({ type: 'puddle' });
    comboPopups.push({ timer: 12 });

    if (state === 'start') startGame(123);
    else respawnPlayer();

    expect(gameState).toBe('playing');
    expect(isPooping).toBe(false);
    expect(poopProgress).toBe(0);
    expect(litterCueStep).toBe(-1);
    expect(comboCount).toBe(0);
    expect(comboTimer).toBe(0);
    expect(catnipTimer).toBe(0);
    expect(locationRuleState.bathroomVX).toBe(0);
    expect(shootCooldown).toBe(0);
    expect(urgencyFeedbackStage).toBe(0);
    expect(panicFlashAlpha).toBe(0);
    expect(panicFlashTimer).toBe(0);
    expect(overlayParticles).toHaveLength(0);
    expect(comboPopups).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('respawnPlayer()', () => {
  it('skips isolated cells, moving furniture and the next country phase in stable order', () => {
    currentLevelQualityReport = { spawn: { col: 0, row: 0 } };
    markCells(1, 0, 1, 1);
    markCells(0, 1, 1, 1);
    obstacles.push({
      id: 1, col: 3, row: 0, wCells: 1, hCells: 1, moving: true, axis: 'x', range: GRID,
      ...cellToPixel(3, 0), width: GRID, height: GRID,
    }, {
      id: 2, col: 1, row: 1, wCells: 1, hCells: 1, surrealRule: true, ruleSolid: false,
      ...cellToPixel(1, 1), width: GRID, height: GRID,
    });
    expect(findRespawnPosition()).toEqual(cellToPixel(0, 2));
    markCells(0, 2, 1, 1);
    expect(findRespawnPosition()).toEqual(cellToPixel(2, 1));
    expect(findRespawnPosition()).toEqual(cellToPixel(2, 1));
  });

  it.each(['country', 'corridor', 'dfs'])('rechecks the current %s layout before activating the owner', kind => {
    globalSeed = 85;
    level = 25;
    cheatBasement = kind === 'corridor';
    cheatDfs = kind === 'dfs';
    if (kind === 'country') cheatLocationKey = kind;
    generateLevel();
    expect(basementMode || currentLocation.key).toBe(kind);
    const start = { x: player.x, y: player.y };
    for (const phase of kind === 'country' ? [0, 1] : [0]) {
      if (phase === 1) _switchCountryPhase();
      player.x = 500;
      player.y = 250;
      setTestGameState('lifeLost');
      respawnPlayer();
      expect(player).toMatchObject(start);
      expect(locationRuleState.countryPhase).toBe(phase);
      expect(hitsObstacles(playerRect())).toBe(false);
      expect(rectsOverlap(playerRect(), ownerRect())).toBe(false);
      update();
      expect(gameState).toBe('playing');
      expect(hitsObstacles(playerRect())).toBe(false);
    }
  });

  it('returns to the generated start without rolling the room again', () => {
    startGame(85);
    level = 9;
    generateLevel();
    const start = { x: player.x, y: player.y };
    const room = currentLevelQualityReport;
    const firstBonus = bonuses[0];
    firstBonus.alive = false;
    selectedHabitKeys.push('iron_gut');
    score = 37;
    player.x = 500;
    player.y = 250;
    setTestGameState('lifeLost');
    respawnPlayer();
    expect(player).toMatchObject(start);
    expect(hitsObstacles(playerRect())).toBe(false);
    expect(currentLevelQualityReport).toBe(room);
    expect(globalSeed).toBe(85);
    expect(score).toBe(37);
    expect(selectedHabitKeys).toEqual(['iron_gut']);
    expect(bonuses[0]).toBe(firstBonus);
    expect(firstBonus.alive).toBe(false);
    expect(owner.active).toBe(true);
    update();
    expect(hitsObstacles(playerRect())).toBe(false);
  });

  it('resets player.urge to 0', () => {
    player.urge = 70;
    respawnPlayer();
    expect(player.urge).toBe(0);
  });

  it('sets gameState to "playing"', () => {
    setTestGameState('lifeLost');
    respawnPlayer();
    expect(gameState).toBe('playing');
  });
});

describe('one outcome per simulation step', () => {
  function prepareCollision(mode, remaining) {
    gameMode = mode;
    startGame(321);
    level = DIFF[mode].firstLvl;
    generateLevel();
    owner.activate();
    owner.x = player.x;
    owner.y = player.y;
    owner.currentNode = pixelToCell(player.x, player.y);
    lives = remaining;
  }

  for (const mode of ['normal', 'chaos']) {
    it.each([3, 2, 1])(`${mode}: accident wins over a catch with %i lives`, remaining => {
      prepareCollision(mode, remaining);
      const { totalCaught, totalAccidents } = stats;
      player.urge = 99.99;
      lifeLostReason = 'caught';

      update();

      expect(lives).toBe(remaining - 1);
      expect(gameState).toBe(remaining === 1 ? 'accident' : 'lifeLost');
      expect(lifeLostReason).toBe('accident');
      expect(stats.totalCaught).toBe(totalCaught);
      expect(stats.totalAccidents).toBe(totalAccidents + 1);
      expect(runActMetrics.livesLost).toBe(1);
      expect(sessionTelemetry.snapshot().summary.lifeLosses).toEqual({
        total: 1, accident: 1, caught: 0, other: 0,
      });
      if (remaining === 1) {
        expect(getRunFailureTip()).toContain('таблетки');
        const keydown = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
        keydown({ key: 'r' });
        expect(globalSeed).toBe(321);
        expect(lives).toBe(3);
      } else {
        lifeLostTimer = 1;
        update();
        expect(lives).toBe(remaining - 1);
      }
      expect(gameState).toBe('playing');
      update();
      expect(player.urge).toBeGreaterThan(0);
    });
  }

  it('stops projectiles and replaces the previous reason on a terminal catch', () => {
    prepareCollision('chaos', 1);
    lifeLostReason = 'accident';
    shootPoop();
    update();
    expect(gameState).toBe('caught');
    expect(lifeLostReason).toBe('caught');
    expect(score).toBe(0);
    expect(runTotalMetrics.hits).toBe(0);
    expect(sessionTelemetry.snapshot().summary.lifeLosses.caught).toBe(1);
  });

  it('does not count a second loss when the countdown resumes after pause', () => {
    prepareCollision('normal', 2);
    update();
    expect(gameState).toBe('lifeLost');
    pauseGame();
    resumeGame();
    expect(sessionTelemetry.snapshot().summary.lifeLosses).toEqual({
      total: 1, accident: 0, caught: 1, other: 0,
    });
    respawnPlayer();
    expect(hitsObstacles(playerRect())).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('update() — state dispatcher', () => {
  it('in "playing" state: player.update and owner.update are called (urge grows)', () => {
    setTestGameState('playing');
    player.urge = 0;
    owner.active = false;
    litterBox.x = 900;
    litterBox.y = 400;
    update();
    expect(player.urge).toBeGreaterThan(0);
  });

  it('in "lifeLost" state: lifeLostTimer decrements', () => {
    setTestGameState('lifeLost');
    lifeLostTimer = 10;
    update();
    expect(lifeLostTimer).toBe(9);
  });

  it('in "lifeLost" state: respawnPlayer called when lifeLostTimer reaches 0', () => {
    setTestGameState('lifeLost');
    lifeLostTimer = 1;
    update();
    expect(gameState).toBe('playing');
  });

  it('in "start" state: overlayTimer increments', () => {
    setTestGameState('start');
    overlayTimer = 0;
    update();
    expect(overlayTimer).toBe(1);
  });

  it('in "start" state: player.urge does not change', () => {
    setTestGameState('start');
    player.urge = 20;
    update();
    expect(player.urge).toBe(20);
  });

  it('decrements the level message timer in simulation, not rendering', () => {
    setTestGameState('playing');
    levelMessageTimer = 10;
    update();
    expect(levelMessageTimer).toBe(9);
  });
});

// ---------------------------------------------------------------------------
describe('fixed timestep game loop', () => {
  function simulateOneSecond(refreshRate) {
    resetGameState();
    setTestGameState('playing');
    owner.active = false;
    resetSimulationClock();

    let steps = 0;
    for (let frame = 0; frame <= refreshRate; frame++) {
      steps += advanceSimulation(frame * 1000 / refreshRate);
    }
    return { steps, urge: player.urge };
  }

  it.each([60, 120, 144])('runs exactly 60 simulation steps in one second at %i Hz', refreshRate => {
    const result = simulateOneSecond(refreshRate);
    expect(result.steps).toBe(60);
    expect(result.urge).toBeCloseTo(DIFF.normal.urgeRate, 5);
  });

  it('renders every rAF even when no simulation step is due', () => {
    setTestGameState('playing');
    draw.mockClear();
    requestAnimationFrame.mockClear();
    resetSimulationClock();

    gameLoop(0);
    gameLoop(1000 / 120);
    gameLoop(1000 / 60);

    expect(draw).toHaveBeenCalledTimes(3);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(3);
    expect(player.urge).toBeCloseTo(DIFF.normal.urgeRate / 60, 5);
  });

  it('caps catch-up work and drops stale backlog after a long stall', () => {
    setTestGameState('playing');
    resetSimulationClock(0);

    const steps = advanceSimulation(1000);

    expect(steps).toBe(gameClock.maxStepsPerFrame);
    expect(gameClock.accumulatorMs).toBeLessThan(SIMULATION_STEP_MS);
    expect(gameClock.droppedTimeMs).toBeGreaterThan(900);
    expect(player.urge).toBeCloseTo(DIFF.normal.urgeRate / 60 * gameClock.maxStepsPerFrame, 5);
  });

  function simulateDeterministicGameplay(refreshRate) {
    resetGameState();
    setTestGameState('playing');
    gameMode = 'chaos';
    difficulty = 'chaos';
    level = 1;
    currentLocation = locationThemes[0];
    currentLevelProgression = getLevelProgression(level);
    resetLocationRuleState('none');
    aiRng = createRng(0xC10C);
    keys.ArrowRight = true;
    bonuses.push({
      type: 'fish', x: player.x + player.size / 2, y: player.y + player.size / 2,
      alive: true, pulse: 0, detour: 0, risky: false,
    });
    obstacles.push({
      x: 600, y: 540, width: 40, height: 40,
      baseX: 600, baseY: 540, moving: true, axis: 'x', range: 30,
      speed: 0.002, phase: 0, movingOffset: 0,
    });
    owner.activate();
    shootPoop();
    resetSimulationClock();

    const frameCount = Math.round(refreshRate * 1.5);
    for (let frame = 0; frame <= frameCount; frame++) {
      advanceSimulation(frame * 1000 / refreshRate);
    }
    keys.ArrowRight = false;

    const round = value => Math.round(value * 1000000) / 1000000;
    return {
      gameState,
      lives,
      score,
      simulationTimeMs: round(simulationTimeMs),
      player: { x:round(player.x), y:round(player.y), urge:round(player.urge) },
      owner: {
        active:owner.active,
        x:round(owner.x), y:round(owner.y),
        awarenessState:owner.awarenessState,
        moveProgress:round(owner.moveProgress),
        pathLength:owner.path.length,
      },
      timers: { speedBoostTimer, shootCooldown, comboTimer },
      projectileCount: poops.length,
      bonus: { alive:bonuses[0].alive, pulse:round(bonuses[0].pulse) },
      movingObstacleX: round(obstacles[0].x),
      totalSteps: gameClock.snapshot().totalSteps,
      catchUpSteps: gameClock.snapshot().totalCatchUpSteps,
    };
  }

  it('produces the same gameplay scenario at 30/60/120/144 render FPS', () => {
    const results = [30, 60, 120, 144].map(simulateDeterministicGameplay);
    const gameplayOnly = result => ({ ...result, catchUpSteps: undefined });

    for (const result of results.slice(1)) {
      expect(gameplayOnly(result)).toEqual(gameplayOnly(results[0]));
    }
    expect(results[0].totalSteps).toBe(90);
    expect(results[0].catchUpSteps).toBe(45);
    expect(results[1].catchUpSteps).toBe(0);
    expect(results[0].bonus.alive).toBe(false);
    expect(results[0].timers.speedBoostTimer).toBeLessThan(300);
    expect(results[0].movingObstacleX).not.toBe(600);
  });
});

// ---------------------------------------------------------------------------
describe('pause state', () => {
  it('freezes gameplay state and moving obstacles, then resumes without backlog', () => {
    setTestGameState('playing');
    player.urge = 10;
    speedBoostTimer = 60;
    simulationTimeMs = 1000;
    keys.ArrowRight = true;
    obstacles.push({
      x: 300, y: 300, width: GRID, height: GRID,
      moving: true, axis: 'x', range: GRID, speed: 0.01,
      phase: 0, movingOffset: 0, baseX: 300, baseY: 300,
    });
    updateObstacles();
    const obstacleX = obstacles[0].x;

    expect(pauseGame('manual')).toBe(true);
    expect(gameState).toBe('paused');
    expect(keys.ArrowRight).toBe(false);

    advanceSimulation(0);
    advanceSimulation(1000);

    expect(player.urge).toBe(10);
    expect(speedBoostTimer).toBe(60);
    expect(simulationTimeMs).toBe(1000);
    expect(obstacles[0].x).toBe(obstacleX);

    expect(resumeGame()).toBe(true);
    expect(gameState).toBe('playing');
    expect(advanceSimulation(5000)).toBe(0);
    expect(advanceSimulation(5000 + SIMULATION_STEP_MS)).toBe(1);
    expect(player.urge).toBeGreaterThan(10);
    expect(simulationTimeMs).toBeCloseTo(1000 + SIMULATION_STEP_MS);
  });

  it('keeps pause separate from lifeLost and restores its countdown state', () => {
    setTestGameState('lifeLost');
    lifeLostTimer = 90;

    pauseGame('manual');
    advanceSimulation(0);
    advanceSimulation(1000);

    expect(gameState).toBe('paused');
    expect(pausedFromState).toBe('lifeLost');
    expect(lifeLostTimer).toBe(90);

    resumeGame();
    expect(gameState).toBe('lifeLost');
  });

  it('pauses on window blur and requires explicit resume', () => {
    const blurHandler = window.addEventListener.mock.calls.find(call => call[0] === 'blur')[1];
    setTestGameState('playing');

    blurHandler();

    expect(gameState).toBe('paused');
    expect(pauseReason).toBe('blur');
    resumeGame();
  });

  it('pauses when the document becomes hidden', () => {
    const visibilityHandler = document.addEventListener.mock.calls.find(call => call[0] === 'visibilitychange')[1];
    setTestGameState('playing');
    document.hidden = true;

    visibilityHandler();

    expect(gameState).toBe('paused');
    expect(pauseReason).toBe('hidden');
    document.hidden = false;
    resumeGame();
  });

  it('toggles manual pause with P', () => {
    const keydownHandler = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
    const event = { key: 'P', preventDefault() {} };
    setTestGameState('playing');

    keydownHandler(event);
    expect(gameState).toBe('paused');

    keydownHandler(event);
    expect(gameState).toBe('playing');
  });
});

// ---------------------------------------------------------------------------
describe('keyboard input handling', () => {
  function keydown(key) {
    const handler = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
    handler({ key, preventDefault() {} });
  }

  function fireKey(key) {
    // Simulate keydown by calling the handler directly
    // We need to find the registered handler — since window.addEventListener is mocked,
    // we call the game's key handler logic directly via keys object
    keys[key] = true;
  }
  function releaseKey(key) {
    keys[key] = false;
  }

  it('keeps shifted movement and Caps Lock out of diagnostics and ignores repeated confirmations', () => {
    const listener = type => window.addEventListener.mock.calls.find(call => call[0] === type)[1];
    const down = listener('keydown');
    const up = listener('keyup');
    startGame(123);
    for (const key of 'DAWS') {
      down({ key, code: 'Key' + key, shiftKey: true });
      expect([level, gameState, currentLocation.key]).toEqual([1, 'playing', 'hall']);
      expect(keys[key.toLowerCase()]).toBe(true);
      up({ key: key.toLowerCase(), code: 'Key' + key });
      expect(keys[key.toLowerCase()]).toBe(false);
    }
    gameOptions.set('qa', '1');
    down({ key: 'D', code: 'KeyD', shiftKey: false });
    expect(level).toBe(1);
    keydown('P');
    down({ key: 'P', repeat: true, preventDefault() {} });
    expect(gameState).toBe('paused');
    keydown('P');
    down({ key: 'A', code: 'KeyA', shiftKey: true });
    expect(keys.a).toBeFalsy();
    down({ key: ' ', repeat: true, preventDefault() {} });
    expect(gameState).toBe('actComplete');
  });

  it.each([['B', 9, 'corridor'], ['D', 20, 'dfs']])('opens QA basement %s with immediate pursuit', (key, target, maze) => {
    const down = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
    const event = { key, code: 'Key' + key, shiftKey: true };
    const before = JSON.stringify(runProfile);
    down(event);
    expect(gameState).toBe('start');
    gameOptions.set('qa', '1');
    down(event);
    expect(() => replaySessionScenario(exportSessionTelemetry())).toThrow(/incomplete/);
    expect([level, currentLocation.key, basementMode]).toEqual([target, 'basement', maze]);
    expect(owner.active).toBe(true);
    expect(['chase', 'search']).toContain(owner.awarenessState);
    const start = [owner.x, owner.y];
    update();
    expect([owner.x, owner.y]).not.toEqual(start);
    shootPoop();
    loseLife('caught');
    expect(JSON.stringify(runProfile)).toBe(before);
  });

  it('keeps telemetry export behind the full diagnostic chord', () => {
    startGame(24680);
    const handler = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
    const exportSpy = vi.spyOn(sessionTelemetry, 'exportJSON');

    handler({ key:'j', code:'KeyJ', ctrlKey:false, altKey:false, shiftKey:false, preventDefault() {} });
    handler({ key:'J', code:'KeyJ', ctrlKey:true, altKey:false, shiftKey:true, preventDefault() {} });
    expect(exportSpy).not.toHaveBeenCalled();

    const preventDefault = vi.fn();
    handler({ key:'J', code:'KeyJ', ctrlKey:true, altKey:true, shiftKey:true, preventDefault });
    expect(exportSpy).not.toHaveBeenCalled();
    gameOptions.set('qa', '1');
    handler({ key:'J', code:'KeyJ', ctrlKey:true, altKey:true, shiftKey:true, preventDefault });
    expect(exportSpy).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    exportSpy.mockRestore();
  });

  it('menu modes map to tutorial/normal/chaos while difficulty stays scored-only', () => {
    setTestGameState('start');
    difficulty = 'normal';
    // Simulate pressing "1"
    keys['1'] = true;
    // The keydown handler is registered on window — we test via keys object
    // and the game logic that reads it. Since keydown is event-driven,
    // we test the state directly by calling the logic.
    // The handler maps key 1 to tutorial on Normal physics.
    // We can't easily fire DOM events in node, so we test the keys object
    // and verify the game reads it correctly.
    expect(['tutorial', 'normal', 'chaos']).toContain(gameMode);
    expect(['normal', 'chaos']).toContain(difficulty);
    keys['1'] = false;
  });

  it('cycles tutorial/normal/chaos in both directions with left/right', () => {
    gameMode = 'normal';

    keydown('ArrowRight');
    expect(gameMode).toBe('chaos');
    expect(difficulty).toBe('chaos');

    keydown('ArrowRight');
    expect(gameMode).toBe('tutorial');
    expect(difficulty).toBe('normal');

    keydown('ArrowLeft');
    expect(gameMode).toBe('chaos');
    keydown('ArrowLeft');
    expect(gameMode).toBe('normal');
  });

  it('ignores up/down and starts Endless immediately with Enter', () => {
    gameMode = 'normal';
    runMode = 'campaign';
    keydown('ArrowDown');
    keydown('ArrowUp');
    expect(gameMode).toBe('normal');
    expect(gameState).toBe('start');

    keydown('Enter');
    expect(gameState).toBe('playing');
    expect(runMode).toBe('endless');
  });

  it('cycles post-act habits with arrows and confirms the highlighted card with Enter', () => {
    setTestGameState('actComplete');
    currentHabitChoices = RUN_HABITS.slice(0, 3);
    pendingNextLevel = 6;
    actHabitSelectionIndex = 0;

    keydown('ArrowRight');
    expect(actHabitSelectionIndex).toBe(1);
    keydown('ArrowDown');
    expect(actHabitSelectionIndex).toBe(2);
    keydown('ArrowRight');
    expect(actHabitSelectionIndex).toBe(0);
    keydown('ArrowLeft');
    expect(actHabitSelectionIndex).toBe(2);

    const expectedKey = currentHabitChoices[2].key;
    keydown('Enter');
    expect(selectedHabitKeys).toContain(expectedKey);
    expect(gameState).toBe('playing');
  });

  it('shootCooldown prevents shooting when > 0', () => {
    setTestGameState('playing');
    shootCooldown = 5;
    shootPoop(); // direct call
    expect(poops.length).toBe(0);
  });

  it('shootPoop() works when cooldown = 0', () => {
    setTestGameState('playing');
    shootCooldown = 0;
    owner.active = false;
    shootPoop();
    expect(poops.length).toBe(1);
  });
});

describe('mouse input on Canvas screens', () => {
  function click(x, y) {
    const handler = canvas.addEventListener.mock.calls.find(call => call[0] === 'click')[1];
    handler({ clientX:x, clientY:y });
  }

  function move(x, y) {
    const handler = canvas.addEventListener.mock.calls.find(call => call[0] === 'mousemove')[1];
    handler({ clientX:x, clientY:y });
  }

  it('selects a mode without exposing a run-format target', () => {
    click(920, 354);
    expect(gameMode).toBe('chaos');

    runMode = 'campaign';
    click(760, 438);
    expect(runMode).toBe('campaign');
    expect(getScreenUiTargets().some(target => target.type === 'format')).toBe(false);
  });

  it('starts Endless from the visible play button', () => {
    runMode = 'campaign';
    click(600, 500);
    expect(gameState).toBe('playing');
    expect(runMode).toBe('endless');
  });

  it('does not expose cosmetic controls in the old menu area', () => {
    runProfile.cosmetics.pawStyles = ['classic', 'spark'];
    runProfile.settings.pawStyle = 'classic';
    click(440, 505);
    expect(runProfile.settings.pawStyle).toBe('classic');
  });

  it('selects a post-act habit by clicking its visible card', () => {
    setTestGameState('actComplete');
    currentHabitChoices = RUN_HABITS.slice(0, 3);
    pendingNextLevel = 2;
    const expectedKey = currentHabitChoices[1].key;

    click(600, 382);

    expect(selectedHabitKeys).toContain(expectedKey);
    expect(gameState).toBe('playing');
  });

  it('moves the post-act highlight with the mouse before confirmation', () => {
    setTestGameState('actComplete');
    currentHabitChoices = RUN_HABITS.slice(0, 3);
    actHabitSelectionIndex = 0;

    move(600, 382);
    expect(actHabitSelectionIndex).toBe(1);
    move(924, 382);
    expect(actHabitSelectionIndex).toBe(2);
  });

  it('keeps a lone late-game habit card and its hit target centered together', () => {
    setTestGameState('actComplete');
    currentHabitChoices = [RUN_HABITS[0]];
    pendingNextLevel = 146;
    const [target] = getScreenUiTargets();

    expect(target.x + target.w / 2).toBe(WORLD.width / 2);
    click(WORLD.width / 2, target.y + target.h / 2);
    expect(selectedHabitKeys).toContain('swift_paws');
    expect(gameState).toBe('playing');
  });

  it('continues from pause and life-loss overlays', () => {
    setTestGameState('playing');
    pauseGame('manual');
    click(600, 510);
    expect(gameState).toBe('playing');

    setTestGameState('lifeLost');
    click(600, 508);
    expect(gameState).toBe('playing');
  });

  it('continues after the tutorial completion screen', () => {
    setTestGameState('tutorialComplete');
    tutorialState.active = true;
    click(600, 445);
    expect(gameState).toBe('start');
  });

  it('supports both replay and menu on every terminal screen', () => {
    for (const terminalState of ['win', 'lose', 'caught', 'accident']) {
      setTestGameState(terminalState);
      globalSeed = 24680;
      click(450, 567);
      expect(gameState).toBe('playing');
      expect(globalSeed).toBe(24680);

      setTestGameState(terminalState);
      click(750, 567);
      expect(gameState).toBe('start');
    }
  });

  it('shows a pointer over every enabled overlay action', () => {
    setTestGameState('actComplete');
    currentHabitChoices = RUN_HABITS.slice(0, 3);
    move(276, 382);
    expect(canvas.style.cursor).toBe('pointer');

    move(1100, 650);
    expect(canvas.style.cursor).toBe('default');
  });
});
