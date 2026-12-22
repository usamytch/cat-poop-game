// ==========================================
// particles.test.js
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, ctxMock } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  overlayParticles.length = 0;
  comboPopups.length = 0;
  pawTrails.length = 0;
  puddleAlpha = 0;
  _pawSpawnCounter = 0;
});

describe('clearLevelVisualEffects()', () => {
  it('removes particles, popups and trails before a new level', () => {
    overlayParticles.push({ alpha: 1 });
    comboPopups.push({ timer: 30 });
    pawTrails.push({ alpha: 1 });
    puddleAlpha = 0.8;
    _pawSpawnCounter = 6;

    clearLevelVisualEffects();

    expect(overlayParticles).toHaveLength(0);
    expect(comboPopups).toHaveLength(0);
    expect(pawTrails).toHaveLength(0);
    expect(puddleAlpha).toBe(0);
    expect(_pawSpawnCounter).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe('spawnConfetti(x, y)', () => {
  it('adds particles to overlayParticles', () => {
    spawnConfetti(300, 300);
    expect(overlayParticles.length).toBeGreaterThan(0);
  });

  it('each particle has x, y, vx(dx), vy(dy), life(alpha), emoji', () => {
    spawnConfetti(300, 300);
    for (const p of overlayParticles) {
      expect(p).toHaveProperty('x');
      expect(p).toHaveProperty('y');
      expect(p).toHaveProperty('dx');
      expect(p).toHaveProperty('dy');
      expect(p).toHaveProperty('alpha');
      expect(p).toHaveProperty('emoji');
    }
  });
});

// ---------------------------------------------------------------------------
describe('spawnPuddle(x, y)', () => {
  it('sets puddleAlpha > 0', () => {
    spawnPuddle(400, 400);
    expect(puddleAlpha).toBeGreaterThan(0);
  });

  it('adds particles to overlayParticles', () => {
    spawnPuddle(400, 400);
    expect(overlayParticles.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
describe('updateOverlayParticles()', () => {
  it('particles move by dx, dy each frame', () => {
    overlayParticles.push({
      x: 100, y: 100, dx: 5, dy: 3,
      gravity: 0, alpha: 1, fade: 0,
      rot: 0, rotSpd: 0,
    });
    updateOverlayParticles();
    expect(overlayParticles[0].x).toBeCloseTo(105);
    expect(overlayParticles[0].y).toBeCloseTo(103);
  });

  it('alpha decreases by fade each frame', () => {
    overlayParticles.push({
      x: 100, y: 100, dx: 0, dy: 0,
      gravity: 0, alpha: 1, fade: 0.1,
      rot: 0, rotSpd: 0,
    });
    updateOverlayParticles();
    expect(overlayParticles[0].alpha).toBeCloseTo(0.9);
  });

  it('dead particles (alpha <= 0) are removed', () => {
    overlayParticles.push({
      x: 100, y: 100, dx: 0, dy: 0,
      gravity: 0, alpha: 0.01, fade: 0.1,
      rot: 0, rotSpd: 0,
    });
    updateOverlayParticles();
    expect(overlayParticles.length).toBe(0);
  });

  it('live particles are kept', () => {
    overlayParticles.push({
      x: 100, y: 100, dx: 0, dy: 0,
      gravity: 0, alpha: 0.9, fade: 0.01,
      rot: 0, rotSpd: 0,
    });
    updateOverlayParticles();
    expect(overlayParticles.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe('comboPopups', () => {
  it('keeps a hit at the top of the field visible as its popup rises', () => {
    comboPopups.push({ x: 600, y: -10, text: 'HIT! 1/3', timer: 60 });
    updateComboPopups();
    drawComboPopups();
    expect(ctxMock.fillText).toHaveBeenCalledWith('HIT! 1/3', 600, 40);
  });

  it('keeps wide bonus labels inside the field at either edge', () => {
    const text = '💊 -50% срочности!';
    for (const x of [10, WORLD.width-10]) {
      ctxMock.measureText.mockReturnValueOnce({ width: 240 });
      comboPopups.push({ x, y: 156, text, timer: 80 });
    }
    drawComboPopups();
    expect(ctxMock.fillText).toHaveBeenCalledWith(text, 132, 120);
    expect(ctxMock.fillText).toHaveBeenCalledWith(text, WORLD.width-132, 120);
  });

  it('timer decreases each frame via updateComboPopups()', () => {
    comboPopups.push({ x: 100, y: 100, text: 'HIT!', timer: 10, color: '#fff' });
    updateComboPopups();
    expect(comboPopups[0].timer).toBe(9);
  });

  it('popup is removed when timer <= 0', () => {
    comboPopups.push({ x: 100, y: 100, text: 'HIT!', timer: 1, color: '#fff' });
    updateComboPopups();
    expect(comboPopups.length).toBe(0);
  });

  it('popup with timer > 1 is kept', () => {
    comboPopups.push({ x: 100, y: 100, text: 'HIT!', timer: 5, color: '#fff' });
    updateComboPopups();
    expect(comboPopups.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe('pawTrails', () => {
  it('spawnPawTrail adds a trail only every 7th call', () => {
    for (let i = 0; i < 6; i++) spawnPawTrail(100, 100);
    expect(pawTrails.length).toBe(0);
    spawnPawTrail(100, 100); // 7th call
    expect(pawTrails.length).toBe(1);
  });

  it('spawned trail has correct shape', () => {
    // advance counter to next multiple of 7
    _pawSpawnCounter = 6;
    spawnPawTrail(200, 300);
    expect(pawTrails[0]).toMatchObject({ x: 200, y: 300 });
    expect(pawTrails[0].alpha).toBeGreaterThan(0);
    expect(pawTrails[0].fade).toBeGreaterThan(0);
    expect(pawTrails[0].size).toBeGreaterThan(0);
  });

  it('updatePawTrails decreases alpha by fade each frame', () => {
    pawTrails.push({ x: 100, y: 100, alpha: 0.45, fade: 0.007, size: 14 });
    updatePawTrails();
    expect(pawTrails[0].alpha).toBeCloseTo(0.443);
  });

  it('updatePawTrails removes trail when alpha <= 0', () => {
    pawTrails.push({ x: 100, y: 100, alpha: 0.005, fade: 0.007, size: 14 });
    updatePawTrails();
    expect(pawTrails.length).toBe(0);
  });

  it('updatePawTrails keeps trail while alpha > 0', () => {
    pawTrails.push({ x: 100, y: 100, alpha: 0.45, fade: 0.007, size: 14 });
    updatePawTrails();
    expect(pawTrails.length).toBe(1);
  });

  it('multiple trails are all updated independently', () => {
    pawTrails.push({ x: 10, y: 10, alpha: 0.45, fade: 0.007, size: 14 });
    pawTrails.push({ x: 20, y: 20, alpha: 0.005, fade: 0.007, size: 14 }); // will die
    pawTrails.push({ x: 30, y: 30, alpha: 0.3, fade: 0.007, size: 14 });
    updatePawTrails();
    expect(pawTrails.length).toBe(2);
  });
});
