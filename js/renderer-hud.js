// ==========================================
// RENDERER-HUD — litter box, HUD, start screen, overlay
// ==========================================

// ===== ЛОТОК =====
function _litterPaw(x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 5, 7.5, 5.5, 0, 0, Math.PI*2);
  for (const side of [-1, 1]) {
    ctx.moveTo(side*8.5, -2);
    ctx.ellipse(side*8.5, -2, 2.5, 3.5, side*0.4, 0, Math.PI*2);
    ctx.moveTo(side*3.5, -7);
    ctx.ellipse(side*3.5, -7, 2.7, 3.8, side*0.2, 0, Math.PI*2);
  }
  ctx.fill();
  ctx.restore();
}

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

  // --- Метка цели ---
  if (gameState !== GameState.PLAYING) {
    ctx.restore();
    return;
  }
  if (!isPooping) {
    const cx = litterBox.x + litterBox.width / 2;
    const cy = litterBox.y + litterBox.height / 2 + 4;
    const locked = isTutorialActive() && tutorialState.stage === 1 && !tutorialState.comboDone;
    if (locked) {
      ctx.fillStyle = "#49303a";
      ctx.beginPath(); ctx.roundRect(cx-13,cy-2,26,17,3); ctx.fill();
      ctx.strokeStyle = "#49303a";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx,cy-3,8,Math.PI,Math.PI*2); ctx.stroke();
      ctx.fillStyle = "#ffda60";
      ctx.fillRect(cx-2,cy+3,4,7);
    } else {
      ctx.fillStyle = isBasement ? "#ffdf8a" : "#503024";
      _litterPaw(cx-12, cy+7, -0.24);
      _litterPaw(cx+12, cy-7, 0.24);
    }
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

    setLabelFont("16px");
    ctx.textAlign = "center";
    ctx.fillText(ratio>0.84 ? "💩 ПОЧТИ!" : "💩",litterBox.x+litterBox.width/2,by-3,litterBox.width-8);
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
  setLabelFont(IS_MOBILE ? "bold 16px" : "bold 13px");
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.fillText(emoji+" "+seconds+"с", x+w/2, y+17, w-12);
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

  const contentLeft = dockX + 18;
  const contentRight = dockX + dockW - 18;
  const topY = dockY + 25;
  const infoFont = IS_MOBILE ? "bold 20px" : "bold 15px";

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
      setLabelFont("19px");
      ctx.textAlign = "left";
      ctx.fillText("🐱", infoX, topY+4);
    }
    ctx.fillStyle = "#fff";
    setLabelFont(infoFont);
    ctx.textAlign = "left";
    ctx.fillText("×"+lives, infoX+32, topY);
    infoX += IS_MOBILE ? 92 : 84;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath(); ctx.moveTo(infoX-14, dockY+11); ctx.lineTo(infoX-14, dockY+31); ctx.stroke();
  }

  ctx.fillStyle = "#fff";
  setLabelFont(infoFont);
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
    ctx.fillText("Рост ×2 "+(warning ? "через " : "ещё ")+seconds+" с", infoX, topY, 380);
  } else {
    ctx.fillText(locationText, infoX, topY, 380);
  }
  ctx.globalAlpha = 1;

  if (!tutorial) {
    ctx.fillStyle = "#ffd54f";
    setLabelFont(infoFont);
    ctx.textAlign = "center";
    ctx.fillText("СЧЁТ  "+score, WORLD.width/2, topY, IS_MOBILE ? 156 : 104);
  }

  const effectStart = IS_MOBILE ? 708 : 690;
  let effectX = effectStart;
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
    ? "🎓 ОБУЧЕНИЕ"
    : !IS_MOBILE && progression.modifier
      ? DIFF[difficulty].label+" · "+progression.modifier.label
      : DIFF[difficulty].label;
  ctx.fillStyle = "#f4e3cb";
  setLabelFont(IS_MOBILE ? "bold 17px" : "bold 13px");
  ctx.textAlign = "right";
  const effectsRight = effectStart + 2 * 80 + 64;
  ctx.fillText(modeText, contentRight, topY, contentRight - effectsRight - 20);

  // Нижняя строка: отдельный label, полноширинный bar и стабильный процент.
  const barY = dockY + 49;
  const barH = 15;
  const labelW = IS_MOBILE ? 160 : 120;
  const percentW = IS_MOBILE ? 88 : 68;
  const barX = contentLeft + labelW;
  const barW = contentRight - percentW - barX;

  ctx.fillStyle = panic ? "#ffb59f" : "#fff1ce";
  setLabelFont(IS_MOBILE ? "bold 20px" : "bold 14px");
  ctx.textAlign = "left";
  ctx.fillText(surge ? "БЕРИ 💊" : (panic ? "😱 " : "💩 ")+"ХОЧЕТСЯ", contentLeft, barY+13, labelW-20);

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
  setLabelFont(IS_MOBILE ? "bold 20px" : "bold 14px");
  ctx.textAlign = "right";
  ctx.fillText(Math.floor(urgeRatio*100)+"%", contentRight, barY+13, percentW-20);
  ctx.textAlign = "left";
}

function drawLocationRuleBanner() {
  if (gameState !== GameState.PLAYING) return;
  if (locationRuleState.kitchenBlockedPulse > 0) {
    ctx.save();
    const alpha = Math.min(1, locationRuleState.kitchenBlockedPulse / 8);
    ctx.globalAlpha = alpha;
    const { x, y, width, height } = playerLabelBounds();
    ctx.fillStyle = "rgba(70,25,12,0.88)";
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 12); ctx.fill();
    ctx.fillStyle = "#ffe0a8";
    setLabelFont("bold 12px");
    ctx.textAlign = "center";
    ctx.fillText("СНАЧАЛА СПРЯЧЬСЯ", x + width/2, y + 19, width-24);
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
  setLabelFont("bold 22px");
  ctx.textAlign = "center";
  ctx.fillText((currentLocation.icon || "📍") + "  " + getLocationRuleBannerTitle(), WORLD.width / 2, y + 32);
  ctx.fillStyle = currentLocation.key === "country" ? "#ffe888" : "rgba(255,255,255,0.78)";
  setLabelFont("14px");
  ctx.fillText(rule.hint, WORLD.width / 2, y + 66);
  ctx.restore();
}

// ===== СТАРТОВЫЙ ЭКРАН =====
const SCREEN_INK = "#14132d";
const SCREEN_PAPER = "#fff8de";
const SCREEN_HONEY = "#ffda57";
const SCREEN_MUTED = "#c1c5e1";

function _screenTitle(title, y, size, color = SCREEN_HONEY) {
  _arcadeText(title, WORLD.width/2, y-size/2, Math.floor(size/7), color, 992, 1);
}

function _pixelPanel(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x+8, y, w-16, h);
  ctx.fillRect(x+4, y+4, w-8, h-8);
  ctx.fillRect(x, y+8, w, h-16);
}

function _screenPanel(target, selected = false, primary = false) {
  const { x, y, w, h } = target;
  const hover = target.type && startMenuHover === _startMenuTargetId(target);
  const edge = selected || primary ? SCREEN_HONEY : "#636092";
  _pixelPanel(x, y, w, h, primary ? "#ce5736" : selected ? "#b35b38" : "#121025");
  _pixelPanel(x, y, w, h-4, hover ? "#fff" : edge);
  _pixelPanel(x+3, y+3, w-6, h-10, primary ? SCREEN_HONEY : selected ? "#433351" : "#272749");
  if (primary) {
    ctx.fillStyle = "#fff6be";
    ctx.fillRect(x+9, y+4, w-18, 4);
  }
}

function _drawScreenButton(target, label) {
  const secondary = target.type === "menu" || target.type === "exitTutorial";
  _screenPanel(target, false, !secondary);
  const play = target.type === "play";
  const x = target.x + target.w/2;
  const y = target.y + target.h/2 - 2;
  if (play) {
    const color = Math.sin(_now * .005) > 0 ? SCREEN_HONEY : "#ff8653";
    _arcadeText("▶", target.x-36, y, 4, color);
    _arcadeText("◀", target.x+target.w+36, y, 4, color);
  }
  _arcadeText(label, x, y, play ? 4 : 3, secondary ? SCREEN_PAPER : SCREEN_INK, target.w-32);
}

function _drawMenuRoom() {
  ctx.fillStyle = "#191832";
  ctx.fillRect(0,0,WORLD.width,WORLD.height);
  for (let i=0; i<92; i++) {
    const x = i*137 % WORLD.width;
    const y = i*97 % WORLD.height;
    if (x > 92 && x < 1108 && y > 134) continue;
    ctx.fillStyle = i%3 ? "#5d568b" : "#a09ad1";
    ctx.fillRect(x, y, 3, 3);
    if (i%7 === 0) {
      ctx.fillRect(x-3, y, 9, 3);
      ctx.fillRect(x, y-3, 3, 9);
    }
  }
  // Ночные окна по краям старого звёздного фона.
  for (const [x, h] of [[0,132],[56,84],[100,48],[1048,64],[1104,116],[1160,160]]) {
    ctx.fillStyle = "#100f26";
    ctx.fillRect(x, 700-h, 56, h);
    ctx.fillRect(x+8, 692-h, 24, 8);
    for (let y=716-h; y<700; y+=24) {
      for (let dx=8; dx<48; dx+=16) {
        ctx.fillStyle = (x+y+dx)%7 === 0 ? "#a46b55" : "#38335e";
        ctx.fillRect(x+dx, y, 8, 12);
      }
    }
  }
}

function drawStartScreen() {
  _drawMenuRoom();
  if (NEW_YEAR_ENABLED) drawNewYearScreen();
  ctx.save();
  ctx.textAlign = "center";
  const cx = WORLD.width/2;
  const titleY = START_MENU_LAYOUT.titleY + (gameMode === "tutorial" ? 32 : NEW_YEAR_ENABLED ? 12 : 0);
  _arcadeSprite(_ARCADE_CAT, cx-466, titleY+8, 6);
  if (NEW_YEAR_ENABLED) _arcadeSprite(_ARCADE_HAT, cx-481, titleY-37, 6);
  const gold = ctx.createLinearGradient(0,titleY-35,0,titleY+35);
  gold.addColorStop(0, "#fff8bb");
  gold.addColorStop(.42, "#ffda51");
  gold.addColorStop(1, "#ff833b");
  _arcadeText("CAT POOP GAME", cx, titleY, 10, gold, 770, 2);
  _arcadeSprite(_ARCADE_POO, cx+460, titleY+4, 6);

  if (gameMode !== "tutorial") {
    const record = getRunRecord("endless", difficulty);
    const y = START_MENU_LAYOUT.recordY;
    _arcadeText("РЕКОРД", cx-242, y, 3, "#69e2eb");
    _arcadeText(String(record.highScore).padStart(6,"0"), cx-100, y, 3, SCREEN_PAPER, 136);
    _arcadeText("УРОВЕНЬ", cx+104, y, 3, "#69e2eb");
    _arcadeText(String(record.bestLevel).padStart(2,"0"), cx+232, y, 3, SCREEN_PAPER, 94);
  }

  _arcadeText("◀ РЕЖИМ ▶", cx, START_MENU_LAYOUT.modeLabelY, 3, SCREEN_HONEY);
  const diffs = [
    {key:"tutorial", label:"🎓 Обучение", desc:"Три урока"},
    {key:"normal", label:DIFF.normal.label, desc:"Хозяин со 2 уровня"},
    {key:"chaos", label:DIFF.chaos.label, desc:"Хозяин с 1 уровня, всё быстрее"},
  ];
  diffs.forEach((d, i) => {
    const sel = gameMode === d.key;
    const card = START_MENU_LAYOUT.modes[i];
    const bx = card.x, by = card.y, bw = card.w;
    _screenPanel(card, sel);
    setLabelFont("bold 21px"); ctx.fillStyle = sel ? SCREEN_HONEY : SCREEN_PAPER;
    ctx.fillText(d.label, bx+bw/2, by+38, bw-32);
    setLabelFont(IS_MOBILE ? "18px" : "16px"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText(d.desc, bx+bw/2, by+70, bw-32);
  });

  _drawScreenButton(START_MENU_LAYOUT.play, "ИГРАТЬ");
  if (!IS_MOBILE) {
    setLabelFont("bold 17px"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText("1 / 2 / 3  —  режим       Enter  —  играть       M  —  звук "+(muted ? "выкл" : "вкл"),
      cx, START_MENU_LAYOUT.primaryHintY);
  }

  const totals = [
    ["ПОЙМАНО", stats.totalCaught], ["АВАРИЙ", stats.totalAccidents], ["ВЫСТРЕЛОВ", stats.totalPoops],
    ["ЖУРНАЛ", runProfile.unlocks.locations.length+"/6"],
    ["ДОСТИЖЕНИЯ", runProfile.unlocks.achievements.length+"/"+ACHIEVEMENTS.length],
  ];
  totals.forEach(([label, count], i) => {
    const x = cx + (i-2)*168;
    setLabelFont("bold 16px"); ctx.fillStyle = "#acacd6";
    ctx.fillText(label, x, START_MENU_LAYOUT.statsY);
    _arcadeText(String(count), x, START_MENU_LAYOUT.statsY+32, 3, "#69e2eb", 144);
  });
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
    setLabelFont("bold 14px"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText(metric[0], x+metricW/2, 125);
    setLabelFont("bold 16px"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText(metric[1], x+metricW/2, 153, metricW-32);
  });

  if (currentHabitChoices.length === 0) {
    setLabelFont("bold 28px"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText("Все привычки достигли V уровня", cx, 260);
    _drawScreenButton(SCREEN_UI_LAYOUT.actContinue, "▶ ПРОДОЛЖИТЬ");
    return;
  }

  setLabelFont("bold 23px"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText("ВЫБЕРИ ОДНУ КОШАЧЬЮ ПРИВЫЧКУ", cx, 210);
  setLabelFont("16px"); ctx.fillStyle = SCREEN_MUTED;
  const numbers = currentHabitChoices.map((_, i) => i+1).join(" / ");
  const shortcut = currentHabitChoices.length === 1 ? "Enter или 1 — подтвердить"
    : "◀ ▶ — выбрать  ·  Enter — подтвердить  ·  " + numbers + " — сразу";
  ctx.fillText(IS_MOBILE ? "Коснись карточки — привычка останется до конца забега" : shortcut, cx, 244);

  const habitTargets = getActHabitCardTargets(currentHabitChoices.length);
  currentHabitChoices.forEach((habit, i) => {
    const target = habitTargets[i];
    const { x, y, w:cardW } = target;
    const selected = i === actHabitSelectionIndex;
    const nextLevel = getHabitLevel(habit.key) + 1;
    const tier = getHabitTier(habit, nextLevel);
    _screenPanel(target, selected);
    setLabelFont("32px"); ctx.fillStyle = SCREEN_PAPER;
    ctx.fillText(habit.icon, x+cardW/2, y+46);
    setLabelFont("bold 18px"); ctx.fillStyle = SCREEN_HONEY;
    ctx.fillText(habit.title, x+cardW/2, y+82, cardW-32);
    setLabelFont("bold 14px"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("УРОВЕНЬ "+getHabitLevelLabel(nextLevel)+" / "+getHabitLevelLabel(RUN.maxHabitLevel), x+cardW/2, y+108, cardW-32);
    setLabelFont("bold 16px"); ctx.fillStyle = "#abf3ba";
    ctx.fillText("+ "+tier.benefit, x+cardW/2, y+135, cardW-32);
    setLabelFont("16px"); ctx.fillStyle = "#ffb59f";
    ctx.fillText("− "+tier.cost, x+cardW/2, y+163, cardW-32);
    ctx.fillStyle = selected ? SCREEN_HONEY : SCREEN_INK;
    ctx.fillRect(x+68,y+179,cardW-136,30);
    setLabelFont("bold 16px"); ctx.fillStyle = selected ? SCREEN_INK : SCREEN_HONEY;
    ctx.fillText(IS_MOBILE ? "ВЫБРАТЬ" : (i+1)+" — ВЫБРАТЬ", x+cardW/2, y+200);
  });

  const chosen = getHabitProgressSummary();
  setLabelFont("16px"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText(chosen ? "Уже в характере: "+chosen : "Пока привычек нет", cx, 535, 1120);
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
  _screenTitle("ЗАБЕГ ЗАВЕРШЁН!", 105, 58);

  setLabelFont("bold 24px"); ctx.fillStyle = SCREEN_HONEY;
  ctx.fillText("СЧЁТ "+score+"   ·   ВРЕМЯ "+_formatRunTime(simulationTimeMs)+
    "   ·   ФИНАЛЬНЫЙ РАНГ "+(finalReport ? finalReport.rank : "—"), cx, 200);
  const ranks = runActReports.map(report => report.rank).join("  ·  ");
  setLabelFont("17px"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText("Ранги актов: "+ranks, cx, 238, 1000);

  const habits = getHabitProgressSummary();
  setLabelFont("15px"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText(habits ? "Характер забега: "+habits : "Забег пройден без привычек", cx, 278, 1120);

  _screenPanel({ x:cx-330, y:314, w:660, h:100 }, true);
  setLabelFont("bold 22px"); ctx.fillStyle = SCREEN_HONEY;
  const saved = canSaveProgress();
  ctx.fillText(saved ? "🎁 НАГРАДЫ ПЕРВОГО КРУГА ОТКРЫТЫ" : "ЗАБЕГ ВНЕ ЗАЧЁТА", cx, 349);
  setLabelFont("16px"); ctx.fillStyle = SCREEN_PAPER;
  ctx.fillText(saved ? "Новые следы лап и рамка HUD уже выбраны" : "Рекорды и награды остались прежними", cx, 382);

  setFont("14px monospace"); ctx.fillStyle = SCREEN_MUTED;
  ctx.fillText("Seed: "+globalSeed, cx, 444);
  if (saved && score >= getRunRecord("campaign", difficulty).highScore && score > 0) {
    setLabelFont("bold 20px"); ctx.fillStyle = SCREEN_HONEY;
    ctx.fillText("🏆 ЛУЧШИЙ РЕЗУЛЬТАТ ЭТОГО ФОРМАТА", cx, IS_MOBILE ? 486 : 516);
  }

  _drawScreenButton(SCREEN_UI_LAYOUT.replay, "ПОВТОРИТЬ");
  _drawScreenButton(SCREEN_UI_LAYOUT.menu, "В МЕНЮ");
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

  ctx.fillStyle = "rgba(12,11,38,0.86)"; ctx.fillRect(0,0,WORLD.width,WORLD.height);
  if (NEW_YEAR_ENABLED) drawNewYearScreen();

  ctx.save(); ctx.textAlign = "center";
  const cx = WORLD.width/2, cy = WORLD.height/2;

  if (gameState === GameState.ACT_COMPLETE) {
    _drawActCompleteContent();
    ctx.restore();
    return;
  }

  if (gameState === GameState.PAUSED) {
    _screenTitle("ПАУЗА", cy - 70, 72);

    if (pauseReason !== "manual") {
      setLabelFont("bold 24px"); ctx.fillStyle = SCREEN_PAPER;
      ctx.fillText("Окно игры потеряло фокус", cx, cy - 15);
    }

    setLabelFont("20px");
    ctx.fillStyle = SCREEN_MUTED;
    if (!IS_MOBILE) ctx.fillText("Enter / Esc / P — продолжить", cx, cy + 44);
    if (isTutorialActive()) {
      const seen = getTutorialPauseLegend();
      setLabelFont("16px");
      ctx.fillStyle = SCREEN_MUTED;
      ctx.fillText(seen.length > 0 ? "Встречено: "+seen.join("  ·  ") : "Бонусы откроются на третьем экране", cx, cy + 98);
      _drawScreenButton(SCREEN_UI_LAYOUT.pauseExitTutorial, "В МЕНЮ");
    }
    _drawScreenButton(SCREEN_UI_LAYOUT.pauseResume, "▶ ПРОДОЛЖИТЬ");
    ctx.restore();
    return;
  }

  if (gameState === GameState.LIFE_LOST) {
    const reason = lifeLostReason === "caught" ? "ПОЙМАЛИ!" : "АВАРИЯ!";
    _screenTitle(reason, cy - 70, 64, "#ff997b");

    setLabelFont("bold 36px"); ctx.fillStyle = SCREEN_PAPER;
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
        setLabelFont(lifeIconSize + "px");
        ctx.fillText("🐱", lx, cy + 20 + lifeIconSize - 2);
      }
    }
    ctx.globalAlpha = 1.0;

    const secsLeft = Math.ceil(lifeLostTimer / 60);
    setLabelFont("20px"); ctx.fillStyle = SCREEN_MUTED;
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
    _screenTitle("ОБУЧЕНИЕ ПРОЙДЕНО", cy-70, 56);
    setLabelFont("20px"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Основным режимом выбран "+DIFF.normal.label, cx, cy);
    _drawScreenButton(SCREEN_UI_LAYOUT.tutorialContinue, "▶ ПРОДОЛЖИТЬ");
  } else {
    const accident = gameState === GameState.ACCIDENT;
    const title = gameState === GameState.LOSE ? "ЗАБЕГ ОКОНЧЕН" : accident ? "АВАРИЯ!" : "ПОЙМАЛИ!";
    _screenTitle(title, cy-60, 64, "#ff997b");

    setLabelFont("bold 24px"); ctx.fillStyle = SCREEN_PAPER;
    const failureRecord = canSaveProgress() && score >= stats.highScore && score > 0;
    ctx.fillText("Счёт "+score+" · "+runProgressLabel()+(failureRecord ? " · 🏆 Новый рекорд" : ""), cx, cy);
    setLabelFont("20px"); ctx.fillStyle = "#ffccbc";
    ctx.fillText(getRunFailureTip(), cx, cy+54);
    setFont("16px monospace"); ctx.fillStyle = SCREEN_MUTED;
    ctx.fillText("Seed: "+globalSeed, cx, cy+104);

    _drawScreenButton(SCREEN_UI_LAYOUT.replay, "ПОВТОРИТЬ");
    _drawScreenButton(SCREEN_UI_LAYOUT.menu, "В МЕНЮ");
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
    setLabelFont("bold 18px");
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
      setLabelFont("bold 13px");
      ctx.textAlign = "center";
      ctx.fillStyle = SCREEN_INK;
      ctx.beginPath(); ctx.roundRect(bonus.x-76, bonus.y-43, 152, 24, 10); ctx.fill();
      ctx.fillStyle = meta.color;
      ctx.fillText(meta.emoji+" "+meta.label, bonus.x, bonus.y-26, 128);
      ctx.restore();
    }
  }
}
