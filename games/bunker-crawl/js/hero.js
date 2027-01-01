// The persistent survivor: creation, derived stats, talents, inventory, crafting, saves.
import { T, xpFor } from './tuning.js';
import { CLASSES, COMMON, NODES, NODE_IDS, SKILLS, TIER_REQ, resolveSkill } from './classes.js';
import { ATTRS, addMods } from './stats.js';
import { ORIGINS, QUIRKS, LOOK, LOOK_KEYS, NAMES, PETS, PET_TRAITS, PET_MAX, IMPLANTS, IMPLANT_COST, BREW_BASES, BREW_ADDS, CAMP, CAMP_MAX, campCost, HEAT, DIFFICULTY } from './content.js';
import { SLOTS, BASES, SETS, item, makeItem, packItem, unpackItem, upgradeCost, rerollCost, salvageValue, reforgeCost, withField, MAX_GEM } from './loot.js';
import { LORE, MAX_FLOOR } from './bestiary.js';
import { rng, clamp } from './util.js';

export const CAP = { scrip: 9_999_999, scrap: 99_999, gilt: 9_999 };

export function randomLook(R, cls = 0) {
  const L = {};
  for (const k of LOOK_KEYS) L[k] = Math.floor(R() * LOOK[k].opts.length);
  const c = CLASSES[cls].look;
  if (R() < 0.7) Object.assign(L, c);
  if (R() < 0.5) L.face = 0;
  if (R() < 0.5) L.beard = 0;
  return L;
}

export function starterKit(cls) {
  const want = { blunt: 1, flask: 11, staff: 8, guitar: 10, nailgun: 6, blade: 4 }[CLASSES[cls].weapon];
  return { weapon: [101 + cls, 1, 0, want, 0, 0, 0, 0, 0], body: [202 + cls, 1, 0, BASES.findIndex(b => b.slot === 'body'), 0, 0, 0, 0, 0] };
}

export function createHero(o = {}) {
  const cls = clamp(o.cls | 0, 0, CLASSES.length - 1), C = CLASSES[cls];
  const R = rng(o.seed ?? 7);
  const first = [C.branches[0].skills[0].id, C.branches[1].skills[0].id];
  const h = {
    v: 1, name: clamp(o.name ?? R.int(0, NAMES.length - 1), 0, NAMES.length - 1), cls, origin: o.origin ?? 0, quirks: (o.quirks || []).slice(0, 2),
    look: { ...randomLook(R, cls), ...(o.look || {}) },
    lv: 1, xp: 0, attr: { brawn: 0, hustle: 0, brains: 0, guts: 0, cheek: 0 }, bonusPts: 0,
    talents: { [first[0]]: 1, [first[1]]: 1 }, mods: {}, bar: [first[0], first[1], null, null],
    gear: Object.fromEntries(SLOTS.map(s => [s, null])), bag: [], gems: {},
    scrip: 50, scrap: 5, gilt: 0,
    pet: o.pet ?? 0, petLv: 1, petTraits: [],
    implants: [-1, -1, -1], owned: 0,
    brew: [0, 0, 0], camp: CAMP.map(() => 0),
    deep: 0, cleared: 0, diff: o.diff ?? 1, heat: 0,
    kills: 0, bosses: 0, deaths: 0, lore: 0, best: 0, runs: 0, seen: 0,
  };
  Object.assign(h.gear, starterKit(cls));
  return h;
}
export const heroName = h => NAMES[h.name] || 'Nobody';

// ---------- points ----------
export const attrTotal = h => (h.lv - 1) * T.hero.attrPerLevel;
export const attrSpent = h => ATTRS.reduce((s, a) => s + h.attr[a], 0);
export const attrFree = h => attrTotal(h) - attrSpent(h);
// Two starting ranks are free; one point per level plus one per boss first kill.
export const skillTotal = h => 2 + (h.lv - 1) * T.hero.skillPerLevel + Math.floor(h.lv / 5) + h.bonusPts;
export const skillSpent = h => Object.values(h.talents).reduce((s, n) => s + n, 0);
export const skillFree = h => skillTotal(h) - skillSpent(h);
export const branchesOf = h => [...CLASSES[h.cls].branches, COMMON];
export const branchOf = n => (n.cls < 0 ? COMMON : CLASSES[n.cls].branches[n.bi]);
export const branchNodes = b => [...b.skills, ...b.passives, b.key];
export const branchSpent = (h, b) => branchNodes(b).reduce((s, n) => s + (h.talents[n.id] || 0), 0);
export const tierReq = n => (n.cls < 0 ? [0, 0, 0, 6][n.tier] : n.kind ? [0, 3][n.tier] : TIER_REQ[n.tier]);

export function canLearn(h, id) {
  const n = NODES[id];
  if (!n || (n.cls >= 0 && n.cls !== h.cls)) return 'Not your calling';
  const r = h.talents[id] || 0;
  if (r >= n.max) return 'Mastered';
  if (skillFree(h) <= 0) return 'No points left';
  const b = branchOf(n), req = tierReq(n);
  if (req && spentBelow(h, b, n) < req) return `Needs ${req} points in ${b.name}`;
  if (n.key && n.cls >= 0 && Object.keys(h.talents).some(k => NODES[k].key && NODES[k].cls >= 0)) return 'Only one class keystone';
  return '';
}
export function learn(h, id) {
  if (canLearn(h, id)) return false;
  h.talents[id] = (h.talents[id] || 0) + 1;
  if (NODES[id].kind && !h.bar.includes(id)) { const i = h.bar.indexOf(null); if (i >= 0) h.bar[i] = id; }
  return true;
}
export function forget(h, id) {
  const r = h.talents[id] || 0; if (!r) return false;
  const n = NODES[id], b = branchOf(n);
  if (r === 1) delete h.talents[id]; else h.talents[id] = r - 1;
  // Refuse if this would orphan a deeper node.
  const bad = branchNodes(b).some(m => m !== n && h.talents[m.id] && tierReq(m) > 0 && spentBelow(h, b, m) < tierReq(m));
  if (bad) { h.talents[id] = r; return false; }
  if (!h.talents[id]) { delete h.mods[id]; h.bar = h.bar.map(s => (s === id ? null : s)); }
  else if (h.talents[id] < T.hero.modRank) delete h.mods[id];
  return true;
}
export const spentBelow = (h, b, m) => branchNodes(b).reduce((s, o) => s + (tierReq(o) < tierReq(m) ? h.talents[o.id] || 0 : 0), 0);
export function respec(h) {
  const C = CLASSES[h.cls], first = [C.branches[0].skills[0].id, C.branches[1].skills[0].id];
  h.talents = { [first[0]]: 1, [first[1]]: 1 }; h.mods = {}; h.bar = [first[0], first[1], null, null];
  for (const a of ATTRS) h.attr[a] = 0;
}
export function setMod(h, id, m) {
  if (!SKILLS[id] || (h.talents[id] || 0) < T.hero.modRank) return false;
  if (m < 0) delete h.mods[id]; else if (m < SKILLS[id].mods.length) h.mods[id] = m; else return false;
  return true;
}
export function equipSkill(h, id, slot) {
  if (!SKILLS[id] || !h.talents[id] || slot < 0 || slot >= T.hero.barSlots) return false;
  const prev = h.bar.indexOf(id);
  if (prev >= 0) h.bar[prev] = h.bar[slot];
  h.bar[slot] = id; return true;
}
export function spendAttr(h, a, n = 1) {
  if (!ATTRS.includes(a)) return false;
  if (n > 0) n = Math.min(n, attrFree(h)); else n = Math.max(n, -h.attr[a]);
  if (!n) return false; h.attr[a] += n; return true;
}

export function gainXp(h, n) {
  let ups = 0;
  if (h.lv >= T.hero.maxLevel) return 0;
  h.xp += Math.max(0, Math.round(n));
  while (h.lv < T.hero.maxLevel && h.xp >= xpFor(h.lv)) { h.xp -= xpFor(h.lv); h.lv++; ups++; }
  if (h.lv >= T.hero.maxLevel) h.xp = 0;
  return ups;
}

// Spends everything sensibly. Used by the auto-assign button and by bots.
export function autoBuild(h, focus = 0) {
  const C = CLASSES[h.cls];
  let free = attrFree(h), i = 0;
  const mix = [C.attr, C.attr, 'guts', C.attr === 'hustle' ? 'brawn' : 'hustle'];
  while (free-- > 0) h.attr[mix[i++ % 4]]++;
  const order = [focus, (focus + 1) % 3, (focus + 2) % 3].map(k => C.branches[k]);
  const want = [];
  for (const b of order) want.push(b.skills[0].id);
  want.push(order[0].skills[0].id, order[0].passives[0].id, order[0].skills[1].id, order[1].skills[0].id);
  for (let k = 0; k < 6; k++) want.push(order[0].skills[1].id, order[0].passives[k % 3].id, order[0].key.id, order[0].skills[0].id);
  for (const b of order) for (let k = 0; k < 5; k++) want.push(b.skills[0].id, b.skills[1].id, ...b.passives.map(p => p.id));
  for (let k = 0; k < 5; k++) want.push(...COMMON.passives.map(p => p.id), COMMON.key.id);
  let guard = 200;
  while (skillFree(h) > 0 && guard--) { const id = want.find(id => !canLearn(h, id)); if (!id) break; learn(h, id); }
  for (const id of h.bar) if (id && h.mods[id] === undefined && h.talents[id] >= T.hero.modRank && h.autoMods) setMod(h, id, (h.name + id.length) % 3);
}

// ---------- derived stats ----------
export function derive(h) {
  const C = CLASSES[h.cls], m = {}, powers = new Set();
  for (const a of ATTRS) m[a] = C.base[a] + h.attr[a];
  addMods(m, C.perk);
  addMods(m, ORIGINS[h.origin]?.mods);
  for (const q of h.quirks) addMods(m, QUIRKS[q]?.mods);
  for (const id in h.talents) { const n = NODES[id]; if (n && !n.kind) { addMods(m, n.per, h.talents[id]); if (n.power) powers.add(n.power); } }
  const sets = {};
  for (const s of SLOTS) {
    const c = h.gear[s]; if (!c) continue;
    const it = item(c); addMods(m, it.mods);
    if (it.power) powers.add(it.power);
    if (it.set >= 0) (sets[it.set] ||= new Set()).add(it.slot);
  }
  const setCount = {};
  for (const k in sets) {
    const n = (setCount[k] = sets[k].size), S = SETS[k];
    if (n >= 2) addMods(m, S.two);
    if (n >= 4) { addMods(m, S.fourMods); powers.add(S.four); }
  }
  addMods(m, PETS[h.pet]?.mods);
  for (const t of h.petTraits) addMods(m, PET_TRAITS[t]?.mods);
  for (const i of h.implants) if (i >= 0 && IMPLANTS[i]) { addMods(m, IMPLANTS[i].mods); if (IMPLANTS[i].power) powers.add(IMPLANTS[i].power); }
  CAMP.forEach((c, i) => addMods(m, c.per, h.camp[i]));
  return finish(h, m, powers, setCount);
}

function finish(h, m, powers, setCount) {
  const g = k => m[k] || 0;
  for (const a of ATTRS) m[a] = Math.max(0, g(a) + g('allAttr'));
  const H = T.hero;
  const s = { ...m, powers, sets: setCount };
  const get = k => s[k] || 0;
  s.melee = g('melee') + m.brawn * 0.006;
  s.ranged = g('ranged') + m.hustle * 0.006;
  s.elem = g('elem') + m.brains * 0.006;
  s.dmgPct = g('dmgPct') + m.brawn * 0.002 + (powers.has('glassCannon') ? 0.6 : 0) + (powers.has('hoarder') ? Math.min(0.4, Math.floor(h.scrip / 500) * 0.01) : 0);
  s.atkSpd = clamp(g('atkSpd') + m.hustle * 0.002, -0.5, 1.5);
  s.crit = clamp(T.combat.critBase + g('crit') + m.hustle * 0.001, 0, 0.8);
  s.critDmg = T.combat.critMult + g('critDmg') + m.cheek * 0.003;
  s.cdr = clamp(g('cdr') + m.brains * 0.001, -0.5, 0.6);
  s.minion = g('minion') + m.cheek * 0.008;
  s.find = Math.max(-0.5, g('find') + m.cheek * 0.004);
  s.elite = g('elite') + (powers.has('bigGame') ? 0.3 : 0);
  s.maxHp = Math.max(20, Math.round((H.baseHp + H.hpPerLevel * (h.lv - 1) + g('hp') + m.guts * 4) * Math.max(0.3, 1 + g('hpPct') + m.guts * 0.004 - (powers.has('glassCannon') ? 0.3 : 0))));
  s.armor = Math.max(0, Math.round((g('armor') + m.brawn + h.lv * 2) * Math.max(0.2, 1 + g('armorPct'))));
  s.dr = clamp(g('dr') + Math.min(0.15, m.guts * 0.001), -0.5, 0.6);
  s.evade = clamp(g('evade'), 0, 0.5);
  s.power = (H.baseDmg + H.dmgPerLevel * (h.lv - 1) + g('dmg'));
  s.maxMoxie = Math.max(30, Math.round(H.baseMoxie + g('moxie') + m.brains * 0.5));
  s.leech = g('leech') * (powers.has('vampire') ? 2 : 1);
  s.moveSpd = clamp(g('moveSpd'), -0.4, 0.6);
  s.thrift = clamp(g('thrift'), 0, 0.5);
  s.dodges = T.dodge.charges + g('dodgeCh');
  s.flasks = Math.max(1, T.flask.charges + g('flaskCh'));
  s.resist = clamp(g('resist'), 0, 0.7);
  for (const k of ['regen', 'killHeal', 'thorns', 'heal', 'barrier', 'moxieRegen', 'dodgeCd', 'flaskPow', 'greed', 'xp', 'rampage', 'pickup', 'ranks', 'chainB', 'area', 'dot', 'minionHp', 'minionCap', 'minionSpd', 'pet', 'proj', 'pierce', 'bounce', 'statusCh', 'statusDur', 'execute', 'opener', 'berserk', 'knock', 'basic', 'skill', 'addFire', 'addShock', 'addToxic', 'addFrost', 'fire', 'shock', 'toxic', 'frost', 'sonic', 'phys']) s[k] = get(k);
  s.mitigation = mitigation(s.armor, h.lv);
  const C = CLASSES[h.cls];
  s.basicSkill = resolveSkill(C.basic.id, 1);
  s.skills = h.bar.map(id => (id && h.talents[id] ? resolveSkill(id, h.talents[id] + s.ranks, h.mods[id] ?? -1) : null));
  s.dps = Math.round(s.power * (1 + s.dmgPct) * (1 + s.atkSpd) * (1 + s.crit * (s.critDmg - 1)) * (s.basicSkill.dmg / s.basicSkill.rate) * (1 + (s.basicSkill.kind === 'arc' ? s.melee : s.ranged)));
  s.toughness = Math.round(s.maxHp / Math.max(0.1, (1 - s.mitigation) * (1 - s.dr)));
  return s;
}
export const mitigation = (armor, lv) => Math.min(T.combat.armorCapRatio, armor / (armor + T.combat.armorK + lv * 12));

// ---------- inventory ----------
export const slotFor = (h, it) => (it.slot === 'trinket' ? (!h.gear.trinket ? 'trinket' : !h.gear.trinket2 ? 'trinket2' : item(h.gear.trinket).score <= item(h.gear.trinket2).score ? 'trinket' : 'trinket2') : it.slot);
export function compare(h, code) {
  const it = item(code), cur = h.gear[slotFor(h, it)];
  return it.score - (cur ? item(cur).score : 0);
}
export function addItem(h, code) {
  if (h.bag.length >= T.loot.bagSize) return false;
  h.bag.push(code); return true;
}
export function equip(h, i, slot) {
  const c = h.bag[i]; if (!c) return false;
  const it = item(c); slot ||= slotFor(h, it);
  if (slot !== it.slot && !(it.slot === 'trinket' && slot === 'trinket2')) return false;
  const old = h.gear[slot];
  h.gear[slot] = c;
  if (old) h.bag[i] = old; else h.bag.splice(i, 1);
  return true;
}
export function unequip(h, slot) {
  if (!h.gear[slot] || h.bag.length >= T.loot.bagSize) return false;
  h.bag.push(h.gear[slot]); h.gear[slot] = null; return true;
}
export const earn = (h, k, n) => { h[k] = clamp(Math.round(h[k] + n), 0, CAP[k]); };
export const afford = (h, cost) => Object.entries(cost).every(([k, v]) => h[k] >= v);
const pay = (h, cost) => { if (!afford(h, cost)) return false; for (const k in cost) h[k] -= cost[k]; return true; };
export const addGem = (h, id, n = 1) => { h.gems[id] = clamp((h.gems[id] || 0) + n, 0, 99); if (!h.gems[id]) delete h.gems[id]; };
const returnGems = (h, c) => { for (const g of [c[5], c[6]]) if (g) addGem(h, g); };

export function salvage(h, i) {
  const c = h.bag[i]; if (!c) return null;
  const v = salvageValue(item(c)); returnGems(h, c);
  h.bag.splice(i, 1); earn(h, 'scrap', v.scrap); earn(h, 'gilt', v.gilt); return v;
}
export const sellPrice = it => Math.max(1, Math.round(it.value * 0.35));
export function sell(h, i) {
  const c = h.bag[i]; if (!c) return 0;
  const v = sellPrice(item(c)); returnGems(h, c); h.bag.splice(i, 1); earn(h, 'scrip', v); return v;
}
export function salvageJunk(h, maxR = 1) {
  let n = 0;
  for (let i = h.bag.length - 1; i >= 0; i--) if (h.bag[i][2] <= maxR && compare(h, h.bag[i]) <= 0) { salvage(h, i); n++; }
  return n;
}

// `ref` is a bag index or an equipped slot name.
export const getRef = (h, ref) => (typeof ref === 'number' ? h.bag[ref] : h.gear[ref]);
const setRef = (h, ref, c) => { if (typeof ref === 'number') h.bag[ref] = c; else h.gear[ref] = c; };
export const upgradeCap = h => [4, 5, 6, 8, 9, 10][h.camp[1]];
export function upgrade(h, ref) {
  const c = getRef(h, ref); if (!c) return false;
  const it = item(c);
  if (it.up >= upgradeCap(h) || !pay(h, upgradeCost(it))) return false;
  setRef(h, ref, withField(c, 4, it.up + 1)); return true;
}
export function reroll(h, ref, idx) {
  const c = getRef(h, ref); if (!c) return false;
  const it = item(c);
  if (idx < it.fixed || idx >= it.affixes.length || it.affixes[idx][2]) return false;
  if (c[8] > 0 && c[7] !== idx) return false; // one affix per item may be reworked
  if (c[8] >= 999 || !pay(h, rerollCost(it))) return false;
  const n = c.slice(); n[7] = idx; n[8]++; setRef(h, ref, n); return true;
}
export function reforge(h, ref) {
  const c = getRef(h, ref); if (!c) return false;
  const it = item(c);
  if (it.r >= 3 || !pay(h, reforgeCost(it))) return false;
  const n = c.slice(); n[2]++; n[7] = 0; n[8] = 0;
  const after = item(n);
  for (let i = after.sockets; i < 2; i++) if (n[5 + i]) { addGem(h, n[5 + i]); n[5 + i] = 0; }
  setRef(h, ref, n); return true;
}
export function socket(h, ref, i, gem) {
  const c = getRef(h, ref); if (!c) return false;
  const it = item(c);
  if (i < 0 || i >= it.sockets || (gem && !h.gems[gem])) return false;
  if (c[5 + i]) addGem(h, c[5 + i]);
  if (gem) addGem(h, gem, -1);
  setRef(h, ref, withField(c, 5 + i, gem)); return true;
}
export function fuse(h, gem) {
  if ((h.gems[gem] || 0) < 3 || (gem - 1) % 4 === 3) return false;
  addGem(h, gem, -3); addGem(h, gem + 1); return true;
}

// ---------- camp, companions, implants ----------
export function build(h, i) {
  const lv = h.camp[i];
  if (lv === undefined || lv >= CAMP_MAX || !pay(h, campCost(lv))) return false;
  h.camp[i]++; return true;
}
export const petCost = lv => ({ scrip: 80 * lv * lv, scrap: 5 * lv });
export const petTraitSlots = lv => (lv >= 9 ? 3 : lv >= 6 ? 2 : lv >= 3 ? 1 : 0);
export function trainPet(h) {
  if (h.petLv >= PET_MAX || !pay(h, petCost(h.petLv))) return false;
  h.petLv++; return true;
}
export function togglePetTrait(h, t) {
  const i = h.petTraits.indexOf(t);
  if (i >= 0) { h.petTraits.splice(i, 1); return true; }
  if (!PET_TRAITS[t] || h.petTraits.length >= petTraitSlots(h.petLv)) return false;
  h.petTraits.push(t); return true;
}
export const ownsImplant = (h, i) => !!(h.owned & (1 << i));
export function implant(h, i) {
  const I = IMPLANTS[i]; if (!I) return false;
  if (!ownsImplant(h, i)) { if (!pay(h, { gilt: IMPLANT_COST })) return false; h.owned |= 1 << i; }
  h.implants[I.slot] = h.implants[I.slot] === i ? -1 : i; return true;
}
export const brewSlots = h => (h.camp[2] >= 2 ? 2 : 1);

export function shopStock(h, seed) {
  const R = rng(seed), lv = Math.max(1, h.lv), mk = h.camp[5];
  return Array.from({ length: 6 + mk }, (_, i) => makeItem(R, lv + (i === 0 ? 1 : 0), { min: 1, boost: 0.5 + mk * 0.4, r: i === 0 && mk >= 3 ? 3 : undefined }));
}
export const buyPrice = (h, it) => Math.round(it.value * 2.2 * (1 - h.camp[5] * 0.08));
export function buy(h, code) {
  if (h.bag.length >= T.loot.bagSize || !pay(h, { scrip: buyPrice(h, item(code)) })) return false;
  h.bag.push(code); return true;
}
export const gambleCost = h => 60 + h.lv * 30;
export function gamble(h, R, slot) {
  if (h.bag.length >= T.loot.bagSize || !pay(h, { scrip: gambleCost(h) })) return null;
  const c = makeItem(R, h.lv, { slot, boost: 1.5, min: 1 }); h.bag.push(c); return c;
}
export const heatLevel = mask => HEAT.reduce((s, x, i) => s + (mask & (1 << i) ? x.heat : 0), 0);

// ---------- saves ----------
// Compact, closed document. Only indices and integers; no free text.
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export function pack(h) {
  const tal = Object.entries(h.talents).filter(([, r]) => r > 0).map(([id, r]) => NODE_IDS.indexOf(id).toString(36).padStart(2, '0') + r + (h.mods[id] === undefined ? 0 : h.mods[id] + 1)).join('');
  return {
    c: [h.name, h.cls, h.origin, h.quirks[0] ?? -1, h.quirks[1] ?? -1, h.lv, h.xp, h.bonusPts, h.diff, h.heat],
    l: LOOK_KEYS.map(k => B36[h.look[k]]).join(''),
    a: ATTRS.map(a => h.attr[a]),
    t: tal,
    b: h.bar.map(id => (id ? NODE_IDS.indexOf(id) : -1)),
    g: SLOTS.map(s => packItem(h.gear[s])).join('|'),
    i: h.bag.map(packItem).join('|'),
    j: Object.entries(h.gems).map(([k, v]) => (+k).toString(36) + '.' + v.toString(36)).join(','),
    w: [h.scrip, h.scrap, h.gilt],
    p: [h.pet, h.petLv, h.petTraits.reduce((m, t) => m | (1 << t), 0)],
    m: [h.owned, ...h.implants],
    f: h.brew.slice(),
    k: h.camp.join(''),
    s: [h.deep, h.cleared, h.kills, h.bosses, h.deaths, h.lore, h.best, h.runs, h.seen],
  };
}
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const ints = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, lo, hi));
const KEYS = ['c', 'l', 'a', 't', 'b', 'g', 'i', 'j', 'w', 'p', 'm', 'f', 'k', 's'];

export function unpack(d) {
  try {
    if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return null;
    const { c, l, a, t, b, g, i, j, w, p, m, f, k, s } = d;
    if (!ints(c, 10, -1, 1e7) || !int(c[0], 0, NAMES.length - 1) || !int(c[1], 0, CLASSES.length - 1) || !int(c[2], 0, ORIGINS.length - 1) ||
      !int(c[3], -1, QUIRKS.length - 1) || !int(c[4], -1, QUIRKS.length - 1) || !int(c[5], 1, T.hero.maxLevel) || !int(c[6], 0, 1e6) || !int(c[7], 0, 20) ||
      !int(c[8], 0, DIFFICULTY.length - 1) || !int(c[9], 0, 63)) return null;
    if (typeof l !== 'string' || l.length !== LOOK_KEYS.length || !ints(a, 5, 0, 400) || !ints(b, 4, -1, NODE_IDS.length - 1)) return null;
    if (![t, g, i, j, k].every(x => typeof x === 'string' && x.length < 1500)) return null;
    if (!ints(w, 3, 0, CAP.scrip) || w[1] > CAP.scrap || w[2] > CAP.gilt || !ints(p, 3, 0, 63) || !int(p[0], 0, PETS.length - 1) || !int(p[1], 1, PET_MAX)) return null;
    if (!ints(m, 4, -1, 4095) || m[0] < 0 || !m.slice(1).every((v, si) => v === -1 || IMPLANTS[v]?.slot === si)) return null;
    if (!ints(f, 3, 0, BREW_ADDS.length - 1) || f[0] >= BREW_BASES.length || !/^[0-5]{8}$/.test(k)) return null;
    if (!ints(s, 9, 0, 1e9) || s[0] > MAX_FLOOR || s[1] > MAX_FLOOR || s[5] >= 2 ** LORE.length) return null;
    const h = createHero({ cls: c[1], name: c[0], origin: c[2] });
    h.quirks = [c[3], c[4]].filter(q => q >= 0);
    [, , , , , h.lv, h.xp, h.bonusPts, h.diff, h.heat] = c;
    for (let n = 0; n < LOOK_KEYS.length; n++) { const v = B36.indexOf(l[n]); if (!int(v, 0, LOOK[LOOK_KEYS[n]].opts.length - 1)) return null; h.look[LOOK_KEYS[n]] = v; }
    ATTRS.forEach((at, n) => (h.attr[at] = a[n]));
    if (attrFree(h) < 0) return null;
    h.talents = {}; h.mods = {};
    if (!/^([0-9a-z]{2}[1-5][0-3])*$/.test(t)) return null;
    for (let n = 0; n < t.length; n += 4) {
      const id = NODE_IDS[parseInt(t.slice(n, n + 2), 36)], node = NODES[id], r = +t[n + 2], md = +t[n + 3];
      if (!node || (node.cls >= 0 && node.cls !== h.cls) || r > node.max || h.talents[id]) return null;
      h.talents[id] = r;
      if (md) { if (!node.kind) return null; h.mods[id] = md - 1; }
    }
    if (skillFree(h) < 0) return null;
    h.bar = b.map(v => (v >= 0 && NODES[NODE_IDS[v]].kind && h.talents[NODE_IDS[v]] ? NODE_IDS[v] : null));
    const gs = g.split('|'); if (gs.length !== SLOTS.length) return null;
    for (let n = 0; n < SLOTS.length; n++) {
      const code = gs[n] ? unpackItem(gs[n]) : null;
      if (gs[n] && (!code || item(code).slot !== SLOTS[n].replace('2', ''))) return null;
      h.gear[SLOTS[n]] = code;
    }
    h.bag = i ? i.split('|').map(unpackItem) : [];
    if (h.bag.length > T.loot.bagSize || h.bag.some(x => !x)) return null;
    h.gems = {};
    if (j) for (const part of j.split(',')) {
      const [id, n] = part.split('.').map(x => parseInt(x, 36));
      if (!int(id, 1, MAX_GEM) || !int(n, 1, 99)) return null;
      h.gems[id] = n;
    }
    [h.scrip, h.scrap, h.gilt] = w;
    [h.pet, h.petLv] = p;
    h.petTraits = PET_TRAITS.map((_, n) => n).filter(n => p[2] & (1 << n));
    h.owned = m[0]; h.implants = m.slice(1);
    h.brew = f.slice(); h.camp = [...k].map(Number);
    [h.deep, h.cleared, h.kills, h.bosses, h.deaths, h.lore, h.best, h.runs, h.seen] = s;
    return h;
  } catch { return null; }
}
export const validSave = d => unpack(d) !== null;
