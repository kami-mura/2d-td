"use strict";

(() => {
  const { cols, rows, tile, towers, enemies, levels, clearingDemo } = SproutData;
  const { GameFlow, SaveManager, statsFor, sellValue, intermissionSeconds } = SproutEngine;
  const { BattleView, towerSprite } = SproutGraphics;
  const get = id => document.getElementById(id);
  const setText = (id, text) => {
    const node = get(id);
    const value = String(text);
    if (node.textContent !== value) node.textContent = value;
  };
  const on = (id, fn) => get(id).addEventListener("click", fn);
  const save = new SaveManager(() => localStorage);
  const screenIds = ["menu", "levels", "battle"];
  const dialog = get("dialog");
  const canvas = get("map");
  const thumbnails = new Map();
  const number = new Intl.NumberFormat("zh-CN");
  let screen = "menu";
  let dialogKind = null;
  let resumeAfterDialog = false;
  let run = null;
  let view = null;
  let selected = null;
  let hovered = null;
  let plannedTower = "seed";
  let selectionHTML = "";
  let waveScoutHTML = "";
  let tutorialStage = 0;
  let audio = null;
  let battleSpeed = 1;

  async function enableAudio() {
    try {
      if (!audio && window.AudioContext) audio = new AudioContext();
      if (audio?.state === "suspended") await audio.resume();
    } catch {
      audio = null;
    }
  }

  function sound(type) {
    const volume = save.profile.settings.volumePercent / 100;
    if (!audio || audio.state !== "running" || !volume) return;
    const notes = {
      enter: [440, 587], build: [494, 659], upgrade: [523, 659, 784], sell: [523, 392],
      wave: [294, 392], clear: [523, 659, 880], complete: [659, 784], leak: [220],
      win: [523, 659, 784, 1047], lose: [392, 330, 262]
    }[type];
    if (!notes) return;
    const now = audio.currentTime;
    notes.forEach((frequency, i) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = now + i * 0.066;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.095 * volume + 0.001, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.19);
    });
  }

  function storageWarning() {
    get("storage-warning").hidden = !save.warning;
    setText("storage-warning", save.warning);
  }

  function show(id) {
    screen = id;
    for (const name of screenIds) get(name).hidden = name !== id;
    if (id !== "battle") {
      run = view = selected = hovered = null;
    }
    storageWarning();
    window.scrollTo(0, 0);
  }

  function enterThen(action) {
    enableAudio().then(() => sound("enter"));
    action();
  }

  function stars(count) {
    return "★".repeat(count) + "☆".repeat(3 - count);
  }

  function showLevels() {
    get("level-cards").innerHTML = levels.map(config => {
      const { unlocked, bestStars, bestWinScore } = save.profile.progress[config.id];
      return `<article class="level-card ${unlocked ? "" : "locked"}">
        <canvas class="level-image" data-preview="${config.id}" width="1024" height="576" aria-hidden="true"></canvas>
        <div class="level-body">
          <div class="level-id">第 ${config.id} 关 · ${config.waves.length} 波 · ${config.baseHp} 生命</div>
          <h2>${config.name}</h2><p>${config.description}</p>
          <div class="record"><span class="stars" aria-label="最好 ${bestStars} 星">${stars(bestStars)}</span><span>最高分 ${number.format(bestWinScore)}</span></div>
          <button class="button ${unlocked ? "primary" : "secondary"}" data-level="${config.id}" ${unlocked ? "" : "disabled"} type="button">
            ${unlocked ? "进入关卡" : `通关第 ${config.id - 1} 关后解锁`}
          </button>
        </div>
      </article>`;
    }).join("");
    get("level-cards").querySelectorAll("canvas").forEach(preview => {
      const id = Number(preview.dataset.preview);
      if (!thumbnails.has(id)) {
        const buffer = document.createElement("canvas");
        buffer.width = canvas.width;
        buffer.height = canvas.height;
        const previewRun = new GameFlow(levels[id - 1]);
        new BattleView(buffer, previewRun).draw(previewRun, {}, 0);
        thumbnails.set(id, buffer);
      }
      preview.getContext("2d").drawImage(thumbnails.get(id), 0, 0);
    });
    show("levels");
  }

  function start(config) {
    if (!config.demo && !save.profile.progress[config.id]?.unlocked) return;
    closeDialog();
    run = new GameFlow(config);
    view = new BattleView(canvas, run);
    selected = hovered = null;
    plannedTower = "seed";
    tutorialStage = 0;
    setText("battle-title", config.name);
    setText("level-number", config.demo ? "US04" : `第 ${config.id} 关`);
    setText("status", "");
    show("battle");
    render();
  }

  function showDialog(kind, title, body, actions) {
    dialogKind = kind;
    if (!dialog.open && run?.canAct) resumeAfterDialog = run.pause();
    get("dialog-content").innerHTML = `<h2 id="dialog-title">${title}</h2>${body}
      <div class="dialog-buttons">${actions.map(([action, label, primary]) =>
        `<button class="button ${primary ? "primary" : "secondary"}" type="button" data-dialog="${action}">${label}</button>`).join("")}</div>`;
    if (!dialog.open) dialog.showModal();
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
    if (resumeAfterDialog) run?.resume();
    resumeAfterDialog = false;
    dialogKind = null;
  }

  function showPause() {
    if (!run?.canAct) return;
    showDialog("pause", "游戏已暂停", "<p>继续后会从暂停的位置恢复。</p>",
      [["close", "继续", true], ["restart", "重开本关"], ["levels", "返回选关"]]);
    render();
  }

  function showResult() {
    const next = !run.config.demo && run.win && levels[run.config.id];
    const actions = [["restart", "重试"], ["levels", "返回选关", !next]];
    if (next) actions.push(["next", "进入下一关", true]);
    showDialog("result", run.win ? "守护成功" : "树苗失守",
      `<div class="stars result-stars" aria-label="${run.stars} 星">${stars(run.stars)}</div>
       <p class="result-line">得分 <strong>${number.format(run.score)}</strong>　树苗生命 <strong>${run.hp} / ${run.config.baseHp}</strong></p>
       ${next ? `<p>已开放${next.name}。</p>` : ""}`, actions);
  }

  function tutorial() {
    if (run.config.id !== 1) return null;
    const map = run.map;
    if (tutorialStage === 0) return { cell: map.cell(5, 2), title: "布置第一座塔", copy: "点虚线草地，选择种子花，确认花 100 金币建造。" };
    if (tutorialStage === 1) {
      if (run.map.mark && run.coverage > 0) return { title: "开始本波", copy: "开波后，发亮的塔会优先攻击已标记的障碍。" };
      return { cell: map.cell(7, 2), title: "指定清障目标", copy: "点虚线灌木。只有射程覆盖它的塔才会转火，其他塔继续防守。" };
    }
    if (tutorialStage === 2) {
      const covering = run.towers.filter(tower => map.coveredBy(tower));
      const example = map.mark?.type === "shrub" && covering.length === 1 &&
        covering[0].type === "seed" && covering[0].level === 1;
      return { title: "观察清障", copy: example ? "一级种子花每次伤害 12。灌木共 60 生命，第五次命中后原格可建。" :
        "查看目标生命和覆盖塔数。清除后，覆盖的塔会恢复自动防守。" };
    }
    if (tutorialStage === 3) return { cell: run.lastCleared.cell, title: "在原格建塔", copy: "点释放的格子，用清障获得的金币建造新塔。" };
    if (tutorialStage === 4) {
      const tower = run.towers.find(unit => unit.level < 3 && towers[unit.type].levels[unit.level].cost <= run.gold);
      if (tower) return { cell: tower.cell, title: "升级防御塔", copy: "点虚线标出的塔，可以花金币提高它的伤害和其他属性。" };
    }
    return null;
  }

  function renderSelection() {
    const unit = selected?.occupant;
    let html;
    if (!selected) {
      html = "<h2>地图操作</h2><p>点空地建塔。点塔升级或出售。点障碍标记或取消清障。</p>";
    } else if (unit?.kind === "tower") {
      const type = towers[unit.type];
      const stats = statsFor(unit);
      const basic = type.levels[0];
      const next = type.levels[unit.level];
      const changes = next ? [`伤害 ${stats.damage} → ${next.damage}（+${next.damage - stats.damage}）`] : [];
      if (next && next.range !== stats.range) changes.push(`射程 ${stats.range} → ${next.range} 格`);
      if (next?.splash) changes.push(`溅射 ${stats.splash} → ${next.splash}`);
      if (next?.slow) changes.push(`减速 ${Math.round(stats.slow * 100)}% → ${Math.round(next.slow * 100)}%`);
      html = `<h2>${type.name} · ${unit.level} 级</h2>
        <p class="tower-spec">伤害 ${stats.damage} · 射程 ${stats.range} 格<br>间隔 ${type.interval} 秒
        ${stats.splash ? ` · 溅射 ${stats.splash}` : stats.slow ? ` · 减速 ${Math.round(stats.slow * 100)}%` : ""}</p>
        ${next ? `<p class="upgrade-details"><strong>升级预览</strong> ${changes.join(" · ")}<br>再种同款增加 ${basic.damage} 点单次伤害，需 ${basic.cost} 金币和一块空地。</p>` : ""}
        <div class="tower-actions">
          <button data-command="upgrade" type="button" class="button primary small" ${next && run.gold >= next.cost ? "" : "disabled"}>
            ${next ? `升级 · ${next.cost} 金币` : "已满级"}
          </button>
          <button data-command="sell" type="button" class="button secondary small">出售 · +${sellValue(unit)} 金币</button>
        </div>${next && run.gold < next.cost ? '<p class="price-note">金币不足</p>' : ""}`;
    } else if (unit?.kind === "obstacle") {
      html = `<h2>${unit.name}</h2><p>清除后获得 ${unit.gold} 金币与 ${unit.score} 分，释放 ${unit.cells.length} 个可建格子。</p>`;
    } else if (selected.terrain !== "grass") {
      html = `<h2>${selected.terrain === "road" ? "虫怪路线" : "森林装饰"}</h2><p>此处无法建塔，请选择空地。</p>`;
    } else {
      const { levels: stats } = towers[plannedTower];
      const { cost, damage, range } = stats[0];
      html = `<h2>建造防御塔</h2>
        <div class="shop">${Object.entries(towers).map(([type, tower]) => `
          <button type="button" class="tower-choice" data-type="${type}" aria-pressed="${type === plannedTower}">
            <canvas width="64" height="64" aria-hidden="true"></canvas>
            <span><b>${tower.name}</b><small>${tower.description}</small></span><strong>${tower.levels[0].cost}</strong>
          </button>`).join("")}</div>
        <p class="tower-spec">伤害 ${damage} · 射程 ${range} 格</p>
        <button data-command="build" type="button" class="button primary small" ${run.gold < cost ? "disabled" : ""}>确认建造 · ${cost} 金币</button>
        ${run.gold < cost ? '<p class="price-note">金币不足</p>' : ""}`;
    }
    if (html === selectionHTML) return;
    selectionHTML = html;
    const panel = get("selection");
    panel.innerHTML = html;
    panel.querySelectorAll("[data-type]").forEach(button => {
      towerSprite(button.querySelector("canvas").getContext("2d"), button.dataset.type, 32, 34);
    });
  }

  function render(dt = 0) {
    const total = run.config.waves.length;
    const wave = run.wave.index;
    const mark = run.map.mark;
    const combat = run.phase === "combat";
    const phaseBeforePause = run.phase === "pause" ? run.previousPhase : run.phase;
    const countdown = phaseBeforePause === "prepare" && run.nextWaveIn !== null;
    const activeWave = Math.min(total, wave + (phaseBeforePause === "prepare" ? 1 : 0));
    setText("wave", `${Math.max(1, activeWave)} / ${total}`);
    setText("gold", run.gold);
    setText("hp", `${run.hp} / ${run.config.baseHp}`);
    setText("score", number.format(run.score));
    setText("phase", { prepare: countdown ? `第 ${activeWave} 波即将开始` : "准备阶段",
      combat: "战斗中", pause: "已暂停", result: "本局结束" }[run.phase]);
    setText("remaining", countdown ? `${Math.ceil(run.nextWaveIn)} 秒` :
      combat ? `剩余 ${run.wave.queue.length + run.wave.enemies.length} 只` : "");
    const startButton = get("start-wave");
    startButton.hidden = countdown || run.phase === "result";
    startButton.disabled = run.phase !== "prepare";
    setText("start-wave", combat ? "本波进行中" : `开始第 ${Math.max(1, activeWave)} 波`);
    get("wave-preview").hidden = run.config.demo || phaseBeforePause !== "prepare";
    if (!get("wave-preview").hidden) {
      const counts = run.config.waves[wave];
      const preview = Object.entries(enemies)
        .map(([type, enemy], i) => counts[i] ? `<li class="${type}">${enemy.name} ×${counts[i]} · 漏怪扣 ${enemy.leak}</li>` : "")
        .join("");
      if (preview !== waveScoutHTML) {
        waveScoutHTML = preview;
        get("wave-scout").innerHTML = preview;
      }
      const notes = [];
      if (counts[2]) notes.push(`甲壳虫抵抗 ${Math.round(run.config.shellArmor * 100)}% 爆炸伤害`);
      if (run.config.rushWaves.includes(wave + 1)) notes.push("疾行虫将成群冲锋");
      get("armor-note").hidden = notes.length === 0;
      setText("armor-note", notes.join(" · "));
    }
    get("pause").disabled = !run.canAct;
    get("speed").disabled = !run.canAct;
    get("target").hidden = !mark;
    if (mark) {
      const coverage = run.coverage;
      const size = mark.cells.length > 1 ? ` · 占 ${mark.cells.length} 格` : "";
      setText("target-name", `清障目标 · ${mark.name}`);
      setText("target-detail", `${mark.hp} / ${mark.maxHp} 生命${size} · ${coverage} 座塔覆盖${coverage === 0 ? "，请在附近建塔" : ""}`);
      get("target-health").style.width = `${mark.hp / mark.maxHp * 100}%`;
    }
    renderSelection();
    const guide = tutorial();
    get("tutorial").hidden = !guide;
    if (guide) {
      setText("tutorial-title", guide.title);
      setText("tutorial-copy", guide.copy);
    }
    const range = selected?.occupant?.kind === "tower" ? statsFor(selected.occupant).range :
      selected?.terrain === "grass" && !selected.occupant ? towers[plannedTower].levels[0].range : 0;
    view.draw(run, { selected, hover: hovered, range, hint: guide?.cell }, dt);
  }

  function cellAt(event) {
    const rect = canvas.getBoundingClientRect();
    const col = Math.floor((event.clientX - rect.left) * cols / rect.width);
    const row = Math.floor((event.clientY - rect.top) * rows / rect.height);
    return run?.map.cell(col, row);
  }

  function handleEvents() {
    for (const event of run.events.splice(0)) {
      view.addEffect(event);
      if (event.text) setText("status", event.text);
      sound(event.type);
      if (event.type === "wave" && tutorialStage === 1 && run.map.mark && run.coverage > 0) tutorialStage = 2;
      if (event.type === "build" && tutorialStage === 0) tutorialStage = 1;
      if (event.type === "build" && tutorialStage === 3 && run.lastCleared.cells.includes(event.unit.cell)) tutorialStage = 4;
      if (event.type === "upgrade" && tutorialStage === 4) tutorialStage = 5;
      if (event.type === "clear" && tutorialStage < 3) tutorialStage = 3;
      if (event.type === "result") {
        sound(run.win ? "win" : "lose");
        if (run.win && !run.config.demo) save.recordWin(run.config.id, run.stars, run.score);
        storageWarning();
        showResult();
      }
    }
  }

  on("home", () => {
    if (screen === "battle" && run?.canAct) {
      showDialog("leave", "返回主菜单？", "<p>本局战斗进度会结束。</p>",
        [["close", "继续游戏", true], ["home", "返回主菜单"]]);
      render();
    } else show("menu");
  });
  on("play", () => enterThen(showLevels));
  on("demo", () => enterThen(() => start(clearingDemo)));
  on("levels-demo", () => enterThen(() => start(clearingDemo)));
  on("pause", showPause);
  on("speed", () => {
    if (!run?.canAct) return;
    battleSpeed = battleSpeed === 1 ? 2 : 1;
    setText("speed-value", `${battleSpeed}×`);
    get("speed").setAttribute("aria-pressed", String(battleSpeed === 2));
  });
  on("help", () => showDialog("help", "玩法",
    `<ol><li>点击草地，选塔并确认建造。点击已有塔可升级或出售。</li>
     <li>手动开始首波，后续每波结束后留出 ${intermissionSeconds} 秒布防时间，再自动开波。</li>
     <li>点击「倍速」可在 1× 和 2× 之间切换，布防倒计时仍按正常速度走。</li>
     <li>射程从植物格边缘计算，升级能增加射程。飞羽花可以从远处攻击单个目标。</li>
     <li>点障碍任意一格即可标记，覆盖它的塔会优先清障。摧毁后会腾出它占用的全部格子。</li>
     <li>击杀、清障和完成波次可赚金币。守完所有波次即可过关。</li></ol>`,
    [["close", "关闭", true]]));
  on("settings", () => {
    const value = save.profile.settings.volumePercent;
    showDialog("settings", "游戏音量",
      `<label class="volume-row"><span>音效</span><input id="volume" type="range" min="0" max="100" value="${value}">
      <output id="volume-label" for="volume">${value}%</output></label>`, [["close", "完成", true]]);
    get("volume").addEventListener("input", event => {
      const percent = Number(event.target.value);
      save.setVolume(percent);
      setText("volume-label", `${percent}%`);
      storageWarning();
    });
    get("volume").addEventListener("change", () => { enableAudio().then(() => sound("enter")); });
  });

  get("level-cards").addEventListener("click", event => {
    const button = event.target.closest("[data-level]");
    if (button) start(levels[Number(button.dataset.level) - 1]);
  });
  on("start-wave", () => {
    if (!run.startWave()) return;
    handleEvents();
    render();
  });
  on("unmark", () => {
    if (!run.mark(null)) return;
    setText("status", "已取消清障标记");
    render();
  });
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if (dialogKind !== "result") closeDialog();
  });
  dialog.addEventListener("click", event => {
    const action = event.target.closest("[data-dialog]")?.dataset.dialog;
    if (!action) return;
    if (action === "restart") return start(run.config);
    if (action === "next") return start(levels[run.config.id]);
    closeDialog();
    if (action === "levels") showLevels();
    if (action === "home") show("menu");
  });
  canvas.addEventListener("pointermove", event => { hovered = cellAt(event); });
  canvas.addEventListener("pointerleave", () => { hovered = null; });
  canvas.addEventListener("click", event => {
    if (!run?.canAct) return;
    const cell = cellAt(event);
    if (!cell) return;
    selected = cell;
    const unit = cell.occupant;
    if (unit?.kind === "obstacle" && run.mark(unit)) {
      if (run.map.mark) {
        if (run.phase === "combat" && tutorialStage === 1 && run.coverage > 0) tutorialStage = 2;
        setText("status", run.coverage ? `已标记${unit.name}` : "已标记，暂无塔覆盖目标");
      } else setText("status", "已取消清障标记");
    } else if (cell.terrain !== "grass") setText("status", "此格无法建塔");
    else setText("status", "");
    render();
  });
  get("selection").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || !run?.canAct) return;
    const { type, command } = button.dataset;
    if (type) plannedTower = type;
    if (command) {
      const error = command === "build" ? run.build.build(selected, plannedTower) : run.build[command](selected?.occupant);
      if (error) setText("status", error);
      handleEvents();
    }
    render();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !dialog.open && screen === "battle") showPause();
  });

  let last = null;
  let remainder = 0;
  const step = 1 / 120;
  document.addEventListener("visibilitychange", () => { last = null; remainder = 0; });
  function frame(now) {
    const elapsed = last === null || document.hidden ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    if (screen === "battle" && run) {
      if (run.ticking) {
        remainder += elapsed;
        while (remainder >= step && run.ticking) {
          const doubleCombat = battleSpeed === 2 && run.phase === "combat";
          run.step(step);
          if (doubleCombat && run.phase === "combat") run.step(step);
          remainder -= step;
        }
        handleEvents();
      } else remainder = 0;
      render(run.canAct ? elapsed : 0);
    }
    requestAnimationFrame(frame);
  }

  show("menu");
  requestAnimationFrame(frame);
})();
