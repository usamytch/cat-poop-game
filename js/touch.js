// ==========================================
// TOUCH — мобильное управление (только IS_MOBILE)
// Виртуальный джойстик + кнопки действий
// Пишет в тот же объект keys{}, что и клавиатура —
// логика игры (entities.js) не меняется.
// ==========================================

if (IS_MOBILE) {

  // ===== БЛОКИРОВКА ОРИЕНТАЦИИ (landscape) =====
  // Пробуем через Screen Orientation API (Chrome/Android).
  // На iOS Safari API недоступен — там работает CSS-оверлей из style.css.
  (function tryLockOrientation() {
    if (typeof screen === "undefined") return; // Node.js / тесты
    const so = screen.orientation || screen.msOrientation || screen.mozOrientation;
    if (so && typeof so.lock === "function") {
      so.lock("landscape").catch(() => {
        // Браузер отклонил (например, не в полноэкранном режиме) — ничего страшного,
        // CSS-оверлей всё равно покажет подсказку при портретном режиме.
      });
    }
  })();


  // ===== КОНФИГУРАЦИЯ ДЖОЙСТИКА =====
  // Слева от комнаты x < 0, справа x > WORLD.width.
  const JOY = {
    active: false,  // палец на джойстике
    touchId: null,  // идентификатор касания
  };

  // ===== КНОПКИ ДЕЙСТВИЙ =====
  // Кнопка "Выстрел 💩" — правый нижний угол
  const BTN_SHOOT = { label: "💩", touchId: null };
  const BTN_MUTE = { cy: 80, r: 46 };
  const BTN_PAUSE = { cy: 200, r: 46 };

  canvas.classList?.add("touch");
  resizeGameCanvas(canvas.getBoundingClientRect(), window.devicePixelRatio || 1);
  window.layoutTouchControls = function() {
    const half = touchSideWidth()/2;
    if (half < 60) return;
    const dx = JOY.active ? JOY.stickX-JOY.cx : 0;
    const dy = JOY.active ? JOY.stickY-JOY.cy : 0;
    JOY.cx = -half;
    JOY.cy = 506;
    JOY.outerR = Math.min(80, half-18);
    JOY.innerR = JOY.outerR*0.45;
    JOY.stickX = JOY.cx+dx;
    JOY.stickY = JOY.cy+dy;
    BTN_SHOOT.cx = BTN_MUTE.cx = BTN_PAUSE.cx = WORLD.width+half;
    BTN_SHOOT.cy = JOY.cy;
    BTN_SHOOT.r = Math.min(68, JOY.outerR);
  };
  window.layoutTouchControls();

  // ===== ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ: попадание в круг =====
  function inCircle(px, py, cx, cy, r) {
    const dx = px - cx, dy = py - cy;
    return dx*dx + dy*dy <= r*r;
  }

  // ===== ОБНОВЛЕНИЕ keys{} ПО ПОЛОЖЕНИЮ РУЧКИ =====
  function updateKeysFromJoystick() {
    if (!JOY.active) {
      setGameplayInputKey("ArrowLeft", false);
      setGameplayInputKey("ArrowRight", false);
      setGameplayInputKey("ArrowUp", false);
      setGameplayInputKey("ArrowDown", false);
      return;
    }
    const dx = JOY.stickX - JOY.cx;
    const dy = JOY.stickY - JOY.cy;
    const dead = 12; // мёртвая зона в пикселях canvas
    setGameplayInputKey("ArrowLeft", dx < -dead);
    setGameplayInputKey("ArrowRight", dx > dead);
    setGameplayInputKey("ArrowUp", dy < -dead);
    setGameplayInputKey("ArrowDown", dy > dead);
  }

  // ===== TOUCHSTART =====
  canvas.addEventListener("touchstart", e => {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      const { x, y } = canvasPoint(touch);

      // Кнопка мьюта — всегда первой, в любом состоянии
      if (inCircle(x, y, BTN_MUTE.cx, BTN_MUTE.cy, BTN_MUTE.r)) {
        toggleMute();
        continue;
      }

      if (gameState === GameState.PLAYING && inCircle(x, y, BTN_PAUSE.cx, BTN_PAUSE.cy, BTN_PAUSE.r)) {
        pauseGame("manual");
        continue;
      }

      // Джойстик
      if (gameState === GameState.PLAYING &&
          inCircle(x, y, JOY.cx, JOY.cy, JOY.outerR + 12) && JOY.touchId === null) {
        JOY.active  = true;
        JOY.touchId = touch.identifier;
        JOY.stickX  = x;
        JOY.stickY  = y;
        updateKeysFromJoystick();
        continue;
      }

      // Кнопка выстрела (только во время игры)
      if (gameState === GameState.PLAYING && inCircle(x, y, BTN_SHOOT.cx, BTN_SHOOT.cy, BTN_SHOOT.r)) {
        BTN_SHOOT.touchId = touch.identifier;
        shootPoop();
        continue;
      }

      // Все Canvas-кнопки меню и оверлеев используют ту же геометрию,
      // что renderer и мышь.
      if (gameState !== GameState.PLAYING) {
        const target = getScreenUiTargetAt(x, y);
        if (target) {
          activateScreenUiTarget(target);
          continue;
        }
      }
    }
  }, { passive: false });

  // ===== TOUCHMOVE =====
  canvas.addEventListener("touchmove", e => {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (touch.identifier === JOY.touchId) {
        const { x, y } = canvasPoint(touch);
        // Ограничиваем ручку радиусом внешнего кольца
        const dx = x - JOY.cx, dy = y - JOY.cy;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist <= JOY.outerR) {
          JOY.stickX = x;
          JOY.stickY = y;
        } else {
          JOY.stickX = JOY.cx + dx/dist * JOY.outerR;
          JOY.stickY = JOY.cy + dy/dist * JOY.outerR;
        }
        updateKeysFromJoystick();
      }
    }
  }, { passive: false });

  // ===== TOUCHEND / TOUCHCANCEL =====
  function onTouchEnd(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (touch.identifier === JOY.touchId) {
        JOY.active  = false;
        JOY.touchId = null;
        JOY.stickX  = JOY.cx;
        JOY.stickY  = JOY.cy;
        updateKeysFromJoystick();
      }
      if (touch.identifier === BTN_SHOOT.touchId) {
        BTN_SHOOT.touchId = null;
      }
    }
  }
  canvas.addEventListener("touchend",    onTouchEnd, { passive: false });
  canvas.addEventListener("touchcancel", onTouchEnd, { passive: false });

  // ===== ОТРИСОВКА МОБИЛЬНЫХ КОНТРОЛОВ =====
  // Вызывается из draw() в renderer.js
  function drawTouchControls() {
    if (touchSideWidth() < 120) return;
    ctx.save();

    // --- Кнопка мьюта — всегда видна в правом верхнем углу ---
    ctx.beginPath();
    ctx.arc(BTN_MUTE.cx, BTN_MUTE.cy, BTN_MUTE.r, 0, Math.PI*2);
    ctx.fillStyle = muted ? "rgba(174,69,55,0.86)" : "rgba(48,35,49,0.72)";
    ctx.fill();
    ctx.strokeStyle = muted ? "rgba(255,171,127,0.9)" : "rgba(255,241,206,0.72)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = "26px Arial";
    ctx.textAlign = "center";
    ctx.fillText(muted ? "🔇" : "🔊", BTN_MUTE.cx, BTN_MUTE.cy + 9);

    if (gameState === GameState.PLAYING) {
      ctx.beginPath();
      ctx.arc(BTN_PAUSE.cx, BTN_PAUSE.cy, BTN_PAUSE.r, 0, Math.PI*2);
      ctx.fillStyle = "rgba(48,35,49,0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,241,206,0.72)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = "bold 22px Arial";
      ctx.fillStyle = "#fff";
      ctx.fillText("Ⅱ", BTN_PAUSE.cx, BTN_PAUSE.cy + 8);

      // --- Джойстик ---
      // Внешнее кольцо
      ctx.beginPath();
      ctx.arc(JOY.cx, JOY.cy, JOY.outerR, 0, Math.PI*2);
      ctx.fillStyle = "rgba(48,35,49,0.52)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,241,206,0.84)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Крестик-направления (подсказка)
      ctx.strokeStyle = "rgba(255,255,255,0.20)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(JOY.cx - JOY.outerR + 10, JOY.cy);
      ctx.lineTo(JOY.cx + JOY.outerR - 10, JOY.cy);
      ctx.moveTo(JOY.cx, JOY.cy - JOY.outerR + 10);
      ctx.lineTo(JOY.cx, JOY.cy + JOY.outerR - 10);
      ctx.stroke();

      // Ручка джойстика
      ctx.beginPath();
      const dx = JOY.stickX - JOY.cx, dy = JOY.stickY - JOY.cy;
      const travel = Math.min(1, (JOY.outerR - JOY.innerR) / Math.max(1, Math.hypot(dx, dy)));
      ctx.arc(JOY.cx+dx*travel, JOY.cy+dy*travel, JOY.innerR, 0, Math.PI*2);
      ctx.fillStyle = JOY.active ? "#ffda57" : "rgba(255,241,206,0.55)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // --- Кнопка выстрела ---
      ctx.beginPath();
      ctx.arc(BTN_SHOOT.cx, BTN_SHOOT.cy, BTN_SHOOT.r, 0, Math.PI*2);
      const enabled = tutorialCanShoot();
      const pressed = enabled && BTN_SHOOT.touchId !== null;
      ctx.fillStyle = "rgba(48,35,49,0.80)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,241,206,0.84)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(BTN_SHOOT.cx, BTN_SHOOT.cy, BTN_SHOOT.r-(pressed ? 16 : 10), 0, Math.PI*2);
      ctx.fillStyle = enabled ? (pressed ? "#ff9148" : "#ffda68") : "#aaa1b0";
      ctx.fill();
      ctx.font = "52px Arial";
      ctx.textAlign = "center";
      ctx.fillText(enabled ? BTN_SHOOT.label : "🔒", BTN_SHOOT.cx, BTN_SHOOT.cy + (pressed ? 22 : 18));

    }

    ctx.restore();
  }

  // Экспортируем функцию в глобальный скоуп
  window.drawTouchControls = drawTouchControls;

} else {
  // На десктопе — заглушка, чтобы renderer.js не падал
  window.drawTouchControls = function() {};
}
