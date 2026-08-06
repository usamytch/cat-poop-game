// ==========================================
// GAME CLOCK — fixed-step simulation driver
// ==========================================

export const DEFAULT_GAME_CLOCK_CONFIG = Object.freeze({
  simulationHz: 60,
  maxFrameDeltaMs: 100,
  maxStepsPerFrame: 5,
  epsilonMs: 0.000001,
});

export class GameClock {
  constructor(config = {}) {
    const options = { ...DEFAULT_GAME_CLOCK_CONFIG, ...config };
    if (!Number.isFinite(options.simulationHz) || options.simulationHz <= 0) {
      throw new RangeError("simulationHz must be a positive finite number");
    }
    if (!Number.isFinite(options.maxFrameDeltaMs) || options.maxFrameDeltaMs <= 0) {
      throw new RangeError("maxFrameDeltaMs must be a positive finite number");
    }
    if (!Number.isInteger(options.maxStepsPerFrame) || options.maxStepsPerFrame <= 0) {
      throw new RangeError("maxStepsPerFrame must be a positive integer");
    }
    if (!Number.isFinite(options.epsilonMs) || options.epsilonMs < 0) {
      throw new RangeError("epsilonMs must be a non-negative finite number");
    }
    this.simulationHz = options.simulationHz;
    this.stepMs = 1000 / this.simulationHz;
    this.maxFrameDeltaMs = options.maxFrameDeltaMs;
    this.maxStepsPerFrame = options.maxStepsPerFrame;
    this.epsilonMs = options.epsilonMs;
    this.reset();
  }

  reset(timestamp = null) {
    this.lastTimestamp = Number.isFinite(timestamp) ? timestamp : null;
    this.accumulatorMs = 0;
    this.droppedTimeMs = 0;
    this.totalSteps = 0;
    this.totalCatchUpSteps = 0;
    this.catchUpFrames = 0;
    this.lastFrameSteps = 0;
    this.lastFrameCatchUpSteps = 0;
    this.lastFrameDroppedMs = 0;
  }

  advance(timestamp, stepSimulation) {
    this.lastFrameSteps = 0;
    this.lastFrameCatchUpSteps = 0;
    this.lastFrameDroppedMs = 0;

    if (!Number.isFinite(timestamp)) return 0;
    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestamp;
      return 0;
    }

    let frameDeltaMs = timestamp - this.lastTimestamp;
    this.lastTimestamp = timestamp;
    if (!Number.isFinite(frameDeltaMs) || frameDeltaMs <= 0) return 0;

    if (frameDeltaMs > this.maxFrameDeltaMs) {
      const droppedMs = frameDeltaMs - this.maxFrameDeltaMs;
      this.droppedTimeMs += droppedMs;
      this.lastFrameDroppedMs += droppedMs;
      frameDeltaMs = this.maxFrameDeltaMs;
    }
    this.accumulatorMs += frameDeltaMs;

    let steps = 0;
    while (this.accumulatorMs + this.epsilonMs >= this.stepMs &&
           steps < this.maxStepsPerFrame) {
      stepSimulation();
      this.accumulatorMs -= this.stepMs;
      if (this.accumulatorMs < 0) this.accumulatorMs = 0;
      steps++;
    }

    if (this.accumulatorMs + this.epsilonMs >= this.stepMs) {
      const backlogSteps = Math.floor(
        (this.accumulatorMs + this.epsilonMs) / this.stepMs
      );
      const droppedMs = backlogSteps * this.stepMs;
      this.accumulatorMs -= droppedMs;
      if (this.accumulatorMs < 0) this.accumulatorMs = 0;
      this.droppedTimeMs += droppedMs;
      this.lastFrameDroppedMs += droppedMs;
    }

    const catchUpSteps = Math.max(0, steps - 1);
    this.lastFrameSteps = steps;
    this.lastFrameCatchUpSteps = catchUpSteps;
    this.totalSteps += steps;
    this.totalCatchUpSteps += catchUpSteps;
    if (catchUpSteps > 0) this.catchUpFrames++;
    return steps;
  }

  snapshot() {
    return {
      simulationHz: this.simulationHz,
      stepMs: this.stepMs,
      lastTimestamp: this.lastTimestamp,
      accumulatorMs: this.accumulatorMs,
      droppedTimeMs: this.droppedTimeMs,
      totalSteps: this.totalSteps,
      totalCatchUpSteps: this.totalCatchUpSteps,
      catchUpFrames: this.catchUpFrames,
      lastFrameSteps: this.lastFrameSteps,
      lastFrameCatchUpSteps: this.lastFrameCatchUpSteps,
      lastFrameDroppedMs: this.lastFrameDroppedMs,
    };
  }
}
