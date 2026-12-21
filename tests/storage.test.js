import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadGame } from './setup.js';

beforeAll(() => {
  loadGame();
});

// Each tab loads the real profile and tutorial declarations once, just as on reload.
function openTab(storage) {
  const context = vm.createContext({ localStorage: storage, WORLD, locationThemes, isQaMode, sessionTelemetry: { session: null } });
  for (const file of ['utils', 'tutorial', 'run']) {
    const source = readFileSync(new URL('../js/' + file + '.js', import.meta.url), 'utf8');
    vm.runInContext(source, context);
  }
  return vm.runInContext('({ gameMode, runProfile, stats })', context);
}

describe('saved progress', () => {
  it('starts on tutorial and never overwrites an unreadable profile', () => {
    const storage = {
      getItem() { throw new Error('SecurityError'); },
      setItem: vi.fn(),
    };
    const tab = openTab(storage);
    expect(tab.gameMode).toBe('tutorial');
    tab.stats.discoverLocation('hall');
    expect(tab.runProfile.unlocks.locations).toEqual(['hall']);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('recovers from invalid JSON and normalizes damaged fields independently', () => {
    const broken = openTab({ getItem: () => '{' });
    expect(broken.runProfile).toEqual(_defaultRunProfile());
    const raw = {
      version: 2,
      records: { endless: { normal: { highScore: 45 }, chaos: { wins: { toString: null } } } },
      cosmetics: { pawStyles: ['spark', 'constructor', {}], hudFrames: ['gold', ['danger']] },
      settings: { pawStyle: 'constructor', hudFrame: 'gold' },
    };
    const { runProfile: profile } = openTab({ getItem: () => JSON.stringify(raw) });
    expect(profile.records.endless.normal.highScore).toBe(45);
    expect(profile.records.endless.chaos.wins).toBe(0);
    expect(profile.cosmetics).toEqual({ pawStyles: ['classic', 'spark'], hudFrames: ['classic', 'gold'] });
    expect(profile.settings).toEqual({ pawStyle: 'classic', hudFrame: 'gold' });
  });

  it('keeps tutorial, first finish, loss and replay playable when writes fail', () => {
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      expect(gameMode).toBe('tutorial');
      startGame(123);
      for (let i = 0; i < 3; i++) completeTutorialStage();
      expect(gameState).toBe('tutorialComplete');
      finishTutorialToMenu();
      gameMode = 'tutorial';
      startGame(123);
      pauseGame();
      exitTutorialToMenu();
      expect(gameMode).toBe('normal');
      startGame(123);
      completeScoredLevel();
      expect(level).toBe(2);
      const earned = score;
      lives = 1;
      player.urge = 100;
      update();
      expect(gameState).toBe('accident');
      const keydown = window.addEventListener.mock.calls.find(call => call[0] === 'keydown')[1];
      keydown({ key: 'r' });
      expect(gameState).toBe('playing');
      expect(stats.highScore).toBe(earned);
      expect(stats.totalAccidents).toBe(1);
      expect(write).toHaveBeenCalledWith('cpg_tutorial_complete', '1');
      expect(write).toHaveBeenCalledWith('cpg_profile_v2', expect.any(String));
    } finally {
      write.mockRestore();
    }
  });

  it('reloads v2 scores, cosmetics and the tutorial flag from the original keys', () => {
    const data = new Map([['cpg_tutorial_complete', '1'], ['cpg_profile_v2', JSON.stringify({
      version: 2,
      records: { endless: { normal: { highScore: 120 }, chaos: { highScore: 90 } } },
      cosmetics: { pawStyles: ['classic', 'shadow'], hudFrames: ['classic', 'danger'] },
      settings: { pawStyle: 'shadow', hudFrame: 'danger' },
    })]]);
    const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    const tab = openTab(storage);
    tab.runProfile.records.endless.chaos.highScore++;
    tab.stats.save();
    const reloaded = openTab(storage);
    expect(reloaded.gameMode).toBe('normal');
    expect(reloaded.runProfile.records.endless.normal.highScore).toBe(120);
    expect(reloaded.runProfile.records.endless.chaos.highScore).toBe(91);
    expect(reloaded.runProfile.settings).toEqual({ pawStyle: 'shadow', hudFrame: 'danger' });
  });
});
