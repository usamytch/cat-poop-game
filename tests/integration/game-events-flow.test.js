import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hitOwner, loadGame, resetGameState } from "../setup.js";

beforeAll(() => loadGame());

const unsubscribers = [];

function captureEvent(name) {
  const events = [];
  unsubscribers.push(gameEvents.on(name, event => events.push(event)));
  return events;
}

beforeEach(() => {
  resetGameState();
  setTestGameState(GameState.PLAYING);
  obstacles.length = 0;
});

afterEach(() => {
  while (unsubscribers.length > 0) unsubscribers.pop()();
});

describe("domain event flow", () => {
  it("emits hit after gameplay mutation and lets handlers create feedback", () => {
    const events = captureEvent(GameEvent.HIT);
    player.urge = 50;
    owner.active = true;
    owner.x = 800;
    owner.y = 300;

    hitOwner();

    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({
      comboCount: 1,
      comboCompleted: false,
      urgeBefore: 50,
      urgeAfter: 48,
    });
    expect(comboPopups.some(popup => popup.text.includes("HIT! 1/3"))).toBe(true);
  });

  it("emits bonusPicked while a separate handler owns HUD feedback", () => {
    const events = captureEvent(GameEvent.BONUS_PICKED);
    bonuses.push({
      type: "fish",
      x: player.x + player.size / 2,
      y: player.y + player.size / 2,
      alive: true,
      pulse: 0,
      detour: 4,
      risky: true,
    });

    player.update();

    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({ type: "fish", detour: 4, risky: true });
    expect(bonuses[0].alive).toBe(false);
    expect(comboPopups.some(popup => popup.text.includes("Ускорение"))).toBe(true);
  });

  it("emits panicStarted once per calm-to-panic boundary", () => {
    const events = captureEvent(GameEvent.PANIC_STARTED);

    updateUrgencyFeedback(0.76);
    updateUrgencyFeedback(0.88);
    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({ stage: 1, ratio: 0.76 });

    updateUrgencyFeedback(0.70);
    updateUrgencyFeedback(0.76);
    expect(events).toHaveLength(2);
  });

  it("emits levelCompleted before the state machine opens the act report", () => {
    const events = captureEvent(GameEvent.LEVEL_COMPLETED);
    level = 5;
    player.urge = 40;

    completeScoredLevel();

    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({
      tutorial: false,
      level: 5,
      urgeAtFinish: 40,
      actEnded: true,
      runCompleted: false,
    });
    expect(gameState).toBe(GameState.ACT_COMPLETE);
    expect(gameStateMachine.lastTransition.metadata.reason).toBe("actCompleted");
    expect(overlayParticles.length).toBeGreaterThan(0);
  });
});
