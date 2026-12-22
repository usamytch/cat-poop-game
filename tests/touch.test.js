// ==========================================
// TOUCH — тесты мобильного управления
// Проверяет:
//   1. canvas доступен когда touch.js загружается (регрессия: canvas был в game.js)
//   2. Карточки сложности тапаются без запуска игры
//   3. Общие Canvas-кнопки запускают игру и работают на оверлеях
//   4. Джойстик обновляет keys{}
//   5. Кнопка выстрела вызывает shootPoop()
// ==========================================

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { loadGame, resetGameState, canvasMock, ctxMock } from './setup.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ===== Загружаем игру один раз для всего файла =====
beforeAll(() => {
  loadGame();
});

// ===== Вспомогательная функция: установить vm-local переменные игры =====
// game.js использует script-local переменные через vm.runInThisContext, а
// read-only gameState меняется отдельным test helper.
// В Node.js vm `let`/`const` на верхнем уровне НЕ попадают в globalThis —
// они script-local. Чтобы изменить их из теста, запускаем присваивание в том же vm-контексте.
function setGameVar(name, value) {
  if (name === 'gameState') {
    setTestGameState(value);
    return;
  }
  // Сериализуем значение в JS-литерал
  const literal = JSON.stringify(value);
  vm.runInThisContext(`${name} = ${literal};`);
}

// ===== Вспомогательная функция: загрузить touch.js с IS_MOBILE=true =====
// Должна вызываться ПОСЛЕ loadGame() (чтобы canvas был определён).
// Патчит `if (IS_MOBILE)` → `if (true)` и перехватывает canvas.addEventListener.
// Возвращает Map зарегистрированных обработчиков { eventName -> handler }.
function loadTouchJS() {
  canvasMock.getBoundingClientRect = vi.fn(() => ({ left:0, top:0, width:1512, height:700 }));
  resizeGameCanvas({ width:1512, height:700 }, 1);
  const handlers = {};
  canvasMock.addEventListener = vi.fn((event, handler) => {
    handlers[event] = handler;
  });

  // Патчим touch.js: заменяем `if (IS_MOBILE) {` на `if (true) {`
  // чтобы гарантированно войти в мобильную ветку
  let code = readFileSync(join(ROOT, 'js/touch.js'), 'utf8');
  code = code.replace(/^if \(IS_MOBILE\) \{/m, 'if (true) {');
  vm.runInThisContext(code, { filename: 'js/touch.js' });

  return handlers;
}

// ===== Вспомогательная функция: читать vm-local переменную =====
function getGameVar(name) {
  return vm.runInThisContext(name);
}

// ===== Вспомогательная функция: создать фейковый touch-объект =====
// canvasX/canvasY — координаты в пространстве canvas (1200×700)
// Тестовый экран 1512×700. Игровая область смещена на 156 px вправо.
function makeTouch(canvasX, canvasY, id = 0) {
  canvasMock.getBoundingClientRect = vi.fn(() => ({
    left: 0, top: 0, width: 1512, height: 700,
  }));
  return { clientX: canvasX+156, clientY: canvasY, identifier: id };
}

// ===== Вспомогательная функция: симулировать touchstart =====
function touchStart(handler, touches) {
  const event = { preventDefault: vi.fn(), changedTouches: touches };
  handler(event);
  return event;
}

// ===== ТЕСТЫ =====

describe('touch.js — регрессия: canvas доступен при загрузке', () => {
  it('canvas определён до загрузки touch.js (config.js загружается первым)', () => {
    // Ключевая регрессия: canvas должен быть в globalThis ДО touch.js.
    // В реальном браузере canvas объявлен в config.js (до touch.js).
    // В тестах loadGame() устанавливает globalThis.canvas = canvasMock.
    expect(globalThis.canvas).toBeDefined();
    expect(globalThis.canvas).not.toBeNull();
  });

  it('touch.js загружается без ошибок когда canvas определён', () => {
    // Если canvas не определён — canvas.addEventListener бросит ReferenceError
    expect(() => loadTouchJS()).not.toThrow();
  });

  it('canvas.addEventListener вызывается при IS_MOBILE=true', () => {
    loadTouchJS();
    expect(canvasMock.addEventListener).toHaveBeenCalledWith('touchstart', expect.any(Function), expect.any(Object));
    expect(canvasMock.addEventListener).toHaveBeenCalledWith('touchmove',  expect.any(Function), expect.any(Object));
    expect(canvasMock.addEventListener).toHaveBeenCalledWith('touchend',   expect.any(Function), expect.any(Object));
    expect(canvasMock.addEventListener).toHaveBeenCalledWith('touchcancel',expect.any(Function), expect.any(Object));
  });

  it('drawTouchControls экспортируется в window при IS_MOBILE=true', () => {
    loadTouchJS();
    expect(typeof globalThis.drawTouchControls).toBe('function');
  });

  it.each([[667,375], [750,390], [844,390], [932,430], [960,400]])(
    'keeps controls and active stick clear of HUD and maps the side tap at %ix%i', (width, height) => {
      resetGameState();
      setTestGameState('playing');
      const handlers = loadTouchJS();
      const view = { left:0, top:0, width:Math.min(width, height*2.4), height };
      view.height = Math.min(height, width*700/1512);
      const rect = canvasMock.getBoundingClientRect;
      canvasMock.getBoundingClientRect = () => view;
      try {
        resizeGameCanvas(view, 3);
        ctxMock.arc.mockClear();
        window.drawTouchControls();
        const circles = ctxMock.arc.mock.calls;
        const [jx, jy] = circles[2];
        const [sx, sy] = circles[4];
        const side = touchSideWidth();
        expect(jx).toBeCloseTo(-side/2);
        expect(sx).toBeCloseTo(WORLD.width+side/2);
        const touch = (x, y, id) => ({
          clientX:(x+side)*view.width/(WORLD.width+side*2), clientY:y*view.height/WORLD.height, identifier:id,
        });
        expect(canvasPoint(touch(600,470,0)).x).toBeCloseTo(600);
        touchStart(handlers.touchstart, [touch(jx,jy,1), touch(sx,sy,2)]);
        handlers.touchmove({ preventDefault() {}, changedTouches:[touch(jx,680,1)] });
        expect(keys.ArrowDown).toBe(true);
        ctxMock.arc.mockClear();
        window.drawTouchControls();
        expect(ctxMock.arc.mock.calls[5][2]).toBeLessThan(circles[5][2]);
        for (const [x, y, r] of ctxMock.arc.mock.calls) {
          const gap = (x < 0 ? -x : x-WORLD.width) - r - 1.5;
          expect(gap).toBeGreaterThanOrEqual(16);
          expect(x-r).toBeGreaterThanOrEqual(-side);
          expect(x+r).toBeLessThanOrEqual(WORLD.width+side);
          expect(WORLD.height-WORLD.floorHeight+8 - (y+r+1.5)).toBeGreaterThanOrEqual(16);
        }
        resizeGameCanvas({ ...view, height:view.height-1 }, 3);
        expect(keys.ArrowDown).toBe(true);
        handlers.touchcancel({ preventDefault() {}, changedTouches:[touch(jx,jy,1),touch(sx,sy,2)] });
        expect(keys.ArrowDown).toBe(false);
      } finally {
        canvasMock.getBoundingClientRect = rect;
        resizeGameCanvas({ width:1200, height:700 }, 1);
      }
    }
  );

  it('keeps the four corner spawns clear of the touch controls', () => {
    resetGameState();
    setTestGameState('playing');
    loadTouchJS();
    ctxMock.arc.mockClear();
    window.drawTouchControls();
    const circles = ctxMock.arc.mock.calls;
    expect(circles).toHaveLength(6);
    const half = FEEDBACK.playerVisualSize / 2;
    for (const [x, y, radius] of circles) {
      for (const cx of [half + 3, WORLD.width - half - 3]) {
        for (const cy of [getPlayBounds().top + half + 3, getPlayBounds().bottom - half - 3]) {
          const dx = Math.max(0, Math.abs(x - cx) - half);
          const dy = Math.max(0, Math.abs(y - cy) - half);
          expect(Math.hypot(dx, dy) - radius - 1.5).toBeGreaterThanOrEqual(16);
        }
      }
    }
  });
});

describe('touch.js — карточки сложности на стартовом экране', () => {
  let handlers;
  let startGameCalled;

  beforeEach(() => {
    resetGameState();
    setGameVar('gameState', 'start');
    setGameVar('difficulty', 'normal');
    setGameVar('gameMode', 'normal');
    // Мокаем startGame через vm-контекст
    startGameCalled = false;
    vm.runInThisContext('startGame = function() { startGameCalled_touch = true; }');
    globalThis.startGameCalled_touch = false;
    handlers = loadTouchJS();
  });

  it('тап по карточке "Обучение" выбирает tutorial на Normal-физике', () => {
    touchStart(handlers['touchstart'], [makeTouch(280, 354)]);
    expect(getGameVar('gameMode')).toBe('tutorial');
    expect(getGameVar('difficulty')).toBe('normal');
    expect(globalThis.startGameCalled_touch).toBe(false);
  });

  it('тап по карточке "Променад до лотка" (normal, i=1) меняет difficulty на normal', () => {
    setGameVar('gameMode', 'tutorial');
    // normal: bx=455, by=307, bw=290, bh=94 → центр (600, 354)
    touchStart(handlers['touchstart'], [makeTouch(600, 354)]);
    expect(getGameVar('difficulty')).toBe('normal');
    expect(getGameVar('gameMode')).toBe('normal');
    expect(globalThis.startGameCalled_touch).toBe(false);
  });

  it('тап по карточке "Хаос" (chaos, i=2) меняет difficulty на chaos — регрессия BTN_ACTION overlap', () => {
    // chaos: bx=775, by=307, bw=290, bh=94 → центр (920, 354)
    touchStart(handlers['touchstart'], [makeTouch(920, 354)]);
    expect(getGameVar('difficulty')).toBe('chaos');
    expect(getGameVar('gameMode')).toBe('chaos');
    expect(globalThis.startGameCalled_touch).toBe(false);
  });

  it('тап по нижнему краю карточки "Хаос" не запускает игру', () => {
    touchStart(handlers['touchstart'], [makeTouch(920, 400)]);
    expect(getGameVar('difficulty')).toBe('chaos');
    expect(globalThis.startGameCalled_touch).toBe(false);
  });

  it('тап вне карточек не меняет difficulty', () => {
    setGameVar('difficulty', 'normal');
    setGameVar('gameMode', 'normal');
    // y=280 — выше всех карточек
    touchStart(handlers['touchstart'], [makeTouch(600, 280)]);
    expect(getGameVar('difficulty')).toBe('normal');
    expect(getGameVar('gameMode')).toBe('normal');
  });

  it('старая зона выбора формата больше не интерактивна', () => {
    setGameVar('runMode', 'endless');
    touchStart(handlers['touchstart'], [makeTouch(760, 438)]);
    expect(getGameVar('runMode')).toBe('endless');
    expect(globalThis.startGameCalled_touch).toBe(false);
  });
});

describe('touch.js — Canvas-кнопки меню и оверлеев', () => {
  let handlers;

  beforeEach(() => {
    resetGameState();
    // Мокаем startGame и respawnPlayer через vm-контекст
    vm.runInThisContext('startGame = function() { startGameCalled_btn = true; }');
    vm.runInThisContext('respawnPlayer = function() { respawnCalled_btn = true; }');
    vm.runInThisContext('resumeGame = function() { resumeCalled_btn = true; }');
    vm.runInThisContext('finishTutorialToMenu = function() { finishTutorialCalled_btn = true; }');
    vm.runInThisContext('chooseActHabit = function(index) { chosenHabit_btn = index; }');
    globalThis.startGameCalled_btn = false;
    globalThis.respawnCalled_btn = false;
    globalThis.resumeCalled_btn = false;
    globalThis.finishTutorialCalled_btn = false;
    globalThis.chosenHabit_btn = -1;
    handlers = loadTouchJS();
  });

  it('uses the same logical coordinates for a tap and mouse click on a dense screen', () => {
    resizeGameCanvas({ width:756, height:350 }, 4);
    canvasMock.getBoundingClientRect.mockReturnValueOnce({ left: 40, top: 10, width: 756, height: 350 });
    const point = { clientX: 418, clientY: 245 };
    try {
      expect(canvasPoint(point)).toEqual({ x: 600, y: 470 });
      canvasMock.getBoundingClientRect.mockReturnValueOnce({ left: 40, top: 10, width: 756, height: 350 });
      touchStart(handlers.touchstart, [{ ...point, identifier: 42 }]);
      expect(globalThis.startGameCalled_btn).toBe(true);
    } finally {
      resizeGameCanvas({ width:1512, height:700 }, 1);
    }
  });

  it('тап по всей видимой кнопке ИГРАТЬ вызывает startGame()', () => {
    setGameVar('gameState', 'start');
    touchStart(handlers['touchstart'], [makeTouch(470, 500)]);
    expect(globalThis.startGameCalled_btn).toBe(true);
  });

  it('тап по В МЕНЮ в gameState=win переводит в start', () => {
    setGameVar('gameState', 'win');
    touchStart(handlers['touchstart'], [makeTouch(750, 567)]);
    expect(getGameVar('gameState')).toBe('start');
  });

  it('тап по В МЕНЮ в gameState=caught переводит в start', () => {
    setGameVar('gameState', 'caught');
    touchStart(handlers['touchstart'], [makeTouch(750, 567)]);
    expect(getGameVar('gameState')).toBe('start');
  });

  it('тап по ПРОДОЛЖИТЬ в gameState=lifeLost вызывает respawnPlayer()', () => {
    setGameVar('gameState', 'lifeLost');
    touchStart(handlers['touchstart'], [makeTouch(600, 508)]);
    expect(globalThis.respawnCalled_btn).toBe(true);
  });

  it('тап по ПРОДОЛЖИТЬ в gameState=paused вызывает resumeGame()', () => {
    setGameVar('gameState', 'paused');
    touchStart(handlers['touchstart'], [makeTouch(600, 510)]);
    expect(globalThis.resumeCalled_btn).toBe(true);
  });

  it('тап по ПРОДОЛЖИТЬ после обучения подтверждает финал', () => {
    setGameVar('gameState', 'tutorialComplete');
    touchStart(handlers['touchstart'], [makeTouch(600, 445)]);
    expect(globalThis.finishTutorialCalled_btn).toBe(true);
  });

  it('тап по ПОВТОРИТЬ на финале вызывает startGame()', () => {
    setGameVar('gameState', 'win');
    touchStart(handlers['touchstart'], [makeTouch(450, 567)]);
    expect(globalThis.startGameCalled_btn).toBe(true);
  });

  it('тап по карточке привычки выбирает именно эту карточку', () => {
    setGameVar('gameState', 'actComplete');
    vm.runInThisContext('currentHabitChoices = RUN_HABITS.slice(0, 3);');
    touchStart(handlers['touchstart'], [makeTouch(600, 382)]);
    expect(globalThis.chosenHabit_btn).toBe(1);
  });

  it('тап по единственной поздней карточке работает в центре экрана', () => {
    setGameVar('gameState', 'actComplete');
    vm.runInThisContext('currentHabitChoices = [RUN_HABITS[0]];');
    touchStart(handlers['touchstart'], [makeTouch(600, 382)]);
    expect(globalThis.chosenHabit_btn).toBe(0);
  });

  it('тап по ПРОДОЛЖИТЬ без новых привычек вызывает переход к акту', () => {
    setGameVar('gameState', 'actComplete');
    vm.runInThisContext('currentHabitChoices = [];');
    touchStart(handlers['touchstart'], [makeTouch(600, 382)]);
    expect(globalThis.chosenHabit_btn).toBe(0);
  });

  it('тап вне кнопки ИГРАТЬ не запускает игру', () => {
    setGameVar('gameState', 'start');
    touchStart(handlers['touchstart'], [makeTouch(600, 420)]);
    expect(globalThis.startGameCalled_btn).toBe(false);
  });
});

describe('touch.js — главное меню без косметических настроек', () => {
  it('тап по старой зоне косметики больше ничего не переключает', () => {
    resetGameState();
    setGameVar('gameState', 'start');
    runProfile.cosmetics.pawStyles = ['classic', 'spark'];
    runProfile.settings.pawStyle = 'classic';
    const handlers = loadTouchJS();

    touchStart(handlers['touchstart'], [makeTouch(440, 505)]);
    expect(runProfile.settings.pawStyle).toBe('classic');
  });
});

describe('touch.js — джойстик обновляет keys{}', () => {
  let handlers;

  beforeEach(() => {
    resetGameState();
    setGameVar('gameState', 'playing');
    handlers = loadTouchJS();
  });

  it('touchstart на джойстике не бросает ошибку', () => {
    // JOY: cx=-78, cy=506, outerR=60 → тап в центр
    expect(() => touchStart(handlers['touchstart'], [makeTouch(-78, 506, 1)])).not.toThrow();
    // keys — объект из game.js, доступен через vm
    expect(getGameVar('keys')).toBeDefined();
  });

  it('touchmove вправо устанавливает ArrowRight=true', () => {
    // Активируем джойстик
    touchStart(handlers['touchstart'], [makeTouch(-78, 506, 1)]);
    // Двигаем вправо на 30px (> dead zone 12px)
    handlers['touchmove']({ preventDefault: vi.fn(), changedTouches: [makeTouch(-48, 506, 1)] });
    const k = getGameVar('keys');
    expect(k['ArrowRight']).toBe(true);
    expect(k['ArrowLeft']).toBe(false);
  });

  it('touchmove влево устанавливает ArrowLeft=true', () => {
    touchStart(handlers['touchstart'], [makeTouch(-78, 506, 1)]);
    handlers['touchmove']({ preventDefault: vi.fn(), changedTouches: [makeTouch(-108, 506, 1)] });
    const k = getGameVar('keys');
    expect(k['ArrowLeft']).toBe(true);
    expect(k['ArrowRight']).toBe(false);
  });

  it('touchmove вверх устанавливает ArrowUp=true', () => {
    touchStart(handlers['touchstart'], [makeTouch(-78, 506, 1)]);
    handlers['touchmove']({ preventDefault: vi.fn(), changedTouches: [makeTouch(-78, 476, 1)] });
    const k = getGameVar('keys');
    expect(k['ArrowUp']).toBe(true);
    expect(k['ArrowDown']).toBe(false);
  });

  it('touchend сбрасывает все стрелки в false', () => {
    touchStart(handlers['touchstart'], [makeTouch(-78, 506, 1)]);
    handlers['touchmove']({ preventDefault: vi.fn(), changedTouches: [makeTouch(-48, 506, 1)] });
    expect(getGameVar('keys')['ArrowRight']).toBe(true);

    handlers['touchend']({ preventDefault: vi.fn(), changedTouches: [makeTouch(-48, 506, 1)] });
    const k = getGameVar('keys');
    expect(k['ArrowRight']).toBe(false);
    expect(k['ArrowLeft']).toBe(false);
    expect(k['ArrowUp']).toBe(false);
    expect(k['ArrowDown']).toBe(false);
  });
});

describe('touch.js — кнопка выстрела', () => {
  let handlers;

  beforeEach(() => {
    resetGameState();
    setGameVar('gameState', 'playing');
    // Мокаем shootPoop через vm-контекст
    vm.runInThisContext('shootPoop = function() { shootPoopCalled_touch = true; }');
    globalThis.shootPoopCalled_touch = false;
    handlers = loadTouchJS();
  });

  it('тап по BTN_SHOOT в gameState=playing вызывает shootPoop()', () => {
    // BTN_SHOOT: cx=1278, cy=506, r=60
    touchStart(handlers['touchstart'], [makeTouch(1278, 506)]);
    expect(globalThis.shootPoopCalled_touch).toBe(true);
  });

  it('тап по BTN_SHOOT вне игры не вызывает shootPoop()', () => {
    setGameVar('gameState', 'start');
    touchStart(handlers['touchstart'], [makeTouch(1278, 506)]);
    expect(globalThis.shootPoopCalled_touch).toBe(false);
  });
});

describe('touch.js — кнопка мьюта', () => {
  let handlers;

  beforeEach(() => {
    resetGameState();
    // Мокаем toggleMute через vm-контекст
    vm.runInThisContext('toggleMute = function() { toggleMuteCalled_touch = true; }');
    globalThis.toggleMuteCalled_touch = false;
    handlers = loadTouchJS();
  });

  it('тап по BTN_MUTE вызывает toggleMute()', () => {
    setGameVar('gameState', 'start');
    touchStart(handlers['touchstart'], [makeTouch(1278, 80)]);
    expect(globalThis.toggleMuteCalled_touch).toBe(true);
  });

  it('тап по BTN_MUTE работает в любом gameState', () => {
    setGameVar('gameState', 'playing');
    touchStart(handlers['touchstart'], [makeTouch(1278, 80)]);
    expect(globalThis.toggleMuteCalled_touch).toBe(true);
  });
});

describe('touch.js — пауза обучения', () => {
  let handlers;

  beforeEach(() => {
    resetGameState();
    vm.runInThisContext('pauseGame = function() { pauseGameCalled_touch = true; }');
    vm.runInThisContext('exitTutorialToMenu = function() { exitTutorialCalled_touch = true; }');
    globalThis.pauseGameCalled_touch = false;
    globalThis.exitTutorialCalled_touch = false;
    handlers = loadTouchJS();
  });

  it('тап по кнопке паузы во время игры вызывает pauseGame()', () => {
    setGameVar('gameState', 'playing');
    touchStart(handlers['touchstart'], [makeTouch(1278, 200)]);
    expect(globalThis.pauseGameCalled_touch).toBe(true);
  });

  it('из паузы обучения можно выйти в меню отдельной кнопкой', () => {
    setGameVar('gameState', 'paused');
    vm.runInThisContext('tutorialState.active = true;');
    touchStart(handlers['touchstart'], [makeTouch(600, 584)]);
    expect(globalThis.exitTutorialCalled_touch).toBe(true);
  });
});
