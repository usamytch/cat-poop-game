// ==========================================
// OWNER — human AI: A* navigation, flee, humanness
// Single grid-node locomotion engine for ALL levels.
// Paradigm: AI thinks in cells, physics renders in pixels.
// No wall sliding, no centering, no threshold oscillation.
// ==========================================

const owner = {
  x: 800, y: 300, width: 36, height: 36,
  active: false, speed: 1.0,

  // Направление взгляда (нормализованный вектор) — для фонарика в подвале
  facingX: 1,
  facingY: 0,

  // A* навигация
  path: [],           // [{col, row}, ...] — текущий путь (для sign logic и repath)
  pathTimer: 0,       // fallback repath таймер
  PATH_RECALC: 30,    // fallback интервал (~0.5 сек)

  // ===== GRID-NODE MOVEMENT (все уровни) =====
  // Инварианты:
  //   1. nextNode всегда adjacent (col±1 или row±1) — никаких длинных сегментов
  //   2. moveProgress монотонно возрастает — осцилляция невозможна
  //   3. owner.x/y — точный cellToPixel(node) или lerp между соседними ячейками
  currentNode: null,   // {col, row} — узел, из которого движемся
  nextNode: null,      // {col, row} — узел, к которому движемся
  moveProgress: 0,     // 0.0 → 1.0, прогресс между currentNode и nextNode
  segmentLength: 40,   // px между currentNode и nextNode (явно, не GRID — future-proof)
  nodeQueue: [],       // [{col, row}, ...] — оставшиеся узлы A* пути
  lastRepathGoalCell: null, // последняя цель repath (Chebyshev deadzone guard)

  // Бегство после комбо
  fleeTimer: 0,
  fleeTarget: null,

  // Котовник — хозяин уходит в угол и игнорирует кота
  catnipTarget: null,

  // Какашки на лице
  poopHits: 0,
  facePoops: [],

  // Человечность
  hesitateTimer: 0,   // кадры микро-заморозки
  shotReactTimer: 0,  // кадры отображения реакции на выстрел
  ruleSenseIcon: "",
  ruleSenseTimer: 0,

  // Читаемая модель осведомлённости. Спецрежимы flee/catnip/yarn имеют
  // приоритет в update/draw, но не маскируются под эти четыре состояния.
  awarenessState: "guard", // guard | heard | chase | search
  lastKnownTarget: null,   // top-left цель последней видимой позиции кота
  heardTarget: null,       // top-left координата источника шума
  memoryTimer: 0,
  searchTimer: 0,
  heardTimer: 0,
  hitReactTimer: 0,
  hitReactStage: 0,
  anticipateTimer: 0,

  activate() {
    const diff = DIFF[difficulty];
    if (level < diff.firstLvl) { this.active = false; return; }
    this.active = true;
    const effectiveLevel = getEffectiveLevel(level);
    this.speed = Math.min(
      (diff.baseSpd + (effectiveLevel-1)*diff.spdPerLvl) * getOwnerSpeedScale(level),
      diff.maxSpd
    ) * getRunOwnerSpeedScale();
    const catCell = pixelToCell(player.x + player.size / 2, player.y + player.size / 2);
    const ownerWCells = Math.ceil(this.width / GRID);
    const ownerHCells = Math.ceil(this.height / GRID);

    // Свободного прямоугольника недостаточно: раскладка мебели может оставить
    // чистый, но отрезанный от кота угол. Спавн принимается только при наличии
    // A*-маршрута и сразу привязывается к точной grid-позиции.
    const reachableSpawnAt = (col, row) => {
      if (col < 0 || row < 0 ||
          col + ownerWCells > GRID_COLS || row + ownerHCells > GRID_ROWS) return null;
      if (!cellsFree(col, row, ownerWCells, ownerHCells)) return null;
      const pos = cellToPixel(col, row);
      if (hitsObstacles({ x: pos.x, y: pos.y, width: this.width, height: this.height })) return null;
      const path = aStarPath(
        col, row,
        catCell.col, catCell.row,
        this.width, this.height
      );
      return path && path.length > 0 ? { x: pos.x, y: pos.y, col, row } : null;
    };

    // ===== Безопасный ячеечный спавн в подвале =====
    // В подвале пиксельные углы могут попасть в заблокированные колонки (DFS: cols 28-29).
    // Используем ячеечный поиск: spiral search от углов сетки, максимально далёких от кота.
    let best = null;
    if (basementMode !== "") {
      // Четыре угла сетки (ячеечные координаты)
      const cornerCells = [
        { col: 0,             row: 0             },
        { col: 0,             row: GRID_ROWS - 1 },
        { col: GRID_COLS - 1, row: 0             },
        { col: GRID_COLS - 1, row: GRID_ROWS - 1 },
      ];
      // Сортируем по убыванию расстояния от кота
      cornerCells.sort((a, b) => {
        const da = (a.col - catCell.col)**2 + (a.row - catCell.row)**2;
        const db = (b.col - catCell.col)**2 + (b.row - catCell.row)**2;
        return db - da;
      });
      // Spiral search от каждого угла — ищем свободную ячейку.
      const minRow = 1;
      const maxRow = GRID_ROWS - 2;
      outer: for (const corner of cornerCells) {
        for (let radius = 0; radius <= 8; radius++) {
          for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
              if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
              const col = corner.col + dc;
              const row = corner.row + dr;
              if (row < minRow || row > maxRow) continue;
              const candidate = reachableSpawnAt(col, row);
              if (!candidate) continue;
              best = candidate;
              break outer;
            }
          }
        }
      }
    }

    // Открытые уровни и fallback Подвала: сначала проверяем дальние углы, затем
    // всю сетку. Это редкая работа при activate(), а не часть горячего цикла.
    if (!best) {
      const b = getPlayBounds();
      const corners = [
        {x:b.right-this.width-20, y:b.top+20},
        {x:b.right-this.width-20, y:b.bottom-this.height-20},
        {x:b.left+20,             y:b.top+20},
        {x:b.left+20,             y:b.bottom-this.height-20},
      ];
      // Sort corners farthest-first from player
      corners.sort((a, c) => {
        const da = (a.x-player.x)**2 + (a.y-player.y)**2;
        const dc = (c.x-player.x)**2 + (c.y-player.y)**2;
        return dc - da;
      });
      // Pick the farthest reachable corner.
      for (const c of corners) {
        const cell = pixelToCell(c.x + this.width / 2, c.y + this.height / 2);
        const candidate = reachableSpawnAt(cell.col, cell.row);
        if (!candidate) continue;
        best = candidate;
        break;
      }

      // Если мебель отрезала все четыре угла, ищем наиболее далёкую от кота
      // достижимую клетку по всей карте вместо спавна в изолированном кармане.
      if (!best) {
        let bestDistanceSq = -1;
        for (let row = 0; row < GRID_ROWS; row++) {
          for (let col = 0; col < GRID_COLS; col++) {
            const candidate = reachableSpawnAt(col, row);
            if (!candidate) continue;
            const dc = col - catCell.col;
            const dr = row - catCell.row;
            const distanceSq = dc * dc + dr * dr;
            if (distanceSq > bestDistanceSq) {
              bestDistanceSq = distanceSq;
              best = candidate;
            }
          }
        }
        // Валидный уровень гарантирует хотя бы клетку игрока; defensive fallback
        // сохраняет activate() тотальным даже при искусственно сломанной карте.
        if (!best) {
          const pos = cellToPixel(catCell.col, catCell.row);
          best = { x: pos.x, y: pos.y, col: catCell.col, row: catCell.row };
        }
      }
    }

    this.x = best.x; this.y = best.y;
    this.path = [];

    // Grid-node state reset
    if (best.col !== undefined) {
      // Проверенный ячеечный спавн — currentNode точный.
      this.currentNode = { col: best.col, row: best.row };
    } else {
      // Открытые уровни: вычисляем ячейку из пиксельной позиции
      this.currentNode = pixelToCell(this.x + this.width/2, this.y + this.height/2);
    }
    this.nextNode = null;
    this.moveProgress = 0;
    this.segmentLength = GRID;
    this.nodeQueue = [];
    this.lastRepathGoalCell = null;

    this.pathTimer = 0;
    this.fleeTimer = 0; this.fleeTarget = null;
    this.catnipTarget = null;
    this.poopHits = 0; this.facePoops = [];
    this.hesitateTimer = 0;
    this.shotReactTimer = 0;
    this.ruleSenseIcon = "";
    this.ruleSenseTimer = 0;
    this.awarenessState = "guard";
    this.lastKnownTarget = null;
    this.heardTarget = null;
    this.memoryTimer = 0;
    this.searchTimer = 0;
    this.heardTimer = 0;
    this.anticipateTimer = 0;
    this.hitReactTimer = 0;
    this.hitReactStage = 0;

    // В scored-забеге хозяин не ждёт первого выстрела. Если он видит кота —
    // сразу преследует; иначе проверяет только стартовую точку, не получая
    // дальнейшую позицию сквозь мебель. Постановочное обучение сохраняет guard.
    this._primeInitialAwareness();
  },

  _primeInitialAwareness() {
    if (isTutorialActive()) return;
    if (this._canSeePlayer()) {
      this._rememberPlayer();
      this._setAwarenessState("chase");
      return;
    }

    const target = {
      x: player.x + player.size / 2 - this.width / 2,
      y: player.y + player.size / 2 - this.height / 2,
    };
    this.lastKnownTarget = { x: target.x, y: target.y };
    this._setAwarenessState("search");
  },

  // Запускает режим бегства — хозяин убегает в дальний угол от кота
  flee() {
    const b = getPlayBounds();
    const corners = [
      {x:b.right-this.width-20, y:b.top+20},
      {x:b.right-this.width-20, y:b.bottom-this.height-20},
      {x:b.left+20,             y:b.top+20},
      {x:b.left+20,             y:b.bottom-this.height-20},
    ];
    let best = corners[0], bestDist = 0;
    for (const c of corners) {
      const dx = c.x - player.x, dy = c.y - player.y;
      const d2 = dx*dx + dy*dy;
      if (d2 > bestDist) { bestDist = d2; best = c; }
    }
    this.fleeTarget = best;
    // В обучении окно всегда максимально безопасное. В основных режимах оно
    // длиннее, когда до лотка ещё далеко, и короче в агрессивном Chaos.
    if (isTutorialActive()) {
      this.fleeTimer = 300;
    } else {
      const diff = DIFF[difficulty];
      const pcx = player.x + player.size / 2;
      const pcy = player.y + player.size / 2;
      const lcx = litterBox.x + litterBox.width / 2;
      const lcy = litterBox.y + litterBox.height / 2;
      const b = getPlayBounds();
      const maxDist = Math.hypot(b.right - b.left, b.bottom - b.top);
      const distanceRatio = clamp(Math.hypot(lcx - pcx, lcy - pcy) / maxDist, 0, 1);
      this.fleeTimer = Math.round(
        diff.comboFleeMin + (diff.comboFleeMax - diff.comboFleeMin) * distanceRatio
      );
    }
    this.path = [];
    // Grid-node reset
    this.currentNode = null;
    this.nextNode = null;
    this.nodeQueue = [];
    this.moveProgress = 0;
    this.pathTimer = 0;
    this.hesitateTimer = 0;
    this.ruleSenseIcon = "";
    this.ruleSenseTimer = 0;
    this.awarenessState = "guard";
    this.lastKnownTarget = null;
    this.heardTarget = null;
    this.memoryTimer = 0;
    this.searchTimer = 0;
    this.heardTimer = 0;
  },

  onLocationNoise(noiseX, noiseY, icon) {
    if (!this.active || this.fleeTimer > 0 || catnipTimer > 0 || yarnFreezeTimer > 0) return;
    const target = {
      x: noiseX - this.width / 2,
      y: noiseY - this.height / 2,
    };
    this.ruleSenseIcon = icon || "👂";
    this.ruleSenseTimer = 60;
    if (this._canSeePlayer()) {
      this._rememberPlayer();
      this._setAwarenessState("chase");
    } else {
      this.heardTarget = target;
      this.lastKnownTarget = { x: target.x, y: target.y };
      this._setAwarenessState("heard");
    }
  },

  onFoodSmell(foodX, foodY) {
    this.onLocationNoise(foodX, foodY, "🍗");
    if (this.awarenessState === "heard") {
      this.heardTimer = LOCATION_RULES.kitchen.smellTicks;
      this.ruleSenseTimer = LOCATION_RULES.kitchen.smellTicks;
    }
  },

  onWorldGeometryChanged() {
    this.path = [];
    this.nodeQueue = [];
    this.lastRepathGoalCell = null;
    this.pathTimer = 0;
    if (this.nextNode && !isCellFree(this.nextNode.col, this.nextNode.row)) {
      if (this.currentNode) {
        const pos = cellToPixel(this.currentNode.col, this.currentNode.row);
        this.x = pos.x;
        this.y = pos.y;
      }
      this.nextNode = null;
      this.moveProgress = 0;
    }
  },

  // Вызывается при выстреле кота — хозяин реагирует
  onShotFired(shotX, shotY) {
    if (!this.active || this.fleeTimer > 0 || catnipTimer > 0 || yarnFreezeTimer > 0) return;
    shotX = Number.isFinite(shotX) ? shotX : player.x + player.size / 2;
    shotY = Number.isFinite(shotY) ? shotY : player.y + player.size / 2;
    const target = { x: shotX - this.width / 2, y: shotY - this.height / 2 };
    this.shotReactTimer = 30;

    if (this._canSeePlayer()) {
      this._rememberPlayer();
      this._setAwarenessState("chase");
    } else {
      this.heardTarget = target;
      this.lastKnownTarget = { x: target.x, y: target.y };
      this._setAwarenessState("heard");
    }
  },

  onPoopHit(stage) {
    this.hitReactStage = clamp(stage, 1, 3);
    this.hitReactTimer = stage >= 3 ? 42 : 24;
  },

  _rememberPlayer() {
    this.lastKnownTarget = {
      x: player.x + player.size / 2 - this.width / 2,
      y: player.y + player.size / 2 - this.height / 2,
    };
    this.memoryTimer = DIFF[difficulty].chaseMemory;
  },

  _setAwarenessState(nextState) {
    const previous = this.awarenessState;
    if (previous === nextState) return;
    this.awarenessState = nextState;
    this.pathTimer = 0;
    this.lastRepathGoalCell = null;
    const diff = DIFF[difficulty];

    if (nextState === "heard") {
      this.heardTimer = Math.round(diff.heardDuration * getRunHeardDurationScale());
      sndOwnerHeard();
    } else if (nextState === "chase") {
      this.memoryTimer = diff.chaseMemory;
      if (previous !== "chase") {
        this.anticipateTimer = 10;
        triggerThreatPing();
        sndOwnerAlert();
      }
    } else if (nextState === "search") {
      this.searchTimer = diff.searchDuration;
    } else if (nextState === "guard") {
      this.memoryTimer = 0;
      this.searchTimer = 0;
      this.heardTimer = 0;
      this.heardTarget = null;
    }
  },

  _canSeePlayer() {
    const ox = this.x + this.width / 2;
    const oy = this.y + this.height / 2;
    const px = player.x + player.size / 2;
    const py = player.y + player.size / 2;
    const dx = px - ox;
    const dy = py - oy;
    const dist = Math.sqrt(dx*dx + dy*dy);

    if (typeof isPlayerHiddenByLocationRule === "function" &&
        isPlayerHiddenByLocationRule() && dist > LOCATION_RULES.street.closeVision) return false;
    if (firstObstacleOnSegment(ox, oy, px, py, OWNER_AI.sightPadding)) return false;
    if (basementMode === "" || dist <= OWNER_AI.basementCloseVision) return true;
    if (dist <= 0.001) return true;

    const dot = (dx / dist) * this.facingX + (dy / dist) * this.facingY;
    return dot >= Math.cos(OWNER_AI.basementConeHalfAngle);
  },

  _targetReached(target) {
    if (!target) return true;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    return dx*dx + dy*dy <= OWNER_AI.targetArrivalRadius * OWNER_AI.targetArrivalRadius;
  },

  // Подвал не даёт хозяину всеведения: между визуальными контактами и шумом
  // он выбирает только случайные достижимые точки для осмотра. Кандидаты
  // проверяются тем же A*, поэтому патруль не застывает у изолированной клетки.
  _chooseBasementPatrolTarget() {
    const start = this.currentNode ||
      pixelToCell(this.x + this.width / 2, this.y + this.height / 2);
    let bestPath = null;
    let bestScore = -Infinity;

    for (let i = 0; i < OWNER_AI.basementPatrolCandidates; i++) {
      const col = Math.floor(aiRng() * GRID_COLS);
      const row = 1 + Math.floor(aiRng() * Math.max(1, GRID_ROWS - 2));
      if ((col === start.col && row === start.row) || !isCellFree(col, row)) continue;

      const path = aStarPath(
        start.col, start.row,
        col, row,
        this.width, this.height
      );
      if (!path || path.length < 3) continue;

      const distanceScore = Math.min(path.length, OWNER_AI.basementPatrolIdealPathCells);
      const overshootPenalty = Math.max(
        0,
        path.length - OWNER_AI.basementPatrolIdealPathCells
      ) * 0.2;
      const score = distanceScore - overshootPenalty + aiRng() * 0.05;
      if (score > bestScore) {
        bestScore = score;
        bestPath = path;
      }
    }

    // На крайне тесной карте всё равно делаем хотя бы один осмысленный шаг.
    if (!bestPath) {
      const dirs = [
        { dc: 1, dr: 0 },
        { dc: 0, dr: 1 },
        { dc: -1, dr: 0 },
        { dc: 0, dr: -1 },
      ];
      const offset = Math.floor(aiRng() * dirs.length);
      for (let i = 0; i < dirs.length; i++) {
        const dir = dirs[(i + offset) % dirs.length];
        const col = start.col + dir.dc;
        const row = start.row + dir.dr;
        if (!isCellFree(col, row)) continue;
        bestPath = [start, { col, row }];
        break;
      }
    }

    if (!bestPath) return null;
    const cell = bestPath[bestPath.length - 1];
    const pos = cellToPixel(cell.col, cell.row);
    return { x: pos.x, y: pos.y };
  },

  _updateAwareness() {
    const canSeePlayer = this._canSeePlayer();

    if (canSeePlayer) {
      this._rememberPlayer();
      this._setAwarenessState("chase");
    }

    // Таймер пластической микро-паузы идёт в любом awareness-состоянии.
    // Видимость и переходы уже обработаны, поэтому пауза не делает AI слепым.
    if (this.hesitateTimer > 0) {
      this.hesitateTimer--;
      return;
    }

    let target = null;
    if (this.awarenessState === "guard") {
      // В обычной комнате guard действительно наблюдает с места. В темноте
      // Подвала вечная неподвижность выглядит как зависание и не даёт фонарику
      // снова найти кота, поэтому после COMBO/потери следа начинается патруль.
      if (basementMode === "") return;
      const patrolTarget = this._chooseBasementPatrolTarget();
      if (!patrolTarget) return;
      this.lastKnownTarget = patrolTarget;
      this._setAwarenessState("search");
    }

    if (this.awarenessState === "heard") {
      target = this.heardTarget;
      this.heardTimer--;
      if (!target || this._targetReached(target) || this.heardTimer <= 0) {
        if (target) this.lastKnownTarget = { x: target.x, y: target.y };
        this._setAwarenessState("search");
        target = this.lastKnownTarget;
      }
    } else if (this.awarenessState === "chase") {
      if (!canSeePlayer) {
        this.memoryTimer--;
        if (this.memoryTimer <= 0) this._setAwarenessState("search");
      }
      target = this.lastKnownTarget;
    } else if (this.awarenessState === "search") {
      target = this.lastKnownTarget;
      if (!target) {
        this._setAwarenessState("guard");
        return;
      }
      if (this._targetReached(target)) {
        if (basementMode !== "") {
          // Пока хозяин осматривает точку, луч действительно проходит по
          // комнате. Это и визуальная обратная связь, и честный шанс заметить
          // кота без знания его координат сквозь стены.
          const angle = OWNER_AI.basementScanRadiansPerTick;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const facingX = this.facingX * cos - this.facingY * sin;
          const facingY = this.facingX * sin + this.facingY * cos;
          this.facingX = facingX;
          this.facingY = facingY;
        }
        this.searchTimer--;
        if (this.searchTimer <= 0) {
          if (basementMode !== "") {
            const patrolTarget = this._chooseBasementPatrolTarget();
            if (patrolTarget) {
              this.lastKnownTarget = patrolTarget;
              this.searchTimer = DIFF[difficulty].searchDuration;
              this.pathTimer = 0;
              target = patrolTarget;
            } else {
              this._setAwarenessState("guard");
              return;
            }
          } else {
            this._setAwarenessState("guard");
            return;
          }
        }
      }
    }

    if (!target) return;

    // Микро-пауза остаётся вторичной пластикой движения, но awareness и знак
    // над головой уже обновлены — игрок не принимает её за потерю цели.
    if (this.awarenessState === "chase") {
      const diff = DIFF[difficulty];
      const hesitateProb = Math.max(
        diff.hesitateMinProb,
        diff.hesitateBaseProb / (1 + (level - 1) * diff.hesitateProbDecay)
      );
      if (aiRng() < hesitateProb) this.hesitateTimer = diff.hesitateDur;
    }

    this._moveTowardTarget(target.x, target.y, this.speed);
  },

  // Конус фонарика — рисуется ДО спрайта хозяина (под ним)
  _drawFlashlight() {
    if (basementMode === "") return; // только в подвале

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;
    const angle = Math.atan2(this.facingY, this.facingX);
    const coneAngle = Math.PI / 4.5; // ~40° полуугол
    const coneLen = 220;

    ctx.save();

    // Радиальный градиент — тёплый жёлтый свет, затухает к краям
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, coneLen);
    grad.addColorStop(0,   "rgba(255,230,140,0.42)");
    grad.addColorStop(0.4, "rgba(255,210,100,0.22)");
    grad.addColorStop(1,   "rgba(255,190,60,0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, coneLen, angle - coneAngle, angle + coneAngle);
    ctx.closePath();
    ctx.fill();

    // Маленький кружок — сам фонарик (источник света)
    ctx.fillStyle = "rgba(255,240,180,0.75)";
    ctx.beginPath();
    ctx.arc(
      cx + this.facingX * (this.width / 2 + 2),
      cy + this.facingY * (this.height / 2 + 2),
      5, 0, Math.PI * 2
    );
    ctx.fill();

    ctx.restore();
  },

  draw() {
    if (!this.active) return;
    // Фонарик рисуется под спрайтом хозяина
    this._drawFlashlight();
    // Мигание во время бегства
    if (this.fleeTimer > 0 && Math.floor(this.fleeTimer / 8) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Визуальный wobble — синусоидальное смещение спрайта ±1.5px
    // Не влияет на owner.x/y, коллизии и A* — чисто рендер-эффект
    const isMoving = this.nodeQueue.length > 0 || this.nextNode !== null;
    const wobbleX = isMoving ? Math.sin(_now / 220) * 1.5 : 0;
    const wobbleY = isMoving ? Math.cos(_now / 310) * 1.0 : 0;
    const visualSize = FEEDBACK.ownerVisualSize;
    const visualHalf=visualSize/2+3;
    const centerX=clamp(this.x+this.width/2+wobbleX,visualHalf,WORLD.width-visualHalf);
    const centerY=clamp(this.y+this.height/2+wobbleY,getPlayBounds().top+visualHalf,getPlayBounds().bottom-visualHalf);
    const anticipation = clamp(this.anticipateTimer/10,0,1);
    const impact = this.hitReactStage >= 3 ? getFeedbackImpactRatio() : 0;
    let scaleX = 1 + anticipation*0.14 + impact*0.17;
    let scaleY = 1 - anticipation*0.12 - impact*0.14;
    let rotation = -this.facingX*anticipation*0.07 + Math.sin(_now*0.025)*impact*0.045;
    if (this.hitReactTimer > 0 && this.hitReactStage < 3) {
      const hitAlpha = clamp(this.hitReactTimer/24,0,1);
      scaleX += hitAlpha*(0.04+this.hitReactStage*0.025);
      scaleY -= hitAlpha*(0.03+this.hitReactStage*0.018);
      rotation += (this.hitReactStage===2 ? -1 : 1)*hitAlpha*0.035;
    }
    const ping = getThreatPingRatio();
    if (ping > 0) {
      ctx.save();
      ctx.globalAlpha = Math.sin(ping*Math.PI)*0.78;
      ctx.strokeStyle = "#ff4b35"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(centerX,centerY,visualSize*(0.62+(1-ping)*0.65),0,Math.PI*2); ctx.stroke();
      ctx.restore();
    }
    drawCollageSprite(masterImage,centerX,centerY,visualSize,{
      scaleX,scaleY,rotation,
      overlay:(size) => {
        if (this.facePoops.length===0) return;
        for (const sp of this.facePoops) {
          ctx.save(); ctx.translate(sp.rx,-size*0.16+sp.ry); ctx.rotate(sp.rot); ctx.scale(sp.scale,sp.scale);
          drawEmoji("💩",0,0,14); ctx.restore();
        }
      },
    },function(x,y,size) {
      ctx.fillStyle="#e07b39"; ctx.fillRect(x,y,size,size);
      ctx.fillStyle="#fff"; ctx.font="bold 22px Arial"; ctx.textAlign="center";
      ctx.fillText("👨",0,8); ctx.textAlign="left";
    });
    if (this.hitReactTimer > 0) {
      const maxTimer = this.hitReactStage >= 3 ? 42 : 24;
      const alpha = clamp(this.hitReactTimer / maxTimer, 0, 1);
      const colors = ["#fff176", "#ffb74d", "#ff7043"];
      ctx.save();
      ctx.globalAlpha = 0.35 + alpha * 0.55;
      ctx.strokeStyle = colors[this.hitReactStage - 1] || colors[0];
      ctx.lineWidth = 2 + this.hitReactStage;
      ctx.beginPath();
      ctx.arc(
        this.x + this.width / 2,
        this.y + this.height / 2,
        visualSize * (0.62 + (1 - alpha) * 0.28),
        0, Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // ===== ЗНАК НАД ГОЛОВОЙ =====
    const cx = this.x + this.width / 2;
    const bounce = Math.sin(_now / 180) * 3;
    const cy = this.y - 10;
    let signal = "";
    let signalColor = "#fff";
    if (catnipTimer > 0 || yarnFreezeTimer > 0) signal = "😵";
    else if (this.fleeTimer > 0) signal = "💨";
    else if (this.awarenessState === "heard" && this.ruleSenseTimer > 0 && this.ruleSenseIcon) signal = this.ruleSenseIcon;
    else if (this.awarenessState === "heard" || this.shotReactTimer > 0) signal = "😱";
    else if (this.awarenessState === "chase") { signal = "!"; signalColor = "#ff2222"; }
    else if (this.awarenessState === "search") { signal = "?"; signalColor = "#ffdd00"; }

    if (signal) {
      ctx.save();
      ctx.font = signal === "!" || signal === "?" ? "bold 20px Arial" : "20px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      if (signal === "!" || signal === "?") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillText(signal, cx + 1, cy + bounce + 1);
      }
      ctx.fillStyle = signalColor;
      ctx.fillText(signal, cx, cy + bounce);
      ctx.restore();
    }
  },

  // ===== GRID-NODE: Переход к следующему узлу =====
  // Вычисляет segmentLength явно (future-proof: не предполагает GRID).
  // Обновляет facingX/Y для фонарика.
  // Инвариант: nextNode всегда adjacent (col±1 или row±1) и nextNode ≠ currentNode.
  _advanceToNextNode() {
    // Инвариант: nextNode никогда не должен совпадать с currentNode.
    // Пропускаем дублирующие узлы — defensive programming против edge cases repath.
    // A* не должен возвращать дубликаты, но при repath в момент carry-over
    // граничные условия могут дать path[1] == currentNode.
    while (this.nodeQueue.length > 0) {
      const candidate = this.nodeQueue[0];
      if (candidate.col !== this.currentNode.col || candidate.row !== this.currentNode.row) break;
      this.nodeQueue.shift();
    }
    if (this.nodeQueue.length === 0) {
      this.nextNode = null;
      this.segmentLength = GRID;
      return;
    }
    this.nextNode = this.nodeQueue.shift();
    const dc = Math.abs(this.nextNode.col - this.currentNode.col);
    const dr = Math.abs(this.nextNode.row - this.currentNode.row);
    if (dc + dr !== 1) {
      // Защитный контракт: некорректно склеенный хвост пути не превращается
      // в диагональный проход сквозь стену. Следующий tick построит новый A*.
      this.nextNode = null;
      this.nodeQueue = [];
      this.moveProgress = 0;
      this.pathTimer = 0;
      return;
    }
    // Вычисляем длину сегмента явно (обычно 40px, но future-proof)
    const fromPx = cellToPixel(this.currentNode.col, this.currentNode.row);
    const toPx   = cellToPixel(this.nextNode.col,    this.nextNode.row);
    const dx = toPx.x - fromPx.x;
    const dy = toPx.y - fromPx.y;
    this.segmentLength = Math.sqrt(dx*dx + dy*dy) || GRID;
    // Обновляем направление взгляда
    if (dx !== 0 || dy !== 0) {
      const len = this.segmentLength;
      this.facingX = dx / len;
      this.facingY = dy / len;
    }
  },

  // ===== GRID-NODE: Инициализация движения по пути =====
  // Вызывается при получении нового A* пути.
  // snapToFirst=true: snap к первому узлу (старт или после escape).
  // snapToFirst=false: mid-path repath — не сбрасываем currentNode.
  _startGridMovement(path, snapToFirst) {
    if (!path || path.length < 2) {
      this.nodeQueue = [];
      this.nextNode = null;
      return;
    }
    if (snapToFirst) {
      // Snap к первому узлу (старт или после escape)
      this.currentNode = path[0];
      const px = cellToPixel(this.currentNode.col, this.currentNode.row);
      this.x = px.x;
      this.y = px.y;
      this.moveProgress = 0;
    }
    // Очередь = остаток пути (начиная с узла после currentNode)
    this.nodeQueue = path.slice(1);
    if (!this.nextNode) {
      this._advanceToNextNode();
    }
  },

  // ===== GRID-NODE: Обновление позиции (вызывается каждый кадр) =====
  // moveProgress монотонно возрастает — никакой осцилляции невозможно.
  // Визуальная позиция — lerp между currentNode и nextNode.
  _updateGridMovement(spd) {
    if (!this.currentNode) return;

    if (!this.nextNode) {
      // Путь исчерпан — запрашиваем repath
      this.pathTimer = 0;
      return;
    }

    // Advance progress (нормализовано по длине сегмента)
    this.moveProgress += spd / this.segmentLength;

    if (this.moveProgress >= 1.0) {
      // Прибыли в nextNode
      this.moveProgress -= 1.0;  // carry-over для плавности
      this.currentNode = this.nextNode;

      // Snap к точному пикселю (устраняет float drift)
      const px = cellToPixel(this.currentNode.col, this.currentNode.row);
      this.x = px.x;
      this.y = px.y;

      // Переходим к следующему узлу
      this._advanceToNextNode();

      // Если очередь исчерпана — repath
      if (!this.nextNode) {
        this.pathTimer = 0;
      }
    } else {
      // Визуальная интерполяция между узлами (lerp)
      const fromPx = cellToPixel(this.currentNode.col, this.currentNode.row);
      const toPx   = cellToPixel(this.nextNode.col,    this.nextNode.row);
      this.x = fromPx.x + (toPx.x - fromPx.x) * this.moveProgress;
      this.y = fromPx.y + (toPx.y - fromPx.y) * this.moveProgress;
    }

    if (typeof _debugSteering !== "undefined" && _debugSteering) {
      const cn = this.currentNode, nn = this.nextNode;
      console.log(`[GRID] (${cn.col},${cn.row})->(${nn ? nn.col+','+nn.row : 'null'}) progress=${this.moveProgress.toFixed(2)} x=${this.x.toFixed(1)} y=${this.y.toFixed(1)}`);
    }
  },

  // ===== ЕДИНЫЙ ДВИЖОК: A* движение к цели (все уровни) =====
  // AI думает в ячейках, физика рендерит в пикселях.
  // Нет wall sliding, нет centering, нет threshold oscillation.
  // Инвариант: nextNode всегда adjacent — _smoothPath() не вызывается.
  _moveTowardTarget(tx, ty, spd) {
    const goalCell = pixelToCell(tx + this.width/2, ty + this.height/2);

    // Event-based repath triggers (не только по таймеру):
    // 1. Таймер истёк (fallback)
    // 2. Путь исчерпан (nextNode === null и очередь пуста)
    // 3. Игрок переместился на >= repathMinDist ячеек (Chebyshev) от последней цели repath
    //    И текущий план уже не ведёт к актуальной цели (plannedGoalStillClose=false).
    //
    // Chebyshev = max(|Δcol|, |Δrow|) — O(1), без sqrt, grid-native, diagonal-aware.
    // repathMinDist=2 (normal/chaos) → deadzone 80px.
    // Chaos=2 (не 1): агрессивность через speed/hesitation, не через repath churn.
    //
    // plannedGoalStillClose: конец текущего плана всё ещё близок к goalCell?
    // Если да — repath по playerCellChanged пропускается (план актуален).
    // Если нет — игрок ушёл в другую сторону, нужен repath.
    // Это умнее чем queueSufficient (длина очереди): длина ≠ направление.
    const repathMinDist = DIFF[difficulty].repathMinDist;
    const playerCellChanged = this.lastRepathGoalCell !== null &&
      Math.max(
        Math.abs(goalCell.col - this.lastRepathGoalCell.col),
        Math.abs(goalCell.row - this.lastRepathGoalCell.row)
      ) >= repathMinDist;

    // Последний узел текущего плана (конец очереди или nextNode если очередь пуста)
    const lastPlannedNode =
      this.nodeQueue.length > 0
        ? this.nodeQueue[this.nodeQueue.length - 1]
        : this.nextNode;

    // Текущий план всё ещё ведёт примерно к цели?
    const plannedGoalStillClose = lastPlannedNode !== null &&
      Math.max(
        Math.abs(lastPlannedNode.col - goalCell.col),
        Math.abs(lastPlannedNode.row - goalCell.row)
      ) <= repathMinDist;

    this.pathTimer--;
    const needRepath = this.pathTimer <= 0 ||
                       (!this.nextNode && this.nodeQueue.length === 0) ||
                       (playerCellChanged && !plannedGoalStillClose);

    // Repath только при прибытии в узел (moveProgress < 0.1) — предотвращает телепорт.
    // Исключение: nextNode === null (путь исчерпан) — repath всегда разрешён.
    const canRepath = needRepath && (this.moveProgress < 0.1 || !this.nextNode);

    if (canRepath) {
      this.pathTimer = this.PATH_RECALC; // fallback интервал
      this.lastRepathGoalCell = { col: goalCell.col, row: goalCell.row };

      // Если сегмент уже начат, он остаётся зафиксированным: новый хвост пути
      // строится от nextNode. Иначе repath от currentNode мог бы склеить старый
      // первый шаг с новым маршрутом и создать несмежный сегмент на развилке.
      const ownerCell = this.nextNode || this.currentNode ||
        pixelToCell(this.x + this.width/2, this.y + this.height/2);

      if (typeof _debugSteering !== "undefined" && _debugSteering) {
        console.log(`[GRID-REPATH] from=(${ownerCell.col},${ownerCell.row}) to=(${goalCell.col},${goalCell.row}) progress=${this.moveProgress.toFixed(2)}`);
      }

      const newPath = aStarPath(
        ownerCell.col, ownerCell.row,
        goalCell.col, goalCell.row,
        this.width, this.height
      );

      if (newPath && newPath.length >= 2) {
        this.path = newPath; // для draw() sign logic
        // НЕ вызываем _smoothPath() — инвариант: nextNode всегда adjacent (1 ячейка)
        if (!this.currentNode) {
          // Первый старт — snap к первому узлу
          this._startGridMovement(newPath, true);
        } else {
          // Mid-path repath — не сбрасываем currentNode, только обновляем очередь
          this._startGridMovement(newPath, false);
        }
      } else {
        // A* не нашёл путь — ждём следующего интервала
        this.path = [];
        this.nodeQueue = [];
        // nextNode оставляем — продолжаем текущее движение если есть
      }
    }

    this._updateGridMovement(spd);
  },

  update() {
    if (!this.active) return;
    if (this.anticipateTimer > 0) this.anticipateTimer--;
    if (this.shotReactTimer > 0) this.shotReactTimer--;
    if (this.ruleSenseTimer > 0) {
      this.ruleSenseTimer--;
      if (this.ruleSenseTimer === 0) this.ruleSenseIcon = "";
    }
    if (this.hitReactTimer > 0) this.hitReactTimer--;
    if (yarnFreezeTimer > 0) return;
    // Постановка экрана 2: первый выстрел гарантированно должен упереться
    // в шкаф. После демонстрации коллизии хозяин начинает обычную погоню.
    if (isTutorialActive() && tutorialState.stage === 1 && tutorialState.blockedShots === 0) return;

    // ===== КОТОВНИК: хозяин уходит в угол и игнорирует кота =====
    if (catnipTimer > 0) {
      catnipTimer--;
      if (!this.catnipTarget) {
        const b = getPlayBounds();
        const corners = [
          {x:b.right-this.width-20, y:b.top+20},
          {x:b.right-this.width-20, y:b.bottom-this.height-20},
          {x:b.left+20,             y:b.top+20},
          {x:b.left+20,             y:b.bottom-this.height-20},
        ];
        let best = corners[0], bestDist = 0;
        for (const c of corners) {
          const dx = c.x - player.x, dy = c.y - player.y;
          const d2 = dx*dx + dy*dy;
          if (d2 > bestDist) { bestDist = d2; best = c; }
        }
        this.catnipTarget = best;
      }
      const cdx = this.catnipTarget.x - this.x;
      const cdy = this.catnipTarget.y - this.y;
      const cdist2 = cdx*cdx + cdy*cdy;
      if (cdist2 > 4) {
        this._moveTowardTarget(this.catnipTarget.x, this.catnipTarget.y, this.speed * 0.6);
      }
      if (catnipTimer === 0) this.catnipTarget = null;
      return;
    }

    // ===== ESCAPE OBSTACLES =====
    // Hard snap к ближайшей свободной ячейке + repath.
    if (escapeObstacles(this)) {
      if (typeof _debugSteering !== "undefined" && _debugSteering) {
        console.log(`[ESCAPE] owner inside obstacle → escaped to ownerX=${Math.round(this.x)} ownerY=${Math.round(this.y)}`);
      }

      // Spiral search к ближайшей свободной ячейке
      const snapCx = this.x + this.width / 2;
      const snapCy = this.y + this.height / 2;
      const snapCell = pixelToCell(snapCx, snapCy);
      let snapped = false;
      outer_snap: for (let radius = 0; radius <= 3; radius++) {
        for (let dr = -radius; dr <= radius; dr++) {
          for (let dc = -radius; dc <= radius; dc++) {
            if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
            const sc = snapCell.col + dc;
            const sr = snapCell.row + dr;
            if (sc < 0 || sr < 0 || sc >= GRID_COLS || sr >= GRID_ROWS) continue;
            const sp = cellToPixel(sc, sr);
            const snapRect = { x: sp.x, y: sp.y, width: this.width, height: this.height };
            const b2 = getPlayBounds();
            if (!hitsObstacles(snapRect) &&
                sp.x >= b2.left && sp.y >= b2.top &&
                sp.x + this.width <= b2.right && sp.y + this.height <= b2.bottom) {
              this.x = sp.x;
              this.y = sp.y;
              snapped = true;
              if (typeof _debugSteering !== "undefined" && _debugSteering) {
                console.log(`[SNAP] snapped to cell (${sc},${sr}) ownerX=${this.x} ownerY=${this.y}`);
              }
              // Полный сброс grid state — repath с новой позиции
              this.currentNode = { col: sc, row: sr };
              this.nextNode = null;
              this.nodeQueue = [];
              this.moveProgress = 0;
              break outer_snap;
            }
          }
        }
      }

      // Сбрасываем путь и форсируем repath
      this.pathTimer = 0;
    }

    // Режим бегства: двигаемся к fleeTarget
    if (this.fleeTimer > 0) {
      this.fleeTimer--;
      const tx = this.fleeTarget.x;
      const ty = this.fleeTarget.y;
      const dx = tx - this.x, dy = ty - this.y;
      const dist2 = dx*dx + dy*dy;
      if (dist2 > 4) {
        this._moveTowardTarget(tx, ty, this.speed * 1.4);
      }
      if (this.fleeTimer === 0 && this.facePoops.length > 0 && this.poopHits >= 3) {
        this.facePoops = [];
        this.poopHits = 0;
      }
      return;
    }

    // Вернулся из угла — очищаем какашки с лица
    if (this.facePoops.length > 0 && this.poopHits >= 3) {
      this.facePoops = [];
      this.poopHits = 0;
    }

    this._updateAwareness();

    // Поймал кота
    if (rectsOverlap(playerRect(), ownerRect(), -6)) {
      if (tutorialHandleFailure()) return;
      stats.totalCaught++;
      stats.update(score, level);
      stopMelody();
      lives--;
      recordRunLifeLost();
      if (lives <= 0) {
        setGameState(GameState.CAUGHT, { reason: "caught", lives });
        overlayTimer = 0;
        sndHit(); sndLose();
      } else {
        setGameState(GameState.LIFE_LOST, { reason: "caught", lives });
        lifeLostTimer = 150;
        lifeLostReason = "caught";
        sndHit(); sndLifeLost();
      }
    }
  },
};
