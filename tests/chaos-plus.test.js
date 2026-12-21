import { beforeAll, beforeEach, expect, it } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => loadGame());
beforeEach(() => {
  resetGameState();
  gameOptions.delete('chaosPlus');
});

function enterRoom(mode, qa, experiment) {
  gameMode = mode;
  if (qa) gameOptions.set('qa', '1');
  if (experiment) gameOptions.set('chaosPlus', '1');
  startGame(123, null, 5);
}

function arrangePill() {
  player.x = 200;
  player.y = 200;
  obstacles.length = 0;
  owner.active = false;
  bonuses.length = 0;
  bonuses.push({ type: 'pill', alive: true, x: 360, y: 218 });
  litterBox.x = 800;
}

it.each([
  ['normal', true, true], ['chaos', false, true], ['chaos', true, false], ['tutorial', true, true],
])('keeps %s isolated with qa=%s experiment=%s', (mode, qa, experiment) => {
  enterRoom(mode, qa, experiment);
  expect(chaosSurge).toBeNull();
});

it('warns for 72 live ticks, doubles only growth for 180 ticks and triggers once', () => {
  enterRoom('chaos', true, true);
  arrangePill();
  const base = DIFF.chaos.urgeRate * getUrgeScale(level) / 60;
  for (let i = 0; i < 72; i++) update();
  expect(player.urge).toBeCloseTo(base * 72);
  pauseGame();
  for (let i = 0; i < 100; i++) update();
  resumeGame();
  expect(chaosSurge.tick).toBe(-1);
  for (let i = 0; i < 180; i++) update();
  expect(player.urge).toBeCloseTo(base * (72 + 360));
  update();
  expect(chaosSurge).toBeNull();
  expect(player.urge).toBeCloseTo(base * (73 + 360));
  expect(sessionTelemetry.snapshot().scenario.complete).toBe(false);
  expect(sessionTelemetry.snapshot().eventLog.filter(e => e.type === 'chaosPlus').map(e => e.phase))
    .toEqual(['warning', 'surge', 'expired']);
});

it.each([5, 85])('cancels the event with an actual pill at tick %i', ticks => {
  enterRoom('chaos', true, true);
  arrangePill();
  for (let i = 0; i < ticks; i++) update();
  expect(chaosSurge.pill).toBe(bonuses[0]);
  player.x = 340;
  update();
  expect(bonuses[0].alive).toBe(false);
  expect(chaosSurge).toBeNull();
  expect(sessionTelemetry.snapshot().eventLog.some(e => e.phase === 'pill')).toBe(true);
});

it('skips missing or obstructed pills and clears a warning on life loss', () => {
  enterRoom('chaos', true, true);
  arrangePill();
  bonuses[0].alive = false;
  update();
  expect(chaosSurge.pill).toBeNull();
  bonuses[0].alive = true;
  obstacles.push({ x: 260, y: 155, width: 40, height: 100, id: 1 });
  update();
  expect(chaosSurge.pill).toBeNull();
  obstacles.length = 0;
  update();
  expect(chaosSurge.pill).toBeTruthy();
  loseLife('caught');
  respawnPlayer();
  expect(chaosSurge).toBeNull();
});

it('attributes a cancelled warning to the old room on a QA jump', () => {
  enterRoom('chaos', true, true);
  arrangePill();
  update();
  debugJumpToLevel(25, 'country');
  const events = sessionTelemetry.snapshot().eventLog.filter(e => e.type === 'chaosPlus');
  expect(events.map(e => [e.level, e.phase])).toEqual([[5, 'warning'], [5, 'reset']]);
});

it('does not inject the experiment into an ordinary JSON replay', () => {
  enterRoom('chaos', false, false);
  const input = exportSessionTelemetry();
  gameOptions.set('qa', '1');
  gameOptions.set('chaosPlus', '1');
  replaySessionScenario(input);
  expect(chaosSurge).toBeNull();
});
