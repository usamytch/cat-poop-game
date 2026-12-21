import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadGame, ctxMock } from './setup.js';

beforeAll(() => {
  loadGame();
  ctxMock.bezierCurveTo = vi.fn();
  ctxMock.quadraticCurveTo = vi.fn();
  for (const file of ['renderer-obstacles', 'renderer-bg']) {
    const url = new URL('../js/' + file + '.js', import.meta.url);
    vm.runInThisContext(readFileSync(url, 'utf8'), { filename: url.pathname });
  }
});

describe('obstacle artwork', () => {
  it('resizes the buffer for CSS size and DPR and invalidates sprites only on change', () => {
    const full = { width: 1200, height: 700 };
    for (const scale of [1.25, 2, 3, 4]) {
      resizeGameCanvas(full, scale);
      expect(canvas.width).toBe(1200 * Math.min(scale, 3));
      expect(canvas.height).toBe(700 * Math.min(scale, 3));
    }
    const cached = getEmojiCanvas('🐟', 18);
    expect(resizeGameCanvas(full, 3)).toBe(false);
    expect(resizeGameCanvas({ width: 0, height: 0 }, 3)).toBe(false);
    expect(getEmojiCanvas('🐟', 18)).toBe(cached);
    expect(resizeGameCanvas({ width: 668.57, height: 390 }, 2)).toBe(true);
    expect([canvas.width, canvas.height]).toEqual([1337, 780]);
    expect(getEmojiCanvas('🐟', 18)).not.toBe(cached);
    resizeGameCanvas(full, 1);
  });

  it('lights the maze without painting over the bricks under the bulb', () => {
    ctxMock.fillRect.mockClear();
    _drawBasementBulb(ctxMock);
    expect(ctxMock.fillRect).not.toHaveBeenCalled();
  });

  it('draws every wall palette without altering the occupied cells or seed', () => {
    const cells = [...occupiedCells];
    const seed = levelSeed;
    for (const theme of locationThemes) {
      for (let tier = 0; tier <= (theme.arcadePalettes?.length || 0); tier++) {
        currentLocation = makeActLocationTheme(theme, tier);
        ctxMock.save.mockClear();
        ctxMock.restore.mockClear();
        _drawBgTo(ctxMock);
        expect(ctxMock.restore.mock.calls.length).toBe(ctxMock.save.mock.calls.length);
      }
    }
    expect([...occupiedCells]).toEqual(cells);
    expect(levelSeed).toBe(seed);
  });

  it('clips every furniture drawing to both extremes of its catalog footprint', () => {
    const basement = locationThemes.find(t => t.key === 'basement');
    for (const [type, spec] of Object.entries(obstacleCatalog)) {
      if (type.startsWith('wall_') || basement.obstacleTypes.includes(type)) continue;
      const theme = locationThemes.find(t => t.obstacleTypes.includes(type)) || basement;
      for (const size of [0, 1]) {
        currentLocation = makeActLocationTheme(theme, size);
        const width = spec.wCells[size] * GRID, height = spec.hCells[size] * GRID;
        ctxMock.fill.mockClear();
        ctxMock.clip.mockClear();
        _drawObstacleTo(ctxMock, { x: 0, y: 0, width, height, type }, true);
        expect(ctxMock.rect).toHaveBeenLastCalledWith(0, 0, width, height);
        expect(ctxMock.clip).toHaveBeenCalledOnce();
        expect(ctxMock.fill.mock.calls.length, type).toBeGreaterThan(1);
      }
    }
  });

  it('draws a continuous rim around two joined walls', () => {
    ctxMock.fillRect.mockClear();
    _drawMasonryTo(ctxMock, [makeCellRect(1, 0, 1, 1), makeCellRect(2, 0, 1, 1)]);
    const verticalEdges = ctxMock.fillRect.mock.calls.filter(([, , w, h]) => h === GRID && w < GRID);
    expect(verticalEdges).toEqual([[GRID, WORLD.topPadding, 3, GRID], [GRID * 3 - 4, WORLD.topPadding, 4, GRID]]);
  });

  it('reuses the moving sprite at its actual position without mutating geometry', () => {
    level = 5;
    globalSeed = 0;
    generateLevel();
    const mover = obstacles.find(o => o.moving);
    expect(mover).toBeDefined();
    const movedX = mover.x + 0.5;
    mover.x = movedX;
    ctxMock.fill.mockClear();
    drawObstacle(mover);
    expect(ctxMock.fill).not.toHaveBeenCalled();
    expect(ctxMock.drawImage).toHaveBeenLastCalledWith(expect.anything(), movedX, mover.y, mover.width, mover.height);
    expect(mover.x).toBe(movedX);
  });
});
