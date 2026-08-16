/** 盤は 9x9。内部座標は 0-indexed。表示は 1-indexed の (x+1, y+1)。 */
export const BOARD_SIZE = 9;
export const COST_LIMIT = 20;
export const DEPLOY_DEPTH = 3;

export const PLAYER = Object.freeze({
  P1: "p1",
  P2: "p2",
});

export const MODE = Object.freeze({
  HOTSEAT: "hotseat",
  CPU: "cpu",
});

export const PHASE = Object.freeze({
  TITLE: "title",
  DRAFT: "draft",
  DEPLOY: "deploy",
  BATTLE: "battle",
  RESULT: "result",
});

export const UNIT_TYPE = Object.freeze({
  KING: "king",
  KNIGHT: "knight",
  ARCHER: "archer",
  MAGE: "mage",
  GUARDIAN: "guardian",
});

/** 先手(p1)は画面下（y=6..8）、後手(p2)は画面上（y=0..2）。 */
export const THRONE = Object.freeze({
  [PLAYER.P1]: Object.freeze({ x: 4, y: 8 }),
  [PLAYER.P2]: Object.freeze({ x: 4, y: 0 }),
});

export const FORWARD = Object.freeze({
  [PLAYER.P1]: -1,
  [PLAYER.P2]: 1,
});

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < BOARD_SIZE && y < BOARD_SIZE;
}

export function posKey(x, y) {
  return `${x},${y}`;
}

export function opponentOf(player) {
  return player === PLAYER.P1 ? PLAYER.P2 : PLAYER.P1;
}

export function ownDeployRows(player) {
  return player === PLAYER.P1 ? [6, 7, 8] : [0, 1, 2];
}

export function enemyCampRows(player) {
  return player === PLAYER.P1 ? [0, 1, 2] : [6, 7, 8];
}

export function isOwnDeployCell(player, x, y) {
  return inBounds(x, y) && ownDeployRows(player).includes(y);
}

export function isEnemyCampCell(player, x, y) {
  return inBounds(x, y) && enemyCampRows(player).includes(y);
}

export function isEnemyThrone(player, x, y) {
  const t = THRONE[opponentOf(player)];
  return x === t.x && y === t.y;
}
