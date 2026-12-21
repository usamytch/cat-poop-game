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
  // Все координаты — в пространстве canvas (1200×700)
  const JOY = {
    cx: 146,        // центр джойстика X
    cy: 580,        // центр джойстика Y
    outerR: 80,     // радиус внешнего кольца
    innerR: 36,     // радиус ручки
    stickX: 146,    // текущее положение ручки X
    stickY: 580,    // текущее положение ручки Y
    active: false,  // палец на джойстике
    touchId: null,  // идентификатор касания
  };

  // ===== КНОПКИ ДЕЙСТВИЙ =====
  // Кнопка "Выстрел 💩" — правый нижний угол
  const BTN_SHOOT = { cx: 1070, cy: 590, r: 60, label: "💩", touchId: null };
  // Кнопка мьюта — верхний правый угол, всегда видна
  const BTN_MUTE = { cx: 1090, cy: 45, r: 38 };
  const BTN_PAUSE = { cx: 1000, cy: 45, r: 32 };

  // ===== ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ: canvas-координаты из touch =====
  function canvasCoords(touch) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (touch.clientX - rect.left) * scaleX,
      y: (touch.clientY - rect.top)  * scaleY,
    };
  }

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
      const { x, y } = canvasCoords(touch);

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
          inCircle(x, y, JOY.cx, JOY.cy, JOY.outerR + 20) && JOY.touchId === null) {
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
        const { x, y } = canvasCoords(touch);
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

  // Координаты касания неизменны. Ослабляем только тот круг, под который
  // попадает герой или лоток, чтобы за кнопкой был виден момент перехвата.
  function controlOpacity(button) {
    if (gameState !== GameState.PLAYING) return 1;
    const radius = button.r || button.outerR;
    const near = (x, y, margin) => inCircle(x, y, button.cx, button.cy, radius + margin);
    if (near(player.x + player.size/2, player.y + player.size/2, FEEDBACK.playerVisualSize/2) ||
        (owner.active && near(owner.x + owner.width/2, owner.y + owner.height/2, FEEDBACK.ownerVisualSize/2))) {
      return 0.26;
    }
    return near(litterBox.x + litterBox.width/2, litterBox.y + litterBox.height/2, litterBox.width/2) ? 0.48 : 1;
  }

  // ===== ОТРИСОВКА МОБИЛЬНЫХ КОНТРОЛОВ =====
  // Вызывается из draw() в renderer.js
  function drawTouchControls() {
    ctx.save();

    // --- Кнопка мьюта — всегда видна в правом верхнем углу ---
    ctx.globalAlpha = controlOpacity(BTN_MUTE);
    ctx.beginPath();
    ctx.arc(BTN_MUTE.cx, BTN_MUTE.cy, BTN_MUTE.r, 0, Math.PI*2);
    ctx.fillStyle = muted ? "rgba(255,80,80,0.75)" : "rgba(30,30,30,0.60)";
    ctx.fill();
    ctx.strokeStyle = muted ? "rgba(255,120,120,0.9)" : "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = "26px Arial";
    ctx.textAlign = "center";
    ctx.fillText(muted ? "🔇" : "🔊", BTN_MUTE.cx, BTN_MUTE.cy + 9);

    if (gameState === GameState.PLAYING) {
      ctx.globalAlpha = controlOpacity(BTN_PAUSE);
      ctx.beginPath();
      ctx.arc(BTN_PAUSE.cx, BTN_PAUSE.cy, BTN_PAUSE.r, 0, Math.PI*2);
      ctx.fillStyle = "rgba(30,30,30,0.60)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = "bold 22px Arial";
      ctx.fillStyle = "#fff";
      ctx.fillText("Ⅱ", BTN_PAUSE.cx, BTN_PAUSE.cy + 8);

      // --- Джойстик ---
      // Внешнее кольцо
      ctx.globalAlpha = controlOpacity(JOY);
      ctx.beginPath();
      ctx.arc(JOY.cx, JOY.cy, JOY.outerR, 0, Math.PI*2);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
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
      ctx.arc(JOY.stickX, JOY.stickY, JOY.innerR, 0, Math.PI*2);
      ctx.fillStyle = JOY.active ? "rgba(255,213,79,0.65)" : "rgba(255,255,255,0.35)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // --- Кнопка выстрела ---
      ctx.globalAlpha = controlOpacity(BTN_SHOOT);
      ctx.beginPath();
      ctx.arc(BTN_SHOOT.cx, BTN_SHOOT.cy, BTN_SHOOT.r, 0, Math.PI*2);
      ctx.fillStyle = BTN_SHOOT.touchId !== null
        ? "rgba(255,213,79,0.65)"
        : tutorialCanShoot() ? "rgba(139,69,19,0.55)" : "rgba(80,80,80,0.40)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = "36px Arial";
      ctx.textAlign = "center";
      ctx.fillText(tutorialCanShoot() ? BTN_SHOOT.label : "🔒", BTN_SHOOT.cx, BTN_SHOOT.cy + 13);

    } else if (gameState === GameState.START) {
      // На стартовом mobile-экране renderer оставляет место этой кнопке.
      const play = START_MENU_LAYOUT.play;
      const t = Date.now() * 0.003;
      const sc = 1 + Math.sin(t) * 0.04;
      ctx.translate(play.x+play.w/2, play.y+play.h/2);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.roundRect(-play.w/2, -play.h/2, play.w, play.h, play.h/2);
      ctx.fillStyle = "#ffd54f";
      ctx.fill();
      ctx.font = "bold 26px Arial";
      ctx.fillStyle = "#1a1a2e";
      ctx.textAlign = "center";
      ctx.fillText("▶ ИГРАТЬ", 0, 10);
    }

    ctx.restore();
  }

  // Экспортируем функцию в глобальный скоуп
  window.drawTouchControls = drawTouchControls;

} else {
  // На десктопе — заглушка, чтобы renderer.js не падал
  window.drawTouchControls = function() {};
}
