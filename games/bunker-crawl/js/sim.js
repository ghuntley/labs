// Fixed-step combat simulation. No DOM, no rendering: the view and audio
// consume `g.events`.
import { T, STEP } from './tuning.js';
import { rng, hash, clamp, wrap, turn, dist, angleTo, TAU } from './util.js';
import { genLevel, moveBy, los, walkable, flowField, findPath, nearestOpen, TILE } from './level.js';
import { derive, gainXp, earn, addItem, addGem, compare, heatLevel, brewSlots } from './hero.js';
import { FOE, BARKS_HURT, ELITE_MODS, ELITE_TITLES, SHRINES, LORE, floorLevel } from './bestiary.js';
import { STATUS } from './stats.js';
import { makeItem, item, GEMS, gemId, salvageValue } from './loot.js';
import { DIFFICULTY, BREW_BASES, BREW_ADDS, PETS, IMPLANTS } from './content.js';
import { castSkill, updateShots, updateZones, updateMinions, updateOrbs, makePet, tickPowers, applyBuff, hurtArea } from './skills.js';
import { updateFoes, updateTeles, updateAllies } from './ai.js';

export const emit = (g, type, o = {}) => { if (g.events.length < 400) g.events.push({ type, ...o }); return o; };

export function createGame(hero, o = {}) {
  const floor = o.floor || 1, seed = (o.seed ?? 1) >>> 0;
  const lv = o.level || genLevel(seed, floor, { small: o.small, elites: !o.coop && (hero.heat & 4) });
  const heat = o.coop ? 0 : hero.heat;
  const g = {
    hero, lv, floor, seed, t: 0, R: rng(hash(seed, floor, 991)), coop: !!o.coop, net: null,
    diff: DIFFICULTY[o.coop ? 1 : hero.diff] || DIFFICULTY[1], heat, heatLv: heatLevel(heat),
    // In co-op every client scales foes to its own hero, so mixed crews work.
    L: o.coop ? Math.max(1, hero.lv) : floorLevel(floor),
    foes: [], shots: [], zones: [], minions: [], orbs: [], traps: [], teles: [], drops: [], timers: [], allies: [], events: [],
    barrels: lv.barrels.map((b, i) => ({ ...b, i, hp: 1 })),
    chests: lv.chests.map(c => ({ ...c, open: false })),
    shrines: lv.shrines.map(s => ({ ...s, used: false })),
    notes: lv.notes.map(n => ({ ...n, read: false })),
    input: { mx: 0, mz: 0, attack: false, aim: null, auto: false },
    stats: { kills: 0, scrip: 0, xp: 0, items: 0, best: 0, dealt: 0, taken: 0, chests: 0, elites: 0, time: 0, streak: 0 },
    total: lv.foes.length, killed: 0, open: false, done: false, boss: null, uid: 1,
    tokens: { melee: 0, ranged: 0 }, flow: null, flowT: 0, flowAt: -1, hitStopAt: -1, pity: o.pity || 0,
    god: !!o.god, lost: null, explored: new Uint8Array(lv.N * lv.N), autoSalvage: o.autoSalvage ?? -1,
  };
  g.p = makePlayer(g);
  g.roster = lv.foes.map(f => spawnFoe(g, f.id, f.x, f.z, f));
  const pet = makePet(g); if (pet) g.minions.push(pet);
  if (!o.coop || floor <= hero.cleared + 1) hero.deep = Math.max(hero.deep, floor);
  reveal(g);
  return g;
}

function makePlayer(g) {
  const s = derive(g.hero);
  return {
    x: g.lv.start.x, z: g.lv.start.z, vx: 0, vz: 0, face: Math.PI * 0.75, r: T.move.bodyRadiusM, s,
    hp: s.maxHp, moxie: s.maxMoxie, barrier: 0, barrierT: 0,
    cds: [0, 0, 0, 0], cdMax: [1, 1, 1, 1], dodgeN: s.dodges, dodgeT: 0, flasks: flaskMax(g, s), flaskCd: 0, flaskKills: 0,
    act: null, buf: null, combo: 0, comboT: 0, chain: 0, chainT: 0, lastSkill: null,
    iframe: 0, mercy: 0, dodgeAt: -9, lastHurt: -9, sliverAt: -99, cheatAt: -999,
    buffs: [], st: {}, hot: [], path: null, goal: null, dead: false, downT: 0, revive: 0,
    rampage: 0, rampageT: 0, streak: 0, streakT: 0, momentum: 0, still: 0, casts: 0, hitsTaken: 0, kx: 0, kz: 0, y: 0, moving: 0, cause: '',
  };
}
const flaskMax = (g, s) => Math.max(1, s.flasks - (g.heat & 8 ? 1 : 0));

export function refresh(g) {
  const p = g.p, ratio = p.hp / p.s.maxHp;
  p.s = derive(g.hero);
  if (!p.dead) p.hp = Math.min(p.s.maxHp, Math.max(1, Math.round(ratio * p.s.maxHp)));
  p.moxie = Math.min(p.moxie, p.s.maxMoxie);
  p.flasks = Math.min(p.flasks, flaskMax(g, p.s));
  const pet = g.minions.find(m => m.pet);
  if (!pet || pet.kind !== PETS[g.hero.pet].id) { g.minions = g.minions.filter(m => !m.pet); const n = makePet(g); if (n) g.minions.push(n); }
}

// Sum of a stat from gear and live buffs.
export function stat(g, k) {
  let v = g.p.s[k] || 0;
  for (const b of g.p.buffs) if (b.mods[k]) v += b.mods[k];
  return v;
}
export const has = (g, k) => g.p.s.powers.has(k);

// ---------- foes ----------
export function foeScale(L) {
  const n = L - 1, E = T.enemy;
  // Heroes fill ten gear slots and a talent tree over the first floors, so foes ramp up to match.
  const ramp = 1 - Math.exp(-n / E.rampLevels);
  return { hp: E.hpBase * (1 + E.hpPerLevel * n) * E.hpGrowth ** n * (1 + E.hpRamp * ramp), dmg: E.dmgBase * (1 + E.dmgPerLevel * n) * (1 + E.dmgRamp * ramp) };
}
export function spawnFoe(g, id, x, z, f = {}) {
  const d = FOE[id], sc = foeScale(g.L), E = T.enemy;
  const mods = (f.mods || []).map(i => ELITE_MODS[i]);
  let hp = d.hp * sc.hp * g.diff.hp * (g.heat & 1 ? 1.4 : 1);
  let dmg = d.dmg * sc.dmg * g.diff.dmg * (g.heat & 2 ? 1.3 : 1);
  if (d.boss) { hp *= E.bossHp * (g.floor > 12 ? 1.2 : [0.8, 1.4, 1.3, 1.2][Math.min(3, Math.floor((g.floor - 1) / 3))]); dmg *= E.bossDmg; }
  if (f.elite) { hp *= E.eliteHpMult * (d.pack ? 2 : 1); dmg *= E.eliteDmgMult; }
  if (f.weak) hp *= f.weak;
  const fast = (g.heat & 16 ? 1.2 : 1) * (mods.some(m => m.speed) ? 1.4 : 1);
  const e = {
    uid: g.uid++, i: f.i ?? -1, id, d, x, z, hx: x, hz: z, kx: 0, kz: 0, face: g.R() * TAU, hp, maxHp: hp, dmg,
    r: d.r * (f.elite ? 1.25 : 1), speed: d.speed * E.speedMult * fast * g.R.range(0.92, 1.08), haste: fast,
    elite: !!f.elite, boss: !!d.boss, warden: !!f.warden, mods, name: f.elite ? `${ELITE_TITLES[f.title || 0]} ${d.name}` : d.name,
    state: 'idle', t: 0, cd: g.R.range(0.1, 0.7), st: {}, awake: false, seenT: 0, token: null, shotsFired: 0, flash: 0, hitBy: false,
    add: f.i === undefined, armor: mods.some(m => m.armor) ? 0.35 : 0, phase: 1, moveI: 0, strafe: g.R() < 0.5 ? 1 : -1, anim: g.R() * 10, mv: 0,
  };
  if (e.boss) { g.boss = e; e.cd = 1.5; }
  g.foes.push(e);
  return e;
}

// ---------- input ----------
// action: 'attack' | 0..3 | 'dodge' | 'flask' | 'use' | 'rampage'
export function press(g, a, aim) {
  const p = g.p;
  if (p.dead || g.done || g.waiting) return false;
  if (aim) g.input.aimOnce = aim;
  const r = tryAct(g, a);
  if (r === 'busy') { if (T.switches.buffer) p.buf = { a, t: g.t, aim }; return false; }
  g.input.aimOnce = null;
  if (r !== true) emit(g, 'refuse', { a, why: r });
  return r === true;
}
export function clearInput(g) {
  g.input.aim = null;
  g.p.buf = null; g.input.mx = g.input.mz = 0; g.input.attack = false; g.input.aimOnce = null; g.p.path = null; g.p.goal = null;
}

function tryAct(g, a) {
  const p = g.p;
  if (a === 'flask') return drink(g);
  if (a === 'use') return interact(g) || 'none';
  if (a === 'rampage') {
    if (p.rampage < 1 || p.rampageT > 0) return 'charge';
    p.rampage = 0; p.rampageT = T.combat.rampageSec + (has(g, 'rampageLord') ? 5 : 0);
    emit(g, 'rampage', { x: p.x, z: p.z });
    hurtArea(g, p.x, p.z, 6, 2, 'phys', { knock: 2, st: 'stun', stc: 1, std: 1.5 });
    return true;
  }
  if (a === 'dodge') {
    if (p.dodgeN < 1) return 'charge';
    if (p.act?.kind === 'leap' || (p.act?.kind === 'dash' && !p.act.skill.proxy)) return 'busy';
    startDodge(g); return true;
  }
  const basic = a === 'attack';
  const sk = basic ? p.s.basicSkill : p.s.skills[a];
  if (!sk) return 'empty';
  if (!basic) {
    if (p.cds[a] > 0) return 'cooldown';
    const free = has(g, 'twinCast') && (p.casts + 1) % 4 === 0;
    if (!free && p.moxie < sk.cost * (1 - p.s.thrift)) return 'moxie';
  }
  if (p.act) {
    const A = p.act;
    // Skills cut basic recovery short; anything cuts a finished move.
    const canCut = A.fired && (A.t >= A.dur * T.combat.cancelAfterRatio || (!basic && A.basic) || (A.kind === 'whirl' && !basic) );
    if (!(canCut && !(basic && A.basic && A.t < A.dur))) return 'busy';
    if (A.kind === 'whirl' || A.kind === 'chan') endAct(g);
  }
  if (!basic) {
    p.casts++;
    const free = has(g, 'twinCast') && p.casts % 4 === 0;
    if (!free) { p.moxie -= sk.cost * (1 - p.s.thrift); p.cds[a] = p.cdMax[a] = Math.max(0.3, sk.cd * (1 - clamp(stat(g, 'cdr'), -0.5, 0.75))); }
    else emit(g, 'proc', { text: 'Free cast!' });
    if (p.chainT > 0 && p.lastSkill !== sk.id) p.chain = Math.min(T.combat.chainCap * (has(g, 'chainMaster') ? 2 : 1), p.chain + 1);
    else if (p.chainT <= 0) p.chain = 0;
    p.chainT = T.combat.chainWindowSec + 1.4; p.lastSkill = sk.id;
    if (p.chain > 0) emit(g, 'chain', { n: p.chain });
  }
  p.path = null; if (!basic) p.goal = null;
  castSkill(g, sk, a);
  return true;
}

function startDodge(g) {
  const p = g.p, D = T.dodge;
  let dx = g.input.mx, dz = g.input.mz;
  if (Math.hypot(dx, dz) < 0.2) { dx = Math.sin(p.face); dz = Math.cos(p.face); }
  const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  if (p.act) endAct(g);
  p.dodgeN--; p.face = Math.atan2(dx, dz); p.path = null; p.goal = null;
  p.act = { kind: 'dodge', t: 0, dur: D.durSec, dx, dz, fired: true, sp: D.distM / D.durSec };
  p.iframe = Math.max(p.iframe, D.iframeSec); p.dodgeAt = g.t;
  emit(g, 'dodge', { x: p.x, z: p.z, dx, dz });
  if (has(g, 'dodgeNova')) { hurtArea(g, p.x, p.z, 3.5, 1.2, 'shock', { knock: 1 }); emit(g, 'nova', { x: p.x, z: p.z, r: 3.5, el: 'shock' }); }
}
export function endAct(g) {
  const A = g.p.act; if (!A) return;
  g.p.act = null; g.p.y = 0;
  A.end?.();
}

function drink(g) {
  const p = g.p, h = g.hero;
  if (p.flasks < 1) return 'empty';
  if (p.flaskCd > 0) return 'cooldown';
  const B = BREW_BASES[h.brew[0]];
  const adds = h.brew.slice(1, 1 + brewSlots(h)).map(i => BREW_ADDS[i]);
  if (p.hp >= p.s.maxHp && !B.barrier && adds.every(a => !a.buff && !a.nova && !a.moxie && !a.refund && !a.cdrNow) && !has(g, 'flaskNova') && !has(g, 'overkill')) return 'full';
  p.flasks--; p.flaskCd = T.flask.cooldownSec;
  const amt = p.s.maxHp * B.heal * (1 + p.s.flaskPow) * (has(g, 'vampire') ? 0.5 : 1);
  if (B.over > 0) p.hot.push({ rate: amt / B.over, t: B.over }); else heal(g, amt);
  if (B.barrier) addBarrier(g, B.barrier);
  for (const a of adds) {
    if (a.moxie) p.moxie = Math.min(p.s.maxMoxie, p.moxie + a.moxie);
    if (a.buff) applyBuff(g, 'brew' + a.name, a.buff, 6, a.name);
    if (a.refund) p.dodgeN = p.s.dodges;
    if (a.cdrNow) p.cds = p.cds.map(c => c * (1 - a.cdrNow));
    if (a.nova) { hurtArea(g, p.x, p.z, 5, a.nova, 'fire', { st: 'burn', stc: 1, knock: 1 }); emit(g, 'nova', { x: p.x, z: p.z, r: 5, el: 'fire' }); }
  }
  if (has(g, 'flaskNova')) { hurtArea(g, p.x, p.z, 5, 1.5, 'phys', { knock: 2.5 }); emit(g, 'nova', { x: p.x, z: p.z, r: 5, el: 'phys' }); }
  emit(g, 'flask', { x: p.x, z: p.z });
  return true;
}

export function heal(g, n, quiet = true) {
  const p = g.p; if (p.dead || n <= 0) return;
  n *= 1 + stat(g, 'heal');
  const room = p.s.maxHp - p.hp;
  p.hp = Math.min(p.s.maxHp, p.hp + n);
  if (n > room && has(g, 'overkill')) { p.barrier = Math.min(p.s.maxHp * 0.4, p.barrier + (n - room)); p.barrierT = Math.max(p.barrierT, 6); }
  if (!quiet) emit(g, 'heal', { x: p.x, z: p.z, n: Math.round(n) });
}
export function addBarrier(g, frac, dur = 8) {
  const p = g.p;
  p.barrier = Math.min(p.s.maxHp * 0.8, Math.max(p.barrier, 0) + p.s.maxHp * frac * (1 + p.s.barrier));
  p.barrierT = Math.max(p.barrierT, dur);
}

// ---------- damage out ----------
export function calcHit(g, e, mult, el, o = {}) {
  const p = g.p, s = p.s;
  let inc = stat(g, 'dmgPct') + stat(g, el);
  if (el !== 'phys') inc += s.elem;
  if (o.minion) inc = stat(g, 'dmgPct') * 0.5 + stat(g, 'minion') + stat(g, el) * 0.5 + (o.pet ? stat(g, 'pet') : 0);
  else {
    inc += o.melee ? s.melee : s.ranged;
    inc += o.basic ? s.basic : s.skill;
  }
  const frac = e.hp / e.maxHp;
  if (e.elite || e.boss) inc += s.elite;
  if (frac < 0.35) inc += s.execute + (o.exec ? 1 : 0);
  if (frac > 0.8) inc += s.opener;
  if (p.hp < p.s.maxHp * 0.5) inc += s.berserk;
  if (!o.basic && !o.minion) inc += p.chain * (T.combat.chainBonus + s.chainB) + (o.mom || 0);
  if (s.powers.has('lonewolf') || s.powers.has('swarm')) {
    const n = g.minions.reduce((c, m) => c + (m.pet ? 0 : 1), 0);
    if (s.powers.has('swarm')) inc += Math.min(0.4, n * 0.04);
    if (s.powers.has('lonewolf') && !n) inc += 0.35;
  }
  let dmg = s.power * mult * Math.max(0.1, 1 + inc) * g.R.range(0.9, 1.1);
  if (p.rampageT > 0) dmg *= T.combat.rampageMult;
  let crit = false;
  if (!o.dot) {
    crit = o.crit || g.R() < stat(g, 'crit') + (o.critB || 0) || (!e.hitBy && !o.minion && s.powers.has('openingAct'));
    if (crit) dmg *= stat(g, 'critDmg');
  }
  return { dmg, crit };
}

export function damageFoe(g, e, dmg, o = {}) {
  if (e.hp <= 0 || e.under) return 0;
  const p = g.p;
  let vuln = 1 - e.armor;
  for (const k in e.st) if (STATUS[k].vuln) vuln += STATUS[k].vuln;
  if (e.st.freeze) vuln += 0.2;
  // Frontal shields: flank them or break guard with a crit.
  if (e.d.shield && !o.dot && !o.crit && o.fx !== undefined && Math.abs(wrap(Math.atan2(o.fx - e.x, o.fz - e.z) - e.face)) < 1.1 && e.state !== 'recover') { vuln *= 1 - e.d.shield; o.blocked = true; }
  dmg = Math.max(1, dmg * vuln);
  if (!o.minion && !o.ally) e.hitBy = true;
  e.touched = true;
  const before = e.hp;
  e.hp -= dmg;
  if (!e.elite && !e.boss && e.hp > 0 && e.hp < e.maxHp * 0.15 && has(g, 'executioner') && !o.ally) e.hp = 0;
  const dealt = before - Math.max(0, e.hp);
  if (!o.ally) {
    g.stats.dealt += dealt;
    const ls = stat(g, 'leech');
    if (ls > 0 && !(g.heat & 32)) heal(g, Math.min(dealt * ls * (o.minion ? 0.3 : 1), p.s.maxHp * 0.05));
  }
  if (!o.dot) e.flash = T.feel.flashSec;
  wake(g, e);
  if (g.net && e.i >= 0) g.net.hit(e, dealt / e.maxHp);
  if (!o.quiet) emit(g, 'hit', { x: e.x, z: e.z, n: Math.round(dmg), crit: !!o.crit, el: o.el || 'phys', dot: !!o.dot, uid: e.uid, heavy: !!o.heavy, blocked: !!o.blocked, mine: !o.ally && !o.minion, fx: o.fx, fz: o.fz, boss: e.boss });
  if (o.knock && !e.boss && e.d.speed > 0) {
    const a = o.ka ?? Math.atan2(e.x - (o.fx ?? p.x), e.z - (o.fz ?? p.z));
    const k = o.knock * T.combat.knockbackMps * (1 + p.s.knock) * (e.elite ? 0.4 : 1) * (e.d.ai === 'tank' ? 0.4 : 1);
    e.kx += Math.sin(a) * k; e.kz += Math.cos(a) * k;
  }
  if (e.hp <= 0) { killFoe(g, e, o); return dealt; }
  if (e.elite && e.d.bark && !e.whined && e.hp < e.maxHp * 0.5) { e.whined = true; emit(g, 'bark', { uid: e.uid, x: e.x, z: e.z, text: g.R.pick(BARKS_HURT) }); }
  if (o.heavy && !e.boss && !e.elite && e.state === 'chase' && g.t > (e.stagAt || 0)) { e.state = 'stagger'; e.t = T.enemy.staggerSec; e.stagAt = g.t + T.enemy.staggerGapSec; }
  return dealt;
}

export function hitFoe(g, e, mult, el, o = {}) {
  if (e.hp <= 0) return 0;
  const { dmg, crit } = calcHit(g, e, mult, el, o);
  const s = g.p.s;
  let extra = 0;
  if (!o.minion && !o.proc) extra = dmg * (s.addFire + s.addShock + s.addToxic + s.addFrost);
  const dealt = damageFoe(g, e, dmg + extra, { ...o, crit, el });
  if (e.hp > 0) {
    // Damage over time keys off an uncrit, capped share of the hit so rapid ticks don't snowball.
    const ref = Math.min(crit ? dmg / s.critDmg : dmg, s.power * 4) * (o.zone || o.tick ? 0.6 : 1);
    if (o.st && g.R() < (o.stc ?? 1) + s.statusCh) addStatus(g, e, o.st, o.std, ref);
    if (o.st2) addStatus(g, e, o.st2, o.st2 === 'freeze' || o.st2 === 'fear' ? 1 : undefined, ref);
    if (!o.minion && !o.proc) {
      if (s.addFire && g.R() < 0.15) addStatus(g, e, 'burn', 3, dmg);
      if (s.addToxic && g.R() < 0.2) addStatus(g, e, 'poison', 4, dmg);
      if (s.addFrost && g.R() < 0.2) addStatus(g, e, 'chill', 2, dmg);
      if (s.addShock && g.R() < 0.15) addStatus(g, e, 'jolt', 3, dmg);
    }
  }
  if (o.healHit) heal(g, s.maxHp * o.healHit);
  if (o.moxieHit) g.p.moxie = Math.min(s.maxMoxie, g.p.moxie + o.moxieHit);
  if (o.barrierHit) addBarrier(g, o.barrierHit, 6);
  if (crit && !o.proc && !o.minion && s.powers.has('critZap') && g.t - (g.zapAt || 0) > 0.25) {
    g.zapAt = g.t;
    let from = e; const seen = new Set([e]);
    for (let i = 0; i < 3; i++) {
      const n = nearestFoe(g, from.x, from.z, 6, seen); if (!n) break;
      seen.add(n); emit(g, 'zap', { x: from.x, z: from.z, x2: n.x, z2: n.z, el: 'shock' });
      hitFoe(g, n, 0.6, 'shock', { proc: true }); from = n;
    }
  }
  return dealt;
}

export function addStatus(g, e, k, dur, dmg = 10) {
  const S = STATUS[k]; if (!S || e.hp <= 0) return;
  dur = (dur || S.dur) * (1 + g.p.s.statusDur);
  if ((S.stop || S.fear || S.root) && (e.boss || e.elite)) {
    if (e.boss) { if (S.stop || S.root || S.fear) { k = 'chill'; dur = 1.5; } }
    else dur *= 0.5;
  }
  const D = STATUS[k], cur = e.st[k];
  const dps = D.dot ? dmg * D.dot * (1 + g.p.s.dot) : 0;
  if (cur) { cur.t = Math.max(cur.t, dur); if (D.stack) cur.n = Math.min(D.stack, cur.n + 1); cur.dps = Math.max(cur.dps, dps); }
  else { e.st[k] = { t: dur, n: 1, dps, tick: T.combat.dotTickSec }; if (D.stop) emit(g, 'status', { x: e.x, z: e.z, k, uid: e.uid }); }
  if (D.stop && !e.boss && (e.state === 'windup' || e.state === 'chase')) { releaseToken(g, e); e.state = 'chase'; e.tele = null; e.cd = Math.max(e.cd, 0.4); }
}
export function releaseToken(g, e) { if (e.token) { g.tokens[e.token] = Math.max(0, g.tokens[e.token] - 1); e.token = null; } }

export function wake(g, e) {
  if (e.awake) return;
  e.awake = true; e.state = 'chase'; e.seenT = 0;
  if (e.boss) { emit(g, 'boss', { name: e.name, title: e.d.title, uid: e.uid, line: e.d.bark[0] }); e.cd = 2; }
  else if (e.d.bark && g.R() < 0.3 && g.t - (g.barkAt || -9) > 5) { g.barkAt = g.t; emit(g, 'bark', { uid: e.uid, x: e.x, z: e.z, text: g.R.pick(e.d.bark) }); }
  for (const o of g.foes) if (!o.awake && o.hp > 0 && !o.boss && Math.abs(o.x - e.x) < 7 && Math.abs(o.z - e.z) < 7 && los(g.lv, e.x, e.z, o.x, o.z)) { o.awake = true; o.state = 'chase'; }
}

export function nearestFoe(g, x, z, max = 99, skip, needLos = false) {
  let best = null, bd = max;
  for (const e of g.foes) {
    if (e.hp <= 0 || e.under || (skip && skip.has(e))) continue;
    const d = Math.hypot(e.x - x, e.z - z) - e.r;
    if (d < bd && (!needLos || los(g.lv, x, z, e.x, e.z))) { bd = d; best = e; }
  }
  return best;
}
export const foesIn = (g, x, z, r) => g.foes.filter(e => e.hp > 0 && !e.under && Math.hypot(e.x - x, e.z - z) < r + e.r);

export function killFoe(g, e, o = {}) {
  if (e.dead) return;
  e.dead = true; e.hp = 0; releaseToken(g, e);
  const p = g.p, h = g.hero, R = g.R;
  if (e.i >= 0) g.killed++;
  g.stats.kills++; h.kills = Math.min(1e9, h.kills + 1);
  h.seen |= 1 << e.d.i;
  emit(g, 'kill', { x: e.x, z: e.z, uid: e.uid, id: e.id, elite: e.elite, boss: e.boss, el: o.el || 'phys', kx: e.kx, kz: e.kz, face: e.face, mech: !!e.d.mech, r: e.r });
  const credit = !g.coop || e.touched || dist(e, p) < 30;
  // on-kill powers
  if (!o.remote) {
    if (has(g, 'corpsePop') && !o.pop) g.timers.push({ t: 0.08, fn: () => { emit(g, 'boom', { x: e.x, z: e.z, r: 3, el: 'fire' }); hurtArea(g, e.x, e.z, 3, 0.6, 'fire', { proc: true, pop: true }); } });
    if (has(g, 'frostShatter') && (e.st.chill || e.st.freeze) && !o.pop) g.timers.push({ t: 0.05, fn: () => { emit(g, 'boom', { x: e.x, z: e.z, r: 3, el: 'frost' }); hurtArea(g, e.x, e.z, 3, 0.8, 'frost', { proc: true, pop: true, st: 'chill', stc: 1 }); } });
    if (has(g, 'burnSpread')) for (const k of ['burn', 'poison']) if (e.st[k]) for (const n of foesIn(g, e.x, e.z, 4).slice(0, 4)) addStatus(g, n, k, 3, e.st[k].dps / STATUS[k].dot);
  }
  for (const m of e.mods) if (m.split && !e.add) for (let i = 0; i < 2; i++) { const c = spawnFoe(g, e.id, e.x + i - 0.5, e.z, { weak: 0.6 }); c.r *= 0.8; wake(g, c); }
  if (credit) {
    const xp = Math.round(e.d.xp * (1 + (g.L - 1) * 0.32) * (e.elite ? 4 : 1) * (e.add ? 0.3 : 1) * (1 + stat(g, 'xp')) * (1 + g.heatLv * 0.1) * T.hero.xpRate);
    g.stats.xp += xp;
    const ups = gainXp(h, xp);
    if (ups) { refresh(g); if (!p.dead) p.hp = p.s.maxHp; p.moxie = p.s.maxMoxie; emit(g, 'levelup', { lv: h.lv, x: p.x, z: p.z }); }
    if (p.s.killHeal && !(g.heat & 32)) heal(g, p.s.maxHp * p.s.killHeal);
    if (++p.flaskKills >= T.flask.killsPerCharge) { p.flaskKills = 0; if (p.flasks < flaskMax(g, p.s)) { p.flasks++; emit(g, 'proc', { text: '+1 flask' }); } }
    if (p.rampageT > 0) { if (has(g, 'rampageLord')) p.rampageT = Math.min(20, p.rampageT + 0.5); }
    else { const was = p.rampage; p.rampage = Math.min(1, p.rampage + (e.elite ? 5 : 1) / T.combat.rampageKills * (1 + p.s.rampage)); if (was < 1 && p.rampage >= 1) emit(g, 'rampageReady'); }
    p.streak = p.streakT > 0 ? p.streak + 1 : 1; p.streakT = T.combat.streakWindowSec;
    g.stats.streak = Math.max(g.stats.streak, p.streak);
    if ([5, 10, 15, 20, 30, 40].includes(p.streak)) { emit(g, 'streak', { n: p.streak }); dropScrip(g, e.x, e.z, p.streak * 0.6); }
    // loot
    if (!e.add || R() < 0.15) {
      if (R() < T.loot.scripChance || e.elite) dropScrip(g, e.x, e.z, e.elite ? 5 : 1);
      g.pity++;
      if (e.boss) { for (let i = 0; i < T.loot.bossDrops; i++) dropItem(g, e.x, e.z, { min: i === 0 ? 3 : 2, boost: 2, r: i === 0 && (h.bosses === 0 || R() < 0.5) ? 4 : undefined }); dropScrip(g, e.x, e.z, 25); drop(g, e.x, e.z, { k: 'gilt', n: 3 + (g.floor / 3 | 0) }); drop(g, e.x, e.z, { k: 'gem', id: randGem(g, 1) }); }
      else if (e.elite) { g.stats.elites++; for (let i = 0; i < T.loot.eliteDrops; i++) dropItem(g, e.x, e.z, { min: 1, boost: 0.8 }); if (R() < 0.35) drop(g, e.x, e.z, { k: 'gem', id: randGem(g) }); if (R() < 0.3) drop(g, e.x, e.z, { k: 'gilt', n: 1 }); }
      else if (T.switches.pity && g.pity > T.loot.pityKills) dropItem(g, e.x, e.z, { r: 4 });
      else if (R() < T.loot.dropChance * (e.d.pack ? 0.6 : 1.2) || (h.kills === 3 && !g.coop)) dropItem(g, e.x, e.z, h.kills === 3 ? { r: 2, slot: 'weapon' } : {});
      if (R() < 0.12) drop(g, e.x, e.z, { k: 'scrap', n: 1 + (g.L >> 3) });
      if (R() < (p.hp < p.s.maxHp * 0.4 ? 0.14 : 0.05)) drop(g, e.x, e.z, { k: 'orb' });
    }
  }
  if (e.boss) {
    h.bosses++;
    const bit = Math.min(3, Math.floor((g.floor - 1) / 3));
    if (g.floor <= 12 && h.bonusPts <= bit && !g.coop) { h.bonusPts = bit + 1; emit(g, 'proc', { text: '+1 skill point' }); }
    else if (g.coop && h.bonusPts < Math.min(4, h.bosses) && h.bonusPts <= bit && g.floor <= 12) { h.bonusPts++; emit(g, 'proc', { text: '+1 skill point' }); }
    const locked = IMPLANTS.map((_, i) => i).filter(i => !(h.owned & (1 << i)));
    if (locked.length) { const i = R.pick(locked); h.owned |= 1 << i; emit(g, 'implant', { i }); }
    for (const f of g.foes) if (f !== e && f.hp > 0 && f.add) { f.hp = 0; f.dead = true; releaseToken(g, f); emit(g, 'kill', { x: f.x, z: f.z, uid: f.uid, id: f.id, el: 'fire', kx: 0, kz: 0, face: f.face, r: f.r }); }
    g.teles.length = 0; g.shots = g.shots.filter(s => !s.foe); g.zones = g.zones.filter(z => !z.foe);
    emit(g, 'bossdead', { name: e.name, line: e.d.death, x: e.x, z: e.z });
  }
  checkClear(g);
}

export function progressOf(g) { return g.total ? g.killed / g.total : 1; }
export function checkClear(g) {
  if (g.open) return;
  const warden = g.foes.find(f => f.warden);
  const ok = g.net?.live ? g.net.cleared : g.lv.boss ? g.boss && g.boss.dead : (progressOf(g) >= T.coop.clearRatio || (warden && warden.dead && progressOf(g) >= 0.45));
  if (!ok) return;
  g.open = true;
  emit(g, 'cleared', { x: g.lv.exit.x, z: g.lv.exit.z });
}

// ---------- loot ----------
const randGem = (g, bonus = 0) => gemId(g.R.int(0, GEMS.length - 1), clamp(Math.floor(g.L / 14 + g.R() * 1.2) + bonus - (bonus && g.L < 8 ? 1 : 0), 0, 3));
export function drop(g, x, z, o) {
  const a = g.R() * TAU, r = g.R.range(0.6, o.k === 'item' ? 2.4 : 1.8);
  let tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
  if (!walkable(g.lv, tx, tz, 0.3)) { tx = x; tz = z; }
  const d = { uid: g.uid++, x, z, sx: x, sz: z, tx, tz, t: 0, ...o };
  g.drops.push(d);
  if (o.k === 'item') emit(g, 'drop', { x: tx, z: tz, r: o.code[2], uid: d.uid });
  return d;
}
export function dropScrip(g, x, z, mult = 1) {
  const n = Math.max(1, Math.round((3 + g.L * 1.6) * mult * g.R.range(0.7, 1.3) * (1 + g.p.s.greed + g.heatLv * 0.1)));
  return drop(g, x, z, { k: 'scrip', n });
}
export function dropItem(g, x, z, o = {}) {
  const ilvl = clamp(g.coop ? g.hero.lv : Math.max(g.L, 1), 1, 99);
  const code = makeItem(g.R, ilvl + (g.R() < 0.3 ? 1 : 0), { find: g.p.s.find + g.heatLv * 0.12, ...o });
  if (code[2] >= 4) g.pity = 0;
  return drop(g, x, z, { k: 'item', code });
}
export function collect(g, d, manual) {
  const h = g.hero, p = g.p;
  if (d.k === 'scrip') { earn(h, 'scrip', d.n); g.stats.scrip += d.n; if (has(g, 'scavenger')) { p.moxie = Math.min(p.s.maxMoxie, p.moxie + 2); heal(g, p.s.maxHp * 0.01); } }
  else if (d.k === 'scrap' || d.k === 'gilt') earn(h, d.k, d.n);
  else if (d.k === 'gem') addGem(h, d.id);
  else if (d.k === 'orb') heal(g, p.s.maxHp * 0.12);
  else if (d.k === 'cache') { earn(h, 'scrip', d.n); g.lost = null; }
  else if (d.k === 'item') {
    const up = compare(h, d.code) > 0;
    if (!manual && d.code[2] <= g.autoSalvage && !up) { const v = salvageValue(item(d.code)); earn(h, 'scrap', v.scrap); d.salvaged = true; }
    else if (!addItem(h, d.code)) {
      if (!manual && d.code[2] <= 1 && !up) { earn(h, 'scrap', salvageValue(item(d.code)).scrap); d.salvaged = true; }
      else { if (g.t - (g.fullAt || -9) > 4) { g.fullAt = g.t; emit(g, 'full'); } d.fly = false; d.wait = 2; return false; }
    }
    if (!d.salvaged) g.stats.items++;
    d.up = up;
  }
  d.gone = true;
  emit(g, 'pickup', { k: d.k, n: d.n, code: d.code, id: d.id, up: d.up, salvaged: d.salvaged, x: p.x, z: p.z });
  return true;
}

// ---------- interaction ----------
export function nearestUse(g) {
  const p = g.p; let best = null, bd = T.loot.interactM;
  const test = (o, k, pad = 0) => { const d = dist(o, p) - pad; if (d < bd) { bd = d; best = { o, k }; } };
  for (const c of g.chests) if (!c.open) test(c, 'chest');
  for (const s of g.shrines) if (!s.used) test(s, 'shrine');
  for (const n of g.notes) if (!n.read) test(n, 'note');
  test(g.lv.exit, 'exit', 1.2);
  for (const d of g.drops) if (d.k === 'item' && d.wait > 0) test(d, 'item', -0.8);
  return best;
}
export function interact(g, u = nearestUse(g)) {
  if (!u) return false;
  const { o, k } = u, p = g.p;
  if (k === 'chest') openChest(g, o);
  else if (k === 'shrine') {
    const S = SHRINES[o.kind]; o.used = true;
    if (S.buff) applyBuff(g, 'shrine' + S.id, S.buff, 45, S.name);
    if (S.heal) { heal(g, p.s.maxHp, false); p.flasks = flaskMax(g, p.s); addBarrier(g, 0.3, 30); }
    if (S.scrip) { for (let i = 0; i < 6; i++) dropScrip(g, o.x, o.z, 2); if (g.R() < 0.35 && !g.coop) ambush(g, o, 3); }
    emit(g, 'shrine', { x: o.x, z: o.z, name: S.name, desc: S.desc, color: S.color });
  } else if (k === 'note') {
    o.read = true; const first = !(g.hero.lore & (1 << o.id)); g.hero.lore |= 1 << o.id;
    if (first && gainXp(g.hero, 20 + g.L * 8)) { refresh(g); emit(g, 'levelup', { lv: g.hero.lv, x: p.x, z: p.z }); }
    emit(g, 'note', { id: o.id, title: LORE[o.id][0], text: LORE[o.id][1] });
  } else if (k === 'exit') {
    if (!g.open) { emit(g, 'locked', { need: g.lv.boss ? 'Defeat ' + g.boss.name : `Clear ${Math.ceil(T.coop.clearRatio * 100)}% of the floor` }); return true; }
    if (g.net?.live) g.net.descend(); else finishFloor(g);
  } else if (k === 'item') { if (!collect(g, o, true)) return false; }
  return true;
}
export function ambush(g, o, n) {
  const pool = g.lv.foes.filter(f => !f.boss); if (!pool.length) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, q = nearestOpen(g.lv, o.x + Math.cos(a) * 4, o.z + Math.sin(a) * 4);
    const e = spawnFoe(g, g.R.pick(pool).id, q.x, q.z); wake(g, e); emit(g, 'spawn', { x: q.x, z: q.z });
  }
}
export function openChest(g, c, remote) {
  if (c.open) return;
  c.open = true; g.stats.chests++;
  if (!remote) g.net?.chest?.(c.i);
  emit(g, 'chest', { x: c.x, z: c.z, tier: c.tier, i: c.i });
  if (remote && dist(c, g.p) > 30) return;
  const n = [1, 2, 4][c.tier];
  for (let i = 0; i < n; i++) dropItem(g, c.x, c.z, { min: c.tier ? (c.tier === 2 ? 2 : 1) : 0, boost: 0.4 + c.tier });
  for (let i = 0; i < 2 + c.tier * 2; i++) dropScrip(g, c.x, c.z, 1.5);
  drop(g, c.x, c.z, { k: 'scrap', n: 2 + c.tier * 3 });
  if (g.R() < 0.25 + c.tier * 0.3) drop(g, c.x, c.z, { k: 'gem', id: randGem(g) });
  if (c.tier === 2 || g.R() < 0.08) drop(g, c.x, c.z, { k: 'gilt', n: 1 + c.tier });
}
export function floorScore(g) {
  const s = g.stats;
  return Math.round((s.kills * 10 + s.elites * 50 + s.chests * 15 + (g.lv.boss ? 500 : 100) + Math.max(0, 300 - s.time)) * (1 + g.floor * 0.25) * (1 + g.heatLv * 0.15));
}
export function finishFloor(g) {
  if (g.done) return;
  for (const d of g.drops) if (!d.gone && d.k !== 'item' && d.k !== 'orb') collect(g, d);
  for (const d of g.drops) if (!d.gone && d.k === 'item' && dist(d, g.p) < 12) collect(g, d);
  g.drops = [];
  g.done = true; g.score = Math.min(9_999_999, floorScore(g));
  const h = g.hero;
  // Co-op progress counts only when the floor was within reach anyway.
  if (!g.coop || g.floor <= h.cleared + 1) h.cleared = Math.max(h.cleared, g.floor);
  h.runs = Math.min(1e9, h.runs + 1); h.best = Math.max(h.best, g.score);
  clearInput(g);
  emit(g, 'descend', { score: g.score, floor: g.floor });
}

// ---------- damage in ----------
export function hurtPlayer(g, dmg, src, o = {}) {
  const p = g.p, C = T.combat;
  if (p.dead || g.done || g.god || g.waiting) return 0;
  if (p.iframe > 0) {
    if (!o.dot && g.t - p.dodgeAt < T.dodge.perfectWindowSec && g.t - (p.perfectAt || -9) > 1) {
      p.perfectAt = g.t; p.moxie = Math.min(p.s.maxMoxie, p.moxie + T.dodge.perfectMoxie);
      applyBuff(g, 'perfect', { dmgPct: 0.25, atkSpd: 0.2 }, 3, 'Perfect dodge');
      emit(g, 'perfect', { x: p.x, z: p.z });
    }
    return 0;
  }
  if (!o.dot && !o.heavy && p.mercy > 0) return 0;
  if (!o.dot && g.R() < clamp(stat(g, 'evade'), 0, 0.6)) { emit(g, 'evade', { x: p.x, z: p.z }); return 0; }
  let dr = stat(g, 'dr') + (has(g, 'bulwark') && p.still > 0.5 ? 0.3 : 0) + (p.rampageT > 0 ? 0.3 : 0);
  dmg *= (1 - p.s.mitigation) * (1 - clamp(dr, -0.5, 0.8));
  if (o.hazard || (o.el && o.el !== 'phys')) dmg *= 1 - p.s.resist * (o.hazard ? 1 : 0.5);
  if (src?.st) for (const k in src.st) if (STATUS[k].weak) dmg *= 1 - STATUS[k].weak;
  dmg = Math.max(1, dmg);
  if (src?.mods?.some(m => m.vamp) && src.hp > 0 && !g.net) src.hp = Math.min(src.maxHp, src.hp + src.maxHp * 0.05);
  p.lastHurt = g.t;
  if (p.barrier > 0) { const a = Math.min(p.barrier, dmg); p.barrier -= a; dmg -= a; if (dmg <= 0) { emit(g, 'absorb', { x: p.x, z: p.z }); return 0; } }
  const max = p.s.maxHp;
  if (dmg >= p.hp) {
    if (has(g, 'cheatDeath') && g.t - p.cheatAt > 90) { p.cheatAt = g.t; p.hp = max * 0.4; p.iframe = 1.5; emit(g, 'proc', { text: 'Bailed out!' }); emit(g, 'nova', { x: p.x, z: p.z, r: 5, el: 'phys' }); hurtArea(g, p.x, p.z, 5, 1, 'phys', { knock: 3 }); return 0; }
    if (T.switches.lastSliver && p.hp > max * C.sliverRatio && g.t - p.sliverAt > C.sliverCooldownSec) { p.sliverAt = g.t; dmg = p.hp - 1; }
  }
  p.hp -= dmg; g.stats.taken += dmg;
  if (!o.dot) {
    p.mercy = C.mercySec; p.hitsTaken++;
    if (src && src.hp > 0 && src.d) {
      const th = stat(g, 'thorns'); if (th > 0) damageFoe(g, src, (p.s.power * th + dmg * th) , { el: 'phys', quiet: false, proc: true });
    }
    if (has(g, 'thornNova') && p.hitsTaken % 5 === 0) { emit(g, 'nova', { x: p.x, z: p.z, r: 5, el: 'sonic' }); hurtArea(g, p.x, p.z, 5, 1.5, 'sonic', { st: 'stun', stc: 1, std: 1.5, proc: true }); }
    if (o.knock && src) { const a = angleTo(src, p); p.kx = Math.sin(a) * o.knock * 6; p.kz = Math.cos(a) * o.knock * 6; }
  }
  emit(g, 'hurt', { n: Math.round(dmg), x: p.x, z: p.z, fx: src?.x, fz: src?.z, dot: !!o.dot, heavy: !!o.heavy });
  if (p.hp <= 0) down(g, src?.name || o.name || 'the bunker');
  return dmg;
}

function down(g, cause) {
  const p = g.p;
  p.hp = 0; p.dead = true; p.downT = 0; p.revive = 0; p.cause = cause; p.act = null; p.y = 0; p.buf = null; p.vx = p.vz = 0;
  clearInput(g);
  g.hero.deaths++;
  for (const e of g.foes) releaseToken(g, e);
  emit(g, 'down', { x: p.x, z: p.z, cause });
}
export function revive(g, frac = 0.5) {
  const p = g.p; if (!p.dead) return;
  p.dead = false; p.hp = p.s.maxHp * frac; p.iframe = 2; p.buffs = []; p.hot = [];
  emit(g, 'revive', { x: p.x, z: p.z });
}
// Solo: get back up at the entrance and drop half the floor's takings where you fell.
export function respawn(g) {
  const p = g.p; if (!p.dead) return;
  const lostN = Math.floor(Math.min(g.hero.scrip, g.stats.scrip * T.death.dropRatio));
  g.drops = g.drops.filter(d => d.k !== 'cache');
  if (lostN > 0) { earn(g.hero, 'scrip', -lostN); g.stats.scrip -= lostN; g.lost = drop(g, p.x, p.z, { k: 'cache', n: lostN }); }
  p.x = g.lv.start.x; p.z = g.lv.start.z;
  revive(g, 1); p.flasks = flaskMax(g, p.s); p.moxie = p.s.maxMoxie; p.cds = [0, 0, 0, 0];
  g.teles.length = 0; g.shots.length = 0; g.zones = g.zones.filter(z => !z.foe);
  for (const e of g.foes) if (e.hp > 0) {
    if (e.add) { e.hp = 0; e.dead = true; continue; }
    if (g.net?.live) { releaseToken(g, e); e.state = 'chase'; e.tele = null; e.under = false; continue; }
    e.awake = false; e.state = 'idle'; e.x = e.hx; e.z = e.hz; e.st = {}; e.tele = null; e.under = false; e.kx = e.kz = 0;
    e.hp = e.boss ? e.maxHp : Math.min(e.maxHp, e.hp + e.maxHp * 0.5); if (e.boss) { e.phase = 1; }
  }
  for (const m of g.minions) if (!m.static) { m.x = p.x + 1; m.z = p.z; }
  for (const a of g.allies) if (!a.remote) { a.x = p.x; a.z = p.z; a.dead = false; a.hp = a.maxHp; a.tgt = null; }
}

// ---------- movement orders ----------
export function moveTo(g, x, z, goal = null) {
  const p = g.p; if (p.dead) return;
  const q = nearestOpen(g.lv, x, z);
  p.path = findPath(g.lv, p.x, p.z, q.x, q.z); p.goal = goal; p.repath = 0.4;
  if (!p.path.length) p.path = null;
}

function reveal(g) {
  const lv = g.lv, cx = Math.floor(g.p.x / TILE), cz = Math.floor(g.p.z / TILE);
  for (let z = cz - 7; z <= cz + 7; z++) for (let x = cx - 7; x <= cx + 7; x++) if (x >= 0 && z >= 0 && x < lv.N && z < lv.N && (x - cx) ** 2 + (z - cz) ** 2 < 50) g.explored[z * lv.N + x] = 1;
}

// ---------- main step ----------
export function step(g, dt = STEP) {
  if (g.done) return;
  g.t += dt; g.stats.time += dt;
  const p = g.p;
  for (let i = g.timers.length - 1; i >= 0; i--) { const t = g.timers[i]; if (t && (t.t -= dt) <= 0) { g.timers.splice(i, 1); t.fn(); } }
  updatePlayer(g, dt);
  g.flowT -= dt;
  const cell = Math.floor(p.z) * g.lv.M + Math.floor(p.x);
  if (!g.flow || (g.flowT <= 0 && cell !== g.flowAt)) { g.flow = flowField(g.lv, p.x, p.z, g.flow, 44); g.flowAt = cell; g.flowT = 0.3; reveal(g); }
  updateFoes(g, dt);
  updateTeles(g, dt);
  updateMinions(g, dt);
  updateAllies(g, dt);
  updateShots(g, dt);
  updateZones(g, dt);
  updateOrbs(g, dt);
  updateDrops(g, dt);
  if (g.foes.length > 0 && (g.gcT = (g.gcT || 0) - dt) <= 0) { g.gcT = 2; g.foes = g.foes.filter(f => !f.dead || f.boss || f.warden); }
}

function updatePlayer(g, dt) {
  const p = g.p, s = p.s, M = T.move, C = T.combat, I = g.input;
  if (p.dead) {
    p.downT += dt;
    if (g.allies.length) {
      const near = g.allies.some(a => !a.dead && !a.away && dist(a, p) < T.death.reviveM);
      p.revive = near ? p.revive + dt / T.death.reviveSec : Math.max(0, p.revive - dt * 0.2);
      if (p.revive >= 1) revive(g, 0.5);
    }
    return;
  }
  // timers
  for (let i = 0; i < 4; i++) if (p.cds[i] > 0) p.cds[i] = Math.max(0, p.cds[i] - dt * (p.rampageT > 0 ? 2 : 1));
  if (p.dodgeN < s.dodges) { p.dodgeT += dt * (1 + Math.max(-0.5, s.dodgeCd)); if (p.dodgeT >= T.dodge.rechargeSec) { p.dodgeT = 0; p.dodgeN++; } } else { p.dodgeT = 0; p.dodgeN = Math.min(p.dodgeN, s.dodges); }
  p.iframe -= dt; p.mercy -= dt; p.flaskCd -= dt; p.comboT -= dt; p.chainT -= dt; p.streakT -= dt;
  if (p.chainT <= 0) p.chain = 0;
  if (p.rampageT > 0) { p.rampageT -= dt; if (p.rampageT <= 0) emit(g, 'rampageEnd'); }
  if (p.barrierT > 0 && (p.barrierT -= dt) <= 0) p.barrier = 0;
  p.moxie = Math.min(s.maxMoxie, p.moxie + C.moxieRegenPerSec * (1 + stat(g, 'moxieRegen')) * dt * (p.rampageT > 0 ? 3 : 1));
  if (!(g.heat & 32)) {
    let rg = s.regen + s.maxHp * C.hpRegenPerSec * 0.5;
    if (g.t - p.lastHurt > C.outOfCombatSec && !g.foes.some(f => f.awake && f.hp > 0 && dist(f, p) < 14)) rg += s.maxHp * C.restRegenPerSec;
    if (p.hp < s.maxHp) p.hp = Math.min(s.maxHp, p.hp + rg * dt);
  }
  for (const h of p.hot) { heal(g, h.rate * Math.min(dt, h.t)); h.t -= dt; }
  if (p.hot.length) p.hot = p.hot.filter(h => h.t > 0);
  for (const b of p.buffs) { b.t -= dt; if (b.mods.hot) heal(g, s.maxHp * b.mods.hot * dt); }
  if (p.buffs.some(b => b.t <= 0)) p.buffs = p.buffs.filter(b => b.t > 0);
  tickPowers(g, dt);

  // buffered and held input
  if (p.buf) {
    if (g.t - p.buf.t > C.bufferSec + (p.buf.a === 'attack' ? 0 : C.skillBufferExtraSec)) p.buf = null;
    else { I.aimOnce = p.buf.aim || null; const r = tryAct(g, p.buf.a); I.aimOnce = null; if (r !== 'busy') { if (r !== true) emit(g, 'refuse', { a: p.buf.a, why: r }); p.buf = null; } }
  }

  // steering
  let mx = I.mx, mz = I.mz; const mag = Math.hypot(mx, mz);
  if (mag > 0.05) { p.path = null; p.goal = null; if (mag > 1) { mx /= mag; mz /= mag; } }
  else {
    mx = mz = 0;
    if (p.goal) followGoal(g, dt);
    if (p.path) {
      const w = p.path[0], d = dist(w, p);
      if (d < (p.path.length > 1 ? 0.5 : M.arriveM)) { p.path.shift(); if (!p.path.length) p.path = null; }
      else { mx = (w.x - p.x) / d; mz = (w.z - p.z) / d; }
    }
  }
  if (!p.act || (p.act.fired && p.act.t >= p.act.dur)) {
    if (I.attack) tryAct(g, 'attack');
    else if (I.auto && !p.act && mag < 0.3 && !p.path) { const sk = s.basicSkill, reach = sk.kind === 'arc' ? sk.range + 0.6 : 9; const e = nearestFoe(g, p.x, p.z, reach, null, true); if (e && (e.awake || !e.boss)) tryAct(g, 'attack'); }
  }

  let speed = M.runMps * (1 + stat(g, 'moveSpd')) * (p.rampageT > 0 ? 1.2 : 1);
  for (const q of g.lv.pools) if (g.lv.stratum === 'spa' && Math.hypot(q.x - p.x, q.z - p.z) < q.r * 0.8) { speed *= M.waterSlowRatio; break; }

  const A = p.act;
  let tvx = mx * speed, tvz = mz * speed;
  if (A) {
    A.t += dt;
    if (A.kind === 'dodge' || A.kind === 'dash') {
      const sp = A.sp, ox = p.x, oz = p.z;
      moveBy(g.lv, p, A.dx * sp * dt, A.dz * sp * dt, p.r);
      A.tick?.(dt, ox, oz);
      p.vx = A.dx * speed * T.dodge.exitSpeedRatio; p.vz = A.dz * speed * T.dodge.exitSpeedRatio;
      if (A.t >= A.dur || Math.hypot(p.x - ox, p.z - oz) < sp * dt * 0.2) endAct(g);
      p.moving = 1; return;
    }
    if (A.kind === 'leap') { A.tick(dt); if (A.t >= A.dur) endAct(g); return; }
    if (!A.fired && A.t >= A.hitAt) { A.fired = true; A.fire(); }
    if (g.p.act !== A) return;
    A.tick?.(dt);
    if (A.slide > 0) { const k = Math.min(A.slide, 14 * dt); A.slide -= k; moveBy(g.lv, p, Math.sin(p.face) * k, Math.cos(p.face) * k, p.r); }
    const mvK = A.move ?? 0.15;
    tvx *= mvK; tvz *= mvK;
    if (A.t >= A.dur) endAct(g);
    else if (A.fired && A.basic && mag > 0.3 && !I.attack && A.t > A.hitAt + 0.08) endAct(g); // walk out of recovery
    else if (A.fired && !A.basic && A.kind === 'cast' && mag > 0.3 && A.t > A.dur * 0.6) endAct(g);
  }
  const cur = Math.hypot(p.vx, p.vz), tgt = Math.hypot(tvx, tvz);
  const rev = p.vx * tvx + p.vz * tvz < 0;
  const rate = (speed / (tgt < cur ? M.stopSec : M.accelSec)) * (rev ? M.turnMult : 1) * dt;
  const ddx = tvx - p.vx, ddz = tvz - p.vz, dl = Math.hypot(ddx, ddz);
  if (dl <= rate) { p.vx = tvx; p.vz = tvz; } else { p.vx += ddx / dl * rate; p.vz += ddz / dl * rate; }
  const kx = p.kx, kz = p.kz;
  if (p.vx || p.vz || kx || kz) {
    const ox = p.x, oz = p.z;
    moveBy(g.lv, p, (p.vx + kx) * dt, (p.vz + kz) * dt, p.r);
    // Corner slide: nudge past door frames when pushing straight at an edge.
    const want = Math.hypot(p.vx, p.vz) * dt, got = Math.hypot(p.x - ox, p.z - oz);
    if (want > 0.01 && got < want * 0.3 && mag > 0.3) {
      const nx = -p.vz / (want / dt), nz = p.vx / (want / dt), fx = p.vx / (want / dt), fz = p.vz / (want / dt);
      slide: for (const off of [M.cornerSlideM, M.cornerSlideM * 2]) for (const sgn of [1, -1]) {
        if (walkable(g.lv, p.x + nx * sgn * off + fx * 0.5, p.z + nz * sgn * off + fz * 0.5, p.r) && walkable(g.lv, p.x + nx * sgn * off, p.z + nz * sgn * off, p.r * 0.9)) { moveBy(g.lv, p, nx * sgn * want, nz * sgn * want, p.r); break slide; }
      }
    }
  }
  const kd = Math.exp(-12 * dt); p.kx *= kd; p.kz *= kd; if (Math.abs(p.kx) + Math.abs(p.kz) < 0.1) p.kx = p.kz = 0;
  const sp = Math.hypot(p.vx, p.vz);
  p.moving = sp / M.runMps;
  if (sp > 0.5) { p.still = 0; p.momentum = Math.min(1, p.momentum + dt * 0.5); if (!p.act) p.face = turn(p.face, Math.atan2(p.vx, p.vz), M.turnRadPerSec * dt); }
  else p.still += dt;
  // Soft body separation from foes.
  for (const e of g.foes) {
    if (e.hp <= 0 || e.under || !e.awake) continue;
    const dx = p.x - e.x, dz = p.z - e.z, m = e.r + p.r * 0.8;
    if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
    const d = Math.hypot(dx, dz);
    if (d < m && d > 0.01) { const push = (m - d) * (e.boss || e.d.speed === 0 ? 1 : 0.35); moveBy(g.lv, p, dx / d * push, dz / d * push, p.r); }
  }
}

function followGoal(g, dt) {
  const p = g.p, G = p.goal;
  if (G.foe) {
    const e = G.foe; if (e.hp <= 0) { p.goal = null; p.path = null; return; }
    const sk = p.s.basicSkill, reach = sk.kind === 'arc' ? sk.range + e.r * 0.6 : Math.min(9, sk.range);
    if (dist(e, p) <= reach && los(g.lv, p.x, p.z, e.x, e.z)) {
      p.path = null;
      if (!p.act) { g.input.aimOnce = { x: e.x, z: e.z, e }; tryAct(g, 'attack'); g.input.aimOnce = null; if (!G.hold) p.goal = null; }
      return;
    }
    if ((p.repath -= dt) <= 0) moveTo(g, e.x, e.z, G);
  } else if (G.use) {
    const u = nearestUse(g);
    if (u && u.o === G.use) { p.goal = null; p.path = null; interact(g, u); }
    else if (!p.path) p.goal = null;
  }
}

function updateDrops(g, dt) {
  const p = g.p, mag = T.loot.magnetM * (1 + p.s.pickup);
  let any = false;
  for (const d of g.drops) {
    d.t += dt;
    if (d.t < 0.45) { const u = d.t / 0.45; d.x = d.sx + (d.tx - d.sx) * u; d.z = d.sz + (d.tz - d.sz) * u; continue; }
    if (d.gone) { any = true; continue; }
    if (p.dead) continue;
    if (d.wait > 0) { d.wait -= dt; if (dist(d, p) < 3 && g.hero.bag.length >= T.loot.bagSize) d.wait = 1; continue; }
    const dd = dist(d, p);
    if (d.k === 'cache') { if (dd < 1.8) { collect(g, d); any = true; } continue; }
    const reach = d.k === 'item' ? Math.max(T.loot.pickupM, mag * 0.75) : d.k === 'orb' ? (p.hp < p.s.maxHp ? mag : 0) : mag;
    if (!d.fly && dd < reach && d.t > 0.6) { d.fly = true; d.ft = 0; d.fx = d.x; d.fz = d.z; }
    if (d.fly) {
      d.ft += dt / T.loot.flySec; const u = Math.min(1, d.ft) ** 2;
      d.x = d.fx + (p.x - d.fx) * u; d.z = d.fz + (p.z - d.fz) * u;
      if (d.ft >= 1) { collect(g, d); any = true; }
    }
  }
  if (any) g.drops = g.drops.filter(d => !d.gone);
}
