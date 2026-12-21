// Reproducible, opt-in field trials. See plans/game-upgrade-plan.md for limits.
import { beforeAll, expect, it } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => loadGame());
const trial = it.runIf(process.env.CPG_TRIALS === '1');

function tryBraking(wet, direction, offset) {
  player.x = wet.x + (direction > 0 ? 0 : wet.width - player.size);
  player.y = wet.y + wet.height / 2 + offset - player.size / 2;
  const bounds = getPlayBounds();
  expect(player.x >= bounds.left && player.x + player.size <= bounds.right).toBe(true);
  expect(player.y >= bounds.top && player.y + player.size <= bounds.bottom).toBe(true);
  expect(hitsObstacles(playerRect(player.x, player.y))).toBe(false);
  player.urge = 0;
  locationRuleState.bathroomVX = locationRuleState.bathroomVY = 0;
  keys.d = direction > 0;
  keys.a = direction < 0;
  for (let tick = 1; tick <= 180; tick++) {
    const x = player.x;
    player.update();
    if (_entityCenterInRuleDecor(player, 'bathroomDry')) {
      keys.a = keys.d = false;
      const stopped = player.x;
      player.update();
      expect(player.x).toBe(stopped);
      return tick;
    }
    if (player.x === x) {
      return x === bounds.left || x === bounds.right - player.size ? -2 : -1;
    }
  }
  return 0;
}

trial('brakes on a straight crossing from both sides of the wet lane', () => {
  for (const bath of ['classic', 'centred', 'wide']) {
    resetGameState();
    gameOptions.set('qa', '1');
    gameOptions.set('bath', bath === 'centred' ? 'classic' : bath);
    const result = { bath, maps: 0, width: 0, stops: 0, blocked: 0, edge: 0, timeout: 0, ticks: 0 };
    for (let seed = 1; seed <= 120; seed++) {
      level = 6 + seed % 5;
      globalSeed = seed;
      cheatLocationKey = 'bathroom';
      generateLevel();
      const wet = decorItems.find(d => d.ruleKind === 'bathroomWet');
      if (bath === 'centred') _centerBathroomMat(wet, decorItems.find(d => d.ruleKind === 'bathroomDry'));
      result.maps++;
      result.width += wet.width;
      for (const offset of [-56, -32, 0, 32, 56]) {
        for (const dir of [-1, 1]) {
          const ticks = tryBraking(wet, dir, offset);
          if (ticks > 0) {
            result.stops++;
            result.ticks += ticks;
          } else if (ticks === -2) result.edge++;
          else if (ticks < 0) result.blocked++;
          else result.timeout++;
        }
      }
    }
    console.log(JSON.stringify(result));
    expect(result.stops + result.blocked + result.edge + result.timeout).toBe(1200);
    if (bath === 'wide') expect(result.stops).toBeGreaterThanOrEqual(960);
    gameOptions.delete('bath');
  }
}, 30000);

function startTrial(seed, target, maze = '') {
  resetGameState();
  muted = true;
  gameOptions.set('qa', '1');
  cheatLocationKey = maze ? '' : getLevelProgression(target).locationTheme.key;
  cheatBasement = maze === 'corridor';
  cheatDfs = maze === 'dfs';
  startGame(seed, null, target);
}

// Follow the generator's safe path with real WASD. A moving target may catch
// the runner. The optional pill detour rejoins the same route.
function followPath(policy, limit, result, takePill = false) {
  const waypoints = currentLevelQualityReport.path.map(c => cellToPixelCenter(c.col, c.row));
  waypoints.push({ x: litterBox.x + litterBox.width / 2, y: litterBox.y + litterBox.height / 2 });
  const startLevel = level;
  let index = 0;
  let saw = false;
  let previousClear = false;
  let lost = false;
  for (let tick = 1; tick <= limit; tick++) {
    const detour = takePill && chaosSurge?.pill;
    const target = detour || waypoints[index];
    const x = target.x - player.x - player.size / 2;
    const y = target.y - player.y - player.size / 2;
    if (!detour && Math.abs(x) <= 2 && Math.abs(y) <= 2 && index < waypoints.length - 1) index++;
    keys.a = x < -2;
    keys.d = x > 2;
    keys.w = y < -2;
    keys.s = y > 2;
    const clear = owner._canSeePlayer();
    if (clear && !saw) {
      saw = true;
      result.sight++;
      result.first += tick;
    }
    if (previousClear && !clear && !lost && firstObstacleOnSegment(
      owner.x + owner.width / 2, owner.y + owner.height / 2,
      player.x + player.size / 2, player.y + player.size / 2, OWNER_AI.sightPadding
    )) {
      result.lost++;
      lost = true;
    }
    previousClear = clear;
    if (policy === 'spam' || (policy === 'aim' && clear && !owner.fleeTimer)) shootPoop();
    update();
    if (runTotalMetrics.levelsCompleted) {
      result.wins++;
      result.urge += runTotalMetrics.urgeFinishTotal;
      result.ticks += tick;
      break;
    }
    if (gameState !== 'playing' || level !== startLevel) {
      result.loss++;
      break;
    }
  }
  result.shots += runTotalMetrics.shots;
  result.hits += runTotalMetrics.hits;
}

trial('compares shooting on 24 common routes and contact in both mazes', () => {
  for (const maze of ['', 'corridor', 'dfs']) {
    for (const tier of maze ? [0] : [0, 5]) {
      for (const policy of maze ? ['route'] : ['route', 'spam', 'aim']) {
        const result = { maze, tier, policy, shots: 0, hits: 0, wins: 0, loss: 0, ticks: 0, urge: 0,
          sight: 0, first: 0, lost: 0, moved: 0 };
        for (let seed = 1; seed <= 24; seed++) {
          const target = maze ? (maze === 'dfs' ? 20 : 9) : [27, 30, 36, 40][seed % 4];
          startTrial(seed, target, maze);
          selectedHabitKeys = Array(tier).fill('rapid_fire');
          const start = [owner.x, owner.y];
          update();
          if (start[0] !== owner.x || start[1] !== owner.y) result.moved++;
          followPath(policy, 1200, result);
        }
        console.log(JSON.stringify(result));
        expect(result.moved).toBe(24);
        expect(result.wins + result.loss).toBe(24);
      }
    }
  }
}, 60000);

trial('compares ignoring and following the CHAOS+ warning on the same routes', () => {
  for (const takePill of [false, true]) {
    const result = { takePill, shots: 0, hits: 0, wins: 0, loss: 0, ticks: 0, urge: 0,
      sight: 0, first: 0, lost: 0, warning: 0, pill: 0, surge: 0, caught: 0, accident: 0 };
    for (let seed = 1; seed <= 48; seed++) {
      resetGameState();
      muted = true;
      gameOptions.set('qa', '1');
      gameOptions.set('chaosPlus', '1');
      gameMode = 'chaos';
      startGame(seed, null, 5);
      followPath('aim', 1200, result, takePill);
      const data = sessionTelemetry.snapshot();
      for (const event of data.eventLog) {
        if (event.type !== 'chaosPlus') continue;
        if (['warning', 'pill', 'surge'].includes(event.phase)) result[event.phase]++;
      }
      result.caught += data.summary.lifeLosses.caught;
      result.accident += data.summary.lifeLosses.accident;
    }
    expect(result.warning).toBeGreaterThan(0);
    if (takePill) expect(result.pill).toBe(result.warning);
    expect(result.wins + result.loss).toBe(48);
    console.log(JSON.stringify(result));
  }
}, 30000);
