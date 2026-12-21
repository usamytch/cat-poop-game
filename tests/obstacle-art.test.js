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
    expect(ctxMock.drawImage).toHaveBeenLastCalledWith(expect.anything(), movedX, mover.y);
    expect(mover.x).toBe(movedX);
  });
});
