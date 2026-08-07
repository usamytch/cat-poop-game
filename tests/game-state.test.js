import { describe, expect, it, vi } from "vitest";
import {
  GameState,
  GameStateMachine,
  installGameStateRuntime,
} from "../js/game-state.js";

describe("GameStateMachine", () => {
  it("starts from the menu and validates normal transitions", () => {
    const machine = new GameStateMachine();
    expect(machine.current).toBe(GameState.START);
    expect(machine.canTransition(GameState.PLAYING)).toBe(true);

    machine.transition(GameState.PLAYING, { reason: "startGame" });
    machine.transition(GameState.PAUSED, { reason: "manual" });
    machine.transition(GameState.PLAYING, { reason: "resume" });

    expect(machine.current).toBe(GameState.PLAYING);
    expect(machine.previous).toBe(GameState.PAUSED);
    expect(machine.sequence).toBe(3);
  });

  it("rejects unknown states and impossible transitions", () => {
    const machine = new GameStateMachine();
    expect(() => machine.transition("loading")).toThrow(RangeError);
    expect(() => machine.transition(GameState.WIN)).toThrow(/start -> win/);
  });

  it("treats a transition to the current state as an explicit no-op", () => {
    const machine = new GameStateMachine();
    const result = machine.transition(GameState.START);
    expect(result.changed).toBe(false);
    expect(machine.sequence).toBe(0);
  });

  it("notifies subscribers with immutable transition metadata", () => {
    const machine = new GameStateMachine();
    const listener = vi.fn();
    const unsubscribe = machine.subscribe(listener);

    const result = machine.transition(GameState.PLAYING, { reason: "test" });
    expect(listener).toHaveBeenCalledWith(result);
    expect(Object.isFrozen(result.metadata)).toBe(true);

    unsubscribe();
    machine.transition(GameState.PAUSED);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("installs a read-only accessor backed by the same state owner", () => {
    const target = {};
    const machine = installGameStateRuntime(target);
    machine.transition(GameState.PLAYING);
    machine.transition(GameState.LIFE_LOST);
    expect(machine.current).toBe(GameState.LIFE_LOST);
    expect(target.gameState).toBe(GameState.LIFE_LOST);
    expect(Object.getOwnPropertyDescriptor(target, "gameState").set).toBeUndefined();
  });
});
