// Вывески автомата. Пары цифр — координаты вершин на сетке 6×8.
// Пробел начинает новый штрих. Скосы и округлые стыки остаются гладкими при любом DPR.
const _ARCADE_GLYPHS = {
  " ": "", "!": "3035 3838", "·": "3444", "/": "0860", "+": "0464 3137",
  "0": "105061675818070110 0761", "1": "123038 1858", "2": "01105061635414050868",
  "3": "005061635465675808 2454", "4": "5058 50200565", "5": "6000035364675808",
  "6": "50100107185867645303", "7": "00606228", "8": "105061635414030110 1405071858676554",
  "9": "18586761501001031464",
  A: "080220406268 0565", B: "08005061635404 5465675808", C: "60100107185868",
  E: "60000868 0454", G: "601001071858676434", M: "0800346068",
  O: "105061675818070110", P: "08005061635404", S: "60100103145465675808",
  T: "0060 3038",
  Б: "6000085867655404", Г: "080060", Д: "0716205057 09076769",
  Ё: "62020868 0555 1010 5050", Ж: "000124446160 080724446768 3038",
  З: "005061635465675808 2454", И: "00086068", Й: "02086268 203140",
  К: "0008 60612404 246768", Л: "0817206068", Н: "0008 0464 6068", П: "08006068",
  У: "00031464675818 6064", Х: "0068 0860", Ч: "00031464 6068", Ш: "00086860 3038",
  Ь: "00085867655404", Ю: "0008 0424 305061675838272130", Я: "68601001031464 3408",
};
for (const [letter, latin] of Object.entries({ А:"A", В:"B", Е:"E", М:"M", О:"O", Р:"P", С:"C", Т:"T" })) {
  _ARCADE_GLYPHS[letter] = _ARCADE_GLYPHS[latin];
}

function _arcadeText(text, cx, cy, unit, color, maxWidth = WORLD.width, depth = 0) {
  const height = unit*7;
  const step = Math.min(unit*6, maxWidth/text.length);
  const x = cx - (text.length-1)*step/2;
  const dx = step/10, dy = height/10;
  ctx.save();
  ctx.lineWidth = Math.min(dx, dy) * (depth === 2 ? 2.2 : 1.8);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let layer = depth; layer >= 0; layer--) {
    const y = cy + layer*dy;
    const ink = layer ? (layer === 1 ? "#be4536" : "#661f47") : color;
    ctx.fillStyle = ctx.strokeStyle = ink;
    for (let i = 0; i < text.length; i++) {
      const px = x + i*step;
      ctx.beginPath();
      if (text[i] === "◀" || text[i] === "▶") {
        const tip = (text[i] === "◀" ? -1 : 1) * dx*3;
        ctx.moveTo(px+tip, y);
        ctx.lineTo(px-tip, y-4*dy);
        ctx.lineTo(px-tip, y+4*dy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        continue;
      }
      const glyph = _ARCADE_GLYPHS[text[i].toUpperCase()] ?? _ARCADE_GLYPHS["!"];
      for (const stroke of glyph.split(" ")) {
        for (let j = 0; j < stroke.length; j += 2) {
          const ax = px + (Number(stroke[j])-3)*dx;
          const ay = y + (Number(stroke[j+1])-4)*dy;
          if (!j) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

const _ARCADE_CAT = [
  "  YY          YY   ",
  "  YOYY      YYOY  b",
  "  YPPOYYYYYYOPPY bb",
  "  YYYYOYOYOYYYYY b ",
  "  OYYYOOOOOYYYYO   ",
  " YYYYYYYYYYYYYYYY  ",
  " YYYKKYYYYYYKKYYY  ",
  " YYYWWKYYYYKWWYYY  ",
  "YOOYWKKYOOYKKWYOOY ",
  "YYYPPYYKPPKYYPPYYY ",
  " WWYYYWWKKWWYYYWW  ",
  "YY OYWWKWWKWWYO YY ",
  "  Y OWWWWWWWWO Y   ",
  "      OOOOOO       ",
];

const _ARCADE_HAT = [
  "   rrrr       ",
  "  rrdrrhr     ",
  " rr drrrhr    ",
  " WW drrrrrr   ",
  "WWWsdrrrrrrr  ",
  " ss  WWWWWWWW ",
  "     sWWWWWWs ",
];

const _ARCADE_POO = [
  "     a      a   ",
  "    a      a    ",
  "     a      a   ",
  "        R       ",
  "       RRR      ",
  "     RRHRRD     ",
  "    RHHHRRRD    ",
  "     RRDDDD     ",
  "   RRRRRRRRRD   ",
  "  RHWWWRRWWWRD  ",
  "  RRWWKRRWWKRD  ",
  "   DDRRRRRRDD   ",
  " RRRRRWWWWRRRRD ",
  "RHHHRRRRRRRRRRRD",
  "DRRRRRRRRRRRRRDD",
  " DDDDDDDDDDDDDD ",
];

function _arcadeSprite(rows, cx, cy, size) {
  const palette = {
    Y:"#ffcf4f", O:"#e78a35", W:"#fff7d9", K:"#21152f", P:"#ff8282", b:"#54ecfa",
    R:"#b25b37", D:"#753450", H:"#ffae52", a:"#9386bc",
    r:"#ff3c4d", h:"#ff8e72", d:"#ae2148", s:"#bdddf4",
  };
  const x = cx - rows[0].length*size/2;
  const y = cy - rows.length*size/2;
  for (let row = 0; row < rows.length; row++) {
    for (let col = 0; col < rows[row].length; col++) {
      const color = palette[rows[row][col]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x+col*size, y+row*size, size, size);
    }
  }
}
