import {
  BOARD_SIZE,
  COST_LIMIT,
  MODE,
  PHASE,
  PLAYER,
  opponentOf,
} from "./constants.js";
import { cloneUnit, createUnit, resetUnitSeq } from "./units.js";

function emptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );
}

export class GameState {
  constructor() {
    this.mode = MODE.HOTSEAT;
    this.phase = PHASE.TITLE;
    this.turn = PLAYER.P1;
    this.turnCount = 1;
    this.winner = null;
    this.winReason = null;
    this.board = emptyBoard();
    this.units = {};
    this.rosters = { [PLAYER.P1]: [], [PLAYER.P2]: [] };
    this.draftingPlayer = PLAYER.P1;
    this.deployingPlayer = PLAYER.P1;
  }

  resetForMatch(mode) {
    resetUnitSeq(1);
    this.mode = mode;
    this.phase = PHASE.DRAFT;
    this.turn = PLAYER.P1;
    this.turnCount = 1;
    this.winner = null;
    this.winReason = null;
    this.board = emptyBoard();
    this.units = {};
    this.rosters = { [PLAYER.P1]: [], [PLAYER.P2]: [] };
    this.draftingPlayer = PLAYER.P1;
    this.deployingPlayer = PLAYER.P1;
  }

  clone() {
    const g = new GameState();
    g.mode = this.mode;
    g.phase = this.phase;
    g.turn = this.turn;
    g.turnCount = this.turnCount;
    g.winner = this.winner;
    g.winReason = this.winReason;
    g.board = this.board.map((row) => row.slice());
    g.units = {};
    for (const id of Object.keys(this.units)) {
      g.units[id] = cloneUnit(this.units[id]);
    }
    g.rosters = {
      [PLAYER.P1]: this.rosters[PLAYER.P1].map((u) => cloneUnit(u)),
      [PLAYER.P2]: this.rosters[PLAYER.P2].map((u) => cloneUnit(u)),
    };
    g.draftingPlayer = this.draftingPlayer;
    g.deployingPlayer = this.deployingPlayer;
    return g;
  }

  getUnit(id) {
    return this.units[id] ?? null;
  }

  getUnitAt(x, y) {
    const id = this.board[y]?.[x];
    return id ? this.units[id] ?? null : null;
  }

  aliveUnits(player) {
    return Object.values(this.units).filter(
      (u) => u.hp > 0 && (player == null || u.owner === player),
    );
  }

  kingOf(player) {
    return (
      this.aliveUnits(player).find((u) => u.type === "king") ??
      Object.values(this.units).find((u) => u.owner === player && u.type === "king") ??
      null
    );
  }

  setRoster(player, units) {
    this.rosters[player] = units.map((u) => cloneUnit(u));
  }

  addDraftUnit(player, type) {
    const unit = createUnit(type, player);
    this.rosters[player].push(unit);
    return unit;
  }

  removeDraftUnit(player, unitId) {
    this.rosters[player] = this.rosters[player].filter((u) => u.id !== unitId);
  }

  placeUnit(unit, x, y) {
    const occupant = this.getUnitAt(x, y);
    if (occupant) return false;
    if (unit.x != null && unit.y != null) {
      this.board[unit.y][unit.x] = null;
    }
    unit.x = x;
    unit.y = y;
    this.units[unit.id] = unit;
    this.board[y][x] = unit.id;
    return true;
  }

  unplaceUnit(unitId) {
    const unit = this.units[unitId];
    if (!unit) return;
    if (unit.x != null && unit.y != null) {
      this.board[unit.y][unit.x] = null;
    }
    unit.x = null;
    unit.y = null;
  }

  commitDeployedRoster(player) {
    const placed = this.rosters[player].filter((u) => u.x != null);
    for (const u of placed) {
      this.units[u.id] = u;
      this.board[u.y][u.x] = u.id;
    }
  }

  moveUnit(unit, x, y) {
    if (unit.x != null && unit.y != null) {
      this.board[unit.y][unit.x] = null;
    }
    unit.x = x;
    unit.y = y;
    this.board[y][x] = unit.id;
  }

  removeFromBoard(unit) {
    if (unit.x != null && unit.y != null) {
      this.board[unit.y][unit.x] = null;
    }
    unit.hp = 0;
    unit.x = null;
    unit.y = null;
    delete this.units[unit.id];
  }

  startBattle() {
    this.phase = PHASE.BATTLE;
    this.turn = PLAYER.P1;
    this.turnCount = 1;
  }

  passTurn() {
    this.turn = opponentOf(this.turn);
    this.turnCount += 1;
  }

  setWinner(player, reason) {
    this.winner = player;
    this.winReason = reason;
    this.phase = PHASE.RESULT;
  }
}

export { COST_LIMIT };
