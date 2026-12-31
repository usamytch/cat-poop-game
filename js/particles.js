// ==========================================
// PARTICLES — confetti, puddle, combo popups, paw trails
// ==========================================

const overlayParticles = [];
let puddleAlpha = 0;
let overlayTimer = 0;

const comboPopups = [];
let comboCount = 0;
let comboTimer = 0;

// OPT 6: Кэш emoji → offscreen canvas
// Emoji-рендеринг через fillText — самая медленная операция Canvas 2D.
// Pre-render один раз, затем drawImage (в 3–5× быстрее).
const _emojiCache = new Map();

function clearLevelVisualEffects() {
  overlayParticles.length = 0;
  comboPopups.length = 0;
  pawTrails.length = 0;
  puddleAlpha = 0;
  _pawSpawnCounter = 0;
}

function getEmojiCanvas(emoji, size) {
  const key = emoji + '_' + size;
  if (_emojiCache.has(key)) return _emojiCache.get(key);
  const ec = document.createElement('canvas');
  const pad = 4;
  ec.width = ec.height = Math.ceil((size + pad * 2) * worldPixelWidth() / WORLD.width);
  const ectx = ec.getContext('2d');
  ectx.scale(ec.width / (size + pad * 2), ec.height / (size + pad * 2));
  ectx.font = size + 'px Arial';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText(emoji, (size + pad * 2) / 2, (size + pad * 2) / 2);
  _emojiCache.set(key, ec);
  return ec;
}

// Рисует emoji через кэш (быстрее fillText)
function drawEmoji(emoji, x, y, size) {
  const ec = getEmojiCanvas(emoji, size);
  const half = size / 2 + 4;
  ctx.drawImage(ec, x - half, y - half, half * 2, half * 2);
}

function spawnConfetti(cx, cy) {
  const emojis = ["💩","⭐","✨","🎉","💫","🌟"];
  for (let i=0; i<28; i++) {
    const angle = Math.random()*Math.PI*2;
    const spd = 2 + Math.random()*5;
    overlayParticles.push({
      x:cx, y:cy,
      dx:Math.cos(angle)*spd, dy:Math.sin(angle)*spd - 2,
      gravity: 0.18,
      emoji: emojis[Math.floor(Math.random()*emojis.length)],
      alpha: 1, fade: 0.018,
      size: 16+Math.random()*14,
      rot: Math.random()*Math.PI*2,
      rotSpd: (Math.random()-0.5)*0.18,
      type: "confetti",
    });
  }
}

function spawnPuddle(cx, cy) {
  puddleAlpha = 0.85;
  for (let i=0; i<18; i++) {
    const angle = Math.random()*Math.PI*2;
    const spd = 1 + Math.random()*3;
    overlayParticles.push({
      x:cx, y:cy,
      dx:Math.cos(angle)*spd, dy:Math.sin(angle)*spd,
      gravity: 0.12,
      emoji: "💧",
      alpha: 1, fade: 0.022,
      size: 14+Math.random()*10,
      rot: 0, rotSpd: 0,
      type: "puddle",
    });
  }
}

function spawnHitBurst(cx,cy,stage) {
  const count=stage>=3 ? 16 : 7+stage*2;
  const palette=stage>=3 ? ["✨","💥","⭐"] : ["✨","💩"];
  for (let i=0;i<count;i++) {
    const angle=Math.PI*2*i/count+Math.random()*0.22;
    const spd=(stage>=3 ? 3.6 : 2.2)+Math.random()*2.2;
    overlayParticles.push({
      x:cx,y:cy,dx:Math.cos(angle)*spd,dy:Math.sin(angle)*spd,
      gravity:0.04,emoji:palette[i%palette.length],alpha:1,fade:stage>=3?0.045:0.065,
      size:stage>=3?14+Math.random()*8:10+Math.random()*5,
      rot:angle,rotSpd:(Math.random()-0.5)*0.25,type:"hit",
    });
  }
}

function updateOverlayParticles() {
  for (const p of overlayParticles) {
    p.x += p.dx; p.y += p.dy;
    p.dy += p.gravity;
    p.alpha -= p.fade;
    p.rot += p.rotSpd;
  }
  // OPT 8: swap-and-pop вместо splice — O(1) вместо O(n)
  for (let i = overlayParticles.length - 1; i >= 0; i--) {
    if (overlayParticles[i].alpha <= 0) {
      overlayParticles[i] = overlayParticles[overlayParticles.length - 1];
      overlayParticles.pop();
    }
  }
  if (puddleAlpha > 0) puddleAlpha -= 0.008;
}

function drawOverlayParticles() {
  for (const p of overlayParticles) {
    const alpha = Math.max(0, p.alpha);
    if (alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    // OPT 6: используем emoji-кэш вместо fillText
    const size = Math.round(p.size);
    const ec = getEmojiCanvas(p.emoji, size);
    const half = size / 2 + 4;
    ctx.drawImage(ec, -half, -half + size / 3, half * 2, half * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function updateComboPopups() {
  for (const p of comboPopups) { p.timer--; p.y -= 0.7; }
  // OPT 8: swap-and-pop
  for (let i = comboPopups.length - 1; i >= 0; i--) {
    if (comboPopups[i].timer <= 0) {
      comboPopups[i] = comboPopups[comboPopups.length - 1];
      comboPopups.pop();
    }
  }
}

function drawComboPopups() {
  if (!comboPopups.length) return;
  const label = playerLabelBounds();
  for (const p of comboPopups) {
    const alpha = Math.min(1, p.timer/30);
    ctx.save();
    ctx.globalAlpha = alpha;
    setLabelFont("bold 22px");
    ctx.textAlign = "center";
    ctx.fillStyle = p.color || "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 8;
    const width = ctx.measureText(p.text).width;
    // Оставляем место для значка реакции над персонажем.
    const minY = 40;
    const y = Math.max(p.y-36, minY);
    let x = clamp(p.x-width/2, 12, WORLD.width-width-12);
    // У верхней стены над колпаком уже нет места для надписи и значка реакции.
    if (NEW_YEAR_ENABLED && y === minY) {
      const head = actor => ({ x:actor.x-8, y:actor.y-48, width:52, height:88 });
      const reserved = [head(player)];
      if (owner.active) reserved.push(head(owner));
      if (label) reserved.push(label);
      const fits = left => left >= 12 && left+width <= WORLD.width-12 &&
        !reserved.some(r => rectsOverlap(r, { x:left, y:y-22, width, height:28 }, 16));
      if (!fits(x)) {
        const sides = reserved.flatMap(r => [r.x-width-16, r.x+r.width+16]);
        x = sides.filter(fits).sort((a,b) => Math.abs(a-x)-Math.abs(b-x))[0] ?? x;
      }
    } else if (label && rectsOverlap(label, { x, y:y-22, width, height:28 }, 16)) {
      x = label.x + label.width/2 < WORLD.width/2 ? label.x+label.width+16 : label.x-width-16;
    }
    ctx.fillText(p.text, x+width/2, y);
    ctx.restore();
  }
}

// ===== СЛЕДЫ ЛАПОК =====
const pawTrails = [];
let _pawSpawnCounter = 0;

// Спавнит след лапки раз в 7 вызовов (не каждый кадр — экономия объектов)
function spawnPawTrail(x, y) {
  _pawSpawnCounter++;
  if (_pawSpawnCounter % 7 !== 0) return;
  const style = typeof getSelectedPawStyle === "function" ? getSelectedPawStyle() : "classic";
  pawTrails.push({ x, y, alpha: 0.45, fade: 0.007, size: 14, style });
}

function updatePawTrails() {
  for (const t of pawTrails) { t.alpha -= t.fade; }
  // OPT 8: swap-and-pop — O(1) вместо O(n) splice
  for (let i = pawTrails.length - 1; i >= 0; i--) {
    if (pawTrails[i].alpha <= 0) {
      pawTrails[i] = pawTrails[pawTrails.length - 1];
      pawTrails.pop();
    }
  }
}

function drawPawTrails() {
  for (const t of pawTrails) {
    if (t.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = t.alpha;
    if (t.style === "spark") {
      ctx.shadowColor = "#ffd54f";
      ctx.shadowBlur = 8;
    } else if (t.style === "shadow") {
      ctx.globalAlpha = t.alpha * 0.72;
      ctx.shadowColor = "#9c27b0";
      ctx.shadowBlur = 10;
    }
    // OPT 6: emoji-кэш — drawImage вместо fillText
    drawEmoji(t.style === "spark" ? "✨" : "🐾", t.x, t.y, t.size);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
