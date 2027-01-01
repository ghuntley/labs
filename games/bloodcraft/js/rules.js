import { CLASSES, ITEMS, MOBS, QUESTS, T, clamp, dist, maxHp, xpFor } from './tuning.js';

export const MOB_COUNT = MOBS.length;
export const HUB_HP = MOBS.map(m => m.hp);

export function freshHero(cls = 0) {
  const level = 1;
  const hp = maxHp(level);
  return {
    cls, lv: level, xp: 0, gold: 8, essence: 0, hp, mhp: hp,
    x: 0, z: 0, yaw: 0, vx: 0, vz: 0,
    gcd: 0, cds: [0, 0, 0, 0], queued: null, queuedAt: 0,
    target: -1, auto: false, dead: 0, invuln: 0,
    quest: 0, qn: 0, kills: 0, harvests: 0, boss: 0,
    gear: [0, 0], infuse: 0, pact: 0, grp: 0, swing: 0,
  };
}

export function powerOf(hero) {
  const gear = hero.gear.reduce((n, id) => n + (ITEMS[id]?.power ?? 0), 0);
  return 1 + gear * 0.04 + (hero.infuse ? T.infusePower : 0) + (hero.lv - 1) * 0.06;
}

export function canPay(hero, ab) {
  if (hero.dead || hero.gcd > 0 || hero.cds[ab.id] > 0) return false;
  if (ab.essence && hero.essence < ab.essence) return false;
  if (ab.hp && hero.hp <= Math.ceil(hero.mhp * T.bloodPriceHpFrac) + 1) return false;
  return true;
}

export function pay(hero, ab) {
  hero.gcd = T.gcdSec;
  hero.cds[ab.id] = ab.cd;
  if (ab.essence) hero.essence -= ab.essence;
  if (ab.hp) hero.hp = Math.max(1, hero.hp - Math.ceil(hero.mhp * T.bloodPriceHpFrac));
}

export function abilityOf(hero, slot) {
  return CLASSES[hero.cls].abilities[slot];
}

export function applyXp(hero, amount) {
  hero.xp += amount;
  let up = 0;
  while (hero.lv < T.levelCap && hero.xp >= xpFor(hero.lv + 1)) {
    hero.lv++;
    up++;
    hero.mhp = maxHp(hero.lv);
    hero.hp = hero.mhp;
  }
  return up;
}

export function questAdvance(hero, kind, n = 1) {
  const q = QUESTS[hero.quest];
  if (!q || q.kind !== kind) return false;
  hero.qn = Math.min(q.need, hero.qn + n);
  return hero.qn >= q.need;
}

export function turnIn(hero) {
  const q = QUESTS[hero.quest];
  if (!q || hero.qn < q.need) return null;
  const gold = 10 + hero.quest * 8;
  const xp = 28 + hero.quest * 18;
  hero.gold += gold;
  applyXp(hero, xp);
  hero.quest = Math.min(QUESTS.length, hero.quest + 1);
  hero.qn = 0;
  return { gold, xp, done: hero.quest >= QUESTS.length };
}

export function rollLoot(kind, rng = Math.random) {
  const table = {
    wolf: [1, 7, 5],
    bog: [2, 7, 5],
    golem: [3, 4, 5],
    guard: [2, 4, 5],
    boss: [6, 4, 3],
  }[kind] ?? [1];
  const pick = table[Math.floor(rng() * table.length)];
  return ITEMS[pick];
}

export function inRange(hero, mob, range) {
  return dist(hero, mob) <= range + (mob.r ?? 0.6);
}

export function tickCooldowns(hero, dt) {
  hero.gcd = Math.max(0, hero.gcd - dt);
  hero.invuln = Math.max(0, hero.invuln - dt);
  hero.pact = Math.max(0, hero.pact - dt);
  hero.swing = Math.max(0, hero.swing - dt);
  for (let i = 0; i < hero.cds.length; i++) hero.cds[i] = Math.max(0, hero.cds[i] - dt);
}

export function validSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = ['cls', 'lv', 'xp', 'gold', 'essence', 'hp', 'quest', 'qn', 'kills', 'harvests', 'boss', 'gear', 'infuse', 'x', 'z'];
  if (Object.keys(d).length !== keys.length || keys.some(k => !Object.hasOwn(d, k))) return false;
  const ints = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  return ints(d.cls, 0, 3) && ints(d.lv, 1, T.levelCap) && ints(d.xp, 0, 20_000) &&
    ints(d.gold, 0, 50_000) && ints(d.essence, 0, T.essenceMax) && ints(d.hp, 1, maxHp(T.levelCap)) &&
    ints(d.quest, 0, QUESTS.length) && ints(d.qn, 0, 12) && ints(d.kills, 0, 100_000) &&
    ints(d.harvests, 0, 100_000) && ints(d.boss, 0, 999) && ints(d.infuse, 0, 1) &&
    ints(d.x, -8000, 8000) && ints(d.z, -8000, 8000) &&
    Array.isArray(d.gear) && d.gear.length === 2 && d.gear.every(id => ints(id, 0, ITEMS.length - 1));
}

export function packSave(hero) {
  return {
    cls: hero.cls, lv: hero.lv, xp: hero.xp, gold: hero.gold, essence: hero.essence,
    hp: Math.max(1, Math.round(hero.hp)), quest: hero.quest, qn: hero.qn, kills: hero.kills,
    harvests: hero.harvests, boss: hero.boss, gear: [...hero.gear], infuse: hero.infuse,
    x: Math.round(hero.x * 100), z: Math.round(hero.z * 100),
  };
}

export function applySave(hero, d) {
  if (!validSave(d)) return hero;
  Object.assign(hero, {
    cls: d.cls, lv: d.lv, xp: d.xp, gold: d.gold, essence: d.essence, hp: d.hp,
    mhp: maxHp(d.lv), quest: d.quest, qn: d.qn, kills: d.kills, harvests: d.harvests,
    boss: d.boss, gear: [...d.gear], infuse: d.infuse, x: d.x / 100, z: d.z / 100,
  });
  return hero;
}

export function posePacket(hero, hit) {
  return {
    x: clamp(Math.round(hero.x * 100), -8000, 8000),
    z: clamp(Math.round(hero.z * 100), -8000, 8000),
    yaw: clamp(Math.round(hero.yaw * 1000), -3142, 3142),
    cls: hero.cls, lv: hero.lv,
    hp: clamp(Math.round(hero.hp), 0, 400),
    mhp: clamp(Math.round(hero.mhp), 50, 400),
    tgt: hero.target < 0 ? 0 : hero.target + 1,
    act: hero.auto ? 1 : 0,
    grp: hero.grp, pact: hero.pact > 0 ? 1 : 0,
    hitN: hit.n, hitId: hit.id, hitDmg: hit.dmg,
  };
}

export { dist, clamp, maxHp };
