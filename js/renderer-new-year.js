// При панике правый верхний угол мира может оказаться выше края Canvas.
function newYearTopInset(x, y) {
  if (!urgencyFeedbackStage || y > 80) return 0;
  const { b, d, f } = ctx.getTransform();
  return Math.max(0, -(b*x + f)/d);
}

// Колпак рисуется в локальных координатах головы вместе с наклоном спрайта.
function drawNewYearHat(character, size) {
  const cat = character === "cat";
  const ink = "#32213c";
  const fur = "#fff9e6";
  const folded = cat ? "#a81b46" : "#2547a8";
  ctx.save();
  ctx.scale(size / 44, size / 44);
  ctx.translate(cat ? 1 : -1, cat ? -7 : -11);
  ctx.scale(cat ? .84 : -.98, 1);
  ctx.rotate(.07);
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ink;

  // Отворот ткани, блик и тень под свисающим кончиком.
  ctx.fillStyle = cat ? "#f53745" : "#208aff";
  ctx.beginPath();
  ctx.moveTo(-14,-4);
  ctx.lineTo(-9,-16);
  ctx.lineTo(-18,-10);
  ctx.quadraticCurveTo(-16,-22,-7,-21);
  ctx.quadraticCurveTo(2,-21,14,-4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = folded;
  ctx.beginPath();
  ctx.moveTo(-14,-5); ctx.lineTo(-9,-16);
  ctx.quadraticCurveTo(-9,-9,12,-7);
  ctx.lineTo(13,-4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cat ? "#ff8e72" : "#82eaff";
  ctx.beginPath(); ctx.ellipse(2,-14,4,1.3,.72,0,Math.PI*2); ctx.fill();

  ctx.fillStyle = "#bed7f3";
  ctx.beginPath(); ctx.roundRect(-16,-7,32,7,3.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.roundRect(-15.5,-7,30,4.8,2.4); ctx.fill();
  ctx.fillStyle = "#bed7f3";
  ctx.beginPath(); ctx.arc(-18,-11,5,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.arc(-18.5,-12,3.7,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

const _BULB_COLORS = ["#ff595e", "#ffda57", "#52efd2", "#76aeff", "#ff83ba"];

function _drawLightStrand(c, x, width, sag, count, radius, time) {
  c.beginPath();
  c.moveTo(x, 0);
  c.quadraticCurveTo(x + width/2, 2*sag, x + width, 0);
  c.strokeStyle = "#101126"; c.lineWidth = 4; c.stroke();
  c.strokeStyle = "#42817b"; c.lineWidth = 2; c.stroke();
  for (let i=0; i<count; i++) {
    const t = (i+.5)/count;
    const bx = Math.round(x + width*t);
    const by = Math.round(4*sag*t*(1-t));
    const y = by + 1.8*radius;
    const color = _BULB_COLORS[(i + Math.floor(Math.abs(x)/40)) % _BULB_COLORS.length];
    c.fillStyle = "#29465b";
    c.fillRect(bx-radius*.6, by-1, radius*1.2, radius+2);
    c.fillStyle = color;
    c.globalAlpha = .12 + .06*Math.sin(time*.003 + bx);
    c.beginPath(); c.arc(bx,y,radius*2.6,0,Math.PI*2); c.fill();
    c.globalAlpha = 1;
    c.beginPath(); c.ellipse(bx,y,radius,radius*1.2,0,0,Math.PI*2); c.fill();
    c.fillStyle = "#fff9de";
    c.fillRect(bx-radius*.55, y-radius*.7, radius*.6, radius*.8);
  }
}

// Снежинки на целочисленной сетке в стиле спрайтов меню.
function _drawSnowflake(c, x, y, step) {
  c.fillRect(x, y-6*step, step, 13*step);
  for (const dx of [-step, step]) {
    for (const dy of [-step, step]) {
      c.fillRect(x+dx, y+3*dy, step, step);
      c.fillRect(x+2*dx, y+4*dy, step, step);
      c.fillRect(x + (dx > 0 ? dx : 2*dx), y+dy, 2*step, step);
      c.fillRect(x + (dx > 0 ? 3*dx : 5*dx), y+2*dy, 3*step, step);
      c.fillRect(x+4*dx, y + (dy > 0 ? 3*dy : 4*dy), step, 2*step);
    }
  }
}

// В комнатах гирлянда и узор попадают в кэш фона под мебелью.
function drawNewYearRoom(c) {
  c.save();
  for (const x of [0, WORLD.width-200]) {
    _drawLightStrand(c, x, 200, 15, 7, 4, 0);
    c.fillStyle = "rgba(224,246,255,.42)";
    _drawSnowflake(c, x+48, 48, 2);
    _drawSnowflake(c, x+112, 82, 1);
    _drawSnowflake(c, x+168, 60, 2);
  }
  c.restore();
}

function drawNewYearScreen() {
  const menu = gameState === GameState.START;
  const act = gameState === GameState.ACT_COMPLETE;
  ctx.save();
  if (act) {
    // У высокого заголовка отчёта оставляем свободным весь центр.
    _drawLightStrand(ctx, -60, 200, 46, 6, 5, _now);
    _drawLightStrand(ctx, 1060, 200, 46, 6, 5, _now);
  } else {
    const sag = menu || gameState === GameState.WIN ? 16 : 54;
    for (let x=-150; x<WORLD.width; x+=300) _drawLightStrand(ctx, x, 300, sag, 10, 5, _now);
  }

  // В меню снег появляется ниже спрайтов вывески. Поля свободны от кнопок.
  const snowTop = menu ? 200 : 100;
  for (let i=0; i<44; i++) {
    const y = (i*137 + _now*(.014 + i%3*.006)) % 740 - 20;
    if (y < snowTop) continue;
    const edge = 52 + Math.sin(_now*.0008 + i*2.7)*29;
    const x = Math.round(i%2 ? WORLD.width-edge : edge);
    ctx.globalAlpha = Math.min(1, (y-snowTop)/50);
    ctx.fillStyle = i%4 < 2 ? "#b1dafa" : "#fff9e6";
    if (i%3 === 0) _drawSnowflake(ctx, x, Math.round(y), i%5 === 0 ? 3 : 2);
    else ctx.fillRect(x, Math.round(y), 3, 3);
  }
  ctx.restore();
}
