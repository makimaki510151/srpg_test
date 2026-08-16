import { COST_LIMIT, MODE, PLAYER, THRONE, UNIT_TYPE, opponentOf } from "./constants.js";
import { createUnit, getUnitDef, isValidRoster } from "./units.js";
import { applyAction, getLegalActions } from "./rules.js";

const INF = 1000000;

/** 後手CPUの決定論的編成（コスト19、王1）。 */
export function createCpuRoster() {
  const owner = PLAYER.P2;
  return [
    createUnit(UNIT_TYPE.KING, owner),
    createUnit(UNIT_TYPE.MAGE, owner),
    createUnit(UNIT_TYPE.GUARDIAN, owner),
    createUnit(UNIT_TYPE.ARCHER, owner),
    createUnit(UNIT_TYPE.KNIGHT, owner),
    createUnit(UNIT_TYPE.KNIGHT, owner),
  ];
}

export function recommendedRoster(owner) {
  return [
    createUnit(UNIT_TYPE.KING, owner),
    createUnit(UNIT_TYPE.MAGE, owner),
    createUnit(UNIT_TYPE.GUARDIAN, owner),
    createUnit(UNIT_TYPE.ARCHER, owner),
    createUnit(UNIT_TYPE.KNIGHT, owner),
    createUnit(UNIT_TYPE.KNIGHT, owner),
  ];
}

/**
 * 後手の固定陣形（自陣3段）。評価値基準ではなく決定論的配置。
 */
export function getCpuFormation(roster) {
  const slots = [
    { type: UNIT_TYPE.KING, x: 4, y: 0 },
    { type: UNIT_TYPE.GUARDIAN, x: 4, y: 1 },
    { type: UNIT_TYPE.MAGE, x: 2, y: 1 },
    { type: UNIT_TYPE.ARCHER, x: 6, y: 1 },
    { type: UNIT_TYPE.KNIGHT, x: 3, y: 2 },
    { type: UNIT_TYPE.KNIGHT, x: 5, y: 2 },
  ];
  const unused = roster.map((u) => u);
  const plan = [];
  for (const slot of slots) {
    const idx = unused.findIndex((u) => u.type === slot.type);
    if (idx < 0) continue;
    const unit = unused.splice(idx, 1)[0];
    plan.push({ unit, x: slot.x, y: slot.y });
  }
  const extras = [
    [1, 2],
    [7, 2],
    [0, 2],
    [8, 2],
    [2, 2],
    [6, 2],
    [3, 1],
    [5, 1],
    [1, 1],
    [7, 1],
    [3, 0],
    [5, 0],
    [2, 0],
    [6, 0],
    [1, 0],
    [7, 0],
    [0, 1],
    [8, 1],
    [0, 0],
    [8, 0],
  ];
  let ei = 0;
  for (const unit of unused) {
    const pos = extras[ei++];
    if (!pos) break;
    plan.push({ unit, x: pos[0], y: pos[1] });
  }
  return plan;
}

export function deployCpu(state) {
  const roster = state.rosters[PLAYER.P2];
  if (!isValidRoster(roster, COST_LIMIT)) {
    state.setRoster(PLAYER.P2, createCpuRoster());
  }
  for (const { unit, x, y } of getCpuFormation(state.rosters[PLAYER.P2])) {
    state.placeUnit(unit, x, y);
  }
}

function searchActions(state) {
  const all = getLegalActions(state);
  const useful = all.filter(
    (a) => a.targetId || a.toX !== a.fromX || a.toY !== a.fromY,
  );
  return useful.length ? useful : all;
}

function orderActions(state, actions) {
  const enemyThrone = THRONE[opponentOf(state.turn)];
  return actions
    .map((a) => {
      let score = 0;
      if (a.targetId) {
        const t = state.getUnit(a.targetId);
        score += 500;
        if (t?.type === UNIT_TYPE.KING) score += 4000;
        score += (t?.atk ?? 0) * 10 + (t?.hp ?? 0);
      }
      const dist =
        Math.abs(a.toX - enemyThrone.x) + Math.abs(a.toY - enemyThrone.y);
      score += 40 - dist * 3;
      if (a.toX === enemyThrone.x && a.toY === enemyThrone.y) score += 8000;
      return { a, score };
    })
    .sort((p, q) => q.score - p.score)
    .map((p) => p.a);
}

function evaluate(state, rootPlayer) {
  if (state.winner) {
    return state.winner === rootPlayer ? INF - state.turnCount : -INF + state.turnCount;
  }
  let score = 0;
  const enemy = opponentOf(rootPlayer);
  const myThrone = THRONE[rootPlayer];
  const theirThrone = THRONE[enemy];

  for (const u of Object.values(state.units)) {
    const def = getUnitDef(u.type);
    const sign = u.owner === rootPlayer ? 1 : -1;
    const weight = def.isKing ? 220 : 18 + def.cost * 6;
    score += sign * (u.hp * weight + getUnitDef(u.type).base.atk * 8);
    if (u.promoted) score += sign * 25;
    const goal = u.owner === rootPlayer ? theirThrone : myThrone;
    const dist = Math.abs(u.x - goal.x) + Math.abs(u.y - goal.y);
    if (def.isKing) {
      score += sign * (12 - dist);
    } else {
      score += sign * (18 - dist) * 2;
    }
  }

  const myKing = state.kingOf(rootPlayer);
  const theirKing = state.kingOf(enemy);
  if (myKing) score += myKing.hp * 40;
  if (theirKing) score -= theirKing.hp * 40;
  return score;
}

function alphabeta(state, depth, alpha, beta, rootPlayer) {
  if (state.winner || depth === 0) {
    return { score: evaluate(state, rootPlayer), action: null };
  }
  const actions = orderActions(state, searchActions(state));
  if (actions.length === 0) {
    return { score: evaluate(state, rootPlayer), action: null };
  }

  const maximizing = state.turn === rootPlayer;
  let bestAction = actions[0];

  if (maximizing) {
    let best = -INF * 2;
    for (const action of actions) {
      const next = state.clone();
      applyAction(next, action);
      const { score } = alphabeta(next, depth - 1, alpha, beta, rootPlayer);
      if (score > best) {
        best = score;
        bestAction = action;
      }
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return { score: best, action: bestAction };
  }

  let best = INF * 2;
  for (const action of actions) {
    const next = state.clone();
    applyAction(next, action);
    const { score } = alphabeta(next, depth - 1, alpha, beta, rootPlayer);
    if (score < best) {
      best = score;
      bestAction = action;
    }
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return { score: best, action: bestAction };
}

export function chooseCpuAction(state, depth = 2) {
  const unitCount = Object.keys(state.units).length;
  const d = unitCount <= 5 ? 3 : depth;
  const { action } = alphabeta(state, d, -INF * 2, INF * 2, state.turn);
  return action;
}

export { COST_LIMIT, MODE };
