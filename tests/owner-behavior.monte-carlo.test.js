// Offline only: CPG_MONTE_CARLO=1 npm run test:monte-carlo
import { describe, it, expect, beforeAll } from "vitest";
import { loadGame } from "./setup.js";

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
    max: sorted[sorted.length - 1] ?? null,
  };
}

function recordFailure(result, reason, sample) {
  result.failures[reason] = (result.failures[reason] || 0) + 1;
  if (result.failureSamples.length < 12) {
    result.failureSamples.push({ reason, ...sample });
  }
}

function pathIsCardinalAndAdjacent() {
  if (owner.currentNode && owner.nextNode) {
    const dc = Math.abs(owner.nextNode.col - owner.currentNode.col);
    const dr = Math.abs(owner.nextNode.row - owner.currentNode.row);
    if (dc + dr !== 1) return false;
  }

  let previous = owner.nextNode || owner.currentNode;
  for (const node of owner.nodeQueue) {
    if (!previous) return false;
    const dc = Math.abs(node.col - previous.col);
    const dr = Math.abs(node.row - previous.row);
    if (dc + dr !== 1) return false;
    previous = node;
  }
  return true;
}

describe.skipIf(!enabled)("owner behavior Monte Carlo", () => {
  it("soaks open chase and both basement patrol modes across seeded layouts", () => {
    const cases = Number(process.env.CPG_OWNER_MONTE_CARLO_CASES || 3000);
    const scenarios = ["open-chase", "corridor-patrol", "dfs-patrol"];
    const levelsByScenario = {
      "open-chase": [6, 10, 15, 25, 35, 55],
      "corridor-patrol": [9, 14, 19, 25, 35, 55],
      "dfs-patrol": [20, 25, 35, 55],
    };
    const frames = 180;
    const result = {
      cases,
      framesPerCase: frames,
      scenarios: {},
      failures: {},
      failureSamples: [],
      habitLevels: {},
      maxDistancePixels: [],
    };
    const originalCanSeePlayer = owner._canSeePlayer;
    let activeScenario = "open-chase";
    owner._canSeePlayer = () => activeScenario === "open-chase";

    try {
      for (let index = 0; index < cases; index++) {
        activeScenario = scenarios[index % scenarios.length];
        const scenarioIndex = Math.floor(index / scenarios.length);
        const scenarioLevels = levelsByScenario[activeScenario];

        difficulty = scenarioIndex % 2 === 0 ? "normal" : "chaos";
        level = scenarioLevels[scenarioIndex % scenarioLevels.length];
        gameMode = "normal";
        runMode = "endless";
        score = (index * 193) % 100000;
        lives = 9;
        globalSeed = mixSeed(index + 1, level, difficulty === "chaos" ? 2 : 1, 0x4f574e52);
        cheatLocationKey = activeScenario === "open-chase" ? "hall" : "";
        cheatBasement = activeScenario === "corridor-patrol";
        cheatDfs = activeScenario === "dfs-patrol";
        yarnFreezeTimer = 0;
        catnipTimer = 0;
        const habitLevel = scenarioIndex % (RUN.maxHabitLevel + 1);
        selectedHabitKeys = [];
        for (let tier = 0; tier < habitLevel; tier++) {
          selectedHabitKeys.push("bonus_nose", "rapid_fire");
        }
        result.habitLevels[habitLevel] = (result.habitLevels[habitLevel] || 0) + 1;
        setTestGameState("playing");

        generateLevel();
        owner.activate();
        owner.pathTimer = 0;
        if (activeScenario === "open-chase") {
          owner._rememberPlayer();
          owner._setAwarenessState("chase");
        } else {
          // This is the state reached after combo/flee or an exhausted search.
          owner.awarenessState = "guard";
          owner.lastKnownTarget = null;
          owner.searchTimer = 0;
        }

        const startX = owner.x;
        const startY = owner.y;
        let maxDistanceSq = 0;
        let failed = false;

        for (let frame = 0; frame < frames; frame++) {
          owner._updateAwareness();
          const sample = {
            index,
            frame,
            scenario: activeScenario,
            difficulty,
            level,
            globalSeed,
            variant: currentLevelVariant,
          };

          if (![owner.x, owner.y, owner.moveProgress, owner.facingX, owner.facingY].every(Number.isFinite)) {
            recordFailure(result, "non-finite-state", sample);
            failed = true;
            break;
          }
          if (!pathIsCardinalAndAdjacent()) {
            recordFailure(result, "non-adjacent-path", sample);
            failed = true;
            break;
          }
          if (hitsObstacles(ownerRect())) {
            recordFailure(result, "owner-inside-obstacle", sample);
            failed = true;
            break;
          }

          const dx = owner.x - startX;
          const dy = owner.y - startY;
          maxDistanceSq = Math.max(maxDistanceSq, dx * dx + dy * dy);
        }

        const maxDistance = Math.sqrt(maxDistanceSq);
        result.maxDistancePixels.push(maxDistance);
        result.scenarios[activeScenario] = (result.scenarios[activeScenario] || 0) + 1;
        if (!failed && maxDistance <= GRID) {
          recordFailure(result, "frozen-or-no-progress", {
            index,
            frame: frames,
            scenario: activeScenario,
            difficulty,
            level,
            globalSeed,
            variant: currentLevelVariant,
            maxDistance,
          });
        }
      }
    } finally {
      owner._canSeePlayer = originalCanSeePlayer;
    }

    const summary = {
      cases: result.cases,
      framesPerCase: result.framesPerCase,
      scenarios: result.scenarios,
      habitLevels: result.habitLevels,
      failures: result.failures,
      failureSamples: result.failureSamples,
      distributions: {
        maxDistancePixels: summarize(result.maxDistancePixels),
      },
    };
    console.log("OWNER_BEHAVIOR_MONTE_CARLO=" + JSON.stringify(summary));

    expect(result.failures).toEqual({});
  }, 120000);
});
