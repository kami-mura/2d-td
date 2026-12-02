"use strict";

(() => {
  const { cols, rows, tile } = SproutData;
  const { statsFor, rangeInPixels } = SproutEngine;
  const width = cols * tile;
  const height = rows * tile;
  const palettes = {
    garden: ["#8daa53", "#7b9846", "#aec268", "#dec08b", "#b29762", "#66833e"],
    wood: ["#739e71", "#5f8d60", "#a5c184", "#d9bd92", "#9f9166", "#3d715b"],
    camp: ["#a6a359", "#909447", "#c4c17d", "#e3bd82", "#b49059", "#727b3d"]
  };

  function ellipse(ctx, x, y, rx, ry, color, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fill();
  }

  function stroke(ctx, points, color, weight) {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach(({ x, y }, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  function leaf(ctx, x, y, angle, color, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(7, -16, 25, -4);
    ctx.quadraticCurveTo(14, 9, 0, 0);
    ctx.fill();
    stroke(ctx, [{ x: 3, y: -1 }, { x: 18, y: -4 }], "#ffffff44", 1);
    ctx.restore();
  }

  function pine(ctx, x, y, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ellipse(ctx, 3, 14, 26, 12, "#294a2859");
    stroke(ctx, [{ x: 0, y: 14 }, { x: 0, y: -17 }], "#684b32", 10);
    for (const [offset, w, tone] of [[10, 25, "#315c38"], [0, 22, "#467846"], [-11, 18, "#609052"]]) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(0, offset - 32);
      ctx.quadraticCurveTo(w / 2, offset - 10, w, offset + 5);
      ctx.quadraticCurveTo(0, offset + 14, -w, offset + 5);
      ctx.quadraticCurveTo(-w / 2, offset - 10, 0, offset - 32);
      ctx.fill();
    }
    ctx.restore();
  }

  function terrain(map, palette) {
    const sheet = document.createElement("canvas");
    sheet.width = width;
    sheet.height = height;
    const ctx = sheet.getContext("2d");
    const [light, dark, fleck, path, pathEdge, leaves] = palettes[palette];
    let randomState = { garden: 518, wood: 324, camp: 865 }[palette];
    const random = () => {
      randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
      return randomState / 4294967296;
    };
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
    for (const { col, row, terrain: kind } of map.cells) {
      ctx.globalAlpha = 0.16 + random() * 0.32;
      ctx.fillStyle = (row + col) % 2 ? dark : fleck;
      ctx.fillRect(col * tile, row * tile, tile, tile);
      ctx.globalAlpha = 1;
      if (kind === "grass") {
        ctx.strokeStyle = "#e7f0b827";
        ctx.strokeRect(col * tile + 0.5, row * tile + 0.5, tile, tile);
      }
    }
    for (let i = 0; i < 2400; i++) {
      const x = random() * width;
      const y = random() * height;
      ctx.globalAlpha = 0.10 + random() * 0.27;
      ellipse(ctx, x, y, 1 + random() * 4, 0.7 + random(), i % 2 ? fleck : leaves, random() - 0.5);
    }
    ctx.globalAlpha = 1;

    const first = map.points[0];
    const second = map.points[1];
    const route = [{ x: first.x - Math.sign(second.x - first.x) * 40,
      y: first.y - Math.sign(second.y - first.y) * 40 }, ...map.points];
    stroke(ctx, route.map(({ x, y }) => ({ x, y: y + 4 })), "#50653355", 59);
    stroke(ctx, route, pathEdge, 56);
    stroke(ctx, route, path, 51);
    stroke(ctx, route.map(({ x, y }) => ({ x, y: y - 1 })), "#fff5d02a", 41);
    for (const cell of map.cells) {
      const x = cell.col * tile + 32;
      const y = cell.row * tile + 32;
      if (cell.terrain === "road") {
        for (let i = 0; i < 9; i++) {
          ellipse(ctx, x + (random() - 0.5) * 42, y + (random() - 0.5) * 39,
            1 + random() * 2, 0.7 + random(), i % 2 ? "#9d6e4945" : "#fff2c56b", 0.3);
        }
      } else if (cell.terrain === "decor") {
        pine(ctx, x + 8, y + 7, 0.92);
        pine(ctx, x - 9, y + 15, 0.57);
      } else {
        for (let i = 0; i < 3; i++) {
          const dx = x + (random() - 0.5) * 44;
          const dy = y + (random() - 0.5) * 44;
          stroke(ctx, [{ x: dx - 4, y: dy - 5 }, { x: dx, y: dy }, { x: dx + 2, y: dy - 7 }],
            i % 2 ? "#3c682e55" : "#e0ef9666", 1.5);
          if (random() < 0.13) {
            ellipse(ctx, dx, dy - 8, 3, 2.5, "#f6deaa");
            ellipse(ctx, dx, dy - 8, 1.3, 1.2, "#d78253");
          }
        }
      }
    }
    for (let n = 88; n < map.length - 45; n += 128) {
      const p = map.position(n);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      stroke(ctx, [{ x: -4, y: -5 }, { x: 2, y: 0 }, { x: -4, y: 5 }], "#996c4d75", 2);
      ctx.restore();
    }
    return sheet;
  }

  function portal(ctx, x, y) {
    ellipse(ctx, x, y + 10, 26, 16, "#9b744f85");
    ellipse(ctx, x, y + 2, 25, 18, "#756343");
    ellipse(ctx, x, y + 2, 15, 11, "#47382b");
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ellipse(ctx, x + Math.cos(a) * 21, y + Math.sin(a) * 13 - 2, 7, 5,
        i % 2 ? "#a18a65" : "#c3a780", a);
    }
  }

  function base(ctx, x, y, hp, time) {
    ellipse(ctx, x, y + 9, 31, 18, "#e5c86c");
    ellipse(ctx, x, y + 10, 25, 14, "#788e42");
    ellipse(ctx, x, y + 8, 19, 10, "#a2b858");
    ctx.save();
    ctx.translate(x, y + 5);
    ctx.rotate(Math.sin(time * 2) * 0.06);
    stroke(ctx, [{ x: 0, y: 2 }, { x: 0, y: -32 }], "#42643a", 5);
    leaf(ctx, 0, -26, -2.45, "#78b63b", 1.06);
    leaf(ctx, 0, -30, -0.45, "#98ca48", 1.23);
    ellipse(ctx, 0, -8, 12, 10, hp === 0 ? "#ad8254" : "#b8d971");
    ellipse(ctx, -4, -9, 1.5, 2, "#253f2c");
    ellipse(ctx, 4, -9, 1.5, 2, "#253f2c");
    if (hp > 0) stroke(ctx, [{ x: -2, y: -4 }, { x: 0, y: -3 }, { x: 2, y: -4 }], "#486248", 1.3);
    ctx.restore();
  }

  function unitBar(ctx, x, y, ratio, color) {
    ctx.fillStyle = "#29352be0";
    ctx.fillRect(x - 18, y, 36, 5);
    ctx.fillStyle = color;
    ctx.fillRect(x - 17, y + 1, 34 * ratio, 3);
  }

  function drawObstacle(ctx, unit, marked) {
    const { x, y } = unit;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + (unit.width - 1) * 1.15, 1 + (unit.height - 1) * 1.15);
    if (unit.type === "shrub") {
      ellipse(ctx, 0, 4, 24, 16, "#36683e");
      ellipse(ctx, -12, -1, 13, 13, "#518447");
      ellipse(ctx, 2, -9, 14, 15, "#629b46");
      ellipse(ctx, 14, 1, 12, 13, "#79a950");
      ellipse(ctx, -4, 7, 13, 8, "#629643");
      for (const [dx, dy] of [[-13,2],[2,-13],[11,4],[-2,-2]]) {
        ellipse(ctx, dx, dy, 3.3, 3.1, "#efd680");
        ellipse(ctx, dx, dy - 1, 1.2, 1.2, "#fbefb1");
      }
    } else if (unit.type === "rock") {
      ctx.fillStyle = "#626c69";
      ctx.beginPath();
      ctx.moveTo(-25, 10); ctx.lineTo(-21, -9); ctx.lineTo(-11, -19);
      ctx.lineTo(11, -21); ctx.lineTo(24, -5); ctx.lineTo(22, 12); ctx.lineTo(7, 18); ctx.lineTo(-14, 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#a7afa3";
      ctx.beginPath(); ctx.moveTo(-20, -7); ctx.lineTo(-10, -18); ctx.lineTo(11, -20);
      ctx.lineTo(22, -6); ctx.lineTo(7, 1); ctx.lineTo(-5, -2); ctx.closePath(); ctx.fill();
      stroke(ctx, [{x: -5,y: -2},{x: -1,y: 6},{x: 10,y: 8}], "#828b83", 2);
      ellipse(ctx, -15, 10, 9, 4, "#729150", 0.25);
    } else {
      ellipse(ctx, 0, 5, 22, 14, "#6c4936");
      ctx.fillStyle = "#865d3c";
      ctx.fillRect(-20, -12, 40, 19);
      ellipse(ctx, 0, -12, 20, 10, "#c79859");
      ellipse(ctx, 0, -12, 13, 6, "#a67447");
      ellipse(ctx, 0, -12, 8, 4, "#d7aa6a");
      for (const dx of [-14, -6, 8, 15]) stroke(ctx, [{x:dx,y:-2},{x:dx-2,y:12}], "#6e4a34", 2);
      leaf(ctx, 9, 12, 0.1, "#7ca44d", 0.6);
    }
    ctx.restore();
    if (marked || unit.hp < unit.maxHp) {
      unitBar(ctx, x, y - unit.height * tile / 2 + 4, unit.hp / unit.maxHp, "#ffcf7d");
    }
  }

  function towerSprite(ctx, type, x, y, level = 1, angle = -Math.PI / 2, kick = 0) {
    ctx.save();
    ctx.translate(x, y);
    ellipse(ctx, 2, 13, 27, 13, "#2943286b");
    ellipse(ctx, 0, 10, 25, 13, "#bc9b62");
    ellipse(ctx, 0, 8, 22, 11, "#e4c88e");
    ellipse(ctx, 1, 6, 17, 8, "#607a40");
    leaf(ctx, -4, 2, 2.9, "#619044", 0.75);
    leaf(ctx, 4, 4, -0.1, "#7ea94e", 0.7);
    if (level >= 2) {
      leaf(ctx, -7, 7, 2.3, "#a5ba5f", 0.62);
      leaf(ctx, 7, 5, 0.6, "#acbd5b", 0.62);
    }
    ctx.translate(-Math.cos(angle) * kick * 3, -7 - Math.sin(angle) * kick * 3);
    if (type === "seed") {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ellipse(ctx, 15 * Math.cos(a), 15 * Math.sin(a), 9, 6.2, i % 2 ? "#efaf43" : "#f9ca62", a);
      }
      ellipse(ctx, 0, 0, 15, 14, "#81603d");
      ellipse(ctx, -1, -2, 12, 11, "#a17a48");
      ellipse(ctx, Math.cos(angle) * 4, Math.sin(angle) * 4, 6.2, 5.4, "#473628", angle);
      ellipse(ctx, -5, -5, 2.4, 1.9, "#dfb56b");
    } else if (type === "fruit") {
      ellipse(ctx, -11, 0, 13, 18, "#c3653f", 0.22);
      ellipse(ctx, 11, 0, 13, 18, "#e6814d", -0.22);
      ellipse(ctx, 0, -1, 15, 20, "#f39c59");
      stroke(ctx, [{ x: 0, y: -17 }, { x: -2, y: -24 }, { x: 3, y: -26 }], "#597343", 4);
      ctx.rotate(angle);
      ellipse(ctx, 10, 0, 14, 10, "#bf5d39");
      ellipse(ctx, 17, 0, 7, 9, "#f5b578");
      ellipse(ctx, 18, 0, 4, 5.7, "#64372d");
    } else if (type === "feather") {
      ctx.rotate(angle);
      leaf(ctx, -15, -4, -0.53, "#a385c5", 1.55);
      leaf(ctx, -13, 7, 0.52, "#9974bc", 1.4);
      leaf(ctx, -15, 0, -0.05, "#d2aff2", 1.52);
      ellipse(ctx, 10, -1, 6, 4, "#70518c");
      ellipse(ctx, 10, -1, 3, 2, "#f8e7fc");
    } else {
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5 - Math.PI / 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 ? "#63aac9" : "#8bcce3";
        ctx.beginPath(); ctx.moveTo(3, -5); ctx.lineTo(13, -10); ctx.lineTo(23, 0);
        ctx.lineTo(13, 10); ctx.lineTo(2, 5); ctx.closePath(); ctx.fill();
        stroke(ctx, [{x:6,y:0},{x:19,y:0}], "#c2edf3", 2);
        ctx.restore();
      }
      ellipse(ctx, 0, 0, 9, 9, "#b9e6ed");
      ellipse(ctx, Math.cos(angle) * 3, Math.sin(angle) * 3, 4.7, 4.7, "#417fa5");
    }
    ctx.restore();
    if (level >= 2) {
      for (let i = 0; i < level; i++) ellipse(ctx, x + (i - (level - 1) / 2) * 8, y + 22, 3, 3, "#fff0af");
    }
  }

  function drawEnemy(ctx, unit, time) {
    const colors = { grub: ["#3c673c", "#84ad48"], racer: ["#a2513c", "#d6794e"], shell: ["#523c4b", "#94636e"] };
    const [shade, color] = colors[unit.type];
    ctx.save();
    ctx.translate(unit.x, unit.y);
    ctx.rotate(unit.angle);
    const size = unit.type === "shell" ? 1.33 : unit.type === "racer" ? 0.9 : 1;
    ctx.scale(size, size);
    ellipse(ctx, 0, 4, 22, 12, "#453d395b");
    const cycle = Math.sin(time * 15 + unit.progress * 0.13) * 3;
    for (const dx of [-12, -2, 8]) {
      stroke(ctx, [{x:dx + cycle,y:-13},{x:dx,y:0},{x:dx - cycle,y:13}], shade, 2.7);
    }
    ellipse(ctx, -5, 0, 15, 10, shade);
    ellipse(ctx, -6, -1, 13, 8, unit.flash ? "#f8e6b5" : color);
    if (unit.type === "shell") {
      stroke(ctx, [{x:-17,y:0},{x:4,y:0}], "#5c404e", 2);
      ellipse(ctx, -8, -4, 2.5, 2, "#c58d91");
    } else {
      ellipse(ctx, -10, -4, 4, 2.4, "#fff5bb75");
      ellipse(ctx, -2, 3, 2, 2, "#fff5bb75");
    }
    ellipse(ctx, 9, 0, 9, 8, color);
    for (const dy of [-4, 4]) {
      stroke(ctx, [{x:11,y:dy},{x:19,y:dy * 2}], shade, 1.7);
      ellipse(ctx, 12, dy, 2, 2, "#312e2c");
    }
    if (unit.slowTime > 0) {
      ctx.strokeStyle = "#b1eff9";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 15, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (unit.hp < unit.maxHp) unitBar(ctx, unit.x, unit.y - 21, unit.hp / unit.maxHp, "#dbe984");
  }

  function outline(ctx, cell, color, fill = null, dashed = false) {
    const obstacle = cell.occupant?.kind === "obstacle" ? cell.occupant : null;
    const anchor = obstacle?.cell ?? cell;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(anchor.col * tile + 3, anchor.row * tile + 3,
      (obstacle?.width ?? 1) * tile - 6, (obstacle?.height ?? 1) * tile - 6, 10);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();
  }

  class BattleView {
    constructor(canvas, run) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ground = terrain(run.map, run.config.palette);
      this.effects = [];
      this.time = 0;
    }

    addEffect({ type, unit, shot, gold }) {
      if (!unit) return;
      if (type === "impact") this.effects.push({ x: unit.x, y: unit.y, time: 0, duration: 0.3,
        radius: shot.splash ?? (shot.type === "frost" ? 24 : 13),
        color: { seed: "#fff0a4", fruit: "#ffb369", frost: "#c4f4ff", feather: "#edd3ff" }[shot.type] });
      if (type === "kill" || type === "clear") this.effects.push({ x: unit.x, y: unit.y - 15, time: 0,
        duration: 1.2, text: type === "clear" ? `+${gold} 金币` : `+${gold}` });
    }

    draw(run, { selected, hover, range, hint }, dt) {
      const ctx = this.ctx;
      this.time += dt;
      ctx.drawImage(this.ground, 0, 0);
      const mark = run.map.mark;
      const obstacles = run.map.obstacles.filter(unit => unit.alive);
      for (const unit of obstacles) {
        if (unit.cells.length > 1) outline(ctx, unit.cell, "#536e4b99");
      }
      if (hover && hover !== selected && (!mark || hover.occupant !== mark) && run.canAct) outline(ctx, hover, "#fffcdb9c", "#fff7cd20");
      if (hint && hint !== selected && (!mark || hint.occupant !== mark)) outline(ctx, hint, "#fff1a8", "#fff19a25", true);
      if (selected && (!mark || selected.occupant !== mark)) outline(ctx, selected, "#ffe89b", "#ffefaf38");
      if (selected && range) {
        const reach = rangeInPixels(range);
        ctx.fillStyle = "#efffc132";
        ctx.strokeStyle = "#f3ffb8af";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(selected.col * tile - reach, selected.row * tile - reach,
          tile + reach * 2, tile + reach * 2, reach);
        ctx.fill(); ctx.stroke();
      }
      if (mark) outline(ctx, mark.cell, "#ffe2a1", "#ee824c55", true);
      portal(ctx, run.map.points[0].x, run.map.points[0].y);
      const end = run.map.points.at(-1);
      base(ctx, end.x, end.y, run.hp, this.time);
      const units = [...obstacles, ...run.towers, ...run.wave.enemies.filter(e => e.alive)];
      units.sort((a, b) => a.y - b.y);
      for (const unit of units) {
        if (unit.kind === "tower") {
          if (run.map.coveredBy(unit)) {
            ctx.strokeStyle = "#ffe1a0";
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.ellipse(unit.x, unit.y + 10, 27, 17, 0, 0, Math.PI * 2); ctx.stroke();
          }
          towerSprite(ctx, unit.type, unit.x, unit.y, unit.level, unit.angle, unit.kick);
        } else if (unit.kind === "enemy") drawEnemy(ctx, unit, this.time);
        else drawObstacle(ctx, unit, unit === mark);
      }
      for (const shot of run.combat.shots) {
        const color = { seed: "#ffdc77", fruit: "#ff965a", frost: "#b6f2fc", feather: "#d7b5f7" }[shot.type];
        const angle = Math.atan2(shot.target.y - shot.y, shot.target.x - shot.x);
        ellipse(ctx, shot.x - 5 * Math.cos(angle), shot.y - 5 * Math.sin(angle), 10, 3, color + "70", angle);
        ellipse(ctx, shot.x, shot.y, shot.type === "fruit" || shot.type === "feather" ? 6 : 4,
          shot.type === "feather" ? 2.5 : 4, color, angle);
      }
      for (const effect of this.effects) {
        effect.time += dt;
        const fraction = Math.min(1, effect.time / effect.duration);
        ctx.globalAlpha = 1 - fraction;
        if (effect.text) {
          ctx.font = "bold 16px sans-serif";
          ctx.textAlign = "center";
          ctx.strokeStyle = "#304026";
          ctx.lineWidth = 3;
          ctx.strokeText(effect.text, effect.x, effect.y - 28 * fraction);
          ctx.fillStyle = "#ffe8a0";
          ctx.fillText(effect.text, effect.x, effect.y - 28 * fraction);
        } else {
          ctx.strokeStyle = effect.color;
          ctx.fillStyle = effect.color + "3b";
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(effect.x, effect.y, Math.max(1, effect.radius * fraction), 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      this.effects = this.effects.filter(effect => effect.time < effect.duration);
    }
  }

  globalThis.SproutGraphics = { BattleView, towerSprite };
})();
