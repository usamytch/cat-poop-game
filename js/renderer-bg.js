// ==========================================
// RENDERER-BG — offscreen canvas, background, decor, obstacles
// ==========================================

// OPT 4: Offscreen canvas для статичного слоя (фон + декор + статичные препятствия)
// Перестраивается при генерации уровня и смене геометрии Дачи.
let _bgCanvas = null;
let _bgCtx = null;

function _ensureBgCanvas() {
  if (!_bgCanvas) {
    _bgCanvas = document.createElement('canvas');
    _bgCtx = _bgCanvas.getContext('2d');
  }
  if (_bgCanvas.width !== worldPixelWidth() || _bgCanvas.height !== canvas.height) {
    _bgCanvas.width = worldPixelWidth();
    _bgCanvas.height = canvas.height;
    _bgCtx.setTransform(worldPixelWidth() / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
  }
}

// Вызывается из generateLevel() после смены уровня
function rebuildBgLayer() {
  _ensureBgCanvas();
  const bctx = _bgCtx;
  bctx.clearRect(0, 0, WORLD.width, WORLD.height);
  _drawStaticSceneTo(bctx);
}

function _drawStaticSceneTo(bctx) {
  _drawBgTo(bctx);
  if (NEW_YEAR_ENABLED) drawNewYearRoom(bctx);
  // Обычный декор рисуется ДО стен (под кирпичами)
  _drawDecorTo(bctx, false);
  _prepareObstaclesTo(bctx);
  // Вмурованные предметы рисуются ПОСЛЕ стен — поверх кирпичей
  _drawDecorTo(bctx, true);
  // Лампочка подвала рисуется ПОСЛЕ стен — конус света поверх кирпичей
  if (currentLocation.key === "basement" &&
      currentLocation.decorations.includes("bulb")) {
    _drawBasementBulb(bctx);
  }
}

function _softLineTo(bctx, x1, y1, x2, y2, stroke, lineWidth) {
  bctx.save();
  bctx.strokeStyle = stroke;
  bctx.lineWidth = lineWidth;
  bctx.lineCap = "round";
  bctx.beginPath();
  bctx.moveTo(x1, y1);
  bctx.lineTo(x2, y2);
  bctx.stroke();
  bctx.restore();
}

function _simpleWeaveTo(bctx, x, y, w, h, stroke) {
  const cols = Math.max(2, Math.min(5, Math.floor(w / 42)));
  const rows = Math.max(1, Math.min(4, Math.floor(h / 34)));
  for (let i = 1; i < cols; i++) {
    const xx = x + (w * i) / cols;
    _softLineTo(bctx, xx, y + 14, xx, y + h - 14, stroke, 1.5);
  }
  for (let i = 1; i <= rows; i++) {
    const yy = y + (h * i) / (rows + 1);
    _softLineTo(bctx, x + 14, yy, x + w - 14, yy, stroke, 1.5);
  }
}

function _cornerDotsTo(bctx, x, y, w, h, fill) {
  bctx.fillStyle = fill;
  const dots = [
    [x + 18, y + 18],
    [x + w - 18, y + 18],
    [x + 18, y + h - 18],
    [x + w - 18, y + h - 18],
  ];
  for (const [dx, dy] of dots) {
    bctx.beginPath();
    bctx.arc(dx, dy, 3, 0, Math.PI * 2);
    bctx.fill();
  }
}

// ===== РИСОВАНИЕ ДЕКОРА (фоновые элементы, без коллизий) =====
function _drawWallEmbedSocketTo(bctx,d,foreground) {
  const x=d.x,y=d.y,w=d.width,h=d.height,v=d.embedVariant || 0;
  if (!foreground) {
    bctx.globalAlpha=0.72;
    bctx.fillStyle="rgba(8,6,5,0.72)";
    bctx.beginPath();
    bctx.moveTo(x+3+v,y+9); bctx.lineTo(x+9,y+3); bctx.lineTo(x+w-7,y+5+v);
    bctx.lineTo(x+w-3,y+h-10); bctx.lineTo(x+w-10-v,y+h-3);
    bctx.lineTo(x+5,y+h-7); bctx.closePath(); bctx.fill();
    bctx.strokeStyle="rgba(118,94,68,0.62)"; bctx.lineWidth=2;
    bctx.stroke();
    return;
  }
  // Mortar overlaps the object at a few corners, so it looks genuinely trapped
  // in masonry rather than pasted on top of a brick texture.
  bctx.globalAlpha=0.82;
  bctx.fillStyle="#4a3e30";
  [[6,8,7],[w-6,7+v,6],[8,h-6,6],[w-7,h-8,7]].forEach(function(chip,i) {
    if ((i+v)%3===0) return;
    bctx.beginPath(); bctx.arc(x+chip[0],y+chip[1],chip[2],0,Math.PI*2); bctx.fill();
  });
  bctx.strokeStyle="rgba(18,14,11,0.72)"; bctx.lineWidth=1.2;
  bctx.beginPath();
  bctx.moveTo(x+4,y+12+v); bctx.lineTo(x-2,y+17+v); bctx.lineTo(x+3,y+23+v);
  bctx.moveTo(x+w-4,y+h-13); bctx.lineTo(x+w+3,y+h-18); bctx.stroke();
}

function _drawHallRugPatternTo(bctx, x, y, w, h) {
  const longSide = Math.max(w, h);
  const shortSide = Math.min(w, h);
  const left = -longSide / 2;
  const top = -shortSide / 2;

  bctx.save();
  bctx.translate(x + w / 2, y + h / 2);
  if (h > w) bctx.rotate(Math.PI / 2);
  bctx.beginPath();
  bctx.roundRect(left + 8, top + 8, longSide - 16, shortSide - 16, 10);
  bctx.clip();

  bctx.globalAlpha = 0.98;
  bctx.fillStyle = "#c94a32";
  bctx.fillRect(left + 8, top + 8, longSide - 16, shortSide - 16);

  const borderColors = ["#2d191a", "#e5ac56", "#f3dfad", "#552022"];
  for (let i = 0; i < borderColors.length; i++) {
    const inset = 12 + i * 6;
    bctx.strokeStyle = borderColors[i];
    bctx.lineWidth = i === 0 ? 7 : i === 2 ? 3 : 4;
    bctx.beginPath();
    bctx.roundRect(left + inset, top + inset, longSide - inset * 2, shortSide - inset * 2, 7);
    bctx.stroke();
  }

  function rosette(cx, cy, rx, ry, points, fill, stroke, rotation, innerScale) {
    bctx.fillStyle = fill;
    bctx.strokeStyle = stroke;
    bctx.lineWidth = 2;
    bctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const angle = (rotation || 0) + i * Math.PI / points;
      const radius = i % 2 === 0 ? 1 : (innerScale || 0.66);
      const px = cx + Math.cos(angle) * rx * radius;
      const py = cy + Math.sin(angle) * ry * radius;
      if (i === 0) bctx.moveTo(px, py);
      else bctx.lineTo(px, py);
    }
    bctx.closePath();
    bctx.fill();
    bctx.stroke();
  }

  function flower(cx, cy, scale, petal, center) {
    bctx.fillStyle = petal;
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      bctx.beginPath();
      bctx.ellipse(cx + Math.cos(angle) * scale * 0.58,
        cy + Math.sin(angle) * scale * 0.58,
        scale * 0.50, scale * 0.28, angle, 0, Math.PI * 2);
      bctx.fill();
    }
    bctx.fillStyle = center;
    bctx.beginPath(); bctx.arc(cx, cy, scale * 0.33, 0, Math.PI * 2); bctx.fill();
  }

  function sprig(cx, cy, direction, flip) {
    bctx.strokeStyle = "#4b3e28";
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(cx, cy);
    bctx.quadraticCurveTo(cx + direction * 22, cy - flip * 8, cx + direction * 42, cy - flip * 2);
    bctx.stroke();
    for (let i = 1; i <= 3; i++) {
      const px = cx + direction * (i * 10 + 3);
      const py = cy - flip * (i % 2 ? 6 : 1);
      bctx.fillStyle = i === 2 ? "#ddb05c" : "#37412c";
      bctx.beginPath();
      bctx.ellipse(px, py, 6, 3.2, direction * flip * 0.55, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // A dense floral border frames the field like a classic Soviet-era Persian rug.
  const edgeY = shortSide / 2 - 20;
  for (let px = left + 38; px <= -left - 38; px += 24) {
    const alternating = Math.round((px - left) / 24) % 2 === 0;
    flower(px, -edgeY, 5.4, alternating ? "#f0d18b" : "#29261e", "#a9382f");
    flower(px, edgeY, 5.4, alternating ? "#29261e" : "#f0d18b", "#a9382f");
  }

  // Dark palmettes and a large cream medallion reproduce the reference hierarchy.
  const medallionY = shortSide * 0.32;
  rosette(0, 0, Math.min(90, longSide * 0.20), medallionY + 7, 12, "#2b191a", "#e4a34e", Math.PI / 12, 0.72);
  rosette(0, 0, Math.min(78, longSide * 0.18), medallionY, 12, "#8f2e2a", "#261819", 0, 0.68);
  rosette(0, 0, Math.min(65, longSide * 0.15), medallionY - 7, 16, "#f1dfb1", "#d08b42", Math.PI / 16, 0.88);
  rosette(0, 0, Math.min(38, longSide * 0.09), medallionY - 28, 10, "#bc3c2f", "#42201e", 0, 0.74);
  flower(0, 0, 10, "#e5ad55", "#2d201b");

  for (const side of [-1, 1]) {
    const sideX = side * Math.min(longSide * 0.27, 132);
    rosette(sideX, 0, 32, 29, 10, "#2b1a1b", "#d99a48", Math.PI / 10, 0.64);
    rosette(sideX, 0, 20, 18, 8, "#a9352d", "#f0d49a", 0, 0.72);
    flower(sideX, 0, 6, "#e8c779", "#2d211c");

    const outerX = side * Math.min(longSide * 0.40, 205);
    rosette(outerX, 0, 18, 25, 8, "#e4b25d", "#38201e", Math.PI / 8, 0.58);
    flower(outerX, 0, 5, "#7c302b", "#f0d89e");

    sprig(sideX + side * 25, -22, side, 1);
    sprig(sideX + side * 25, 22, side, -1);
  }

  // Four corner bouquets fill the red field without competing with gameplay silhouettes.
  for (const side of [-1, 1]) {
    const cornerX = side * (longSide / 2 - 52);
    sprig(cornerX, -shortSide * 0.26, -side, -1);
    sprig(cornerX, shortSide * 0.26, -side, 1);
    flower(cornerX, -shortSide * 0.26, 5.5, "#efd398", "#35231e");
    flower(cornerX, shortSide * 0.26, 5.5, "#35231e", "#efd398");
  }
  bctx.restore();
}

function _drawDecorItemTo(bctx, d) {
  const {x, y, width: w, height: h, drawStyle} = d;
  const p = currentLocation.palette;
  bctx.save();
  if (d.wallEmbed) {
    bctx.beginPath(); bctx.rect(x+2, y+4, w-4, h-9); bctx.clip();
    bctx.translate(x+w/2,y+h/2); bctx.rotate(d.rotation || 0); bctx.translate(-x-w/2,-y-h/2);
    _drawWallEmbedSocketTo(bctx,d,false);
  }
  bctx.globalAlpha = d.authoredHero ? 0.58 : 0.26;
  switch (drawStyle) {
    case "rug": {
      const heroRug = d.ruleKind === "hallRug";
      bctx.globalAlpha = heroRug ? 0.88 : bctx.globalAlpha;
      bctx.fillStyle = heroRug ? "#35191b" : p.accent;
      bctx.beginPath(); bctx.roundRect(x + 6, y + 6, w - 12, h - 12, 12); bctx.fill();
      bctx.strokeStyle = heroRug ? "#dca44f" : p.trim; bctx.lineWidth = heroRug ? 6 : 4;
      bctx.beginPath(); bctx.roundRect(x + 10, y + 10, w - 20, h - 20, 8); bctx.stroke();
      if (heroRug) {
        _drawHallRugPatternTo(bctx, x, y, w, h);
      } else {
        bctx.globalAlpha = 0.16;
        bctx.fillStyle = p.trim;
        if (w >= h) {
          bctx.beginPath(); bctx.roundRect(x + 26, y + h/2 - 18, w - 52, 36, 18); bctx.fill();
        } else {
          bctx.beginPath(); bctx.roundRect(x + w/2 - 18, y + 26, 36, h - 52, 18); bctx.fill();
        }
      }
      break;
    }
    case "mat": {
      bctx.fillStyle = p.trim;
      bctx.beginPath(); bctx.roundRect(x + 4, y + 4, w - 8, h - 8, 8); bctx.fill();
      bctx.strokeStyle = p.accent; bctx.lineWidth = 3;
      bctx.beginPath(); bctx.roundRect(x + 8, y + 8, w - 16, h - 16, 5); bctx.stroke();
      bctx.globalAlpha = 0.24;
      _simpleWeaveTo(bctx, x + 10, y + 10, w - 20, h - 20, p.accent);
      _softLineTo(bctx, x + 18, y + h/2, x + w - 18, y + h/2, p.accent, 2);
      break;
    }
    case "bathmat": {
      const { box, oval } = _obstacleBrush(bctx);
      bctx.globalAlpha = 1;
      box(x+3,y+3,w-6,h-6,12,"#fff1c8","#c48355",2);
      for (const left of [x+16,x+w-24]) box(left,y+4,8,h-8,2,"#d9875e");
      if (h >= 100) {
        const cx = x+w/2, cy = y+h/2;
        oval(cx,cy+10,18,13,"#eab382");
        for (const dx of [-20,-7,7,20]) oval(cx+dx,cy-(Math.abs(dx) === 7 ? 14 : 6),5,7,"#eab382");
      }
      break;
    }
    case "tiles_decor": {
      const { box, line } = _obstacleBrush(bctx);
      bctx.globalAlpha = 1;
      box(x+3,y+3,w-6,h-6,25,"#389ec777","#408fad",3);
      box(x+9,y+9,w-18,h-18,20,null,"#dffbff",3);
      for (const a of [23,45]) line([x+a,y+41,x+a+12,y+27],"#e9ffffbc",5);
      break;
    }
    case "food_spot": {
      bctx.globalAlpha = 0.30;
      bctx.fillStyle = "#e4b85f";
      bctx.beginPath(); bctx.ellipse(x + w/2, y + h/2, w/2 - 6, h/2 - 8, -0.08, 0, Math.PI*2); bctx.fill();
      bctx.strokeStyle = "#8f5f2e";
      bctx.lineWidth = 4;
      bctx.beginPath(); bctx.ellipse(x + w/2, y + h/2, w/2 - 14, h/2 - 16, -0.08, 0, Math.PI*2); bctx.stroke();
      bctx.globalAlpha = 0.42;
      _cornerDotsTo(bctx, x + 10, y + 10, w - 20, h - 20, "#7b4c25");
      break;
    }
    case "patch": {
      bctx.fillStyle = "#769c57";
      bctx.beginPath();
      bctx.moveTo(x + w*0.10, y + h*0.55);
      bctx.bezierCurveTo(x + w*0.08, y + h*0.20, x + w*0.32, y + h*0.08, x + w*0.50, y + h*0.18);
      bctx.bezierCurveTo(x + w*0.70, y + h*0.04, x + w*0.94, y + h*0.24, x + w*0.90, y + h*0.52);
      bctx.bezierCurveTo(x + w*0.98, y + h*0.78, x + w*0.70, y + h*0.94, x + w*0.48, y + h*0.84);
      bctx.bezierCurveTo(x + w*0.28, y + h*0.96, x + w*0.06, y + h*0.82, x + w*0.10, y + h*0.55);
      bctx.closePath(); bctx.fill();
      bctx.globalAlpha = 0.18;
      bctx.fillStyle = "#d7ebaf";
      bctx.beginPath(); bctx.ellipse(x + w*0.38, y + h*0.40, w*0.18, h*0.12, -0.18, 0, Math.PI*2); bctx.fill();
      bctx.beginPath(); bctx.ellipse(x + w*0.68, y + h*0.66, w*0.14, h*0.10, 0.12, 0, Math.PI*2); bctx.fill();
      bctx.globalAlpha = 0.52;
      bctx.lineCap = "round";
      const { line } = _obstacleBrush(bctx);
      for (const [u,v] of [[.23,.56],[.46,.74],[.63,.32],[.80,.50]]) {
        const a = x + w*u, b = y + h*v;
        line([a-8,b-6,a-2,b+3,a+3,b-10],"#52783e",3);
        line([a+4,b+4,a+11,b-3],"#52783e",3);
      }
      break;
    }
    case "stone": {
      bctx.fillStyle = "#a0a0a0";
      bctx.beginPath(); bctx.ellipse(x + w/2, y + h/2, w/2 - 6, h/2 - 8, 0.3, 0, Math.PI*2); bctx.fill();
      bctx.fillStyle = "#c8c8c8";
      bctx.beginPath(); bctx.ellipse(x + w/2 - 4, y + h/2 - 4, w/4, h/4, 0.3, 0, Math.PI*2); bctx.fill();
      break;
    }
    case "stone_patch": {
      // Каменная плитка подвала — тёмные прямоугольники с трещинами
      bctx.fillStyle = "#2a2420";
      bctx.beginPath(); bctx.roundRect(x + 4, y + 4, w - 8, h - 8, 7); bctx.fill();
      bctx.strokeStyle = "#3e3530"; bctx.lineWidth = 1;
      // Сетка плит
      const ps = Math.floor(w / 2);
      for (let px = x + 4; px < x + w - 4; px += ps) {
        bctx.beginPath(); bctx.moveTo(px, y + 4); bctx.lineTo(px, y + h - 4); bctx.stroke();
      }
      for (let py = y + 4; py < y + h - 4; py += ps) {
        bctx.beginPath(); bctx.moveTo(x + 4, py); bctx.lineTo(x + w - 4, py); bctx.stroke();
      }
      bctx.globalAlpha = 0.30;
      _softLineTo(bctx, x + 14, y + 18, x + w - 16, y + h - 20, "#4a4038", 1.5);
      _softLineTo(bctx, x + w - 18, y + 16, x + w*0.58, y + h - 16, "#4a4038", 1.5);
      _cornerDotsTo(bctx, x + 4, y + 4, w - 8, h - 8, "#3e3530");
      break;
    }
    case "fishBones": {
      // Вмурованный предмет — полупрозрачный, кирпичи просвечивают сквозь него
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Рыбий скелет: позвоночник
      bctx.strokeStyle = "#c8c0b0"; bctx.lineWidth = 1.5;
      bctx.beginPath(); bctx.moveTo(x + 5, y + h / 2); bctx.lineTo(x + w - 5, y + h / 2); bctx.stroke();
      // Рёбра
      bctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const rx = x + 8 + i * 7;
        bctx.beginPath(); bctx.moveTo(rx, y + h / 2); bctx.lineTo(rx - 3, y + h / 2 - 6); bctx.stroke();
        bctx.beginPath(); bctx.moveTo(rx, y + h / 2); bctx.lineTo(rx - 3, y + h / 2 + 6); bctx.stroke();
      }
      // Голова (треугольник)
      bctx.beginPath();
      bctx.moveTo(x + 5, y + h / 2 - 4); bctx.lineTo(x + 5, y + h / 2 + 4); bctx.lineTo(x + 2, y + h / 2);
      bctx.closePath(); bctx.stroke();
      bctx.fillStyle="#d9d0bd";
      bctx.beginPath(); bctx.arc(x+5,y+h/2-1,1.5,0,Math.PI*2); bctx.fill();
      bctx.beginPath(); bctx.moveTo(x+w-5,y+h/2); bctx.lineTo(x+w-1,y+h/2-6); bctx.lineTo(x+w-1,y+h/2+6); bctx.closePath(); bctx.stroke();
      break;
    }
    case "ragMouse": {
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Тело мышки (эллипс)
      bctx.fillStyle = "#9a8878";
      bctx.beginPath(); bctx.ellipse(x + w / 2, y + h * 0.64, 10, 7, 0, 0, Math.PI * 2); bctx.fill();
      // Ушки (два кружка)
      bctx.beginPath(); bctx.arc(x + w / 2 - 7, y + h * 0.38, 5, 0, Math.PI * 2); bctx.fill();
      bctx.beginPath(); bctx.arc(x + w / 2 + 3, y + h * 0.36, 4, 0, Math.PI * 2); bctx.fill();
      // Хвостик (дуга)
      bctx.strokeStyle = "#9a8878"; bctx.lineWidth = 1.2;
      bctx.beginPath(); bctx.arc(x + w - 6, y + h * 0.76, 6, Math.PI * 1.2, Math.PI * 0.2); bctx.stroke();
      // Button eye and a crooked repair stitch sell the rag-doll material.
      bctx.fillStyle="#241b17"; bctx.beginPath(); bctx.arc(x+w*0.43,y+h*0.48,2.2,0,Math.PI*2); bctx.fill();
      bctx.strokeStyle="#d4b487"; bctx.lineWidth=1;
      for (let i=0;i<3;i++) _softLineTo(bctx,x+14+i*4,y+h*0.67-3,x+16+i*4,y+h*0.67+3,"#d4b487",1);
      break;
    }
    case "teddyBear": {
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Тело
      bctx.fillStyle = "#8b6848";
      bctx.beginPath(); bctx.ellipse(x + w / 2, y + h * 0.72, 8, 10, 0, 0, Math.PI * 2); bctx.fill();
      // Голова
      bctx.beginPath(); bctx.arc(x + w / 2, y + h * 0.42, 9, 0, Math.PI * 2); bctx.fill();
      // Ушки
      bctx.beginPath(); bctx.arc(x + w / 2 - 8, y + h * 0.28, 5, 0, Math.PI * 2); bctx.fill();
      bctx.beginPath(); bctx.arc(x + w / 2 + 8, y + h * 0.28, 5, 0, Math.PI * 2); bctx.fill();
      // Мордочка (тёмный нос)
      bctx.fillStyle = "#5a3020";
      bctx.beginPath(); bctx.arc(x + w / 2, y + h * 0.46, 3, 0, Math.PI * 2); bctx.fill();
      bctx.fillStyle="#241b17";
      bctx.beginPath(); bctx.arc(x+w/2-4,y+h*0.39,1.6,0,Math.PI*2); bctx.fill();
      bctx.beginPath(); bctx.arc(x+w/2+4,y+h*0.39,1.6,0,Math.PI*2); bctx.fill();
      bctx.strokeStyle="#d3a879"; bctx.lineWidth=1;
      bctx.beginPath(); bctx.moveTo(x+w/2-5,y+h*0.70); bctx.lineTo(x+w/2,y+h*0.76); bctx.lineTo(x+w/2+5,y+h*0.69); bctx.stroke();
      break;
    }
    case "toyCar": {
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Кузов
      bctx.fillStyle = "#aa3830";
      bctx.fillRect(x + 4, y + h * 0.48, w - 8, h * 0.22);
      // Кабина
      bctx.fillRect(x + 8, y + h * 0.34, w - 18, h * 0.16);
      // Колёса
      bctx.fillStyle = "#4a3a28";
      bctx.beginPath(); bctx.arc(x + 9, y + h * 0.73, 5, 0, Math.PI * 2); bctx.fill();
      bctx.beginPath(); bctx.arc(x + w - 9, y + h * 0.73, 5, 0, Math.PI * 2); bctx.fill();
      bctx.fillStyle="#7fb3c8"; bctx.beginPath(); bctx.roundRect(x+10,y+h*0.37,w-22,6,2); bctx.fill();
      bctx.fillStyle="#ffd166"; bctx.beginPath(); bctx.arc(x+w-5,y+h*0.56,2.5,0,Math.PI*2); bctx.fill();
      break;
    }
    case "toyPlane": {
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Фюзеляж (горизонтальный)
      bctx.fillStyle = "#3858a8";
      bctx.fillRect(x + 4, y + h / 2 - 3, w - 8, 6);
      // Крылья (треугольники вверх и вниз)
      bctx.beginPath();
      bctx.moveTo(x + w / 2 - 2, y + h / 2);
      bctx.lineTo(x + 5, y + h / 2 - 10);
      bctx.lineTo(x + 5, y + h / 2 + 2);
      bctx.closePath(); bctx.fill();
      bctx.beginPath();
      bctx.moveTo(x + w / 2 - 2, y + h / 2);
      bctx.lineTo(x + 5, y + h / 2 + 10);
      bctx.lineTo(x + 5, y + h / 2 + 2);
      bctx.closePath(); bctx.fill();
      // Хвостовое оперение
      bctx.beginPath();
      bctx.moveTo(x + w - 6, y + h / 2 - 3);
      bctx.lineTo(x + w - 6, y + h / 2 - 10);
      bctx.lineTo(x + w - 13, y + h / 2 - 3);
      bctx.closePath(); bctx.fill();
      // Bent propeller and an off-register star preserve the toy/collage feel.
      bctx.strokeStyle="#9fc4ff"; bctx.lineWidth=1.5;
      bctx.beginPath(); bctx.moveTo(x+3,y+h/2-7); bctx.lineTo(x+3,y+h/2+7); bctx.stroke();
      bctx.fillStyle="#ffd166"; bctx.beginPath(); bctx.arc(x+w*0.62,y+h/2,2.5,0,Math.PI*2); bctx.fill();
      break;
    }
    case "juiceCan": {
      bctx.globalAlpha = BASEMENT.wallEmbedAlpha;
      // Тело банки (цилиндр)
      bctx.fillStyle = "#aa6820";
      bctx.fillRect(x + 9, y + h * 0.28, w - 18, h * 0.52);
      // Крышка (эллипс сверху)
      bctx.beginPath(); bctx.ellipse(x + w / 2, y + h * 0.28, (w - 18) / 2, 4, 0, 0, Math.PI * 2); bctx.fill();
      // Дно (эллипс снизу)
      bctx.beginPath(); bctx.ellipse(x + w / 2, y + h * 0.80, (w - 18) / 2, 4, 0, 0, Math.PI * 2); bctx.fill();
      // Блик (светлая полоска)
      bctx.fillStyle = "rgba(255,200,100,0.35)";
      bctx.fillRect(x + 11, y + h * 0.30, 4, h * 0.48);
      bctx.fillStyle="#f1c45d"; bctx.beginPath(); bctx.roundRect(x+13,y+h*0.45,w-26,8,2); bctx.fill();
      bctx.fillStyle="#5b3510"; bctx.font="bold 6px Arial"; bctx.textAlign="center"; bctx.fillText("СОК?",x+w/2,y+h*0.45+6);
      bctx.strokeStyle="#c9a77a"; bctx.lineWidth=1.5;
      bctx.beginPath(); bctx.moveTo(x+w/2+2,y+h*0.27); bctx.lineTo(x+w/2+7,y+h*0.15); bctx.stroke();
      break;
    }
    default:
      break;
  }
  if (d.wallEmbed) _drawWallEmbedSocketTo(bctx,d,true);
  // Интерактивные зоны получают читаемый, но дешёвый знак прямо в offscreen.
  if (d.ruleKind === "hallRug") {
    bctx.globalAlpha = 0.72;
    bctx.strokeStyle = "#fff3b0";
    bctx.lineWidth = 4;
    if (w >= h) {
      const cy = y + h / 2;
      for (let i = -1; i <= 1; i++) {
        const ax = x + w / 2 + i * 52;
        bctx.beginPath();
        bctx.moveTo(ax - 11, cy + 10); bctx.lineTo(ax, cy); bctx.lineTo(ax - 11, cy - 10);
        bctx.stroke();
      }
    } else {
      const cx = x + w / 2;
      for (let i = -1; i <= 1; i++) {
        const ay = y + h / 2 + i * 52;
        bctx.beginPath();
        bctx.moveTo(cx - 10, ay - 11); bctx.lineTo(cx, ay); bctx.lineTo(cx + 10, ay - 11);
        bctx.stroke();
      }
    }
  }
  bctx.globalAlpha = 1;
  bctx.restore();
}

function _drawDecorTo(bctx, wallEmbedOnly) {
  for (const d of decorItems) {
    if (wallEmbedOnly ? d.wallEmbed : !d.wallEmbed) _drawDecorItemTo(bctx, d);
  }
}

// Небольшие интерактивные сигналы. Дача здесь рисует только телеграф смены;
// сама мебель уже запечена в offscreen слое.
function drawLocationRuleDynamic() {
  if (locationRuleState.key === "hall" && locationRuleState.hallCharge > 0.08) {
    const charge = locationRuleState.hallCharge;
    const rug = decorItems.find(d => d.ruleKind === "hallRug");
    if (rug) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rug.x + 10, rug.y + 10, rug.width - 20, rug.height - 20, 8);
      ctx.clip();
      ctx.globalAlpha = 0.10 + charge * 0.34;
      ctx.strokeStyle = "#fff0a8";
      ctx.lineWidth = 5 + charge * 3;
      ctx.shadowColor = "#ffb300";
      ctx.shadowBlur = 8 + charge * 14;
      const stride = 58;
      const phase = (_now * (0.20 + charge * 0.28)) % stride;
      if (rug.width >= rug.height) {
        for (let sx = rug.x - rug.height + phase; sx < rug.x + rug.width + rug.height; sx += stride) {
          ctx.beginPath();
          ctx.moveTo(sx, rug.y + 14);
          ctx.lineTo(sx + 34, rug.y + rug.height - 14);
          ctx.stroke();
        }
      } else {
        for (let sy = rug.y - rug.width + phase; sy < rug.y + rug.height + rug.width; sy += stride) {
          ctx.beginPath();
          ctx.moveTo(rug.x + 14, sy);
          ctx.lineTo(rug.x + rug.width - 14, sy + 34);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = 0.30 + charge * 0.62;
    ctx.strokeStyle = "#fff3b0";
    ctx.lineWidth = 3 + charge * 3;
    ctx.shadowColor = "#ffb300";
    ctx.shadowBlur = 6 + charge * 12;
    for (let i = 0; i < 5; i++) {
      const back = 14 + i * 12;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(player.x + player.size / 2 - locationRuleState.hallDirX * back - locationRuleState.hallDirY * side * 9,
                 player.y + player.size / 2 - locationRuleState.hallDirY * back + locationRuleState.hallDirX * side * 9);
      ctx.lineTo(player.x + player.size / 2 - locationRuleState.hallDirX * (back + 15) - locationRuleState.hallDirY * side * 9,
                 player.y + player.size / 2 - locationRuleState.hallDirY * (back + 15) + locationRuleState.hallDirX * side * 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (locationRuleState.key === "kitchen") {
    for (const d of decorItems) {
      if (d.ruleKind !== "kitchenFood" || d.ruleConsumed) continue;
      const cx = d.x + d.width / 2;
      const cy = d.y + d.height / 2;
      const plateRadius = Math.min(42, Math.max(30, Math.min(d.width, d.height) * 0.25));
      ctx.save();
      ctx.fillStyle = "rgba(255,215,110,0.16)";
      ctx.beginPath(); ctx.arc(cx, cy, plateRadius * 1.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,248,220,0.94)";
      ctx.beginPath(); ctx.ellipse(cx, cy + 8, plateRadius, plateRadius * 0.44, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(130,70,20,0.62)"; ctx.lineWidth = 3; ctx.stroke();
      drawEmoji("🍗", cx, cy, plateRadius * 1.18);
      ctx.strokeStyle = "rgba(255,248,220,0.58)";
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 11, cy - plateRadius * 0.46);
        ctx.quadraticCurveTo(cx + i * 11 - 7, cy - plateRadius * 0.74, cx + i * 11 + 2, cy - plateRadius);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (locationRuleState.key === "country") {
    const rule = LOCATION_RULES.country;
    if (locationRuleState.countryPhaseTicks <= rule.telegraphTicks) {
      const ratio = 1 - locationRuleState.countryPhaseTicks / rule.telegraphTicks;
      ctx.save();
      ctx.globalAlpha = 0.18 + ratio * 0.42;
      ctx.strokeStyle = locationRuleState.countryPhase === 0 ? "#ffea70" : "#ef75ff";
      ctx.lineWidth = 4 + ratio * 5;
      const inset = 10 + ratio * 12;
      ctx.strokeRect(inset, WORLD.topPadding + inset, WORLD.width - inset * 2, getPlayBounds().bottom - inset * 2);
      ctx.globalAlpha = 0.16 + ratio * 0.22;
      for (let i = 0; i < 7; i++) {
        const y = 70 + i * 72;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(300, y - 22, 760, y + 28, WORLD.width, y - 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawLocationRuleForeground() {
  if (locationRuleState.key !== "street") return;
  const grass = _entityCenterInRuleDecor(player, "streetGrass");
  if (!grass) return;
  ctx.save();
  ctx.fillStyle = locationRuleState.streetHidden ? "rgba(55,105,42,0.52)" : "rgba(65,120,48,0.28)";
  ctx.beginPath();
  ctx.ellipse(player.x + player.size/2, player.y + player.size - 2, 32, 13, 0, 0, Math.PI*2);
  ctx.fill();
  if (locationRuleState.streetHidden) {
    const { x, y, width, height } = playerLabelBounds();
    ctx.fillStyle = "rgba(20,45,16,0.82)";
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 10); ctx.fill();
    ctx.fillStyle = "#dff5d6";
    setLabelFont("bold 12px");
    ctx.textAlign = "center";
    ctx.fillText("НЕ ВИДНО", x + width/2, y + 15, width-24);
  }
  ctx.restore();
}

// ===== ПАТТЕРНЫ ПОЛА =====
// Все паттерны рисуются с низкой прозрачностью поверх базового цвета пола.
// Это создаёт текстуру без перегруза — едва заметно, но убирает "пустоту".

// Паркет ёлочкой (hall, country) — крупная спокойная фактура 40×40px
function _drawParquet(bctx, b, floorY) {
  const size = 40;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 0.8;
  for (let gx = b.left; gx < b.right; gx += size) {
    for (let gy = floorY; gy < WORLD.height; gy += size) {
      const flip = (((gx - b.left) / size + (gy - floorY) / size) | 0) % 2 === 0;
      bctx.beginPath();
      if (flip) {
        bctx.moveTo(gx, gy);
        bctx.lineTo(gx + size, gy + size);
      } else {
        bctx.moveTo(gx + size, gy);
        bctx.lineTo(gx, gy + size);
      }
      bctx.stroke();
    }
  }
}

// Шахматная плитка (bathroom) — крупные квадраты 60×60px
function _drawCheckerboard(bctx, b, floorY) {
  const size = 60;
  bctx.fillStyle = "rgba(0,0,0,1)";
  for (let gx = b.left; gx < b.right; gx += size) {
    for (let gy = floorY; gy < WORLD.height; gy += size) {
      if ((((gx - b.left) / size + (gy - floorY) / size) | 0) % 2 === 0) {
        bctx.fillRect(gx, gy, size, size);
      }
    }
  }
}

// Горизонтальные доски (kitchen) — редкие швы через 36px
function _drawPlanks(bctx, b, floorY) {
  const plankH = 36;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 1;
  // Горизонтальные швы между досками
  for (let gy = floorY; gy < WORLD.height; gy += plankH) {
    bctx.beginPath();
    bctx.moveTo(b.left, gy);
    bctx.lineTo(b.right, gy);
    bctx.stroke();
  }
  // Вертикальные стыки — смещены на каждой доске (кирпичная раскладка)
  const plankW = 140;
  let row = 0;
  for (let gy = floorY; gy < WORLD.height; gy += plankH, row++) {
    const offset = (row % 2) * (plankW / 2);
    for (let gx = b.left + offset; gx < b.right; gx += plankW) {
      bctx.beginPath();
      bctx.moveTo(gx, gy);
      bctx.lineTo(gx, gy + plankH);
      bctx.stroke();
    }
  }
}

// Трава с вариациями (street) — noise-based тёмные пятна
function _drawGrassNoise(bctx, b, floorY, seed) {
  const step = 24;
  bctx.fillStyle = "rgba(0,0,0,1)";
  for (let gx = b.left; gx < b.right; gx += step) {
    for (let gy = floorY; gy < WORLD.height; gy += step) {
      // Используем valueNoise из level.js (доступна глобально)
      const n = valueNoise(
        Math.floor((gx - b.left) / step),
        Math.floor((gy - floorY) / step),
        seed
      );
      if (n > 0.72) {
        // Маленькое пятно травы
        bctx.beginPath();
        bctx.ellipse(gx + step / 2, gy + step / 2, step * 0.35, step * 0.25, n * Math.PI, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }
}

// Каменная плитка с трещинами (basement) — квадраты 40×40px + noise-трещины
function _drawBasementFloor(bctx, b, floorY, seed) {
  const size = GRID; // 40px — совпадает с сеткой
  bctx.strokeStyle = "rgba(255,255,255,1)";
  bctx.lineWidth = 0.8;
  // Горизонтальные швы
  for (let gy = floorY; gy < WORLD.height; gy += size) {
    bctx.beginPath(); bctx.moveTo(b.left, gy); bctx.lineTo(b.right, gy); bctx.stroke();
  }
  // Вертикальные швы
  for (let gx = b.left; gx < b.right; gx += size) {
    bctx.beginPath(); bctx.moveTo(gx, floorY); bctx.lineTo(gx, WORLD.height); bctx.stroke();
  }
  // Трещины — noise-based короткие линии внутри некоторых плит
  bctx.strokeStyle = "rgba(255,255,255,1)";
  bctx.lineWidth = 0.5;
  let crackIdx = 0;
  for (let gx = b.left; gx < b.right; gx += size) {
    for (let gy = floorY; gy < WORLD.height; gy += size) {
      const n = valueNoise(crackIdx, Math.floor((gy - floorY) / size), seed + 3);
      crackIdx++;
      if (n > 0.72) {
        // Диагональная трещина внутри плиты
        const cx = gx + size * 0.3 + n * size * 0.2;
        const cy = gy + size * 0.2;
        bctx.beginPath();
        bctx.moveTo(cx, cy);
        bctx.lineTo(cx + size * 0.35, cy + size * 0.55);
        bctx.stroke();
      }
    }
  }
}

// Деревянные доски с сучками (country) — широкие доски 48px + редкие сучки
function _drawWoodPlanks(bctx, b, floorY, seed) {
  const plankH = 48;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 1.5;
  // Горизонтальные швы
  for (let gy = floorY; gy < WORLD.height; gy += plankH) {
    bctx.beginPath();
    bctx.moveTo(b.left, gy);
    bctx.lineTo(b.right, gy);
    bctx.stroke();
  }
  // Сучки — маленькие эллипсы, позиция детерминирована через noise
  bctx.fillStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 0.8;
  let knotIdx = 0;
  for (let gy = floorY + plankH / 2; gy < WORLD.height; gy += plankH) {
    for (let gx = b.left + 60; gx < b.right - 60; gx += 180) {
      const n = valueNoise(knotIdx, Math.floor((gy - floorY) / plankH), seed + 7);
      knotIdx++;
      if (n > 0.65) {
        const kx = gx + (n - 0.65) * 80;
        bctx.beginPath();
        bctx.ellipse(kx, gy, 6, 4, 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.strokeStyle = "rgba(0,0,0,1)";
        bctx.beginPath();
        bctx.ellipse(kx, gy, 10, 7, 0, 0, Math.PI * 2);
        bctx.stroke();
      }
    }
  }
}

// Диспетчер паттернов пола — вызывается из _drawBgTo()
function _drawFloorPattern(bctx, locationKey, seed) {
  const b = getPlayBounds();
  const floorY = WORLD.height - WORLD.floorHeight;
  bctx.save();
  bctx.globalAlpha = 0.04; // фактура не должна спорить с игровыми объектами
  switch (locationKey) {
    case "hall":     _drawParquet(bctx, b, floorY);              break;
    case "bathroom": _drawCheckerboard(bctx, b, floorY);         break;
    case "kitchen":  _drawPlanks(bctx, b, floorY);               break;
    case "street":   _drawGrassNoise(bctx, b, floorY, seed);     break;
    case "country":  _drawWoodPlanks(bctx, b, floorY, seed);     break;
    case "basement": _drawBasementFloor(bctx, b, floorY, seed);  break;
  }
  bctx.restore();
}

// ===== ПАТТЕРНЫ СТЕН =====
// Все паттерны рисуются с очень низкой прозрачностью (0.07) — фактура, не узор.
// Обрезаются clip-регионом стены, не заходят на пол.

// Обои с ромбами (hall) — редкая диагональная фактура
function _drawWallDiamonds(bctx) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const step = 96;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 0.7;
  for (let x = -wallH; x < WORLD.width + wallH; x += step) {
    bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x + wallH, wallH); bctx.stroke();
    bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x - wallH, wallH); bctx.stroke();
  }
}

// Кафельная плитка на стене (bathroom) — крупные квадраты 120×120px
function _drawWallTiles(bctx) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const size = 120;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 1.5;
  for (let y = 0; y < wallH; y += size) {
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(WORLD.width, y); bctx.stroke();
  }
  let row = 0;
  for (let y = 0; y < wallH; y += size, row++) {
    const offset = (row % 2) * (size / 2);
    for (let x = offset; x < WORLD.width; x += size) {
      bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + size); bctx.stroke();
    }
  }
}

// Прямоугольные плитки-кафель (kitchen) — спокойная раскладка 160×80px
function _drawWallKitchenTiles(bctx) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const tileW = 160, tileH = 80;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 1;
  for (let y = 0; y < wallH; y += tileH) {
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(WORLD.width, y); bctx.stroke();
  }
  let row = 0;
  for (let y = 0; y < wallH; y += tileH, row++) {
    const offset = (row % 2) * (tileW / 2);
    for (let x = offset; x < WORLD.width; x += tileW) {
      bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + tileH); bctx.stroke();
    }
  }
}

// Лёгкие горизонтальные полосы неба (street) — атмосферные слои
function _drawWallSkyBands(bctx) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const bandH = 70;
  bctx.fillStyle = "rgba(255,255,255,1)";
  for (let y = 0; y < wallH; y += bandH * 2) {
    bctx.fillRect(0, y, WORLD.width, bandH * 0.25);
  }
}

// Кирпичная кладка (basement) — кирпичи 60×20px, кирпичная раскладка, тёмная
function _drawBasementWall(bctx, seed) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const brickW = 60, brickH = 20;
  bctx.strokeStyle = "rgba(255,255,255,1)";
  bctx.lineWidth = 1;
  // Горизонтальные швы
  for (let y = 0; y < wallH; y += brickH) {
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(WORLD.width, y); bctx.stroke();
  }
  // Вертикальные швы — кирпичная раскладка (offset через строку)
  let row = 0;
  for (let y = 0; y < wallH; y += brickH, row++) {
    const offset = (row % 2) * (brickW / 2);
    for (let x = offset; x < WORLD.width; x += brickW) {
      bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + brickH); bctx.stroke();
    }
  }
  // Пятна сырости — noise-based тёмные эллипсы
  bctx.fillStyle = "rgba(0,0,0,1)";
  let moistIdx = 0;
  for (let x = 40; x < WORLD.width - 40; x += 120) {
    for (let y = 10; y < wallH - 10; y += 80) {
      const n = valueNoise(moistIdx, Math.floor(y / 80), seed + 11);
      moistIdx++;
      if (n > 0.68) {
        bctx.beginPath();
        bctx.ellipse(x + n * 40, y + n * 20, 18 + n * 12, 10 + n * 8, n * Math.PI, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }
}

// Вагонка / горизонтальные доски (country) — редкие широкие доски 64px
function _drawWallPlanks(bctx, seed) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  const plankH = 64;
  bctx.strokeStyle = "rgba(0,0,0,1)";
  bctx.lineWidth = 1.2;
  for (let y = 0; y < wallH; y += plankH) {
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(WORLD.width, y); bctx.stroke();
  }
  // Редкие вертикальные стыки (как у вагонки)
  bctx.lineWidth = 0.6;
  let row = 0;
  for (let y = 0; y < wallH; y += plankH, row++) {
    const staggerX = (row % 3) * (WORLD.width / 3);
    for (let x = staggerX; x < WORLD.width + WORLD.width / 3; x += (WORLD.width / 3) * 2) {
      if (x > 0 && x < WORLD.width) {
        bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + plankH); bctx.stroke();
      }
    }
  }
}

// Диспетчер паттернов стен — вызывается из _drawBgTo() до декораций
function _drawWallPattern(bctx, locationKey, seed) {
  const wallH = WORLD.height - WORLD.floorHeight - 6;
  bctx.save();
  // Clip: рисуем только в области стены, не заходим на пол
  bctx.beginPath();
  bctx.rect(0, 0, WORLD.width, wallH);
  bctx.clip();
  bctx.globalAlpha = 0.035; // очень тонко — фактура, не доминанта
  switch (locationKey) {
    case "hall":     _drawWallDiamonds(bctx);         break;
    case "bathroom": _drawWallTiles(bctx);             break;
    case "kitchen":  _drawWallKitchenTiles(bctx);      break;
    case "street":   _drawWallSkyBands(bctx);          break;
    case "country":  _drawWallPlanks(bctx, seed);      break;
    case "basement": _drawBasementWall(bctx, seed);    break;
  }
  bctx.restore();
}

function _drawCountrySurrealBackground(bctx) {
  if (currentLocation.key !== "country") return;
  const step = (currentLevelProgression || getLevelProgression(level)).actStep;
  const intensity = step / ACT.length;
  bctx.save();
  bctx.globalAlpha = 0.08 + intensity * 0.16;

  // Невозможное внутреннее солнце и цветовые кольца — один раз в offscreen.
  const sx = WORLD.width * 0.54;
  const sy = 118;
  const colors = ["#ffef6e", "#ff7b5f", "#bb5cff", "#4ed7c8"];
  for (let i = 4; i >= 0; i--) {
    bctx.fillStyle = colors[i % colors.length];
    bctx.beginPath(); bctx.arc(sx, sy, 34 + i * 24 * intensity, 0, Math.PI * 2); bctx.fill();
  }

  // Одна широкая цветовая волна вместо сетки пересекающихся линий.
  bctx.globalAlpha *= 0.58;
  bctx.fillStyle = "#b75bc3";
  bctx.beginPath();
  bctx.moveTo(0, 286);
  bctx.bezierCurveTo(300, 238 - 30 * intensity, 720, 342 + 24 * intensity, WORLD.width, 274);
  bctx.lineTo(WORLD.width, 318);
  bctx.bezierCurveTo(760, 380 + 18 * intensity, 310, 282 - 18 * intensity, 0, 336);
  bctx.closePath(); bctx.fill();

  bctx.restore();
}

function _drawGroundTo(c) {
  const { key,palette } = currentLocation;
  const top = {hall:72,bathroom:114,kitchen:80,street:126,country:246}[key];
  const texture = {hall:_drawParquet,bathroom:_drawCheckerboard,kitchen:_drawPlanks,country:_drawWoodPlanks};
  c.save();
  c.beginPath(); c.rect(0,top,WORLD.width,getPlayBounds().bottom-top); c.clip();
  if (key === "street") {
    c.fillStyle = _mixHexColors(palette.floor,"#fff4c6",.39);
    c.fillRect(0,top,WORLD.width,getPlayBounds().bottom-top);
    c.fillStyle = palette.floor;
    c.globalAlpha = .4;
    c.beginPath(); c.moveTo(0,top);
    c.lineTo(WORLD.width,top); c.lineTo(WORLD.width,top+38);
    c.bezierCurveTo(830,top-12,380,top+80,0,top+27); c.fill();
  } else {
    const wash = c.createLinearGradient(0,top,0,top+180);
    wash.addColorStop(0,palette.floor+"00");
    wash.addColorStop(1,palette.floor+(key === "country" ? "55" : "75"));
    c.fillStyle = wash;
    c.fillRect(0,top,WORLD.width,getPlayBounds().bottom-top);
    c.globalAlpha = key === "bathroom" ? .035 : .045;
    texture[key](c,getPlayBounds(),top+110,levelSeed);
  }
  c.restore();
}

// ===== ФОН ЛОКАЦИИ =====
// Та же кисть, что у мебели, но без тёмной опорной кромки.
// Все силуэты вписаны в уже зарезервированные области getFixedDecorationRects.
function _drawWallObjects(c) {
  const { key, palette:p, decorations } = currentLocation;
  const { box, oval, line } = _obstacleBrush(c);
  const wash = (color, amount = .32) => _mixHexColors(color, p.wall, amount);
  const ink = wash(_mixHexColors("#49303a", p.trim, .54), .24);
  const wood = wash(p.object || "#bd7548");
  const cream = wash("#fff1ce", .18);
  const gold = wash(p.detail || "#efb353");
  const jade = wash("#53968b"), clay = wash("#da6b50");
  const night = parseInt(p.wall.slice(1, 3), 16) < 96;
  c.save();
  c.lineCap = c.lineJoin = "round";

  if (decorations.includes("window")) {
    box(72,72,166,116,14,cream,ink,2);
    box(79,79,152,102,8,wash(night ? "#756b9a" : "#b3e1ef"),ink,2);
    oval(200,103,13,13,cream);
    if (key === "country") {
      for (const [x,y] of [[103,118],[132,102],[181,124],[209,130]]) {
        line([x-17,173,x,y,x+17,173],null,0,jade);
        line([x,y+21,x,176],wood,3);
      }
    } else {
      for (const [x,y] of [[83,147],[131,139],[179,154]]) {
        box(x,y,46,177-y,2,wash("#b49886"));
        line([x-1,y,x+23,y-21,x+47,y],null,0,clay);
        for (const left of [x+9,x+27]) box(left,y+6,10,12,2,cream);
      }
    }
    for (const [points,width] of [[[155,79,155,181],6],[[79,125,231,125],5]]) {
      line(points,ink,width+3);
      line(points,cream,width);
    }
    line([91,105,106,90],cream,4);
    line([105,108,114,99],cream,2);
  }

  if (decorations.includes("painting") && !(isTutorialActive() && tutorialState.stage > 0)) {
    box(782,82,146,86,10,wood,ink,2);
    box(789,89,132,72,5,cream);
    box(795,95,120,60,3,wash("#ea9b79"));
    oval(881,119,17,17,gold);
    line([795,145,830,125,867,146,897,134,915,143,915,155,795,155],null,0,jade);
    // Портрет со спины. Кот смотрит на закат.
    oval(839,144,14,11,ink);
    line([827,132,828,114,836,121,842,121,851,114,851,132],null,0,ink);
    oval(839,130,12,8,ink);
    line([850,152,862,152,866,147],ink,4);
  }
  if (decorations.includes("lamp")) {
    line([1085,IS_MOBILE ? 99 : 71,1085,109],ink,3);
    oval(1085,146,12,14,cream);
    line([1052,145,1066,107,1104,107,1118,145],ink,2,wash(p.detail || "#d49160"));
    for (const x of [1070,1085,1100]) line([x,138,1085+(x-1085)*.64,114],cream,2);
  }
  if (decorations.includes("mirror")) {
    oval(1010,145,58,73,cream,ink,2);
    oval(1010,145,51,66,wash("#8bbcc9"),wash(p.trim),2);
    line([977,145,1024,99],cream,7);
    line([992,152,1027,117],cream,3);
  }
  if (decorations.includes("towel")) {
    line([85,225,177,225],ink,4);
    for (const x of [87,175]) oval(x,225,4,4,cream,ink,2);
    box(98,222,66,21,4,wash("#e8888b"),ink,1.8);
    for (const x of [109,115,151]) line([x,224,x,241],cream,3);
  }
  if (decorations.includes("shelves") || decorations.includes("rack")) {
    const kitchen = decorations.includes("shelves");
    const left = kitchen ? 72 : 332;
    const w = kitchen ? 176 : 116;
    if (!kitchen) {
      for (const x of [left+5,left+w-5]) box(x,73,6,164,3,wood,ink,2);
    }
    for (const y of kitchen ? [91,141] : [72,152,230]) {
      box(left,y,w,8,3,wood,ink,2);
      line([left+6,y+2,left+w-6,y+2],cream,1.5);
    }
    function jar(x, y, h, color) {
      box(x,y-h,25,h,6,color,ink,2);
      box(x,y-h-2,25,6,2,gold,ink,1.6);
      box(x+5,y-h+9,15,8,2,cream);
    }
    if (kitchen) {
      jar(91,90,25,jade);
      jar(123,90,23,clay);
      oval(211,77,9,7,null,ink,3);
      box(183,67,26,23,6,cream,ink,2);
      line([188,74,204,74],jade,3);
      for (let i=0; i<3; i++) box(103-i*2,134-i*7,48+i*4,6,3,cream,ink,1.6);
      jar(184,140,31,jade);
    } else {
      jar(348,151,35,clay);
      jar(379,151,31,jade);
      jar(409,151,44,wood);
      jar(357,229,40,jade);
      jar(393,229,32,clay);
    }
  }
  if (decorations.includes("calendar")) {
    box(1030,108,78,87,6,cream,ink,2);
    box(1030,108,78,17,4,clay);
    for (const x of [1045,1093]) line([x,107,x,116],ink,3);
    for (const x of [1042,1063,1084]) {
      for (const y of [136,154,172]) box(x,y,12,9,2,wash(p.trim,.66));
    }
    line([1062,154,1076,164],clay,3);
    line([1076,154,1062,164],clay,3);
  }
  if (decorations.includes("clock")) {
    oval(940,90,26,26,wood,ink,2);
    oval(940,90,22,22,cream);
    for (const d of [-18,18]) {
      oval(940+d,90,2,2,ink);
      oval(940,90+d,2,2,ink);
    }
    line([940,78,940,90,950,97],ink,3);
  }
  if (decorations.includes("fireplace")) {
    box(957,109,136,127,7,wash("#c47e5a"),ink,2);
    box(975,131,100,95,22,wash("#603b40"),ink,2);
    box(942,92,166,23,6,wood,ink,2);
    line([951,97,1099,97],cream,3);
    line([997,209,995,182,1010,191,1028,145,1036,177,1049,168,1054,207],null,0,clay);
    oval(1026,197,14,20,gold);
    for (const d of [-1,1]) line([993,213+d*5,1057,213-d*5],wood,9);
  }
  if (decorations.includes("sun")) {
    if (night) {
      oval(1080,77,32,32,cream);
      oval(1094,67,29,29,p.wall);
    } else {
      oval(1080,81,32,32,wash("#ffcb50",.12),cream,3);
      for (const d of [-1,1]) line([1080+d*24,57,1080+d*29,52],cream,3);
    }
  }
  if (decorations.includes("clouds")) {
    for (const [x,y] of [[145,91],[364,64],[959,96]]) {
      const cloud = wash("#fff9e9",night ? .72 : .17);
      box(x-48,y-5,96,23,12,wash(p.accent,.49));
      for (const [dx,r] of [[-25,17],[0,26],[25,19]]) oval(x+dx,y-3,r,r*.79,cloud);
      box(x-39,y-4,78,16,8,cloud);
    }
  }
  if (decorations.includes("cobweb")) {
    const thread = "#88786c";
    c.globalAlpha = .54;
    for (let i=0; i<=4; i++) {
      const a = i * Math.PI / 8;
      line([60,20,60+Math.cos(a)*57,20+Math.sin(a)*57],thread,1.5);
    }
    for (const r of [14,31,49]) {
      c.beginPath(); c.arc(60,20,r,0,Math.PI/2); c.stroke();
    }
  }
  if (decorations.includes("wallpipe")) {
    c.globalAlpha = 1;
    box(0,104,WORLD.width,12,0,"#3e4242");
    line([0,107,WORLD.width,107],"#565552",2);
    for (let x=80; x<WORLD.width-80; x+=220) {
      box(x-8,100,16,20,3,"#795947","#34292a",2);
      line([x-3,104,x-3,115],"#a17959",2);
    }
  }
  c.restore();
}

function _drawBgTo(bctx) {
  const p = currentLocation.palette;
  // OPT 13: используем WORLD.width/height вместо canvas.width/height
  bctx.fillStyle = p.wall; bctx.fillRect(0,0,WORLD.width,WORLD.height);
  bctx.fillStyle = p.floor; bctx.fillRect(0,WORLD.height-WORLD.floorHeight,WORLD.width,WORLD.floorHeight);
  bctx.fillStyle = p.trim; bctx.fillRect(0,WORLD.height-WORLD.floorHeight-6,WORLD.width,6);

  // Паттерн стены — рисуется поверх базового цвета стены, до декораций
  _drawWallPattern(bctx, currentLocation.key, levelSeed);

  // Паттерн пола — рисуется поверх базового цвета пола, до декораций стен
  _drawFloorPattern(bctx, currentLocation.key, levelSeed);

  _drawWallObjects(bctx);
  _drawCountrySurrealBackground(bctx);
  if (currentLocation.key !== "basement") _drawGroundTo(bctx);
}

// Тёплый свет ложится поверх кладки, контуры стен остаются видны.
function _drawBasementBulb(bctx) {
  bctx.save();
  const bx = WORLD.width / 2, by = 18;

  // Конус света — рисуем первым, он самый нижний слой лампочки
  bctx.fillStyle = "rgba(200,160,40,0.07)";
  bctx.beginPath();
  bctx.moveTo(bx - 12, by + 22);
  bctx.lineTo(bx - 90, WORLD.height - WORLD.floorHeight - 6);
  bctx.lineTo(bx + 90, WORLD.height - WORLD.floorHeight - 6);
  bctx.lineTo(bx + 12, by + 22);
  bctx.closePath(); bctx.fill();

  const { box, oval, line } = _obstacleBrush(bctx);
  line([bx,0,bx,by],"#776254",3);
  oval(bx,by+21,13,14,"#d4a450","#835935",2);
  line([bx-5,by+18,bx,by+26,bx+5,by+18],"#fff1c1",2);
  box(bx-8,by-2,16,13,4,"#85654b","#392e2a",2);
  line([bx-6,by+3,bx+6,by+3],"#bd9771",2);
  bctx.restore();
}
