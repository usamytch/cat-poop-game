// ==========================================
// integration/play-feel-regression.test.js
// Repeatable play-feel scenarios for core game loops.
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, resetPlayingState, hitOwner } from '../setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetPlayingState();
  level = 3;
  owner.active = true;
  owner.speed = 2.0;
});

describe('play-feel regression scenarios', () => {
  it('open-level chase makes steady progress without excessive facing churn', () => {
    owner.x = 80;
    owner.y = 80;
    owner.speed = 2.1;
    player.x = 620;
    player.y = 320;

    const startX = owner.x;
    const startY = owner.y;
    let facingChanges = 0;
    let prevFacingX = owner.facingX;
    let prevFacingY = owner.facingY;

    for (let frame = 0; frame < 240; frame++) {
      player.x = 620 + Math.sin(frame * 0.05) * 70;
      player.y = 320 + Math.cos(frame * 0.05) * 50;

      owner._moveTowardTarget(player.x, player.y, owner.speed);

      const dx = Math.abs(owner.facingX - prevFacingX);
      const dy = Math.abs(owner.facingY - prevFacingY);
      if (dx > 0.3 || dy > 0.3) {
        facingChanges++;
        prevFacingX = owner.facingX;
        prevFacingY = owner.facingY;
      }
    }

    const netDx = owner.x - startX;
    const netDy = owner.y - startY;
    expect(netDx * netDx + netDy * netDy).toBeGreaterThan(140 * 140);
    expect(facingChanges).toBeLessThan(20);
  });

  it('basement horizontal corridor movement stays on axis and progresses', () => {
    basementMode = 'corridor';
    owner.currentNode = { col: 2, row: 6 };
    owner.nextNode = { col: 3, row: 6 };
    owner.nodeQueue = [{ col: 4, row: 6 }, { col: 5, row: 6 }];
    owner.moveProgress = 0;
    owner.segmentLength = GRID;
    owner.pathTimer = 100;

    const startPx = cellToPixel(2, 6);
    owner.x = startPx.x;
    owner.y = startPx.y;

    let previousProgress = owner.moveProgress;
    for (let frame = 0; frame < 6; frame++) {
      owner._updateGridMovement(2);
      expect(owner.moveProgress).toBeGreaterThan(previousProgress);
      previousProgress = owner.moveProgress;
      expect(owner.y).toBeCloseTo(startPx.y, 5);
    }

    expect(owner.x).toBeGreaterThan(startPx.x);
  });

  it('basement patrol keeps making valid progress across corridor and DFS seeds', () => {
    const originalCanSeePlayer = owner._canSeePlayer;
    owner._canSeePlayer = () => false;

    try {
      for (const mode of ['corridor', 'dfs']) {
        for (let seed = 1; seed <= 6; seed++) {
          level = mode === 'dfs' ? 20 : 9;
          globalSeed = seed * 7919;
          cheatBasement = mode === 'corridor';
          cheatDfs = mode === 'dfs';
          generateLevel();
          owner.activate();
          owner.awarenessState = 'guard';
          owner.lastKnownTarget = null;
          owner.pathTimer = 0;

          const startX = owner.x;
          const startY = owner.y;
          let maxDistanceSq = 0;
          for (let frame = 0; frame < 180; frame++) {
            owner._updateAwareness();
            if (owner.nextNode) {
              const dc = Math.abs(owner.nextNode.col - owner.currentNode.col);
              const dr = Math.abs(owner.nextNode.row - owner.currentNode.row);
              expect(dc + dr, `${mode} seed=${seed} frame=${frame}`).toBe(1);
            }
            const dx = owner.x - startX;
            const dy = owner.y - startY;
            maxDistanceSq = Math.max(maxDistanceSq, dx * dx + dy * dy);
          }

          expect(maxDistanceSq, `${mode} seed=${seed} stayed frozen`).toBeGreaterThan(GRID * GRID);
          expect(owner.awarenessState).toBe('search');
        }
      }
    } finally {
      owner._canSeePlayer = originalCanSeePlayer;
    }
  });

  it('panic pressure has a stronger shake near failure than at panic threshold', () => {
    player.urge = player.maxUrge * 0.8;
    player.update();
    const shake80 = panicShake;

    panicShake = 0;
    player.urge = player.maxUrge * 0.95;
    player.update();
    const shake95 = panicShake;

    expect(shake80).toBeGreaterThan(0);
    expect(shake95).toBeGreaterThan(shake80);
    expect(gameState).toBe('playing');
  });

  it('three-hit combo forces owner flee and cleanup after flee expires', () => {
    player.urge = 50;
    owner.x = 850;
    owner.y = 320;

    hitOwner();
    hitOwner();
    hitOwner();

    expect(comboCount).toBe(0);
    const fleeDuration = owner.fleeTimer;
    expect(fleeDuration).toBeGreaterThanOrEqual(DIFF.normal.comboFleeMin);
    expect(fleeDuration).toBeLessThanOrEqual(DIFF.normal.comboFleeMax);
    expect(owner.facePoops).toHaveLength(3);
    expect(comboPopups.some(p => p.text.includes('COMBO'))).toBe(true);

    player.x = 80;
    player.y = 80;
    owner.x = 900;
    owner.y = 500;
    owner.fleeTarget = { x: owner.x, y: owner.y };

    for (let frame = 0; frame < fleeDuration; frame++) {
      owner.update();
    }
    owner.update();

    expect(owner.fleeTimer).toBe(0);
    expect(owner.facePoops).toEqual([]);
    expect(owner.poopHits).toBe(0);
  });
});
