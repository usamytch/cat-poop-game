// Offline only: CPG_MONTE_CARLO=1 npx vitest run tests/level-quality.monte-carlo.test.js
import { describe, it, expect, beforeAll } from "vitest";
import { performance as nodePerformance } from "node:perf_hooks";
import { loadGame, resetGameState } from "./setup.js";

const enabled = process.env.CPG_MONTE_CARLO === "1";

beforeAll(() => {
  loadGame();
});

function percentile(sorted, value) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * value))];
}

function summarize(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const sum = sorted.reduce((total, value) => total + value, 0);
  return {
    min: sorted[0] ?? null,
    mean: sorted.length ? sum / sorted.length : null,
    p50: percentile(sorted, 0.50),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    max: sorted[sorted.length - 1] ?? null,
  };
}

describe.skipIf(!enabled)("level generation Monte Carlo", () => {
  it("validates 10,000 stratified run seeds and prints distributions", () => {
    resetGameState();
    const cases = Number(process.env.CPG_MONTE_CARLO_CASES || 10000);
    const levels = [1, 5, 6, 10, 11, 15, 20, 25, 35, 55];
    const modes = ["normal", "chaos"];
    const result = {
      cases,
      invalid: 0,
      invalidRespawns: 0,
      overlappingSweeps: 0,
      incompleteKitchens: 0,
      invalidCountryPhases: 0,
      unreachableBonuses: 0,
      reasons: {},
      invalidSamples: [],
      locations: {},
      basementModes: {},
      selectedVariants: {},
      pathLengthCells: [],
      pathDirectRatio: [],
      travelBudgetRatio: [],
      interceptLeadSeconds: [],
      reachableCells: [],
      criticalPassageWidthCells: [],
      openObstacleCount: [],
      openObstacleCellCount: [],
      lateOpenObstacleCount: [],
      lateOpenObstacleCellCount: [],
      generationMs: [],
    };

    for (let index = 0; index < cases; index++) {
      difficulty = modes[index % modes.length];
      level = levels[Math.floor(index / modes.length) % levels.length];
      score = (index * 97) % 100000; // deliberately irrelevant to geometry
      lives = 3;
      globalSeed = mixSeed(index + 1, level, difficulty === "chaos" ? 2 : 1);
      cheatBasement = index % 40 === 20;
      cheatDfs = index % 40 === 21;

      const started = nodePerformance.now();
      generateLevel();
      result.generationMs.push(nodePerformance.now() - started);

      const spawn = findRespawnPosition();
      if (!spawn || spawn.x !== player.x || spawn.y !== player.y ||
          hitsObstacles(playerRect(spawn.x, spawn.y))) result.invalidRespawns++;

      const report = currentLevelQualityReport;
      if (!report.valid) {
        result.invalid++;
        if (result.invalidSamples.length < 10) {
          result.invalidSamples.push({
            index,
            difficulty,
            level,
            globalSeed,
            location: report.location,
            basementMode: report.basementMode,
            variant: report.variant,
            reasons: report.reasons,
            pathLengthCells: report.pathLengthCells,
            travelBudgetRatio: report.travelBudgetRatio,
          });
        }
        for (const reason of report.reasons) {
          result.reasons[reason] = (result.reasons[reason] || 0) + 1;
        }
      }
      result.unreachableBonuses += report.unreachableBonusCount;
      result.locations[report.location] = (result.locations[report.location] || 0) + 1;
      const basementKey = report.basementMode || "none";
      result.basementModes[basementKey] = (result.basementModes[basementKey] || 0) + 1;
      result.selectedVariants[report.variant] = (result.selectedVariants[report.variant] || 0) + 1;
      result.pathLengthCells.push(report.pathLengthCells);
      result.pathDirectRatio.push(report.pathDirectRatio);
      result.travelBudgetRatio.push(report.travelBudgetRatio);
      if (Number.isFinite(report.interceptLeadSeconds)) {
        result.interceptLeadSeconds.push(report.interceptLeadSeconds);
      }
      result.reachableCells.push(report.reachableCells);
      result.criticalPassageWidthCells.push(report.criticalPassageWidthCells);
      if (report.location !== "basement") {
        const sweeps = obstacles.map(ob => obstacleSweepCellRect(
          ob.col, ob.row, ob.wCells, ob.hCells, ob.moving, ob.axis, ob.range
        ));
        if (sweeps.some((a, i) => sweeps.some((b, j) => i < j && _cellRectsOverlap(a, b)))) {
          result.overlappingSweeps++;
        }
        if (report.location === "kitchen" &&
            (!obstacles.some(ob => ob.type === "table" && !ob.moving) ||
             !obstacles.some(ob => ob.type === "stool" && !ob.moving) ||
             obstacles.filter(ob => ob.type === "fridge").length > 1)) {
          result.incompleteKitchens++;
        }
        if (report.location === "country") {
          _switchCountryPhase();
          const other = buildLevelQualityReport(report.spawn.col, report.spawn.row);
          if (!other.valid) result.invalidCountryPhases++;
        }
        const obstacleCellCount = obstacles.reduce((sum, ob) => sum + ob.wCells * ob.hCells, 0);
        result.openObstacleCount.push(obstacles.length);
        result.openObstacleCellCount.push(obstacleCellCount);
        if (getLevelProgression(level).variantTier > 0) {
          result.lateOpenObstacleCount.push(obstacles.length);
          result.lateOpenObstacleCellCount.push(obstacleCellCount);
        }
      }
    }

    const summary = {
      cases: result.cases,
      invalid: result.invalid,
      invalidRespawns: result.invalidRespawns,
      overlappingSweeps: result.overlappingSweeps,
      incompleteKitchens: result.incompleteKitchens,
      invalidCountryPhases: result.invalidCountryPhases,
      unreachableBonuses: result.unreachableBonuses,
      reasons: result.reasons,
      invalidSamples: result.invalidSamples,
      locations: result.locations,
      basementModes: result.basementModes,
      selectedVariants: result.selectedVariants,
      distributions: {
        pathLengthCells: summarize(result.pathLengthCells),
        pathDirectRatio: summarize(result.pathDirectRatio),
        travelBudgetRatio: summarize(result.travelBudgetRatio),
        interceptLeadSeconds: summarize(result.interceptLeadSeconds),
        reachableCells: summarize(result.reachableCells),
        criticalPassageWidthCells: summarize(result.criticalPassageWidthCells),
        openObstacleCount: summarize(result.openObstacleCount),
        openObstacleCellCount: summarize(result.openObstacleCellCount),
        lateOpenObstacleCount: summarize(result.lateOpenObstacleCount),
        lateOpenObstacleCellCount: summarize(result.lateOpenObstacleCellCount),
        generationMs: summarize(result.generationMs),
      },
    };
    console.log("LEVEL_QUALITY_MONTE_CARLO=" + JSON.stringify(summary));

    expect(result.unreachableBonuses).toBe(0);
    expect(result.invalidRespawns).toBe(0);
    expect(result.invalid).toBe(0);
    expect(result.overlappingSweeps).toBe(0);
    expect(result.incompleteKitchens).toBe(0);
    expect(result.invalidCountryPhases).toBe(0);
  }, 120000);

  // Run after the generation benchmark so audio mocks do not skew the timing.
  it("respawns without collisions on all 700 audit maps and the following tick", () => {
    let collisions = 0;
    let nextTickCollisions = 0;
    for (const mapLevel of [2, 6, 9, 15, 20, 25, 55]) {
      for (let seed = 1; seed <= 100; seed++) {
        resetGameState();
        level = mapLevel;
        globalSeed = seed;
        generateLevel();
        setTestGameState("lifeLost");
        respawnPlayer();
        if (hitsObstacles(playerRect())) collisions++;
        update();
        if (hitsObstacles(playerRect())) nextTickCollisions++;
        expect(gameState, "level=" + level + " seed=" + seed).toBe("playing");
      }
    }
    stopMelody();
    expect({ collisions, nextTickCollisions }).toEqual({ collisions: 0, nextTickCollisions: 0 });
  }, 30000);
});
