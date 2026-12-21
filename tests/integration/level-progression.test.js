// ==========================================
// integration/level-progression.test.js
// Level advance via litter box, owner activation
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, resetPlayingState } from '../setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetPlayingState();
  player.urge = 10;
  litterBox.x = player.x;
  litterBox.y = player.y;
});

// ---------------------------------------------------------------------------
describe('Level progression via litter box', () => {
  it.each([1, 5, 25])('ends the tick and clears shots when leaving level %i', completed => {
    level = completed;
    player.urge = 50;
    poopProgress = DIFF.normal.poopTime - 1;
    shootPoop();
    expect(poops).toHaveLength(1);
    update();
    expect(poops).toHaveLength(0);
    expect(score).toBe(4 + completed);
    expect(player.urge).toBeCloseTo(20 + DIFF.normal.urgeRate * getUrgeScale(completed) / 60);
    if (completed % ACT.length === 0) {
      expect(gameState).toBe('actComplete');
      chooseActHabit(0);
    }
    expect(gameState).toBe('playing');
    expect(level).toBe(completed + 1);
    expect(levelMessageTimer).toBe(180);
    expect(owner.moveProgress).toBe(0);
    expect(poops).toHaveLength(0);
  });

  it('standing on litter box for poopTime frames → level advances', () => {
    const poopTime = DIFF.normal.poopTime;
    const startLevel = level;
    poopProgress = poopTime - 1;
    player.update();
    expect(level).toBe(startLevel + 1);
  });

  it('after level advance, urge decreases by 30 (clamped to 0)', () => {
    player.urge = 50;
    poopProgress = DIFF.normal.poopTime - 1;
    // urge also grows by urgeRate/60 during this frame before the level-up clamp
    // The code does: urge += urgeRate/60, then urge = clamp(urge - 30, 0, maxUrge)
    const urgeGrowth = DIFF.normal.urgeRate / 60;
    const expectedUrge = Math.max(0, 50 + urgeGrowth - 30);
    player.update();
    expect(player.urge).toBeCloseTo(expectedUrge, 2);
  });

  it('urge does not go below 0 after level advance', () => {
    player.urge = 10;
    poopProgress = DIFF.normal.poopTime - 1;
    player.update();
    expect(player.urge).toBeGreaterThanOrEqual(0);
  });

  it('score increases after level advance', () => {
    score = 0;
    player.urge = 10;
    poopProgress = DIFF.normal.poopTime - 1;
    player.update();
    expect(score).toBeGreaterThan(0);
  });

  it('generateLevel() is called (obstacles regenerated)', () => {
    // Add a sentinel obstacle that should be cleared on level advance
    obstacles.push({ id: 'sentinel', x: 500, y: 300, width: 60, height: 60 });
    poopProgress = DIFF.normal.poopTime - 1;
    player.update();
    // After generateLevel(), obstacles are regenerated (sentinel gone)
    const sentinel = obstacles.find(o => o.id === 'sentinel');
    expect(sentinel).toBeUndefined();
  });

  it('activates the owner when Normal advances to level 2', () => {
    expect(owner.active).toBe(false);
    poopProgress = DIFF.normal.poopTime - 1;
    player.update();
    expect(level).toBe(2);
    expect(owner.active).toBe(true);
  });

  it('on level diff.firstLvl (normal=2): owner is active from level 2', () => {
    difficulty = 'normal'; // firstLvl = 2
    level = 2;
    owner.activate();
    expect(owner.active).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('poopProgress mechanics', () => {
  it('poopProgress increments while on litter box', () => {
    poopProgress = 0;
    player.update();
    expect(poopProgress).toBe(1);
  });

  it('isPooping = true while on litter box', () => {
    player.update();
    expect(isPooping).toBe(true);
  });

  it('poopProgress resets when leaving litter box', () => {
    poopProgress = 5;
    // Move player away from litter box
    player.x = 100;
    player.y = 300;
    litterBox.x = 900;
    litterBox.y = 400;
    player.update();
    expect(poopProgress).toBe(0);
    expect(isPooping).toBe(false);
  });
});
