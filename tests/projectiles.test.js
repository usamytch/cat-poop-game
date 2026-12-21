// ==========================================
// projectiles.test.js
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, resetPlayingState, hitOwner } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetPlayingState();
  player.urge = 50;
  owner.active = true;
});

// ---------------------------------------------------------------------------
describe('shootPoop()', () => {
  it('does not create projectile when shootCooldown > 0', () => {
    shootCooldown = 5;
    shootPoop();
    expect(poops.length).toBe(0);
  });

  it('creates a projectile when shootCooldown = 0', () => {
    shootCooldown = 0;
    shootPoop();
    expect(poops.length).toBe(1);
  });

  it('sets shootCooldown to 22 after shooting', () => {
    shootCooldown = 0;
    shootPoop();
    expect(shootCooldown).toBe(22);
  });

  it('increments stats.totalPoops', () => {
    const before = stats.totalPoops;
    shootPoop();
    expect(stats.totalPoops).toBe(before + 1);
  });

  it('projectile starts from center of player', () => {
    shootPoop();
    const p = poops[0];
    expect(p.x).toBeCloseTo(player.x + player.size / 2);
    expect(p.y).toBeCloseTo(player.y + player.size / 2);
  });

  it('when owner is active, direction is toward owner', () => {
    owner.active = true;
    owner.x = 800;
    owner.y = 300;
    shootPoop();
    const p = poops[0];
    // dx should be positive (owner is to the right)
    expect(p.dx).toBeGreaterThan(0);
  });

  it('when owner is inactive, direction is lastDir', () => {
    owner.active = false;
    lastDir = { x: -1, y: 0 };
    shootPoop();
    const p = poops[0];
    expect(p.dx).toBeLessThan(0);
  });

  it.each(['normal', 'chaos'])('%s: shooting alone does not heal urgency', mode => {
    difficulty = mode;
    shootPoop();
    expect(poops).toHaveLength(1);
    expect(player.urge).toBeCloseTo(50);
  });

  it('shooting does not reduce urge below 0', () => {
    difficulty = 'normal';
    player.urge = 0;
    shootPoop();
    expect(player.urge).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
describe('updatePoops() — movement', () => {
  it('projectile moves by dx, dy each frame', () => {
    poops.push({ x: 200, y: 200, dx: 7, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(poops).toHaveLength(1);
    expect(poops[0]).toMatchObject({ alive: true, x: 207, y: 200 });
  });

  it.each(['normal', 'chaos'])('%s: furniture blocks relief from an aimed shot', mode => {
    difficulty = mode;
    obstacles.push({ id: 'cabinet', x: 160, y: 290, width: 40, height: 80 });
    shootPoop();
    for (let i = 0; i < 10; i++) updatePoops();
    expect(poops).toHaveLength(0);
    expect(runActMetrics.misses).toBe(1);
    expect(player.urge).toBe(50);
  });

  it.each(['normal', 'chaos'])('%s: a shot leaving the room gives no relief', mode => {
    difficulty = mode;
    owner.active = false;
    lastDir = { x: -1, y: 0 };
    shootPoop();
    for (let i = 0; i < 25; i++) updatePoops();
    expect(poops).toHaveLength(0);
    expect(runActMetrics.misses).toBe(1);
    expect(player.urge).toBe(50);
  });

  it('projectile out of bounds → alive = false and removed', () => {
    // Place poop far outside bounds
    poops.push({ x: -200, y: 300, dx: -7, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(poops.length).toBe(0);
  });

  it('projectile out of bounds resets comboCount to 0', () => {
    comboCount = 2;
    poops.push({ x: -200, y: 300, dx: -7, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(comboCount).toBe(0);
  });

  it('projectile hitting obstacle → removed and comboCount reset', () => {
    comboCount = 2;
    // Place obstacle at poop position
    obstacles.push({ id: 'ob1', x: 195, y: 195, width: 60, height: 60 });
    poops.push({ x: 200, y: 200, dx: 0, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(poops.length).toBe(0);
    expect(comboCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe('updatePoops() — hit on owner', () => {
  it('poop hitting owner → alive = false (removed)', () => {
    hitOwner();
    expect(poops.length).toBe(0);
  });

  it('comboCount increments on hit', () => {
    comboCount = 0;
    hitOwner();
    expect(comboCount).toBe(1);
  });

  it('comboTimer set to 180 on hit', () => {
    hitOwner();
    // comboTimer is set to 180 then decremented once in the same updatePoops call
    expect(comboTimer).toBe(179);
  });

  it.each(['normal', 'chaos'])('%s: a hit reduces urge by hitUrgeReduce', mode => {
    difficulty = mode;
    hitOwner();
    expect(player.urge).toBeCloseTo(50 - DIFF[mode].hitUrgeReduce);
  });

  it('player.urge does not go below 0', () => {
    player.urge = 0;
    hitOwner();
    expect(player.urge).toBeGreaterThanOrEqual(0);
  });

  it('score increases by 2 on hit', () => {
    score = 0;
    hitOwner();
    expect(score).toBe(2);
  });

  it('facePoops gets a new entry on hit', () => {
    owner.facePoops = [];
    hitOwner();
    expect(owner.facePoops.length).toBe(1);
    expect(owner.facePoops[0]).toHaveProperty('rx');
    expect(owner.facePoops[0]).toHaveProperty('ry');
    expect(owner.facePoops[0]).toHaveProperty('rot');
    expect(owner.facePoops[0]).toHaveProperty('scale');
  });

  it('owner.poopHits increments on hit', () => {
    owner.poopHits = 0;
    hitOwner();
    expect(owner.poopHits).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe('updatePoops() — combo (3rd hit)', () => {
  it('3rd hit triggers flee and resets comboCount to 0', () => {
    comboCount = 2;
    hitOwner();
    expect(comboCount).toBe(0);
    expect(owner.fleeTimer).toBeGreaterThanOrEqual(DIFF.normal.comboFleeMin);
    expect(owner.fleeTimer).toBeLessThanOrEqual(DIFF.normal.comboFleeMax);
  });

  it('3rd hit adds COMBO popup', () => {
    comboCount = 2;
    hitOwner();
    const comboPopup = comboPopups.find(p => p.text.includes('COMBO'));
    expect(comboPopup).toBeDefined();
  });

  it('non-combo hit (comboCount < 3) does not trigger flee', () => {
    comboCount = 0;
    owner.fleeTimer = 0;
    hitOwner();
    expect(owner.fleeTimer).toBe(0);
  });

  it('non-combo hit adds HIT popup', () => {
    comboCount = 0;
    hitOwner();
    const hitPopup = comboPopups.find(p => p.text.includes('HIT'));
    expect(hitPopup).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
describe('updatePoops() — combo timer decay', () => {
  it('comboTimer decrements each frame', () => {
    comboTimer = 10;
    comboCount = 1;
    poops.length = 0; // no poops, just timer logic
    updatePoops();
    expect(comboTimer).toBe(9);
  });

  it('comboCount resets to 0 when comboTimer reaches 0', () => {
    comboTimer = 1;
    comboCount = 2;
    poops.length = 0;
    updatePoops();
    expect(comboCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe('trail accumulation', () => {
  it('keeps the six most recent positions before movement', () => {
    owner.active = false;
    poops.push({ x: 400, y: 300, dx: 1, dy: 0, r: 10, alive: true, trail: [] });
    for (let i = 0; i < 10; i++) updatePoops();
    expect(poops[0].trail.map(point => point.x)).toEqual([404, 405, 406, 407, 408, 409]);
  });
});
