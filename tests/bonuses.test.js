// ==========================================
// bonuses.test.js
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  // Reset state before each test
  player.urge = 50;
  player.x = 100;
  player.y = 200;
  speedBoostTimer = 0;
  yarnFreezeTimer = 0;
  catnipTimer = 0;
  comboPopups.length = 0;
  bonuses.length = 0;
  lives = 3;
  level = 1;
});

// ---------------------------------------------------------------------------
describe('applyBonus("fish")', () => {
  it('sets speedBoostTimer to 300', () => {
    applyBonus('fish');
    expect(speedBoostTimer).toBe(300);
  });

  it('does not change yarnFreezeTimer', () => {
    yarnFreezeTimer = 0;
    applyBonus('fish');
    expect(yarnFreezeTimer).toBe(0);
  });

  it('returns gameplay effect data without mutating HUD directly', () => {
    const result = applyBonus('fish');
    expect(result).toEqual({ type: 'fish', durationTicks: 300 });
    expect(comboPopups).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('applyBonus("yarn")', () => {
  it('sets yarnFreezeTimer to 300', () => {
    applyBonus('yarn');
    expect(yarnFreezeTimer).toBe(300);
  });

  it('does not change speedBoostTimer', () => {
    speedBoostTimer = 0;
    applyBonus('yarn');
    expect(speedBoostTimer).toBe(0);
  });

  it('returns gameplay effect data for the bonusPicked event', () => {
    const result = applyBonus('yarn');
    expect(result).toEqual({ type: 'yarn', durationTicks: 300 });
    expect(comboPopups).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('applyBonus("pill")', () => {
  it('reduces urge to urge * 0.7', () => {
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(70);
  });

  it('urge stays 0 when already 0', () => {
    player.urge = 0;
    applyBonus('pill');
    expect(player.urge).toBe(0);
  });

  it('urge becomes 70 when urge was 100', () => {
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(70);
  });

  it('returns the applied reduction without presentation metadata', () => {
    const result = applyBonus('pill');
    expect(result).toEqual({ type: 'pill', reductionPct: 30 });
    expect(comboPopups).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('applyBonus("pill") — level-aware reduction', () => {
  it('reduces urge by 30% on level 1 (default)', () => {
    level = 1;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(70);
  });

  it('reduces urge by 30% on level 6', () => {
    level = 6;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(70);
  });

  it('reduces urge by 40% on level 7', () => {
    level = 7;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(60);
  });

  it('reduces urge by 40% on level 9', () => {
    level = 9;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(60);
  });

  it('reduces urge by 50% on level 10', () => {
    level = 10;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(50);
  });

  it('reduces urge by 50% on level 15', () => {
    level = 15;
    player.urge = 100;
    applyBonus('pill');
    expect(player.urge).toBeCloseTo(50);
  });

  it('reports the correct reduction percentage on level 7', () => {
    level = 7;
    player.urge = 100;
    const result = applyBonus('pill');
    expect(result.reductionPct).toBe(40);
  });

  it('reports the correct reduction percentage on level 10', () => {
    level = 10;
    player.urge = 100;
    const result = applyBonus('pill');
    expect(result.reductionPct).toBe(50);
  });
});

// ---------------------------------------------------------------------------
describe('applyBonus("life")', () => {
  it('increments lives by 1', () => {
    lives = 2;
    applyBonus('life');
    expect(lives).toBe(3);
  });

  it('caps lives at 9', () => {
    lives = 9;
    applyBonus('life');
    expect(lives).toBe(9);
  });

  it('caps lives at 9 when lives was 8', () => {
    lives = 8;
    applyBonus('life');
    expect(lives).toBe(9);
  });

  it('does not change speedBoostTimer', () => {
    speedBoostTimer = 0;
    applyBonus('life');
    expect(speedBoostTimer).toBe(0);
  });

  it('does not change yarnFreezeTimer', () => {
    yarnFreezeTimer = 0;
    applyBonus('life');
    expect(yarnFreezeTimer).toBe(0);
  });

  it('reports the life delta without mutating HUD', () => {
    const result = applyBonus('life');
    expect(result).toEqual({ type: 'life', livesBefore: 3, livesAfter: 4 });
    expect(comboPopups).toHaveLength(0);
  });

  it('reports a capped life delta', () => {
    lives = 9;
    const result = applyBonus('life');
    expect(result).toEqual({ type: 'life', livesBefore: 9, livesAfter: 9 });
  });
});

// ---------------------------------------------------------------------------
describe('applyBonus("catnip")', () => {
  it('sets catnipTimer to 600', () => {
    applyBonus('catnip');
    expect(catnipTimer).toBe(600);
  });

  it('does not change speedBoostTimer', () => {
    speedBoostTimer = 0;
    applyBonus('catnip');
    expect(speedBoostTimer).toBe(0);
  });

  it('does not change yarnFreezeTimer', () => {
    yarnFreezeTimer = 0;
    applyBonus('catnip');
    expect(yarnFreezeTimer).toBe(0);
  });

  it('does not change player.urge', () => {
    player.urge = 50;
    applyBonus('catnip');
    expect(player.urge).toBe(50);
  });

  it('returns gameplay effect data without mutating HUD directly', () => {
    const result = applyBonus('catnip');
    expect(result).toEqual({ type: 'catnip', durationTicks: 600 });
    expect(comboPopups).toHaveLength(0);
  });

  it('does not expose presentation styling in gameplay data', () => {
    const result = applyBonus('catnip');
    expect(result).not.toHaveProperty('popupColor');
  });

  it('stacking catnip resets timer to 600', () => {
    catnipTimer = 300;
    applyBonus('catnip');
    expect(catnipTimer).toBe(600);
  });
});

// ---------------------------------------------------------------------------
describe('updateBonuses()', () => {
  it('increments pulse by 0.07 for each bonus', () => {
    bonuses.push({ x: 100, y: 100, type: 'fish', alive: true, pulse: 0 });
    bonuses.push({ x: 200, y: 200, type: 'yarn', alive: true, pulse: 1.0 });
    updateBonuses();
    expect(bonuses[0].pulse).toBeCloseTo(0.07);
    expect(bonuses[1].pulse).toBeCloseTo(1.07);
  });

  it('also updates pulse for dead bonuses (alive=false)', () => {
    bonuses.push({ x: 100, y: 100, type: 'pill', alive: false, pulse: 0 });
    updateBonuses();
    expect(bonuses[0].pulse).toBeCloseTo(0.07);
  });
});
