// ==========================================
// RENDERER-HUD — litter box, HUD, start screen, overlay
// ==========================================

// ===== ЛОТОК =====
function drawLitterBox() {
  const isPanic = urgencyFeedbackStage > 0;
  const isBasement = currentLocation.key === "basement";

  // Пульсация при панике
  let pulse = 0;
  if (isPanic) pulse = Math.sin(_now * 0.015) * (2 + urgencyFeedbackStage * 1.4);
  const lx = litterBox.x - pulse / 2;
  const ly = litterBox.y - pulse / 2;
  const lw = litterBox.width + pulse;
  const lh = litterBox.height + pulse;
  const r = 10; // радиус скругления

  // Палитра: тёмная для подвала, обычная для остальных локаций
  const bodyColor = isBasement ? "#1e1510" : "#7a5520";
  const rimColor  = isBasement ? "#2e2018" : "#a0692a";
  const sandColor = isBasement ? "#3a2e1e" : "#d9b87a";
  const dotColor  = isBasement ? "rgba(15,10,5,0.60)"   : "rgba(120,80,30,0.22)";
  const sandShine = isBasement ? "rgba(80,65,45,0.20)"  : "rgba(255,245,200,0.30)";

  ctx.save();

  if (urgencyFeedbackStage >= 2) {
    const halo=ctx.createRadialGradient(lx+lw/2,ly+lh/2,8,lx+lw/2,ly+lh/2,lw*0.9);
    const haloAlpha=0.14+urgencyFeedbackStage*0.055+Math.sin(_now*0.012)*0.04;
    halo.addColorStop(0,`rgba(255,210,60,${haloAlpha.toFixed(3)})`);
    halo.addColorStop(1,"rgba(255,70,30,0)");
    ctx.fillStyle=halo; ctx.fillRect(lx-lw*0.5,ly-lh*0.7,lw*2,lh*2.4);
  }

  // --- Тень под лотком ---
  ctx.shadowColor = isBasement ? "rgba(0,0,0,0.70)" : "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 6;

  // --- Корпус лотка (скруглённый) ---
  ctx.fillStyle = bodyColor;
  ctx.beginPath(); ctx.roundRect(lx, ly + 10, lw, lh - 10, r); ctx.fill();

  // Сбрасываем тень для внутренних деталей
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // --- Бортик / ободок (выступает по бокам) ---
  ctx.fillStyle = rimColor;
  ctx.beginPath(); ctx.roundRect(lx - 5, ly, lw + 10, 18, r); ctx.fill();

  if (isBasement) {
    ctx.strokeStyle = "#ffcf7e";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, r); ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(255,220,150,0.28)";
    ctx.beginPath(); ctx.roundRect(lx + 4, ly + 2, lw - 8, 6, 4); ctx.fill();
  }

  // --- Наполнитель — скруглённый прямоугольник внутри ---
  ctx.fillStyle = sandColor;
  ctx.beginPath(); ctx.roundRect(lx + 7, ly + 18, lw - 14, lh - 28, 7); ctx.fill();

  // Текстура наполнителя — несколько тёмных точек
  ctx.fillStyle = dotColor;
  const sandDots = [
    [lx + 18, ly + 28], [lx + lw*0.4, ly + 32], [lx + lw*0.65, ly + 26],
    [lx + lw*0.3, ly + lh - 20], [lx + lw*0.7, ly + lh - 18],
    [lx + lw*0.5, ly + lh*0.55],
  ];
  for (const [dx, dy] of sandDots) {
    ctx.beginPath(); ctx.ellipse(dx, dy, 5, 3, 0.4, 0, Math.PI * 2); ctx.fill();
  }

  // Блик на наполнителе — светлая полоска сверху
  ctx.fillStyle = sandShine;
  ctx.beginPath(); ctx.roundRect(lx + 12, ly + 20, lw - 24, 7, 4); ctx.fill();

  if (isPooping && poopProgress > 0) {
    const poopTime=getRunPoopTime(DIFF[difficulty].poopTime);
    const ratio=clamp(poopProgress/poopTime,0,1);
    ctx.save();
    ctx.globalAlpha=0.32+ratio*0.38;
    ctx.strokeStyle=isBasement ? "#8e7a52" : "#9a6b35";
    ctx.lineWidth=2;
    for (let i=0;i<3;i++) {
      const wave=((_now*0.025+i*13)%30)/30;
      ctx.beginPath();
      ctx.ellipse(lx+lw/2,ly+lh*0.58,10+wave*lw*0.27,4+wave*7,0,Math.PI*0.08,Math.PI*0.92);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- Плесень (только в подвале) ---
  if (isBasement) {
    const moldSpots = [
      { rx: lw * 0.15, ry: lh * 0.40, rx2: 7, ry2: 4, rot: 0.3  },
      { rx: lw * 0.70, ry: lh * 0.60, rx2: 5, ry2: 3, rot: -0.5 },
      { rx: lw * 0.45, ry: lh * 0.75, rx2: 8, ry2: 3, rot: 0.8  },
      { rx: lw * 0.85, ry: lh * 0.35, rx2: 4, ry2: 4, rot: 0.1  },
    ];
    ctx.fillStyle = "rgba(35,65,25,0.60)";
    for (const m of moldSpots) {
      ctx.save();
      ctx.translate(lx + m.rx, ly + 10 + m.ry);
      ctx.rotate(m.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, m.rx2, m.ry2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Маленькие точки плесени
    ctx.fillStyle = "rgba(50,90,30,0.45)";
    [[lw*0.25, lh*0.50], [lw*0.60, lh*0.30], [lw*0.80, lh*0.65]].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(lx + rx, ly + 10 + ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // --- Паника: красное свечение поверх ---
  if (isPanic) {
    const alpha = 0.25 + Math.sin(_now * 0.015) * 0.15;
    ctx.fillStyle = `rgba(255,40,40,${alpha})`;
    ctx.beginPath(); ctx.roundRect(lx - 5, ly, lw + 10, lh + 4, r); ctx.fill();
  }

  // --- Подпись ---
  if (gameState !== GameState.PLAYING) {
    ctx.restore();
    return;
  }
  setFont("bold 12px Arial");
  ctx.textAlign = "center";
  if (!isPooping) {
    // Подпись внутри лотка не перекрывает HUD на последнем ряду или проход в лабиринте.
    const cx = litterBox.x + litterBox.width / 2;
    const cy = litterBox.y + litterBox.height / 2 + 4;
    const locked = isTutorialActive() && tutorialState.stage === 1 && !tutorialState.comboDone;
    const litterLabel = locked ? "🔒 Сначала COMBO" : "🐾 Лоток";
    const width = locked ? 138 : 64;
    ctx.fillStyle = "#fff1ce";
    ctx.beginPath(); ctx.roundRect(cx - width/2, cy - 12, width, 24, 8); ctx.fill();
    ctx.fillStyle = "#49303a";
    ctx.fillText(litterLabel, cx, cy + 4);
  }

  ctx.restore();

  // --- Прогресс-бар покакания ---
  if (isPooping && poopProgress > 0) {
    const poopTime = getRunPoopTime(DIFF[difficulty].poopTime);
    const ratio = poopProgress / poopTime;
    const bw = lw + 10;
    const bx = lx - 5;
    const by = litterBox.y + litterBox.height - 14;
    const bh = 10;

    // Фон бара
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 5); ctx.fill();

    // Заполнение с пульсацией
    const pulse2 = 0.7 + Math.sin(_now * 0.02) * 0.3;
    ctx.fillStyle = ratio > 0.86
      ? `rgba(255,128,42,${pulse2})`
      : `rgba(139,69,19,${pulse2})`;
    ctx.beginPath(); ctx.roundRect(bx, by, bw * ratio, bh, 5); ctx.fill();

    // Блик на баре
    const shineWidth=Math.max(0,bw*ratio-4);
    if (shineWidth>0) {
      ctx.fillStyle="rgba(255,200,100,0.25)";
      ctx.beginPath(); ctx.roundRect(bx+2,by+1,shineWidth,4,3); ctx.fill();
    }

    setFont("16px Arial");
    ctx.textAlign = "center";
    ctx.fillText(ratio>0.84 ? "💩 ПОЧТИ!" : "💩",litterBox.x+litterBox.width/2,by-3);
  }

  ctx.textAlign = "left";
}

// ===== HUD =====
function _drawHudEffectChip(x, y, emoji, seconds, color) {
  const w = 64, h = 24;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.24)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.globalAlpha = 0.58;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  ctx.globalAlpha = 1;
  setFont("bold 13px Arial");
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.fillText(emoji+" "+seconds+"с", x+w/2, y+17);
  ctx.restore();
}

function drawUI() {
  const p = currentLocation.palette;
  const urgeRatio = player.urge / player.maxUrge;
  const panic = urgeRatio > 0.75;
  const tutorial = isTutorialActive();
  const dockX = 14;
  const dockY = WORLD.height - WORLD.floorHeight + 8;
  const dockW = WORLD.width - dockX * 2;
  const dockH = WORLD.floorHeight - 16;
  const panelColor = p.ui || "rgba(30,20,10,0.72)";
  const panelR = 16;

  // На touch нижние углы заняты джойстиком и кнопкой выстрела.
  // Фон остаётся единым, а полезный контент живёт в центральном safe corridor.
  const contentLeft = IS_MOBILE ? 244 : dockX + 18;
  const contentRight = IS_MOBILE ? 970 : dockX + dockW - 18;
  const topY = dockY + 25;
  const infoFont = IS_MOBILE ? "bold 17px Arial" : "bold 15px Arial";

  // Тёмная подложка сохраняет контраст, цвет комнаты остаётся в верхнем слое.
  ctx.fillStyle = "#302331";
  ctx.beginPath(); ctx.roundRect(dockX, dockY, dockW, dockH, panelR); ctx.fill();
  ctx.fillStyle = panelColor;
  ctx.beginPath(); ctx.roundRect(dockX, dockY, dockW, dockH, panelR); ctx.fill();
  const hudFrame = getSelectedHudFrame();
  ctx.strokeStyle = hudFrame === "gold" ? "rgba(255,213,79,0.78)"
    : hudFrame === "danger" ? "rgba(255,82,120,0.82)"
    : "rgba(255,232,186,0.36)";
  ctx.lineWidth = hudFrame === "classic" ? 1 : 2;
  ctx.beginPath(); ctx.roundRect(dockX+0.5, dockY+0.5, dockW-1, dockH-1, panelR); ctx.stroke();
  ctx.fillStyle = p.detail || p.accent || "#ffdfac";
  ctx.globalAlpha = 0.42;
  ctx.beginPath(); ctx.roundRect(dockX+16, dockY+1, dockW-32, 2, 1); ctx.fill();
  ctx.globalAlpha = 1;

  // Верхняя строка: жизни → контекст → счёт → эффекты → режим.
  let infoX = contentLeft;
  if (!tutorial) {
    const lifeSize = 20;
    const useImg = typeof lifeImage !== "undefined" && lifeImage.complete && lifeImage.naturalWidth > 0;
    if (useImg) ctx.drawImage(lifeImage, infoX, topY-lifeSize+4, lifeSize, lifeSize);
    else {
      setFont("19px Arial");
      ctx.textAlign = "left";
      ctx.fillText("🐱", infoX, topY+4);
    }
    ctx.fillStyle = "#fff";
    setFont(infoFont);
    ctx.textAlign = "left";
    ctx.fillText("×"+lives, infoX+32, topY);
    infoX += 78;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath(); ctx.moveTo(infoX-14, dockY+11); ctx.lineTo(infoX-14, dockY+31); ctx.stroke();
  }

  ctx.fillStyle = "#fff";
  setFont(infoFont);
  ctx.textAlign = "left";
  const locationAlpha = levelMessageTimer > 0 ? 1 : 0.84;
  const progression = currentLevelProgression || getLevelProgression(level);
  const actLabel = progression.actStep + "/" + progression.actLength;
  ctx.globalAlpha = locationAlpha;
  const locationText = tutorial
    ? "🎓 "+(tutorialState.stage+1)+"/3 · "+TUTORIAL_STAGES[tutorialState.stage].title
    : (currentLocation.icon || "📍")+" "+currentLocation.name+" · "+actLabel+" · Уровень "+level+
      (runMode === "campaign" ? "/"+RUN.campaignLevels : " ∞");
  const surge = chaosSurge?.pill ? chaosSurge : null;
  if (surge) {
    const warning = surge.tick < 0;
    const ticks = warning ? -surge.tick : SURGE_DURATION_TICKS - surge.tick;
    const seconds = (Math.ceil(ticks / 6) / 10).toFixed(1).replace(".", ",");
    ctx.globalAlpha = 1;
    ctx.fillStyle = warning ? "#ffd784" : "#ffac91";
    ctx.fillText("Рост ×2 "+(warning ? "через " : "ещё ")+seconds+" с", infoX, topY, IS_MOBILE ? 230 : 380);
  } else {
    ctx.fillText(locationText, infoX, topY, IS_MOBILE && !tutorial ? 230 : 380);
  }
  ctx.globalAlpha = 1;

  if (!tutorial) {
    ctx.fillStyle = "#ffd54f";
    setFont(infoFont);
    ctx.textAlign = "center";
    ctx.fillText("СЧЁТ  "+score, IS_MOBILE ? 620 : WORLD.width/2, topY, 104);
  }

  let effectX = 690;
  const effectY = dockY + 8;
  if (speedBoostTimer > 0) {
    _drawHudEffectChip(effectX, effectY, "🐟", Math.ceil(speedBoostTimer/60), "#4fc3f7");
    effectX += 80;
  }
  if (yarnFreezeTimer > 0) {
    _drawHudEffectChip(effectX, effectY, "🧶", Math.ceil(yarnFreezeTimer/60), "#ce93d8");
    effectX += 80;
  }
  if (catnipTimer > 0) {
    _drawHudEffectChip(effectX, effectY, "🌿", Math.ceil(catnipTimer/60), "#80cbc4");
  }

  const modeText = tutorial
    ? (IS_MOBILE ? "🎓" : "🎓 ОБУЧЕНИЕ")
    : IS_MOBILE
      ? (difficulty === "chaos" ? "😈" : "😼")
      : progression.modifier
        ? DIFF[difficulty].label+" · "+progression.modifier.label
        : DIFF[difficulty].label;
  ctx.fillStyle = "#f4e3cb";
  setFont("bold 13px Arial");
  ctx.textAlign = "right";
  const effectsRight = 690 + 2 * 80 + 64;
  ctx.fillText(modeText, contentRight, topY, contentRight - effectsRight - 20);

  // Нижняя строка: отдельный label, полноширинный bar и стабильный процент.
  const barY = dockY + 49;
  const barH = 15;
  const labelW = IS_MOBILE ? 128 : 116;
  const percentW = IS_MOBILE ? 66 : 60;
  const barX = contentLeft + labelW;
  const barW = contentRight - percentW - barX;

  ctx.fillStyle = panic ? "#ffb59f" : "#fff1ce";
  setFont(IS_MOBILE ? "bold 16px Arial" : "bold 14px Arial");
  ctx.textAlign = "left";
  ctx.fillText(surge ? "БЕРИ 💊" : (panic ? "😱 " : "💩 ")+"ХОЧЕТСЯ", contentLeft, barY+13);

  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath(); ctx.roundRect(barX,barY,barW,barH,barH/2); ctx.fill();

  let barColor;
  if (urgeRatio < 0.5)       barColor = "#86c58a";
  else if (urgeRatio < 0.75) barColor = "#f3bd61";
  else                        barColor = "#ff785e";

  const fillW = barW * urgeRatio;
  if (fillW > 0) {
    ctx.fillStyle = barColor;
    ctx.beginPath(); ctx.roundRect(barX, barY, fillW, barH, barH/2); ctx.fill();
  }

  ctx.strokeStyle = "rgba(255,255,255,0.20)";
  ctx.lineWidth = 1;
  const marker50X = Math.round(barX + barW * 0.5) + 0.5;
  const marker75X = Math.round(barX + barW * 0.75) + 0.5;
  ctx.beginPath(); ctx.moveTo(marker50X, barY+3); ctx.lineTo(marker50X, barY+barH-3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(marker75X, barY+3); ctx.lineTo(marker75X, barY+barH-3); ctx.stroke();

  if (panic) {
    ctx.strokeStyle = `rgba(255,186,122,${0.62+Math.sin(_now*0.015)*0.32})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(barX-2, barY-2, barW+4, barH+4, (barH+4)/2); ctx.stroke();
  }

  ctx.fillStyle = panic ? "#ffb59f" : "#fff";
  setFont(IS_MOBILE ? "bold 16px Arial" : "bold 14px Arial");
  ctx.textAlign = "right";
  ctx.fillText(Math.floor(urgeRatio*100)+"%", contentRight, barY+13);
  ctx.textAlign = "left";
}

function drawLocationRuleBanner() {
  if (gameState !== GameState.PLAYING) return;
  if (locationRuleState.kitchenBlockedPulse > 0) {
    ctx.save();
    const alpha = Math.min(1, locationRuleState.kitchenBlockedPulse / 8);
    ctx.globalAlpha = alpha;
    const center = clamp(player.x + player.size / 2, 98, WORLD.width - 98);
    const top = player.y < 60 ? player.y + player.size + 16 : player.y - 44;
    ctx.fillStyle = "rgba(70,25,12,0.88)";
    ctx.beginPath(); ctx.roundRect(center - 86, top, 172, 28, 12); ctx.fill();
    ctx.fillStyle = "#ffe0a8";
    setFont("bold 12px Arial");
    ctx.textAlign = "center";
    ctx.fillText("СНАЧАЛА СПРЯЧЬСЯ", center, top + 19);
    ctx.restore();
  }

  if (!shouldShowLocationRuleBanner()) return;
  const rule = currentLocation.rule;
  if (!rule) return;

  // Не прячем кота или преследователя под подсказкой в первые секунды.
  const behindBanner = (x, y) => x > 250 && x < 950 && y < 136;
  if (behindBanner(player.x + player.size/2, player.y + player.size/2) ||
      (owner.active && behindBanner(owner.x + owner.width/2, owner.y + owner.height/2))) return;

  const fadeIn = clamp((180 - levelMessageTimer) / 18, 0, 1);
  const fadeOut = clamp(levelMessageTimer / 24, 0, 1);
  const alpha = Math.min(fadeIn, fadeOut);
  const w = 620;
  const h = 82;
  const x = (WORLD.width - w) / 2;
  const y = 14;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = currentLocation.key === "country"
    ? "rgba(45,14,60,0.90)"
    : (currentLocation.palette.ui || "rgba(25,20,15,0.88)");
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = currentLocation.key === "country" ? "#f4d35e" : "rgba(255,255,255,0.34)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();

  ctx.fillStyle = "#fff";
  setFont("bold 22px Arial");
  ctx.textAlign = "center";
  ctx.fillText((currentLocation.icon || "📍") + "  " + getLocationRuleBannerTitle(), WORLD.width / 2, y + 32);
  ctx.fillStyle = currentLocation.key === "country" ? "#ffe888" : "rgba(255,255,255,0.78)";
  setFont("14px Arial");
  ctx.fillText(rule.hint, WORLD.width / 2, y + 66);
  ctx.restore();
}

// ===== СТАРТОВЫЙ ЭКРАН =====
const SCREEN_INK = "#302331";
const SCREEN_PAPER = "#fff1ce";
const SCREEN_HONEY = "#ffcf74";
const SCREEN_MUTED = "#e2cbc0";

function _screenTitle(title, y, size, color = SCREEN_HONEY) {
  ctx.save();
  ctx.textAlign = "center";
  setFont("900 " + size + "px Arial");
  ctx.shadowColor = "#251628";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = Math.round(4 * canvas.height / WORLD.height);
  ctx.fillStyle = color;
  ctx.fillText(title, WORLD.width/2, y, 992);
  ctx.restore();
}

function _screenPanel(target, selected = false, primary = false) {
  const { x, y, w, h } = target;
  const radius = Math.min(18, h / 3);
  const hover = target.type && startMenuHover === _startMenuTargetId(target);
  const edge = selected || primary ? SCREEN_HONEY : "#997681";
  const fill = primary ? SCREEN_HONEY : selected ? "#684145" : "#493341";
  ctx.fillStyle = primary ? "#b56739" : "#241929";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x+1, y+1, w-2, h-6, radius-1); ctx.fill();
  ctx.strokeStyle = hover ? SCREEN_PAPER : edge;
  ctx.lineWidth = hover || selected ? 3 : 1.5;
  ctx.beginPath(); ctx.roundRect(x+1.5, y+1.5, w-3, h-3, radius-1.5); ctx.stroke();
  ctx.fillStyle = primary ? "#fff3c2" : "#ffe4c342";
  ctx.beginPath(); ctx.roundRect(x+18, y+6, w-36, 2, 1); ctx.fill();
}

function _drawScreenButton(target, label, options = {}) {
  const secondary = target.type === "menu" || target.type === "exitTutorial";
  _screenPanel(target, false, !secondary);
  if (target.type === "play") {
    ctx.strokeStyle = "rgba(255,244,204," + (.48 + .32 * Math.sin(_now * .003)) + ")";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(target.x+6,target.y+6,target.w-12,target.h-15,12); ctx.stroke();
  }
  setFont(options.font || "bold 22px Arial");
  ctx.fillStyle = secondary ? SCREEN_PAPER : SCREEN_INK;
  ctx.textAlign = "center";
  ctx.fillText(label, target.x+target.w/2, target.y+target.h/2+8, target.w-32);
}

// Доски и следы остаются по краям, под текстом нет подвижной фактуры.
function _drawMenuRoom() {
  const bg = ctx.createLinearGradient(0,0,0,WORLD.height);
  bg.addColorStop(0,"#503245");
  bg.addColorStop(.64,SCREEN_INK);
  bg.addColorStop(1,"#251e30");
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,WORLD.width,WORLD.height);
  ctx.save();
  ctx.fillStyle = "#ffdeb60a";
  for (let x=0; x<WORLD.width; x+=80) ctx.fillRect(x,0,2,520);
  ctx.fillRect(0,517,WORLD.width,6);
  for (let y=527; y<WORLD.height; y+=44) {
    ctx.fillRect(0,y,WORLD.width,2);
    for (let x=y%88*3; x<WORLD.width; x+=295) ctx.fillRect(x,y,2,44);
  }
  for (const [x,y,angle] of [[48,618,.7],[136,602,.84],[173,525,.9],[1020,513,2],[1080,569,2.4],[1160,581,2.1]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.fillStyle = "#e6af8e30";
    ctx.beginPath(); ctx.ellipse(0,7,13,10,0,0,Math.PI*2); ctx.fill();
    for (const dx of [-15,-5,5,15]) {
      ctx.beginPath(); ctx.ellipse(dx,Math.abs(dx)*.55-16,4,6,dx*.026,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }
  // Небольшие парные следы когтей на обоях.
  ctx.strokeStyle = "#ebb28744";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const x of [165,1000]) for (let i=0; i<3; i++) {
    ctx.beginPath(); ctx.moveTo(x+i*15,101+i*6); ctx.lineTo(x+i*15-16,145+i*3); ctx.stroke();
  }
  ctx.restore();
}

function drawStartScreen() {
  _drawMenuRoom();
  ctx.save();
  ctx.textAlign = "center";
  _screenTitle("🐱 CAT POOP GAME", START_MENU_LAYOUT.titleY, 56);

  setFont("bold 21px Arial"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText("Доведи кота до лотка — пока не поздно!", WORLD.width/2, START_MENU_LAYOUT.subtitleY);

  if (gameMode !== "tutorial") {
    const record = getRunRecord("endless", difficulty);
    setFont("bold 17px Arial"); ctx.fillStyle = SCREEN_HONEY;
    ctx.fillText("🏆 "+DIFF[difficulty].label+" · Рекорд "+record.highScore+
      " · Лучший уровень "+record.bestLevel, WORLD.width/2, START_MENU_LAYOUT.recordY, 1000);
  }

  setFont("16px Arial"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText("Поймано: "+stats.totalCaught+"  ·  Аварий: "+stats.totalAccidents+
    "  ·  Выстрелов: "+stats.totalPoops+"  ·  Журнал: "+runProfile.unlocks.locations.length+"/6"+
    "  ·  Достижения: "+runProfile.unlocks.achievements.length+"/"+ACHIEVEMENTS.length,
    WORLD.width/2, START_MENU_LAYOUT.statsY, 1000);

  setFont("bold 19px Arial"); ctx.fillStyle = SCREEN_HONEY;
  ctx.fillText("←  РЕЖИМ  →", WORLD.width/2, START_MENU_LAYOUT.modeLabelY);

  const diffs = [
    {key:"tutorial", label:"🎓 Обучение", desc:"3 постановочных экрана"},
    {key:"normal", label:DIFF.normal.label, desc:"Плавная вкатка"},
    {key:"chaos", label:DIFF.chaos.label, desc:"Быстро, жарко, агрессивно"},
  ];
  diffs.forEach((d, i) => {
    const sel = gameMode === d.key;
    const card = START_MENU_LAYOUT.modes[i];
    const bx = card.x, by = card.y, bw = card.w;
    _screenPanel(card, sel);
    setFont("bold 21px Arial"); ctx.fillStyle = sel ? SCREEN_HONEY : SCREEN_PAPER;
    ctx.fillText(d.label, bx+bw/2, by+38, bw-32);
    setFont(IS_MOBILE ? "18px Arial" : "16px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText(d.desc, bx+bw/2, by+70, bw-32);
  });

  _drawScreenButton(START_MENU_LAYOUT.play, "▶  ИГРАТЬ", { font:"bold 26px Arial" });
  if (!IS_MOBILE) {
    setFont("17px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("←/→ — режим  ·  Enter — играть", WORLD.width/2, START_MENU_LAYOUT.primaryHintY);
    setFont("16px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("1/2/3 — быстрый выбор  ·  M — "+(muted ? "🔇 выкл" : "🔊 вкл"),
      WORLD.width/2, START_MENU_LAYOUT.secondaryHintY);
  }

  ctx.restore();
}

function _drawActCompleteContent() {
  const report = currentActReport;
  if (!report) return;
  const cx = WORLD.width / 2;

  _screenTitle("АКТ "+report.actNumber+" ПРОЙДЕН · РАНГ "+report.rank, 70, 42);

  const metrics = [
    ["⏱ ВРЕМЯ", report.seconds+" сек"],
    ["💩 СРОЧНОСТЬ", report.avgUrge+"% в среднем"],
    ["🎯 ТОЧНОСТЬ", report.shots ? report.accuracy+"% · "+report.hits+"/"+report.shots : "Без выстрелов"],
    ["💔 ЖИЗНИ", "Потеряно "+report.livesLost],
    ["🎁 РИСК", "Бонусов "+report.riskyBonuses],
  ];
  const metricW = 180, metricH = 71, metricGap = 16;
  const metricStart = (WORLD.width - (metrics.length*metricW + (metrics.length-1)*metricGap))/2;
  metrics.forEach((metric, i) => {
    const x = metricStart + i*(metricW+metricGap);
    _screenPanel({ x, y:101, w:metricW, h:metricH });
    setFont("bold 14px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText(metric[0], x+metricW/2, 125);
    setFont("bold 16px Arial"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText(metric[1], x+metricW/2, 153, metricW-32);
  });

  if (currentHabitChoices.length === 0) {
    setFont("bold 28px Arial"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText("Все привычки достигли V уровня", cx, 260);
    _drawScreenButton(SCREEN_UI_LAYOUT.actContinue, "▶ ПРОДОЛЖИТЬ");
    return;
  }

  setFont("bold 23px Arial"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText("ВЫБЕРИ ОДНУ КОШАЧЬЮ ПРИВЫЧКУ", cx, 210);
  setFont("16px Arial"); ctx.fillStyle = SCREEN_MUTED;
  const numbers = currentHabitChoices.map((_, i) => i+1).join(" / ");
  const shortcut = currentHabitChoices.length === 1 ? "Enter или 1 — подтвердить"
    : "← / → — выбрать  ·  Enter — подтвердить  ·  " + numbers + " — сразу";
  ctx.fillText(IS_MOBILE ? "Коснись карточки — привычка останется до конца забега" : shortcut, cx, 244);

  const habitTargets = getActHabitCardTargets(currentHabitChoices.length);
  currentHabitChoices.forEach((habit, i) => {
    const target = habitTargets[i];
    const { x, y, w:cardW } = target;
    const selected = i === actHabitSelectionIndex;
    const nextLevel = getHabitLevel(habit.key) + 1;
    const tier = getHabitTier(habit, nextLevel);
    _screenPanel(target, selected);
    setFont("32px Arial"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText(habit.icon, x+cardW/2, y+46);
    setFont("bold 18px Arial"); ctx.fillStyle = SCREEN_HONEY;
    ctx.fillText(habit.title, x+cardW/2, y+82, cardW-32);
    setFont("bold 14px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("УРОВЕНЬ "+getHabitLevelLabel(nextLevel)+" / "+getHabitLevelLabel(RUN.maxHabitLevel), x+cardW/2, y+108, cardW-32);
    setFont("bold 16px Arial"); ctx.fillStyle = "#abf3ba";
    ctx.fillText("+ "+tier.benefit, x+cardW/2, y+135, cardW-32);
    setFont("16px Arial"); ctx.fillStyle = "#ffb59f";
    ctx.fillText("− "+tier.cost, x+cardW/2, y+162, cardW-32);
    ctx.fillStyle = selected ? SCREEN_HONEY : SCREEN_INK;
    ctx.beginPath(); ctx.roundRect(x+68,y+179,cardW-136,30,16); ctx.fill();
    setFont("bold 16px Arial"); ctx.fillStyle = selected ? SCREEN_INK : SCREEN_HONEY;
    ctx.fillText(IS_MOBILE ? "ВЫБРАТЬ" : (i+1)+" — ВЫБРАТЬ", x+cardW/2, y+200);
  });

  const chosen = getHabitProgressSummary();
  setFont("16px Arial"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText(chosen ? "Уже в характере: "+chosen : "Пока привычек нет", cx, 535);
}

function _formatRunTime(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return minutes+":"+seconds;
}

function _drawVictoryContent() {
  const cx = WORLD.width/2;
  const finalReport = currentActReport;
  _screenTitle("🎉 ЗАБЕГ ЗАВЕРШЁН!", 105, 58);
  setFont("bold 23px Arial"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText("Кот пережил пять актов и покорил Дачу", cx, 145);

  setFont("bold 24px Arial"); ctx.fillStyle = SCREEN_HONEY;
  ctx.fillText("СЧЁТ "+score+"   ·   ВРЕМЯ "+_formatRunTime(simulationTimeMs)+
    "   ·   ФИНАЛЬНЫЙ РАНГ "+(finalReport ? finalReport.rank : "—"), cx, 200);
  const ranks = runActReports.map(report => report.rank).join("  ·  ");
  setFont("17px Arial"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText("Ранги актов: "+ranks, cx, 238, 1000);

  const habits = getHabitProgressSummary();
  setFont("15px Arial"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText(habits ? "Характер забега: "+habits : "Забег пройден без привычек", cx, 278);

  _screenPanel({ x:cx-330, y:314, w:660, h:100 }, true);
  setFont("bold 22px Arial"); ctx.fillStyle = SCREEN_HONEY;
  const saved = canSaveProgress();
  ctx.fillText(saved ? "🎁 НАГРАДЫ ПЕРВОГО КРУГА ОТКРЫТЫ" : "ЗАБЕГ ВНЕ ЗАЧЁТА", cx, 349);
  setFont("16px Arial"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText(saved ? "Новые следы лап и рамка HUD уже выбраны" : "Рекорды и награды остались прежними", cx, 382);

  setFont("14px monospace"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText("Seed: "+globalSeed, cx, 444);
  if (saved && score >= getRunRecord("campaign", difficulty).highScore && score > 0) {
    setFont("bold 20px Arial"); ctx.fillStyle = SCREEN_HONEY;
    ctx.fillText("🏆 ЛУЧШИЙ РЕЗУЛЬТАТ ЭТОГО ФОРМАТА", cx, IS_MOBILE ? 486 : 516);
  }

  _drawScreenButton(SCREEN_UI_LAYOUT.replay, "↻ ПОВТОРИТЬ", { font:"bold 20px Arial" });
  _drawScreenButton(SCREEN_UI_LAYOUT.menu, "↩ В МЕНЮ", { font:"bold 20px Arial" });
}

// ===== ОВЕРЛЕЙ КОНЦА =====
function drawOverlay() {
  if ((gameState === GameState.ACCIDENT ||
       (gameState === GameState.LIFE_LOST && lifeLostReason === "accident")) && puddleAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = puddleAlpha * 0.55;
    ctx.fillStyle = "#8B4513";
    ctx.beginPath(); ctx.ellipse(player.x+player.size/2, player.y+player.size, 80, 30, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = "rgba(32,19,34,0.82)"; ctx.fillRect(0,0,WORLD.width,WORLD.height);

  ctx.save(); ctx.textAlign = "center";
  const cx = WORLD.width/2, cy = WORLD.height/2;

  if (gameState === GameState.ACT_COMPLETE) {
    _drawActCompleteContent();
    ctx.restore();
    return;
  }

  if (gameState === GameState.PAUSED) {
    _screenTitle("⏸ ПАУЗА", cy - 70, 72);

    setFont("bold 28px Arial");
    ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText(pauseReason === "manual" ? "Кот терпит. Пока что." : "Игра остановлена — фокус потерян.", cx, cy - 15);

    setFont("20px Arial");
    ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Срочность, хозяин, препятствия и таймеры заморожены", cx, cy + 25);
    ctx.fillText(IS_MOBILE ? "Нажми ▶, чтобы продолжить" : "Enter / Esc / P — продолжить", cx, cy + 62);
    if (isTutorialActive()) {
      const seen = getTutorialPauseLegend();
      setFont("16px Arial");
      ctx.fillStyle = SCREEN_MUTED;
      ctx.fillText(seen.length > 0 ? "Встречено: "+seen.join("  ·  ") : "Бонусы откроются на третьем экране", cx, cy + 98);
      _drawScreenButton(SCREEN_UI_LAYOUT.pauseExitTutorial, "↩ В МЕНЮ", {
        font:"bold 20px Arial",
      });
    }
    _drawScreenButton(SCREEN_UI_LAYOUT.pauseResume, "▶ ПРОДОЛЖИТЬ");
    ctx.restore();
    return;
  }

  if (gameState === GameState.LIFE_LOST) {
    const reason = lifeLostReason === "caught" ? "😾 Поймали!" : "💩 Авария!";
    _screenTitle(reason, cy - 70, 64, "#ff997b");

    setFont("bold 36px Arial"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText("💔 −1 жизнь", cx, cy - 10);

    const lifeIconSize = 30;
    const lifeGap = 12;
    const lifeSlots = 9;
    const totalW = lifeSlots * lifeIconSize + (lifeSlots - 1) * lifeGap;
    const lifeStartX = cx - totalW / 2;
    const useImg = typeof lifeImage !== "undefined" && lifeImage.complete && lifeImage.naturalWidth > 0;
    for (let i = 0; i < lifeSlots; i++) {
      const lx = lifeStartX + i * (lifeIconSize + lifeGap);
      ctx.globalAlpha = i < lives ? 1.0 : 0.22;
      if (useImg) {
        ctx.drawImage(lifeImage, lx, cy + 20, lifeIconSize, lifeIconSize);
      } else {
        setFont(lifeIconSize + "px Arial");
        ctx.fillText("🐱", lx, cy + 20 + lifeIconSize - 2);
      }
    }
    ctx.globalAlpha = 1.0;

    const secsLeft = Math.ceil(lifeLostTimer / 60);
    setFont("20px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Продолжаем через " + secsLeft + "с...", cx, cy + 80);

    _drawScreenButton(SCREEN_UI_LAYOUT.lifeLostContinue, "▶ ПРОДОЛЖИТЬ");
    ctx.restore();
    return;
  }

  if (gameState === GameState.WIN) {
    _drawVictoryContent();
    ctx.restore();
    return;
  }

  if (gameState === GameState.TUTORIAL_COMPLETE) {
    _screenTitle("🎓 ОБУЧЕНИЕ ПРОЙДЕНО", cy-70, 56);
    setFont("20px Arial"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Основным режимом выбран "+DIFF.normal.label, cx, cy);
    _drawScreenButton(SCREEN_UI_LAYOUT.tutorialContinue, "▶ ПРОДОЛЖИТЬ", {
      font:"bold 24px Arial",
    });
  } else {
    const accident = gameState === GameState.ACCIDENT;
    const title = gameState === GameState.LOSE ? "ЗАБЕГ ОКОНЧЕН" : accident ? "💩 АВАРИЯ!" : "😾 ПОЙМАЛИ!";
    _screenTitle(title, cy-60, 64, "#ff997b");

    setFont("bold 24px Arial"); ctx.fillStyle = SCREEN_PAPER;
    const failureRecord = canSaveProgress() && score >= stats.highScore && score > 0;
    ctx.fillText("Счёт "+score+" · "+runProgressLabel()+(failureRecord ? " · 🏆 Новый рекорд" : ""), cx, cy);
    setFont("20px Arial"); ctx.fillStyle = "#ffccbc";
    ctx.fillText(getRunFailureTip(), cx, cy+54);
    setFont("16px monospace"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Seed: "+globalSeed, cx, cy+104);

    _drawScreenButton(SCREEN_UI_LAYOUT.replay, "↻ ПОВТОРИТЬ", { font:"bold 20px Arial" });
    _drawScreenButton(SCREEN_UI_LAYOUT.menu, "↩ В МЕНЮ", { font:"bold 20px Arial" });
  }

  ctx.restore();
}

// ===== КОНТЕКСТНЫЕ ПОДСКАЗКИ ОБУЧЕНИЯ =====
function drawTutorialGuidance() {
  if (!isTutorialActive() || gameState !== GameState.PLAYING) return;

  const prompt = getTutorialPrompt();
  if (prompt) {
    const boxW = IS_MOBILE ? 680 : 760;
    const boxX = (WORLD.width - boxW) / 2;
    ctx.save();
    ctx.fillStyle = SCREEN_INK;
    ctx.beginPath(); ctx.roundRect(boxX, 8, boxW, 40, 18); ctx.fill();
    ctx.strokeStyle = tutorialState.bannerTimer > 90 ? SCREEN_HONEY : "rgba(255,255,255,0.24)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(boxX, 8, boxW, 40, 18); ctx.stroke();
    setFont("bold 18px Arial");
    ctx.fillStyle = SCREEN_PAPER;
    ctx.textAlign = "center";
    ctx.fillText(prompt, WORLD.width / 2, 34, boxW-32);
    ctx.restore();
  }

  if (tutorialState.stage === 2) {
    for (const bonus of bonuses) {
      if (!bonus.alive || !bonus.tutorialLabel) continue;
      const meta = BONUS_TYPES[bonus.type];
      ctx.save();
      setFont("bold 13px Arial");
      ctx.textAlign = "center";
      ctx.fillStyle = SCREEN_INK;
      ctx.beginPath(); ctx.roundRect(bonus.x-76, bonus.y-43, 152, 24, 10); ctx.fill();
      ctx.fillStyle = meta.color;
      ctx.fillText(meta.emoji+" "+meta.label, bonus.x, bonus.y-26, 128);
      ctx.restore();
    }
  }
}
