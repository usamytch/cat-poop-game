// ==========================================
// audio.test.js — panic melody, mutual exclusion, state transitions
// ==========================================
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetGameState();
  if (_audioPauseTimer) clearTimeout(_audioPauseTimer);
  _audioPauseTimer = null;
  _audioPaused = false;
  muted = false;
  _musicPressureStage = 0;
  currentLocation = locationThemes[0];
  if (_ac) { _ac.currentTime = 0; _ac.state = 'running'; }
  stopMelody();
});

afterEach(() => {
  if (_audioPauseTimer) clearTimeout(_audioPauseTimer);
  _audioPauseTimer = null;
  _audioPaused = false;
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
describe('melody data constants', () => {
  it('has one original theme for every location', () => {
    const locationKeys = locationThemes.map(theme => theme.key).sort();
    expect(Object.keys(_LOCATION_MELODIES).sort()).toEqual(locationKeys);
    expect(Object.keys(_LOCATION_PRESSURE_MELODIES).sort()).toEqual(locationKeys);
    expect(Object.keys(_LOCATION_PANIC_MELODIES).sort()).toEqual(locationKeys);
    expect(Object.keys(_LOCATION_IMMINENT_MELODIES).sort()).toEqual(locationKeys);
  });

  it('every location theme has valid notes and loop metadata', () => {
    for (const theme of Object.values(_LOCATION_MELODIES)) {
      expect(theme.title.length).toBeGreaterThan(0);
      expect(theme.description.length).toBeGreaterThan(0);
      expect(theme.bpm).toBeGreaterThan(0);
      expect(theme.beats).toBeGreaterThan(0);
      expect(theme.duration).toBeCloseTo(theme.beats * theme.eighth);
      expect(theme.notes.length).toBeGreaterThan(0);

      for (const note of theme.notes) {
        expect([5, 6]).toContain(note.length);
        expect(note[0]).toBeGreaterThan(0);
        expect(note[1]).toBeGreaterThanOrEqual(0);
        expect(note[1] + note[2]).toBeLessThanOrEqual(theme.beats);
        expect(['sine', 'square', 'sawtooth', 'triangle']).toContain(note[4]);
        if (note[5]) expect(note[5]).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('panic variants are exact faster timeline reversals of their location themes', () => {
    for (const [key, normal] of Object.entries(_LOCATION_MELODIES)) {
      const panic = _LOCATION_PANIC_MELODIES[key];
      const expected = normal.notes.map(note => {
        const reversed = [note[0], normal.beats - note[1] - note[2], note[2], note[3], note[4]];
        if (note[5]) reversed.push(note[5]);
        return reversed;
      }).sort((a, b) => a[1] - b[1] || a[0] - b[0]);

      expect(panic.bpm).toBeCloseTo(normal.bpm * _PANIC_SPEED);
      expect(panic.duration).toBeLessThan(normal.duration);
      expect(panic.notes).toEqual(expected);
    }
  });

  it('pressure variants keep note order and run 10% faster', () => {
    for (const [key, normal] of Object.entries(_LOCATION_MELODIES)) {
      const pressure=_LOCATION_PRESSURE_MELODIES[key];
      expect(pressure.notes).toEqual(normal.notes);
      expect(pressure.bpm).toBeCloseTo(normal.bpm*_PRESSURE_SPEED);
      expect(pressure.duration).toBeLessThan(normal.duration);
    }
  });

  it('exposes a faster panic variant through the location catalog', () => {
    const calm = getLocationMelody('hall', 'calm');
    const panic = getLocationMelody('hall', 'panic');
    expect(panic.bpm).toBeGreaterThan(calm.bpm);
    expect(panic.eighth).toBeLessThan(calm.eighth);
    expect(panic.duration).toBeLessThan(calm.duration);
  });

  it('retains the original tritone cuts in the classic mix', () => {
    for (const [key, normal] of Object.entries(_LOCATION_MELODIES)) {
      const panic = _LOCATION_PANIC_MELODIES[key];
      const imminent = _LOCATION_IMMINENT_MELODIES[key];
      expect(imminent.bpm).toBeCloseTo(normal.bpm * _IMMINENT_SPEED);
      expect(imminent.bpm).toBeGreaterThan(panic.bpm);
      expect(imminent.duration).toBeLessThan(panic.duration);
      expect(imminent.notes.length).toBeGreaterThan(panic.notes.length);
      expect(imminent.notes.some(note => note[2] === 0.18 && note[4] === 'sawtooth')).toBe(true);
    }
  });

  it('keeps the hall offbeat doubles and rests without shifting the loop', () => {
    const panic = getLocationMelody('hall', 'panic');
    const end = getLocationMelody('hall', 'imminent');
    expect(panic.duration).toBe(_LOCATION_PANIC_MELODIES.hall.duration);
    expect(end.duration).toBe(_LOCATION_IMMINENT_MELODIES.hall.duration);
    for (let beat = 0; beat < end.beats; beat += 8) {
      expect(panic.notes.some(n => n[1] === beat + 6.875)).toBe(true);
      expect(end.notes.some(n => n[1] === beat)).toBe(true);
      expect(end.notes.every(n => n[1] >= beat + 8 || n[1] + n[2] <= beat + 7.25)).toBe(true);
    }
  });

  it('scores all three pressure stages per room without changing the clock or the classic mix', () => {
    gameOptions.set('music', 'classic');
    try {
      for (const [mode, catalog] of Object.entries({
        pressure: _LOCATION_PRESSURE_MELODIES,
        panic: _LOCATION_PANIC_MELODIES,
        imminent: _LOCATION_IMMINENT_MELODIES,
      })) {
        for (const [key, classic] of Object.entries(catalog)) {
          const theme = getLocationMelody(key, mode);
          expect(theme.duration).toBe(classic.duration);
          expect(theme.beats).toBe(classic.beats);
          expect(theme.notes).not.toEqual(classic.notes);
          expect(getLocationMelody(key, mode)).toBe(theme);
          expect(theme.notes.every(([freq, beat, duration, volume], i, notes) =>
            freq > 0 && volume > 0 && volume < 0.1 && beat >= 0 && duration > 0 &&
            beat + duration <= theme.beats && (!i || notes[i-1][1] <= beat))).toBe(true);
          if (key === 'country') {
            expect(new Set(theme.notes.map(n => n[5] || 1))).toEqual(new Set([1, 2, 3, 4, 5]));
          }
          gameOptions.set('qa', '1');
          expect(getLocationMelody(key, mode)).toBe(classic);
          gameOptions.delete('qa');
        }
      }
    } finally {
      gameOptions.delete('qa');
      gameOptions.delete('music');
    }
  });

  it('increases the rate of audible attacks at each step, even with locked country layers', () => {
    for (const { key } of locationThemes) {
      for (let layer = 1; layer <= (key === 'country' ? 5 : 1); layer++) {
        let rate = 0;
        for (const mode of ['calm', 'pressure', 'panic', 'imminent']) {
          const theme = getLocationMelody(key, mode);
          const active = theme.notes.filter(n => (n[5] || 1) <= layer);
          const next = new Set(active.map(n => n[1].toFixed(4))).size / theme.duration;
          expect(next, key + ' ' + mode + ' layer ' + layer).toBeGreaterThan(rate);
          rate = next;
        }
      }
    }
  });

  it('leaves a breath before the last-tier downbeats, including the six-eighth waltz', () => {
    for (const { key } of locationThemes) {
      const { notes, beats } = getLocationMelody(key, 'imminent');
      const bar = key === 'bathroom' ? 6 : 8;
      for (let beat = 0; beat < beats; beat += bar) {
        expect(notes.some(n => n[1] === beat && !n[5])).toBe(true);
        expect(notes.every(n => n[1] >= beat + bar || n[1] + n[2] <= beat + bar - 0.5)).toBe(true);
      }
    }
  });

  it('panic notes keep the scheduler tuple contract', () => {
    const notes = getLocationMelody('hall', 'panic').notes;
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      expect(note).toHaveLength(5);
      expect(typeof note[0]).toBe('number'); // freq
      expect(typeof note[1]).toBe('number'); // beat offset
      expect(typeof note[2]).toBe('number'); // duration
      expect(typeof note[3]).toBe('number'); // volume
      expect(typeof note[4]).toBe('string'); // oscillator type
    }
  });

  it('country is the layered original psychedelic theme', () => {
    const theme = _LOCATION_MELODIES.country;
    expect(theme.title).toBe('Кислота в сметане');
    expect(theme.bpm).toBe(LOCATION_RULES.country.bpm);
    expect(new Set(theme.notes.map(note => note[5] || 1))).toEqual(new Set([1, 2, 3, 4, 5]));
  });

});

// ---------------------------------------------------------------------------
describe('location-aware soundtrack selection', () => {
  it('startMelody selects the current location theme', () => {
    currentLocation = locationThemes.find(theme => theme.key === 'bathroom');
    startMelody();
    expect(_musicChannel.theme.key).toBe('bathroom');
    expect(_musicChannel.mode).toBe('calm');
  });

  it('the pressure API selects the matching reversed theme', () => {
    setTestGameState('playing');
    currentLocation = locationThemes.find(theme => theme.key === 'basement');
    setMusicPressureStage(2);
    expect(_musicChannel.theme.key).toBe('basement');
    expect(_musicChannel.mode).toBe('panic');
    expect(_musicChannel.theme).toBe(getLocationMelody('basement', 'panic'));
  });

  it('selects the fractured imminent theme for the final pressure stage', () => {
    setTestGameState('playing');
    currentLocation = locationThemes.find(theme => theme.key === 'kitchen');
    setMusicPressureStage(3);
    expect(_musicChannel.theme.key).toBe('kitchen');
    expect(_musicChannel.mode).toBe('imminent');
    expect(_musicChannel.theme).toBe(getLocationMelody('kitchen', 'imminent'));
  });

  it('syncLocationMelody switches themes when a new location starts', () => {
    setTestGameState('playing');
    currentLocation = locationThemes.find(theme => theme.key === 'hall');
    startMelody();
    const hallStart = _musicChannel.startTime;

    currentLocation = locationThemes.find(theme => theme.key === 'kitchen');
    _ac.currentTime = hallStart + 1;
    syncLocationMelody();

    expect(_musicChannel.theme.key).toBe('kitchen');
    expect(_musicChannel.startTime).toBe(hallStart + 1);
  });

  it('syncLocationMelody keeps playing within the same location act', () => {
    setTestGameState('playing');
    currentLocation = locationThemes.find(theme => theme.key === 'country');
    startMelody();
    const channel = _musicChannel;

    _ac.currentTime = channel.startTime + 1;
    syncLocationMelody();

    expect(_musicChannel).toBe(channel);
  });
});

// ---------------------------------------------------------------------------
describe('audio pause / resume', () => {
  it('fades, suspends and resumes the same melody clock', () => {
    vi.useFakeTimers();
    setTestGameState('playing');
    startMelody();
    const channel = _musicChannel;
    const startTime = channel.startTime;
    const master = channel.master;
    const audioMaster = _audioMaster;

    pauseAudio();

    expect(_audioPaused).toBe(true);
    expect(_musicTimer).toBeNull();
    expect(audioMaster.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.001, 0.04);

    vi.advanceTimersByTime(50);
    expect(_ac.state).toBe('suspended');

    resumeAudio();

    expect(_audioPaused).toBe(false);
    expect(_ac.state).toBe('running');
    expect(_musicChannel).toBe(channel);
    expect(_musicChannel.startTime).toBe(startTime);
    expect(_musicChannel.master).toBe(master);
    expect(_musicTimer).not.toBeNull();
    stopMelody();
  });

  it('restores the correct panic theme after pause', () => {
    vi.useFakeTimers();
    setTestGameState('playing');
    player.urge = 80;
    setMusicPressureStage(2);
    const channel = _musicChannel;
    const panicStart = channel.startTime;

    pauseAudio();
    vi.advanceTimersByTime(50);
    resumeAudio();

    expect(_musicChannel).toBe(channel);
    expect(_musicChannel.mode).toBe('panic');
    expect(_musicChannel.startTime).toBe(panicStart);
    expect(_musicTimer).not.toBeNull();
    stopMelody();
  });
});

// ---------------------------------------------------------------------------
describe('unified pressure channel', () => {
  it('switches to panic once and stops through the shared lifecycle', () => {
    setTestGameState('playing');
    setMusicPressureStage(2);
    const channel = _musicChannel;

    setMusicPressureStage(2);
    expect(_musicChannel).toBe(channel);
    expect(_musicChannel.mode).toBe('panic');

    stopMelody();
    expect(_musicChannel).toBeNull();
    expect(_musicTimer).toBeNull();
    expect(channel.nodes).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('panic melody triggered by player urge threshold', () => {
  beforeEach(() => {
    setTestGameState('playing');
    difficulty = 'normal';
    obstacles.length = 0;
    owner.active = false;
    // Стартуем обычную мелодию как в реальной игре
    startMelody();
  });

  it('normal melody plays when urge < 75%', () => {
    player.urge = 70; // ниже порога
    player.update();
    expect(_musicChannel.mode).toBe('calm');
  });

  it('pressure melody starts when urge crosses 75%', () => {
    player.urge = 76; // выше порога
    player.update();
    expect(_musicChannel.mode).toBe('pressure');
    expect(urgencyFeedbackStage).toBe(1);
  });

  it('reverse panic starts at the critical 85% tier and stays idempotent', () => {
    player.urge = 88;
    player.update();
    const channel = _musicChannel;
    const firstPanicStart = channel.startTime;
    expect(channel.mode).toBe('panic');
    expect(urgencyFeedbackStage).toBe(2);
    player.update(); // второй кадр
    player.update(); // третий кадр
    expect(_musicChannel).toBe(channel);
    expect(_musicChannel.startTime).toBe(firstPanicStart);
  });

  it('fractured imminent music starts above 95%', () => {
    player.urge = 96;
    player.update();
    const channel = _musicChannel;
    expect(channel.mode).toBe('imminent');
    expect(channel.theme).toBe(getLocationMelody('hall', 'imminent'));
    expect(urgencyFeedbackStage).toBe(3);
    player.update();
    expect(_musicChannel).toBe(channel);
  });

  it('normal melody resumes when urge drops below 75% (e.g. after pill)', () => {
    // Сначала входим в панику
    player.urge = 88;
    player.update();
    expect(_musicChannel.mode).toBe('panic');

    applyBonus('pill');
    player.update();

    expect(_musicChannel.mode).toBe('calm');
  });

  it('panic melody stops on accident (urge >= 100)', () => {
    player.urge = 88;
    player.update(); // входим в панику
    expect(_musicChannel.mode).toBe('panic');

    // Форсируем аварию
    player.urge = 100;
    player.update();

    expect(_musicChannel).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('toggleMute restores correct melody', () => {
  it('unmuting in panic state restores panic melody', () => {
    setTestGameState('playing');
    player.urge = 90; // critical/reverse panic
    urgencyFeedbackStage = 2;
    _musicPressureStage = 2;
    muted = true;
    stopMelody();

    toggleMute(); // unmute
    expect(muted).toBe(false);
    expect(_musicChannel.mode).toBe('panic');
    stopMelody();
  });

  it('unmuting in normal state restores normal melody', () => {
    setTestGameState('playing');
    player.urge = 30; // не паника
    muted = true;
    stopMelody();

    toggleMute(); // unmute
    expect(muted).toBe(false);
    expect(_musicChannel.mode).toBe('calm');
    stopMelody();
  });

  it('muting preserves the active melody clock behind the master gain', () => {
    setTestGameState('playing');
    startMelody();
    const channel = _musicChannel;
    const startTime = channel.startTime;
    muted = false;
    toggleMute(); // mute
    expect(muted).toBe(true);
    expect(_musicChannel).toBe(channel);
    expect(_musicChannel.startTime).toBe(startTime);
    expect(_musicChannel.mode).toBe('calm');
  });
});

describe('phase-aware scheduler and cleanup', () => {
  it('preserves musical beat position when entering pressure', () => {
    setTestGameState('playing');
    startMelody();
    _ac.currentTime=1.25;
    const oldChannel = _musicChannel;
    const oldBeat=((_ac.currentTime-oldChannel.startTime)/oldChannel.theme.eighth)%oldChannel.theme.beats;
    setMusicPressureStage(1);
    const newChannel = _musicChannel;
    const newBeat=((_ac.currentTime-newChannel.startTime)/newChannel.theme.eighth)%newChannel.theme.beats;
    expect(newChannel.mode).toBe('pressure');
    expect(newBeat).toBeCloseTo(oldBeat,5);
  });

  it('removes and disconnects a finished note node', () => {
    startMelody();
    const pair=_musicChannel.nodes[0];
    const count=_musicChannel.nodes.length;
    pair[0].onended();
    expect(_musicChannel.nodes.length).toBe(count-1);
    expect(pair[0].disconnect).toHaveBeenCalled();
    expect(pair[1].disconnect).toHaveBeenCalled();
  });
});
