// The one battle simulation. Solo play runs it in the browser; linked co-op
// parties run the very same code on the live hub. State is plain JSON.
import { T, feel, clamp } from './tuning.js';
import { SKILLS, SK, HEROES, HERO, AEONS, SPELLS, ITEMS, RELICS, ENEMIES, ENEMY, FIGHTS, FIGHT, heroStats, enemyStats, MAX_LEVEL, xpStep, BAL } from './data.js';

export const ARENA_W = 100, ARENA_H = 60;
// command kinds on the wire
export const K = { skill: 0, item: 1, guard: 2, flee: 3, timing: 4, auto: 5 };

function rand(b) {
  let t = (b.seed = (b.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const HERO_SPOTS = { 1: [[78, 30]], 2: [[76, 20], [80, 40]], 3: [[75, 12], [82, 30], [75, 48]] };
const FOE_SPOTS = {
  1: [[26, 30]], 2: [[28, 18], [24, 42]], 3: [[30, 12], [18, 30], [30, 48]], 4: [[34, 10], [18, 22], [34, 38], [18, 50]],
};

export function knownSkills(u) {
  if (u.strider) return ['beam_f', 'beam_i', 'beam_s', 'beam_h'].map(id => SK[id].i);
  const H = HEROES[u.h], out = [];
  for (const [id, lv] of H.techs) if (u.lv >= lv) out.push(SK[id].i);
  const learned = new Set(SPELLS.filter((_, i) => u.spells & (1 << i)));
  if (u.aeon >= 0) for (const id of AEONS[u.aeon].teaches) learned.add(id);
  for (const id of learned) out.push(SK[id].i);
  return out;
}
const relic = u => RELICS[u.relic]?.fx;
export const mpCost = (u, s) => (relic(u) === 'prism' ? Math.ceil(s.mp * 0.75) : s.mp);

/**
 * setup: { fight, seed, party:[{h,lv,hp?,mp?,aeon,relic,spells,owner,res}], items:[n..], gear, assist, ease, strider }
 * hp/mp are fractions 0..1 (or absolute when abs).
 */
export function createBattle(setup) {
  const F = typeof setup.fight === 'number' ? FIGHTS[setup.fight] : FIGHT[setup.fight];
  const party = setup.party.slice(0, 3);
  const avg = Math.round(party.reduce((a, p) => a + p.lv, 0) / party.length);
  let lv = F.raid ? clamp(avg, 1, MAX_LEVEL) : F.lv;
  // New Game+ and replays keep pace with a veteran party.
  if (!F.raid && setup.plus && F.final !== 3) lv = Math.max(lv, Math.min(MAX_LEVEL + 2, avg + (F.boss ? 1 : 0)));
  // Meet a party that skipped side fights part of the way, and keep veterans honest.
  else if (!F.raid && !F.strider && F.final !== 3) lv = avg < lv ? Math.max(lv - 2, avg + (avg < lv - 1 ? 1 : 0)) : avg > lv + 1 ? Math.min(lv + 2, avg - 1) : lv;
  if (setup.lv) lv = clamp(setup.lv, 1, MAX_LEVEL + 4);
  const b = {
    f: F.i, lv, t: 0, seed: (setup.seed ?? 1) >>> 0, units: [], q: [], act: null, busy: 0.6,
    items: ITEMS.map((_, i) => setup.items?.[i] ?? 0), used: ITEMS.map(() => 0), loot: [],
    ev: [], evn: 0, over: 0, assist: !!setup.assist, ease: clamp(setup.ease ?? 0, 0, T.adaptiveMax),
    wait: false, auto: false, stats: { combos: 0, perfects: 0, kos: 0, breaks: 0, reso: 0, dmg: 0 },
    raid: F.raid ? { scale: 1 } : null, hold: 0,
  };
  const spots = HERO_SPOTS[party.length];
  party.forEach((p, i) => {
    const st = heroStats(p.h, p.lv, p.gear ?? setup.gear ?? 0, p.aeon ?? -1);
    if (F.strider) { st.hp = Math.max(220, st.hp); st.str += 8; st.mag += 10; st.def += 10; }
    const u = {
      id: i, side: 0, h: p.h, lv: p.lv, ...st, mhp: st.hp, mmp: st.mp,
      aeon: p.aeon ?? -1, relic: p.relic ?? 0, spells: p.spells ?? 0, owner: p.owner ?? 0,
      x: spots[i][0], y: spots[i][1], atb: 0, rv: p.rv ?? T.resolveStart, st: {}, strider: F.strider ? 1 : 0,
      summoned: 0, ascended: 0, belled: 0, idle: 0, auto: p.auto ? 1 : 0,
    };
    if (p.human) u.human = 1;
    if (p.skin) u.skin = p.skin;
    u.hp = Math.max(1, Math.round(u.mhp * clamp(p.hp ?? 1, 0.05, 1)));
    u.mp = Math.round(u.mmp * clamp(p.mp ?? 1, 0, 1));
    u.atb = relic(u) === 'quick' ? 100 : T.atbStartMin + rand(b) * (T.atbStartMax - T.atbStartMin) + (setup.first ? 30 : 0);
    u.atb = Math.min(100, u.atb);
    b.units.push(u);
  });
  const fs = FOE_SPOTS[F.foes.length];
  // Fewer heroes face proportionally less health, so story parties of one or two stay fair.
  const scaleN = [1, F.boss ? 0.4 : 0.5, 0.72, 1][party.length];
  const lineup = F.boss && party.length === 1 ? F.foes.slice(0, 1) : F.foes;
  lineup.forEach((id, i) => {
    const E = ENEMY[id], st = enemyStats(E, lv);
    let hp = st.hp * (F.strider ? 1.6 : scaleN) * (1 - b.ease * 0.6) * (F.hp ?? 1) * (setup.hpMul ?? 1);
    if (F.raid) hp = st.hp * (setup.hpMul ?? 1) * Math.max(0.7, 1.6 - lv * 0.06);
    if (F.boss && !E.boss) { hp *= 0.7; st.str = Math.round(st.str * 0.75); st.mag = Math.round(st.mag * 0.75); }
    if (F.atk) { st.str = Math.round(st.str * F.atk); st.mag = Math.round(st.mag * F.atk); }
    let [x, y] = fs[i];
    if (E.boss && F.foes.length > 1) { [x, y] = i === 0 ? [20, 30] : F.foes.length === 2 ? [38, 46] : [[0, 0], [38, 12], [38, 48]][i]; if (F.foes[1] === F.foes[0]) [x, y] = [[22, 18], [26, 44]][i]; }
    if (E.boss && F.foes.length === 2 && i === 0 && F.foes[1] !== F.foes[0]) [x, y] = [22, 26];
    const u = {
      id: b.units.length, side: 1, e: E.i, lv, ...st, hp: Math.round(hp), mhp: Math.round(hp), mp: 0, mmp: 0,
      x, y, hx: x, hy: y, atb: rand(b) * T.enemyAtbStartMax, st: {}, turn: Math.floor(rand(b) * 2), charge: 0, stolen: 0,
      weak: E.weak.slice(), ph: rand(b) * 6.28, broken: 0,
    };
    if (F.strider) { u.str = Math.round(u.str * 1.1); }
    if (E.shift) u.weak = ['light', E.shift[0]];
    b.units.push(u);
  });
  return b;
}

export const alive = u => u.hp > 0;
export const heroes = b => b.units.filter(u => u.side === 0);
export const foes = b => b.units.filter(u => u.side === 1);
const living = (b, side) => b.units.filter(u => u.side === side && u.hp > 0);
const emit = (b, e) => { e.n = ++b.evn; b.ev.push(e); if (b.ev.length > 24) b.ev.shift(); return e; };
export const isQueued = (b, id) => b.q.some(c => c.u === id || c.with?.includes(id));
export const isReady = (b, u) => u.side === 0 && u.hp > 0 && u.atb >= 100 && !isQueued(b, u.id) && !b.over;

// ---------------------------------------------------------------- targeting
export function targetsFor(b, u, s, tid) {
  const own = u.side, opp = 1 - own;
  let t = b.units[tid];
  switch (s.shape) {
    case 'self': return [u];
    case 'allies': return s.fullRaise ? b.units.filter(v => v.side === own) : living(b, own);
    case 'all': return living(b, opp);
    case 'fallen':
      if (!t || t.side !== own || t.hp > 0) t = b.units.find(v => v.side === own && v.hp <= 0);
      return t ? [t] : [];
    case 'ally':
      if (!t || t.side !== own || t.hp <= 0) t = living(b, own).sort((a, c) => a.hp / a.mhp - c.hp / c.mhp)[0];
      return t ? [t] : [];
  }
  if (!t || t.side !== opp || t.hp <= 0) t = living(b, opp)[0];
  if (!t) return [];
  if (s.shape === 'one') return [t];
  return living(b, opp).filter(v => v === t || inArea(u, s, t, v));
}
export function inArea(u, s, t, v) {
  const pad = v.side === 1 ? (ENEMIES[v.e].size - 1) * 6 : 0;
  if (s.shape === 'circle') return Math.hypot(v.x - t.x, v.y - t.y) <= s.r + pad;
  if (s.shape === 'line') {
    const dx = t.x - u.x, dy = t.y - u.y, L = Math.hypot(dx, dy) || 1;
    const along = ((v.x - u.x) * dx + (v.y - u.y) * dy) / L;
    const off = Math.abs(((v.x - u.x) * dy - (v.y - u.y) * dx) / L);
    return along > 0 && off <= s.r + pad;
  }
  return false;
}

// ---------------------------------------------------------------- availability
export function combosFor(b, u) {
  if (u.strider) return [];
  const team = heroes(b), out = [];
  const me = HEROES[u.h].id;
  for (const s of SKILLS) {
    if (s.duo && s.duo.includes(me)) {
      const other = team.find(v => v !== u && s.duo.includes(HEROES[v.h].id));
      if (other) out.push({ s, with: [other.id] });
    } else if (s.trio && team.length === 3) out.push({ s, with: team.filter(v => v !== u).map(v => v.id) });
  }
  return out;
}
// Returns null when usable, otherwise a short reason.
export function blocked(b, u, kind, idx) {
  if (kind === K.guard) return null;
  if (kind === K.flee) return FIGHTS[b.f].boss || FIGHTS[b.f].strider ? 'No escape' : null;
  if (kind === K.item) {
    const it = ITEMS[idx];
    if (!it) return '?';
    const pending = b.q.filter(c => c.k === K.item && c.i === idx).length;
    if (b.items[idx] - pending <= 0) return 'None left';
    if (it.shape === 'fallen' && !heroes(b).some(v => v.hp <= 0)) return 'No one has fallen';
    return null;
  }
  const s = SKILLS[idx];
  if (!s) return '?';
  if (s.id === 'attack') return null;
  if (s.duo || s.trio) {
    const c = combosFor(b, u).find(c => c.s === s);
    if (!c) return 'Needs partner';
    if (s.cd && b.cd > b.t) return `Recharging (${Math.ceil(b.cd - b.t)}s)`;
    for (const id of [u.id, ...c.with]) {
      const v = b.units[id];
      if (v.hp <= 0) return `${HEROES[v.h].name} has fallen`;
      if (v.mp < mpCost(v, s)) return 'Not enough MP';
      if (id !== u.id && !isReady(b, v)) return `Waiting for ${HEROES[v.h].name}`;
    }
    return null;
  }
  const H = HEROES[u.h];
  if (s.art) {
    if (u.strider || H.art !== s.id) return '?';
    if (s.buff === 'ascend' && u.ascended) return 'Used this battle';
    if (s.buff === 'ward' && u.wcd > b.t) return `Recharging (${Math.ceil(u.wcd - b.t)}s)`;
    return null;
  }
  if (s.limit) return u.strider || H.limit !== s.id ? '?' : u.rv < 100 ? 'Resolve not full' : null;
  if (s.summon) {
    if (u.strider || u.aeon < 0 || AEONS[u.aeon].summon !== s.id) return '?';
    return u.summoned ? 'Already summoned' : null;
  }
  if (!knownSkills(u).includes(idx)) return '?';
  if (u.mp < mpCost(u, s)) return 'Not enough MP';
  if (s.shape === 'fallen' && !heroes(b).some(v => v.hp <= 0)) return 'No one has fallen';
  return null;
}

export function command(b, uid, kind, idx = 0, tid = 0) {
  const u = b.units[uid];
  if (!u || u.side !== 0 || b.over) return false;
  if (kind === K.timing) return timing(b, u, idx, tid);
  if (kind === K.auto) { u.auto = idx ? 1 : 0; return true; }
  if (kind < 0 || kind > 3 || !isReady(b, u) || blocked(b, u, kind, idx)) return false;
  const c = { u: uid, k: kind, i: idx, t: tid };
  if (kind === K.skill) {
    const s = SKILLS[idx];
    if (s.duo || s.trio) c.with = combosFor(b, u).find(c => c.s === s).with;
  }
  u.idle = 0;
  b.q.push(c);
  return true;
}

// ---------------------------------------------------------------- damage
function elemMul(v, el) {
  if (v.side === 0 || el === 'none') return 1;
  if (v.weak.includes(el)) return T.weakMul;
  if (ENEMIES[v.e].resist.includes(el)) return T.resistMul;
  return 1;
}
export function estimate(b, u, s, v, partners = []) {
  if (s.kind === 'heal') return healAmount(u, s, v);
  if (s.kind !== 'phys' && s.kind !== 'mag') return 0;
  return Math.round(rawDamage(b, u, s, v, partners) * (u.side === 0 && s.shape !== 'one' && targetsFor(b, u, s, v.id).length === 1 ? T.focusBonus : 1));
}
// Resonance: a combo shared by two different people.
export const resonant = crew => new Set(crew.filter(c => c.human).map(c => c.owner)).size > 1;
function power(u, s) {
  let p = s.kind === 'mag' ? u.mag : u.str;
  if (s.kind === 'mag' && relic(u) === 'prism') p *= 1.15;
  return p;
}
function rawDamage(b, u, s, v, partners) {
  const crew = [u, ...partners];
  let atk = 0;
  for (const c of crew) atk += (s.duo || s.trio ? Math.max(c.str, c.mag) : power(c, s)) * (c.st.ascend ? 1.5 : 1) * (relic(c) === 'crown' ? 1.3 : 1);
  atk /= crew.length;
  let pow = s.pow;
  if (s.desperate) pow = s.pow + 4 * (1 - u.hp / u.mhp);
  if (s.heave && v.side === 1 && (ENEMIES[v.e].mech || ENEMIES[v.e].giant)) pow *= s.limit ? 1.2 : 1.8;
  if (s.steal && relic(u) === 'crit') pow *= 2;
  if ((s.duo || s.trio) && crew.some(c => relic(c) === 'duet')) pow *= 1.35;
  if (s.duo || s.trio) pow *= 1 + 0.15 * (crew.length - 1);
  if (resonant(crew)) pow *= 1 + T.comboHumanBonus;
  const def = s.kind === 'mag' ? v.res : v.def;
  let d = (atk * 2.6 + 6) * pow * (T.defScale / (T.defScale + def));
  // Enemies hit for a designed share of a typical hero's health at their level.
  if (u.side === 1) {
    const n = u.lv - 1, refHp = 130 + 25 * n, refDef = 11 + 1.6 * n;
    const E = ENEMIES[u.e];
    let k = pow;
    if (E.boss) k = s.charge ? (s.shape === 'all' ? T.bossChargeAll * (0.8 + pow * 0.15) : T.bossChargeOne) : s.shape === 'all' ? T.bossHitAll * (0.6 + pow * 0.5) : T.bossHitOne * (0.7 + pow * 0.3);
    else k = (s.charge ? T.foeCharge : s.shape === 'all' ? T.foeHitAll : T.foeHitOne) * (s.charge || s.shape === 'all' ? 1 : 0.6 + pow * 0.4);
    d = refHp * k * (atk / (BAL.atk0 + BAL.atk1 * n)) * ((T.defScale + refDef) / (T.defScale + def));
  }
  d *= elemMul(v, s.el);
  if (v.st.shell) d *= 0.65;
  if (v.st.guard) d *= T.guardCut;
  if (v.st.cover) d *= 0.6;
  if (v.broken > 0) d *= 1.3;
  if (relic(v) === 'aegis') d *= 0.8;
  if (relic(v) === 'crown') d *= 1.15;
  if (u.side === 1) { d *= 1 - b.ease; if (b.assist) d *= 1 - T.assistDamageCut; const nh = heroes(b).length; if (nh === 1) d *= 0.6; else if (nh === 2) d *= 0.85; }
  else if (b.assist) d *= 1 + T.assistDamageBoost;
  return Math.max(1, d);
}
function healAmount(u, s, v) {
  const m = Math.max(u.mag, u.str * 0.8) * (u.st.ascend ? 1.3 : 1);
  return Math.round((m * 1.5 + 10) * s.pow + v.mhp * 0.1 * s.pow);
}
function gainResolve(u, n) {
  if (u.side !== 0 || u.strider) return;
  u.rv = Math.min(100, u.rv + n * (relic(u) === 'resolve' ? 2 : 1));
}
function hurt(b, v, d) {
  d = Math.max(1, Math.round(d));
  if (v.side === 0 && d >= v.hp) {
    if (relic(v) === 'bell' && !v.belled) { v.belled = 1; d = v.hp - 1; v.st.haste = 20; }
    else if (feel.lastStand && !b.raid && v.hp >= v.mhp * T.lastStandFrac && !v.stood) { v.stood = 1; d = v.hp - 1; }
  }
  if (v.side === 1) {
    b.stats.dmg += Math.min(d, b.raid ? d : v.hp);
    if (b.raid) { b.raid.dealt = (b.raid.dealt ?? 0) + d / v.mhp; if (b.raid.shared) { v.hp = Math.max(1, v.hp - d); return d; } }
    const F = FIGHTS[b.f];
    if (F.endAt) { v.hp = Math.max(Math.floor(v.mhp * F.endAt), v.hp - d); return d; }
  }
  v.hp = Math.max(0, v.hp - d);
  if (v.side === 0) {
    gainResolve(v, (d / v.mhp) * T.resolvePerHurt);
    if (v.hp === 0) { v.st = {}; v.atb = 0; b.stats.kos++; b.q = b.q.filter(c => c.u !== v.id && !c.with?.includes(v.id)); }
  } else if (v.hp === 0) { v.charge = 0; v.st = {}; b.q = b.q.filter(c => c.u !== v.id); }
  return d;
}

function duration(u, s, kind) {
  if (kind !== K.skill) return kind === K.item ? T.durItemSec : 0.3;
  if (u.side === 1) return s.charge ? 1.3 : s.shape === 'all' ? 1.0 : T.durEnemySec;
  if (s.trio) return T.durTripleSec;
  if (s.duo) return T.durComboSec;
  if (s.summon) return T.durSummonSec;
  if (s.limit) return T.durLimitSec;
  if (s.id === 'attack') return T.durAttackSec;
  return s.heave ? 1.3 : T.durTechSec;
}

function execute(b, c) {
  const u = b.units[c.u];
  if (!u || u.hp <= 0) return;
  const partners = (c.with ?? []).map(i => b.units[i]);
  if (partners.some(p => p.hp <= 0)) return;
  const crew = [u, ...partners];
  for (const m of crew) { m.atb = 0; m.idle = 0; delete m.st.guard; delete m.st.cover; delete m.st.ward; }
  const ev = { a: u.id, k: c.k, i: c.i, w: c.with ?? [], r: [] };
  let s = SKILLS[c.i];

  if (c.k === K.guard) { u.st.guard = 1; u.atb = 40; ev.r.push([u.id, 0, 16]); finish(b, ev, 0.3); return; }
  if (c.k === K.flee) {
    if (rand(b) < T.fleeChance || b.fled) { b.over = 3; ev.r.push([u.id, 0, 32]); }
    else { b.fled = 1; ev.r.push([u.id, 0, 64]); }
    finish(b, ev, 0.5); return;
  }
  if (c.k === K.item) {
    const it = ITEMS[c.i];
    if (b.items[c.i] <= 0) return;
    const ts = targetsFor(b, u, it, c.t);
    if (!ts.length) return;
    b.items[c.i]--; b.used[c.i]++;
    for (const v of ts) {
      if (it.revive) { v.hp = Math.round(v.mhp * it.revive); v.atb = 0; ev.r.push([v.id, v.hp, 4]); continue; }
      if (it.heal) { const n = Math.min(v.mhp - v.hp, Math.round(Math.max(it.heal, v.mhp * (it.pct ?? 0)))); v.hp += n; ev.r.push([v.id, n, 4]); }
      if (it.mana) { const n = Math.min(v.mmp - v.mp, it.mana); v.mp += n; ev.r.push([v.id, n, 8]); }
    }
    finish(b, ev, T.durItemSec); return;
  }

  // costs
  for (const m of crew) if (m.side === 0) m.mp = Math.max(0, m.mp - mpCost(m, s));
  if (s.limit) u.rv = 0;
  if (s.cd) b.cd = b.t + s.cd;
  if (s.summon) u.summoned = 1;
  if (s.heave) b.stats.heaves = (b.stats.heaves ?? 0) + 1;
  if (crew.length > 1) { b.stats.combos++; if (resonant(crew)) { b.stats.reso++; ev.reso = 1; } }

  let ts = targetsFor(b, u, s, c.t);
  if (!ts.length) return;
  ev.t = (ts.find(v => v.id === c.t) ?? ts[0]).id;
  let soften = 1;

  // Oathguard intercepts single-target blows; Spellward eats hostile magic.
  if (u.side === 1 && (s.kind === 'phys' || s.kind === 'mag')) {
    if (s.kind === 'mag') {
      const w = living(b, 0).find(v => v.st.ward);
      if (w) {
        delete w.st.ward; w.wcd = b.t + 8;
        const n = Math.min(w.mmp - w.mp, 8 + Math.round(w.lv));
        w.mp += n; gainResolve(w, 15);
        ev.ward = w.id + 1; ev.r.push([w.id, n, 8]);
        // A charged spell is too vast to swallow whole: the ward halves it.
        if (!s.charge) { finish(b, ev, duration(u, s, c.k)); return; }
        soften = 0.5;
      }
    }
    if (s.shape === 'one') {
      const g = living(b, 0).find(v => v.st.cover);
      if (g && g !== ts[0]) { ts = [g]; ev.cover = 1; }
    }
  }

  // Area techniques concentrate when they find a single foe.
  const focus = u.side === 0 && ts.length === 1 && s.shape !== 'one' ? T.focusBonus : 1;
  for (const v of ts) {
    if (s.kind === 'heal') {
      if (v.hp <= 0 && !s.fullRaise) continue;
      const n = s.limit ? v.mhp - v.hp : Math.min(v.mhp - v.hp, Math.round(healAmount(u, s, v) * (crew.length > 1 ? 1.2 : 1)));
      v.hp = Math.max(v.hp + n, 1);
      if (s.regen) v.st.regen = 4;
      if (s.buff) v.st[s.buff] = 20;
      ev.r.push([v.id, n, 4]);
    } else if (s.kind === 'revive') {
      v.hp = Math.round(v.mhp * s.pow); v.atb = 20; ev.r.push([v.id, v.hp, 4]);
    } else if (s.kind === 'buff') {
      if (s.buff === 'ascend') { v.st.ascend = 5; v.ascended = 1; }
      else if (s.buff === 'cover' || s.buff === 'ward') v.st[s.buff] = 1;
      else v.st[s.buff] = 20;
      ev.r.push([v.id, 0, 16]);
    } else {
      const hits = s.id === 'attack' && relic(u) === 'twice' ? 2 : 1;
      for (let h = 0; h < hits && v.hp > 0; h++) {
        let d = rawDamage(b, u, s, v, partners) * (1 + (rand(b) * 2 - 1) * T.variance) * soften * focus;
        if (hits > 1) d *= 0.7;
        let fl = 0;
        const em = elemMul(v, s.el);
        if (em > 1) fl |= 1; else if (em < 1) fl |= 128;
        if (u.side === 0 && s.kind === 'phys') {
          // Bad-luck protection keeps crits feeling fair.
          const ch = T.critChance + (relic(u) === 'crit' ? 0.2 : 0) + (u.luck ?? 0);
          if (rand(b) < ch) { d *= T.critMul; fl |= 2; u.luck = 0; } else u.luck = (u.luck ?? 0) + 0.02;
        }
        d = hurt(b, v, d);
        if (v.hp <= 0) fl |= 256;
        ev.r.push([v.id, d, fl]);
        if (s.drain && !b.raid) { const n = Math.min(u.mhp - u.hp, Math.round(d * 0.5)); u.hp += n; if (n) ev.r.push([u.id, n, 4]); }
      }
      if (v.side === 1 && v.hp > 0 && v.charge > 0 && (s.brk || elemMul(v, s.el) > 1)) {
        v.brkHp = (v.brkHp ?? 0) - (s.brk ?? 1);
        if (v.brkHp <= 0) { v.charge = 0; v.cs = 0; v.atb = 0; v.broken = T.brokenSec; ev.brk = v.id; b.stats.breaks++; for (const m of crew) gainResolve(m, 10); }
      }
      if (s.steal && v.side === 1) {
        const E = ENEMIES[v.e];
        if (!v.stolen && E.steal && (relic(u) === 'crit' || rand(b) < 0.8 || u.miss)) {
          v.stolen = 1; u.miss = 0;
          const idx = ITEMS.findIndex(i => i.id === E.steal);
          b.items[idx]++; b.loot.push(idx); ev.loot = idx;
        } else { if (!v.stolen) u.miss = 1; ev.loot = -1; }
      }
    }
  }
  // counter from Oathguard
  if (u.side === 1 && s.shape === 'one' && u.hp > 0) {
    const g = ts[0];
    if (g.st.cover && g.hp > 0) {
      const d = hurt(b, u, rawDamage(b, g, SK.attack, u, []) * 1.2);
      ev.ctr = [g.id, u.id, d];
    }
  }
  for (const m of crew) {
    if (m.side !== 0) continue;
    if (!s.limit) gainResolve(m, T.resolvePerAct);
    if (s.id === 'attack') m.mp = Math.min(m.mmp, m.mp + T.mpRegenOnAttack + (m.lv >> 2));
    if (m.st.ascend && s.buff !== 'ascend' && --m.st.ascend <= 0) delete m.st.ascend;
    if ((m.st.regen || relic(m) === 'regen') && m.hp > 0 && !s.regen) {
      const n = Math.min(m.mhp - m.hp, Math.round(m.mhp * 0.08));
      if (n > 0) { m.hp += n; ev.r.push([m.id, n, 4 | 512]); }
      if (m.st.regen && --m.st.regen <= 0) delete m.st.regen;
    }
  }
  if (u.side === 1) {
    const E = ENEMIES[u.e];
    if (s.charge && E.boss) u.atb = 50;
    if (E.phase2 && !u.p2 && u.hp < u.mhp * 0.5) { u.p2 = 1; u.spd *= 1.2; ev.p2 = 1; }
    if (E.shift && u.turn % 3 === 0) { u.weak = ['light', E.shift[(u.turn / 3) % 3 | 0]]; ev.shift = 1; }
  }
  finish(b, ev, duration(u, s, c.k));
}
function finish(b, ev, dur) {
  ev.d = dur;
  b.act = { n: b.evn + 1, a: ev.a, k: ev.k, i: ev.i, w: ev.w, r: ev.r.filter(r => !(r[2] & 28)).map(r => [r[0], r[1]]), done: [] };
  b.busy = dur + T.actionGapSec;
  emit(b, ev);
  checkEnd(b);
}

// A well-timed press during the action: bonus damage for the attacker, or a
// guarded hit for the defender. grade 1 good, 2 perfect.
function timing(b, u, grade, n) {
  const a = b.act;
  if (!a || b.over || grade < 1 || grade > 2 || a.done.includes(u.id) || !a.r.length) return false;
  if (n && n !== a.n) return false;
  const actor = b.units[a.a];
  if (actor.side === 0) {
    if (a.a !== u.id && !a.w.includes(u.id)) return false;
    a.done.push(u.id);
    const mul = (grade === 2 ? T.timingPerfectBonus : T.timingBonus) / (1 + a.w.length * 0.5);
    const r = [];
    for (const [id, d] of a.r) {
      const v = b.units[id];
      if (v.side !== 1 || v.hp <= 0) continue;
      const x = hurt(b, v, d * mul);
      r.push([id, x, v.hp <= 0 ? 256 : 0]);
    }
    if (grade === 2) b.stats.perfects++;
    gainResolve(u, 3);
    if (r.length) emit(b, { a: u.id, k: K.timing, i: grade, w: [], r, d: 0 });
    checkEnd(b);
    return true;
  }
  const hit = a.r.find(r => r[0] === u.id);
  if (!hit || u.hp <= 0) return false;
  a.done.push(u.id);
  const back = Math.min(u.mhp - u.hp, Math.round(hit[1] * T.guardTimedCut * (grade === 2 ? 1.25 : 1)));
  u.hp += back;
  gainResolve(u, 4);
  emit(b, { a: u.id, k: K.timing, i: grade + 2, w: [], r: [[u.id, back, 4]], d: 0 });
  return true;
}

const climactic = b => !!FIGHTS[b.f].final || !!FIGHTS[b.f].raid;
function checkEnd(b) {
  if (b.over) return;
  const F = FIGHTS[b.f];
  if (F.endAt) { const boss = foes(b)[0]; if (boss.hp <= Math.floor(boss.mhp * F.endAt)) { b.over = 1; return; } }
  if (!living(b, 1).length) b.over = 1;
  else if (!living(b, 0).length) b.over = 2;
}

// ---------------------------------------------------------------- enemy brain
function enemyThink(b, u) {
  const E = ENEMIES[u.e];
  const targets = living(b, 0);
  if (!targets.length) return;
  if (u.charge > 0) return;
  const moves = u.p2 && E.phase2 ? E.phase2 : E.moves;
  let id = moves[u.turn % moves.length];
  if (!E.boss) id = E.moves[Math.floor(rand(b) * E.moves.length)];
  u.turn++;
  let s = SK[id];
  // Only one telegraphed attack at a time.
  if (s.charge && foes(b).some(v => v.charge > 0)) s = SK[E.moves.find(m => !SK[m].charge) ?? 'e_hit'];
  if (!E.boss && s.charge && u.turn < 2) s = SK[E.moves[0]];
  let t = targets[Math.floor(rand(b) * targets.length)];
  if (s.kind === 'heal') {
    const hurtAlly = living(b, 1).filter(v => v.hp < v.mhp * 0.6).sort((x, y) => x.hp / x.mhp - y.hp / y.mhp)[0];
    if (hurtAlly) t = hurtAlly; else s = SK[E.moves[0]];
  }
  if (s.kind === 'buff' && u.st[s.buff]) s = SK[E.moves[0]];
  if (s.charge) {
    u.charge = T.chargeSec * (E.boss ? 1.15 : 1); u.cmax = u.charge; u.cs = s.i; u.ct = t.id; u.brkHp = E.boss ? (u.p2 || climactic(b) ? 4 : 3) : 1;
    emit(b, { a: u.id, k: 9, i: s.i, w: [], r: [[t.id, 0, 0]], d: 0 });
    return;
  }
  b.q.push({ u: u.id, k: K.skill, i: s.i, t: t.id });
}

// ---------------------------------------------------------------- autopilot
export function chooseAuto(b, u, smart = true) {
  const team = heroes(b), live = living(b, 0), opp = living(b, 1);
  if (!opp.length) return null;
  const known = knownSkills(u).map(i => SKILLS[i]).filter(s => !blocked(b, u, K.skill, s.i));
  const frac = v => v.hp / v.mhp;
  const low = live.slice().sort((x, y) => frac(x) - frac(y))[0];
  const fallen = team.find(v => v.hp <= 0);
  const pendingHeal = b.q.some(c => b.units[c.u].side === 0 && ((c.k === K.skill && ['heal', 'revive'].includes(SKILLS[c.i].kind)) || c.k === K.item));
  const H = HEROES[u.h];
  const can = id => !blocked(b, u, K.skill, SK[id].i);
  const use = (id, t) => ({ k: K.skill, i: SK[id].i, t: t.id });
  const weakest = opp.slice().sort((x, y) => x.hp - y.hp)[0];
  const boss = opp.find(v => ENEMIES[v.e].boss);

  if (!u.strider && can(H.limit) && SK[H.limit].kind === 'heal' && (fallen || live.filter(v => frac(v) < 0.5).length >= 1) && (fallen || frac(low) < 0.4)) return use(H.limit, u);
  const summon = !u.strider && u.aeon >= 0 ? SK[AEONS[u.aeon].summon] : null;
  if (summon && can(summon.id) && summon.kind === 'heal' && (fallen || frac(low) < 0.4)) return use(summon.id, u);
  if (!pendingHeal) {
    if (fallen) {
      const r = known.find(s => s.kind === 'revive');
      if (r) return use(r.id, fallen);
      if (smart && !blocked(b, u, K.item, 2)) return { k: K.item, i: 2, t: fallen.id };
    }
    if (frac(low) < 0.5) {
      const hurtN = live.filter(v => frac(v) < 0.7).length;
      const group = known.filter(s => s.kind === 'heal' && s.shape === 'allies').sort((x, y) => y.pow - x.pow)[0];
      const single = known.filter(s => s.kind === 'heal' && s.shape === 'ally')[0];
      const pick = hurtN > 1 ? group ?? single : single ?? group;
      if (pick) return use(pick.id, low);
      if (smart && frac(low) < 0.35) for (const i of [3, 0, 5]) if (!blocked(b, u, K.item, i) && (i !== 3 || low.mhp > 250 || b.items[0] === 0)) return { k: K.item, i, t: low.id };
    }
  }
  const charging = opp.find(v => v.charge > 0);
  const score = (s, t, partners = []) => targetsFor(b, u, s, t.id).reduce((a, v) => a + Math.min(v.hp, estimate(b, u, s, v, partners)) + (v.charge > 0 && (s.brk || elemMul(v, s.el) > 1) ? 40 + v.mhp * 0.05 : 0), 0);
  const best = (s, partners) => { let bt = opp[0], bs = -1; for (const t of opp) { const v = score(s, t, partners); if (v > bs) { bs = v; bt = t; } if (s.shape === 'all') break; } return [bt, bs]; };

  if (!u.strider && can(H.limit) && SK[H.limit].kind !== 'heal') return use(H.limit, best(SK[H.limit])[0]);
  if (smart) {
    for (const c of combosFor(b, u).sort((x, y) => y.with.length - x.with.length)) {
      if (blocked(b, u, K.skill, c.s.i)) continue;
      const ps = c.with.map(i => b.units[i]);
      if (ps.some(p => p.human && !p.auto)) continue;
      if (c.s.kind === 'heal') { if (frac(low) < 0.65) return use(c.s.id, u); continue; }
      if (boss || opp.length > 1 || b.t > 6) return use(c.s.id, best(c.s, ps)[0]);
    }
  }
  if (summon && can(summon.id) && summon.kind !== 'heal' && (boss || opp.length > 2) && elemMul(boss ?? opp[0], summon.el) >= 1) return use(summon.id, opp[0]);
  if (!u.strider && smart) {
    if (H.art === 'ascend' && can('ascend') && boss) return use('ascend', u);
    if (H.art === 'ward' && charging && SKILLS[charging.cs].kind === 'mag') return use('ward', u);
    if (H.art === 'oath' && charging && SKILLS[charging.cs].shape === 'one' && !can('cleave')) return use('oath', u);
  }
  if (boss && smart && b.t < 12) {
    const bf = known.find(s => s.kind === 'buff' && s.shape === 'allies' && !u.st[s.buff]);
    if (bf) return use(bf.id, u);
  }
  let [bt, bs] = best(SK.attack), pick = SK.attack;
  const opts = known.filter(s => s.kind === 'phys' || s.kind === 'mag');
  if (!u.strider && (H.art === 'heave' || (H.art === 'filch' && opp.some(v => !v.stolen)))) opts.push(SK[H.art]);
  const reserve = boss ? 0 : u.mmp * 0.3;
  for (const s of opts) {
    if (u.mp - mpCost(u, s) < reserve && !(charging && s.brk)) continue;
    let [t, v] = best(s);
    if (s.steal) { const fresh = opp.find(o => !o.stolen); if (fresh && boss) { t = fresh; v *= 2.5; } }
    v *= s.mp ? 0.8 : 0.95;
    if (v > bs) { bs = v; bt = t; pick = s; }
  }
  if (smart && boss && u.mp < 6 && !blocked(b, u, K.item, 1) && rand(b) < 0.5) return { k: K.item, i: 1, t: u.id };
  return use(pick.id, bt ?? weakest);
}

// ---------------------------------------------------------------- clock
export function step(b, dt) {
  if (b.over) { b.busy = Math.max(0, b.busy - dt); return; }
  b.t += dt;
  for (const u of b.units) {
    if (u.hp <= 0) continue;
    for (const k of ['haste', 'shell']) if (u.st[k] && (u.st[k] -= dt) <= 0) delete u.st[k];
    if (u.side === 1) {
      if (u.broken > 0) u.broken = Math.max(0, u.broken - dt);
      const E = ENEMIES[u.e];
      if (E.drift && !u.charge) {
        u.x = u.hx + Math.sin(b.t * 0.45 + u.ph) * 7;
        u.y = clamp(u.hy + Math.sin(b.t * 0.31 + u.ph * 2) * 9, 6, 54);
      }
    }
  }
  if (b.busy > 0) {
    b.busy -= dt;
    if (b.busy > 0) {
      // Bosses keep gathering strength while the heroes act, so long combos don't starve them of turns.
      if (b.act && b.units[b.act.a].side === 0) for (const u of b.units) {
        if (u.side !== 1 || u.hp <= 0 || !ENEMIES[u.e].boss || u.broken > 0 || isQueued(b, u.id)) continue;
        if (u.charge > 0) u.charge = Math.max(0.3, u.charge - dt * 0.5);
        else u.atb = Math.min(100, u.atb + T.atbFillPerSec * (u.spd / 10) * T.bossAtbMul * T.bossBusyFill * dt);
      }
      return;
    }
    if (!b.coop) b.act = null;
  }
  while (b.q.length) {
    const c = b.q.shift();
    const n = b.evn;
    execute(b, c);
    if (b.evn !== n || b.over) return;
  }
  if (b.wait) return;
  for (const u of b.units) {
    if (u.hp <= 0) continue;
    const rate = T.atbFillPerSec * (u.spd / 10) * (u.st.haste ? 1.5 : 1) * (u.side === 1 ? (ENEMIES[u.e].boss ? T.bossAtbMul : T.enemyAtbMul) : 1) * (b.speed ?? 1);
    if (u.side === 1) {
      if (u.broken > 0) continue;
      if (u.charge > 0) {
        u.charge -= dt;
        if (u.charge <= 0) { u.charge = 0; b.q.push({ u: u.id, k: K.skill, i: u.cs, t: u.ct }); }
        continue;
      }
      if (isQueued(b, u.id)) continue;
      u.atb = Math.min(100, u.atb + rate * dt);
      if (u.atb >= 100) enemyThink(b, u);
    } else {
      if (u.atb < 100) { u.atb = Math.min(100, u.atb + rate * dt); continue; }
      if (isQueued(b, u.id)) continue;
      u.idle += dt;
      const auto = b.auto || u.auto || (b.coop && u.idle > T.coopIdleSec);
      if (auto && u.idle >= T.autoDelaySec) {
        // Hold briefly for a partner who is nearly ready, so combos happen.
        if (u.idle < 1.6 && b.hold !== 0 && heroes(b).some(v => v !== u && v.hp > 0 && v.atb > 70 && v.atb < 100) && foes(b).some(v => ENEMIES[v.e].boss)) continue;
        const c = chooseAuto(b, u);
        if (c) command(b, u.id, c.k, c.i, c.t);
      }
    }
  }
}

export function rewards(b) {
  const F = FIGHTS[b.f];
  // A normal fight is worth under half a level at its own tier; a boss most of one.
  const fs = foes(b);
  let gold = 0;
  for (const u of fs) gold += (14 + 9 * b.lv) * ENEMIES[u.e].gold * (ENEMIES[u.e].boss ? 0.6 : 1);
  const tier = F.raid || b.lv > F.lv + 2 ? b.lv : F.lv;
  let xp = xpStep(Math.min(tier, MAX_LEVEL)) * (F.xp ?? (F.boss ? 0.8 : F.strider ? 0.5 : 0.4));
  // Catch-up: heroes behind the curve learn faster, those far ahead slower.
  const gap = tier - heroes(b)[0].lv;
  if (!F.raid && F.final !== 3) xp *= gap > 0 ? 1 + 0.6 * Math.min(gap, 4) : gap < -1 ? Math.max(0.4, 1 + 0.2 * (gap + 1)) : 1;
  return { xp: Math.round(xp), gold: Math.round(gold) };
}

// Headless simulation for balance tests.
export function simulate(setup, limit = 600) {
  const b = createBattle(setup);
  b.auto = true; b.hold = 1;
  while (!b.over && b.t < limit) step(b, 0.1);
  return b;
}
export { HERO, ENEMY, FIGHT };
