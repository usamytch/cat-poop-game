import { describe, expect, it } from "vitest";
import { GameEvent, GameEventBus } from "../js/game-events.js";
import { GameState, GameStateMachine } from "../js/game-state.js";
import {
  BoundedRingBuffer,
  SESSION_TELEMETRY_VERSION,
  SessionTelemetry,
} from "../js/session-telemetry.js";

describe("BoundedRingBuffer", () => {
  it("keeps a fixed backing array and overwrites the oldest records", () => {
    const buffer = new BoundedRingBuffer(3);
    buffer.push(1);
    buffer.push(2);
    buffer.push(3);
    buffer.push(4);
    expect(buffer._items).toHaveLength(3);
    expect(buffer.toArray()).toEqual([2, 3, 4]);
    expect(buffer.dropped).toBe(1);
  });
});

describe("SessionTelemetry", () => {
  function setup(limits) {
    const events = new GameEventBus();
    const states = new GameStateMachine();
    const telemetry = new SessionTelemetry(limits);
    telemetry.attach(events, states, GameEvent);
    telemetry.start({ seed: 42, gameMode: "normal", difficulty: "normal", runMode: "campaign" });
    states.transition(GameState.PLAYING, { tick: 0, reason: "startGame" });
    return { events, states, telemetry };
  }

  it("collects the required anonymous playtest metrics", () => {
    const { events, states, telemetry } = setup();
    events.emit(GameEvent.SHOT_FIRED, { tick: 2, level: 1, x: 10, y: 20, dx: 1, dy: 0 });
    events.emit(GameEvent.HIT, {
      tick: 3, level: 1, comboCount: 1, comboCompleted: false,
      urgeBefore: 50, urgeAfter: 48,
    });
    events.emit(GameEvent.BONUS_PICKED, { tick: 4, level: 1, type: "fish", detour: 3, risky: true });
    events.emit(GameEvent.PANIC_STARTED, { tick: 5, level: 1, stage: 1, ratio: 0.76 });
    states.transition(GameState.LIFE_LOST, { tick: 6, reason: "caught" });
    states.transition(GameState.PLAYING, { tick: 7, reason: "respawn" });
    events.emit(GameEvent.LEVEL_COMPLETED, {
      tick: 120, level: 1, urgeAtFinish: 64, tutorial: false,
      actEnded: false, runCompleted: false,
    });

    const data = telemetry.snapshot({ currentTick: 120, simulationHz: 60 });
    expect(data.schemaVersion).toBe(SESSION_TELEMETRY_VERSION);
    expect(data.summary).toMatchObject({
      shots: 1,
      hits: 1,
      accuracy: 1,
      bonusPickups: 1,
      averageBonusDetour: 3,
      riskyBonusPickups: 1,
      panicStarts: 1,
      levelsCompleted: 1,
      lifeLosses: { total: 1, caught: 1, accident: 0, other: 0 },
    });
    expect(data.summary.levels[0]).toMatchObject({
      durationTicks: 120,
      urgeAtFinish: 64,
      shots: 1,
      hits: 1,
      bonusPickups: 1,
    });
    expect(data.session.durationMs).toBe(2000);
  });

  it("exports and parses a reproducible seed plus input scenario", () => {
    const { telemetry } = setup();
    telemetry.recordInput("ArrowRight", true, 1);
    telemetry.recordInput("ArrowRight", false, 30);
    telemetry.recordAction("shoot", 12);
    telemetry.recordAction("habit", 31, { index: 2 });
    telemetry.recordAction("actContinue", 32);

    const json = telemetry.exportJSON({ currentTick: 30, simulationHz: 60 });
    const scenario = telemetry.parseScenario(json);

    expect(scenario.seed).toBe(42);
    expect(scenario.actions).toEqual([
      { tick: 1, type: "key", key: "ArrowRight", active: true },
      { tick: 12, type: "shoot" },
      { tick: 30, type: "key", key: "ArrowRight", active: false },
      { tick: 31, type: "habit", index: 2 },
      { tick: 32, type: "actContinue" },
    ]);
  });

  it("bounds all collections during a long soak", () => {
    const { events, telemetry } = setup({ events: 32, actions: 64, levels: 8 });
    for (let i = 0; i < 100000; i++) {
      telemetry.recordInput("ArrowLeft", i % 2 === 0, i);
      events.emit(GameEvent.PANIC_STARTED, { tick: i, level: 1, stage: 1, ratio: 0.8 });
      if (i % 1000 === 0) {
        events.emit(GameEvent.LEVEL_COMPLETED, {
          tick: i, level: i / 1000 + 1, urgeAtFinish: 50,
          tutorial: false, actEnded: false, runCompleted: false,
        });
      }
    }

    expect(telemetry.active).toBe(true);
    expect([telemetry.events.length, telemetry.events.capacity, telemetry.events.dropped])
      .toEqual([32, 32, 100069]);
    expect([telemetry.actions.length, telemetry.actions.capacity, telemetry.actions.dropped])
      .toEqual([64, 64, 99936]);
    expect([telemetry.levels.length, telemetry.levels.capacity, telemetry.levels.dropped])
      .toEqual([8, 8, 92]);
    expect(() => telemetry.parseScenario(telemetry.snapshot())).toThrow(/incomplete/);
  });
});
