// ==========================================
// integration/combo-flow.test.js
// Full combo flow: 3 hits → flee → cleanup
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, resetPlayingState, hitOwner } from '../setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetPlayingState();
  player.urge = 50;
  owner.active = true;
});

// ---------------------------------------------------------------------------
describe('Full combo flow', () => {
  it('1st hit: comboCount=1, facePoops.length=1, poopHits=1, HIT popup', () => {
    hitOwner();
    expect(comboCount).toBe(1);
    expect(owner.facePoops.length).toBe(1);
    expect(owner.poopHits).toBe(1);
    const hitPopup = comboPopups.find(p => p.text.includes('HIT'));
    expect(hitPopup).toBeDefined();
  });

  it('2nd hit: comboCount=2, facePoops.length=2, poopHits=2, HIT popup', () => {
    hitOwner();
    hitOwner();
    expect(comboCount).toBe(2);
    expect(owner.facePoops.length).toBe(2);
    expect(owner.poopHits).toBe(2);
    const hitPopups = comboPopups.filter(p => p.text.includes('HIT'));
    expect(hitPopups.length).toBeGreaterThanOrEqual(1);
  });

  it('3rd hit: comboCount=0, facePoops stay visible, COMBO starts a balanced flee window', () => {
    hitOwner();
    hitOwner();
    hitOwner();
    expect(comboCount).toBe(0);
    expect(owner.facePoops.length).toBe(3);
    expect(owner.poopHits).toBe(3);
    expect(owner.fleeTimer).toBeGreaterThanOrEqual(DIFF.normal.comboFleeMin);
    expect(owner.fleeTimer).toBeLessThanOrEqual(DIFF.normal.comboFleeMax);
    const comboPopup = comboPopups.find(p => p.text.includes('COMBO'));
    expect(comboPopup).toBeDefined();
  });

  it('while fleeTimer > 0: facePoops still visible (length=3)', () => {
    hitOwner();
    hitOwner();
    hitOwner();
    // Какашки остаются на лице на всём рассчитанном окне бегства.
    expect(owner.fleeTimer).toBeGreaterThan(0);
    expect(owner.facePoops.length).toBe(3);
  });

  it('after the computed flee window expires: facePoops=[], poopHits=0', () => {
    hitOwner();
    hitOwner();
    hitOwner();
    const fleeDuration = owner.fleeTimer;
    expect(fleeDuration).toBeGreaterThan(0);

    // Move player far away to avoid catch during flee
    player.x = 100;
    player.y = 100;
    owner.x = 900;
    owner.y = 500;
    owner.fleeTarget = { x: owner.x, y: owner.y };

    // Tick down fleeTimer to 0
    for (let i = 0; i < fleeDuration; i++) {
      owner.update();
    }
    // Now fleeTimer = 0; next update triggers cleanup
    owner.update();
    expect(owner.facePoops).toEqual([]);
    expect(owner.poopHits).toBe(0);
  });

  it('miss between hits resets comboCount to 0', () => {
    hitOwner(); // comboCount = 1
    // Miss: poop goes out of bounds
    comboCount = 1;
    poops.push({ x: -500, y: 300, dx: -7, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(comboCount).toBe(0);
  });

  it('poop hitting obstacle resets comboCount to 0', () => {
    hitOwner(); // comboCount = 1
    obstacles.push({ id: 'wall', x: 195, y: 195, width: 60, height: 60 });
    poops.push({ x: 200, y: 200, dx: 0, dy: 0, r: 10, alive: true, trail: [] });
    updatePoops();
    expect(comboCount).toBe(0);
  });
});
