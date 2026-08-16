import { UNIT_TYPE } from "./constants.js";

/**
 * 駒定義。移動・射程は rules.js が owner / promoted を見て解釈する。
 */
export const UNIT_CATALOG = Object.freeze({
  [UNIT_TYPE.KING]: Object.freeze({
    type: UNIT_TYPE.KING,
    name: "王",
    promotedName: "王",
    symbol: "王",
    cost: 0,
    isKing: true,
    canPromote: false,
    base: Object.freeze({ hp: 12, atk: 3 }),
    promoted: null,
  }),
  [UNIT_TYPE.KNIGHT]: Object.freeze({
    type: UNIT_TYPE.KNIGHT,
    name: "ナイト",
    promotedName: "ハイナイト",
    symbol: "騎",
    cost: 3,
    isKing: false,
    canPromote: true,
    base: Object.freeze({ hp: 6, atk: 2 }),
    promoted: Object.freeze({ hp: 8, atk: 3 }),
  }),
  [UNIT_TYPE.ARCHER]: Object.freeze({
    type: UNIT_TYPE.ARCHER,
    name: "アーチャー",
    promotedName: "グランドアーチャー",
    symbol: "弓",
    cost: 4,
    isKing: false,
    canPromote: true,
    base: Object.freeze({ hp: 4, atk: 2 }),
    promoted: Object.freeze({ hp: 6, atk: 3 }),
  }),
  [UNIT_TYPE.MAGE]: Object.freeze({
    type: UNIT_TYPE.MAGE,
    name: "メイジ",
    promotedName: "ハイメイジ",
    symbol: "魔",
    cost: 5,
    isKing: false,
    canPromote: true,
    base: Object.freeze({ hp: 4, atk: 3 }),
    promoted: Object.freeze({ hp: 6, atk: 4 }),
  }),
  [UNIT_TYPE.GUARDIAN]: Object.freeze({
    type: UNIT_TYPE.GUARDIAN,
    name: "ガーディアン",
    promotedName: "マスターガーディアン",
    symbol: "盾",
    cost: 4,
    isKing: false,
    canPromote: true,
    base: Object.freeze({ hp: 10, atk: 1 }),
    promoted: Object.freeze({ hp: 12, atk: 2 }),
  }),
});

export const DRAFTABLE_TYPES = Object.freeze([
  UNIT_TYPE.KING,
  UNIT_TYPE.KNIGHT,
  UNIT_TYPE.ARCHER,
  UNIT_TYPE.MAGE,
  UNIT_TYPE.GUARDIAN,
]);

let nextUnitSeq = 1;

export function resetUnitSeq(value = 1) {
  nextUnitSeq = value;
}

export function peekUnitSeq() {
  return nextUnitSeq;
}

export function createUnit(type, owner, overrides = {}) {
  const def = UNIT_CATALOG[type];
  if (!def) throw new Error(`未知のクラス: ${type}`);
  const id = overrides.id ?? `u${nextUnitSeq++}`;
  const promoted = Boolean(overrides.promoted);
  const stats = promoted && def.promoted ? def.promoted : def.base;
  return {
    id,
    type,
    owner,
    promoted,
    hp: overrides.hp ?? stats.hp,
    maxHp: overrides.maxHp ?? stats.hp,
    atk: overrides.atk ?? stats.atk,
    x: overrides.x ?? null,
    y: overrides.y ?? null,
  };
}

export function getUnitDef(type) {
  return UNIT_CATALOG[type];
}

export function getDisplayName(unit) {
  const def = UNIT_CATALOG[unit.type];
  return unit.promoted && def.canPromote ? def.promotedName : def.name;
}

export function getAttack(unit) {
  const def = UNIT_CATALOG[unit.type];
  if (unit.promoted && def.promoted) return def.promoted.atk;
  return def.base.atk;
}

export function promoteUnit(unit) {
  const def = UNIT_CATALOG[unit.type];
  if (!def.canPromote || unit.promoted) return false;
  unit.promoted = true;
  unit.maxHp += 2;
  unit.hp += 2;
  unit.atk = def.promoted.atk;
  return true;
}

export function cloneUnit(unit) {
  return { ...unit };
}

export function teamCost(units) {
  return units.reduce((sum, u) => sum + UNIT_CATALOG[u.type].cost, 0);
}

export function kingCount(units) {
  return units.filter((u) => UNIT_CATALOG[u.type].isKing).length;
}

export function isValidRoster(units, costLimit) {
  if (kingCount(units) !== 1) return false;
  if (teamCost(units) > costLimit) return false;
  return units.length >= 1;
}
