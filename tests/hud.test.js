// ==========================================
// hud.test.js — unified bottom HUD contracts
// ==========================================

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { loadGame, resetGameState, ctxMock } from './setup.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

beforeAll(() => {
  loadGame();
  const arcade = readFileSync(join(ROOT, 'js/renderer-arcade.js'), 'utf8');
  vm.runInThisContext(arcade, { filename: 'js/renderer-arcade.js' });
  vi.spyOn(globalThis, '_arcadeText');
  const code = readFileSync(join(ROOT, 'js/renderer-hud.js'), 'utf8');
  vm.runInThisContext(code, { filename: 'js/renderer-hud.js' });
});

beforeEach(() => {
  resetGameState();
  gameMode = 'normal';
  difficulty = 'normal';
  runMode = 'campaign';
  setTestGameState('playing');
  resetRunProgress();
  currentLocation = locationThemes[0];
  currentLevelProgression = getLevelProgression(1);
  globalThis._now = 0;
  _arcadeText.mockClear();
  ctxMock.fillText.mockClear();
  ctxMock.fillText.mockImplementation(() => {});
  ctxMock.setLineDash.mockClear();
});

function drawnLabels() {
  return [...ctxMock.fillText.mock.calls, ..._arcadeText.mock.calls].map(call => String(call[0]));
}

describe('unified bottom HUD', () => {
  it('shows lives, context, score, mode and the separate ХОЧЕТСЯ scale', () => {
    drawUI();
    const labels = drawnLabels();

    expect(labels).toContain('×3');
    expect(labels).toContain('🛋️ Зал · 1/5 · Уровень 1/25');
    expect(labels).toContain('СЧЁТ  0');
    expect(labels).toContain('😼 Променад до лотка');
    expect(labels).toContain('💩 ХОЧЕТСЯ');
    expect(labels).toContain('0%');
  });

  it('announces the CHAOS+ rate without changing the displayed urge', () => {
    player.urge = 47;
    chaosSurge = { tick: -72, pill: {} };
    drawUI();
    expect(drawnLabels()).toContain('Рост ×2 через 1,2 с');
    expect(drawnLabels()).toContain('БЕРИ 💊');
    expect(drawnLabels()).toContain('47%');
    chaosSurge.tick = 0;
    drawUI();
    expect(drawnLabels()).toContain('Рост ×2 ещё 3,0 с');
  });

  it('does not render record or mute indicators in the gameplay HUD', () => {
    drawUI();
    const labels = drawnLabels().join(' | ');

    expect(labels).not.toContain('Рекорд');
    expect(labels).not.toContain('Endless');
    expect(labels).not.toContain('🔊');
    expect(labels).not.toContain('🔇');
  });

  it('renders the matching icon and full Уровень label for every location', () => {
    for (const theme of locationThemes) {
      currentLocation = theme;
      ctxMock.fillText.mockClear();
      drawUI();
      expect(drawnLabels()).toContain(`${theme.icon} ${theme.name} · 1/5 · Уровень 1/25`);
    }
  });

  it('restores the exact HUD fonts after another canvas layer changes ctx.font', () => {
    const fonts = new Map();
    ctxMock.fillText.mockImplementation(label => {
      fonts.set(String(label), ctxMock.font);
    });

    // Reproduces the old cache divergence caused by ctx.save()/restore(): the
    // helper remembers 15px while the actual canvas returns to a smaller font.
    setFont('bold 15px Verdana, Arial, sans-serif');
    ctxMock.font = '11px monospace';
    currentLocation = locationThemes.find(theme => theme.key === 'basement');
    drawUI();

    expect(fonts.get('×3')).toBe('bold 15px Verdana, Arial, sans-serif');
    expect(fonts.get('🕸️ Подвал · 1/5 · Уровень 1/25')).toBe('bold 15px Verdana, Arial, sans-serif');
    expect(fonts.get('💩 ХОЧЕТСЯ')).toBe('bold 14px Verdana, Arial, sans-serif');
    expect(fonts.get('0%')).toBe('bold 14px Verdana, Arial, sans-serif');
  });

  it('uses Verdana for labels and keeps the arcade lettering for titles and actions', () => {
    const fonts = new Map();
    ctxMock.fillText.mockImplementation(label => fonts.set(label, ctxMock.font));
    setTestGameState('start');
    drawStartScreen();
    expect(fonts.get(DIFF.normal.label)).toBe('bold 21px Verdana, Arial, sans-serif');
    expect(fonts.get('Хозяин со 2 уровня')).toBe('16px Verdana, Arial, sans-serif');
    expect(fonts.has('CAT POOP GAME')).toBe(false);
    expect(fonts.has('ИГРАТЬ')).toBe(false);
    expect(_arcadeText.mock.calls.map(([text]) => text)).toEqual(expect.arrayContaining(['CAT POOP GAME', 'ИГРАТЬ']));
    setTestGameState('paused');
    drawOverlay();
    expect(fonts.get('Enter / Esc / P — продолжить')).toBe('20px Verdana, Arial, sans-serif');
  });

  it('renders all active effects as stable chips', () => {
    speedBoostTimer = 300;
    yarnFreezeTimer = 180;
    catnipTimer = 120;

    drawUI();
    const labels = drawnLabels();

    expect(labels).toContain('🐟 5с');
    expect(labels).toContain('🧶 3с');
    expect(labels).toContain('🌿 2с');
  });

  it('reserves separate touch HUD space for a long level, score and three effects', () => {
    const source = readFileSync(join(ROOT, 'js/renderer-hud.js'), 'utf8');
    const drawMobileUI = vm.runInThisContext('(() => { const IS_MOBILE = true;\n' + source + '\nreturn drawUI; })()');
    currentLocation = locationThemes.find(theme => theme.key === 'bathroom');
    runMode = 'endless';
    level = 150;
    score = 1234567;
    speedBoostTimer = yarnFreezeTimer = catnipTimer = 300;
    ctxMock.roundRect.mockClear();
    drawMobileUI();
    const labels = ctxMock.fillText.mock.calls;
    expect(labels.find(([text]) => text.includes('ХОЧЕТСЯ'))[1]).toBe(32);
    expect(labels.find(([text]) => text === '0%')[1]).toBe(1168);
    const room = labels.find(([text]) => text.includes('Ванная'));
    const points = labels.find(([text]) => text.includes('СЧЁТ'));
    const chips = ctxMock.roundRect.mock.calls.filter(([, , w, h]) => w === 64 && h === 24);
    expect(chips).toHaveLength(6);
    expect(points[1] - points[3] / 2 - (room[1] + room[3])).toBeGreaterThanOrEqual(16);
    expect(chips[0][0] - (points[1] + points[3] / 2)).toBeGreaterThanOrEqual(16);
    expect(chips[2][0] - chips[0][0] - chips[0][2]).toBeGreaterThanOrEqual(14);
  });

  it('leaves room for the full panic stroke below three timers and beside the percentage', () => {
    player.urge = 99;
    speedBoostTimer = yarnFreezeTimer = catnipTimer = 600;
    ctxMock.roundRect.mockClear();
    drawUI();

    const rects = ctxMock.roundRect.mock.calls;
    const chips = rects.filter(([, , w, h]) => w === 64 && h === 24);
    const [x, y, width] = rects.at(-1);
    const [, percentX, , percentWidth] = ctxMock.fillText.mock.calls.find(([text]) => text === '99%');
    const [, labelX, , labelWidth] = ctxMock.fillText.mock.calls.find(([text]) => text.includes('ХОЧЕТСЯ'));
    const chipBottom = chips[0][1] + chips[0][3] + 0.75;
    expect(y - 1.5 - chipBottom).toBeGreaterThanOrEqual(12);
    expect(x - 1.5 - (labelX + labelWidth)).toBeGreaterThanOrEqual(16);
    expect(percentX - percentWidth - (x + width + 1.5)).toBeGreaterThanOrEqual(16);
  });

  it('keeps the same label contract in panic and only changes its icon/color', () => {
    player.urge = 80;

    drawUI();
    const labels = drawnLabels();

    expect(labels).toContain('😱 ХОЧЕТСЯ');
    expect(labels).toContain('80%');
  });

  it('uses tutorial context without lives or scored-run text', () => {
    tutorialState.active = true;
    tutorialState.stage = 0;

    drawUI();
    const labels = drawnLabels();

    expect(labels).toContain('🎓 1/3 · Добеги и дотерпи');
    expect(labels).toContain('🎓 ОБУЧЕНИЕ');
    expect(labels).not.toContain('×3');
    expect(labels.some(label => label.startsWith('СЧЁТ'))).toBe(false);
  });
});

describe('run overlays', () => {
  it('keeps the room label clear of the cat and its active bonus icons', () => {
    speedBoostTimer = 300;
    for (const status of ['streetHidden', 'kitchenBlockedPulse']) {
      locationRuleState[status] = 1;
      player.y = 10;
      expect(playerLabelBounds().y).toBeGreaterThanOrEqual(player.y + player.size + 48);
      player.y = 320;
      const { y, height } = playerLabelBounds();
      expect(y + height).toBeLessThanOrEqual(player.y - 48);
      locationRuleState[status] = 0;
    }
  });

  it('moves a wide pickup label clear of the kitchen warning', () => {
    player.x = player.y = 10;
    speedBoostTimer = 300;
    locationRuleState.kitchenBlockedPulse = 10;
    comboPopups.push({ x:10, y:150, text:'💊 -50% срочности!', timer:80 });
    ctxMock.measureText.mockReturnValueOnce({ width:240 });
    drawComboPopups();
    const { x, width } = playerLabelBounds();
    const [, center] = ctxMock.fillText.mock.calls[0];
    expect(center - 120 - (x + width)).toBeGreaterThanOrEqual(16);
  });

  it('keeps world labels out of the overlay text', () => {
    ctxMock.translate.mockClear();
    drawLitterBox();
    expect(ctxMock.translate).toHaveBeenCalledTimes(2);
    expect(drawnLabels()).toEqual([]);
    ctxMock.fillText.mockClear();
    setTestGameState('caught');
    locationRuleState.kitchenBlockedPulse = 10;
    drawLitterBox();
    drawLocationRuleBanner();
    expect(drawnLabels()).toEqual([]);
  });

  it('replaces the two prints with a lock until the tutorial combo and clears them on arrival', () => {
    tutorialState.active = true;
    tutorialState.stage = 1;
    tutorialState.comboDone = false;
    ctxMock.translate.mockClear();
    ctxMock.arc.mockClear();
    drawLitterBox();
    expect(ctxMock.arc).toHaveBeenCalled();
    expect(ctxMock.translate).not.toHaveBeenCalled();
    tutorialState.comboDone = true;
    drawLitterBox();
    expect(ctxMock.translate).toHaveBeenCalledTimes(2);
    isPooping = true;
    drawLitterBox();
    expect(ctxMock.translate).toHaveBeenCalledTimes(2);
    expect(drawnLabels()).toEqual([]);
  });

  it('renders all five act metrics and three habit choices', () => {
    setTestGameState('actComplete');
    currentActReport = {
      actNumber: 1, seconds: 142, avgUrge: 38, accuracy: 75,
      hits: 6, shots: 8, livesLost: 1, riskyBonuses: 2, rank: 'A',
    };
    currentHabitChoices = RUN_HABITS.slice(0, 3);

    drawOverlay();
    const labels = drawnLabels();

    expect(labels).toContain('АКТ 1 ПРОЙДЕН · РАНГ A');
    expect(labels).toContain('142 сек');
    expect(labels).toContain('38% в среднем');
    expect(labels).toContain('75% · 6/8');
    expect(labels).toContain('Потеряно 1');
    expect(labels).toContain('Бонусов 2');
    expect(labels).toContain('1 — ВЫБРАТЬ');
    expect(labels).toContain('2 — ВЫБРАТЬ');
    expect(labels).toContain('3 — ВЫБРАТЬ');
    expect(labels).toContain('УРОВЕНЬ I / V');
    expect(labels).toContain('◀ ▶ — выбрать  ·  Enter — подтвердить  ·  1 / 2 / 3 — сразу');
  });

  it('does not present neutral grade points as shot accuracy', () => {
    setTestGameState('actComplete');
    currentActReport = _buildActReport(31);
    drawOverlay();
    expect(drawnLabels()).toContain('Без выстрелов');
    expect(drawnLabels()).not.toContain('50% · 0/0');
  });

  it('centers the final late-game upgrade and shows its real next tier', () => {
    setTestGameState('actComplete');
    currentActReport = {
      actNumber: 29, seconds: 142, avgUrge: 38, accuracy: 75,
      hits: 6, shots: 8, livesLost: 1, riskyBonuses: 2, rank: 'A',
    };
    selectedHabitKeys = RUN_HABITS.flatMap(habit => {
      const levels = habit.key === 'swift_paws' ? 4 : RUN.maxHabitLevel;
      return Array.from({ length:levels }, () => habit.key);
    });
    currentHabitChoices = _habitChoicesForAct(29);

    drawOverlay();
    const labels = drawnLabels();
    const targets = getActHabitCardTargets(currentHabitChoices.length);

    expect(currentHabitChoices.map(habit => habit.key)).toEqual(['swift_paws']);
    expect(labels).toContain('УРОВЕНЬ V / V');
    expect(labels).toContain('Enter или 1 — подтвердить');
    expect(labels).not.toContain('Все четыре привычки уже выбраны');
    expect(targets[0].x + targets[0].w / 2).toBe(WORLD.width / 2);
  });

  it('renders a finite campaign victory summary', () => {
    setTestGameState('win');
    level = 25;
    score = 321;
    simulationTimeMs = 245000;
    currentActReport = { rank: 'S' };
    runActReports = [{ rank:'A' }, { rank:'S' }, { rank:'B' }, { rank:'A' }, { rank:'S' }];

    drawOverlay();
    const labels = drawnLabels();

    expect(labels).toContain('ЗАБЕГ ЗАВЕРШЁН!');
    expect(labels).toContain('🎁 НАГРАДЫ ПЕРВОГО КРУГА ОТКРЫТЫ');
    expect(labels).toContain('Ранги актов: A  ·  S  ·  B  ·  A  ·  S');
    expect(labels).toContain('ПОВТОРИТЬ');
    expect(labels).toContain('В МЕНЮ');
    expect(labels).not.toContain('⇩ ЭКСПОРТ JSON');
  });

  it('renders explicit clickable actions on pause, life-loss and failure screens', () => {
    setTestGameState('paused');
    drawOverlay();
    expect(drawnLabels()).toContain('▶ ПРОДОЛЖИТЬ');

    ctxMock.fillText.mockClear();
    _arcadeText.mockClear();
    setTestGameState('lifeLost');
    lifeLostReason = 'caught';
    lifeLostTimer = 120;
    drawOverlay();
    expect(drawnLabels()).toContain('▶ ПРОДОЛЖИТЬ');

    ctxMock.fillText.mockClear();
    setTestGameState('caught');
    drawOverlay();
    expect(drawnLabels()).toContain('ПОВТОРИТЬ');
    expect(drawnLabels()).toContain('В МЕНЮ');
    expect(drawnLabels()).not.toContain('⇩ ЭКСПОРТ JSON');
  });

  it.each(['accident', 'caught'])('shows level and cause-specific advice only once after %s', outcome => {
    runMode = 'endless';
    level = 25;
    lifeLostReason = outcome;
    setTestGameState(outcome);
    drawOverlay();
    const labels = drawnLabels();
    expect(labels.filter(text => text.includes('Уровень'))).toHaveLength(1);
    expect(labels.filter(text => text === getRunFailureTip())).toHaveLength(1);
    expect(labels.join(' ')).toContain('Уровень 25');
  });

  it('keeps all terminal actions separated by at least 16px', () => {
    expect(SCREEN_UI_LAYOUT.menu.x -
      (SCREEN_UI_LAYOUT.replay.x + SCREEN_UI_LAYOUT.replay.w)).toBeGreaterThanOrEqual(16);
  });

  it('keeps resume and tutorial exit as separate buttons with a 16px gap', () => {
    setTestGameState('paused');
    tutorialState.active = true;
    drawOverlay();
    const labels = drawnLabels();

    expect(labels).toContain('▶ ПРОДОЛЖИТЬ');
    expect(labels).toContain('В МЕНЮ');
    expect(SCREEN_UI_LAYOUT.pauseExitTutorial.y -
      (SCREEN_UI_LAYOUT.pauseResume.y + SCREEN_UI_LAYOUT.pauseResume.h)).toBeGreaterThanOrEqual(16);
  });
});

describe('start screen', () => {
  it('keeps the Play label stationary throughout the pulse', () => {
    setTestGameState('start');
    ctxMock.scale.mockClear();
    for (const time of [0, Math.PI / .006, Math.PI / .002]) {
      _now = time;
      drawStartScreen();
    }
    const buttons = _arcadeText.mock.calls.filter(([text]) => text === 'ИГРАТЬ');
    expect(buttons).toHaveLength(3);
    expect(buttons.every(([, x, y]) => x === 600 && y === 470)).toBe(true);
    expect(ctxMock.scale).not.toHaveBeenCalled();
  });

  it('renders large imported records without an unknown glyph crash', () => {
    const record = getRunRecord('endless', 'normal');
    record.highScore = 1e21;
    expect(() => drawStartScreen()).not.toThrow();
  });

  it('uses selection borders without blue dashed focus rings', () => {
    setTestGameState('start');
    drawStartScreen();

    expect(ctxMock.setLineDash).not.toHaveBeenCalled();
    expect(drawnLabels()).toContain('◀ РЕЖИМ ▶');
  });

  it('keeps tutorial selected with one direct Play action', () => {
    setTestGameState('start');
    gameMode = 'tutorial';
    drawStartScreen();
    const labels = drawnLabels();

    expect(labels).toContain('🎓 Обучение');
    expect(labels).toContain('ИГРАТЬ');
    expect(labels).toContain('◀ РЕЖИМ ▶');
  });

  it('does not show format, cosmetic or mouse/down-arrow selectors', () => {
    setTestGameState('start');
    drawStartScreen();
    const labels = drawnLabels().join(' | ');

    expect(labels).not.toMatch(/[←→]|Доведи кота|пока не поздно/i);
    expect(labels).toContain('CAT POOP GAME');
    expect(labels).toContain('РЕКОРД');
    expect(labels).not.toContain('ФОРМАТ ЗАБЕГА');
    expect(labels).not.toContain('КАМПАНИЯ');
    expect(labels).not.toContain('мышь');
    expect(labels).not.toContain('↑/↓');
    expect(labels).not.toContain('След:');
    expect(labels).not.toContain('Рамка:');
    expect(labels).not.toContain('ENDLESS');
    expect(labels).not.toContain('Endless');
  });

  it('uses an 8px vertical rhythm with distinct selection and action groups', () => {
    const anchors = [
      START_MENU_LAYOUT.titleY,
      START_MENU_LAYOUT.recordY,
      START_MENU_LAYOUT.statsY,
      START_MENU_LAYOUT.modeLabelY,
      START_MENU_LAYOUT.modes[0].y,
      START_MENU_LAYOUT.modes[0].h,
      START_MENU_LAYOUT.play.y,
      START_MENU_LAYOUT.play.h,
      START_MENU_LAYOUT.primaryHintY,
    ];
    for (const value of anchors) expect(value % 8, `vertical anchor ${value}`).toBe(0);

    const cardsBottom = START_MENU_LAYOUT.modes[0].y + START_MENU_LAYOUT.modes[0].h;
    expect(START_MENU_LAYOUT.modes[0].y).toBeGreaterThanOrEqual(300);
    expect(START_MENU_LAYOUT.play.y - cardsBottom).toBe(40);
    expect(START_MENU_LAYOUT.play.h).toBeGreaterThanOrEqual(44);
    expect(START_MENU_LAYOUT.primaryHintY -
      (START_MENU_LAYOUT.play.y + START_MENU_LAYOUT.play.h)).toBeGreaterThanOrEqual(48);
    expect(START_MENU_LAYOUT.statsY - START_MENU_LAYOUT.primaryHintY).toBeGreaterThanOrEqual(40);
  });
});
