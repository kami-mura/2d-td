"use strict";

(() => {
  const { towers, enemies, obstacles, levels, cols, rows, tile } = SproutData;
  const center = value => value * tile + tile / 2;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rangeInPixels = range => range * tile;
  function inRange(tower, target, range) {
    const dx = Math.max(0, Math.abs(tower.x - target.x) - (1 + (target.width ?? 0)) * tile / 2);
    const dy = Math.max(0, Math.abs(tower.y - target.y) - (1 + (target.height ?? 0)) * tile / 2);
    return Math.hypot(dx, dy) <= rangeInPixels(range);
  }
  const statsFor = tower => towers[tower.type].levels[tower.level - 1];
  const sellValue = tower => Math.floor(tower.invested * 7 / 10);
  const intermissionSeconds = 5;

  class SaveManager {
    constructor(storage) {
      this.storage = storage;
      this.warning = "";
      this.key = "sprout-guardians.profile.v1";
      this.profile = this.load();
    }

    defaults() {
      return { schemaVersion: 1, progress: Object.fromEntries(levels.map(({ id }) =>
        [id, { unlocked: id === 1, bestStars: 0, bestWinScore: 0 }])), settings: { volumePercent: 100 } };
    }

    load() {
      let raw;
      try {
        raw = this.storage().getItem(this.key);
      } catch {
        this.warning = "浏览器存储不可用，成绩和音量仅在本次打开期间保留。";
        return this.defaults();
      }
      if (raw === null) return this.defaults();
      try {
        const data = JSON.parse(raw);
        const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
        if (data.schemaVersion === 1 && data.progress?.[1]?.unlocked === true &&
          integer(data.settings?.volumePercent, 100) && levels.every(({ id }) => {
            const entry = data.progress[id];
            return typeof entry?.unlocked === "boolean" && integer(entry.bestStars, 3) &&
              integer(entry.bestWinScore, Number.MAX_SAFE_INTEGER);
          })) return data;
      } catch {
        // Corrupt JSON is handled like a profile with an invalid schema.
      }
      this.warning = "存档损坏，已恢复默认进度。";
      return this.defaults();
    }

    persist() {
      try {
        this.storage().setItem(this.key, JSON.stringify(this.profile));
        this.warning = "";
      } catch {
        this.warning = "浏览器存储不可用，成绩和音量仅在本次打开期间保留。";
      }
    }

    recordWin(id, stars, score) {
      const progress = this.profile.progress;
      const entry = progress[id];
      entry.bestStars = Math.max(entry.bestStars, stars);
      entry.bestWinScore = Math.max(entry.bestWinScore, score);
      if (progress[id + 1]) progress[id + 1].unlocked = true;
      this.persist();
    }

    setVolume(percent) {
      this.profile.settings.volumePercent = percent;
      this.persist();
    }
  }

  class LevelController {
    constructor(config) {
      this.cells = Array.from({ length: cols * rows }, (_, i) => ({
        col: i % cols, row: Math.floor(i / cols), terrain: "grass", occupant: null
      }));
      this.points = config.path.map(([col, row]) => ({ x: center(col), y: center(row) }));
      this.segments = [];
      this.length = 0;
      for (let i = 1; i < config.path.length; i++) {
        const [fromCol, fromRow] = config.path[i - 1];
        const [toCol, toRow] = config.path[i];
        const start = this.points[i - 1];
        const end = this.points[i];
        const length = distance(start, end);
        this.length += length;
        this.segments.push({ start, end, length, limit: this.length });
        for (let row = Math.min(fromRow, toRow); row <= Math.max(fromRow, toRow); row++) {
          for (let col = Math.min(fromCol, toCol); col <= Math.max(fromCol, toCol); col++) {
            this.cell(col, row).terrain = "road";
          }
        }
      }
      for (const [col, row] of config.decor) this.cell(col, row).terrain = "decor";
      this.obstacles = Object.entries(config.obstacles).flatMap(([type, positions]) =>
        positions.map(([col, row, width = 1, height = 1]) => this.placeObstacle(type, col, row, width, height)));
      this.mark = null;
    }

    placeObstacle(type, col, row, width, height) {
      const cells = [];
      for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
          const cell = this.cell(col + dx, row + dy);
          if (!cell || cell.terrain !== "grass" || cell.occupant) {
            throw new Error(`障碍占用无效格子 ${col + dx},${row + dy}`);
          }
          cells.push(cell);
        }
      }
      const config = obstacles[type];
      const extra = cells.length - 1;
      const maxHp = Math.round(config.hp * (1 + extra * 0.35));
      const obstacle = {
        kind: "obstacle", type, name: extra ? `大型${config.name}` : config.name,
        cell: cells[0], cells, width, height, x: center(col + (width - 1) / 2), y: center(row + (height - 1) / 2),
        hp: maxHp, maxHp, alive: true,
        gold: Math.round(config.gold * (1 + extra * 0.2)), score: Math.round(config.score * (1 + extra * 0.2))
      };
      for (const cell of cells) cell.occupant = obstacle;
      return obstacle;
    }

    cell(col, row) {
      if (col >= 0 && col < cols && row >= 0 && row < rows) return this.cells[row * cols + col];
      return null;
    }

    position(progress) {
      const segment = this.segments.find(({ limit }) => progress <= limit) ?? this.segments.at(-1);
      const t = Math.min(1, (progress - segment.limit + segment.length) / segment.length);
      const { start, end } = segment;
      return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t,
        angle: Math.atan2(end.y - start.y, end.x - start.x) };
    }

    requestMark(target) {
      if (target && (!target.alive || target.kind !== "obstacle" ||
        this.cell(target.cell.col, target.cell.row) !== target.cell || target.cell.occupant !== target)) return false;
      this.mark = this.mark === target ? null : target;
      return true;
    }

    coveredBy(tower) {
      return this.mark !== null && inRange(tower, this.mark, statsFor(tower).range);
    }

    release(unit) {
      for (const cell of unit.cells ?? [unit.cell]) {
        if (cell.occupant === unit) cell.occupant = null;
      }
    }
  }

  class BuildManager {
    constructor(run) {
      this.run = run;
    }

    build(cell, type) {
      const run = this.run;
      if (!run.canAct) return "现在无法建造。";
      if (!cell || run.map.cell(cell.col, cell.row) !== cell || cell.terrain !== "grass" || cell.occupant) {
        return "请选择未被占用的草地。";
      }
      const config = towers[type];
      if (!config) return "请选择有效的防御塔。";
      const { cost } = config.levels[0];
      if (run.gold < cost) return "金币不足，无法建造。";
      const tower = { kind: "tower", type, level: 1, invested: cost, cooldown: 0, kick: 0, angle: -Math.PI / 2,
        x: center(cell.col), y: center(cell.row), cell };
      run.towers.push(tower);
      cell.occupant = tower;
      run.gold -= cost;
      run.emit("build", { unit: tower, text: `已建造${config.name} · −${cost} 金币` });
      return "";
    }

    upgrade(tower) {
      const run = this.run;
      if (!run.canAct || !run.towers.includes(tower)) return "这座塔无法升级。";
      const config = towers[tower.type];
      const next = config.levels[tower.level];
      if (!next) return "这座塔已达到最高等级。";
      if (run.gold < next.cost) return "金币不足，无法升级。";
      run.gold -= next.cost;
      tower.invested += next.cost;
      tower.level++;
      run.emit("upgrade", { unit: tower, text: `${config.name}已升至 ${tower.level} 级` });
      return "";
    }

    sell(tower) {
      const run = this.run;
      if (!run.canAct || !run.towers.includes(tower)) return "这座塔无法出售。";
      const refund = sellValue(tower);
      run.map.release(tower);
      run.towers = run.towers.filter(unit => unit !== tower);
      run.gold += refund;
      run.emit("sell", { text: `已出售${towers[tower.type].name} · +${refund} 金币` });
      return "";
    }
  }

  class WaveManager {
    constructor(config) {
      this.config = config;
      this.index = 0;
      this.queue = [];
      this.enemies = [];
      this.delay = 0;
    }

    start() {
      const counts = [...this.config.waves[this.index++]];
      this.rush = this.config.rushWaves.includes(this.index);
      const groupedRacers = this.rush ? counts[1] ?? 0 : 0;
      if (this.rush) counts[1] = 0;
      this.queue = [];
      const types = Object.keys(enemies);
      while (counts.some(count => count > 0)) {
        for (let i = 0; i < counts.length; i++) {
          if (counts[i] > 0) {
            this.queue.push(types[i]);
            counts[i]--;
          }
        }
      }
      this.queue.push(...Array(groupedRacers).fill("racer"));
      this.delay = 0;
    }

    step(dt, map) {
      this.delay -= dt;
      while (this.queue.length && this.delay <= 0) {
        const type = this.queue.shift();
        const healthMultiplier = this.config.health + (this.index - 1) * this.config.healthGrowth;
        const hp = Math.round(enemies[type].hp * healthMultiplier);
        this.enemies.push({ kind: "enemy", type, alive: true, progress: 0, hp, maxHp: hp,
          slow: 0, slowTime: 0, flash: 0, ...map.position(0) });
        this.delay += this.rush && type === "racer" ? 0.28 : this.config.interval;
      }
    }

    get complete() {
      return this.queue.length === 0 && this.enemies.length === 0;
    }
  }

  class CombatSystem {
    constructor(run) {
      this.run = run;
      this.shots = [];
    }

    step(dt) {
      const run = this.run;
      if (run.phase !== "combat") return;
      for (const enemy of run.wave.enemies) {
        const config = enemies[enemy.type];
        const slowedTime = Math.min(dt, enemy.slowTime);
        enemy.progress += config.speed * (dt - slowedTime * enemy.slow);
        enemy.slowTime = Math.max(0, enemy.slowTime - dt);
        if (enemy.slowTime === 0) enemy.slow = 0;
        enemy.flash = Math.max(0, enemy.flash - dt);
        Object.assign(enemy, run.map.position(enemy.progress));
        if (enemy.progress < run.map.length) continue;
        enemy.alive = false;
        run.hp = Math.max(0, run.hp - config.leak);
        run.emit("leak", { unit: enemy, text: `${config.name}抵达树苗 · −${config.leak} 生命` });
        if (run.hp === 0) {
          run.finish(false);
          return;
        }
      }
      for (const tower of run.towers) {
        tower.cooldown = Math.max(0, tower.cooldown - dt);
        tower.kick = Math.max(0, tower.kick - dt * 4);
        if (tower.cooldown > 0) continue;
        const stats = statsFor(tower);
        let target = run.map.coveredBy(tower) ? run.map.mark : null;
        if (!target) {
          for (const enemy of run.wave.enemies) {
            if (enemy.alive && inRange(tower, enemy, stats.range) && (!target || enemy.progress > target.progress)) {
              target = enemy;
            }
          }
        }
        if (target) {
          tower.cooldown = towers[tower.type].interval;
          tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
          tower.kick = 1;
          this.shots.push({ type: tower.type, damage: stats.damage, splash: stats.splash, slow: stats.slow,
            x: tower.x, y: tower.y, target, consumed: false });
        }
      }
      for (const shot of this.shots) {
        if (!shot.target.alive) {
          shot.consumed = true;
          continue;
        }
        const gap = distance(shot, shot.target);
        const step = (shot.type === "fruit" ? 390 : 540) * dt;
        if (gap <= step) {
          this.impact(shot);
        } else {
          shot.x += (shot.target.x - shot.x) * step / gap;
          shot.y += (shot.target.y - shot.y) * step / gap;
        }
      }
      this.shots = this.shots.filter(shot => !shot.consumed);
      run.wave.enemies = run.wave.enemies.filter(enemy => enemy.alive);
    }

    impact(shot) {
      if (shot.consumed) return;
      shot.consumed = true;
      const { target } = shot;
      if (!target.alive || this.run.phase !== "combat") return;
      const group = target.kind === "obstacle" ? this.run.map.obstacles : this.run.wave.enemies;
      const hits = shot.splash ? [target, ...group.filter(unit => unit !== target && unit.alive &&
        distance(unit, target) <= shot.splash)] : [target];
      for (const unit of hits) this.damage(unit, shot);
      this.run.emit("impact", { unit: target, shot });
    }

    damage(unit, shot) {
      if (!unit.alive) return;
      const run = this.run;
      const blastResisted = unit.kind === "enemy" && unit.type === "shell" && shot.type === "fruit";
      const damage = blastResisted ? Math.round(shot.damage * (1 - run.config.shellArmor)) : shot.damage;
      unit.hp = Math.max(0, unit.hp - damage);
      if (unit.hp > 0) {
        if (unit.kind === "enemy") {
          unit.flash = 0.16;
          if (shot.slow) {
            unit.slow = Math.min(0.5, Math.max(unit.slow, shot.slow));
            unit.slowTime = 2;
          }
        }
        return;
      }
      unit.alive = false;
      const config = unit.kind === "obstacle" ? unit : enemies[unit.type];
      const gold = unit.kind === "enemy" && !run.config.demo ? Math.floor(config.gold * 0.85) : config.gold;
      run.gold += gold;
      run.score += config.score;
      if (unit.kind === "obstacle") {
        run.map.release(unit);
        if (run.map.mark === unit) run.map.requestMark(null);
        run.lastCleared = unit;
        const released = unit.cells.length > 1 ? ` · 释放 ${unit.cells.length} 格` : "";
        run.emit("clear", { unit, gold, text: `${unit.name}已清除 · +${gold} 金币 · +${unit.score} 分${released}` });
      } else {
        run.emit("kill", { unit, gold });
      }
    }
  }

  class GameFlow {
    constructor(config) {
      this.config = config;
      this.map = new LevelController(config);
      this.wave = new WaveManager(config);
      this.build = new BuildManager(this);
      this.combat = new CombatSystem(this);
      this.towers = [];
      this.events = [];
      this.phase = "prepare";
      this.nextWaveIn = null;
      this.gold = config.startGold;
      this.hp = config.baseHp;
      this.score = 0;
      this.stars = 0;
      this.lastCleared = null;
    }

    emit(type, payload = {}) {
      this.events.push({ type, ...payload });
    }

    get canAct() {
      return this.phase === "prepare" || this.phase === "combat";
    }

    get ticking() {
      return this.phase === "combat" || (this.phase === "prepare" && this.nextWaveIn !== null);
    }

    get coverage() {
      return this.towers.filter(tower => this.map.coveredBy(tower)).length;
    }

    mark(target) {
      return this.canAct && this.map.requestMark(target);
    }

    startWave() {
      if (this.phase !== "prepare") return false;
      this.wave.start();
      this.nextWaveIn = null;
      this.phase = "combat";
      this.emit("wave", { text: `第 ${this.wave.index} 波开始` });
      return true;
    }

    pause() {
      if (!this.canAct) return false;
      this.previousPhase = this.phase;
      this.phase = "pause";
      return true;
    }

    resume() {
      if (this.phase !== "pause") return false;
      this.phase = this.previousPhase;
      return true;
    }

    step(dt) {
      if (this.phase === "prepare" && this.nextWaveIn !== null) {
        this.nextWaveIn = Math.max(0, this.nextWaveIn - dt);
        if (this.nextWaveIn <= 1e-9) this.startWave();
        return;
      }
      if (this.phase !== "combat") return;
      this.wave.step(dt, this.map);
      this.combat.step(dt);
      if (this.phase !== "combat" || !this.wave.complete) return;
      const gold = this.config.demo ? 20 : 14;
      this.gold += gold;
      this.score += 100;
      this.combat.shots = [];
      if (this.wave.index === this.config.waves.length) {
        this.finish(true);
      } else {
        this.phase = "prepare";
        this.nextWaveIn = intermissionSeconds;
        this.emit("complete", { text: `本波结束 · +${gold} 金币 · +100 分` });
      }
    }

    finish(win) {
      this.phase = "result";
      this.win = win;
      if (win) {
        const healthRatio = this.hp / this.config.baseHp;
        this.stars = healthRatio === 1 ? 3 : healthRatio >= 0.6 ? 2 : 1;
        this.score += Math.round(healthRatio * 1000);
      }
      this.emit("result");
    }
  }

  globalThis.SproutEngine = { GameFlow, SaveManager, statsFor, sellValue, intermissionSeconds, rangeInPixels };
})();
