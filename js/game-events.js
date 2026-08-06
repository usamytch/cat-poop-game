// ==========================================
// GAME EVENTS — synchronous domain event bus
// ==========================================

export const GameEvent = Object.freeze({
  SHOT_FIRED: "shotFired",
  HIT: "hit",
  BONUS_PICKED: "bonusPicked",
  PANIC_STARTED: "panicStarted",
  LEVEL_COMPLETED: "levelCompleted",
});

const GAME_EVENT_NAMES = Object.freeze(Object.values(GameEvent));
const GAME_EVENT_SET = new Set(GAME_EVENT_NAMES);

function assertKnownEvent(name) {
  if (!GAME_EVENT_SET.has(name)) {
    throw new RangeError(`Unknown game event: ${String(name)}`);
  }
}

export class GameEventBus {
  constructor() {
    this.sequence = 0;
    this._listeners = new Map(GAME_EVENT_NAMES.map(name => [name, new Set()]));
  }

  on(name, listener) {
    assertKnownEvent(name);
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    const listeners = this._listeners.get(name);
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  once(name, listener) {
    let unsubscribe = null;
    unsubscribe = this.on(name, event => {
      unsubscribe();
      listener(event);
    });
    return unsubscribe;
  }

  emit(name, payload = {}) {
    assertKnownEvent(name);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new TypeError("event payload must be an object");
    }
    const event = Object.freeze({
      name,
      sequence: ++this.sequence,
      payload: Object.freeze({ ...payload }),
    });
    for (const listener of [...this._listeners.get(name)]) listener(event);
    return event;
  }

  listenerCount(name) {
    assertKnownEvent(name);
    return this._listeners.get(name).size;
  }
}

export function installGameEventsRuntime(target = globalThis) {
  const eventBus = new GameEventBus();
  Object.defineProperties(target, {
    GameEvent: { value: GameEvent, configurable: true },
    GameEventBus: { value: GameEventBus, configurable: true },
    gameEvents: { value: eventBus, configurable: true },
  });
  return eventBus;
}
