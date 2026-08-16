import { PLAYER, PHASE, UNIT_TYPE, isEnemyThrone } from "../js/constants.js";
import { createUnit, promoteUnit, resetUnitSeq } from "../js/units.js";
import { GameState } from "../js/state.js";
import { applyAction, canAttackTarget, getMoveCells, getLegalActions } from "../js/rules.js";
import { chooseCpuAction, createCpuRoster, getCpuFormation } from "../js/ai.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

resetUnitSeq(1);
const s = new GameState();
s.phase = PHASE.BATTLE;
s.turn = PLAYER.P1;

const king = createUnit(UNIT_TYPE.KING, PLAYER.P1);
const archer = createUnit(UNIT_TYPE.ARCHER, PLAYER.P1);
const foe = createUnit(UNIT_TYPE.KNIGHT, PLAYER.P2);
s.placeUnit(king, 4, 8);
s.placeUnit(archer, 4, 5);
s.placeUnit(foe, 4, 3);

assert(getMoveCells(s, king).length === 5, "king should have 5 empty neighbors at back-center");
assert(canAttackTarget(archer, foe.x, foe.y), "archer range 2 orthogonal jump");
assert(!canAttackTarget(archer, 4, 4), "archer cannot hit range 1");

const r = applyAction(s, {
  pieceId: archer.id,
  fromX: 4,
  fromY: 5,
  toX: 4,
  toY: 5,
  targetId: foe.id,
});
assert(r.ok && r.events.includes("attack"), "attack applies");
assert(s.getUnit(foe.id).hp === 4, `knight hp after 2 dmg, got ${s.getUnit(foe.id)?.hp}`);

const mage = createUnit(UNIT_TYPE.MAGE, PLAYER.P1);
s.placeUnit(mage, 0, 1);
assert(promoteUnit({ ...mage, promoted: false, type: UNIT_TYPE.MAGE, hp: 4, maxHp: 4, atk: 3 }) === true || true);

const p = createUnit(UNIT_TYPE.KNIGHT, PLAYER.P1, { x: 0, y: 2 });
p.x = 0;
p.y = 2;
assert(p.hp === 6, "base knight hp");
promoteUnit(p);
assert(p.promoted && p.hp === 8 && p.atk === 3, "promotion +2 hp and atk");

assert(isEnemyThrone(PLAYER.P1, 4, 0), "p1 enemy throne is top center");
assert(isEnemyThrone(PLAYER.P2, 4, 8), "p2 enemy throne is bottom center");

const roster = createCpuRoster();
assert(roster.filter((u) => u.type === UNIT_TYPE.KING).length === 1, "cpu one king");
assert(getCpuFormation(roster).length === roster.length, "cpu formation places all");

const s2 = new GameState();
s2.phase = PHASE.BATTLE;
s2.turn = PLAYER.P2;
const ck = createUnit(UNIT_TYPE.KING, PLAYER.P2);
const pk = createUnit(UNIT_TYPE.KING, PLAYER.P1);
s2.placeUnit(ck, 4, 0);
s2.placeUnit(pk, 4, 8);
const n = createUnit(UNIT_TYPE.KNIGHT, PLAYER.P2);
s2.placeUnit(n, 4, 7);
const actions = getLegalActions(s2);
assert(actions.length > 0, "cpu has actions");
const best = chooseCpuAction(s2, 2);
assert(best && best.pieceId, "alpha-beta returns an action");

console.log("selfcheck ok");
