// ===== ПРЕПЯТСТВИЯ — рисунок в локальных координатах коллизии =====
const OBSTACLE_CLUES = {
  hall: "armchair", bathroom: "laundry", kitchen: "table", street: "bench", country: "dresser",
};

function _mixHexColors(base, target, amount) {
  if (!/^#[0-9a-fA-F]{6}$/.test(base || "") || !/^#[0-9a-fA-F]{6}$/.test(target || "")) return base;
  const a = parseInt(base.slice(1), 16);
  const b = parseInt(target.slice(1), 16);
  const mix = channel => Math.round(channel(a) + (channel(b) - channel(a)) * amount);
  const red = value => (value >> 16) & 255;
  const green = value => (value >> 8) & 255;
  const blue = value => value & 255;
  return "#" + [mix(red), mix(green), mix(blue)]
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
}

function _obstacleBrush(c) {
  function paint(fill, edge, weight) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (edge) { c.lineWidth = weight; c.strokeStyle = edge; c.stroke(); }
  }
  function box(x, y, w, h, r, fill, edge, weight = 3) {
    c.beginPath(); c.roundRect(x, y, w, h, r); paint(fill, edge, weight);
  }
  function oval(x, y, w, h, fill, edge, weight = 3, tilt = 0) {
    c.beginPath(); c.ellipse(x, y, w, h, tilt, 0, Math.PI * 2); paint(fill, edge, weight);
  }
  function line(points, edge, weight = 3, fill) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (!i) c.moveTo(points[i], points[i+1]);
      else c.lineTo(points[i], points[i+1]);
    }
    if (fill) c.closePath();
    paint(fill, edge, weight);
  }
  return { box, oval, line };
}

function _drawObstacleTo(c, ob, clue = false, alternate = false) {
  const ink = "#49303a", milk = "#fff1ce";
  const { x, y, width:w, height:h, type } = ob;
  const { box, oval, line } = _obstacleBrush(c);
  const mid = w/2, half = h/2;
  const outside = currentLocation.key === "country";
  const palette = currentLocation.palette;
  const tint = color => palette.object ? _mixHexColors(color, palette.object, 0.30) : color;
  const detail = color => palette.detail ? _mixHexColors(color, palette.detail, 0.32) : color;
  const honey = detail("#f3bd61");
  const material = obstacleCatalog[type];
  const oak = tint(alternate ? _mixHexColors("#be7142", material.color, 0.46) : "#be7142");
  const maple = detail(alternate ? _mixHexColors("#e9a458", material.detail, 0.4) : "#e9a458");
  const dark = "#743d35";
  const blue = tint("#92d0ce"), navy = "#355366", teal = "#458787";
  const clay = "#c3513b", coral = "#ff8960", white = detail("#fff9e9");
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.lineCap = c.lineJoin = "round";
  if (!isObstacleSolid(ob)) {
    const pending = ob.rulePendingSolid;
    box(3,3,w-6,h-6,13,pending ? "#ffd25080" : "#913a9424");
    for (const i of [1,-1]) for (const j of [1,-1]) {
      const px = i > 0 ? 5 : w-5, py = j > 0 ? 5 : h-5;
      line([px+13*i,py,px,py,px,py+13*j],pending ? "#b5671d" : "#894b81",3);
    }
    oval(mid,half,w*.42,h*.22,"#9d549e99");
    oval(mid,half,17,10,"#f7d27b","#734061",2,.2);
    line([mid,half-6,mid,half,mid+8,half+2],"#734061",2);
    c.restore();
    return;
  }
  box(2,h-15,w-4,15,7,"#50273b38");
  const scratches = (left, top, color) => {
    for (let i=0; i<3; i++) line([left+i*5,top,left+i*5-3,top+9-i],color,2);
  };
  switch (type) {
    case "wardrobe": {
      box(5,9,w-10,h-11,6,dark,ink);
      box(5,10,w-10,h-17,5,oak,ink);
      const top = h > 125 ? 38 : 16;
      for (const left of [10,mid+2]) {
        if (top > 16) box(left,16,mid-12,18,3,maple,dark,2);
        box(left,top,mid-12,h-top-13,4,maple,dark,2);
        box(left+4,top+4,mid-20,h-top-21,3,"#d48a4a");
        line([left+5,h-20,left+5,top+5,left+mid-17,top+5],"#ffce87",2);
      }
      for (const dx of [-9,9]) box(mid+dx-2.5,top+(h-top-13)/2-8,5,16,3,honey,ink,2);
      box(2,3,w-4,10,4,oak,ink);
      line([8,6,w-9,6],"#f6c288",2);
      break;
    }
    case "dresser": case "counter": {
      const counter = type === "counter";
      const wood = outside ? "#65958b" : counter ? "#b7513b" : oak;
      box(5,9,w-10,h-11,6,dark,ink);
      box(5,10,w-10,h-17,4,wood,ink);
      if (counter) {
        for (const left of [11,mid+3]) {
          box(left,32,mid-14,h-44,3,"#e17d50",dark,2);
          box(left+mid/2-17,37,20,5,2,honey,dark,1.5);
        }
        box(2,3,w-4,24,7,"#cee1d6",navy);
        box(4,4,w-8,16,5,white);
        if (!alternate) {
          box(19,38,27,32,3,milk,dark,2);
          line([23,62,42,62],teal,3);
        }
      } else {
        for (let i=0; i<3; i++) {
          const top = 23+i*16;
          box(10,top,w-20,14,3,outside ? detail("#99b89a") : detail("#ecab68"),ink,2);
          for (const t of [.29,.71]) oval(w*t,top+7,4,3,honey,ink,1.8);
        }
        box(2,3,w-4,17,5,wood,ink);
        box(4,4,w-8,10,3,outside ? "#9cc6ad" : maple);
        if (outside && clue) {
          line([w-26,38,w-26,52,w-34,52],"#613348",14);
          line([w-26,38,w-26,52,w-34,52],"#e7665d",10);
          line([w-30,43,w-22,43],milk,3);
        }
      }
      break;
    }
    case "armchair": {
      const plum = tint(alternate ? "#655273" : "#955285"), mauve = detail(alternate ? "#ae81a1" : "#c47bb1");
      box(6,23,w-12,h-25,10,"#613957",ink);
      box(4,3,w-8,h-16,18,plum,ink);
      box(8,5,w-16,33,14,mauve);
      line([17,11,45,11],"#edb0c9",3);
      for (const dx of [-12,12]) oval(mid+dx,23,3,3,"#82446a");
      box(13,38,w-26,29,10,plum,ink);
      box(17,40,w-34,19,8,"#e59bc4");
      for (const left of [2,w-18]) {
        box(left,30,16,41,8,mauve,ink);
        line([left+5,37,left+5,49],"#f6b4ca",3);
      }
      if (clue) {
        scratches(w-14,48,ink);
        oval(w-10,46,5,4,milk); oval(w-6,43,4,4,white);
      }
      break;
    }
    case "flowerPot": {
      const green = "#37614b";
      for (const side of [-1,1]) {
        oval(mid+side*14,h*.34,14,h*.31,green,ink,3,side*.39);
        oval(mid+side*21,h*.51,13,20,"#69974c",green,3,side*1.12);
        line([mid,h*.65,mid+side*26,h*.39],"#b8c76d",2);
      }
      oval(mid,h*.35,14,h*.32,"#91b44b",green);
      line([mid,h*.48,mid+1,19],green,3);
      for (let i=0; i<5; i++) oval(mid+Math.sin(i*1.257)*10,20+Math.cos(i*1.257)*9,7,7,"#f67255",ink,1.6);
      oval(mid,20,6,6,honey,ink,1.5);
      line([7,h*.59,w-7,h*.59,w-13,h-3,13,h-3],ink,3,clay);
      box(4,h*.58,w-8,12,4,coral,ink);
      line([18,h*.58+17,19,h-9],"#ffd296",3);
      break;
    }
    case "cabinet": {
      box(3,3,w-6,h-5,8,teal,navy);
      box(3,3,w-6,h-12,7,white,navy);
      box(10,11,w-20,h-29,5,blue,navy,2);
      line([19,half,mid+4,17],"#ecfff7",6);
      line([20,half+13,mid+8,28],"#ecfff7",2);
      box(w-22,half-8,7,21,3,milk,navy,2);
      break;
    }
    case "sink": {
      box(3,12,w-6,h-14,15,"#75a4af",navy);
      box(2,10,w-4,h-20,14,white,navy);
      box(10,25,w-20,36,14,"#7ab6bd",navy,2);
      box(12,31,w-24,28,12,"#bee3dc");
      oval(mid,46,5,4,navy);
      line([mid-8,16,mid-8,7,mid,7,mid,28],navy,10);
      line([mid-8,16,mid-8,7,mid,7,mid,28],"#a4ced1",5);
      for (const dx of [-22,22]) oval(mid+dx,18,5,5,dx<0 ? "#ee7e73" : "#6fbee1",navy,2);
      break;
    }
    case "toilet": {
      box(4,3,w-8,30,8,blue,navy);
      box(5,3,w-10,15,6,white,navy,2);
      box(mid-7,8,14,5,3,"#7aa5b2");
      box(9,24,w-18,54,23,"#8cb8c0",navy);
      box(7,22,w-14,48,21,white,navy);
      box(14,26,w-28,36,15,"#deeee9");
      line([23,34,36,34],white,4);
      break;
    }
    case "laundry": {
      line([4,18,76,18,68,76,12,76],ink,3,alternate ? detail("#78aeab") : "#d59652");
      for (const y of [42,56]) {
        for (const x of [19,36,53]) box(x,y,10,7,3,alternate ? navy : "#8d503e");
      }
      oval(25,17,14,11,teal,ink);
      oval(43,15,16,12,milk,ink);
      oval(61,17,11,9,"#bc8ab2",ink);
      box(2,19,76,13,5,alternate ? blue : honey,ink);
      if (clue) {
        line([47,16,47,37,57,38],ink,18);
        line([47,16,47,37,57,38],"#e7665d",13);
        for (const y of [21,28]) line([42,y,52,y],milk,3);
      }
      break;
    }
    case "fridge": {
      const door = Math.round(h*.34);
      box(4,3,w-8,h-5,10,teal,ink);
      box(3,3,w-6,h-12,11,blue,ink);
      box(5,5,w-10,door-5,8,"#d8f0db");
      box(6,door+3,w-12,h-door-17,7,tint("#ade3d6"));
      line([5,door,w-5,door],navy,3);
      for (const y of [door-10,door+11]) box(11,y-3,23,6,3,white,navy,1.8);
      break;
    }
    case "table": {
      box(5,21,w-10,h-23,9,dark,ink);
      box(2,5,w-4,h-16,9,oak,ink);
      box(2,3,w-4,h-24,9,maple,ink);
      line([12,10,w-13,10],"#ffce87",3);
      line([18,37,62,37],"#d98943",2);
      if (alternate) {
        line([98,25,130,25],"#d98943",2);
        break;
      }
      line([w-69,3,w-29,3,w-29,h-15,w-47,h-7,w-69,h-14],dark,2,milk);
      line([w-63,6,w-63,h-16],clay,3);
      line([w-36,6,w-36,h-16],clay,3);
      line([w-67,h-22,w-31,h-22],clay,3);
      if (clue) scratches(31,18,dark);
      break;
    }
    case "stool": {
      const seat = Math.round(h*.64);
      const paint = ob.moving ? "#5d9d89" : "#df6447";
      box(6,seat-7,w-12,h-seat+2,4,dark,ink);
      for (const left of [4,w-14]) box(left,seat-7,10,h-seat+5,3,oak,ink,2.4);
      line([11,h-10,w-11,h-10],maple,3);
      box(2,7,w-4,seat-2,10,dark,ink,2.5);
      box(2,2,w-4,seat-2,10,paint,ink,2.5);
      line([10,7,w-13,7],"#ffffff80",2);
      box(mid-8,seat*.5-2,16,6,3,dark,ink,1.6);
      break;
    }
    case "bench": {
      box(6,11,w-12,h-14,8,"#426862",ink);
      for (const [top,depth] of [[4,21],[32,16],[50,15]]) {
        box(3,top,w-6,depth,4,alternate ? teal : oak,ink);
        line([10,top+4,w-10,top+4],alternate ? blue : maple,3);
        for (const x of [15,w-15]) oval(x,top+depth*.55,2,2,dark);
      }
      for (const x of [10,w-24]) box(x,29,14,36,6,"#508679",ink);
      if (clue) scratches(41,10,milk);
      break;
    }
    case "tree": case "bush": {
      const tree = type === "tree", pine = "#214d40", lime = detail("#a5c653");
      const crown = tree ? h*.73 : h-3;
      if (tree) {
        box(4,h-24,w-8,22,10,"#82613c",ink);
        box(7,h-25,w-14,14,7,"#bb9253",ink,2);
        line([mid-10,h*.5,mid+10,h*.5,mid+11,h-22,mid+23,h-13,mid-23,h-13,mid-11,h-22],ink,3,oak);
        line([mid-5,h-25,mid-7,h-17],dark,3);
      }
      box(2,crown*.32,w-4,crown*.68,tree ? 19 : 14,pine,ink);
      box(4,crown*.26,w-8,crown*.6,17,"#46834f",pine,3);
      const n = Math.round(w/36);
      for (let i=0; i<n; i++) {
        const x = 4+(w-8)*(i+.5)/n;
        oval(x,crown*.44,(w-8)/n*.54,crown*.29,tint("#72a94f"));
        oval(x-2,crown*.31,w/n*.36,crown*.18,lime);
      }
      if (tree) {
        oval(mid,crown*.35,24,crown*.33,tint("#72a94f"));
        oval(mid-5,crown*.22,16,crown*.17,lime);
        line([mid-11,crown*.22,mid-7,crown*.15],"#d4df76",4);
      }
      for (const x of [w*.23,w*.68]) line([x,crown*.61,x+4,crown*.66,x+10,crown*.59],pine,2.5);
      break;
    }
    case "crate": case "crate_stack": {
      const count = type === "crate" ? 1 : Math.max(2,Math.floor(h/52));
      for (let i=0; i<count; i++) {
        const top = i*h/count+2, d = h/count-4;
        box(3,top,w-6,d,4,oak,ink);
        box(10,top+6,w-20,d-14,2,dark,ink,2);
        for (const [a,b] of [[11,w-11],[w-11,11]]) {
          line([a,top+8,b,top+d-9],ink,12);
          line([a,top+8,b,top+d-9],maple,8);
          oval(a,top+8,2,2,ink);
        }
      }
      break;
    }
    case "woodpile": {
      box(3,5,w-6,h-7,6,dark,ink);
      for (let row=0; row<2; row++) for (let i=0; i<5; i++) {
        const x = 19+i*30+(row ? 3 : 0), y = 27+row*32;
        oval(x,y,15,16,i%2 ? maple : "#ffca7e",ink,2.5);
        oval(x-1,y,8,9,null,oak,2);
        line([x+3,y+1,x+10,y-8],dark,2);
      }
      box(2,2,w-4,9,3,"#618886",ink);
      break;
    }
    case "rockingChair": {
      box(9,5,w-18,60,15,oak,ink);
      box(16,3,w-32,40,9,"#f0bf74",ink);
      for (const x of [26,35,44,53]) line([x,10,x,34],oak,3);
      box(8,38,w-16,25,11,"#74a89a",ink);
      for (const left of [4,w-17]) box(left,26,13,32,6,maple,ink);
      for (const x of [18,w-18]) line([x,58,x,71],ink,6);
      for (const [color,size] of [[ink,10],[oak,5]]) {
        c.beginPath(); c.moveTo(6,64); c.bezierCurveTo(20,77,60,77,74,64);
        c.strokeStyle = color; c.lineWidth = size; c.stroke();
      }
      break;
    }
    case "barrel": case "barrel_stack": {
      const count = type === "barrel" ? 1 : Math.max(2,Math.round(w/64));
      for (let i=0; i<count; i++) {
        const a = w/count, left = i*a;
        box(left+4,9,a-8,h-12,14,oak,ink);
        for (const t of [.38,.62]) line([left+a*t,18,left+a*t,h-6],dark,2);
        for (const t of [.35,.72]) box(left+2,h*t,a-4,9,4,"#669297",ink,2.5);
        oval(left+a/2,13,a/2-5,10,maple,ink);
        oval(left+a*.63,13,4,3,dark);
      }
      break;
    }
    case "pipe": case "chain": {
      box(2,2,w-4,h-4,6,"#423941","#271e24");
      if (type === "pipe") {
        box(9,2,22,h-4,5,"#668287",ink);
        line([15,10,15,h-12],"#9bad9d",3);
        for (const y of [10,h-22]) box(3,y,w-6,12,3,"#b77548",ink);
      } else {
        for (let y=16; y<h-9; y+=17) oval(mid,y,8,11,null,"#c79363",4);
      }
      break;
    }
  }
  if (ob.surrealRule) {
    oval(w-22,19,16,11,"#f6d380","#713974",2.5,.2);
    line([w-22,13,w-22,19,w-14,21],"#713974",2);
  }
  c.restore();
}

// Кирпичи соседних сегментов соединяются. Свет и тень идут только по внешнему контуру.
function _drawMasonryTo(c, parts) {
  const cells = new Set();
  for (const part of parts) addRectCells(cells, part);
  const half = GRID / 2;
  for (const part of parts) {
    eachCellInRect(part, (col, row) => {
      const { x, y } = cellToPixel(col, row);
      c.fillStyle = "#493c3c";
      c.fillRect(x, y, GRID, GRID);
      c.fillStyle = "#362d30";
      for (const offset of [0, half]) {
        c.fillRect(x, y + offset, GRID, 2);
        c.fillRect(x + offset, y + offset, 2, half);
      }
      c.fillStyle = "#ba8b64";
      if (!cells.has(cellKey(col, row - 1))) c.fillRect(x, y, GRID, 4);
      c.fillStyle = "#96735c";
      if (!cells.has(cellKey(col - 1, row))) c.fillRect(x, y, 3, GRID);
      c.fillStyle = "#2b2329";
      if (!cells.has(cellKey(col, row + 1))) c.fillRect(x, y + GRID - 6, GRID, 6);
      if (!cells.has(cellKey(col + 1, row))) c.fillRect(x + GRID - 4, y, 4, GRID);
    });
  }
}

// Фазовая мебель всегда статична. У движущихся предметов меняются только x и y.
let _movingSprites = new WeakMap();

function _prepareObstaclesTo(bctx) {
  if (currentLocation.key === "basement") {
    _drawMasonryTo(bctx, obstacles);
    return;
  }
  const clue = obstacles.find(ob => ob.type === OBSTACLE_CLUES[currentLocation.key] && isObstacleSolid(ob));
  const seen = new Set();
  for (const ob of obstacles) {
    const alternate = seen.has(ob.type) && ob !== clue;
    seen.add(ob.type);
    if (!ob.moving) {
      _drawObstacleTo(bctx, ob, ob === clue, alternate);
    } else if (!_movingSprites.has(ob)) {
      const sprite = document.createElement("canvas");
      sprite.width = Math.ceil(ob.width * worldPixelWidth() / WORLD.width);
      sprite.height = Math.ceil(ob.height * canvas.height / WORLD.height);
      const spriteCtx = sprite.getContext("2d");
      spriteCtx.scale(sprite.width / ob.width, sprite.height / ob.height);
      _drawObstacleTo(spriteCtx, { ...ob, x: 0, y: 0 }, ob === clue, alternate);
      _movingSprites.set(ob, sprite);
    }
  }
}

function drawObstacle(ob) {
  const sprite = _movingSprites.get(ob);
  if (sprite) ctx.drawImage(sprite, ob.x, ob.y, ob.width, ob.height);
  else _drawObstacleTo(ctx, ob);
}
