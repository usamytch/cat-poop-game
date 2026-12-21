// Accelerated simulation. No Canvas/GPU or native audio buffers are measured.
import { beforeAll, expect, it, vi } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => loadGame());

function trackedAudio() {
  const oscillators = new Set();
  const gains = new Set();
  const param = {
    value: 1, setValueAtTime() {}, linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}, cancelScheduledValues() {},
  };
  return {
    currentTime: 0, destination: {}, oscillators, gains,
    createGain() {
      const gain = { gain: param, connect() {}, disconnect() { gains.delete(this); } };
      gains.add(gain);
      return gain;
    },
    createOscillator() {
      const osc = {
        frequency: param, connect() {},
        start(at) { this.begin = at; },
        stop(at) { this.end = at; },
        disconnect() { oscillators.delete(this); },
      };
      oscillators.add(osc);
      return osc;
    },
    advance(tick) {
      this.currentTime = tick / 60;
      for (const osc of oscillators) {
        if (osc.end <= this.currentTime) osc.onended?.();
      }
    },
  };
}

it.runIf(process.env.CPG_TRIALS === '1')('runs 30 simulated minutes of Endless at 60 Hz', () => {
  resetGameState();
  const ac = trackedAudio();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const now = performance.now;
  performance.now = () => ac.currentTime * 1000;
  _ac = ac;
  try {
    gameOptions.set('qa', '1');
    startGame(123);
    let peak = 0;
    for (let tick = 1; tick <= 108000; tick++) {
      ac.advance(tick);
      if (tick % 6 === 0) vi.advanceTimersByTime(100);
      // One room per ten seconds. Focus on lifecycle, not bot survival.
      owner.active = false;
      if (tick % 600 === 1) player.urge = 0;
      if (tick % 600 === 480) player.urge = 86;
      if (tick % 600 === 540) player.urge = 95.1;
      if (tick % 600 === 565) applyBonus('pill');
      if (tick % 120 === 0) shootPoop();
      update();
      if (ac.oscillators.size > peak) peak = ac.oscillators.size;
      if (tick === 18000 || tick === 108000) {
        globalThis.gc?.();
        console.log(JSON.stringify({
          minute: tick / 3600, level, reports: runActReports.length,
          heapMiB: process.memoryUsage().heapUsed / 1048576, gc: !!globalThis.gc,
          sounding: [...ac.oscillators].filter(o => o.begin <= ac.currentTime).length,
          scheduledAndSounding: ac.oscillators.size, gains: ac.gains.size, peak,
        }));
        expect(runActReports).toHaveLength(5);
        expect(_retiringMusicChannels).toHaveLength(0);
        expect(ac.oscillators.size).toBeLessThan(500);
      }
      if (tick % 600 === 0) {
        expect(gameState).toBe('playing');
        expect(level).toBe(tick / 600);
        completeScoredLevel();
        if (gameState === 'actComplete') expect(chooseActHabit(0)).toBe(true);
      }
    }
    expect(level).toBe(181);
    expect(selectedHabitKeys).toHaveLength(30);
    stopMelody();
    ac.advance(108120);
    vi.advanceTimersByTime(2000);
    expect(ac.oscillators.size).toBe(0);
    expect(ac.gains.size).toBe(4); // Master and three shared buses.
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    stopMelody();
    vi.useRealTimers();
    performance.now = now;
    gameOptions.delete('qa');
    _ac = _audioMaster = _musicBus = _sfxBus = _tensionBus = null;
  }
}, 60000);
