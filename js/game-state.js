// ==========================================
// GAME STATE — validated runtime state machine
// ==========================================

export const GameState = Object.freeze({
  START: "start",
  PLAYING: "playing",
  PAUSED: "paused",
  LIFE_LOST: "lifeLost",
  ACT_COMPLETE: "actComplete",
  TUTORIAL_COMPLETE: "tutorialComplete",
  WIN: "win",
  LOSE: "lose",
  CAUGHT: "caught",
  ACCIDENT: "accident",
});

const ALL_GAME_STATES = Object.freeze(Object.values(GameState));
const GAME_STATE_SET = new Set(ALL_GAME_STATES);

export const GAME_STATE_TRANSITIONS = Object.freeze({
  [GameState.START]: Object.freeze([GameState.PLAYING]),
  [GameState.PLAYING]: Object.freeze([
    GameState.PAUSED,
    GameState.LIFE_LOST,
    GameState.ACT_COMPLETE,
    GameState.TUTORIAL_COMPLETE,
    GameState.WIN,
    GameState.LOSE,
    GameState.CAUGHT,
    GameState.ACCIDENT,
  ]),
  [GameState.PAUSED]: Object.freeze([
    GameState.PLAYING,
    GameState.LIFE_LOST,
    GameState.START,
  ]),
  [GameState.LIFE_LOST]: Object.freeze([
    GameState.PAUSED,
    GameState.PLAYING,
  ]),
  [GameState.ACT_COMPLETE]: Object.freeze([GameState.PLAYING]),
  [GameState.TUTORIAL_COMPLETE]: Object.freeze([GameState.START]),
  [GameState.WIN]: Object.freeze([GameState.START, GameState.PLAYING]),
  [GameState.LOSE]: Object.freeze([GameState.START, GameState.PLAYING]),
  [GameState.CAUGHT]: Object.freeze([GameState.START, GameState.PLAYING]),
  [GameState.ACCIDENT]: Object.freeze([GameState.START, GameState.PLAYING]),
});

function assertKnownState(state) {
  if (!GAME_STATE_SET.has(state)) {
    throw new RangeError(`Unknown game state: ${String(state)}`);
  }
}

export class GameStateMachine {
  constructor(initialState = GameState.START) {
    assertKnownState(initialState);
    this.current = initialState;
    this.previous = null;
    this.sequence = 0;
    this.lastTransition = null;
    this._listeners = new Set();
  }

  canTransition(nextState) {
    if (!GAME_STATE_SET.has(nextState)) return false;
    if (nextState === this.current) return true;
    return GAME_STATE_TRANSITIONS[this.current].includes(nextState);
  }

  transition(nextState, metadata = {}) {
    assertKnownState(nextState);
    if (!this.canTransition(nextState)) {
      throw new Error(`Invalid game state transition: ${this.current} -> ${nextState}`);
    }
    return this._commit(nextState, metadata, false);
  }

  // Совместимый escape hatch для тестов и ещё не мигрировавшего legacy-кода.
  // Runtime-код обязан использовать transition(), чтобы проходить граф переходов.
  replace(nextState, metadata = {}) {
    assertKnownState(nextState);
    return this._commit(nextState, metadata, true);
  }

  subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _commit(nextState, metadata, forced) {
    const from = this.current;
    if (nextState === from) {
      return Object.freeze({
        from,
        to: nextState,
        changed: false,
        forced,
        sequence: this.sequence,
        metadata: Object.freeze({ ...metadata }),
      });
    }

    this.previous = from;
    this.current = nextState;
    this.sequence++;
    const transition = Object.freeze({
      from,
      to: nextState,
      changed: true,
      forced,
      sequence: this.sequence,
      metadata: Object.freeze({ ...metadata }),
    });
    this.lastTransition = transition;
    for (const listener of [...this._listeners]) listener(transition);
    return transition;
  }
}

export function installGameStateRuntime(target = globalThis) {
  const machine = new GameStateMachine();
  Object.defineProperties(target, {
    GameState: { value: GameState, configurable: true },
    GameStateMachine: { value: GameStateMachine, configurable: true },
    gameStateMachine: { value: machine, configurable: true },
    transitionGameState: {
      value: (nextState, metadata) => machine.transition(nextState, metadata),
      configurable: true,
    },
    gameState: {
      get: () => machine.current,
      set: nextState => machine.replace(nextState, { source: "compat-assignment" }),
      configurable: true,
    },
  });
  return machine;
}
