import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadGame, resetGameState, ctxMock } from './setup.js';

let makeScene;

beforeAll(() => {
  loadGame();
  // Проверяем оба значения независимо от сезона в рабочем config.js.
  const files = ['particles', 'player', 'owner', 'renderer-obstacles', 'renderer-bg', 'renderer-arcade', 'renderer-hud'];
  const source = files.map(name => readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8')).join('\n');
  makeScene = vm.runInThisContext(`(NEW_YEAR_ENABLED) => {
    ${source}
    return { player, owner, drawStartScreen, drawOverlay, _drawStaticSceneTo, comboPopups, drawComboPopups };
  }`);
  for (const name of ['drawNewYearHat', 'drawNewYearScreen', 'drawNewYearRoom']) {
    vi.spyOn(globalThis, name);
  }
});

beforeEach(() => {
  resetGameState();
  globalThis._now = 1200;
  vi.clearAllMocks();
});

describe.each([true, false])('NEW_YEAR_ENABLED = %s', enabled => {
  it('switches both hats and the extra space for status icons together', () => {
    const scene = makeScene(enabled);
    const { player, owner } = scene;
    owner.active = true;
    owner.awarenessState = 'chase';
    speedBoostTimer = 60;
    const before = [player.x, player.y, player.size, owner.x, owner.y, owner.width, owner.height];
    player.draw();
    owner.draw();
    expect(drawNewYearHat.mock.calls).toEqual(enabled ? [
      ['cat', FEEDBACK.playerVisualSize], ['owner', FEEDBACK.ownerVisualSize],
    ] : []);
    expect([player.x, player.y, player.size, owner.x, owner.y, owner.width, owner.height]).toEqual(before);
    const [, , iconY, , iconH] = ctxMock.drawImage.mock.calls[1];
    const signalY = ctxMock.fillText.mock.calls.at(-1)[2];
    expect(iconY + iconH/2).toBe(player.y + player.size/2 - (enabled ? 48 : 36));
    expect(signalY).toBeCloseTo(owner.y - (enabled ? 24 : 10) + Math.sin(_now/180)*3);

    player.y = owner.y = WORLD.topPadding;
    ctxMock.drawImage.mockClear();
    player.draw();
    owner.draw();
    expect(ctxMock.drawImage.mock.calls[1][2]).toBeGreaterThan(player.y + player.size);
    expect(ctxMock.fillText.mock.calls.at(-1)[2]).toBeGreaterThan(owner.y + owner.height);
  });

  it('reserves space above the hats during panic and moves clamped popups clear', () => {
    const { player, owner, comboPopups, drawComboPopups } = makeScene(enabled);
    ctxMock.getTransform = vi.fn(() => ({ b:-.02, d:2, f:-4 }));
    urgencyFeedbackStage = 3;
    owner.active = true;
    owner.x = WORLD.width - owner.width;
    player.y = owner.y = WORLD.topPadding;
    owner.draw();
    const [x, y] = ctxMock.translate.mock.calls[0];
    expect(y).toBeCloseTo(35 + (enabled ? x*.01 + 2 : 0));
    player.y = 70;
    owner.y = 72;
    for (const actor of [player, owner]) {
      comboPopups.push({ x:actor.x+18, y:actor.y-20, timer:60, text:'HIT!' });
    }
    drawComboPopups();
    const [pickup, hit] = ctxMock.fillText.mock.calls.slice(-2);
    expect(pickup[1] - 50 > player.x + player.size).toBe(enabled);
    expect(hit[1] + 50 < owner.x).toBe(enabled);

    player.x = 542;
    owner.x = 622;
    comboPopups.length = 0;
    comboPopups.push({ x:owner.x+18, y:owner.y-20, timer:60, text:'HIT!' });
    drawComboPopups();
    const center = ctxMock.fillText.mock.calls.at(-1)[1];
    expect(center - 50 >= owner.x + owner.width + 16 || center + 50 <= player.x - 16).toBe(enabled);
  });

  it('switches the room background, menu and overlays without consuming randomness', () => {
    const scene = makeScene(enabled);
    const seed = levelSeed;
    const random = vi.spyOn(Math, 'random');
    try {
      scene._drawStaticSceneTo(ctxMock);
      scene.drawStartScreen();
      setTestGameState('paused');
      scene.drawOverlay();
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
    expect(levelSeed).toBe(seed);
    expect(drawNewYearRoom).toHaveBeenCalledTimes(enabled ? 1 : 0);
    expect(drawNewYearScreen).toHaveBeenCalledTimes(enabled ? 2 : 0);
    expect(ctxMock.save.mock.calls.length).toBe(ctxMock.restore.mock.calls.length);
  });
});
