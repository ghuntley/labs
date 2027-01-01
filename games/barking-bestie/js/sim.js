// The whole idle simulation. No DOM. State `s` is plain data; `a` is the transient arena.
import { T, E, SW } from './tuning.js';
import * as C from './content.js';
import { bossInfo } from './bosses.js';
import { clamp, cap, rng, fmt } from './util.js';

// ---------------------------------------------------------------- layout of bars and items
export const BARS = [];
const bar = (g, i, res) => { BARS.push({ g, i, res, id: BARS.length }); return BARS.length - 1; };
export const B = {
  train: C.TRAINING.map((_, i) => bar('train', i, 0)),
  forge: C.FORGE.map((_, i) => bar('forge', i, 0)),
  forgeUp: C.FORGE.map((_, i) => bar('forgeUp', i, 0)),
  stash: [bar('stash', 0, 0), bar('stash', 1, 1)],
  drool: C.RITUALS.map((_, i) => bar('drool', i, 1)),
  tape: [bar('tape', 0, 0), bar('tape', 1, 1)],
  bgu: C.BGU.map((b, i) => bar('bgu', i, b.res)),
  wish: [bar('wish', 0, 0), bar('wish', 1, 1)],
};
const PERSIST = new Set(['bgu', 'wish']);

export const NSET = C.SETS.length * 6;
export const ITEMS = [];
C.SETS.forEach((s, z) => s.pieces.forEach((name, slot) => ITEMS.push({ id: ITEMS.length, name, set: z, slot, spec: s.spec })));
C.FIENDS.forEach((f, i) => ITEMS.push({ id: ITEMS.length, name: f.relic, set: -1, fiend: i, slot: 5, spec: f.spec }));
export const TAG = ITEMS.length;
ITEMS.push({ id: TAG, name: 'Lost Dog Tag', set: -1, slot: 5, spec: 'treat', tag: true });

// Weight of each special stat on gear, per zone step.
const SPEC = { kibble: 0.12, zpow: 0.06, drop: 0.05, mpow: 0.06, zcap: 0.06, tuf: 0.02, pow: 0.02, treat: 0.03, tape: 0.1, claw: 0.05, boss: 0.3, bgu: 0.1, spawn: 0.04, woof: 0.4, hunt: 0.1 };
const SLOT_W = [[0.8, 1.2], [0.6, 1.6], [1, 1], [1.1, 0.9], [1.8, 0.4], [0.9, 0.9]];

export const FEAT = Object.fromEntries(C.FEATURES.map((f, i) => [f.id, i]));
export const COUNTERS = ['kills', 'rebirths', 'fiends', 'perfects', 'dodges', 'frenzies', 'barks', 'holes', 'fruits', 'quests', 'mixes', 'raids', 'gifts', 'pets', 'saves', 'bossKills', 'deaths', 'elites', 'drops', 'nukes'];

// Difficulty in growth steps. The ladder steepens as more systems come online.
export const bossSteps = n => (n - 1) + E.steep * Math.max(0, n - E.steepFrom) + E.steep2 * Math.max(0, n - E.steep2From);
export const zoneStat = z => E.zoneBase * E.zoneGrowth ** z;
// Monsters outgrow raw gear so that later zones ask for mastery and multipliers.
export const mobStat = z => zoneStat(z) * (1 + E.mobCreep) ** (Math.max(0, z - 1) + Math.max(0, z - 4) * 1.2);
export const zoneKibble = z => 10 * E.kibbleGrowth ** z;
export const zoneForBoss = n => { let z = 0; C.ZONES.forEach((Z, i) => { if (n >= Z.boss) z = i; }); return z; };

const zeros = n => new Array(n).fill(0);

export function freshState(breed = 0) {
  return {
    v: 1, breed, time: 0, savedAt: 0,
    // run
    run: 0, boss: 0, woof: 1, prevBoss: 0, prevTime: 1, kibble: 0, bestDrop: 0, drool: 0,
    res: [E.zCap, 0], alloc: zeros(BARS.length), lv: zeros(BARS.length), pr: zeros(BARS.length),
    spells: zeros(C.SPELLS.length), tapeSel: 0, holeN: 0, scruffT: zeros(C.SCRUFFS.length),
    // permanent
    best: 0, bestD: [0, 0, 0], diff: 0, maxDiff: 0, treats: 0, treatsAll: 0, woofBest: 1,
    caps: zeros(C.TRAINING.length), skills: 0, feat: 0,
    shop: zeros(C.SHOP.length), perks: zeros(C.PERKS.length), quirks: zeros(C.QUIRKS.length),
    item: new Array(ITEMS.length).fill(-1), polish: zeros(ITEMS.length), eq: new Array(6).fill(-1),
    load: [new Array(6).fill(-1), new Array(6).fill(-1), new Array(6).fill(-1)],
    chew: 0, tag: 0, daycare: [-1, -1, -1, -1], dayT: 0,
    zone: 0, fiendKills: zeros(C.FIENDS.length), fiendCd: zeros(C.FIENDS.length),
    holeCd: 0, tower: 0, towerBest: 0, claws: 0,
    chal: -1, chalT: 0, chals: zeros(C.CHALLENGES.length),
    seeds: 0, fruitT: zeros(C.FRUITS.length), fruitTier: zeros(C.FRUITS.length), fruitN: zeros(C.FRUITS.length),
    dig: zeros(C.DIGGERS.length), digOn: 0, scruffOn: 0, scruffP: zeros(C.SCRUFFS.length),
    qp: 0, quest: { z: 0, need: 0, got: 0, major: 0 }, majors: 1, majorT: 0,
    deck: [], mixT: 0, mixB: zeros(C.MIX_STATS.length),
    wish: zeros(C.WISHES.length), wishSel: 0, wishP: 0,
    ach: 0, n: Object.fromEntries(COUNTERS.map(k => [k, 0])),
    auto: { train: 1, pounce: 1, skills: 1, fiend: 0, equip: 1, frenzy: 0 },
    seen: 0,
  };
}

// Advance a linearly-costed bar. Returns levels gained.
function advance(s, id, work, c, limit = Infinity) {
  if (!(work > 0) || !(c > 0)) return 0;
  const L = s.lv[id];
  let total = c * ((L * (L + 1)) / 2 + s.pr[id] * (L + 1)) + work;
  let nL = Math.floor((Math.sqrt(1 + (8 * total) / c) - 1) / 2);
  if (nL < L) nL = L;
  // guard float error
  if (c * ((nL * (nL + 1)) / 2) > total && nL > L) nL--;
  if (nL - L > limit) { nL = L + limit; s.lv[id] = nL; s.pr[id] = 0; return limit; }
  s.lv[id] = nL;
  s.pr[id] = clamp((total - (c * nL * (nL + 1)) / 2) / (c * (nL + 1)), 0, 0.999999);
  return nL - L;
}

export function timeFactor(sec) {
  const m = sec / 60;
  // Jumps reward patience; 1.0 at ten minutes.
  if (m < 1) return 0.05 * m;
  let i = 0; while (i + 1 < JUMPS.length && m >= JUMPS[i + 1][0]) i++;
  const [at, f] = JUMPS[i], nx = JUMPS[i + 1];
  // Creep 40% of the way to the next step, then jump.
  return nx ? f + (nx[1] - f) * 0.4 * ((m - at) / (nx[0] - at)) : f * (1 + Math.min(m - at, 1380) * 0.004);
}
const JUMPS = [[1, 0.15], [2, 0.3], [3, 0.45], [5, 0.65], [7, 0.82], [10, 1], [15, 1.25], [20, 1.45], [30, 1.8], [60, 2.6]];
export const nextTimeJump = sec => JUMPS.find(([t]) => t * 60 > sec)?.[0];

const soft = (L, per, s) => (!s || L <= s ? L * per : s * per + Math.sqrt(L - s) * Math.sqrt(s) * per * 0.5);

export class Game {
  constructor(state, seed = 1) {
    this.s = state ?? freshState();
    this.r = rng(seed);
    this.ev = [];
    this.quiet = false;
    this.ext = { pack: 0, howl: false }; // bonuses from the pack
    this.dirty = true;
    this.m = {};
    this.a = this.freshArena();
    this.slowT = 0; this.trollT = 45; this.calcT = 0;
    this.unlockCheck(true);
    this.calc();
    this.a.hp = 1;
  }
  freshArena() {
    return { mode: 'hunt', foe: null, hp: 1, wait: 0.6, atkT: 0.5, gcd: 0, cd: zeros(C.SKILLS.length), buf: -1, bufT: 0,
      buffs: { puff: 0, howl: 0, charge: 0, hex: 0 }, barkCd: 0, combo: 0, comboT: 0, dodgeCd: 0, dodgeT: -9, hype: 0, frenzy: 0,
      ko: 0, inv: 0, sliver: true, pity: 0, clock: 0, chain: false, floorKills: 0, back: 'hunt', queue: [], raid: null, lastHit: null, idle: 0 };
  }
  emit(type, d = {}) { if (!this.quiet && this.ev.length < 200) this.ev.push({ type, ...d }); }

  // ------------------------------------------------------------ unlocks
  has(f) { return ((this.s.feat >> FEAT[f]) & 1) === 1; }
  chal(id) { return this.s.chal >= 0 && C.CHALLENGES[this.s.chal].id === id; }
  get D() { return C.DIFFS[this.s.diff]; }
  unlockCheck(silent) {
    const s = this.s;
    C.FEATURES.forEach((f, i) => {
      if (this.has(f.id)) return;
      const ok = f.fiend !== undefined ? s.fiendKills[f.fiend] > 0 : s.best >= f.boss;
      if (!ok) return;
      s.feat |= 1 << i; this.dirty = true;
      if (f.id === 'stash') s.res[1] = Math.max(s.res[1], E.mCap * 0.5);
      if (f.id === 'grove') { s.fruitTier[0] = Math.max(1, s.fruitTier[0]); s.seeds += 5; }
      if (f.id === 'scruff' && !s.scruffOn) s.scruffOn = 1;
      if (f.id === 'fetch') this.newQuest(true);
      if (f.id === 'mix') { this.addMix(); this.addMix(); }
      if (!silent && f.boss !== 0) this.emit('unlock', { id: f.id, name: f.name });
    });
  }
  hasSkill(i) { return ((this.s.skills >> i) & 1) === 1; }
  zoneOpen(z) { return this.has('hunt') && this.s.best >= C.ZONES[z].boss; }
  fiendOpen(i) { return this.s.best >= C.FIENDS[i].boss; }

  // ------------------------------------------------------------ derived stats
  shopN(id) { return this.s.shop[C.SHOP.findIndex(x => x.id === id)]; }
  perkN(id) { return this.s.perks[C.PERKS.findIndex(x => x.id === id)]; }
  setCount(z) { let n = 0; for (const e of this.s.eq) if (e >= 0 && ITEMS[e].set === z) n++; return n; }
  mastered(z) { for (let i = 0; i < 6; i++) if (this.s.item[z * 6 + i] < E.itemMax) return false; return true; }
  itemStats(id, lvOverride) {
    const it = ITEMS[id], L = lvOverride ?? Math.max(0, this.s.item[id]);
    const q = (1 + L / 100) * (1 + this.s.polish[id] / 200);
    if (it.tag) {
      // The tag grows with every ascension but never outruns the zones you have opened.
      const t = this.s.tag, base = t ? zoneStat(Math.min(t * 1.3, zoneForBoss(this.s.best) + 0.3)) * E.gearW * (0.8 + t * 0.06) * q : 2 + L / 10;
      return { pow: base, tuf: base, spec: t ? { treat: 0.06 * t * q, hunt: 0.06 * t * q, boss: 0.5 * t * t * q } : {} };
    }
    const [wp, wt] = SLOT_W[it.slot];
    if (it.fiend !== undefined) {
      const z = C.FIENDS[it.fiend].zone, base = zoneStat(z + 0.6) * E.gearW * 1.3 * q;
      return { pow: base, tuf: base, spec: { [it.spec]: SPEC[it.spec] * 3 * q * (1 + it.fiend * 0.25) } };
    }
    const base = zoneStat(it.set) * E.gearW * q;
    const grow = ['boss', 'kibble', 'woof', 'tape'].includes(it.spec) ? 1 + it.set * 0.6 : 1 + it.set * 0.12;
    return { pow: base * wp, tuf: base * wt, spec: { [it.spec]: SPEC[it.spec] * grow * q } };
  }
  slots() { return 1 + this.perkN('p_s') + (this.s.best >= 60 ? 1 : 0) + (this.s.best >= 90 ? 1 : 0); }

  calc() {
    const s = this.s, m = {};
    for (const k in STATS_ALL) m[k] = 0;
    const add = (fx, k = 1) => { for (const key in fx) m[key] += fx[key] * k; };
    add(C.BREEDS[s.breed].fx);
    let gp = 0, gt = 0;
    if (!this.chal('nogear')) {
      for (const e of s.eq) if (e >= 0) { const st = this.itemStats(e); gp += st.pow; gt += st.tuf; add(st.spec); }
      C.SETS.forEach((S, z) => { const n = this.setCount(z); if (n >= 3) add(S.b3); if (n >= 6) add(S.b6); });
    }
    C.SETS.forEach((S, z) => { if (this.mastered(z)) add(S.master); });
    if (!this.chal('nobgu')) C.BGU.forEach((b, i) => { m[b.stat] += soft(s.lv[B.bgu[i]], b.per, b.soft); });
    C.PERKS.forEach((p, i) => add(p.fx, s.perks[i]));
    C.QUIRKS.forEach((p, i) => add(p.fx, s.quirks[i]));
    C.WISHES.forEach((p, i) => add(p.fx, s.wish[i]));
    C.CHALLENGES.forEach((p, i) => add(p.fx, s.chals[i]));
    C.FRUITS.forEach((f, i) => { if (f.stat) m[f.stat] += f.per * s.fruitN[i]; });
    C.MIX_STATS.forEach((k, i) => { m[k] += s.mixB[i]; });
    C.SPELLS.forEach((sp, i) => { m[sp.stat] += this.spellVal(i); });
    C.SCRUFFS.forEach((sc, i) => { m[sc.stat] += this.scruffVal(i); });
    m.hunt += 0.1 * this.shopN('gym');
    const achN = this.achCount();
    m.treat += achN * 0.01; m.boss += achN * 0.05;
    // pack
    m.packMult = 1 + 0.05 * Math.min(7, this.ext.pack);
    if (this.ext.howl) { m.zpow += 0.5; m.mpow += 0.5; m.kibble += 1; m.drop += 0.5; }
    if (this.giftT > 0) { m.zpow += 0.25; m.mpow += 0.25; }
    this.m = m;
    // Diggers only work while the Time Kennel can pay for them.
    this.funded = false;
    if (this.has('dig') && s.digOn) {
      const gross = this.gpsGross(1 + m.kibble);
      if (gross > 0 && gross >= this.drain()) { this.funded = true; C.DIGGERS.forEach((d, i) => { if ((s.digOn >> i) & 1 && s.dig[i]) m[d.stat] += this.digVal(i); }); }
    }

    const D = this.D;
    const st = this.st = {};
    st.cap = [cap((E.zCap + 500 * this.shopN('zcap')) * (1 + m.zcap)), this.has('stash') ? cap((E.mCap + 250 * this.shopN('mcap')) * (1 + m.mcap)) : 0];
    st.reg = [(E.zRegen + 50 * this.shopN('zreg')) * (1 + m.zreg) * (1 + m.zcap * 0.5), this.has('stash') ? (E.mRegen + 20 * this.shopN('mreg')) * (1 + m.mreg) * (1 + m.mcap * 0.5) : 0];
    st.pow = [(E.zPower + this.shopN('zpow')) * (1 + m.zpow), (E.mPower + this.shopN('mpow')) * (1 + m.mpow)];
    // boss stats
    let bite = 20, grit = 20;
    C.TRAINING.forEach((t, i) => { const v = t.base * s.lv[B.train[i]] ** E.trainExp; if (t.side) grit += v; else bite += v; });
    st.forge = this.forgeMult(); st.tape = this.tapeMult();
    st.earned = cap(st.forge * st.tape * (1 + m.boss) * 1.35 ** this.shopN('rich'));
    if (D.amp !== 1) st.earned = cap(st.earned ** D.amp);
    st.bossMult = cap(s.woof * st.earned * m.packMult);
    st.baseBite = bite; st.baseGrit = grit;
    st.bite = cap(bite * st.bossMult); st.grit = cap(grit * st.bossMult);
    // hunt stats
    const hm = (1 + m.hunt) * m.packMult;
    st.power = cap((E.zoneBase * 0.8 + gp) * hm * (1 + m.pow)); st.tough = cap((E.zoneBase * 0.8 + gt) * hm * (1 + m.tuf));
    st.hpMult = 1 + m.hp;
    st.kibble = (1 + m.kibble) * D.reward ** 0.5; st.drop = 1 + (m.drop < 3 ? m.drop : 3 + Math.sqrt(m.drop - 3) * 1.5); st.treat = (1 + m.treat) * D.reward;
    st.spawn = Math.max(T.spawnDelayMinSec, T.spawnDelaySec / (1 + m.spawn));
    st.crit = Math.min(0.75, 0.05 + m.crit); st.cdr = Math.min(0.5, m.cdr);
    st.gps = this.gps();
    this.dirty = false;
    return st;
  }

  // ------------------------------------------------------------ economy formulas
  trainCap(i) { return Math.max(1, Math.ceil(C.TRAINING[i].cap * E.trainCapCut ** this.s.caps[i])); }
  trainOpen(i) { return i < 2 || this.s.lv[B.train[i - 2]] >= C.TRAINING[i].need; }
  forgeOpen(i) { return this.has('forge') && !this.chal('noforge') && this.s.boss >= C.FORGE[i].boss; }
  forgeCost(i, up) { const k = zoneKibble(zoneForBoss(C.FORGE[i].boss)); return k * (up ? 300 : 12); }
  forgeWork(i, up) { return E.forgeWork * E.forgeWorkGrow ** i * (up ? 20 : 1) * this.D.cost; }
  forgeVal(i) {
    const L = this.s.lv[B.forge[i]], U = this.s.lv[B.forgeUp[i]];
    return L ? (L ** 0.9) * E.forgeVal * E.forgeGrow ** i * (1 + U * 0.5) : 0;
  }
  forgeMult() { if (this.chal('noforge')) return 1; let t = 0; for (let i = 0; i < C.FORGE.length; i++) t += this.forgeVal(i); return cap(1 + t * (1 + (this.m.forge || 0))); }
  stashWork() { return E.stashWork * this.D.cost; }
  stashCost() { return 300; }
  gpsGross(km) {
    const s = this.s; if (!this.has('stash')) return 0;
    const a = s.lv[B.stash[0]], b = s.lv[B.stash[1]];
    if (!a) return 0;
    return cap(Math.max(s.bestDrop, 5) * 0.1 * a ** 0.6 * (1 + b) ** 0.6 * (1 + this.m.stash) * (km ?? this.st?.kibble ?? 1));
  }
  digDrain(i, L = this.s.dig[i]) { return L ? this.digCost(i, L - 1) * 0.002 : 0; }
  digCost(i, L = this.s.dig[i]) { return zoneKibble(6) * 200 * 6 ** L * (1 + i * 0.3); }
  digVal(i, L = this.s.dig[i]) { const d = C.DIGGERS[i]; return ['boss', 'woof'].includes(d.stat) ? d.per * (1.45 ** L - 1) : d.per * L; }
  drain() { let t = 0; if (this.has('dig')) for (let i = 0; i < C.DIGGERS.length; i++) if ((this.s.digOn >> i) & 1) t += this.digDrain(i); return t; }
  gps() { return Math.max(0, this.gpsGross() - (this.funded ? this.drain() : 0)); }
  ritOpen(i) { return this.has('drool') && (i === 0 || this.s.best >= 14 + i * 11); }
  ritCost(i) { return 1500 * 60 ** i; }
  ritWork(i) { return E.ritWork * 6 ** i * this.D.cost; }
  spellVal(i, x = this.s.spells[i]) { if (x <= 0) return 0; const k = C.SPELLS[i].k; return i === 0 || i === 1 ? k * x ** 0.33 : Math.min(i === 2 ? 3 : 4, k * Math.log10(1 + x)); }
  tapeOpen(i) { return !C.TAPES[i].need || this.s.fiendKills[C.TAPES[i].need] > 0; }
  tapeBoot() { return clamp(this.s.run / 180, 0.05, 1); }
  tapeWork() { return E.tapeWork * C.TAPES[this.s.tapeSel].cost * this.D.cost; }
  tapeMult() { const L = this.s.lv[B.tape[0]] + this.s.lv[B.tape[1]]; return L ? cap(1 + (L ** 1.1) * E.tapeVal * C.TAPES[this.s.tapeSel].mult) : 1; }
  bguWork(i) { return E.bguWork * C.BGU[i].cost; }
  wishWork(i) { return E.wishWork * C.WISHES[i].cost * (1 + this.s.wish[i]) ** 2; }
  scruffVal(i) { const sc = C.SCRUFFS[i], on = (this.s.scruffOn >> i) & 1; const t = on ? this.s.scruffT[i] : 0; return sc.per * t ** 0.7 + (sc.per > 0.02 ? sc.per * 2 * this.s.scruffP[i] : soft(this.s.scruffP[i] * 2, sc.per, 150)); }
  scruffGain(i) { return Math.floor(Math.sqrt(this.s.scruffT[i]) * Math.min(3, timeFactor(this.s.run))); }

  // ------------------------------------------------------------ allocation
  used(r) { let u = 0; for (const b of BARS) if (b.res === r) u += this.s.alloc[b.id]; return u; }
  idle(r) { return this.s.res[r]; }
  barOpen(id) {
    const b = BARS[id];
    switch (b.g) {
      case 'train': return this.trainOpen(b.i);
      case 'forge': case 'forgeUp': return this.forgeOpen(b.i);
      case 'stash': return this.has('stash');
      case 'drool': return this.ritOpen(b.i);
      case 'tape': return this.has('tape');
      case 'bgu': return this.has('bgu') && !this.chal('nobgu');
      case 'wish': return this.has('wish');
    }
    return false;
  }
  barMax(id) { const b = BARS[id]; return b.g === 'train' ? this.trainCap(b.i) : Infinity; }
  give(id, amt) {
    const b = BARS[id], s = this.s;
    if (!this.barOpen(id)) return 0;
    const room = this.barMax(id) - s.alloc[id];
    const n = Math.floor(Math.min(amt, s.res[b.res], room));
    if (n <= 0) return 0;
    s.alloc[id] += n; s.res[b.res] -= n; return n;
  }
  pull(id, amt = Infinity) {
    const b = BARS[id], s = this.s, n = Math.min(s.alloc[id], Math.floor(amt));
    if (n <= 0) return 0;
    s.alloc[id] -= n; s.res[b.res] += n; return n;
  }
  reclaim(r = -1) { for (const b of BARS) if (r < 0 || b.res === r) this.pull(b.id); }

  // Work per second going into a bar, and the cost constant.
  barRate(id) {
    const b = BARS[id], s = this.s, w = s.alloc[id] * this.st.pow[b.res];
    switch (b.g) {
      case 'train': return { flat: (Math.min(1, s.alloc[id] / this.trainCap(b.i))) * E.trainMaxPerSec * (1 + this.m.train) };
      case 'forge': return { w, c: this.forgeWork(b.i, false), k: this.forgeCost(b.i, false) };
      case 'forgeUp': return { w, c: this.forgeWork(b.i, true), k: this.forgeCost(b.i, true) };
      case 'stash': return { w, c: this.stashWork(), k: this.stashCost() };
      case 'drool': return { w, rep: this.ritWork(b.i), k: this.ritCost(b.i) };
      case 'tape': return { w: w * this.tapeBoot() * (1 + this.m.tape), c: this.tapeWork() };
      case 'bgu': return { w: w * (1 + this.m.bgu), c: this.bguWork(b.i) };
      case 'wish': return { w, wish: true };
    }
  }
  // Seconds until the next level, for the UI.
  eta(id) {
    const r = this.barRate(id), s = this.s;
    if (r.flat !== undefined) return r.flat > 0 ? (1 - s.pr[id]) / r.flat : Infinity;
    if (r.wish) { const sp = this.wishSpeed(); return sp > 0 ? (1 - s.wishP) / sp : Infinity; }
    if (!(r.w > 0)) return Infinity;
    return ((1 - s.pr[id]) * (r.rep ?? r.c * (s.lv[id] + 1))) / r.w;
  }
  levelCost(id) { const r = this.barRate(id); return r.k ? r.k * (r.rep ? 1 : this.s.lv[id] + 1) : 0; }
  wishSpeed() {
    const s = this.s; if (!this.has('wish') || s.wish[s.wishSel] >= C.WISHES[s.wishSel].max) return 0;
    const a = s.alloc[B.wish[0]] * this.st.pow[0], b = s.alloc[B.wish[1]] * this.st.pow[1];
    if (a <= 0 || b <= 0) return 0;
    return Math.min(1 / 60, Math.sqrt(a * b) / this.wishWork(s.wishSel));
  }

  // ------------------------------------------------------------ main step
  step(dt) {
    const s = this.s;
    this.calcT -= dt;
    if (this.dirty || this.calcT <= 0) { this.calc(); this.calcT = 0.5; }
    s.time += dt; s.run += dt;
    this.economy(dt);
    this.timers(dt);
    if (!this.offline) this.arena(dt);
    this.slowT -= dt;
    if (this.slowT <= 0) { this.slowT = 1; this.slow(); }
  }

  economy(dt) {
    const s = this.s, st = this.st;
    for (let r = 0; r < 2; r++) {
      if (!st.cap[r]) continue;
      const room = st.cap[r] - this.used(r) - s.res[r];
      if (room > 0) s.res[r] += Math.min(room, st.reg[r] * dt);
    }
    if (st.gps > 0) s.kibble = cap(s.kibble + st.gps * dt);
    for (const b of BARS) {
      const id = b.id; if (s.alloc[id] <= 0 || b.g === 'wish') continue;
      if (!this.barOpen(id)) { this.pull(id); continue; }
      const r = this.barRate(id);
      if (r.flat !== undefined) {
        const p = s.pr[id] + r.flat * dt, n = Math.floor(p);
        s.pr[id] = p - n;
        if (n > 0) {
          s.lv[id] = Math.min(1e12, s.lv[id] + n);
          const nx = b.i + 2;
          if (nx < C.TRAINING.length && s.lv[id] >= C.TRAINING[nx].need && s.lv[id] - n < C.TRAINING[nx].need) this.trained(nx);
        }
      } else if (r.rep) {
        let n = Math.floor(s.pr[id] + (r.w * dt) / r.rep);
        const afford = Math.floor(s.kibble / r.k);
        if (afford <= 0) { s.pr[id] = Math.min(0.999, s.pr[id] + (r.w * dt) / r.rep); continue; }
        const p = s.pr[id] + (r.w * dt) / r.rep;
        if (n > afford) { n = afford; s.pr[id] = 0.999; } else s.pr[id] = p - n;
        if (n > 0) { s.kibble -= n * r.k; s.lv[id] += n; s.drool = cap(s.drool + n * C.RITUALS[b.i].gain * (1 + this.m.drool)); }
      } else {
        let limit = Infinity;
        if (r.k) {
          const L = s.lv[id];
          // levels affordable: k * sum (L+1 .. L+n) <= kibble
          const budget = s.kibble / r.k;
          limit = Math.max(0, Math.floor((-(L + 0.5)) + Math.sqrt((L + 0.5) ** 2 + 2 * budget)));
          if (limit === 0) { s.pr[id] = Math.min(0.999, s.pr[id] + (r.w * dt) / (r.c * (L + 1))); continue; }
        }
        const L0 = s.lv[id], n = advance(s, id, r.w * dt, r.c, limit);
        if (n > 0) { if (r.k) s.kibble = Math.max(0, s.kibble - r.k * (n * L0 + (n * (n + 1)) / 2)); this.dirty = true; }
      }
    }
    const ws = this.wishSpeed();
    if (ws > 0) {
      s.wishP += ws * dt;
      if (s.wishP >= 1) {
        s.wishP = 0; s.wish[s.wishSel]++; this.dirty = true;
        this.emit('wish', { name: C.WISHES[s.wishSel].name });
        if (s.wish[s.wishSel] >= C.WISHES[s.wishSel].max) { const nx = C.WISHES.findIndex((w, i) => s.wish[i] < w.max); if (nx >= 0) s.wishSel = nx; else B.wish.forEach(i => this.pull(i)); }
      }
    }
  }
  trained(i) {
    const sk = C.TRAINING[i].skill;
    if (sk >= 0 && !this.hasSkill(sk)) { this.s.skills |= 1 << sk; this.emit('skill', { i: sk, name: C.SKILLS[sk].name }); }
    else this.emit('trained', { i, name: C.TRAINING[i].name });
  }

  timers(dt) {
    const s = this.s;
    for (let i = 0; i < s.fiendCd.length; i++) if (s.fiendCd[i] > 0) { s.fiendCd[i] = Math.max(0, s.fiendCd[i] - dt); if (!s.fiendCd[i]) this.emit('fiendReady', { i }); }
    if (s.holeCd > 0) s.holeCd = Math.max(0, s.holeCd - dt);
    if (this.giftT > 0) { this.giftT -= dt; if (this.giftT <= 0) this.dirty = true; }
    if (this.has('grove')) C.FRUITS.forEach((f, i) => { if (s.fruitTier[i]) s.fruitT[i] = Math.min(f.grow * 10, s.fruitT[i] + dt); });
    if (this.has('scruff')) {
      const rate = (1 + Math.log10(1 + this.st.cap[0] / 1000)) * 2;
      for (let i = 0; i < C.SCRUFFS.length; i++) if ((s.scruffOn >> i) & 1) s.scruffT[i] += rate * dt;
    }
    if (this.has('fetch')) {
      s.majorT += dt; while (s.majorT >= 600) { s.majorT -= 600; s.majors = Math.min(5, s.majors + 1); }
      if (s.quest.need) { s.quest.got = Math.min(s.quest.need, s.quest.got + dt / 30); }
    }
    if (this.has('mix')) { s.mixT += dt; while (s.mixT >= 180) { s.mixT -= 180; this.addMix(); } }
    const dc = this.shopN('daycare');
    if (dc) { s.dayT += dt; while (s.dayT >= 30) { s.dayT -= 30; for (let i = 0; i < dc; i++) if (s.daycare[i] >= 0 && (s.daycare[i] !== TAG || this.r() < 1 / (1 + s.tag))) this.levelItem(s.daycare[i], 1, true); } }
    if (s.chal >= 0) {
      s.chalT += dt;
      if (this.chal('speed') && s.chalT > 600) { this.emit('chalFail', { name: C.CHALLENGES[s.chal].name }); s.chal = -1; this.dirty = true; }
      if (this.chal('troll') && !this.offline) {
        this.trollT -= dt;
        if (this.trollT <= 0) {
          this.trollT = 45;
          if (this.r() < 0.5) { this.reclaim(0); this.emit('troll', { text: 'A gremlin unplugged all your Zoomies!' }); }
          else { s.kibble *= 0.5; this.emit('troll', { text: 'A gremlin ate half your kibble!' }); }
        }
      }
    }
  }

  slow() {
    const s = this.s;
    if (s.auto.train && this.shopN('auto')) this.autoTrain();
    this.checkAch();
    if (!this.offline) {
      if (s.auto.fiend && this.a.mode === 'hunt' && !this.a.ko) {
        for (let i = C.FIENDS.length - 1; i >= 0; i--) if (this.fiendOpen(i) && !s.fiendCd[i] && s.fiendKills[i] && this.fiendOdds(i) > 1.3) { this.fightFiend(i); break; }
      }
      if (s.auto.pounce && this.shopN('pounce') && this.a.mode === 'hunt' && !this.a.ko && this.bossOdds() > 1.6) this.fightBoss(true);
      if (s.auto.frenzy && this.a.hype >= T.hypeMax) this.frenzy();
    }
  }
  autoTrain() {
    // Fill from the top track down on both sides, keeping lower tracks fed until the next opens.
    const s = this.s;
    let pool = s.res[0]; for (const id of B.train) pool += s.alloc[id];
    const want = zeros(12);
    for (let side = 0; side < 2; side++) {
      let left = Math.floor(pool / 2) + (side ? pool - 2 * Math.floor(pool / 2) : 0);
      let top = side; while (top + 2 < 12 && this.trainOpen(top + 2)) top += 2;
      // keep the leading track fed; spill downward
      const order = []; for (let i = top; i >= 0; i -= 2) order.push(i);
      for (const i of order) { const n = Math.min(left, this.trainCap(i)); want[i] = Math.floor(n); left -= want[i]; }
    }
    for (let i = 0; i < 12; i++) if (s.alloc[B.train[i]] > want[i]) this.pull(B.train[i], s.alloc[B.train[i]] - want[i]);
    for (let i = 0; i < 12; i++) if (s.alloc[B.train[i]] < want[i]) this.give(B.train[i], want[i] - s.alloc[B.train[i]]);
  }

  // ------------------------------------------------------------ bosses
  bossStat(n = this.s.boss + 1) {
    const v = cap(E.bossBase * E.bossGrowth ** (bossSteps(n) + this.D.shift));
    // Later bosses carry more health to soak the skills learned on the way.
    return { atk: v * E.bossAtk, def: v * E.bossDef, hp: cap(v * E.bossHp * (1 + E.bossSoak * clamp((n - 4) / 20, 0, 1))) };
  }
  bossTreats(n) { return n < 3 ? 0 : E.treatGrowth ** (n - 3) * (1 + n / 10); }
  dmg(atk, def, k = 1) { return (atk * k * atk) / (atk + def); }
  // >1 means a likely win on autopilot.
  // Sustained output and staying power that learned skills add on autopilot.
  skillEdge() {
    if (this._edgeFor === this.s.skills + ':' + this.s.auto.skills) return this._edge;
    let dps = 1, tank = 1;
    if (this.s.auto.skills) C.SKILLS.forEach((k, i) => {
      if (!this.hasSkill(i)) return;
      if (k.mult) dps += ((k.mult * (k.hits || 1)) / k.cd) * 1.3;
      else if (k.id === 'howl' || k.id === 'wind') dps *= 1.15; else tank *= 1.2;
    });
    this._edgeFor = this.s.skills + ':' + this.s.auto.skills; return (this._edge = { dps, tank });
  }
  odds(pa, pd, php, f, rate = T.enemyAttackSec) {
    const e = this.skillEdge();
    const out = (this.dmg(pa, f.def) / T.autoAttackSec) * 1.1 * e.dps;
    const inc = Math.max(1e-300, this.dmg(f.atk, pd) / rate * 1.4 / e.tank - php * T.regenPctPerSec);
    const ttk = f.hp / out, ttd = php / inc;
    return Math.min(999, ttd / Math.max(ttk, 0.01));
  }
  bossOdds(n) { const f = this.bossStat(n); return this.odds(this.st.bite, this.st.grit, this.st.bite * E.dogHpMult * this.st.hpMult, f); }
  canNuke(n = this.s.boss + 1) { return n <= E.maxBoss && this.st.grit >= this.bossStat(n).atk * 4 && this.st.bite >= this.bossStat(n).def * 4; }

  gainTreats(x) { const v = cap(x * this.st.treat); this.s.treats = cap(this.s.treats + v); this.s.treatsAll = cap(this.s.treatsAll + v); return v; }
  beatBoss(silent) {
    const s = this.s; if (s.boss >= E.maxBoss) return 0;
    const n = ++s.boss; s.n.bossKills++;
    const first = n > s.bestD[s.diff];
    let t = this.bossTreats(n) * (first ? 3 : 1);
    if (first) s.bestD[s.diff] = n;
    if (n > s.best) s.best = n;
    t = t ? this.gainTreats(t) : 0;
    const k = zoneKibble(zoneForBoss(n)) * 5 * this.st.kibble; s.kibble = cap(s.kibble + k);
    if (!silent) this.emit('bossDown', { n, name: bossInfo(n).name, treats: t, first });
    this.afterBoss();
    return t;
  }
  afterBoss() {
    const s = this.s;
    this.unlockCheck(false); this.dirty = true;
    if (s.chal >= 0 && s.boss >= this.chalGoal(s.chal)) {
      const c = C.CHALLENGES[s.chal]; s.chals[s.chal]++; s.chal = -1;
      this.gainTreats(200 * s.chals[C.CHALLENGES.indexOf(c)]);
      this.emit('chalDone', { name: c.name, reward: c.reward });
    }
  }
  nuke() {
    let n = 0, t = 0; const from = this.s.boss + 1;
    const q = this.quiet;
    while (this.canNuke() && n < E.maxBoss) { this.quiet = true; const before = this.s.feat, ch = this.s.chal; t += this.beatBoss(true); n++; this.quiet = q;
      if (this.s.feat !== before) C.FEATURES.forEach((f, i) => { if ((this.s.feat >> i) & 1 && !((before >> i) & 1)) this.emit('unlock', { id: f.id, name: f.name }); });
      if (ch >= 0 && this.s.chal < 0) this.emit('chalDone', { name: C.CHALLENGES[ch].name, reward: C.CHALLENGES[ch].reward });
    }
    if (n) { this.s.n.nukes += n; this.emit('nuke', { n, from, to: this.s.boss, treats: t }); if (this.a.mode === 'boss') this.leave(); this.calc(); }
    return n;
  }

  // ------------------------------------------------------------ rebirth
  woofNext() {
    const s = this.s, D = this.D;
    let tl = 0; for (let i = 0; i < 12; i += 2) tl += s.lv[B.train[i]];
    const f = {
      boss: E.bossGrowth ** (E.woofShare * D.woof * Math.max(0, s.boss - E.woofFree)), prev: E.bossGrowth ** (E.woofPrevShare * D.woof * Math.max(0, s.prevBoss - E.woofFree)),
      time: timeFactor(s.run), prevTime: 0.5 + 0.5 * Math.min(2, s.prevTime),
      train: 1 + Math.sqrt(tl / 5000), bonus: 1 + this.m.woof,
    };
    f.total = Math.max(1, cap(f.boss * f.prev * f.time * f.prevTime * f.train * f.bonus));
    if (!s.n.rebirths && s.boss >= 5 && f.total < E.firstPupFloor) { f.bonus *= E.firstPupFloor / f.total; f.total = E.firstPupFloor; }
    return f;
  }
  canRebirth() { return this.has('rebirth') && this.s.run >= E.rebirthMinSec && !this.chal('onelife'); }
  rebirth({ chal = -1, diff = this.s.diff } = {}) {
    const s = this.s;
    const hard = chal >= 0 || diff !== s.diff;
    if (!hard && !this.canRebirth()) return false;
    if (this.dirty) this.calc();
    const next = hard ? 1 : this.woofNext().total;
    // permanent gains
    for (let i = 0; i < 12; i++) { const need = Math.max(500, C.TRAINING[i].need); if (s.lv[B.train[i]] >= need && this.trainCap(i) > 1) s.caps[i] = Math.min(120, s.caps[i] + 1); }
    if (this.has('scruff')) for (let i = 0; i < C.SCRUFFS.length; i++) if ((s.scruffOn >> i) & 1) s.scruffP[i] += this.scruffGain(i);
    if (this.has('grove')) C.FRUITS.forEach((f, i) => this.harvest(i, true));
    const keepAlloc = BARS.map(b => s.alloc[b.id]);
    const bank = hard ? 0 : this.shopN('bank') * 0.1, seed = hard ? 0 : this.shopN('seed') * 0.2;
    for (const b of BARS) {
      if (PERSIST.has(b.g)) continue;
      const keep = b.g === 'train' ? seed : (b.g === 'forge' || b.g === 'forgeUp' || b.g === 'stash') ? bank : 0;
      s.lv[b.id] = Math.floor(s.lv[b.id] * keep); s.pr[b.id] = 0; s.alloc[b.id] = 0;
    }
    s.prevBoss = hard ? 0 : s.boss; s.prevTime = hard ? 1 : timeFactor(s.run);
    s.woof = next; s.woofBest = Math.max(s.woofBest, next);
    s.run = 0; s.boss = 0; s.kibble = 0; s.bestDrop = 0; s.drool = 0; s.spells.fill(0); s.scruffT.fill(0); s.holeN = 0; s.holeCd = Math.min(s.holeCd, 30);
    if (chal >= 0) { s.chal = chal; s.chalT = 0; this.trollT = 45; }
    if (diff !== s.diff) { s.diff = diff; s.maxDiff = Math.max(s.maxDiff, diff); s.chal = -1; }
    s.n.rebirths++;
    for (const b of BARS) if (PERSIST.has(b.g)) s.alloc[b.id] = 0;
    this.calc();
    s.res = [this.st.cap[0], this.st.cap[1]];
    // restore permanent allocations
    for (const b of BARS) if (PERSIST.has(b.g) && keepAlloc[b.id]) this.give(b.id, Math.min(keepAlloc[b.id], this.st.cap[b.res] * 0.5 / 1));
    const hype = this.a.hype; this.a = this.freshArena(); this.a.hype = hype;
    this.emit('rebirth', { woof: next, n: s.n.rebirths });
    this.checkAch();
    return true;
  }
  chalGoal(i) { const c = C.CHALLENGES[i]; return c.goal + c.step * this.s.chals[i]; }
  startChal(i) { if (!this.has('chal') || this.s.chal >= 0 || this.s.chals[i] >= C.CHALLENGES[i].max) return false; return this.rebirth({ chal: i }); }
  quitChal() { this.s.chal = -1; this.dirty = true; }
  diffOpen(d) { return d === 0 || d <= this.s.maxDiff || (d === this.s.maxDiff + 1 && this.s.fiendKills[7] > 0 && this.s.bestD[d - 1] >= 100); }

  // ------------------------------------------------------------ shops
  price(def, L) { return def.cost * def.grow ** L; }
  buy(kind, i, n = 1) {
    const [defs, arr, cur] = kind === 'shop' ? [C.SHOP, this.s.shop, 'treats'] : kind === 'perk' ? [C.PERKS, this.s.perks, 'claws'] : [C.QUIRKS, this.s.quirks, 'qp'];
    const d = defs[i]; let got = 0;
    if (d.req && !this.has(d.req)) return 0;
    while (got < n && arr[i] < (d.max ?? 9999)) {
      const p = this.price(d, arr[i]); if (this.s[cur] < p) break;
      this.s[cur] -= p; arr[i]++; got++;
    }
    if (got) {
      if (d.id === 'daycare') this.autoDaycare();
      this.calc(); this.emit('buy', { name: d.name, n: got });
    }
    return got;
  }
  maxBuy(kind, i) {
    const [defs, arr, cur] = kind === 'shop' ? [C.SHOP, this.s.shop, 'treats'] : kind === 'perk' ? [C.PERKS, this.s.perks, 'claws'] : [C.QUIRKS, this.s.quirks, 'qp'];
    const d = defs[i]; let L = arr[i], left = this.s[cur], n = 0, tot = 0;
    while (L < (d.max ?? 9999) && n < 500) { const p = this.price(d, L); if (left < p) break; left -= p; tot += p; L++; n++; }
    return { n, tot };
  }

  // ------------------------------------------------------------ gear
  addItem(id, lv = 0) {
    const s = this.s, isNew = s.item[id] < 0;
    s.n.drops++;
    if (isNew) { s.item[id] = Math.min(E.itemMax, lv); this.emit('loot', { id, lv: s.item[id], isNew }); if (s.auto.equip) this.autoEquip(ITEMS[id].slot); this.dirty = true; if (ITEMS[id].set >= 0) this.checkMaster(ITEMS[id].set); return; }
    if (s.item[id] >= E.itemMax && !ITEMS[id].tag) { s.chew += 2 + lv; this.emit('loot', { id, lv, dupe: true }); return; }
    this.levelItem(id, lv + 1);
    this.emit('loot', { id, lv: s.item[id], up: lv + 1 });
    if (s.auto.equip) this.autoEquip(ITEMS[id].slot);
  }
  levelItem(id, n, quiet) {
    const s = this.s; if (s.item[id] < 0) return;
    const was = s.item[id];
    s.item[id] = Math.min(E.itemMax, was + n); this.dirty = true;
    if (was < E.itemMax && s.item[id] >= E.itemMax) {
      if (!ITEMS[id].tag) this.emit('itemMax', { id });
      if (ITEMS[id].set >= 0) this.checkMaster(ITEMS[id].set);
      if (this.s.daycare.includes(id) && !ITEMS[id].tag) this.autoDaycare();
    }
  }
  checkMaster(z) { if (this.mastered(z)) { this.gainTreats(50 * 3 ** z); this.emit('mastered', { z, name: C.SETS[z].name }); this.dirty = true; } }
  ascendTag() { const s = this.s; if (s.item[TAG] < E.itemMax || s.tag >= 9) return false; s.tag++; s.item[TAG] = 0; this.calc(); this.emit('ascend', { n: s.tag }); return true; }
  score(id) { if (id < 0) return -1; const st = this.itemStats(id); return st.pow + st.tuf; }
  autoEquip(slot = -1) {
    for (let sl = 0; sl < 6; sl++) {
      if (slot >= 0 && sl !== slot) continue;
      let best = this.s.eq[sl], bs = this.score(best);
      for (const it of ITEMS) if (it.slot === sl && this.s.item[it.id] >= 0) { const v = this.score(it.id); if (v > bs * 1.001) { bs = v; best = it.id; } }
      if (best !== this.s.eq[sl]) { this.s.eq[sl] = best; this.dirty = true; }
    }
  }
  equip(id) { if (this.s.item[id] < 0) return false; this.s.eq[ITEMS[id].slot] = id; this.calc(); this.emit('equip', { id }); return true; }
  equipSet(z) { let n = 0; for (let i = 0; i < 6; i++) if (this.s.item[z * 6 + i] >= 0) { this.s.eq[i] = z * 6 + i; n++; } if (n) { this.s.auto.equip = 0; this.calc(); this.emit('equip', { set: z }); } return n; }
  saveLoad(i) { this.s.load[i] = this.s.eq.slice(); }
  useLoad(i) { const l = this.s.load[i]; if (l.every(x => x < 0)) return false; this.s.eq = l.map(x => (x >= 0 && this.s.item[x] >= 0 ? x : -1)); this.s.auto.equip = 0; this.calc(); this.emit('equip', {}); return true; }
  polishCost(id) { const it = ITEMS[id]; return Math.ceil((2 + (it.set >= 0 ? it.set : it.fiend !== undefined ? it.fiend + 3 : this.s.tag)) * (1 + this.s.polish[id] / 25)); }
  polish(id, times = 1) {
    let n = 0; const s = this.s;
    while (n < times && s.item[id] >= 0 && s.polish[id] < 100 && s.chew >= this.polishCost(id)) { s.chew -= this.polishCost(id); s.polish[id] = Math.min(100, s.polish[id] + 5); n++; }
    if (n) { this.calc(); this.emit('polish', { id }); }
    return n;
  }
  autoDaycare() {
    const n = this.shopN('daycare'), s = this.s;
    const c = ITEMS.filter(it => s.item[it.id] >= 0 && s.item[it.id] < E.itemMax).sort((a, b) => (b.fiend !== undefined) - (a.fiend !== undefined) || b.id - a.id);
    s.daycare = [0, 1, 2, 3].map(i => (i < n && c[i] ? c[i].id : -1));
  }

  // ------------------------------------------------------------ side systems
  holeMin() { return 1000; }
  throwHole() {
    const s = this.s; if (!this.has('hole') || s.holeCd > 0 || s.kibble < this.holeMin()) return null;
    const tier = Math.max(1, Math.floor(Math.log10(s.kibble)) - 2); s.kibble = 0; s.n.holes++; s.holeN++;
    s.holeCd = Math.min(600, 60 * 1.5 ** s.holeN);
    const roll = this.r(); let out;
    const tb = Math.max(5, this.bossTreats(Math.max(5, s.best)) * (2 + tier * 0.5));
    if (roll < 0.35) out = { kind: 'treats', text: `${fmt(this.gainTreats(tb))} Treats` };
    else if (roll < 0.55) { const c = 10 + tier * 6; s.chew += c; out = { kind: 'chew', text: `${c} Chew Polish` }; }
    else if (roll < 0.7) { const z = zoneForBoss(s.best), id = z * 6 + Math.floor(this.r() * 6); this.addItem(id, 5 + tier * 2); out = { kind: 'item', text: ITEMS[id].name }; }
    else if (roll < 0.8 && this.has('grove')) { s.seeds += 5 + tier * 2; out = { kind: 'seeds', text: `${5 + tier * 2} Mango seeds` }; }
    else if (roll < 0.9) { this.addItem(TAG, Math.max(2, Math.floor((8 + tier * 2) / (1 + s.tag * 0.6)))); out = { kind: 'item', text: 'Levels for the Lost Dog Tag' }; }
    else if (roll < 0.97) { this.a.hype = T.hypeMax; out = { kind: 'hype', text: 'A full Hype meter. The Hole barks back.' }; }
    else { out = { kind: 'jackpot', text: `JACKPOT! ${fmt(this.gainTreats(tb * 10))} Treats` }; }
    this.emit('hole', out); this.dirty = true; return out;
  }
  castSpell(i, frac = 1) {
    const s = this.s, x = s.drool * frac; if (!(x >= 1)) return false;
    s.drool -= x; s.spells[i] = cap(s.spells[i] + x); this.calc(); this.emit('spell', { i }); return true;
  }
  setTape(i) { if (!this.tapeOpen(i) || i === this.s.tapeSel) return; this.s.tapeSel = i; for (const id of B.tape) { this.s.lv[id] = 0; this.s.pr[id] = 0; } this.calc(); }
  fruitCost(i) { const f = C.FRUITS[i], t = this.s.fruitTier[i]; return Math.ceil((f.cost || 4) * (t ? 2.2 ** t : 1)); }
  growFruit(i) { const s = this.s, c = this.fruitCost(i); if (s.seeds < c || s.fruitTier[i] >= 24) return false; s.seeds -= c; s.fruitTier[i]++; this.emit('buy', { name: C.FRUITS[i].name, n: 1 }); return true; }
  fruitYield(i) { const f = C.FRUITS[i]; return Math.floor(this.s.fruitT[i] / f.grow); }
  harvest(i, auto) {
    const s = this.s, f = C.FRUITS[i], y = this.fruitYield(i); if (y < 1 || !s.fruitTier[i]) return 0;
    const k = y * s.fruitTier[i] * (y >= 10 ? 1.5 : 1);
    s.fruitT[i] = 0; s.n.fruits += y; s.seeds += Math.ceil(k * (1 + i * 0.5));
    if (i === 0) s.kibble = cap(s.kibble + Math.max(this.gpsGross(), zoneKibble(zoneForBoss(s.best))) * 120 * k);
    else if (i === 1) this.gainTreats(Math.max(10, this.bossTreats(s.best)) * 3 * k);
    else s.fruitN[i] += k;
    this.dirty = true; if (!auto) { this.calc(); this.emit('harvest', { i, y }); }
    return y;
  }
  buyDigger(i) { const s = this.s, c = this.digCost(i); if (s.kibble < c || s.dig[i] >= 60) return false; s.kibble -= c; s.dig[i]++; if (s.dig[i] === 1 && this.bits(s.digOn) < this.slots()) s.digOn |= 1 << i; this.calc(); this.emit('buy', { name: C.DIGGERS[i].name, n: 1 }); return true; }
  bits(m) { let c = 0; for (; m; m >>= 1) c += m & 1; return c; }
  toggleSlot(key, i) {
    const s = this.s;
    if ((s[key] >> i) & 1) { s[key] &= ~(1 << i); if (key === 'scruffOn') s.scruffT[i] = 0; }
    else { if (this.bits(s[key]) >= this.slots() || (key === 'digOn' && !s.dig[i])) return false; s[key] |= 1 << i; }
    this.calc(); return true;
  }
  newQuest(major) {
    const s = this.s, top = zoneForBoss(s.best);
    const useMajor = major && s.majors > 0; if (useMajor) s.majors--;
    s.quest = { z: Math.max(0, top - Math.floor(this.r() * 3)), need: 30 + Math.floor(this.r() * 20), got: 0, major: useMajor ? 1 : 0 };
  }
  questReward() { return Math.round((this.s.quest.major ? 25 : 6) * (1 + this.s.quest.z * 0.1)); }
  claimQuest() {
    const s = this.s; if (!s.quest.need || s.quest.got < s.quest.need) return false;
    const q = this.questReward(); s.qp += q; s.n.quests++; this.emit('quest', { q }); this.newQuest(true); return true;
  }
  skipQuest() { this.newQuest(this.s.majors > 0); }
  addMix() {
    const s = this.s; if (s.deck.length >= 8) return;
    const r = this.r(), rar = r < 0.5 ? 0 : r < 0.78 ? 1 : r < 0.92 ? 2 : r < 0.98 ? 3 : 4;
    s.deck.push({ k: Math.floor(this.r() * C.MIX_STATS.length), r: rar, n: Math.floor(this.r() * C.MIX_NAMES.length) });
    this.emit('mixNew', { r: rar });
  }
  mixVal(c) { const k = C.MIX_STATS[c.k]; return C.MIX_BASE[k] * C.RARITY[c.r].mult * (['boss', 'woof', 'kibble'].includes(k) ? 1 + this.s.n.mixes * 0.05 : 1); }
  mixCost(c) { return Math.max(this.gpsGross(), zoneKibble(9)) * 30 * (c.r + 1); }
  playMix(i) {
    const s = this.s, c = s.deck[i]; if (!c) return false; const cost = this.mixCost(c); if (s.kibble < cost) return false;
    s.kibble -= cost; s.mixB[c.k] += this.mixVal(c); s.deck.splice(i, 1); s.n.mixes++; this.calc(); this.emit('mix', { r: c.r }); return true;
  }
  tossMix(i) { this.s.deck.splice(i, 1); }
  selWish(i) { if (i !== this.s.wishSel && this.s.wish[i] < C.WISHES[i].max) { this.s.wishSel = i; this.s.wishP = 0; } }

  // ------------------------------------------------------------ achievements
  achVal(k) {
    const s = this.s;
    switch (k) {
      case 'best': return s.best; case 'tower': return s.towerBest; case 'tag': return s.tag; case 'diff': return s.maxDiff;
      case 'sets': return C.SETS.some((_, z) => this.setCount(z) === 6) ? 1 : 0;
      case 'mastered': { let n = 0; for (let z = 0; z < C.SETS.length; z++) if (this.mastered(z)) n++; return n; }
      case 'fiendsUniq': return s.fiendKills.filter(x => x > 0).length;
      case 'chals': return s.chals.reduce((a, b) => a + b, 0);
      default: return s.n[k] ?? 0;
    }
  }
  hasAch(i) { return Math.floor(this.s.ach / 2 ** i) % 2 === 1; }
  achCount() { let n = 0; for (let i = 0; i < C.ACH.length; i++) if (this.hasAch(i)) n++; return n; }
  checkAch() {
    C.ACH.forEach((a, i) => { if (!this.hasAch(i) && this.achVal(a[2]) >= a[3]) { this.s.ach += 2 ** i; this.dirty = true; this.emit('ach', { i, name: a[1] }); } });
  }
}
const STATS_ALL = C.STATS;
