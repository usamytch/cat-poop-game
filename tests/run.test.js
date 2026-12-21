// ==========================================
// run.test.js — finite campaign, endless, reports and habits
// ==========================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadGame, resetGameState } from './setup.js';

beforeAll(() => {
  loadGame();
});

beforeEach(() => {
  resetGameState();
  runProfile = _defaultRunProfile();
  runMode = 'campaign';
  gameMode = 'normal';
  difficulty = 'normal';
  setTestGameState('playing');
  globalSeed = 123456;
  simulationTimeMs = 120000;
  runActMetrics.startTimeMs = 0;
  player.urge = 20;
});

describe('campaign completion', () => {
  it('turns level 25 into a real victory and does not generate level 26', () => {
    level = 25;

    completeScoredLevel();

    expect(gameState).toBe('win');
    expect(level).toBe(25);
    expect(runProfile.unlocks.endless).toBe(true);
    expect(getRunRecord('campaign', 'normal').wins).toBe(1);
    expect(runActReports).toHaveLength(1);
  });

  it('unlocks only cosmetic progression, not permanent balance bonuses', () => {
    level = 25;
    completeScoredLevel();

    expect(runProfile.cosmetics.pawStyles).toContain('spark');
    expect(runProfile.cosmetics.hudFrames).toContain('gold');
    expect(runProfile).not.toHaveProperty('speedBonus');
    expect(runProfile).not.toHaveProperty('urgeBonus');
  });
});

describe('act intermission', () => {
  it('shows a report and three deterministic habit choices after level 5', () => {
    level = 5;
    runActMetrics.shots = 8;
    runActMetrics.hits = 6;
    runActMetrics.riskyBonuses = 2;

    completeScoredLevel();

    expect(gameState).toBe('actComplete');
    expect(pendingNextLevel).toBe(6);
    expect(currentActReport.actNumber).toBe(1);
    expect(currentActReport.accuracy).toBe(75);
    expect(currentHabitChoices).toHaveLength(3);
  });

  it('continues to level 6 after choosing one habit', () => {
    level = 5;
    completeScoredLevel();
    const chosenKey = currentHabitChoices[1].key;
    overlayParticles.push({ alpha: 1 });
    pawTrails.push({ alpha: 1 });

    chooseActHabit(1);

    expect(gameState).toBe('playing');
    expect(level).toBe(6);
    expect(selectedHabitKeys).toEqual([chosenKey]);
    expect(overlayParticles).toHaveLength(0);
    expect(pawTrails).toHaveLength(0);
  });

  it('uses the last habit at 150 and continues at 156 with one cycle of reports', () => {
    runMode = 'endless';
    for (let act = 1; act <= 31; act++) {
      level = act * ACT.length;
      completeScoredLevel();
      expect(currentActReport.actNumber).toBe(act);
      if (act === 30) expect(currentHabitChoices).toHaveLength(1);
      if (act === 31) expect(currentHabitChoices).toHaveLength(0);
      expect(chooseActHabit(0)).toBe(true);
      expect(level).toBe(act * ACT.length + 1);
    }
    expect(selectedHabitKeys).toHaveLength(30);
    expect(RUN_HABITS.every(habit => getHabitLevel(habit.key) === 5)).toBe(true);
    expect(runActReports.map(r => r.actNumber)).toEqual([27, 28, 29, 30, 31]);
  });

  it('offers the same habits for the same run seed and act', () => {
    level = 5;
    completeScoredLevel();
    const first = currentHabitChoices.map(habit => habit.key);

    resetRunProgress();
    setTestGameState('playing');
    level = 5;
    globalSeed = 123456;
    runActMetrics.startTimeMs = 0;
    completeScoredLevel();
    const second = currentHabitChoices.map(habit => habit.key);

    expect(second).toEqual(first);
  });
});

describe('endless', () => {
  it('continues beyond level 25 instead of entering win', () => {
    runMode = 'endless';
    level = 25;

    completeScoredLevel();

    expect(gameState).toBe('actComplete');
    expect(pendingNextLevel).toBe(26);
  });

  it('unlocks first-cycle cosmetics and achievements without ending the run', () => {
    runMode = 'endless';
    level = 25;

    completeScoredLevel();

    expect(gameState).toBe('actComplete');
    expect(runProfile.cosmetics.pawStyles).toContain('spark');
    expect(runProfile.cosmetics.hudFrames).toContain('gold');
    expect(runProfile.unlocks.achievements).toContain('campaign_win');
    expect(getRunRecord('campaign', 'normal').wins).toBe(0);
  });
});

describe('separate records', () => {
  it('does not mix formats or difficulties', () => {
    stats.update(50, 4);
    difficulty = 'chaos';
    stats.update(80, 6);
    runMode = 'endless';
    stats.update(120, 12);

    expect(getRunRecord('campaign', 'normal').highScore).toBe(50);
    expect(getRunRecord('campaign', 'chaos').highScore).toBe(80);
    expect(getRunRecord('endless', 'chaos').highScore).toBe(120);
    expect(getRunRecord('endless', 'normal').highScore).toBe(0);
  });

  it('persists a versioned profile', () => {
    stats.update(42, 3);
    const stored = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));

    expect(stored.version).toBe(RUN_SAVE_VERSION);
    expect(stored.records.campaign.normal.highScore).toBe(42);
  });
});

describe('two-sided habits', () => {
  it('swift paws changes both speed and urgency', () => {
    selectedHabitKeys = ['swift_paws'];
    expect(getRunPlayerSpeedScale(0.2)).toBeCloseTo(1.10);
    expect(getRunUrgeRateScale()).toBeCloseTo(1.10);
  });

  it('long combo extends the window but weakens hit relief', () => {
    selectedHabitKeys = ['long_combo'];
    expect(getRunComboWindowTicks()).toBe(240);
    expect(getRunHitReliefScale()).toBeCloseTo(0.75);
  });

  it('stacks explicit diminishing tiers when the same habit levels up', () => {
    selectedHabitKeys = ['swift_paws', 'swift_paws'];

    expect(getHabitLevel('swift_paws')).toBe(2);
    expect(getRunPlayerSpeedScale(0.2)).toBeCloseTo(1.10 * 1.07);
    expect(getRunUrgeRateScale()).toBeCloseTo(1.10 * 1.07);
    expect(getSelectedHabits()).toEqual([
      expect.objectContaining({ key:'swift_paws', level:2 }),
    ]);
  });

  it('raises an already selected habit to the next level', () => {
    selectedHabitKeys = ['swift_paws'];
    currentHabitChoices = [RUN_HABITS.find(habit => habit.key === 'swift_paws')];
    pendingNextLevel = 11;
    setTestGameState('actComplete');

    expect(chooseActHabit(0)).toBe(true);
    expect(getHabitLevel('swift_paws')).toBe(2);
    expect(level).toBe(11);
  });

  it('keeps every level-V build inside its authored late-game bounds', () => {
    const selectFive = key => {
      selectedHabitKeys = Array.from({ length:RUN.maxHabitLevel }, () => key);
    };

    selectFive('swift_paws');
    expect(getRunPlayerSpeedScale(0.2)).toBeLessThan(1.30);
    expect(getRunUrgeRateScale()).toBeLessThan(1.30);

    selectFive('iron_gut');
    expect(getRunUrgeRateScale()).toBeGreaterThan(0.75);
    expect(getRunPlayerSpeedScale(0.2)).toBeGreaterThan(0.80);

    selectFive('long_combo');
    expect(getRunComboWindowTicks()).toBeLessThanOrEqual(350);
    expect(getRunHitReliefScale()).toBeGreaterThan(0.55);

    selectFive('bonus_nose');
    expect(getRunBonusDurationScale()).toBeLessThan(1.80);
    expect(getRunOwnerSpeedScale()).toBeLessThan(1.20);

    selectFive('panic_dash');
    expect(getRunPlayerSpeedScale(0.8)).toBeLessThan(1.60);
    expect(getRunPoopTime(120)).toBeLessThan(195);

    selectFive('rapid_fire');
    expect(getRunShootCooldown(60)).toBeGreaterThanOrEqual(35);
    expect(getRunHeardDurationScale()).toBeLessThan(1.80);
  });

  it('keeps offering a late upgrade after the old four-choice ceiling', () => {
    selectedHabitKeys = [];
    for (const habit of RUN_HABITS) {
      const levels = habit.key === 'swift_paws' ? 4 : RUN.maxHabitLevel;
      for (let tier = 0; tier < levels; tier++) selectedHabitKeys.push(habit.key);
    }

    expect(selectedHabitKeys.length).toBeGreaterThan(4);
    expect(_habitChoicesForAct(29).map(habit => habit.key)).toEqual(['swift_paws']);
  });

  it('finishes the tier tree only after all 30 upgrades', () => {
    selectedHabitKeys = RUN_HABITS.flatMap(habit =>
      Array.from({ length:RUN.maxHabitLevel }, () => habit.key)
    );

    expect(selectedHabitKeys).toHaveLength(30);
    expect(_habitChoicesForAct(30)).toEqual([]);
  });
});
