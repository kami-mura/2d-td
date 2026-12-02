"use strict";

(() => {
  const towers = {
    seed: { name: "种子花", description: "稳定的单体输出", color: "#f6bb53", interval: 0.65,
      levels: [{ cost: 100, damage: 12, range: 150 }, { cost: 90, damage: 26, range: 160 }, { cost: 145, damage: 45, range: 170 }] },
    fruit: { name: "爆果炮", description: "爆炸波及附近同类目标", color: "#f4814e", interval: 1.5,
      levels: [{ cost: 160, damage: 30, range: 160, splash: 60 }, { cost: 145, damage: 64, range: 160, splash: 70 }, { cost: 215, damage: 108, range: 160, splash: 80 }] },
    frost: { name: "冰晶花", description: "降低敌人的移动速度", color: "#83cee9", interval: 0.9,
      levels: [{ cost: 120, damage: 4, range: 140, slow: 0.30 }, { cost: 95, damage: 9, range: 150, slow: 0.40 }, { cost: 145, damage: 15, range: 160, slow: 0.50 }] }
  };
  const enemies = {
    grub: { name: "青虫怪", hp: 40, speed: 55, gold: 12, score: 10, leak: 1 },
    racer: { name: "疾行虫", hp: 65, speed: 95, gold: 15, score: 20, leak: 2 },
    shell: { name: "甲壳虫", hp: 240, speed: 38, gold: 30, score: 40, leak: 3 }
  };
  const obstacles = {
    shrub: { name: "灌木", hp: 60, gold: 25, score: 10 },
    rock: { name: "石块", hp: 160, gold: 55, score: 20 },
    stump: { name: "树桩", hp: 260, gold: 85, score: 30 }
  };
  const levels = [
    { id: 1, name: "花园入口", description: "守住弯道，第 3 波会出现甲壳虫。", palette: "garden",
      baseHp: 10, interval: 1.2, health: 1.15, healthGrowth: 0.15, shellArmor: 0.45, path: [[0,3],[11,3],[11,7],[1,7]],
      obstacles: { shrub: [[7,2],[3,4],[9,6],[13,6]], rock: [[10,2],[5,6]] },
      decor: [[0,0],[15,0],[15,1],[15,7],[15,8],[0,8],[0,6],[0,5],[1,0],[14,0]],
      waves: [[6],[7,1],[8,0,1],[7,4],[9,6,2],[8,8,3]], rushWaves: [6] },
    { id: 2, name: "林间曲径", description: "疾行虫提前出现，用冰晶花守住弯道。", palette: "wood",
      baseHp: 8, interval: 1.05, health: 1.32, healthGrowth: 0.14, shellArmor: 0.55, path: [[0,1],[10,1],[10,4],[4,4],[4,7],[15,7]],
      obstacles: { shrub: [[3,2],[7,3],[5,5],[12,6]], rock: [[9,2],[5,3],[3,5],[10,6]], stump: [[8,5]] },
      decor: [[0,0],[15,0],[15,1],[15,8],[0,8],[0,7],[0,6],[1,8],[14,0]],
      waves: [[7,2],[8,4],[8,4,1],[6,4,2],[8,8,1],[8,5,3],[8,9,4],[10,11,6]], rushWaves: [5,7,8] },
    { id: 3, name: "树苗营地", description: "成队的重甲虫与疾行虫混编，留一道后备防线。", palette: "camp",
      baseHp: 6, interval: 1.0, health: 1.5, healthGrowth: 0.12, shellArmor: 0.60, path: [[0,2],[5,2],[5,5],[9,5],[9,1],[13,1],[13,7],[3,7],[3,8]],
      obstacles: { shrub: [[2,3],[6,4],[11,2],[10,6]], rock: [[4,1],[8,4],[12,3],[6,6]], stump: [[4,4],[10,2],[12,6]] },
      decor: [[0,0],[15,0],[15,1],[15,8],[0,8],[0,7],[0,6],[1,8],[14,0]],
      waves: [[9,2],[8,5],[8,3,3],[8,8,2],[8,5,5],[9,9,4],[4,12,5],[12,6,7],[10,12,6],[10,12,9]], rushWaves: [4,7,9,10] }
  ];
  const clearingDemo = { ...levels[0], name: "清障演示", demo: true, baseHp: 10, health: 1, healthGrowth: 0, shellArmor: 0, waves: [[3]], rushWaves: [] };
  globalThis.SproutData = { towers, enemies, obstacles, levels, clearingDemo, cols: 16, rows: 9, tile: 64 };
})();
