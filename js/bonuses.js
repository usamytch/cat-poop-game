// ==========================================
// BONUSES — pickup items, effects, timers
// ==========================================

const bonuses = [];
let speedBoostTimer = 0;
let yarnFreezeTimer = 0;
let catnipTimer = 0;  // хозяин уходит в угол и игнорирует кота

// CHAOS+ доступен только в незачётном QA. Один импульс на комнату.
const SURGE_WARNING_TICKS = 72;
const SURGE_DURATION_TICKS = 180;
let chaosSurge = null;

function armChaosSurge() {
  chaosSurge = null;
  if (!isQaMode() || gameOptions.get("chaosPlus") !== "1" || difficulty !== "chaos" ||
      !sessionTelemetry.session || sessionTelemetry.session.replay || isTutorialActive()) return;
  sessionTelemetry.modified = true;
  chaosSurge = { tick:0, pill:null };
}

function _canReachSurgePill(b, x, y) {
  if (!b.alive || b.type !== "pill") return false;
  const distance = Math.hypot(b.x-x, b.y-y);
  if (distance < 72 || distance > 180) return false;
  // Учитываем весь ход мебели и обе фазы Дачи.
  for (const ob of obstacles) {
    let rect = ob;
    if (ob.moving) {
      const sweep = obstacleSweepCellRect(ob.col, ob.row, ob.wCells, ob.hCells, true, ob.axis, ob.range);
      rect = { ...cellToPixel(sweep.col, sweep.row), width:sweep.wCells*GRID, height:sweep.hCells*GRID };
    }
    if (segmentRectHitT(x, y, b.x, b.y, rect, player.size/2) !== null) return false;
  }
  return true;
}

function endChaosSurge(reason) {
  if (chaosSurge?.pill) sessionTelemetry.recordChaosPlus(getSimulationTick(), level, reason);
  chaosSurge = null;
}

function updateChaosSurge() {
  if (!chaosSurge.pill) {
    if (shouldShowLocationRuleBanner() || isPooping || player.urge > player.maxUrge*0.70) return 1;
    const x = player.x + player.size/2, y = player.y + player.size/2;
    const pill = bonuses.find(b => _canReachSurgePill(b, x, y));
    if (!pill) return 1;
    chaosSurge.pill = pill;
    chaosSurge.tick = -SURGE_WARNING_TICKS;
    sessionTelemetry.recordChaosPlus(getSimulationTick(), level, "warning", pill.detour);
  } else {
    chaosSurge.tick++;
  }
  if (chaosSurge.tick < 0) return 1;
  if (chaosSurge.tick === 0) sessionTelemetry.recordChaosPlus(getSimulationTick(), level, "surge");
  if (chaosSurge.tick < SURGE_DURATION_TICKS) return 2;
  endChaosSurge("expired");
  return 1;
}

function applyBonus(type) {
  if (type === "fish") {
    speedBoostTimer = Math.round(300 * getRunBonusDurationScale());
    return { type, durationTicks: speedBoostTimer };
  } else if (type === "yarn") {
    yarnFreezeTimer = Math.round(300 * getRunBonusDurationScale());
    return { type, durationTicks: yarnFreezeTimer };
  } else if (type === "pill") {
    if (chaosSurge?.pill) endChaosSurge("pill");
    // На поздних уровнях таблетка снижает срочность сильнее:
    // уровни 1–6: -30%, уровни 7–9: -40%, уровни 10+: -50%
    const reduction = level >= 10 ? 0.5 : level >= 7 ? 0.4 : 0.3;
    player.urge = clamp(player.urge * (1 - reduction), 0, player.maxUrge);
    return { type, reductionPct: Math.round(reduction * 100) };
  } else if (type === "life") {
    // Бонус жизни — только на уровне 5+, максимум 9 жизней
    const livesBefore = lives;
    lives = Math.min(lives + 1, 9);
    return { type, livesBefore, livesAfter: lives };
  } else if (type === "catnip") {
    // Котовник: хозяин уходит в дальний угол на 10 секунд и игнорирует кота
    catnipTimer = Math.round(600 * getRunBonusDurationScale());
    return { type, durationTicks: catnipTimer };
  }
  return null;
}

function updateBonuses() {
  for (const b of bonuses) {
    b.pulse = (b.pulse || 0) + 0.07;
  }
}

function drawBonuses() {
  for (const b of bonuses) {
    if (!b.alive) continue;
    const sc = 1 + Math.sin(b.pulse)*0.12;
    const meta = BONUS_TYPES[b.type];
    ctx.save();
    ctx.translate(b.x, b.y);
    const highlighted = chaosSurge?.pill === b;
    if (highlighted) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#49303a";
      ctx.beginPath(); ctx.arc(0,0,20,0,Math.PI*2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = chaosSurge.tick < 0 ? "#ffc860" : "#ff7659";
      ctx.stroke();
    }
    ctx.scale(sc, sc);
    // OPT 6: shadowBlur для бонусов оставляем (это визуальный эффект свечения),
    // но emoji рисуем через кэш
    ctx.shadowColor = meta.color;
    ctx.shadowBlur = 14;
    // OPT 6: используем emoji-кэш вместо fillText
    drawEmoji(meta.emoji, 0, highlighted ? 2 : 10, 28);
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}
