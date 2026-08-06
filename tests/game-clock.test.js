import { describe, expect, it } from "vitest";
import { GameClock } from "../js/game-clock.js";

function runFor(clock, refreshRate, durationMs = 1000) {
  let updates = 0;
  const frameCount = Math.round(refreshRate * durationMs / 1000);
  for (let frame = 0; frame <= frameCount; frame++) {
    clock.advance(frame * 1000 / refreshRate, () => { updates++; });
  }
  return updates;
}

describe("GameClock", () => {
  it.each([30, 60, 120, 144])(
    "runs 60 fixed simulation steps per real second at %i render FPS",
    refreshRate => {
      const clock = new GameClock();
      expect(runFor(clock, refreshRate)).toBe(60);
      expect(clock.snapshot().totalSteps).toBe(60);
    }
  );

  it("reports catch-up work without changing simulation output", () => {
    const clock30 = new GameClock();
    const clock120 = new GameClock();

    expect(runFor(clock30, 30)).toBe(60);
    expect(runFor(clock120, 120)).toBe(60);
    expect(clock30.snapshot().totalCatchUpSteps).toBe(30);
    expect(clock30.snapshot().catchUpFrames).toBe(30);
    expect(clock120.snapshot().totalCatchUpSteps).toBe(0);
  });

  it("caps a long frame and drops stale backlog", () => {
    const clock = new GameClock();
    let updates = 0;
    clock.reset(0);

    expect(clock.advance(1000, () => { updates++; })).toBe(5);
    expect(updates).toBe(5);
    expect(clock.accumulatorMs).toBeLessThan(clock.stepMs);
    expect(clock.droppedTimeMs).toBeGreaterThan(900);
    expect(clock.snapshot().lastFrameDroppedMs).toBeGreaterThan(900);
  });

  it("resets timestamps, backlog and metrics explicitly", () => {
    const clock = new GameClock();
    runFor(clock, 30);

    clock.reset();

    expect(clock.snapshot()).toMatchObject({
      lastTimestamp: null,
      accumulatorMs: 0,
      droppedTimeMs: 0,
      totalSteps: 0,
      totalCatchUpSteps: 0,
      catchUpFrames: 0,
    });
  });

  it("rejects invalid clock contracts", () => {
    expect(() => new GameClock({ simulationHz: 0 })).toThrow(RangeError);
    expect(() => new GameClock({ maxStepsPerFrame: 1.5 })).toThrow(RangeError);
  });
});
