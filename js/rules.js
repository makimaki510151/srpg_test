import {
  BOARD_SIZE,
  FORWARD,
  UNIT_TYPE,
  inBounds,
  isEnemyCampCell,
  isEnemyThrone,
  opponentOf,
} from "./constants.js";
import { getAttack, getUnitDef, promoteUnit } from "./units.js";

const ORTHO = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]);

const DIAG = Object.freeze([
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]);

const ALL8 = Object.freeze([...ORTHO, ...DIAG]);

function blockedAt(state, x, y) {
  return Boolean(state.getUnitAt(x, y));
}

function addIfEmpty(state, cells, x, y) {
  if (!inBounds(x, y)) return;
  if (!blockedAt(state, x, y)) cells.push({ x, y });
}

function collectOffsets(state, ox, oy, deltas, maxStep) {
  const cells = [];
  for (const [dx, dy] of deltas) {
    for (let step = 1; step <= maxStep; step++) {
      const x = ox + dx * step;
      const y = oy + dy * step;
      if (!inBounds(x, y)) break;
      if (blockedAt(state, x, y)) break;
      cells.push({ x, y });
    }
  }
  return cells;
}

export function getMoveCells(state, unit) {
  if (unit.x == null || unit.hp <= 0) return [];
  const { x, y, type, owner, promoted } = unit;
  const fy = FORWARD[owner];
  const cells = [];

  if (type === UNIT_TYPE.KING) {
    for (const [dx, dy] of ALL8) addIfEmpty(state, cells, x + dx, y + dy);
    return cells;
  }

  if (type === UNIT_TYPE.KNIGHT) {
    if (!promoted) {
      addIfEmpty(state, cells, x, y + fy);
      addIfEmpty(state, cells, x - 1, y + fy);
      addIfEmpty(state, cells, x + 1, y + fy);
    } else {
      for (const [dx, dy] of ALL8) addIfEmpty(state, cells, x + dx, y + dy);
      const midY = y + fy;
      const destY = y + fy * 2;
      if (inBounds(x, destY) && !blockedAt(state, x, midY)) {
        addIfEmpty(state, cells, x, destY);
      }
    }
    return uniqueCells(cells);
  }

  if (type === UNIT_TYPE.ARCHER) {
    if (!promoted) return collectOffsets(state, x, y, ORTHO, 1);
    return collectOffsets(state, x, y, ALL8, 1);
  }

  if (type === UNIT_TYPE.MAGE) {
    return collectOffsets(state, x, y, DIAG, promoted ? 2 : 1);
  }

  if (type === UNIT_TYPE.GUARDIAN) {
    if (!promoted) return collectOffsets(state, x, y, ORTHO, 1);
    for (const [dx, dy] of ORTHO) addIfEmpty(state, cells, x + dx, y + dy);
    addIfEmpty(state, cells, x - 1, y + fy);
    addIfEmpty(state, cells, x + 1, y + fy);
    return uniqueCells(cells);
  }

  return cells;
}

function uniqueCells(cells) {
  const seen = new Set();
  const out = [];
  for (const c of cells) {
    const k = `${c.x},${c.y}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/**
 * 攻撃は飛び道具以外も「射程マスに敵がいれば可」。障害物はアーチャーのみ無視。
 */
export function canAttackTarget(unit, tx, ty) {
  if (unit.x == null) return false;
  const { x, y, type, promoted } = unit;
  if (x === tx && y === ty) return false;

  if (type === UNIT_TYPE.KING) {
    return chebyshev(x, y, tx, ty) === 1;
  }

  if (type === UNIT_TYPE.KNIGHT || type === UNIT_TYPE.GUARDIAN) {
    return chebyshev(x, y, tx, ty) === 1;
  }

  if (type === UNIT_TYPE.ARCHER) {
    const dx = tx - x;
    const dy = ty - y;
    if (dx !== 0 && dy !== 0) return false;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (!promoted) return dist === 2;
    return dist === 2 || dist === 3;
  }

  if (type === UNIT_TYPE.MAGE) {
    const dist = chebyshev(x, y, tx, ty);
    return promoted ? dist >= 1 && dist <= 2 : dist === 1;
  }

  return false;
}

export function getAttackTargets(state, unit) {
  if (unit.x == null || unit.hp <= 0) return [];
  const enemy = opponentOf(unit.owner);
  return state.aliveUnits(enemy).filter((t) => canAttackTarget(unit, t.x, t.y));
}

export function shouldPromoteAfterAction(unit, fromX, fromY, toX, toY) {
  const def = getUnitDef(unit.type);
  if (!def.canPromote || unit.promoted) return false;
  const endedInCamp = isEnemyCampCell(unit.owner, toX, toY);
  const enteredCamp =
    !isEnemyCampCell(unit.owner, fromX, fromY) &&
    isEnemyCampCell(unit.owner, toX, toY);
  return enteredCamp || endedInCamp;
}

/**
 * 1手番 = 自駒1体の行動（待機 / 移動のみ / 攻撃のみ / 移動+攻撃）。
 */
export function getLegalActions(state, player = state.turn) {
  const actions = [];
  if (state.winner || state.phase !== "battle") return actions;

  for (const unit of state.aliveUnits(player)) {
    const origins = [{ x: unit.x, y: unit.y, moved: false }];
    for (const dest of getMoveCells(state, unit)) {
      origins.push({ x: dest.x, y: dest.y, moved: true });
    }

    for (const pos of origins) {
      const ghost = { ...unit, x: pos.x, y: pos.y };
      const attacks = getAttackTargetsFromGhost(state, unit, ghost);
      if (pos.moved) {
        actions.push({
          pieceId: unit.id,
          fromX: unit.x,
          fromY: unit.y,
          toX: pos.x,
          toY: pos.y,
          targetId: null,
        });
      }
      for (const target of attacks) {
        actions.push({
          pieceId: unit.id,
          fromX: unit.x,
          fromY: unit.y,
          toX: pos.x,
          toY: pos.y,
          targetId: target.id,
        });
      }
    }
  }
  return actions;
}

function getAttackTargetsFromGhost(state, realUnit, ghost) {
  const enemy = opponentOf(realUnit.owner);
  return state.aliveUnits(enemy).filter((t) => {
    if (t.x === ghost.x && t.y === ghost.y) return false;
    return canAttackTarget(ghost, t.x, t.y);
  });
}

export function applyAction(state, action) {
  const unit = state.getUnit(action.pieceId);
  if (!unit || unit.owner !== state.turn || unit.hp <= 0) {
    return { ok: false, events: ["invalid"] };
  }

  const fromX = unit.x;
  const fromY = unit.y;
  const events = [];

  if (action.toX !== fromX || action.toY !== fromY) {
    const legal = getMoveCells(state, unit).some(
      (c) => c.x === action.toX && c.y === action.toY,
    );
    if (!legal) return { ok: false, events: ["illegal-move"] };
    state.moveUnit(unit, action.toX, action.toY);
    events.push("moved");
  } else if (!action.targetId) {
    return { ok: false, events: ["noop"] };
  }

  if (action.targetId) {
    const target = state.getUnit(action.targetId);
    if (!target || target.hp <= 0 || target.owner === unit.owner) {
      return { ok: false, events: ["illegal-attack"] };
    }
    if (!canAttackTarget(unit, target.x, target.y)) {
      return { ok: false, events: ["out-of-range"] };
    }
    const dmg = getAttack(unit);
    target.hp -= dmg;
    events.push("attack");
    if (target.hp <= 0) {
      const killedKing = target.type === UNIT_TYPE.KING;
      state.removeFromBoard(target);
      events.push("kill");
      if (killedKing) {
        state.setWinner(unit.owner, "king");
        return { ok: true, events };
      }
    }
  }

  if (shouldPromoteAfterAction(unit, fromX, fromY, unit.x, unit.y)) {
    if (promoteUnit(unit)) events.push("promote");
  }

  if (isEnemyThrone(unit.owner, unit.x, unit.y)) {
    state.setWinner(unit.owner, "throne");
    return { ok: true, events };
  }

  if (!state.winner) state.passTurn();
  return { ok: true, events };
}

export function evaluateWinner(state) {
  return { winner: state.winner, reason: state.winReason };
}

export { BOARD_SIZE };
