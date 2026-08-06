// ==========================================
// GAME EVENT HANDLERS — presentation/audio adapters
// ==========================================

gameEvents.on(GameEvent.HIT, ({ payload }) => {
  spawnHitBurst(payload.x, payload.y, payload.comboCount);
  if (payload.comboCompleted) {
    triggerComboHitStop();
    comboPopups.push({
      x: payload.x,
      y: payload.targetY - 20,
      text: "COMBO! x" + payload.comboCount,
      timer: 90,
      color: "#ff9800",
    });
    sndCombo();
    tutorialOnCombo();
    return;
  }

  comboPopups.push({
    x: payload.x,
    y: payload.targetY - 20,
    text: "HIT! " + payload.comboCount + "/3",
    timer: 60,
    color: "#fff176",
  });
  sndComboHit(payload.comboCount);
});

gameEvents.on(GameEvent.BONUS_PICKED, ({ payload }) => {
  const presentation = payload.type === "fish"
    ? { text: "🐟 Ускорение!", color: "#4fc3f7" }
    : payload.type === "yarn"
      ? { text: "🧶 Стоп хозяин!", color: "#ce93d8" }
      : payload.type === "pill"
        ? { text: `💊 -${payload.reductionPct}% срочности!`, color: "#a5d6a7" }
        : payload.type === "life"
          ? { text: "❤️ +1 жизнь!", color: "#ef9a9a" }
          : { text: "🌿 Хозяин ушёл!", color: "#80cbc4" };
  comboPopups.push({
    x: payload.playerX,
    y: payload.playerY - 20,
    text: presentation.text,
    timer: 80,
    color: presentation.color,
  });
  recordRiskyBonusPickup(payload);
  tutorialOnBonusPicked(payload.type);
  sndPickup();
});

gameEvents.on(GameEvent.PANIC_STARTED, ({ payload }) => {
  setMusicPressureStage(payload.stage);
});

gameEvents.on(GameEvent.LEVEL_COMPLETED, ({ payload }) => {
  spawnConfetti(payload.x, payload.y);
  sndWin();
});
