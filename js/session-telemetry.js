// ==========================================
// SESSION TELEMETRY — local bounded playtest data
// ==========================================

export const SESSION_TELEMETRY_VERSION = 1;

export const DEFAULT_TELEMETRY_LIMITS = Object.freeze({
  events: 4096,
  actions: 32768,
  levels: 512,
});

const REPLAY_KEYS = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
  "a", "A", "d", "D", "w", "W", "s", "S",
]);

function positiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
  return value;
}

function safeTick(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export class BoundedRingBuffer {
  constructor(capacity) {
    this.capacity = positiveInteger(capacity, "capacity");
    this._items = new Array(this.capacity);
    this.start = 0;
    this.length = 0;
    this.dropped = 0;
  }

  push(value) {
    if (this.length < this.capacity) {
      this._items[(this.start + this.length) % this.capacity] = value;
      this.length++;
      return;
    }
    this._items[this.start] = value;
    this.start = (this.start + 1) % this.capacity;
    this.dropped++;
  }

  clear() {
    this._items.fill(undefined);
    this.start = 0;
    this.length = 0;
    this.dropped = 0;
  }

  toArray() {
    const result = new Array(this.length);
    for (let i = 0; i < this.length; i++) {
      result[i] = this._items[(this.start + i) % this.capacity];
    }
    return result;
  }
}

function emptySummary() {
  return {
    shots: 0,
    hits: 0,
    bonusPickups: 0,
    bonusDetourTotal: 0,
    riskyBonusPickups: 0,
    panicStarts: 0,
    levelsCompleted: 0,
    tutorialStagesCompleted: 0,
    actsCompleted: 0,
    tutorialCompleted: false,
    lifeLosses: { total: 0, caught: 0, accident: 0, other: 0 },
  };
}

export class SessionTelemetry {
  constructor(limits = {}) {
    const options = { ...DEFAULT_TELEMETRY_LIMITS, ...limits };
    this.events = new BoundedRingBuffer(positiveInteger(options.events, "events"));
    this.actions = new BoundedRingBuffer(positiveInteger(options.actions, "actions"));
    this.levels = new BoundedRingBuffer(positiveInteger(options.levels, "levels"));
    this._subscriptions = [];
    this.reset();
  }

  attach(eventBus, stateMachine, eventNames) {
    this.detach();
    const names = eventNames || {
      shotFired: "shotFired",
      hit: "hit",
      bonusPicked: "bonusPicked",
      panicStarted: "panicStarted",
      levelCompleted: "levelCompleted",
    };
    for (const name of Object.values(names)) {
      this._subscriptions.push(eventBus.on(name, event => this._onDomainEvent(event)));
    }
    this._subscriptions.push(stateMachine.subscribe(transition => this._onStateTransition(transition)));
    return this;
  }

  detach() {
    while (this._subscriptions.length > 0) this._subscriptions.pop()();
  }

  reset() {
    this.active = false;
    this.session = null;
    this.summary = emptySummary();
    this.events.clear();
    this.actions.clear();
    this.levels.clear();
    this.lastTick = 0;
    this.endedTick = null;
    this._inputState = Object.create(null);
    this._levelStart = { tick: 0, shots: 0, hits: 0, pickups: 0, detour: 0 };
  }

  start(descriptor = {}) {
    this.reset();
    this.active = true;
    this.session = Object.freeze({
      seed: Number.isInteger(descriptor.seed) ? descriptor.seed : 0,
      gameMode: descriptor.gameMode || "normal",
      difficulty: descriptor.difficulty || "normal",
      runMode: descriptor.runMode || "campaign",
      replay: !!descriptor.replay,
    });
    return this.session;
  }

  recordInput(key, active, tick) {
    if (!this.active || !REPLAY_KEYS.has(key)) return false;
    const next = !!active;
    if (this._inputState[key] === undefined && !next) {
      this._inputState[key] = false;
      return false;
    }
    if (this._inputState[key] === next) return false;
    this._inputState[key] = next;
    const actionTick = safeTick(tick);
    this.lastTick = Math.max(this.lastTick, actionTick);
    this.actions.push(Object.freeze({ tick: actionTick, type: "key", key, active: next }));
    return true;
  }

  recordAction(type, tick, details = {}) {
    if (!this.active) return false;
    const actionTick = safeTick(tick);
    let action = null;
    if (type === "shoot" || type === "actContinue") {
      action = { tick: actionTick, type };
    } else if (type === "habit" && Number.isInteger(details.index) &&
               details.index >= 0 && details.index <= 2) {
      action = { tick: actionTick, type, index: details.index };
    }
    if (!action) return false;
    this.lastTick = Math.max(this.lastTick, actionTick);
    this.actions.push(Object.freeze(action));
    return true;
  }

  snapshot(context = {}) {
    const currentTick = safeTick(context.currentTick);
    const durationTicks = Math.max(this.lastTick, currentTick, this.endedTick || 0);
    const simulationHz = Number.isFinite(context.simulationHz) && context.simulationHz > 0
      ? context.simulationHz
      : 60;
    const accuracy = this.summary.shots > 0 ? this.summary.hits / this.summary.shots : null;
    return {
      schemaVersion: SESSION_TELEMETRY_VERSION,
      exportedAt: new Date().toISOString(),
      session: {
        ...(this.session || {}),
        durationTicks,
        durationMs: durationTicks * 1000 / simulationHz,
      },
      summary: {
        ...this.summary,
        accuracy,
        averageBonusDetour: this.summary.bonusPickups > 0
          ? this.summary.bonusDetourTotal / this.summary.bonusPickups
          : 0,
        lifeLosses: { ...this.summary.lifeLosses },
        levels: this.levels.toArray(),
        droppedLevelRecords: this.levels.dropped,
      },
      eventLog: this.events.toArray(),
      droppedEventRecords: this.events.dropped,
      scenario: {
        complete: this.actions.dropped === 0,
        droppedActionRecords: this.actions.dropped,
        seed: this.session ? this.session.seed : 0,
        gameMode: this.session ? this.session.gameMode : "normal",
        difficulty: this.session ? this.session.difficulty : "normal",
        runMode: this.session ? this.session.runMode : "campaign",
        actions: this.actions.toArray(),
      },
    };
  }

  exportJSON(context = {}, spacing = 2) {
    return JSON.stringify(this.snapshot(context), null, spacing);
  }

  parseScenario(input) {
    const data = typeof input === "string" ? JSON.parse(input) : input;
    if (!data || data.schemaVersion !== SESSION_TELEMETRY_VERSION || !data.scenario) {
      throw new RangeError("Unsupported telemetry scenario");
    }
    const scenario = data.scenario;
    if (scenario.complete !== true || !Number.isInteger(scenario.seed) || !Array.isArray(scenario.actions)) {
      throw new RangeError("Telemetry scenario is incomplete or invalid");
    }
    if (scenario.actions.length > this.actions.capacity) {
      throw new RangeError("Telemetry scenario exceeds the replay action budget");
    }
    const gameMode = scenario.gameMode || "normal";
    const difficulty = scenario.difficulty || "normal";
    const runMode = scenario.runMode || "campaign";
    if (!["tutorial", "normal", "chaos"].includes(gameMode) ||
        !["normal", "chaos"].includes(difficulty) ||
        !["campaign", "endless"].includes(runMode)) {
      throw new RangeError("Telemetry scenario contains an unsupported mode");
    }
    const actions = scenario.actions.map(action => {
      if (!Number.isInteger(action.tick) || action.tick < 0) {
        throw new RangeError("Telemetry scenario contains an invalid tick");
      }
      const tick = action.tick;
      if (action.type === "shoot") return Object.freeze({ tick, type: "shoot" });
      if (action.type === "actContinue") return Object.freeze({ tick, type: "actContinue" });
      if (action.type === "habit" && Number.isInteger(action.index) &&
          action.index >= 0 && action.index <= 2) {
        return Object.freeze({ tick, type: "habit", index: action.index });
      }
      if (action.type === "key" && REPLAY_KEYS.has(action.key)) {
        return Object.freeze({ tick, type: "key", key: action.key, active: !!action.active });
      }
      throw new RangeError("Telemetry scenario contains an unsupported action");
    });
    actions.sort((a, b) => a.tick - b.tick);
    return Object.freeze({
      seed: scenario.seed,
      gameMode,
      difficulty,
      runMode,
      actions: Object.freeze(actions),
    });
  }

  debugSnapshot() {
    return {
      active: this.active,
      events: { size: this.events.length, capacity: this.events.capacity, dropped: this.events.dropped },
      actions: { size: this.actions.length, capacity: this.actions.capacity, dropped: this.actions.dropped },
      levels: { size: this.levels.length, capacity: this.levels.capacity, dropped: this.levels.dropped },
    };
  }

  _onDomainEvent(event) {
    if (!this.active) return;
    const payload = event.payload;
    const tick = safeTick(payload.tick);
    this.lastTick = Math.max(this.lastTick, tick);

    if (event.name === "shotFired") {
      this.summary.shots++;
      this.recordAction("shoot", tick);
      this._appendEvent(tick, event.name, {
        level: payload.level,
        x: payload.x,
        y: payload.y,
        dx: payload.dx,
        dy: payload.dy,
      });
      return;
    }
    if (event.name === "hit") {
      this.summary.hits++;
      this._appendEvent(tick, event.name, {
        level: payload.level,
        comboCount: payload.comboCount,
        comboCompleted: payload.comboCompleted,
        urgeBefore: payload.urgeBefore,
        urgeAfter: payload.urgeAfter,
      });
      return;
    }
    if (event.name === "bonusPicked") {
      this.summary.bonusPickups++;
      this.summary.bonusDetourTotal += Number.isFinite(payload.detour) ? payload.detour : 0;
      if (payload.risky) this.summary.riskyBonusPickups++;
      this._appendEvent(tick, event.name, {
        level: payload.level,
        bonusType: payload.type,
        detour: payload.detour || 0,
        risky: !!payload.risky,
      });
      return;
    }
    if (event.name === "panicStarted") {
      this.summary.panicStarts++;
      this._appendEvent(tick, event.name, {
        level: payload.level,
        stage: payload.stage,
        ratio: payload.ratio,
      });
      return;
    }
    if (event.name === "levelCompleted") {
      this._recordLevel(payload, tick);
    }
  }

  _recordLevel(payload, tick) {
    const shots = this.summary.shots - this._levelStart.shots;
    const hits = this.summary.hits - this._levelStart.hits;
    const pickups = this.summary.bonusPickups - this._levelStart.pickups;
    const detour = this.summary.bonusDetourTotal - this._levelStart.detour;
    this.summary.levelsCompleted++;
    if (payload.tutorial) this.summary.tutorialStagesCompleted++;
    const record = Object.freeze({
      level: payload.level,
      tutorial: !!payload.tutorial,
      tutorialStage: Number.isInteger(payload.tutorialStage) ? payload.tutorialStage : null,
      durationTicks: Math.max(0, tick - this._levelStart.tick),
      urgeAtFinish: payload.urgeAtFinish,
      shots,
      hits,
      accuracy: shots > 0 ? hits / shots : null,
      bonusPickups: pickups,
      bonusDetourTotal: detour,
      actEnded: !!payload.actEnded,
      runCompleted: !!payload.runCompleted,
    });
    this.levels.push(record);
    this._appendEvent(tick, "levelCompleted", record);
    this._levelStart = {
      tick,
      shots: this.summary.shots,
      hits: this.summary.hits,
      pickups: this.summary.bonusPickups,
      detour: this.summary.bonusDetourTotal,
    };
  }

  _onStateTransition(transition) {
    if (!this.active || !transition.changed || transition.forced) return;
    const tick = safeTick(transition.metadata.tick);
    this.lastTick = Math.max(this.lastTick, tick);
    const reason = transition.metadata.reason || "";
    this._appendEvent(tick, "stateChanged", { from: transition.from, to: transition.to, reason });

    if (transition.to === "lifeLost" || transition.to === "caught" || transition.to === "accident") {
      const cause = reason === "caught" || reason === "accident" ? reason : "other";
      this.summary.lifeLosses.total++;
      this.summary.lifeLosses[cause]++;
    }
    if (transition.to === "actComplete") this.summary.actsCompleted++;
    if (transition.to === "tutorialComplete") this.summary.tutorialCompleted = true;
    if (transition.to === "win" || transition.to === "caught" ||
        transition.to === "accident" || transition.to === "tutorialComplete") {
      this.endedTick = tick;
      this.active = false;
    }
  }

  _appendEvent(tick, type, details) {
    this.events.push(Object.freeze({ tick, type, ...details }));
  }
}

export function installSessionTelemetryRuntime(target = globalThis, limits) {
  const telemetry = new SessionTelemetry(limits);
  Object.defineProperties(target, {
    SessionTelemetry: { value: SessionTelemetry, configurable: true },
    sessionTelemetry: { value: telemetry, configurable: true },
  });
  return telemetry;
}
