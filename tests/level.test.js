// ==========================================
// level.test.js — generateLevel() and updateObstacles()
// ==========================================
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  level = 1;
  score = 0;
  difficulty = 'normal';
  player.x = 90;
  player.y = 400;
  // Используем актуальный размер из игрового объекта — не хардкодим
  // player.size уже задан в player.js
  obstacles.length = 0;
  bonuses.length = 0;
  occupiedCells.clear();
  // Fix globalSeed to 0 so all level-generation tests remain deterministic
  globalSeed = 0;
});

function rectsOverlapCells(a, b) {
  return a.col < b.col + b.wCells &&
    a.col + a.wCells > b.col &&
    a.row < b.row + b.hCells &&
    a.row + a.hCells > b.row;
}

function rectOverlapsCellSet(rect, cells) {
  for (let r = rect.row; r < rect.row + rect.hCells; r++) {
    for (let c = rect.col; c < rect.col + rect.wCells; c++) {
      if (cells.has(cellKey(c, r))) return true;
    }
  }
  return false;
}

function itemCellRect(item) {
  return { col: item.col, row: item.row, wCells: item.wCells, hCells: item.hCells };
}

function expandTestRect(rect, margin) {
  return {
    col: Math.max(0, rect.col - margin),
    row: Math.max(0, rect.row - margin),
    wCells: Math.min(GRID_COLS, rect.col + rect.wCells + margin) - Math.max(0, rect.col - margin),
    hCells: Math.min(GRID_ROWS, rect.row + rect.hCells + margin) - Math.max(0, rect.row - margin),
  };
}

function litterMarginRect(margin = 1) {
  const lb = pixelToCell(litterBox.x, litterBox.y);
  return {
    col: lb.col - margin,
    row: lb.row - margin,
    wCells: litterBox.width / GRID + margin * 2,
    hCells: litterBox.height / GRID + margin * 2,
  };
}

function currentSpawnSafetyRect() {
  const spawnCell = pixelToCell(player.x, player.y);
  return {
    col: Math.max(0, Math.min(spawnCell.col, GRID_COLS - 3)),
    row: Math.max(0, Math.min(spawnCell.row - (spawnCell.row > 0 ? 2 : 0), GRID_ROWS - 3)),
    wCells: 3,
    hCells: 3,
  };
}

function movingSweepRect(ob) {
  const rangeCells = ob.moving && ob.range > 0 ? Math.ceil(ob.range / GRID) : 0;
  if (ob.axis === 'x') {
    return {
      col: Math.max(0, ob.col - rangeCells),
      row: ob.row,
      wCells: Math.min(GRID_COLS, ob.col + ob.wCells + rangeCells) - Math.max(0, ob.col - rangeCells),
      hCells: ob.hCells,
    };
  }
  return {
    col: ob.col,
    row: Math.max(0, ob.row - rangeCells),
    wCells: ob.wCells,
    hCells: Math.min(GRID_ROWS, ob.row + ob.hCells + rangeCells) - Math.max(0, ob.row - rangeCells),
  };
}

function pathToLitterEntry() {
  const start = pixelToCell(player.x + player.size / 2, player.y + player.size / 2);
  return _findPathToLitterEntry(start.col, start.row, player.size, player.size);
}

function expectReachableLitterEntry(label) {
  const path = pathToLitterEntry();
  expect(path, `${label}: path from spawn to a free litterBox entry cell`).not.toBeNull();
  expect(path.length, `${label}: path should have at least 1 step`).toBeGreaterThan(0);
}

function expectBoundedFreeRunsAtLeast(getFree, length, minRun, label) {
  let i = 0;
  while (i < length) {
    while (i < length && !getFree(i)) i++;
    const start = i;
    while (i < length && getFree(i)) i++;
    const end = i;
    const run = end - start;
    if (run === 0) continue;

    const boundedBefore = start > 0 && !getFree(start - 1);
    const boundedAfter = end < length && !getFree(end);
    if (boundedBefore && boundedAfter) {
      expect(run, `${label}: bounded free run ${start}..${end - 1} is too narrow`).toBeGreaterThanOrEqual(minRun);
    }
  }
}

// ---------------------------------------------------------------------------
describe('room composition', () => {
  it('keeps the primary group, its passages and the full motion envelope clear', () => {
    for (const [i, theme] of getNormalLocationThemes().entries()) {
      for (const seed of [1, 21, 54, 77, 104]) {
        level = i * 5 + 5 + (seed % 2) * 25;
        globalSeed = seed;
        cheatLocationKey = theme.key;
        generateLevel();

        const group = ROOM_GROUPS[theme.key];
        expect(obstacles.slice(0, group[0].length).map(o => o.type)).toEqual(group[0].map(piece => piece[0]));
        const sweeps = obstacles.map(movingSweepRect);
        for (const [index, sweep] of sweeps.entries()) {
          expect(sweeps.slice(index + 1).some(other => rectsOverlapCells(sweep, other))).toBe(false);
          expect(rectsOverlapCells(sweep, currentSpawnSafetyRect())).toBe(false);
          expect(rectsOverlapCells(sweep, litterMarginRect())).toBe(false);
          expect(decorItems.some(zone => rectsOverlapCells(sweep, zone))).toBe(false);
        }
        if (theme.key === 'kitchen') {
          const [table, tucked, loose] = obstacles;
          expect(tucked.row).toBe(table.row + table.hCells);
          expect(tucked.col).toBeGreaterThan(table.col);
          expect(tucked.col).toBeLessThan(table.col + table.wCells - 1);
          const aisle = Math.max(loose.col - table.col - table.wCells, table.col - loose.col - loose.wCells);
          expect(aisle).toBe(2);
          expect(obstacles.filter(o => o.type === 'fridge').length).toBeLessThanOrEqual(1);
        } else if (theme.key === 'country') {
          expect(obstacles.slice(0, 2).map(o => o.surrealGroup)).toEqual([0, 1]);
        }
      }
    }
  });

  it('keeps bonuses accessible after the furniture switches on the four regression maps', () => {
    level = 25;
    for (const [seed, mode] of [[1846789985, 'normal'], [2143122426, 'normal'], [744013330, 'chaos'], [210847743, 'chaos']]) {
      globalSeed = seed;
      difficulty = mode;
      generateLevel();
      const { spawn } = currentLevelQualityReport;
      expect(currentLocation.key).toBe('country');
      expect(currentLevelQualityReport.valid).toBe(true);
      _switchCountryPhase();
      expect(buildLevelQualityReport(spawn.col, spawn.row).reasons).toEqual([]);
    }
  });

  it('keeps the basement goal outside the banner without accepting a dead-end entrance', () => {
    level = 1;
    difficulty = 'chaos';
    globalSeed = 1133850999;
    cheatDfs = true;
    generateLevel();
    expect(basementMode).toBe('dfs');
    expect(currentLevelQualityReport.reasons).toEqual([]);
    const banner = pixelRectToCellRect(290, 14, 620, 82, 1);
    expect(rectsOverlapCells(_currentLitterCellRect(), banner)).toBe(false);
  });

  it('places adjacent keepsakes in distinct wall cells in both mazes', () => {
    level = 25;
    for (const mode of ['corridor', 'dfs']) {
      cheatDfs = mode === 'dfs';
      cheatBasement = !cheatDfs;
      generateLevel();
      const finds = decorItems.filter(d => d.wallEmbed);
      expect(new Set(finds.map(d => cellKey(d.col, d.row))).size).toBe(finds.length);
      expect(finds.slice(0, 2).map(d => d.type)).toEqual(['teddyBear', 'toyCar']);
      for (let i = 1; i < finds.length; i += 2) {
        const a = finds[i - 1], b = finds[i];
        expect(Math.abs(a.col - b.col) + Math.abs(a.row - b.row)).toBe(1);
      }
    }
  });
});

describe('generateLevel()', () => {
  it('obstacles array is not empty after generation', () => {
    generateLevel();
    expect(obstacles.length).toBeGreaterThan(0);
  });

  it('player spawns in one of the four corners of the play area', () => {
    const b = getPlayBounds();
    const corners = [
      { x: b.left,                    y: b.top },                   // top-left
      { x: b.right - player.size,     y: b.top },                   // top-right
      { x: b.left,                    y: b.bottom - player.size },  // bottom-left
      { x: b.right - player.size,     y: b.bottom - player.size },  // bottom-right
    ];
    // Run several seeds to confirm all spawns land in a corner
    for (let s = 0; s < 8; s++) {
      globalSeed = s * 1000;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      const isCorner = corners.some(c =>
        Math.abs(player.x - c.x) < GRID && Math.abs(player.y - c.y) < GRID
      );
      expect(isCorner, `seed=${s}: player at (${player.x},${player.y}) is not near any corner`).toBe(true);
    }
  });

  it('player spawns in different corners across different seeds', () => {
    const b = getPlayBounds();
    const spawnedCorners = new Set();
    for (let s = 0; s < 20; s++) {
      globalSeed = s * 777;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      // Classify corner by quadrant
      const isLeft  = player.x < (b.left + b.right) / 2;
      const isTop   = player.y < (b.top + b.bottom) / 2;
      spawnedCorners.add(`${isLeft ? 'L' : 'R'}-${isTop ? 'T' : 'B'}`);
    }
    // With 20 seeds we expect at least 2 distinct corners
    expect(spawnedCorners.size).toBeGreaterThanOrEqual(2);
  });

  it('litterBox has x, y, width, height', () => {
    generateLevel();
    expect(litterBox).toHaveProperty('x');
    expect(litterBox).toHaveProperty('y');
    expect(litterBox).toHaveProperty('width');
    expect(litterBox).toHaveProperty('height');
    expect(typeof litterBox.x).toBe('number');
    expect(typeof litterBox.y).toBe('number');
  });

  it('bonuses contains at least one element', () => {
    generateLevel();
    expect(bonuses.length).toBeGreaterThan(0);
  });

  it('obstacles do not overlap with litterBox', () => {
    generateLevel();
    const lb = { x: litterBox.x, y: litterBox.y, width: litterBox.width, height: litterBox.height };
    for (const ob of obstacles) {
      const overlaps = rectsOverlap(ob, lb);
      expect(overlaps, `obstacle ${ob.id} overlaps litterBox`).toBe(false);
    }
  });

  it('obstacles stay within getPlayBounds()', () => {
    generateLevel();
    const b = getPlayBounds();
    for (const ob of obstacles) {
      expect(ob.x, `${ob.id} x < left`).toBeGreaterThanOrEqual(b.left - 1);
      expect(ob.y, `${ob.id} y < top`).toBeGreaterThanOrEqual(b.top - 1);
      expect(ob.x + ob.width, `${ob.id} right > right bound`).toBeLessThanOrEqual(b.right + 1);
      expect(ob.y + ob.height, `${ob.id} bottom > bottom bound`).toBeLessThanOrEqual(b.bottom + 1);
    }
  });

  it('same run seed + level → same generation (deterministic)', () => {
    level = 3;
    score = 0;
    generateLevel();
    const obs1 = obstacles.map(o => ({ id: o.id, x: o.x, y: o.y }));
    const lb1 = { x: litterBox.x, y: litterBox.y };

    obstacles.length = 0;
    bonuses.length = 0;
    occupiedCells.clear();
    generateLevel();
    const obs2 = obstacles.map(o => ({ id: o.id, x: o.x, y: o.y }));
    const lb2 = { x: litterBox.x, y: litterBox.y };

    expect(obs1).toEqual(obs2);
    expect(lb1).toEqual(lb2);
  });

  it('getLevelProgression maps raw levels to 5-level acts and effectiveLevel', () => {
    const cases = [
      { lvl: 1,  actIndex: 0, actStep: 1, effectiveLevel: 1.0,  loc: 'hall',     variantTier: 0, modifier: null },
      { lvl: 5,  actIndex: 0, actStep: 5, effectiveLevel: 5.0,  loc: 'hall',     variantTier: 0, modifier: null },
      { lvl: 6,  actIndex: 1, actStep: 1, effectiveLevel: 2.5,  loc: 'bathroom', variantTier: 0, modifier: null },
      { lvl: 10, actIndex: 1, actStep: 5, effectiveLevel: 6.5,  loc: 'bathroom', variantTier: 0, modifier: null },
      { lvl: 11, actIndex: 2, actStep: 1, effectiveLevel: 4.0,  loc: 'kitchen',  variantTier: 0, modifier: null },
      { lvl: 25, actIndex: 4, actStep: 5, effectiveLevel: 11.0, loc: 'country',  variantTier: 0, modifier: null },
      { lvl: 26, actIndex: 5, actStep: 1, effectiveLevel: 8.5,  loc: 'hall',     variantTier: 1, modifier: 'clutter' },
    ];

    for (const c of cases) {
      const p = getLevelProgression(c.lvl);
      expect(p.actIndex, `level ${c.lvl} actIndex`).toBe(c.actIndex);
      expect(p.actStep, `level ${c.lvl} actStep`).toBe(c.actStep);
      expect(p.effectiveLevel, `level ${c.lvl} effectiveLevel`).toBeCloseTo(c.effectiveLevel);
      expect(p.locationTheme.key, `level ${c.lvl} location`).toBe(c.loc);
      expect(p.variantTier, `level ${c.lvl} variantTier`).toBe(c.variantTier);
      expect(p.modifier ? p.modifier.key : null, `level ${c.lvl} modifier`).toBe(c.modifier);
    }
  });

  it('effectiveLevel has sawtooth pacing across act boundaries', () => {
    expect(getEffectiveLevel(5)).toBeGreaterThan(getEffectiveLevel(4));
    expect(getEffectiveLevel(6)).toBeLessThan(getEffectiveLevel(5));
    expect(getEffectiveLevel(6)).toBeGreaterThan(getEffectiveLevel(1));
  });

  it('normal locations follow 5-level blocks before variants repeat', () => {
    expect(getLevelProgression(1).locationTheme.key).toBe('hall');
    expect(getLevelProgression(5).locationTheme.key).toBe('hall');
    expect(getLevelProgression(6).locationTheme.key).toBe('bathroom');
    expect(getLevelProgression(10).locationTheme.key).toBe('bathroom');
    expect(getLevelProgression(11).locationTheme.key).toBe('kitchen');
    expect(getLevelProgression(21).locationTheme.key).toBe('country');
    expect(getLevelProgression(26).locationTheme.key).toBe('hall');
    expect(getLevelProgression(26).variantTier).toBe(1);
  });

  it('uses authored arcade swaps for II–V and then cycles them', () => {
    const hall = locationThemes.find(theme => theme.key === 'hall');
    expect(makeActLocationTheme(hall, 0)).toBe(hall);

    for (let tier = 1; tier <= hall.arcadePalettes.length; tier++) {
      const variant = makeActLocationTheme(hall, tier);
      expect(variant.palette).toBe(hall.arcadePalettes[tier - 1]);
      expect(variant.paletteName).toBe(hall.arcadePalettes[tier - 1].name);
      expect(variant.name).toContain(romanNumeral(tier + 1));
    }

    const cycled = makeActLocationTheme(hall, hall.arcadePalettes.length + 1);
    expect(cycled.palette).toBe(hall.arcadePalettes[0]);
    expect(hall.palette.wall).toBe('#e8d8c3');
  });

  it('from level 5, some obstacles have moving = true', () => {
    level = 5;
    score = 0;
    let foundMoving = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      score = attempt * 100;
      obstacles.length = 0;
      bonuses.length = 0;
      occupiedCells.clear();
      generateLevel();
      if (obstacles.some(o => o.moving)) { foundMoving = true; break; }
    }
    expect(foundMoving).toBe(true);
  });

  it('level < 5: no moving obstacles', () => {
    level = 4;
    score = 0;
    generateLevel();
    expect(obstacles.every(o => !o.moving)).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // Invariant: gap between any two obstacles is either 0 (flush) or ≥1 cell (40px passable).
  // A gap of 1..39px would be neither flush nor passable — a violation.
  // With grid-aligned static obstacles gaps are always multiples of 40px, so only
  // moving obstacles can create intermediate gaps.
  // ---------------------------------------------------------------------------

  it('static obstacles: any gap between obstacles is 0 (flush) or ≥ GRID px (passable)', () => {
    // Level 4 — no moving obstacles, pure static case
    level = 4;
    score = 0;
    for (let s = 0; s < 8; s++) {
      globalSeed = s * 1337;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const b = getPlayBounds();
      for (let i = 0; i < obstacles.length; i++) {
        for (let j = i + 1; j < obstacles.length; j++) {
          const a = obstacles[i], bOb = obstacles[j];
          // Horizontal gap (only meaningful when they overlap vertically)
          const vertOverlap = a.y < bOb.y + bOb.height && a.y + a.height > bOb.y;
          if (vertOverlap) {
            const gapRight  = bOb.x - (a.x + a.width);   // B is to the right of A
            const gapLeft   = a.x - (bOb.x + bOb.width); // A is to the right of B
            const hGap = Math.max(gapRight, gapLeft);
            if (hGap > 0) {
              expect(hGap, `seed=${s}: horizontal gap ${hGap}px between ${a.id} and ${bOb.id} is not passable (< GRID=${GRID})`).toBeGreaterThanOrEqual(GRID);
            }
          }
          // Vertical gap (only meaningful when they overlap horizontally)
          const horizOverlap = a.x < bOb.x + bOb.width && a.x + a.width > bOb.x;
          if (horizOverlap) {
            const gapDown = bOb.y - (a.y + a.height);   // B is below A
            const gapUp   = a.y - (bOb.y + bOb.height); // A is below B
            const vGap = Math.max(gapDown, gapUp);
            if (vGap > 0) {
              expect(vGap, `seed=${s}: vertical gap ${vGap}px between ${a.id} and ${bOb.id} is not passable (< GRID=${GRID})`).toBeGreaterThanOrEqual(GRID);
            }
          }
        }
      }
    }
  });

  it('moving obstacles: at extreme position gap to any neighbor is 0 (flush) or ≥ GRID px (passable)', () => {
    // Level 5+ — moving obstacles present
    level = 5;
    score = 0;
    let testedMoving = false;
    for (let s = 0; s < 15; s++) {
      globalSeed = s * 999;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const movingObs = obstacles.filter(o => o.moving);
      if (movingObs.length === 0) continue;
      testedMoving = true;

      for (const mov of movingObs) {
        // Simulate extreme positions: +range and -range along axis
        const extremes = [
          { x: mov.baseX + (mov.axis === 'x' ? mov.range : 0), y: mov.baseY + (mov.axis === 'y' ? mov.range : 0) },
          { x: mov.baseX - (mov.axis === 'x' ? mov.range : 0), y: mov.baseY - (mov.axis === 'y' ? mov.range : 0) },
        ];

        for (const pos of extremes) {
          const movRect = { x: pos.x, y: pos.y, width: mov.width, height: mov.height };

          for (const other of obstacles) {
            if (other.id === mov.id) continue;
            const otherRect = { x: other.baseX, y: other.baseY, width: other.width, height: other.height };

            // Check horizontal gap when vertically overlapping
            const vertOverlap = movRect.y < otherRect.y + otherRect.height && movRect.y + movRect.height > otherRect.y;
            if (vertOverlap) {
              const gapRight = otherRect.x - (movRect.x + movRect.width);
              const gapLeft  = movRect.x - (otherRect.x + otherRect.width);
              const hGap = Math.max(gapRight, gapLeft);
              if (hGap > 0) {
                expect(hGap, `seed=${s}: moving ${mov.id} at extreme x=${pos.x} has horizontal gap ${hGap}px to ${other.id} — not passable (< GRID=${GRID})`).toBeGreaterThanOrEqual(GRID);
              }
            }

            // Check vertical gap when horizontally overlapping
            const horizOverlap = movRect.x < otherRect.x + otherRect.width && movRect.x + movRect.width > otherRect.x;
            if (horizOverlap) {
              const gapDown = otherRect.y - (movRect.y + movRect.height);
              const gapUp   = movRect.y - (otherRect.y + otherRect.height);
              const vGap = Math.max(gapDown, gapUp);
              if (vGap > 0) {
                expect(vGap, `seed=${s}: moving ${mov.id} at extreme y=${pos.y} has vertical gap ${vGap}px to ${other.id} — not passable (< GRID=${GRID})`).toBeGreaterThanOrEqual(GRID);
              }
            }
          }
        }
      }
    }
    // Ensure we actually tested at least one moving obstacle
    expect(testedMoving, 'no moving obstacles found across 15 seeds at level 5').toBe(true);
  });

  it('moving obstacles: at extreme position gap to play-area boundary is 0 (flush) or ≥ GRID px', () => {
    level = 5;
    score = 0;
    let testedMoving = false;
    for (let s = 0; s < 15; s++) {
      globalSeed = s * 1111;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const movingObs = obstacles.filter(o => o.moving);
      if (movingObs.length === 0) continue;
      testedMoving = true;

      const b = getPlayBounds();
      for (const mov of movingObs) {
        const extremes = [
          { x: mov.baseX + (mov.axis === 'x' ? mov.range : 0), y: mov.baseY + (mov.axis === 'y' ? mov.range : 0) },
          { x: mov.baseX - (mov.axis === 'x' ? mov.range : 0), y: mov.baseY - (mov.axis === 'y' ? mov.range : 0) },
        ];
        for (const pos of extremes) {
          // Must stay within play bounds at extreme position
          expect(pos.x, `seed=${s}: moving ${mov.id} extreme x=${pos.x} < left bound`).toBeGreaterThanOrEqual(b.left);
          expect(pos.y, `seed=${s}: moving ${mov.id} extreme y=${pos.y} < top bound`).toBeGreaterThanOrEqual(b.top);
          expect(pos.x + mov.width,  `seed=${s}: moving ${mov.id} extreme right=${pos.x + mov.width} > right bound`).toBeLessThanOrEqual(b.right);
          expect(pos.y + mov.height, `seed=${s}: moving ${mov.id} extreme bottom=${pos.y + mov.height} > bottom bound`).toBeLessThanOrEqual(b.bottom);
        }
      }
    }
    expect(testedMoving, 'no moving obstacles found across 15 seeds at level 5').toBe(true);
  });

  it('all obstacle positions are grid-aligned (x and y are multiples of GRID from play bounds)', () => {
    generateLevel();
    const b = getPlayBounds();
    for (const ob of obstacles) {
      const relX = ob.x - b.left;
      const relY = ob.y - b.top;
      expect(relX % GRID, `${ob.id} x not grid-aligned: relX=${relX}`).toBe(0);
      expect(relY % GRID, `${ob.id} y not grid-aligned: relY=${relY}`).toBe(0);
    }
  });

  it('all obstacle sizes are multiples of GRID', () => {
    generateLevel();
    for (const ob of obstacles) {
      expect(ob.width % GRID, `${ob.id} width=${ob.width} not multiple of GRID`).toBe(0);
      expect(ob.height % GRID, `${ob.id} height=${ob.height} not multiple of GRID`).toBe(0);
    }
  });

  it('no two obstacles share a grid cell', () => {
    generateLevel();
    const b = getPlayBounds();
    const cellMap = new Map();
    for (const ob of obstacles) {
      const col = Math.round((ob.x - b.left) / GRID);
      const row = Math.round((ob.y - b.top) / GRID);
      const wCells = ob.width / GRID;
      const hCells = ob.height / GRID;
      for (let r = row; r < row + hCells; r++) {
        for (let c = col; c < col + wCells; c++) {
          const key = `${c},${r}`;
          expect(cellMap.has(key), `cell ${key} occupied by both ${cellMap.get(key)} and ${ob.id}`).toBe(false);
          cellMap.set(key, ob.id);
        }
      }
    }
  });

  it('litterBox is grid-aligned', () => {
    generateLevel();
    const b = getPlayBounds();
    const relX = litterBox.x - b.left;
    const relY = litterBox.y - b.top;
    expect(relX % GRID).toBe(0);
    expect(relY % GRID).toBe(0);
  });

  it('litterBox does not share grid cells with any obstacle', () => {
    generateLevel();
    const b = getPlayBounds();
    const lbCol = Math.round((litterBox.x - b.left) / GRID);
    const lbRow = Math.round((litterBox.y - b.top) / GRID);
    const lbWCells = litterBox.width / GRID;
    const lbHCells = litterBox.height / GRID;

    for (const ob of obstacles) {
      const obCol = Math.round((ob.x - b.left) / GRID);
      const obRow = Math.round((ob.y - b.top) / GRID);
      const obWCells = ob.width / GRID;
      const obHCells = ob.height / GRID;

      // Check no cell overlap between litter box and obstacle
      const colOverlap = obCol < lbCol + lbWCells && obCol + obWCells > lbCol;
      const rowOverlap = obRow < lbRow + lbHCells && obRow + obHCells > lbRow;
      expect(colOverlap && rowOverlap, `obstacle ${ob.id} shares cells with litterBox`).toBe(false);
    }
  });

  it('litterBox keeps clear of fixed background fixtures in every normal act', () => {
    const cases = [
      { level:1, key:'hall' },
      { level:6, key:'bathroom' },
      { level:11, key:'kitchen' },
      { level:16, key:'street' },
      { level:21, key:'country' },
    ];

    for (let seed = 0; seed < 12; seed++) {
      for (const testCase of cases) {
        globalSeed = seed * 7919 + testCase.level;
        level = testCase.level;
        cheatLocationKey = testCase.key;
        generateLevel();
        const lbCell = pixelToCell(litterBox.x, litterBox.y);
        const lb = {
          col: lbCell.col,
          row: lbCell.row,
          wCells: litterBox.width / GRID,
          hCells: litterBox.height / GRID,
        };
        const fixedCells = buildLevelVisualReservationCells(currentLocation, currentLevelProgression);
        expect(
          rectOverlapsCellSet(lb, fixedCells),
          `${testCase.key} seed=${seed}: litterBox overlaps a visual reservation`
        ).toBe(false);
        expect(
          lb.row + lb.hCells,
          `${testCase.key} seed=${seed}: litterBox label has no room above HUD`
        ).toBeLessThanOrEqual(GRID_ROWS - 1);
        expect(lb.col, `${testCase.key} seed=${seed}: litterBox touches left edge`).toBeGreaterThanOrEqual(1);
        expect(
          lb.col + lb.wCells,
          `${testCase.key} seed=${seed}: litterBox touches right edge`
        ).toBeLessThanOrEqual(GRID_COLS - 1);
      }
    }
  });

  it('litterBox has 1-cell margin from all obstacles (no adjacent obstacles)', () => {
    // Run multiple levels for statistical confidence
    for (let lvl = 1; lvl <= 5; lvl++) {
      level = lvl;
      score = lvl * 10;
      obstacles.length = 0;
      bonuses.length = 0;
      occupiedCells.clear();
      generateLevel();

      const b = getPlayBounds();
      const lbCol = Math.round((litterBox.x - b.left) / GRID);
      const lbRow = Math.round((litterBox.y - b.top) / GRID);
      const lbWCells = litterBox.width / GRID;
      const lbHCells = litterBox.height / GRID;

      // Expanded zone: litter box + 1-cell margin on each reachable side
      const marginCol = Math.max(0, lbCol - 1);
      const marginRow = Math.max(0, lbRow - 1);
      const marginWCells = lbWCells + (lbCol > 0 ? 1 : 0) + (lbCol + lbWCells < GRID_COLS ? 1 : 0);
      const marginHCells = lbHCells + (lbRow > 0 ? 1 : 0) + (lbRow + lbHCells < GRID_ROWS ? 1 : 0);

      for (const ob of obstacles) {
        const obCol = Math.round((ob.x - b.left) / GRID);
        const obRow = Math.round((ob.y - b.top) / GRID);
        const obWCells = ob.width / GRID;
        const obHCells = ob.height / GRID;

        // Obstacle must NOT overlap the expanded margin zone
        const colOverlap = obCol < marginCol + marginWCells && obCol + obWCells > marginCol;
        const rowOverlap = obRow < marginRow + marginHCells && obRow + obHCells > marginRow;
        expect(
          colOverlap && rowOverlap,
          `level ${lvl}: obstacle ${ob.id} at (${obCol},${obRow}) is adjacent to litterBox at (${lbCol},${lbRow})`
        ).toBe(false);
      }
    }
  });

  // ---------------------------------------------------------------------------
  // Padding: obstacles must have at least 1-cell gap between each other
  // (on levels 1-7 where padding=1 is applied during placement check).
  // ---------------------------------------------------------------------------
  it('level 1-3: obstacles have at least 1-cell gap between each other (padding enforced)', () => {
    // On early levels profile.padding=1, so no two obstacles should be placed
    // with their bounding boxes touching (gap must be ≥ GRID or they don't overlap at all).
    for (let s = 0; s < 10; s++) {
      level = 2;
      score = s * 50;
      globalSeed = s * 2111;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const b = getPlayBounds();
      for (let i = 0; i < obstacles.length; i++) {
        for (let j = i + 1; j < obstacles.length; j++) {
          const a = obstacles[i], bOb = obstacles[j];
          // Convert to cell coords
          const aCol = Math.round((a.x - b.left) / GRID);
          const aRow = Math.round((a.y - b.top) / GRID);
          const bCol = Math.round((bOb.x - b.left) / GRID);
          const bRow = Math.round((bOb.y - b.top) / GRID);

          // Check cell-level adjacency: expanded boxes (with 1-cell padding) must not overlap
          // i.e. the gap in cells must be ≥ 1 (not 0 = touching)
          const colGap = Math.max(bCol - (aCol + a.wCells), aCol - (bCol + bOb.wCells));
          const rowGap = Math.max(bRow - (aRow + a.hCells), aRow - (bRow + bOb.hCells));

          // If they overlap in one axis, the other axis gap must be ≥ 1 cell
          const colOverlap = aCol < bCol + bOb.wCells && aCol + a.wCells > bCol;
          const rowOverlap = aRow < bRow + bOb.hCells && aRow + a.hCells > bRow;

          if (colOverlap && rowGap >= 0) {
            expect(rowGap, `seed=${s}: ${a.id} and ${bOb.id} are vertically adjacent (rowGap=${rowGap})`).toBeGreaterThanOrEqual(1);
          }
          if (rowOverlap && colGap >= 0) {
            expect(colGap, `seed=${s}: ${a.id} and ${bOb.id} are horizontally adjacent (colGap=${colGap})`).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
  });

  // ---------------------------------------------------------------------------
  // Level density progression: early levels have fewer obstacles than late levels
  // ---------------------------------------------------------------------------
  it('obstacle count grows with level (density progression)', () => {
    const counts = [];
    for (const lvl of [1, 4, 8]) {
      let total = 0;
      const runs = 5;
      for (let s = 0; s < runs; s++) {
        level = lvl;
        score = s * 30;
        globalSeed = s * 3333;
        obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
        generateLevel();
        total += obstacles.length;
      }
      counts.push(total / runs);
    }
    // Average obstacle count at level 8 should be ≥ level 1
    expect(counts[2], `level 8 avg (${counts[2]}) should be ≥ level 1 avg (${counts[0]})`).toBeGreaterThanOrEqual(counts[0]);
  });

  it('adds one bounded obstacle only after normal locations start repeating', () => {
    expect(getLevelProgression(25).variantTier).toBe(0);
    expect(getObstacleCount(getLevelProgression(25))).toBe(11);
    expect(getLevelProgression(26).variantTier).toBe(1);
    expect(getObstacleCount(getLevelProgression(26))).toBe(9);
    expect(getObstacleCount(getLevelProgression(30))).toBe(14);
    expect(getObstacleCount(getLevelProgression(50))).toBe(14);

    for (let lvl = 1; lvl <= 200; lvl++) {
      expect(getObstacleCount(getLevelProgression(lvl)), `level ${lvl} obstacle cap`).toBeLessThanOrEqual(14);
    }
  });

  it('uses the smallest location footprint for the late supporting obstacle', () => {
    for (const theme of getNormalLocationThemes()) {
      const maxAreas = theme.obstacleTypes.map(type => {
        const meta = obstacleCatalog[type];
        return meta.wCells[1] * meta.hCells[1];
      });
      const expectedMaxArea = Math.min(...maxAreas);
      const rng = createRng(theme.key.length * 9973);
      for (let attempt = 0; attempt < 20; attempt++) {
        const type = pickObstacleType(theme, rng, true);
        const meta = obstacleCatalog[type];
        expect(meta.wCells[1] * meta.hCells[1], `${theme.key}: ${type}`).toBe(expectedMaxArea);
      }
    }
  });

  // ---------------------------------------------------------------------------
  // getLevelProfile: act-step pressure
  // ---------------------------------------------------------------------------
  it('getLevelProfile makes act peaks denser than act breathers', () => {
    const breather = getLevelProfile(6); // 1/5, second act
    const peak = getLevelProfile(10);    // 5/5, same act
    expect(breather.padding).toBe(1);
    expect(peak.padding).toBe(0);
    expect(breather.centerOpen).toBeGreaterThan(peak.centerOpen);
    expect(breather.noiseThreshold).toBeGreaterThan(peak.noiseThreshold);
    expect(peak.movingChance).toBeGreaterThan(breather.movingChance);
  });

  it('getLevelProfile applies late modifiers without endless raw scaling', () => {
    const normalPeak = getLevelProfile(25);
    const clutterBreather = getLevelProfile(26);
    expect(getLevelProgression(26).modifier.key).toBe('clutter');
    expect(clutterBreather.centerOpen).toBeLessThan(getLevelProfile(1).centerOpen);
    expect(normalPeak.movingChance).toBeLessThanOrEqual(0.72);
  });

  // ---------------------------------------------------------------------------
  // valueNoise: deterministic, in [0..1], varies across positions
  // ---------------------------------------------------------------------------
  it('valueNoise returns values in [0..1]', () => {
    for (let col = 0; col < 30; col += 4) {
      for (let row = 0; row < 15; row += 3) {
        const n = valueNoise(col, row, 12345);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(1);
      }
    }
  });

  it('valueNoise is deterministic for same inputs', () => {
    const n1 = valueNoise(5, 7, 99999);
    const n2 = valueNoise(5, 7, 99999);
    expect(n1).toBe(n2);
  });

  it('valueNoise varies across different positions', () => {
    const values = new Set();
    for (let col = 0; col < 10; col++) {
      for (let row = 0; row < 10; row++) {
        values.add(valueNoise(col, row, 42));
      }
    }
    // Should have many distinct values (not all the same)
    expect(values.size).toBeGreaterThan(50);
  });

  // ---------------------------------------------------------------------------
  // obstacleCatalog: all entries have a zone field
  // ---------------------------------------------------------------------------
  it('all obstacleCatalog entries have a valid zone field', () => {
    const validZones = new Set(["wall", "corner", "center", "any"]);
    for (const [type, meta] of Object.entries(obstacleCatalog)) {
      expect(meta.zone, `${type} missing zone`).toBeDefined();
      expect(validZones.has(meta.zone), `${type} has invalid zone "${meta.zone}"`).toBe(true);
    }
  });

  // ---------------------------------------------------------------------------
  // Authored decor composition: fewer elements, stronger hierarchy
  // ---------------------------------------------------------------------------
  it('uses one to three authored decor shapes instead of uniform clutter', () => {
    const cases = [
      { level:1, key:'hall', count:1 },
      { level:6, key:'bathroom', count:2 },
      { level:11, key:'kitchen', count:1 },
      { level:13, key:'kitchen', count:2 },
      { level:15, key:'kitchen', count:3 },
      { level:16, key:'street', count:1 },
      { level:19, key:'street', count:1 },
      { level:21, key:'country', count:0 },
    ];

    for (const testCase of cases) {
      level = testCase.level;
      globalSeed = testCase.level * 97;
      cheatLocationKey = testCase.key;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      expect(decorItems.length, `${testCase.key} L${testCase.level}`).toBe(testCase.count);
    }
  });

  it('gives every authored mechanic a genuinely large readable footprint', () => {
    for (let seed = 0; seed < 8; seed++) {
      globalSeed = seed * 3571;

      level = 1; cheatLocationKey = 'hall'; generateLevel();
      const rug = decorItems.find(d => d.ruleKind === 'hallRug');
      expect(rug, `hall seed=${seed}`).toBeTruthy();
      expect(Math.max(rug.wCells, rug.hCells)).toBeGreaterThanOrEqual(9);
      expect(Math.min(rug.wCells, rug.hCells)).toBeGreaterThanOrEqual(4);

      level = 6; cheatLocationKey = 'bathroom'; generateLevel();
      const wet = decorItems.find(d => d.ruleKind === 'bathroomWet');
      const dry = decorItems.find(d => d.ruleKind === 'bathroomDry');
      expect(wet, `bathroom wet seed=${seed}`).toBeTruthy();
      expect(dry, `bathroom dry seed=${seed}`).toBeTruthy();
      expect(wet.wCells).toBeGreaterThanOrEqual(8);
      expect(wet.hCells).toBeGreaterThanOrEqual(6);
      expect(rectsOverlapCells(itemCellRect(wet), itemCellRect(dry))).toBe(true);

      level = 11; cheatLocationKey = 'kitchen'; generateLevel();
      const food = decorItems.find(d => d.ruleKind === 'kitchenFood');
      expect(food, `kitchen seed=${seed}`).toBeTruthy();
      expect(Math.min(food.wCells, food.hCells)).toBeGreaterThanOrEqual(3);

      level = 16; cheatLocationKey = 'street'; generateLevel();
      const grass = decorItems.find(d => d.ruleKind === 'streetGrass');
      expect(grass, `street seed=${seed}`).toBeTruthy();
      expect(Math.max(grass.wCells, grass.hCells)).toBeGreaterThanOrEqual(9);
      expect(Math.min(grass.wCells, grass.hCells)).toBeGreaterThanOrEqual(6);
    }
  });

  it('keeps the bathroom braking mat at the centre without moving furniture or pickups', () => {
    let wider = 0;
    for (let seed = 1; seed <= 12; seed++) {
      level = 6 + seed % 5;
      globalSeed = seed;
      gameOptions.set('qa', '1');
      gameOptions.set('bath', 'classic');
      cheatLocationKey = 'bathroom';
      generateLevel();
      const layout = JSON.stringify([obstacles, bonuses, litterBox]);
      const oldWidth = decorItems.find(d => d.ruleKind === 'bathroomWet').width;
      gameOptions.delete('qa');
      gameOptions.delete('bath');
      cheatLocationKey = 'bathroom';
      generateLevel();
      const wet = decorItems.find(d => d.ruleKind === 'bathroomWet');
      const dry = decorItems.find(d => d.ruleKind === 'bathroomDry');
      expect(JSON.stringify([obstacles, bonuses, litterBox])).toBe(layout);
      expect(wet.width).toBeGreaterThanOrEqual(oldWidth);
      if (wet.width > oldWidth) wider++;
      expect(Math.abs(dry.x + dry.width / 2 - wet.x - wet.width / 2)).toBeLessThanOrEqual(GRID / 2);
      expect(Math.abs(dry.y + dry.height / 2 - wet.y - wet.height / 2)).toBeLessThanOrEqual(GRID / 2);
      expect(dry.hCells).toBe(3);
    }
    expect(wider).toBeGreaterThan(0);
  });

  it('keeps every hero ground zone clear of obstacle footprints', () => {
    const cases = [
      { levels:[1,5], key:'hall', ruleKind:'hallRug' },
      { levels:[6,10], key:'bathroom', ruleKind:'bathroomWet' },
      { levels:[16,20], key:'street', ruleKind:'streetGrass' },
    ];

    for (let seed = 0; seed < 8; seed++) {
      for (const testCase of cases) {
        for (const testLevel of testCase.levels) {
          globalSeed = seed * 4513 + testLevel;
          level = testLevel;
          cheatLocationKey = testCase.key;
          generateLevel();
          const zone = decorItems.find(d => d.ruleKind === testCase.ruleKind);
          expect(zone, `${testCase.key} L${testLevel} seed=${seed}`).toBeTruthy();
          for (const ob of obstacles) {
            expect(
              rectsOverlapCells(itemCellRect(zone), itemCellRect(ob)),
              `${testCase.key} L${testLevel} seed=${seed}: hero zone overlaps ${ob.id}`
            ).toBe(false);
          }
        }
      }
    }
  });

  it('decorItems array exists after generateLevel()', () => {
    generateLevel();
    expect(Array.isArray(decorItems)).toBe(true);
  });

  it('no two decor items share a grid cell', () => {
    // Run across several seeds to get statistical confidence
    for (let s = 0; s < 8; s++) {
      globalSeed = s * 1337;
      obstacles.length = 0;
      bonuses.length = 0;
      occupiedCells.clear();
      generateLevel();

      const b = getPlayBounds();
      const decorCellMap = new Map();
      for (const d of decorItems) {
        if (d.parentRuleId !== undefined) continue; // dry mat intentionally sits inside the wet zone
        const col = Math.round((d.x - b.left) / GRID);
        const row = Math.round((d.y - b.top) / GRID);
        for (let r = row; r < row + d.hCells; r++) {
          for (let c = col; c < col + d.wCells; c++) {
            const key = `${c},${r}`;
            expect(
              decorCellMap.has(key),
              `seed=${s}: decor cell ${key} occupied by both "${decorCellMap.get(key)}" and "${d.type}"`
            ).toBe(false);
            decorCellMap.set(key, d.type);
          }
        }
      }
    }
  });

  it('small authored accents keep a 1-cell visual margin from obstacle grid cells', () => {
    for (let s = 0; s < 10; s++) {
      globalSeed = s * 1777;
      level = 6;
      score = s * 20;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      for (const d of decorItems) {
        if (d.wallEmbed || ['hallRug','bathroomWet','streetGrass'].includes(d.ruleKind)) continue;
        const decorRect = itemCellRect(d);
        for (const ob of obstacles) {
          expect(
            rectsOverlapCells(decorRect, expandTestRect(itemCellRect(ob), 1)),
            `seed=${s}: decor "${d.type}" is inside visual margin of obstacle ${ob.id}`
          ).toBe(false);
        }
      }
    }
  });

  it('normal decor items do not overlap litterBox or its 1-cell visual margin', () => {
    for (let s = 0; s < 10; s++) {
      globalSeed = s * 1889;
      level = 4;
      score = s * 30;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const marginRect = litterMarginRect(1);
      for (const d of decorItems) {
        if (d.wallEmbed) continue;
        expect(
          rectsOverlapCells(itemCellRect(d), marginRect),
          `seed=${s}: decor "${d.type}" overlaps litterBox visual margin`
        ).toBe(false);
      }
    }
  });

  it('normal decor items do not overlap the 3x3 player spawn safety zone', () => {
    for (let s = 0; s < 10; s++) {
      globalSeed = s * 1999;
      level = 3;
      score = s * 40;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const spawnRect = currentSpawnSafetyRect();
      for (const d of decorItems) {
        if (d.wallEmbed) continue;
        expect(
          rectsOverlapCells(itemCellRect(d), spawnRect),
          `seed=${s}: decor "${d.type}" overlaps spawn safety zone`
        ).toBe(false);
      }
    }
  });

  it('normal decor items avoid moving obstacle swept cells', () => {
    let testedMoving = false;
    for (let s = 0; s < 20; s++) {
      globalSeed = s * 2113;
      level = 5;
      score = s * 50;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();

      const movingObs = obstacles.filter(o => o.moving);
      if (movingObs.length === 0) continue;
      testedMoving = true;

      for (const d of decorItems) {
        if (d.wallEmbed) continue;
        const decorRect = itemCellRect(d);
        for (const ob of movingObs) {
          expect(
            rectsOverlapCells(decorRect, expandTestRect(movingSweepRect(ob), 1)),
            `seed=${s}: decor "${d.type}" overlaps visual swept margin of ${ob.id}`
          ).toBe(false);
        }
      }
    }
    expect(testedMoving, 'no moving obstacles found across 20 seeds at level 5').toBe(true);
  });

  it('obstacles avoid fixed background fixture cells', () => {
    const fixtureThemes = locationThemes.filter(t =>
      t.key !== 'basement' && buildFixedDecorationCells(t).size > 0
    );
    const oldCorridorProb = BASEMENT.corridorProb;
    const oldDfsProb = BASEMENT.dfsProb;
    BASEMENT.corridorProb = 0;
    BASEMENT.dfsProb = 0;

    try {
      const normalThemes = getNormalLocationThemes();
      for (const theme of fixtureThemes) {
        const themeIndex = normalThemes.findIndex(t => t.key === theme.key);
        level = themeIndex * ACT.length + ACT.length;
        score = 0;
        globalSeed = themeIndex * 2371;
        obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
        generateLevel();
        expect(currentLocation.key, `level ${level} should use ${theme.key}`).toBe(theme.key);

        const fixtureCells = buildFixedDecorationCells(currentLocation);
        expect(fixtureCells.size, `${theme.key}: fixture cells should not be empty`).toBeGreaterThan(0);

        for (const ob of obstacles) {
          expect(
            rectOverlapsCellSet(movingSweepRect(ob), fixtureCells),
            `${theme.key}: obstacle ${ob.id} overlaps fixed background fixture cells`
          ).toBe(false);
        }
      }
    } finally {
      BASEMENT.corridorProb = oldCorridorProb;
      BASEMENT.dfsProb = oldDfsProb;
    }
  });

  it('act peak levels guarantee pill plus a control bonus', () => {
    const oldCorridorProb = BASEMENT.corridorProb;
    const oldDfsProb = BASEMENT.dfsProb;
    BASEMENT.corridorProb = 0;
    BASEMENT.dfsProb = 0;
    try {
      level = 5; score = 0; globalSeed = 0; lives = 3;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      expect(bonuses.some(b => b.type === 'pill')).toBe(true);
      expect(bonuses.some(b => b.type === 'yarn')).toBe(true);

      level = 10; score = 0; globalSeed = 0; lives = 3;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      expect(bonuses.some(b => b.type === 'pill')).toBe(true);
      expect(bonuses.some(b => b.type === 'catnip')).toBe(true);
    } finally {
      BASEMENT.corridorProb = oldCorridorProb;
      BASEMENT.dfsProb = oldDfsProb;
    }
  });

  it('spreads bonuses across the map and keeps them off fixed fixtures', () => {
    const oldCorridorProb = BASEMENT.corridorProb;
    const oldDfsProb = BASEMENT.dfsProb;
    BASEMENT.corridorProb = 0;
    BASEMENT.dfsProb = 0;
    try {
      const representativeLevels = [1, 5, 6, 10, 11, 15, 16, 20, 21, 25];
      for (let seed = 0; seed < 5; seed++) {
        for (const testLevel of representativeLevels) {
          level = testLevel;
          globalSeed = seed * 104729 + testLevel;
          generateLevel();
          const fixedCells = buildLevelVisualReservationCells(currentLocation, currentLevelProgression);
          const mechanicRects = decorItems
            .filter(d => d.authoredHero && !d.wallEmbed)
            .map(d => expandTestRect(itemCellRect(d), 1));
          for (let i = 0; i < bonuses.length; i++) {
            const a = pixelToCell(bonuses[i].x, bonuses[i].y);
            expect(
              fixedCells.has(cellKey(a.col, a.row)),
              `L${testLevel} seed=${seed}: bonus overlaps a fixed fixture`
            ).toBe(false);
            for (const mechanicRect of mechanicRects) {
              expect(
                rectsOverlapCells({ col:a.col, row:a.row, wCells:1, hCells:1 }, mechanicRect),
                `L${testLevel} seed=${seed}: bonus overlaps a mechanic zone`
              ).toBe(false);
            }
            for (let j = i + 1; j < bonuses.length; j++) {
              const b = pixelToCell(bonuses[j].x, bonuses[j].y);
              const distanceSq = (a.col - b.col) ** 2 + (a.row - b.row) ** 2;
              expect(
                distanceSq,
                `L${testLevel} seed=${seed}: bonuses ${i}/${j} are clustered`
              ).toBeGreaterThanOrEqual(16);
            }
          }
        }
      }
    } finally {
      BASEMENT.corridorProb = oldCorridorProb;
      BASEMENT.dfsProb = oldDfsProb;
    }
  });

  it('life bonus weighting is anti-snowball', () => {
    level = 10;
    lives = 1;
    const lowLivesPool = getBonusPool(getLevelProgression(level));
    lives = 5;
    const highLivesPool = getBonusPool(getLevelProgression(level));
    const countType = (pool, type) => pool.filter(x => x === type).length;
    expect(countType(lowLivesPool, 'life')).toBeGreaterThan(countType(highLivesPool, 'life'));
  });

  it('levels 1-40 have a path from spawn to litterBox on every difficulty', () => {
    const oldCorridorProb = BASEMENT.corridorProb;
    const oldDfsProb = BASEMENT.dfsProb;
    BASEMENT.corridorProb = 0;
    BASEMENT.dfsProb = 0;
    try {
      for (const diff of ['normal', 'chaos']) {
        difficulty = diff;
        for (let lvl = 1; lvl <= 40; lvl++) {
          level = lvl;
          score = 0;
          globalSeed = lvl * 1009;
          obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
          generateLevel();
          expectReachableLitterEntry(`${diff} level ${lvl}`);
        }
      }
    } finally {
      BASEMENT.corridorProb = oldCorridorProb;
      BASEMENT.dfsProb = oldDfsProb;
    }
  });

  it('obstacles have wCells and hCells properties', () => {
    generateLevel();
    for (const ob of obstacles) {
      expect(typeof ob.wCells).toBe('number');
      expect(typeof ob.hCells).toBe('number');
      expect(ob.wCells).toBeGreaterThan(0);
      expect(ob.hCells).toBeGreaterThan(0);
    }
  });

  it('obstacle pixel size matches wCells * GRID and hCells * GRID', () => {
    generateLevel();
    for (const ob of obstacles) {
      expect(ob.width).toBe(ob.wCells * GRID);
      expect(ob.height).toBe(ob.hCells * GRID);
    }
  });
});

// ---------------------------------------------------------------------------
// Basement level tests
// ---------------------------------------------------------------------------
describe('basement level', () => {
  // Helper: force basement corridor mode by setting level and scanning seeds
  function forceBasementLevel(mode) {
    // Set level to trigger the desired mode, then scan seeds until basement appears
    if (mode === 'dfs') {
      level = BASEMENT.dfsMinLevel;
    } else {
      level = BASEMENT.corridorMinLevel;
      // Make sure we're below dfs threshold so corridor is tested
      if (level >= BASEMENT.dfsMinLevel) level = BASEMENT.dfsMinLevel - 1;
    }
    score = 0;
    for (let s = 0; s < 200; s++) {
      globalSeed = s * 7919;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      if (currentLocation.key === 'basement' && basementMode === mode) return true;
    }
    return false;
  }

  it('BASEMENT config has required fields with correct types', () => {
    expect(typeof BASEMENT.corridorMinLevel).toBe('number');
    expect(typeof BASEMENT.corridorProb).toBe('number');
    expect(typeof BASEMENT.dfsMinLevel).toBe('number');
    expect(typeof BASEMENT.dfsProb).toBe('number');
    expect(BASEMENT.corridorMinLevel).toBeGreaterThan(0);
    expect(BASEMENT.dfsMinLevel).toBeGreaterThan(BASEMENT.corridorMinLevel);
    expect(BASEMENT.corridorProb).toBeGreaterThan(0);
    expect(BASEMENT.corridorProb).toBeLessThanOrEqual(1);
    expect(BASEMENT.dfsProb).toBeGreaterThan(0);
    expect(BASEMENT.dfsProb).toBeLessThanOrEqual(1);
    expect(BASEMENT.corridorProb + BASEMENT.dfsProb).toBeLessThanOrEqual(0.20);
  });

  it('uses one bounded anomaly roll: about 18% basement at level 20+', () => {
    level = BASEMENT.dfsMinLevel;
    const progression = getLevelProgression(level);
    let corridor = 0;
    let dfs = 0;
    const samples = 10000;
    for (let seed = 1; seed <= samples; seed++) {
      globalSeed = seed;
      cheatBasement = false;
      cheatDfs = false;
      cheatLocationKey = '';
      _selectLevelLocation(progression);
      if (basementMode === 'corridor') corridor++;
      if (basementMode === 'dfs') dfs++;
    }
    const anomalyRatio = (corridor + dfs) / samples;
    expect(anomalyRatio).toBeGreaterThan(0.16);
    expect(anomalyRatio).toBeLessThan(0.20);
    expect(dfs / samples).toBeGreaterThan(0.08);
    expect(dfs / samples).toBeLessThan(0.12);
  });

  it('basement does NOT appear on levels below corridorMinLevel', () => {
    for (let lvl = 1; lvl < BASEMENT.corridorMinLevel; lvl++) {
      for (let s = 0; s < 10; s++) {
        level = lvl; score = 0; globalSeed = s * 1234;
        obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
        generateLevel();
        expect(currentLocation.key, `basement appeared at level ${lvl}`).not.toBe('basement');
      }
    }
  });

  it('basement can appear at corridorMinLevel+ (corridor mode)', () => {
    const found = forceBasementLevel('corridor');
    expect(found, `corridor basement not found across 200 seeds at level ${BASEMENT.corridorMinLevel}`).toBe(true);
  });

  it('basement can appear at dfsMinLevel+ (dfs mode)', () => {
    const found = forceBasementLevel('dfs');
    expect(found, `dfs basement not found across 200 seeds at level ${BASEMENT.dfsMinLevel}`).toBe(true);
  });

  it('corridor maze: obstacles array has wall_h or wall_v entries', () => {
    const found = forceBasementLevel('corridor');
    expect(found).toBe(true);
    const wallObs = obstacles.filter(o => o.type === 'wall_h' || o.type === 'wall_v');
    expect(wallObs.length, 'corridor maze should have wall segments').toBeGreaterThan(0);
  });

  it('corridor maze: all obstacles within play bounds', () => {
    const found = forceBasementLevel('corridor');
    expect(found).toBe(true);
    const b = getPlayBounds();
    for (const ob of obstacles) {
      expect(ob.x, `${ob.id} x < left`).toBeGreaterThanOrEqual(b.left - 1);
      expect(ob.y, `${ob.id} y < top`).toBeGreaterThanOrEqual(b.top - 1);
      expect(ob.x + ob.width, `${ob.id} right > right`).toBeLessThanOrEqual(b.right + 1);
      expect(ob.y + ob.height, `${ob.id} bottom > bottom`).toBeLessThanOrEqual(b.bottom + 1);
    }
  });

  it('corridor maze: no two obstacles share a grid cell', () => {
    const found = forceBasementLevel('corridor');
    expect(found).toBe(true);
    const b = getPlayBounds();
    const cellMap = new Map();
    for (const ob of obstacles) {
      const col = Math.round((ob.x - b.left) / GRID);
      const row = Math.round((ob.y - b.top) / GRID);
      for (let r = row; r < row + ob.hCells; r++) {
        for (let c = col; c < col + ob.wCells; c++) {
          const key = `${c},${r}`;
          expect(cellMap.has(key), `cell ${key} shared by ${cellMap.get(key)} and ${ob.id}`).toBe(false);
          cellMap.set(key, ob.id);
        }
      }
    }
  });

  it('corridor maze: litterBox does not overlap any obstacle', () => {
    const found = forceBasementLevel('corridor');
    expect(found).toBe(true);
    const lb = { x: litterBox.x, y: litterBox.y, width: litterBox.width, height: litterBox.height };
    for (const ob of obstacles) {
      expect(rectsOverlap(ob, lb), `obstacle ${ob.id} overlaps litterBox`).toBe(false);
    }
  });

  it('corridor maze: A* finds path from player spawn to a free litterBox entry cell', () => {
    const found = forceBasementLevel('corridor');
    expect(found).toBe(true);
    expectReachableLitterEntry('corridor maze');
  });

  it('dfs maze: obstacles array has wall_h or wall_v entries', () => {
    const found = forceBasementLevel('dfs');
    expect(found).toBe(true);
    const wallObs = obstacles.filter(o => o.type === 'wall_h' || o.type === 'wall_v');
    expect(wallObs.length, 'dfs maze should have many wall segments').toBeGreaterThan(5);
  });

  it('dfs maze: all obstacles within play bounds', () => {
    const found = forceBasementLevel('dfs');
    expect(found).toBe(true);
    const b = getPlayBounds();
    for (const ob of obstacles) {
      expect(ob.x, `${ob.id} x < left`).toBeGreaterThanOrEqual(b.left - 1);
      expect(ob.y, `${ob.id} y < top`).toBeGreaterThanOrEqual(b.top - 1);
      expect(ob.x + ob.width, `${ob.id} right > right`).toBeLessThanOrEqual(b.right + 1);
      expect(ob.y + ob.height, `${ob.id} bottom > bottom`).toBeLessThanOrEqual(b.bottom + 1);
    }
  });

  it('dfs maze: no two obstacles share a grid cell', () => {
    const found = forceBasementLevel('dfs');
    expect(found).toBe(true);
    const b = getPlayBounds();
    const cellMap = new Map();
    for (const ob of obstacles) {
      const col = Math.round((ob.x - b.left) / GRID);
      const row = Math.round((ob.y - b.top) / GRID);
      for (let r = row; r < row + ob.hCells; r++) {
        for (let c = col; c < col + ob.wCells; c++) {
          const key = `${c},${r}`;
          expect(cellMap.has(key), `cell ${key} shared by ${cellMap.get(key)} and ${ob.id}`).toBe(false);
          cellMap.set(key, ob.id);
        }
      }
    }
  });

  it('dfs maze: A* finds path from player spawn to a free litterBox entry cell', () => {
    const found = forceBasementLevel('dfs');
    expect(found).toBe(true);
    expectReachableLitterEntry('dfs maze');
  });

  it('dfs maze: litterBox does not overlap any obstacle', () => {
    const found = forceBasementLevel('dfs');
    expect(found).toBe(true);
    const lb = { x: litterBox.x, y: litterBox.y, width: litterBox.width, height: litterBox.height };
    for (const ob of obstacles) {
      expect(rectsOverlap(ob, lb), `obstacle ${ob.id} overlaps litterBox`).toBe(false);
    }
  });

  it('basement location is not selected for normal levels (no contamination)', () => {
    // Run 50 seeds at level 1 — basement must never appear
    for (let s = 0; s < 50; s++) {
      level = 1; score = 0; globalSeed = s * 3571;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      generateLevel();
      expect(currentLocation.key).not.toBe('basement');
    }
  });

  it('dfs maze: columns outside maze footprint are fully blocked by walls', () => {
    // DFS-сетка: offC=1, mCols=9, CELL=3, WALL=1 → правый край = 1+9*3-1 = 27
    // Колонки 28..GRID_COLS-1 должны быть полностью заблокированы
    const found = forceBasementLevel('dfs');
    expect(found, 'dfs basement not found').toBe(true);
    const ROOM = 2, WALL_W = 1, CELL_W = ROOM + WALL_W;
    const offC = 1;
    const mCols = Math.floor((GRID_COLS - 1) / CELL_W);
    const mazeRightEdge = offC + mCols * CELL_W - WALL_W; // = 27 при GRID_COLS=30
    for (let c = mazeRightEdge + 1; c < GRID_COLS; c++) {
      for (let r = 0; r < GRID_ROWS; r++) {
        expect(
          isCellFree(c, r),
          `DFS maze: col ${c} row ${r} should be blocked (outside maze footprint)`
        ).toBe(false);
      }
    }
  });

  it('corridor maze: side lanes are at least 2 cells wide and completely free', () => {
    const found = forceBasementLevel('corridor');
    expect(found, 'corridor basement not found').toBe(true);
    for (let r = 0; r < GRID_ROWS; r++) {
      expect(isCellFree(0, r), `col 0 row ${r} should be completely free`).toBe(true);
      expect(isCellFree(1, r), `col 1 row ${r} should be completely free`).toBe(true);
      expect(isCellFree(GRID_COLS - 2, r), `col ${GRID_COLS - 2} row ${r} should be completely free`).toBe(true);
      expect(isCellFree(GRID_COLS - 1, r), `col ${GRID_COLS - 1} row ${r} should be completely free`).toBe(true);
    }
  });

  it('corridor maze: bounded wall gaps are at least 2 cells wide', () => {
    const found = forceBasementLevel('corridor');
    expect(found, 'corridor basement not found').toBe(true);

    for (const row of [3, 6, 9, 12]) {
      expectBoundedFreeRunsAtLeast(
        c => isCellFree(c, row),
        GRID_COLS,
        2,
        `row ${row}`
      );
    }

    for (const col of [7, 14, 21]) {
      expectBoundedFreeRunsAtLeast(
        r => isCellFree(col, r),
        GRID_ROWS,
        2,
        `col ${col}`
      );
    }
  });

  it('basement: A* with cat-sized entity finds path to a free litterBox entry cell', () => {
    // Проверяем оба режима: _ensureBasementReachable() гарантирует проходимость
    for (const mode of ['corridor', 'dfs']) {
      const found = forceBasementLevel(mode);
      if (!found) continue;
      expectReachableLitterEntry(`${mode}: cat-sized path`);
    }
  });

  it('basement: generated litterBox entry is reachable across forced seeds', () => {
    for (const mode of ['corridor', 'dfs']) {
      for (let s = 0; s < 30; s++) {
        level = 1;
        score = 0;
        globalSeed = s * 4567;
        obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
        if (mode === 'corridor') cheatBasement = true;
        else cheatDfs = true;
        generateLevel();
        expect(currentLocation.key).toBe('basement');
        expect(basementMode).toBe(mode);
        expectReachableLitterEntry(`${mode} seed ${s}`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
describe('updateObstacles()', () => {
  it('moving obstacles change movingOffset', () => {
    const ob = {
      id: 'test-moving',
      x: 300, y: 300, width: GRID, height: GRID,
      moving: true, axis: 'x', range: GRID, speed: 0.01,
      phase: 0, movingOffset: 0, baseX: 300, baseY: 300,
    };
    obstacles.length = 0;
    obstacles.push(ob);

    simulationTimeMs = 0;
    updateObstacles();
    const offset0 = ob.movingOffset;

    simulationTimeMs = 1000;
    updateObstacles();
    const offset1 = ob.movingOffset;

    expect(offset1).not.toBe(offset0);
  });

  it('static obstacles do not change position', () => {
    const ob = {
      id: 'test-static',
      x: 300, y: 300, width: GRID, height: GRID,
      moving: false, axis: 'x', range: 0, speed: 0,
      phase: 0, movingOffset: 0, baseX: 300, baseY: 300,
    };
    obstacles.length = 0;
    obstacles.push(ob);
    const prevX = ob.x;
    const prevY = ob.y;
    updateObstacles();
    expect(ob.x).toBe(prevX);
    expect(ob.y).toBe(prevY);
  });
});

// ---------------------------------------------------------------------------
describe('_placeWallEmbeds — вмурованные предметы в стенах подвала', () => {
  const EMBED_TYPES = new Set(['fishBones', 'ragMouse', 'teddyBear', 'toyCar', 'toyPlane', 'juiceCan']);

  it('corridor basement: decorItems contains at least one wall-embed type', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    expect(currentLocation.key).toBe('basement');
    expect(basementMode).toBe('corridor');
    const hasEmbed = decorItems.some(d => EMBED_TYPES.has(d.type));
    expect(hasEmbed, 'corridor basement должен содержать хотя бы один вмурованный предмет в decorItems').toBe(true);
  });

  it('dfs basement: decorItems contains at least one wall-embed type', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatDfs = true;
    generateLevel();
    expect(currentLocation.key).toBe('basement');
    expect(basementMode).toBe('dfs');
    const hasEmbed = decorItems.some(d => EMBED_TYPES.has(d.type));
    expect(hasEmbed, 'dfs basement должен содержать хотя бы один вмурованный предмет в decorItems').toBe(true);
  });

  it('wall-embed items in decorItems have wCells=1, hCells=1, width=GRID, height=GRID', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    const embeds = decorItems.filter(d => EMBED_TYPES.has(d.type));
    expect(embeds.length).toBeGreaterThan(0);
    for (const e of embeds) {
      expect(e.wCells).toBe(1);
      expect(e.hCells).toBe(1);
      expect(e.width).toBe(GRID);
      expect(e.height).toBe(GRID);
    }
  });

  it('wall-embed items count is within BASEMENT.wallEmbedCount range', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    const embedCount = decorItems.filter(d => EMBED_TYPES.has(d.type)).length;
    expect(embedCount).toBeGreaterThanOrEqual(BASEMENT.wallEmbedCount.min);
    expect(embedCount).toBeLessThanOrEqual(BASEMENT.wallEmbedCount.max);
  });

  it('wall-embed items are NOT in obstacles array (no collision)', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    const embedInObstacles = obstacles.some(o => EMBED_TYPES.has(o.type));
    expect(embedInObstacles, 'вмурованные предметы не должны быть в obstacles').toBe(false);
  });

  it('wall-embed items have drawStyle equal to their type', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    const embeds = decorItems.filter(d => EMBED_TYPES.has(d.type));
    for (const e of embeds) {
      expect(e.drawStyle).toBe(e.type);
    }
  });

  it('wall-embed items are placed only inside wall_h or wall_v cells', () => {
    for (const cheat of ['corridor', 'dfs']) {
      level = 1;
      globalSeed = 0;
      obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
      if (cheat === 'corridor') cheatBasement = true;
      else cheatDfs = true;
      generateLevel();

      const wallCells = new Set();
      for (const ob of obstacles) {
        if (ob.type !== 'wall_h' && ob.type !== 'wall_v') continue;
        for (let r = ob.row; r < ob.row + ob.hCells; r++) {
          for (let c = ob.col; c < ob.col + ob.wCells; c++) {
            wallCells.add(`${c},${r}`);
          }
        }
      }

      const embeds = decorItems.filter(d => EMBED_TYPES.has(d.type));
      expect(embeds.length).toBeGreaterThan(0);
      for (const e of embeds) {
        expect(
          wallCells.has(`${e.col},${e.row}`),
          `${cheat}: embed ${e.type} at (${e.col},${e.row}) is not inside a wall cell`
        ).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------
describe('cheatBasement', () => {
  it('cheatBasement=true forces basement location regardless of level', () => {
    level = 1; // уровень ниже порога подвала (9)
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    expect(currentLocation.key).toBe('basement');
    expect(basementMode).toBe('corridor');
  });

  it('cheatBasement is reset to false after generateLevel()', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel();
    expect(cheatBasement).toBe(false);
  });

  it('cheatBasement=false does not force basement on low level', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = false;
    generateLevel();
    expect(currentLocation.key).not.toBe('basement');
  });

  it('after cheatBasement, second generateLevel() uses normal logic', () => {
    level = 1;
    globalSeed = 0;
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    cheatBasement = true;
    generateLevel(); // первый — подвал
    // второй вызов — cheatBasement уже false, level=1 → не подвал
    obstacles.length = 0; bonuses.length = 0; occupiedCells.clear();
    generateLevel();
    expect(currentLocation.key).not.toBe('basement');
  });
});
