import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadGame, resetGameState, hitOwner } from "../setup.js";

beforeAll(() => loadGame());
beforeEach(() => resetGameState());

describe("session telemetry runtime flow", () => {
  it("collects real input, shot, hit and level completion paths", () => {
    startGame(24680);
    setGameplayInputKey("ArrowRight", true);
    update();
    setGameplayInputKey("ArrowRight", false);
    shootPoop();
    obstacles.length = 0;
    owner.active = true;
    owner.x = 800;
    owner.y = 300;
    hitOwner();
    completeScoredLevel();

    const data = JSON.parse(exportSessionTelemetry());
    expect(data.session).toMatchObject({
      seed: 24680,
      gameMode: "normal",
      difficulty: "normal",
      runMode: "endless",
      replay: false,
    });
    expect(data.summary).toMatchObject({ shots: 1, hits: 1, accuracy: 1, levelsCompleted: 1 });
    expect(data.scenario.actions).toEqual([
      { tick: 1, type: "key", key: "ArrowRight", active: true },
      { tick: 2, type: "key", key: "ArrowRight", active: false },
      { tick: 2, type: "shoot" },
    ]);
    expect(data.eventLog.map(event => event.type)).toEqual(expect.arrayContaining([
      "stateChanged", "shotFired", "hit", "levelCompleted",
    ]));
  });

  it("records life-loss causes from validated state transitions", () => {
    startGame(99);
    setGameState(GameState.LIFE_LOST, { reason: "caught", lives: 2 });

    expect(sessionTelemetry.snapshot().summary.lifeLosses).toEqual({
      total: 1,
      caught: 1,
      accident: 0,
      other: 0,
    });
  });

  it("replays recorded input and successful shots on their simulation ticks", () => {
    startGame(13579);
    setGameplayInputKey("ArrowRight", true);
    update();
    setGameplayInputKey("ArrowRight", false);
    shootPoop();
    const exported = exportSessionTelemetry();

    const scenario = replaySessionScenario(exported);
    expect(scenario.seed).toBe(13579);
    expect(keys.ArrowRight).toBe(false);
    expect(poops).toHaveLength(0);

    update();
    expect(keys.ArrowRight).toBe(true);
    expect(poops).toHaveLength(0);

    update();
    expect(keys.ArrowRight).toBe(false);
    expect(poops).toHaveLength(1);
    expect(sessionTelemetry.snapshot().summary.shots).toBe(1);
  });

  it("keeps a drained JSON replay read-only until a scored seed restart", () => {
    runMode = "campaign";
    startGame(4321);
    shootPoop();
    const before = JSON.stringify(runProfile);
    replaySessionScenario(exportSessionTelemetry());
    update();
    expect(activeReplayScenario).toBeNull();
    expect(runTotalMetrics.shots).toBe(1);
    stats.discoverLocation("basement");
    loseLife("accident");
    respawnPlayer();
    level = RUN.campaignLevels;
    completeScoredLevel();
    expect(gameState).toBe("win");
    expect(JSON.stringify(runProfile)).toBe(before);
    const down = window.addEventListener.mock.calls.find(call => call[0] === "keydown")[1];
    down({ key: "r" });
    expect(globalSeed).toBe(4321);
    loseLife("caught");
    expect(stats.totalCaught).toBe(JSON.parse(before).totals.caught + 1);
  });

  it("keeps the tutorial marker unchanged during replay", () => {
    gameMode = "tutorial";
    startGame(1234);
    replaySessionScenario(exportSessionTelemetry());
    const before = tutorialSave.value;
    for (const stage of TUTORIAL_STAGES) completeTutorialStage();
    expect(tutorialSave.value).toBe(before);
  });

  it("replays an act habit while gameplay simulation is stopped", () => {
    startGame(777);
    currentHabitChoices = RUN_HABITS.slice(0, 3);
    pendingNextLevel = 6;
    const expectedHabit = currentHabitChoices[1].key;
    setGameState(GameState.ACT_COMPLETE, { reason: "actCompleted", level: 5 });
    activeReplayScenario = {
      actions: Object.freeze([{ tick: 0, type: "habit", index: 1 }]),
      index: 0,
    };

    update();

    expect(selectedHabitKeys).toContain(expectedHabit);
    expect(gameState).toBe(GameState.PLAYING);
    expect(sessionTelemetry.snapshot().scenario.actions).toContainEqual({
      tick: 0,
      type: "habit",
      index: 1,
    });
  });
});
