import { describe, expect, it, vi } from "vitest";
import { GameEvent, GameEventBus } from "../js/game-events.js";

describe("GameEventBus", () => {
  it("delivers a frozen synchronous event envelope", () => {
    const bus = new GameEventBus();
    const listener = vi.fn();
    bus.on(GameEvent.HIT, listener);

    const event = bus.emit(GameEvent.HIT, { comboCount: 1 });

    expect(listener).toHaveBeenCalledWith(event);
    expect(event).toEqual({
      name: GameEvent.HIT,
      sequence: 1,
      payload: { comboCount: 1 },
    });
    expect(Object.isFrozen(event)).toBe(true);
    expect(Object.isFrozen(event.payload)).toBe(true);
  });

  it("unsubscribes listeners explicitly", () => {
    const bus = new GameEventBus();
    const listener = vi.fn();
    const off = bus.on(GameEvent.BONUS_PICKED, listener);
    off();
    bus.emit(GameEvent.BONUS_PICKED, { type: "fish" });
    expect(listener).not.toHaveBeenCalled();
  });

  it("supports one-shot listeners", () => {
    const bus = new GameEventBus();
    const listener = vi.fn();
    bus.once(GameEvent.PANIC_STARTED, listener);
    bus.emit(GameEvent.PANIC_STARTED, { stage: 1 });
    bus.emit(GameEvent.PANIC_STARTED, { stage: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported names and non-object payloads", () => {
    const bus = new GameEventBus();
    expect(() => bus.on("scoreChanged", () => {})).toThrow(RangeError);
    expect(() => bus.emit(GameEvent.LEVEL_COMPLETED, null)).toThrow(TypeError);
  });
});
