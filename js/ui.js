import {
  BOARD_SIZE,
  COST_LIMIT,
  MODE,
  PHASE,
  PLAYER,
  THRONE,
  isOwnDeployCell,
  opponentOf,
} from "./constants.js";
import {
  DRAFTABLE_TYPES,
  getDisplayName,
  getUnitDef,
  isValidRoster,
  kingCount,
  teamCost,
} from "./units.js";
import { applyAction, canAttackTarget, getMoveCells } from "./rules.js";
import { chooseCpuAction, createCpuRoster, deployCpu, recommendedRoster } from "./ai.js";
import { GameState } from "./state.js";

const PLAYER_LABEL = {
  [PLAYER.P1]: "先手",
  [PLAYER.P2]: "後手",
};

export class App {
  constructor(root) {
    this.root = root;
    this.state = new GameState();
    this.ui = {
      selectedId: null,
      dest: null,
      log: "モードを選んでください。",
      thinking: false,
    };
  }

  canWait() {
    const selected = this.state.getUnit(this.ui.selectedId);
    const dest = this.ui.dest;
    if (!selected || !dest) return false;
    if (this.state.mode === MODE.CPU && this.state.turn === PLAYER.P2) return false;
    const moved = dest.x !== selected.x || dest.y !== selected.y;
    return moved;
  }

  start() {
    this.render();
  }

  setLog(text) {
    this.ui.log = text;
  }

  render() {
    const { phase } = this.state;
    if (phase === PHASE.TITLE) this.root.innerHTML = this.viewTitle();
    else if (phase === PHASE.DRAFT) this.root.innerHTML = this.viewDraft();
    else if (phase === PHASE.DEPLOY) this.root.innerHTML = this.viewDeploy();
    else if (phase === PHASE.BATTLE) this.root.innerHTML = this.viewBattle();
    else this.root.innerHTML = this.viewResult();
    this.bind();
  }

  viewTitle() {
    return `
      <section class="screen title-hero">
        <p class="badge">二人零和・有限・確定・完全情報</p>
        <h1>王陣戦</h1>
        <p class="muted">SRPGの編成・配置・戦闘と、交互手番の完全情報ゲームを組み合わせたボードゲームです。<br/>命中判定や乱数はなく、攻撃は必ず命中します。</p>
        <div class="mode-row">
          <button class="primary" data-act="mode-hotseat">一人回し戦（ローカル2P）</button>
          <button class="primary" data-act="mode-cpu">CPU戦（先手 vs 後手AI）</button>
        </div>
      </section>`;
  }

  viewDraft() {
    const p = this.state.draftingPlayer;
    const roster = this.state.rosters[p];
    const cost = teamCost(roster);
    const cpuNote =
      this.state.mode === MODE.CPU && p === PLAYER.P1
        ? "<p class=\"muted\">CPU戦では後手の編成・配置は決定論的に行われます。</p>"
        : "";
    return `
      <section class="screen">
        <h2>チーム編成 — ${PLAYER_LABEL[p]}</h2>
        <p class="muted">上限 ${COST_LIMIT} コスト。キングタグの駒をちょうど1体入れてください。現在 ${cost} / ${COST_LIMIT}　王 ${kingCount(roster)} 体</p>
        ${cpuNote}
        <div class="layout">
          <div class="panel">
            <h3>クラス一覧</h3>
            <div class="catalog">
              ${DRAFTABLE_TYPES.map((type) => this.draftCard(type, cost)).join("")}
            </div>
            <div class="row-btns">
              <button data-act="draft-recommend">推奨編成</button>
              <button data-act="draft-clear">編成を空に</button>
            </div>
          </div>
          <div class="panel">
            <h3>編成中</h3>
            <div class="roster">
              ${
                roster.length
                  ? roster.map((u) => this.rosterRow(u)).join("")
                  : "<p class=\"muted\">まだ駒がありません。</p>"
              }
            </div>
            <div class="row-btns">
              <button class="primary" data-act="draft-confirm">この編成で進む</button>
              <button data-act="to-title">タイトルへ</button>
            </div>
          </div>
        </div>
      </section>`;
  }

  draftCard(type, currentCost) {
    const def = getUnitDef(type);
    const remain = COST_LIMIT - currentCost;
    const disabled =
      def.cost > remain || (def.isKing && kingCount(this.state.rosters[this.state.draftingPlayer]) >= 1)
        ? "disabled"
        : "";
    const promo = def.canPromote
      ? `成り: ${def.promotedName}（HP${def.promoted.hp} / 攻${def.promoted.atk}）`
      : "成り: 不可";
    return `
      <div class="card">
        <div>
          <strong>${def.symbol} ${def.name}</strong>
          <div class="stat">コスト ${def.cost}　HP ${def.base.hp}　攻 ${def.base.atk}　${def.isKing ? "キングタグ" : ""}</div>
          <div class="stat">${promo}</div>
        </div>
        <button data-act="draft-add" data-type="${type}" ${disabled}>追加</button>
      </div>`;
  }

  rosterRow(unit) {
    const def = getUnitDef(unit.type);
    return `
      <div class="card">
        <div><strong>${def.symbol} ${def.name}</strong><div class="stat">${unit.id} / コスト ${def.cost}</div></div>
        <button class="danger" data-act="draft-remove" data-id="${unit.id}">外す</button>
      </div>`;
  }

  viewDeploy() {
    const p = this.state.deployingPlayer;
    const roster = this.state.rosters[p];
    const unplaced = roster.filter((u) => u.x == null);
    const placed = roster.filter((u) => u.x != null);
    return `
      <section class="screen">
        <h2>初期配置 — ${PLAYER_LABEL[p]}</h2>
        <p class="muted">自陣3段（27マス）に自由配置します。未配置 ${unplaced.length} / ${roster.length}</p>
        <div class="layout">
          <div class="panel">
            <h3>未配置の駒</h3>
            ${unplaced
              .map(
                (u) => `
              <div class="card ${this.ui.selectedId === u.id ? "selected" : ""}">
                <div><strong>${getUnitDef(u.type).symbol} ${getDisplayName(u)}</strong></div>
                <button data-act="pick-unit" data-id="${u.id}">${this.ui.selectedId === u.id ? "選択中" : "選ぶ"}</button>
              </div>`,
              )
              .join("") || "<p class=\"muted\">すべて配置済みです。</p>"}
            <h3 style="margin-top:16px">配置済み</h3>
            ${placed
              .map(
                (u) => `
              <div class="card">
                <div><strong>${getUnitDef(u.type).symbol}</strong> (${u.x + 1},${u.y + 1})</div>
                <button data-act="unplace" data-id="${u.id}">戻す</button>
              </div>`,
              )
              .join("")}
            <div class="row-btns">
              <button class="primary" data-act="deploy-confirm">配置確定</button>
              <button data-act="to-title">タイトルへ</button>
            </div>
            <p class="log">${this.ui.log}</p>
          </div>
          <div class="board-wrap">${this.boardHtml("deploy")}</div>
        </div>
      </section>`;
  }

  viewBattle() {
    const turn = this.state.turn;
    return `
      <section class="screen">
        <h2>対戦 <span class="badge ${turn}">${PLAYER_LABEL[turn]}の手番</span>　第 ${this.state.turnCount} 手</h2>
        <p class="muted">1手番に自駒1体を行動させます。移動のみ・攻撃のみ・移動後攻撃が可能です。反撃はありません。</p>
        <div class="layout">
          <div class="panel">
            ${this.armyPanel(PLAYER.P1)}
            ${this.armyPanel(PLAYER.P2)}
            <div class="row-btns">
              <button data-act="wait" ${this.canWait() ? "" : "disabled"}>このマスで待機</button>
              <button data-act="deselect">選択解除</button>
              <button data-act="to-title">タイトルへ</button>
            </div>
            <p class="log">${this.ui.thinking ? "CPU思考中…" : this.ui.log}</p>
            <div class="legend">
              <span>青=先手</span><span>赤=後手</span><span>金枠=成り</span><span>破線=本陣</span>
            </div>
          </div>
          <div class="board-wrap">${this.boardHtml("battle")}</div>
        </div>
      </section>`;
  }

  armyPanel(player) {
    const units = this.state.aliveUnits(player);
    return `
      <h3><span class="badge ${player}">${PLAYER_LABEL[player]}</span></h3>
      ${units
        .map((u) => {
          const def = getUnitDef(u.type);
          return `<div class="stat">${def.symbol} ${getDisplayName(u)} HP ${u.hp}/${u.maxHp} 攻 ${u.atk} (${u.x + 1},${u.y + 1})</div>`;
        })
        .join("")}`;
  }

  viewResult() {
    const reason =
      this.state.winReason === "king" ? "敵キングの撃破" : "敵本陣の制圧";
    return `
      <section class="screen title-hero">
        <h1>${PLAYER_LABEL[this.state.winner]}の勝利</h1>
        <p class="muted">${reason}</p>
        <div class="mode-row">
          <button class="primary" data-act="to-title">タイトルへ戻る</button>
        </div>
      </section>`;
  }

  boardHtml(kind) {
    const selected = this.state.getUnit(this.ui.selectedId);
    const moveSet = new Set();
    const atkSet = new Set();
    if (kind === "battle" && selected && selected.owner === this.state.turn) {
      const dest = this.ui.dest ?? { x: selected.x, y: selected.y };
      for (const c of getMoveCells(this.state, selected)) {
        moveSet.add(`${c.x},${c.y}`);
      }
      moveSet.add(`${selected.x},${selected.y}`);
      const ghost = { ...selected, x: dest.x, y: dest.y };
      for (const t of this.state.aliveUnits(opponentOf(selected.owner))) {
        if (canAttackTarget(ghost, t.x, t.y)) atkSet.add(`${t.x},${t.y}`);
      }
    }

    let html = '<div class="board">';
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        const classes = ["cell", (x + y) % 2 === 0 ? "a" : "b"];
        if (
          (THRONE.p1.x === x && THRONE.p1.y === y) ||
          (THRONE.p2.x === x && THRONE.p2.y === y)
        ) {
          classes.push("throne");
        }
        if (kind === "deploy" && isOwnDeployCell(this.state.deployingPlayer, x, y)) {
          classes.push("deploy-ok");
        }
        if (this.ui.dest && this.ui.dest.x === x && this.ui.dest.y === y) {
          classes.push("selected");
        }
        if (moveSet.has(`${x},${y}`)) classes.push("move");
        if (atkSet.has(`${x},${y}`)) classes.push("attack");
        const unit = this.state.getUnitAt(x, y);
        if (unit && this.ui.selectedId === unit.id) classes.push("selected");
        const piece = unit ? this.pieceHtml(unit) : "";
        html += `<div class="${classes.join(" ")}" data-act="cell" data-x="${x}" data-y="${y}"><span class="coord">${x + 1},${y + 1}</span>${piece}</div>`;
      }
    }
    html += "</div>";
    return html;
  }

  pieceHtml(unit) {
    const def = getUnitDef(unit.type);
    const promo = unit.promoted ? "promoted" : "";
    return `<div class="piece ${unit.owner} ${promo}">${def.symbol}<span class="hp">${unit.hp}</span></div>`;
  }

  bind() {
    this.root.querySelectorAll("[data-act]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.onAction(el.dataset.act, el.dataset, el);
      });
    });
  }

  onAction(act, data) {
    if (this.ui.thinking) return;
    switch (act) {
      case "mode-hotseat":
        this.state.resetForMatch(MODE.HOTSEAT);
        this.setLog("先手の編成を行ってください。");
        break;
      case "mode-cpu":
        this.state.resetForMatch(MODE.CPU);
        this.setLog("先手の編成を行ってください。CPUは後手です。");
        break;
      case "to-title":
        this.state = new GameState();
        this.ui = { selectedId: null, dest: null, log: "モードを選んでください。", thinking: false };
        break;
      case "draft-add": {
        const p = this.state.draftingPlayer;
        const def = getUnitDef(data.type);
        const roster = this.state.rosters[p];
        if (def.isKing && kingCount(roster) >= 1) {
          this.setLog("キングタグの駒は1体だけです。");
          break;
        }
        if (teamCost(roster) + def.cost > COST_LIMIT) {
          this.setLog("コスト上限を超えます。");
          break;
        }
        this.state.addDraftUnit(p, data.type);
        break;
      }
      case "draft-remove":
        this.state.removeDraftUnit(this.state.draftingPlayer, data.id);
        break;
      case "draft-clear":
        this.state.rosters[this.state.draftingPlayer] = [];
        break;
      case "draft-recommend": {
        const p = this.state.draftingPlayer;
        this.state.setRoster(p, recommendedRoster(p));
        break;
      }
      case "draft-confirm":
        this.confirmDraft();
        break;
      case "pick-unit":
        this.ui.selectedId = data.id;
        this.setLog("自陣3段の空きマスをクリックして配置してください。");
        break;
      case "unplace":
        this.state.unplaceUnit(data.id);
        this.ui.selectedId = data.id;
        break;
      case "deploy-confirm":
        this.confirmDeploy();
        break;
      case "cell":
        this.onCell(Number(data.x), Number(data.y));
        break;
      case "wait":
        this.confirmWait();
        break;
      case "deselect":
        this.ui.selectedId = null;
        this.ui.dest = null;
        break;
      default:
        break;
    }
    this.render();
    this.maybeCpuTurn();
  }

  confirmDraft() {
    const p = this.state.draftingPlayer;
    const roster = this.state.rosters[p];
    if (!isValidRoster(roster, COST_LIMIT)) {
      this.setLog("編成が不正です。王を1体だけ入れ、コスト上限以内にしてください。");
      return;
    }
    if (this.state.mode === MODE.CPU) {
      this.state.setRoster(PLAYER.P2, createCpuRoster());
      this.state.phase = PHASE.DEPLOY;
      this.state.deployingPlayer = PLAYER.P1;
      this.ui.selectedId = null;
      this.setLog("先手の初期配置です。駒を選んで自陣に置いてください。");
      return;
    }
    if (p === PLAYER.P1) {
      this.state.draftingPlayer = PLAYER.P2;
      this.setLog("後手の編成を行ってください。");
      return;
    }
    this.state.phase = PHASE.DEPLOY;
    this.state.deployingPlayer = PLAYER.P1;
    this.ui.selectedId = null;
    this.setLog("先手の初期配置です。");
  }

  confirmDeploy() {
    const p = this.state.deployingPlayer;
    const roster = this.state.rosters[p];
    if (roster.some((u) => u.x == null)) {
      this.setLog("すべての駒を自陣に配置してください。");
      return;
    }
    if (this.state.mode === MODE.CPU) {
      deployCpu(this.state);
      this.state.startBattle();
      this.ui.selectedId = null;
      this.ui.dest = null;
      this.setLog("対戦開始。先手の手番です。");
      return;
    }
    if (p === PLAYER.P1) {
      this.state.deployingPlayer = PLAYER.P2;
      this.ui.selectedId = null;
      this.setLog("後手の初期配置です。");
      return;
    }
    this.state.startBattle();
    this.ui.selectedId = null;
    this.ui.dest = null;
    this.setLog("対戦開始。先手の手番です。");
  }

  onCell(x, y) {
    if (this.state.phase === PHASE.DEPLOY) {
      const p = this.state.deployingPlayer;
      if (!isOwnDeployCell(p, x, y)) {
        this.setLog("自陣3段以外には置けません。");
        return;
      }
      const occupant = this.state.getUnitAt(x, y);
      if (occupant && occupant.owner === p) {
        this.state.unplaceUnit(occupant.id);
        this.ui.selectedId = occupant.id;
        this.setLog("駒を持ち上げました。置き直してください。");
        return;
      }
      if (!this.ui.selectedId) {
        this.setLog("先に未配置の駒を選んでください。");
        return;
      }
      const unit = this.state.rosters[p].find((u) => u.id === this.ui.selectedId);
      if (!unit) return;
      if (!this.state.placeUnit(unit, x, y)) {
        this.setLog("そのマスは埋まっています。");
        return;
      }
      const next = this.state.rosters[p].find((u) => u.x == null);
      this.ui.selectedId = next ? next.id : null;
      this.setLog("配置しました。");
      return;
    }

    if (this.state.phase !== PHASE.BATTLE || this.state.winner) return;
    if (this.state.mode === MODE.CPU && this.state.turn === PLAYER.P2) return;

    const clicked = this.state.getUnitAt(x, y);
    const selected = this.state.getUnit(this.ui.selectedId);

    if (selected && this.ui.dest && clicked && clicked.owner !== selected.owner) {
      const ghost = { ...selected, x: this.ui.dest.x, y: this.ui.dest.y };
      if (canAttackTarget(ghost, clicked.x, clicked.y)) {
        this.commitAction({
          pieceId: selected.id,
          fromX: selected.x,
          fromY: selected.y,
          toX: this.ui.dest.x,
          toY: this.ui.dest.y,
          targetId: clicked.id,
        });
        return;
      }
    }

    if (clicked && clicked.owner === this.state.turn) {
      this.ui.selectedId = clicked.id;
      this.ui.dest = { x: clicked.x, y: clicked.y };
      this.setLog(`${getDisplayName(clicked)} を選択。移動先または攻撃対象を指定してください。`);
      return;
    }

    if (selected && selected.owner === this.state.turn) {
      const stay = selected.x === x && selected.y === y;
      const movable = getMoveCells(this.state, selected).some((c) => c.x === x && c.y === y);
      if (stay || movable) {
        this.ui.dest = { x, y };
        const ghost = { ...selected, x, y };
        const attacks = this.state
          .aliveUnits(opponentOf(selected.owner))
          .filter((t) => canAttackTarget(ghost, t.x, t.y));
        if (attacks.length === 0) {
          if (stay) {
            this.setLog("待機のみはできません。移動するか、射程内の敵を攻撃してください。");
            return;
          }
          this.commitAction({
            pieceId: selected.id,
            fromX: selected.x,
            fromY: selected.y,
            toX: x,
            toY: y,
            targetId: null,
          });
          return;
        }
        this.setLog("攻撃する敵をクリックするか、「このマスで待機」を押してください。");
        return;
      }
    }

    this.ui.selectedId = null;
    this.ui.dest = null;
  }

  confirmWait() {
    const selected = this.state.getUnit(this.ui.selectedId);
    if (!selected || !this.ui.dest) return;
    this.commitAction({
      pieceId: selected.id,
      fromX: selected.x,
      fromY: selected.y,
      toX: this.ui.dest.x,
      toY: this.ui.dest.y,
      targetId: null,
    });
  }

  commitAction(action) {
    const unit = this.state.getUnit(action.pieceId);
    const name = unit ? getDisplayName(unit) : "駒";
    const result = applyAction(this.state, action);
    this.ui.selectedId = null;
    this.ui.dest = null;
    if (!result.ok) {
      this.setLog("その手は指せません。");
      return;
    }
    const bits = [];
    if (result.events.includes("moved")) bits.push("移動");
    if (result.events.includes("attack")) bits.push("攻撃");
    if (result.events.includes("kill")) bits.push("撃破");
    if (result.events.includes("promote")) bits.push("成り");
    this.setLog(`${name}: ${bits.join(" / ") || "待機"}`);
  }

  maybeCpuTurn() {
    if (this.state.phase !== PHASE.BATTLE) return;
    if (this.state.winner) return;
    if (this.state.mode !== MODE.CPU) return;
    if (this.state.turn !== PLAYER.P2) return;
    if (this.ui.thinking) return;
    this.ui.thinking = true;
    this.render();
    window.setTimeout(() => {
      const action = chooseCpuAction(this.state, 2);
      this.ui.thinking = false;
      if (action) this.commitAction(action);
      else this.setLog("CPUは指せる手がありません。");
      this.render();
      this.maybeCpuTurn();
    }, 40);
  }
}
