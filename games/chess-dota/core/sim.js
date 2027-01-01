// The authoritative battle simulation, shared by offline play and the hub.
import { R, DT, xpToNext } from './rules.js';
import { HEROES, ITEMS, ITEM, UNITS, U, RUNES, BOT_NAMES, val } from './data.js';
import { MAP, W, H, rng, findPath, lineClear, slideMove, nearestOpen, blocked, lanePoint, laneLength, laneProject, advance, segDist } from './map.js';
import { attacks, courtControl, chooseGambit, gambitMoves, ALL8, forward } from './chess.js';

export const K = { hero: 0, creep: 1, neutral: 2, tower: 3, king: 4 };
// Status flags mirrored to clients.
export const S = { stun: 1, root: 2, slow: 4, haste: 8, shield: 16, hidden: 32, immune: 64, air: 128, recall: 256, promo: 512, fury: 1024, renew: 2048, decree: 4096, ward: 8192, aegis: 16384, moving: 32768, check: 65536, boss: 131072, gone: 262144, fort: 524288 };
// Zone shapes
export const Z = { circle: 0, cross: 1, x: 2, star: 3, line: 4 };

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const isStruct = u => u.k >= K.tower;

export class Sim {
  constructor(o = {}) {
    this.o = o;
    this.rand = rng(o.seed ?? 1);
    this.t = 0; this.tick = 0;
    this.units = []; this.byId = new Map(); this.heroes = []; this.towers = []; this.kings = [];
    this.shots = []; this.zones = []; this.events = [];
    this.nextId = 1;
    this.winner = -1; this.reason = '';
    this.wave = 0; this.nextWave = R.openingSec;
    // Blitz clocks
    const base = o.clock || [R.clockSec, R.clockSec];
    this.base = [base[0], base[1]]; this.clock = [base[0], base[1]];
    this.inc = o.inc ?? R.incSec;
    this.banked = [0, 0];
    this.tempo = -1; this.tempoT = 0;
    const top = Math.max(base[0], base[1]);
    this.clockCap = o.clockCap ?? top;
    this.troubleSec = o.troubleSec ?? Math.min(R.troubleSec, Math.round(Math.min(base[0], base[1]) * R.troubleFrac));
    this.suddenAt = o.suddenAt ?? R.clockStartSec + top + R.suddenAfterSec;
    this.sudden = false;
    this.troubleAt = o.troubleAt ?? Infinity;
    this.trouble = false;
    this.stage = o.stage ?? -1;
    this.pace = R.pace * (o.pace || 1);
    this.mods = [0, 1].map(t => ({ hp: 1, dmg: 1, income: 1, struct: 1, inc: 1, killInc: 1, steal: 0, haste: 0, respawn: 1, aggro: 0, ...(o.mods?.[t] || {}) }));
    this.score = [0, 0];
    this.teamBuff = [0, 0];
    this.income = [0, 1].map(t => (o.income?.[t] ?? 1) * this.mods[t].income);
    this.hpBonus = o.hpBonus || [1, 1];
    this.structMult = [0, 1].map(t => (o.structMult?.[t] ?? 1) * this.mods[t].struct);
    this.firstBlood = false;
    this.runes = MAP.runes.map(r => ({ x: r.x, z: r.z, kind: -1 }));
    this.nextRune = R.runeFirstSec;
    this.camps = MAP.camps.map(c => ({ ...c, next: R.campFirstSec, alive: 0 }));
    this.boss = { next: o.bossAt ?? R.bossFirstSec, unit: null };
    this.noCreeps = !!o.noCreeps;
    this.timeline = [];

    for (const t of MAP.towers) {
      const u = this.spawn(U.tower, t.team, t.x, t.z);
      u.lane = t.lane; u.tier = t.tier;
      u.max = u.hp = Math.round(u.max * (t.tier ? 1.25 : 1) * this.structMult[t.team]);
      if (t.tier) u.atk *= 1.2;
      this.towers.push(u);
    }
    for (let team = 0; team < 2; team++) {
      const c = MAP.courts[team];
      const u = this.spawn(U.king, team, c.x, c.z);
      u.max = u.hp = Math.round(R.kingHp * this.structMult[team]);
      Object.assign(u, { ci: c.i, cj: c.j, exposed: false, check: false, checkers: [], net: 0, stepT: 0, pulseT: 3, lastHurt: -99, cover: 0, alive: 0x1ffffff, held: 0, escapes: 8, ward: true, fall: 0 });
      this.kings.push(u);
    }
    const picks = o.picks || [];
    const used = [new Set(), new Set()];
    for (let i = 0; i < R.teamSize * 2; i++) if (picks[i] >= 0) used[i < R.teamSize ? 0 : 1].add(picks[i]);
    const names = BOT_NAMES.map((n, i) => i).filter(i => !o.reserved?.includes(BOT_NAMES[i])).sort(() => this.rand() - 0.5);
    for (let i = 0; i < R.teamSize * 2; i++) {
      const team = i < R.teamSize ? 0 : 1;
      let h = picks[i];
      if (!(h >= 0 && h < HEROES.length)) {
        const free = HEROES.map((_, k) => k).filter(k => !used[team].has(k));
        h = free[Math.floor(this.rand() * free.length)];
        used[team].add(h);
      }
      const hero = this.makeHero(i, team, h);
      hero.name = names[i];
    }
    if (o.captain >= 0 && o.captainName >= 0) this.heroes[o.captain].name = o.captainName;
    this.assignLanes();
  }

  // ------------------------------------------------------------ entities
  ev(type, ...a) { if (this.events.length < R.maxEvents) this.events.push([type, ...a]); }

  spawn(type, team, x, z) {
    const d = UNITS[type];
    const k = type === U.tower ? K.tower : type === U.king ? K.king : type >= U.imp ? K.neutral : K.creep;
    const u = {
      id: this.nextId++, k, type, team, x, z, face: team === 0 ? -Math.PI / 2 : Math.PI / 2,
      hp: d.hp, max: d.hp, atk: d.atk, bat: d.bat, range: d.range, speed: d.speed * (k === K.creep ? R.creepMoveMult : 1), armor: d.armor, r: d.r, shot: d.shot || 0,
      cd: this.rand() * 0.3, target: null, dead: false, stun: 0, root: 0, slow: 0, slowAmt: 0, haste: 0, hasteAmt: 0,
      shield: 0, shieldT: 0, burn: 0, burnDps: 0, burnBy: null, moving: false, swings: 0, think: this.rand() * 0.3, forced: null, windup: 0,
    };
    this.units.push(u); this.byId.set(u.id, u);
    return u;
  }

  makeHero(slot, team, h) {
    const f = MAP.fountains[team], n = slot % R.teamSize;
    const u = {
      id: this.nextId++, k: K.hero, slot, type: h, team, x: f.x + (n - 1) * 1.6, z: f.z + (team ? 0.6 : -0.6), face: team === 0 ? -Math.PI / 2 : Math.PI / 2,
      r: 0.38, hp: 1, max: 1, mana: 1, maxMana: 1, cd: 0, target: null, dead: false,
      stun: 0, root: 0, slow: 0, slowAmt: 0, haste: 0, hasteAmt: 0, shield: 0, shieldT: 0, burn: 0, burnDps: 0, burnBy: null,
      moving: false, swings: 0, forced: null, windup: 0,
      lvl: 1, xp: 0, gold: R.startGold, earned: R.startGold, ranks: [1, 1, 1, 0], points: 0, cds: [0, 0, 0, 0], talents: 0,
      items: [], itemCd: {}, charges: 0, chargeT: 0, lock: 0, recallCd: 0, recall: 0,
      order: null, path: null, pi: 0, repath: 0, steer: null, buffer: null, dash: null, chan: null,
      kills: 0, deaths: 0, assists: 0, lh: 0, streak: 0, multi: 0, multiT: -99, dmgDone: 0, towerDmg: 0, checks: 0, healDone: 0,
      respawn: 0, hurtBy: new Map(), lastCombat: -99, lastHurt: -99, killer: 0,
      tempo: 0, decree: 0, decreeAmt: 0, promo: 0, hidden: 0, immune: 0, fury: 0, renew: 0, runeHaste: 0, aegis: 0, gone: 0, fort: 0,
      timeWon: 0, moveIncAt: -99, pawnInc: 0, perk: this.o.perks?.[slot] || NO_PERK,
      hits: 0, auto: true, bot: true, seat: 0, name: 0, epoch: 0, remote: null, lane: 1, ack: 0, castN: 0, lastCast: 0, autoBuy: false,
    };
    this.units.push(u); this.byId.set(u.id, u); this.heroes.push(u);
    if (u.perk.gold) { u.gold += u.perk.gold; u.earned += u.perk.gold; }
    this.recalc(u); u.hp = u.max; u.mana = u.maxMana; u.charges = u.maxCharges;
    return u;
  }

  // Swap the piece in a seat (used when a player takes over early in a match).
  repick(u, h) {
    if (u.type === h || !(h >= 0 && h < HEROES.length)) return;
    const refund = u.items.reduce((s, i) => s + ITEMS[i].cost, 0);
    const frac = u.hp / u.max;
    u.type = h; u.items = []; u.owned = new Set(); u.itemCd = {}; u.gold += refund; u.cds = [0, 0, 0, 0]; u.talents = 0;
    u.ranks = [1, 1, 1, u.lvl >= R.ultLevel2 ? 2 : u.lvl >= R.ultLevel ? 1 : 0];
    u.points = u.lvl - 1; u.promo = 0; u.decree = 0; u.dash = null; u.chan = null; u.gone = 0; u.order = null; u.path = null;
    for (const m of this.units) if (m.owner === u && !m.dead) this.remove(m);
    this.recalc(u); u.hp = Math.max(1, u.max * Math.max(frac, 0.6)); u.mana = u.maxMana; u.charges = u.maxCharges;
    this.autoLearn(u, true);
    u.epoch++;
  }

  assignLanes() {
    for (let team = 0; team < 2; team++) {
      const free = [0, 1, 2];
      const hs = this.heroes.filter(h => h.team === team).sort((a, b) => (a.bot - b.bot));
      for (const h of hs) {
        const want = HEROES[h.type].lane;
        const l = free.includes(want) ? want : free[0];
        free.splice(free.indexOf(l), 1); h.lane = l;
      }
    }
  }

  // talent lookup by id
  tal(u, id) {
    if (!u.talents) return false;
    const T = HEROES[u.type].talents;
    for (let t = 0; t < 2; t++) for (let c = 0; c < 2; c++) if (T[t][c].id === id) return (u.talents & (1 << (t * 2 + c))) !== 0;
    return false;
  }
  talentPending(u) {
    for (let t = 0; t < 2; t++) if (u.lvl >= R.talentLevels[t] && !(u.talents & (3 << (t * 2)))) return t;
    return -1;
  }
  moveOf(u) { return u.promo > 0 ? 'crowned' : HEROES[u.type].move; }

  recalc(u) {
    const d = HEROES[u.type], L = u.lvl - 1;
    const fx = { hp: 0, mana: 0, regen: 0, mregen: 0, atk: 0, armor: 0, speed: 0, as: 0, power: 0, steal: 0, thorns: 0, cdr: 0, gambit: 0, crit: 0, cleave: 0, time: 0 };
    const M = this.mods[u.team], P = u.perk;
    let boots = 0; u.chill = false;
    for (const i of u.items) {
      const it = ITEMS[i];
      for (const k in it.fx) { if (k === 'speed') boots = Math.max(boots, it.fx[k]) + (boots && it.fx[k] ? 0.04 : 0); else fx[k] += it.fx[k]; }
      if (it.slow) u.chill = true;
    }
    const oldMax = u.max, oldMana = u.maxMana;
    const promo = u.promo > 0 ? 1 : 0;
    u.max = Math.round((d.hp + d.hpL * L + fx.hp + promo * (400 + 300 * (u.ranks[3] - 1))) * this.hpBonus[u.team] * M.hp * (P.hp || 1));
    u.maxMana = Math.round(d.mana + d.manaL * L + fx.mana);
    if (u.max > oldMax && oldMax > 1) u.hp += u.max - oldMax;
    if (u.maxMana > oldMana && oldMana > 1) u.mana += u.maxMana - oldMana;
    u.hp = Math.min(u.hp, u.max); u.mana = Math.min(u.mana, u.maxMana);
    u.atk = (d.atk + d.atkL * L + fx.atk) * (promo ? 1.5 : 1) * (this.hpBonus[u.team] > 1 ? 1.2 : 1);
    u.armor = d.armor + d.armorL * L + fx.armor + promo * 5;
    u.regen = (d.regen + L * 0.25) * R.regenMult + fx.regen;
    u.mregen = (d.mregen + L * 0.12) * R.regenMult + fx.mregen + (P.mregen || 0);
    u.speed = d.speed * R.moveMult * (1 + boots + M.haste + (P.haste || 0)) * (promo ? 1.1 : 1);
    u.might = M.dmg * (P.dmg || 1); u.siege = P.siege || 1;
    u.timeK = 1 + fx.time; u.killK = M.killInc * (P.killInc || 1);
    u.as = 1 + fx.as + L * 0.02;
    u.bat = d.bat; u.range = d.range + (promo ? 0.6 : 0); u.shot = d.melee ? 0 : 14;
    u.power = 1 + fx.power + L * 0.02;
    u.steal = fx.steal; u.thorns = fx.thorns; u.cdr = Math.min(0.5, fx.cdr + (P.cdr || 0)); u.crit = fx.crit; u.cleave = fx.cleave;
    u.maxCharges = d.gambit.charges + (this.tal(u, 'k3') ? 1 : 0) + (P.charges || 0);
    u.recharge = R.gambitRechargeSec * (d.key === 'pawn' ? 0.75 : d.key === 'knight' ? 0.85 : 1) * (1 - fx.gambit) * (1 - (P.gambit || 0)) * (this.tal(u, 'k3') ? 0.75 : 1);
    u.charges = Math.min(u.charges, u.maxCharges);
  }

  remove(u) { u.dead = true; u.hp = 0; u.gone2 = true; }

  // ------------------------------------------------------------ queries
  enemies(team, x, z, r, fn, structs = false) {
    for (const u of this.units) {
      if (u.dead || u.team === team || u.gone > 0) continue;
      if (u.k >= K.tower && (!structs || this.warded(u))) continue;
      const rr = r + u.r;
      const dx = u.x - x, dz = u.z - z;
      if (dx * dx + dz * dz <= rr * rr) fn(u);
    }
  }
  list(team, x, z, r, structs = false) { const out = []; this.enemies(team, x, z, r, u => out.push(u), structs); return out; }
  warded(u) {
    if (u.k === K.king) return !u.exposed;
    if (u.k === K.tower && u.tier === 1) return !this.trouble && this.towers.some(t => t.team === u.team && t.lane === u.lane && t.tier === 0 && !t.dead);
    return false;
  }
  targetable(u, by) { return u && !u.dead && u.team !== by.team && !(u.gone > 0) && !(u.hidden > 0) && !(u.k >= K.tower && this.warded(u)); }
  nearest(by, x, z, r, filter, structs = true) {
    let best = null, bd = 1e9;
    for (const u of this.units) {
      if (!this.targetable(u, by) || (!structs && u.k >= K.tower) || (filter && !filter(u))) continue;
      const d = Math.hypot(u.x - x, u.z - z) - u.r;
      if (d <= r && d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // ------------------------------------------------------------ commands
  // Returns '' on success or a short reason.
  cmd(slot, c) {
    const u = this.heroes[slot];
    if (!u || this.winner >= 0) return 'The match is over';
    switch (c.t) {
      case 'buy': return this.buy(u, c.i);
      case 'sell': return this.sell(u, c.i);
      case 'learn': return this.learn(u, c.i);
      case 'talent': return this.pickTalent(u, c.i);
      case 'auto': u.auto = !!c.i; if (u.auto) this.autoLearn(u); return '';
      case 'autobuy': u.autoBuy = !!c.i; return '';
      case 'ping':
        if (this.t - (u.pingT ?? -9) < 0.8) return '';
        u.pingT = this.t; this.ev('ping', u.slot, c.i & 3, c.x, c.z); return '';
    }
    if (u.dead) return 'You have fallen';
    switch (c.t) {
      case 'move': {
        this.cancelRecall(u);
        const p = nearestOpen(clamp(c.x, 0, W), clamp(c.z, 0, H));
        u.order = { t: c.a ? 'amove' : 'move', x: p.x, z: p.z }; u.target = null; u.steer = null; u.windup = 0;
        this.route(u, p.x, p.z);
        return '';
      }
      case 'attack': {
        const t = this.byId.get(c.id);
        if (!t || t.dead || t.team === u.team) return 'No target';
        if (t.k >= K.tower && this.warded(t)) return t.k === K.king ? 'The King is warded. Topple an inner tower first' : 'Topple the outer tower first';
        if (!this.targetable(t, u)) return 'No target';
        this.cancelRecall(u);
        if (u.remote) { u.target = t; u.order = { t: 'attack', id: t.id }; return ''; }
        u.order = { t: 'attack', id: t.id }; u.target = t; u.steer = null; u.repath = 0; u.path = null;
        return '';
      }
      case 'steer': {
        const l = Math.hypot(c.x, c.z);
        if (l < 0.05) { u.steer = null; return ''; }
        this.cancelRecall(u);
        u.steer = { x: c.x / Math.max(1, l), z: c.z / Math.max(1, l) }; u.order = null; u.path = null; u.target = null; u.windup = 0;
        return '';
      }
      case 'stop': u.order = c.hold ? { t: 'hold' } : null; u.path = null; u.target = null; u.steer = null; u.windup = 0; return '';
      case 'cast': return this.tryCast(u, c.i, c.x, c.z);
      case 'gambit': return this.tryGambit(u, c.x, c.z);
      case 'leap': return this.leapTo(u, c.i, c.j);
      case 'use': return this.useItem(u, c.i);
      case 'recall': return this.startRecall(u);
    }
    return 'Unknown order';
  }

  route(u, x, z) { u.path = findPath(u.x, u.z, x, z); u.pi = 0; u.repath = 0.4; u.gx = x; u.gz = z; }
  cancelRecall(u) { if (u.recall > 0) { u.recall = 0; this.ev('unrecall', u.id); } }
  startRecall(u) {
    if (u.recall > 0) return '';
    if (u.recallCd > 0) return 'Recall is recharging';
    if (u.stun > 0 || u.dash || u.chan) return 'Can’t recall now';
    if (dist(u, MAP.fountains[u.team]) < R.fountainRadius) return 'Already home';
    u.recall = R.recallChannelSec; u.order = null; u.path = null; u.target = null; u.steer = null;
    this.ev('recall', u.id);
    return '';
  }

  // ------------------------------------------------------------ blitz clocks
  // The side whose clock is stopped, or -1.
  holder() {
    if (this.sudden) return -1;
    const a = this.kings[1].check, b = this.kings[0].check;
    if (a !== b) return a ? 0 : 1;
    return this.tempoT > 0 ? this.tempo : -1;
  }
  // Seconds lost per second by one side.
  drain(team) {
    if (this.t < R.clockStartSec || this.winner >= 0) return 0;
    const h = this.holder();
    return h < 0 ? 1 : h === team ? 0 : R.pressDrain;
  }
  seize(team, kind) {
    if (this.sudden) return;
    const sec = R.tempo[kind];
    this.tempoT = Math.min(R.tempoMaxSec, (this.tempo === team ? this.tempoT : 0) + sec); this.tempo = team;
  }
  // Press the clock: add `mult` increments to a side.
  gain(team, kind, by, at, mult = 1) {
    if (R.tempo[kind]) this.seize(team, kind);
    if (this.sudden || this.winner >= 0 || this.inc <= 0) return 0;
    let sec = this.inc * R.inc[kind] * mult * this.mods[team].inc;
    if (by && by.k === K.hero) sec *= by.timeK * (kind === 'kill' ? by.killK : 1);
    else if (kind === 'kill') sec *= this.mods[team].killInc;
    sec = Math.round(Math.min(sec, Math.max(0, this.clockCap - this.clock[team])) * 10) / 10;
    if (sec <= 0) return 0;
    this.clock[team] = Math.min(this.clockCap, this.clock[team] + sec);
    this.banked[team] += sec;
    if (by && by.k === K.hero) by.timeWon += sec;
    const p = at || by || this.kings[team];
    this.ev('inc', team, sec, by && by.k === K.hero ? by.slot : -1, p.x, p.z, INC_KINDS.indexOf(kind));
    return sec;
  }
  steal(team, sec) {
    if (sec <= 0 || this.winner >= 0) return;
    const foe = 1 - team, took = Math.min(sec, Math.max(0, this.clock[foe] - 1));
    if (took <= 0) return;
    this.clock[foe] -= took; this.ev('inc', foe, -took, -1, 0, 0, INC_KINDS.indexOf('steal'));
  }
  // Structures weaken as the lower clock runs down, so most matches reach the King in time.
  crumble() {
    const f = Math.min(this.clock[0] / this.base[0], this.clock[1] / this.base[1]);
    return 1 + clamp((R.crumbleFrom - f) / R.crumbleFrom, 0, 1) * R.crumbleMax;
  }
  stepClocks() {
    if (this.t < R.clockStartSec) return;
    if (!this.sudden && this.t >= this.suddenAt) { this.sudden = true; this.ev('sudden'); }
    // A King already toppling settles the match by mate.
    if (this.kings[0].fall || this.kings[1].fall) return;
    for (let s = 0; s < 2; s++) this.clock[s] = Math.max(0, this.clock[s] - DT * this.drain(s));
    if (this.tempoT > 0) this.tempoT = Math.max(0, this.tempoT - DT);
    const low = Math.min(this.clock[0], this.clock[1]);
    if (!this.trouble && (low <= this.troubleSec || this.t >= this.troubleAt)) {
      this.trouble = true; this.troubleAt = this.t; this.ev('trouble', this.clock[0] <= this.clock[1] ? 0 : 1);
      for (const k of this.kings) if (!k.exposed) this.expose(k);
    }
    if (low <= 1e-6) {
      const a = this.clock[0] <= 1e-6, b = this.clock[1] <= 1e-6;
      const loser = a && b ? (this.material(0) >= this.material(1) ? 1 : 0) : a ? 0 : 1;
      this.clock[loser] = 0;
      const k = this.kings[loser]; k.hp = 0; k.dead = true;
      this.finish(1 - loser, 'time');
    }
  }

  // ------------------------------------------------------------ economy & growth
  giveGold(u, g, src) {
    g = Math.round(g * this.income[u.team] * this.pace);
    u.gold += g; u.earned += g;
    if (src) this.ev('gold', u.slot, g, src.x, src.z);
  }
  giveXp(u, xp) {
    if (u.lvl >= R.maxLevel) return;
    u.xp += xp * this.income[u.team] * this.pace;
    while (u.lvl < R.maxLevel && u.xp >= xpToNext(u.lvl)) {
      u.xp -= xpToNext(u.lvl); u.lvl++; u.points++;
      if (u.lvl === R.ultLevel) u.ranks[3] = 1;
      if (u.lvl === R.ultLevel2) u.ranks[3] = 2;
      this.recalc(u);
      this.ev('level', u.id, u.lvl);
      if (u.auto) this.autoLearn(u);
    }
    if (u.lvl >= R.maxLevel) u.xp = 0;
  }
  canLearn(u, i) { return i >= 0 && i < 3 && u.points > 0 && u.ranks[i] < R.maxRank && u.ranks[i] < 1 + Math.ceil(u.lvl / 2.5); }
  learn(u, i) {
    if (!this.canLearn(u, i)) return u.points > 0 ? 'Needs a higher level' : 'No skill points';
    u.ranks[i]++; u.points--; return '';
  }
  autoLearn(u, talents = u.bot) {
    const b = HEROES[u.type].build;
    let guard = 20;
    while (u.points > 0 && guard--) {
      const spent = u.ranks[0] + u.ranks[1] + u.ranks[2] - 3;
      let pick = -1;
      const want = [1, 1, 1];
      for (let n = 0; n < b.length && pick < 0; n++) { want[b[n]]++; if (want[b[n]] > u.ranks[b[n]] && this.canLearn(u, b[n])) pick = b[n]; }
      if (pick < 0) for (let i = 0; i < 3; i++) if (this.canLearn(u, i)) { pick = i; break; }
      if (pick < 0 || spent > 12) break;
      this.learn(u, pick);
    }
    if (talents) { let t; while ((t = this.talentPending(u)) >= 0) this.pickTalent(u, Math.floor(this.rand() * 2)); }
  }
  pickTalent(u, c) {
    const t = this.talentPending(u);
    if (t < 0 || (c !== 0 && c !== 1)) return 'No talent to choose';
    u.talents |= 1 << (t * 2 + c);
    this.recalc(u);
    return '';
  }
  buy(u, i) {
    const it = ITEMS[i];
    if (!it) return 'No such item';
    if (u.gold < it.cost) return 'Not enough gold';
    if (!it.consumable && u.items.includes(i)) return 'Already owned';
    if (u.items.length >= R.maxItems) return 'Inventory full';
    u.gold -= it.cost; u.items.push(i); (u.owned ||= new Set()).add(i); this.recalc(u);
    this.ev('buy', u.slot, i);
    return '';
  }
  sell(u, s) {
    const i = u.items[s];
    if (i === undefined) return 'Empty slot';
    u.items.splice(s, 1); u.gold += Math.round(ITEMS[i].cost * R.sellRefund); this.recalc(u);
    return '';
  }
  // Next recommended purchase, making room by selling the cheapest early item.
  autoShop(u) {
    const next = nextBuy(u);
    if (next < 0 || u.gold < ITEMS[next].cost) return false;
    if (u.items.length >= R.maxItems) {
      let s = 0; u.items.forEach((i, k) => { if (ITEMS[i].cost < ITEMS[u.items[s]].cost) s = k; });
      if (ITEMS[u.items[s]].cost >= ITEMS[next].cost) return false;
      this.sell(u, s);
    }
    return !this.buy(u, next);
  }
  useItem(u, s) {
    const i = u.items[s], it = ITEMS[i];
    if (!it || !it.active) return 'Nothing to use';
    if ((u.itemCd[i] || 0) > 0) return 'Recharging';
    if (u.stun > 0 && it.id !== 'aegisplate') return 'Stunned';
    u.itemCd[i] = it.active.cd;
    switch (it.id) {
      case 'salve': u.items.splice(s, 1); u.salve = 6; u.itemCd[i] = 0; break;
      case 'chalice':
        for (const a of this.heroes) if (a.team === u.team && !a.dead && dist(a, u) < 6) { this.heal(a, 250, u); a.mana = Math.min(a.maxMana, a.mana + 250); }
        break;
      case 'cloak': u.hidden = 3; this.haste(u, 0.3, 3); this.dropTarget(u); break;
      case 'aegisplate': u.immune = 4; u.stun = u.root = u.slow = 0; break;
    }
    this.ev('item', u.id, i);
    return '';
  }
  dropTarget(u) { for (const o of this.units) if (o.target === u) { o.target = null; if (o.order?.t === 'attack') o.order = null; } }

  // ------------------------------------------------------------ combat
  heal(u, n, by) {
    if (u.dead || n <= 0) return;
    const h = Math.min(n, u.max - u.hp); u.hp += h;
    if (by && by.k === K.hero) by.healDone += h;
    if (h >= 20) this.ev('heal', u.id, Math.round(h));
  }
  addShield(u, n, t = 4) { u.shield = Math.max(u.shield, 0) + n; u.shield = Math.min(u.shield, u.max * 0.8); u.shieldT = Math.max(u.shieldT, t); }
  cc(u, kind, t, amt = 0) {
    if (u.dead || isStruct(u) || u.immune > 0 || u.gone > 0) return;
    if (u.type === U.boss && u.k === K.neutral) { if (kind !== 'slow') return; amt *= 0.5; }
    if (u.promo > 0) t *= 0.5;
    if (kind === 'stun') { u.stun = Math.max(u.stun, t); u.windup = 0; if (u.k === K.hero) { this.cancelRecall(u); u.buffer = null; } }
    else if (kind === 'root') { u.root = Math.max(u.root, t); if (u.k === K.hero) this.cancelRecall(u); }
    else if (kind === 'slow') { u.slowAmt = u.slow > 0 ? Math.max(u.slowAmt, amt) : amt; u.slow = Math.max(u.slow, t); }
  }
  haste(u, amt, t) { u.hasteAmt = u.haste > 0 ? Math.max(u.hasteAmt, amt) : amt; u.haste = Math.max(u.haste, t); }

  threatens(a, b) {
    return attacks(this.moveOf(a), Math.floor(a.x), Math.floor(a.z), Math.floor(b.x), Math.floor(b.z), a.team);
  }

  // kind: 0 attack, 1 spell, 2 pure
  damage(src, dst, amt, kind = 0, flags = 0) {
    if (!dst || dst.dead || amt <= 0 || this.winner >= 0) return 0;
    if (dst.gone > 0) return 0;
    const owner = src && src.owner ? src.owner : src;
    if (isStruct(dst)) {
      if (this.warded(dst)) return 0;
      if (kind === 1) amt *= R.structureSpellMult;
      if (src && src.k === K.creep && UNITS[src.type].siege) amt *= UNITS[src.type].siege;
      if (src && src.k === K.hero) {
        if (this.tal(src, 'r4')) amt *= 1.6;
        amt *= R.siegeMult * src.siege;
        if (!this.creepsNear(src.team, dst)) amt *= 1 - R.backdoorGuard * (this.trouble ? 0.3 : 1);
      }
      amt *= this.crumble();
      if (this.trouble) amt *= 1.5 + (this.t - this.troubleAt) / 40;
      if (dst.k === K.king) {
        if (dst.check) amt *= R.checkDamageMult;
        amt *= 1 + dst.held * R.pressurePerSquare;
      }
      dst.lastHurt = this.t;
    } else if (src && src.k === K.creep && UNITS[src.type].siege) amt *= 0.5;
    if (src && src.k === K.hero) {
      amt *= src.might;
      if (src.fury > 0) amt *= 1.5;
      if (this.teamBuff[src.team] > 0) amt *= 1.2;
      if (src.type === 4) amt *= 1 + 0.25 * clamp((advance(src.team, src.z) - 0.4) / 0.45, 0, 1);
      if (!isStruct(dst) && kind < 2 && this.threatens(src, dst)) { amt *= 1 + R.threatBonus; flags |= 4; }
    }
    if (kind === 0) amt *= 1 - (R.armorK * dst.armor) / (1 + R.armorK * Math.abs(dst.armor));
    else if (kind === 1 && dst.k === K.hero) amt *= 0.8;
    if (dst.k === K.hero) {
      if (dst.type === 2) amt *= 0.88;
      if (dst.immune > 0) amt *= 0.6;
      if (src && src.k === K.creep) amt *= 0.6;
      if (dst.fort > 0) amt *= 0.75;
    }
    if (dst.shield > 0) { const a = Math.min(dst.shield, amt); dst.shield -= a; amt -= a; if (amt <= 0) { this.ev('hit', dst.id, 0, src ? src.id : 0, flags | 8); return 0; } }
    dst.hp -= amt;
    if (owner && owner.k === K.hero) {
      owner.lastCombat = this.t;
      if (dst.k === K.hero) { owner.dmgDone += amt; dst.hurtBy.set(owner.slot, this.t); }
      if (isStruct(dst)) owner.towerDmg += amt;
      if (kind === 0 && src === owner && owner.steal > 0 && !isStruct(dst)) owner.hp = Math.min(owner.max, owner.hp + amt * owner.steal);
      if (kind === 1 && owner.chill) this.cc(dst, 'slow', 1.5, 0.2);
    }
    if (dst.k === K.hero) {
      dst.lastHurt = this.t; dst.lastCombat = this.t;
      if (src && (src.k === K.hero || src.k >= K.tower)) { this.cancelRecall(dst); dst.renew = Math.min(dst.renew, src.k === K.hero ? 0 : dst.renew); }
      if (src && src.k === K.hero) this.aggro(src, dst);
      if (kind === 0 && dst.thorns > 0 && src && !isStruct(src) && src !== dst) this.damage(dst, src, amt * dst.thorns, 2, 16);
    }
    if (dst.k === K.neutral && src && !dst.target) this.wakeCamp(dst, src);
    if ((dst.k === K.hero || (owner && owner.k === K.hero) || isStruct(dst) && kind === 1) && !(flags & 16)) this.ev('hit', dst.id, Math.round(amt), src ? src.id : 0, flags | (kind === 1 ? 2 : 0));
    if (dst.hp <= 0) this.kill(dst, owner);
    return amt;
  }
  creepsNear(team, s) {
    for (const u of this.units) if (u.k === K.creep && u.team === team && !u.dead && !u.owner && Math.abs(u.x - s.x) < 7 && Math.abs(u.z - s.z) < 7) return true;
    return false;
  }
  aggro(src, dst) {
    for (const u of this.units) {
      if (u.dead || u.team !== dst.team) continue;
      if (u.k === K.tower && dist(u, src) <= u.range + src.r) { if (!u.target || u.target.k !== K.hero) { u.target = src; } }
      else if (u.k === K.creep && !u.owner && dist(u, src) < 4 && (!u.target || u.target.k !== K.hero)) { u.target = src; u.aggroT = R.heroAggroSec; }
    }
  }

  kill(u, by) {
    if (u.k === K.hero && u.aegis > 0) {
      u.aegis = 0; u.hp = u.max * 0.6; u.mana = u.maxMana; u.stun = u.root = u.slow = u.burn = 0; u.immune = 1.5;
      this.dropTarget(u); this.ev('aegis', u.id); return;
    }
    if (u.k === K.king) {
      // The last of the King's resolve: the court falls away and mate follows.
      u.hp = 1;
      if (!u.fall) { u.fall = 0.01; this.ev('collapse', u.id); }
      return;
    }
    u.hp = 0; u.dead = true; u.target = null;
    const killer = by && by.k === K.hero ? by : null;
    if (u.k === K.hero) {
      let k = killer;
      if (!k || k.team === u.team) { let bt = this.t - 10; k = null; for (const [s, t] of u.hurtBy) if (t > bt) { bt = t; k = this.heroes[s]; } }
      const helpers = [...u.hurtBy].filter(([s, t]) => this.t - t < 10 && (!k || s !== k.slot)).map(([s]) => this.heroes[s]);
      u.deaths++; const bounty = u.streak; u.streak = 0;
      u.respawn = Math.min(R.respawnMaxSec, R.respawnBaseSec + R.respawnPerLevelSec * u.lvl) * (this.trouble ? 1.2 : 1) * this.mods[u.team].respawn * (u.perk.respawn || 1);
      u.order = u.path = u.steer = u.dash = u.chan = u.buffer = u.forced = null; u.recall = 0; u.gone = 0;
      u.stun = u.root = u.slow = u.haste = u.shield = u.burn = u.hidden = u.immune = u.fury = u.renew = u.runeHaste = u.decree = u.tempo = u.fort = 0; u.salve = 0;
      if (u.promo > 0) { u.promo = 0; this.recalc(u); u.hp = 0; }
      u.killer = k ? k.id : by ? by.id : 0;
      this.score[1 - u.team]++;
      let multi = 0, first = 0;
      const gold = R.killGold + R.killGoldPerLevel * u.lvl + Math.max(0, bounty - 2) * R.streakGold + (this.score[1 - u.team] < this.score[u.team] - 3 ? R.comebackGold : 0);
      if (k) {
        k.kills++; k.streak++;
        k.multi = this.t - k.multiT < 12 ? k.multi + 1 : 1; k.multiT = this.t; multi = k.multi;
        if (!this.firstBlood) { this.firstBlood = true; first = 1; }
        this.giveGold(k, gold + first * 100, u);
        this.giveXp(k, R.killXp + R.killXpPerLevel * u.lvl);
        for (const h of helpers) { h.assists++; this.giveGold(h, gold * R.assistGoldShare / Math.max(1, helpers.length) + 30, u); this.giveXp(h, (R.killXp + R.killXpPerLevel * u.lvl) * 0.6); }
      }
      u.hurtBy.clear();
      this.ev('kill', k ? k.id : by ? by.id : 0, u.id, multi, first, k ? k.streak : 0);
      this.gain(1 - u.team, 'kill', k, u);
      this.steal(1 - u.team, this.mods[1 - u.team].steal);
      return;
    }
    const d = UNITS[u.type];
    if (u.k === K.tower) {
      const side = 1 - u.team;
      for (const h of this.heroes) if (h.team === side) { this.giveGold(h, R.towerGold, h === killer ? u : null); this.giveXp(h, 120); }
      this.ev('tower', u.id, u.team, u.lane, u.tier);
      this.gain(side, 'tower', killer, u);
      const king = this.kings[u.team];
      if (u.tier === 1 && !king.exposed) this.expose(king);
      return;
    }
    this.ev('die', u.id, u.type, u.team, u.x, u.z, by ? by.id : 0);
    if (u.camp) { u.camp.alive--; if (u.camp.alive <= 0) u.camp.next = this.t + R.campRespawnSec; }
    if (u.type === U.boss) {
      this.boss.unit = null; this.boss.next = this.t + R.bossRespawnSec;
      const side = by && by.team < 2 ? by.team : -1;
      if (side >= 0) {
        this.teamBuff[side] = R.bossBuffSec;
        for (const h of this.heroes) if (h.team === side) { this.giveGold(h, d.gold, h === killer ? u : null); this.giveXp(h, d.xp); }
        const heir = killer || this.heroes.find(h => h.team === side && !h.dead);
        if (heir) heir.aegis = R.aegisSec;
        this.ev('boss', side, heir ? heir.id : 0);
        this.gain(side, 'boss', killer, u);
      }
      return;
    }
    const scale = 1 + this.t / 400;
    if (killer) {
      killer.lh++; this.giveGold(killer, d.gold * scale, u);
      if (!u.owner && ++killer.pawnInc >= R.pawnsPerInc) { killer.pawnInc = 0; this.gain(killer.team, 'pawns', killer, u); }
    }
    const side = u.k === K.neutral ? (by ? by.team : -1) : 1 - u.team;
    if (side === 0 || side === 1) {
      const near = this.heroes.filter(h => h.team === side && !h.dead && dist(h, u) < R.xpShareRadius);
      if (killer && !near.includes(killer)) near.push(killer);
      for (const h of near) {
        this.giveXp(h, d.xp * scale / Math.pow(near.length, 0.6));
        if (h !== killer && u.k === K.creep && !u.owner) this.giveGold(h, d.gold * 0.25);
      }
    }
  }
  expose(king) { king.exposed = true; king.ward = false; this.ev('exposed', king.team); }

  finish(team, reason) {
    if (this.winner >= 0) return;
    this.winner = team; this.reason = reason;
    this.ev('end', team, reason === 'mate' ? 0 : reason === 'time' ? 1 : 2);
  }

  // ------------------------------------------------------------ attacks
  attack(u, t) {
    const rate = u.k === K.hero ? u.as + (u.decree > 0 ? u.decreeAmt : 0) : 1;
    u.cd = u.bat / rate;
    u.face = Math.atan2(t.z - u.z, t.x - u.x);
    u.swings = (u.swings + 1) & 255;
    let dmg = u.atk, flags = 0;
    if (u.k === K.hero) {
      u.hidden = 0;
      if (u.crit > 0 && this.rand() < u.crit) { dmg *= 1.8; flags |= 1; }
      if (u.tempo > 0) { dmg *= 1.6; u.tempo = 0; flags |= 1; }
      u.hits++;
      if (u.type === 3 && u.hits % 4 === 0) flags |= 32;
      this.ev('swing', u.id, t.id);
    } else if (u.k === K.tower) {
      if (t.k === K.hero) { u.heat = u.heatOn === t ? Math.min(4, (u.heat || 0) + 1) : 0; u.heatOn = t; dmg *= 1 + 0.2 * u.heat; }
      else if (t.k === K.creep) dmg = Math.max(dmg, t.max * (t.type === U.siege ? 0.14 : 0.2));
    }
    if (u.shot) {
      if (this.shots.length < R.maxProjectiles) this.shots.push({ id: this.nextId++, src: u, team: u.team, tgt: t, x: u.x, z: u.z, sp: u.shot, dmg, flags, kind: u.k === K.hero ? u.type : 10 + u.type });
    } else this.land(u, t, dmg, flags);
  }
  land(u, t, dmg, flags) {
    this.damage(u, t, dmg, 0, flags & 1);
    if (u.k !== K.hero || isStruct(t)) return;
    if (flags & 32) { this.enemies(u.team, t.x, t.z, 1.8, o => { if (o !== t) this.damage(u, o, dmg * 0.6, 1); }); this.ev('burst', 3, t.x, t.z, 1.8); }
    const cleave = u.cleave + (u.promo > 0 ? 0.6 : 0);
    if (cleave > 0) this.enemies(u.team, t.x, t.z, 1.6, o => { if (o !== t) this.damage(u, o, dmg * cleave, 2, 16); });
  }

  // ------------------------------------------------------------ abilities
  spell(u, i) { const a = HEROES[u.type].abilities[i]; return val(a.dmg, u.ranks[i]) * u.power; }
  castBlock(u, i) {
    const a = HEROES[u.type].abilities[i];
    if (!a) return 'No such ability';
    if (!u.ranks[i]) return `Unlocks at level ${R.ultLevel}`;
    if (u.cds[i] > 0) return 'Not ready';
    if (u.mana < val(a.mana, u.ranks[i])) return 'Not enough mana';
    return '';
  }
  tryCast(u, i, x, z) {
    const why = this.castBlock(u, i);
    const busy = u.stun > 0 || u.dash || u.chan || u.forced;
    if (why === 'Not ready' && u.cds[i] <= R.bufferSec) { u.buffer = { c: { t: 'cast', i, x, z }, t: R.bufferSec + 0.05 }; return ''; }
    if (why) return why;
    if (busy) { if (u.stun > R.bufferSec) return 'Stunned'; u.buffer = { c: { t: 'cast', i, x, z }, t: R.bufferSec + (u.dash ? 0.4 : 0) }; return ''; }
    return this.cast(u, i, x, z);
  }
  zone(o) {
    if (this.zones.length >= R.maxZones) this.zones.shift();
    const z = { id: this.nextId++, t: 0, delay: 0, dur: 0, every: 0.5, tickT: 0, fired: false, ...o };
    this.zones.push(z); return z;
  }
  inZone(z, u) {
    const dx = u.x - z.x, dz = u.z - z.z, d = Math.hypot(dx, dz);
    if (z.shape === Z.circle) return d <= z.r + u.r;
    if (z.shape === Z.line) return segDist(u.x, u.z, z.x, z.z, z.x + z.dx * z.r, z.z + z.dz * z.r) <= z.w + u.r;
    if (d > z.r + u.r) return false;
    const w = z.w + u.r;
    const onCross = Math.abs(dx) <= w || Math.abs(dz) <= w;
    const onX = Math.abs(dx - dz) * Math.SQRT1_2 <= w || Math.abs(dx + dz) * Math.SQRT1_2 <= w;
    return z.shape === Z.cross ? onCross : z.shape === Z.x ? onX : onCross || onX;
  }
  zoneHits(z, fn) { for (const u of this.units.slice()) if (!u.dead && u.team !== z.team && u.k < K.tower && !(u.gone > 0) && this.inZone(z, u)) fn(u); }

  // Bishop passive
  amp(u, t, dmg) { return u.type === 1 ? dmg * (1 + 0.3 * clamp(dist(u, t) / 7, 0, 1)) : dmg; }
  hitSpell(u, t, dmg, flags = 0) { return this.damage(u, t, this.amp(u, t, dmg) * (t.k === K.creep ? 0.8 : 1), 1, flags); }

  cast(u, i, x, z) {
    const a = HEROES[u.type].abilities[i], rank = u.ranks[i];
    let dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = Math.cos(u.face); dz = Math.sin(u.face); d = 1; x = u.x + dx; z = u.z + dz; }
    const nx = dx / d, nz = dz / d;
    if (a.aim === 'point' && d > a.range) { x = u.x + nx * a.range; z = u.z + nz * a.range; d = a.range; }
    let dmg = this.spell(u, i);
    const team = u.team;

    // pre-checks that refuse without spending
    let pre = null;
    if (a.id === 'fork') {
      pre = this.list(team, u.x, u.z, a.radius).filter(o => !(o.hidden > 0)).sort((p, q) => ((p.k === K.hero ? 0 : 10) + dist(p, u)) - ((q.k === K.hero ? 0 : 10) + dist(q, u))).slice(0, this.tal(u, 'k2') ? 3 : 2);
      if (!pre.length) return 'No foes in reach';
    } else if (a.id === 'nightrider') {
      pre = this.list(team, x, z, a.radius).filter(o => !(o.hidden > 0));
      if (!pre.length) { const n = this.nearest(u, x, z, 3, o => o.k === K.hero, false) || this.nearest(u, x, z, 2.5, null, false); if (n && dist(n, u) <= a.range + 1.5) pre = [n]; else return 'No foes there'; }
    } else if (a.id === 'passant' && u.root > 0) return 'Pinned';

    u.mana -= val(a.mana, rank);
    u.cds[i] = val(a.cd, rank) * (1 - u.cdr);
    this.cancelRecall(u);
    u.hidden = 0; u.windup = 0;
    if (a.aim !== 'self') u.face = Math.atan2(nz, nx);
    u.castN = (u.castN + 1) & 255; u.lastCast = i;
    const code = u.type * 4 + i;
    this.ev('cast', u.id, code, x, z);

    switch (a.id) {
      // ---- Knight
      case 'joust': {
        if (this.tal(u, 'k1')) dmg *= 1.3;
        const ex = u.x + nx * a.range, ez = u.z + nz * a.range;
        this.enemies(team, u.x + nx * a.range / 2, u.z + nz * a.range / 2, a.range, o => { if (segDist(o.x, o.z, u.x, u.z, ex, ez) <= a.width + o.r) this.hitSpell(u, o, dmg); });
        break;
      }
      case 'fork': {
        const both = pre.length >= 2;
        for (const o of pre) this.shots.push({ id: this.nextId++, src: u, team, tgt: o, x: u.x, z: u.z, sp: 16, dmg: dmg * (both ? 1.4 : 1), kind: 30, spell: true, onHit: both ? t => this.cc(t, 'slow', 2, 0.35) : null });
        if (both && pre.filter(o => o.k === K.hero).length >= 2) this.ev('forked', u.id);
        break;
      }
      case 'outpost': {
        const k = advance(team, u.z) > 0.5 ? 1.5 : 1;
        this.addShield(u, dmg * k, a.dur); this.haste(u, 0.25 * k, a.dur);
        break;
      }
      case 'nightrider': {
        const n = 5 + (this.tal(u, 'k4') ? 3 : 0);
        u.chan = { kind: 'ride', left: n, t: 0, dmg, x: pre[0].x, z: pre[0].z, last: null, r: a.radius + 1 };
        u.gone = 1; u.order = null; u.path = null; u.target = null; this.dropTarget(u);
        break;
      }
      // ---- Bishop
      case 'skewer': {
        const fire = off => {
          const ox = u.x - nz * off, oz = u.z + nx * off;
          this.shots.push({ id: this.nextId++, src: u, team, x: ox, z: oz, dx: nx, dz: nz, sp: 20, left: a.range, w: a.width, dmg, kind: 31, pierce: true, hit: new Set(),
            onEnd: s => { let far = null; for (const o of s.hit) if (!o.dead) far = o; if (far && s.hit.size > 1) { this.hitSpell(u, far, dmg * 0.5, 1); this.ev('burst', 1, far.x, far.z, 1); } } });
        };
        if (this.tal(u, 'b1')) { fire(-0.7); fire(0.7); } else fire(0);
        break;
      }
      case 'pin': {
        const r = a.radius * (this.tal(u, 'b3') ? 1.4 : 1), dur = val(a.dur, rank);
        this.zone({ src: u, team, code, shape: Z.circle, x, z, r, delay: a.delay, fire: zz => this.zoneHits(zz, o => { this.hitSpell(u, o, dmg); this.cc(o, 'root', dur); }) });
        break;
      }
      case 'blessing': {
        if (this.tal(u, 'b2')) dmg *= 1.4;
        let ally = null;
        for (const o of this.heroes) if (o !== u && o.team === team && !o.dead && dist(o, u) <= a.radius && (!ally || o.hp / o.max < ally.hp / ally.max)) ally = o;
        for (const o of ally ? [u, ally] : [u]) { this.heal(o, dmg, u); this.haste(o, 0.2, 2.5); this.ev('bless', u.id, o.id); }
        break;
      }
      case 'greekgift':
        this.zone({ src: u, team, code, shape: this.tal(u, 'b4') ? Z.star : Z.x, x, z, r: a.radius, w: a.width, delay: a.delay,
          fire: zz => this.zoneHits(zz, o => { this.hitSpell(u, o, dmg); this.cc(o, 'slow', 3, 0.4); o.burn = 3; o.burnDps = dmg * 0.1; o.burnBy = u; }) });
        break;
      // ---- Rook
      case 'quake': {
        const big = this.tal(u, 'r1'), r = a.radius * (big ? 1.35 : 1);
        this.enemies(team, u.x, u.z, r, o => { this.hitSpell(u, o, dmg); this.cc(o, 'slow', 2.5, big ? 0.5 : 0.35); });
        break;
      }
      case 'castle': {
        if (this.tal(u, 'r2')) dmg *= 1.5;
        let ally = null, bd = a.radius + 1;
        for (const o of this.heroes) if (o !== u && o.team === team && !o.dead && !(o.gone > 0) && dist(o, u) <= a.range + 1) { const e = Math.hypot(o.x - x, o.z - z); if (e < bd) { bd = e; ally = o; } }
        if (ally && !(u.root > 0)) {
          const p = nearestOpen(ally.x + (u.x - ally.x) * 0.15, ally.z + (u.z - ally.z) * 0.15);
          this.addShield(ally, dmg, 4); this.addShield(u, dmg, 4);
          this.ev('bless', u.id, ally.id);
          this.startDash(u, p.x, p.z, { kind: 'rush', speed: 18 });
        } else { this.addShield(u, dmg * 1.5, 4); u.fort = 4; }
        break;
      }
      case 'openfile': {
        const go = (delay, k) => this.zone({ src: u, team, code, shape: Z.cross, x: u.x, z: u.z, r: a.radius, w: a.width, delay, follow: u,
          fire: zz => this.zoneHits(zz, o => { this.hitSpell(u, o, dmg * k); this.cc(o, 'stun', 0.7); }) });
        go(a.delay, 1); if (this.tal(u, 'r3')) go(a.delay + 0.7, 0.7);
        break;
      }
      case 'seventh':
        this.zone({ src: u, team, code, shape: Z.circle, x, z, r: a.radius, delay: a.delay, fire: zz => {
          this.zoneHits(zz, o => { this.hitSpell(u, o, dmg); this.cc(o, 'stun', 1.6); });
          for (const o of this.units) {
            if (o.dead) continue;
            if (o.team === team && o.k === K.creep && Math.hypot(o.x - x, o.z - z) < 6) { o.hp = o.max; this.addShield(o, 200, 8); this.haste(o, 0.3, 6); }
            if (o.team !== team && isStruct(o) && Math.hypot(o.x - x, o.z - z) < zz.r + o.r) this.damage(u, o, dmg * 2, 1);
          }
        } });
        break;
      // ---- Queen
      case 'lance':
        this.shots.push({ id: this.nextId++, src: u, team, x: u.x, z: u.z, dx: nx, dz: nz, sp: 18, left: a.range, w: a.width, dmg, kind: 32, pierce: this.tal(u, 'q1'), stopHero: true, hit: new Set(),
          onHit: t => { if (t.k === K.hero) { this.ev('burst', 3, t.x, t.z, 1.5); this.enemies(team, t.x, t.z, 1.5, o => { if (o !== t) this.hitSpell(u, o, dmg * 0.5); }); } } });
        break;
      case 'dominion':
        this.zone({ src: u, team, code, shape: Z.circle, x, z, r: a.radius * (this.tal(u, 'q2') ? 1.35 : 1), delay: 0.15, dur: a.dur, every: 0.5,
          pulse: zz => this.zoneHits(zz, o => { this.hitSpell(u, o, dmg); this.cc(o, 'slow', 0.7, 0.35); }) });
        break;
      case 'decree':
        u.decree = a.dur + (this.tal(u, 'q3') ? 3 : 0); u.decreeAmt = val(a.dmg, rank); u.cd = Math.min(u.cd, 0.1);
        break;
      case 'star': {
        const go = (delay, k) => this.zone({ src: u, team, code, shape: Z.star, x: u.x, z: u.z, r: a.radius, w: a.width, delay, follow: u,
          fire: zz => this.zoneHits(zz, o => this.hitSpell(u, o, dmg * k)) });
        go(a.delay, 1); if (this.tal(u, 'q4')) go(a.delay + 0.8, 0.6);
        break;
      }
      // ---- Pawn
      case 'passant': {
        let tgt = null, bt = 1e9;
        this.enemies(team, u.x + nx * a.range / 2, u.z + nz * a.range / 2, a.range / 2 + 0.5, o => {
          if (o.hidden > 0) return;
          const along = (o.x - u.x) * nx + (o.z - u.z) * nz, off = Math.abs((o.x - u.x) * nz - (o.z - u.z) * nx);
          if (along < -0.2 || along > a.range + 0.3 || off > a.width + o.r + 0.4) return;
          const s = along - (o.k === K.hero ? 10 : 0);
          if (s < bt) { bt = s; tgt = o; }
        });
        if (tgt) {
          const l = dist(u, tgt) || 1, ex = (tgt.x - u.x) / l, ez = (tgt.z - u.z) / l;
          let p = { x: tgt.x + ex * (tgt.r + 0.7), z: tgt.z + ez * (tgt.r + 0.7) };
          if (blocked(p.x, p.z)) p = nearestOpen(tgt.x, tgt.z);
          this.startDash(u, p.x, p.z, { kind: 'rush', speed: 20, end: () => {
            if (tgt.dead) return;
            this.hitSpell(u, tgt, dmg); this.cc(tgt, 'slow', 2, 0.4); if (this.tal(u, 'p3')) this.cc(tgt, 'stun', 1);
            u.face = Math.atan2(tgt.z - u.z, tgt.x - u.x); u.target = tgt; u.cd = Math.min(u.cd, 0.15);
            if (!u.steer) u.order = { t: 'attack', id: tgt.id };
            this.ev('burst', 4, tgt.x, tgt.z, 1);
          } });
        } else {
          const p = this.clipLine(u.x, u.z, nx, nz, a.range * 0.7);
          this.startDash(u, p.x, p.z, { kind: 'rush', speed: 20 });
        }
        break;
      }
      case 'chain': {
        for (const m of this.units) if (m.owner === u && !m.dead) this.remove(m);
        const n = this.tal(u, 'p1') ? 3 : 2;
        for (let s = 0; s < n; s++) {
          const ang = u.face + (s - (n - 1) / 2) * 1.4, p = nearestOpen(u.x + Math.cos(ang) * 1, u.z + Math.sin(ang) * 1);
          const m = this.spawn(U.squire, team, p.x, p.z);
          m.owner = u; m.life = a.dur; m.max = m.hp = 220 + 90 * rank + 25 * u.lvl; m.atk = dmg; m.face = u.face;
          this.ev('summon', m.id, m.x, m.z);
        }
        break;
      }
      case 'sacrifice': {
        u.hp = Math.max(1, u.hp - u.hp * 0.08);
        let got = 0;
        this.enemies(team, u.x, u.z, a.radius, o => { this.hitSpell(u, o, dmg); got += o.k === K.hero ? 0.6 : 0.15; });
        this.heal(u, dmg * Math.min(1.5, got) * (this.tal(u, 'p2') ? 2 : 1), u);
        break;
      }
      case 'promote': {
        u.promo = a.dur + (this.tal(u, 'p4') ? 6 : 0);
        this.recalc(u); u.charges = u.maxCharges; u.stun = u.root = u.slow = 0;
        this.enemies(team, u.x, u.z, a.radius, o => { this.hitSpell(u, o, dmg); this.knock(o, u.x, u.z, 1.5); });
        break;
      }
    }
    return '';
  }

  clipLine(x, z, nx, nz, len) {
    let px = x, pz = z;
    for (let s = 0.25; s <= len; s += 0.25) { const qx = x + nx * s, qz = z + nz * s; if (blocked(qx, qz)) break; px = qx; pz = qz; }
    return { x: px, z: pz };
  }
  knock(o, fx, fz, d) {
    if (o.dead || isStruct(o) || o.immune > 0 || o.dash || (o.k === K.neutral && o.type === U.boss)) return;
    const l = Math.hypot(o.x - fx, o.z - fz) || 1;
    const p = this.clipLine(o.x, o.z, (o.x - fx) / l, (o.z - fz) / l, d);
    o.forced = { x: p.x, z: p.z, sp: d / 0.2 };
    if (o.k === K.hero) { o.epoch++; o.path = null; }
  }

  // ------------------------------------------------------------ gambits
  gambitTargets(u) {
    const out = [];
    for (const o of this.units) {
      if (o.dead || o.team === u.team || o.k >= K.tower || o.gone > 0 || o.hidden > 0) continue;
      if (Math.abs(o.x - u.x) > 7 || Math.abs(o.z - u.z) > 7) continue;
      out.push({ x: o.x, z: o.z, hero: o.k === K.hero });
    }
    return out;
  }
  tryGambit(u, x, z) {
    if (u.charges < 1) {
      if (u.recharge - u.chargeT <= R.bufferSec) { u.buffer = { c: { t: 'gambit', x, z }, t: R.bufferSec + 0.05 }; return ''; }
      return 'Gambit recharging';
    }
    if (u.root > 0) return 'Pinned';
    if (u.stun > R.bufferSec) return 'Stunned';
    if (u.stun > 0 || u.dash || u.lock > 0 || u.forced || u.chan) { if (u.chan) return 'Busy'; u.buffer = { c: { t: 'gambit', x, z }, t: R.bufferSec + 0.3 }; return ''; }
    const mv = chooseGambit(this.moveOf(u), u.x, u.z, x, z, this.gambitTargets(u));
    if (!mv) return 'No legal move that way';
    this.gambit(u, mv);
    return '';
  }
  // A gambit to an exact square, chosen ahead by a remote player's browser.
  leapTo(u, i, j) {
    if (u.charges < 1) return 'Gambit recharging';
    if (u.root > 0) return 'Pinned';
    if (u.stun > 0) return 'Stunned';
    if (u.dash || u.forced || u.chan) return 'Busy';
    const ci = Math.floor(u.x), cj = Math.floor(u.z), move = this.moveOf(u);
    let mv = gambitMoves(move, ci, cj).find(m => m.i === i && m.j === j);
    if (!mv) {
      // Positions can differ by a square in flight; accept the same shape from a neighbour.
      for (const [a, b] of ALL8) { mv = gambitMoves(move, ci + a, cj + b).find(m => m.i === i && m.j === j); if (mv) break; }
      if (!mv) return 'No legal move that way';
    }
    this.gambit(u, mv);
    return '';
  }
  gambit(u, mv) {
    const move = this.moveOf(u), d = HEROES[u.type];
    u.charges--; u.lock = R.gambitLockSec;
    this.cancelRecall(u); u.windup = 0;
    const tx = mv.i + 0.5, tz = mv.j + 0.5;
    const dmg = (d.gambit.dmg[0] + d.gambit.dmg[1] * (u.lvl - 1)) * (1 + (u.power - 1) * 0.5);
    const leap = !!mv.leap;
    const keepSteer = u.steer;
    if (u.order && u.order.t !== 'attack') { u.order = null; }
    u.path = null; u.repath = 0;
    this.ev('gambit', u.id, u.x, u.z, tx, tz, leap ? 1 : 0);
    const diag = mv.di && mv.dj;
    this.startDash(u, tx, tz, {
      kind: leap ? 'leap' : 'slide', move, dmg, hit: new Set(), carry: null, speed: R.slideSpeed * (move === 'rook' ? 0.9 : 1),
      end: dash => {
        let heroes = 0, capped = null;
        const r = leap ? R.captureRadius + 0.35 : R.captureRadius;
        const hitList = this.list(u.team, u.x, u.z, r);
        if (dash.carry && !dash.carry.dead && !hitList.includes(dash.carry)) hitList.push(dash.carry);
        hitList.sort((p, q) => ((p.k === K.hero ? 0 : 5) + dist(p, u)) - ((q.k === K.hero ? 0 : 5) + dist(q, u)));
        for (const o of hitList) {
          const main = !capped; if (main) capped = o;
          if (o.k === K.hero) heroes++;
          if (dash.hit.has(o) && !main) continue;
          const base = dash.hit.has(o) ? dmg * R.captureBonus : dmg * (main ? 1 + R.captureBonus : 1);
          this.damage(u, o, base * (o.k === K.creep ? 0.8 : 1), 1, main ? 1 : 0);
          dash.hit.add(o);
        }
        if (leap) {
          u.tempo = 3;
          if (heroes >= 2) { for (const o of hitList) if (o.k === K.hero) this.cc(o, 'stun', 1.1); this.ev('forked', u.id); }
          else if (capped && capped.k === K.hero) this.cc(capped, 'slow', 1.2, 0.3);
        }
        if (move === 'rook' && capped && capped.k === K.hero) { this.cc(capped, 'stun', 0.9); }
        if (move === 'bishop') for (const o of dash.hit) this.cc(o, 'slow', 1.5, 0.25);
        if (move === 'pawn' && diag && capped) { u.charges = Math.min(u.maxCharges, u.charges + 1); }
        if (capped) {
          this.ev('capture', u.id, capped.id, capped.k === K.hero ? 1 : 0);
          if (capped.k === K.hero && this.t - u.moveIncAt >= R.moveIncGapSec) { u.moveIncAt = this.t; this.gain(u.team, 'move', u, capped); }
          if (u.remote) { if (!capped.dead) u.target = capped; }
          else if (!capped.dead && !keepSteer && !u.steer) { u.target = capped; if (capped.k === K.hero || !u.order) u.order = { t: 'attack', id: capped.id }; }
          u.cd = Math.min(u.cd, 0.1);
        }
        this.ev('land', u.id, u.x, u.z);
      },
    });
  }
  startDash(u, x, z, o) {
    const d = Math.hypot(x - u.x, z - u.z);
    const dur = o.kind === 'leap' ? R.leapSec + d * 0.03 : Math.max(0.12, d / o.speed);
    u.dash = { sx: u.x, sz: u.z, tx: x, tz: z, t: 0, dur, ...o };
    if (d > 0.05) u.face = Math.atan2(z - u.z, x - u.x);
    u.epoch++;
  }
  stepDash(u) {
    const D = u.dash;
    D.t += DT;
    const k = Math.min(1, D.t / D.dur);
    const px = u.x, pz = u.z;
    u.x = D.sx + (D.tx - D.sx) * k; u.z = D.sz + (D.tz - D.sz) * k;
    if (D.kind === 'slide') {
      let stop = false;
      this.enemies(u.team, u.x, u.z, 0.55, o => {
        if (D.hit.has(o) || segDist(o.x, o.z, px, pz, u.x, u.z) > 0.6 + o.r) return;
        if (o.k === K.hero) {
          if (D.move === 'rook') { if (!D.carry && !(o.immune > 0) && !o.dash) { D.carry = o; D.hit.add(o); this.damage(u, o, D.dmg, 1); this.cc(o, 'stun', 0.5); } }
          else if (!D.stopAt) { D.stopAt = o; stop = true; }
          return;
        }
        D.hit.add(o); this.damage(u, o, D.dmg * 0.8, 1);
      });
      if (D.carry && !D.carry.dead) {
        const l = Math.hypot(D.tx - D.sx, D.tz - D.sz) || 1;
        const cx = u.x + (D.tx - D.sx) / l * 0.8, cz = u.z + (D.tz - D.sz) / l * 0.8;
        if (!blocked(cx, cz)) { D.carry.x = cx; D.carry.z = cz; D.carry.epoch++; D.carry.path = null; } else stop = true;
      }
      if (stop) { if (D.stopAt) { const l = Math.hypot(D.tx - D.sx, D.tz - D.sz) || 1; const bx = D.stopAt.x - (D.tx - D.sx) / l * 0.7, bz = D.stopAt.z - (D.tz - D.sz) / l * 0.7; if (!blocked(bx, bz)) { u.x = bx; u.z = bz; } } D.t = D.dur; }
    }
    if (D.t >= D.dur) {
      u.dash = null; u.epoch++;
      if (blocked(u.x, u.z)) { const p = nearestOpen(u.x, u.z); u.x = p.x; u.z = p.z; }
      if (D.end) D.end(D);
    }
  }
  stepChan(u) {
    const C = u.chan;
    C.t -= DT;
    if (C.t > 0) return;
    const foes = this.list(u.team, C.x, C.z, C.r).filter(o => !(o.hidden > 0));
    if (C.left <= 0 || !foes.length) {
      u.chan = null; u.gone = 0; u.epoch++;
      const p = nearestOpen(u.x, u.z); u.x = p.x; u.z = p.z;
      this.enemies(u.team, u.x, u.z, 2.2, o => { this.hitSpell(u, o, C.dmg); this.cc(o, 'stun', 1); });
      this.ev('ride', u.id, u.x, u.z, 1);
      u.tempo = 3;
      return;
    }
    foes.sort((a, b) => ((a.k === K.hero ? 0 : 10) + (a === C.last ? 5 : 0) + dist(a, u) * 0.1) - ((b.k === K.hero ? 0 : 10) + (b === C.last ? 5 : 0) + dist(b, u) * 0.1));
    const t = foes[0];
    C.last = t; C.left--; C.t = 0.28; C.x = t.x; C.z = t.z;
    const ang = this.rand() * Math.PI * 2;
    const p = nearestOpen(t.x + Math.cos(ang) * 0.8, t.z + Math.sin(ang) * 0.8);
    u.x = p.x; u.z = p.z; u.face = Math.atan2(t.z - u.z, t.x - u.x);
    u.gone = 0; this.hitSpell(u, t, C.dmg); if (!u.dead) u.gone = 1;
    this.ev('ride', u.id, t.x, t.z, 0);
  }

  // ------------------------------------------------------------ the King
  courtControl(h, out) {
    const blockers = this.blockers;
    return courtControl(this.moveOf(h), Math.floor(h.x), Math.floor(h.z), h.team, (a, b) => blockers.has(b * W + a), out);
  }
  // Court squares crumble from the outside in as the King weakens.
  courtAlive(king, i, j) {
    const c = MAP.courts[king.team], di = i - c.i, dj = j - c.j;
    if (Math.abs(di) > R.courtHalf || Math.abs(dj) > R.courtHalf) return false;
    if (i === king.ci && j === king.cj) return true;
    return COURT_ORDER[courtIndex(di, dj, king.team)] < this.courtLeft(king);
  }
  courtLeft(king) {
    if (king.fall) return 0;
    const f = king.hp / king.max;
    return f > 0.9 ? 25 : f > 0.8 ? 14 : f > 0.65 ? 9 : f > 0.5 ? 7 : f > 0.3 ? 5 : 3;
  }
  stepKing(king) {
    if (!king.exposed) return;
    const c = MAP.courts[king.team];
    if (king.step) {
      const s = king.step; s.t += DT; const k = Math.min(1, s.t / R.kingStepMoveSec);
      king.x = s.x0 + (s.x1 - s.x0) * k; king.z = s.z0 + (s.z1 - s.z0) * k;
      if (k >= 1) king.step = null;
    }
    king.evalT = (king.evalT || 0) - DT;
    if (king.evalT <= 0) {
      king.evalT = 0.2;
      this.blockers = new Set();
      const att = [];
      for (const h of this.heroes) {
        if (h.dead || h.gone > 0 || Math.abs(h.x - c.x) > R.siegeRange + 2 || Math.abs(h.z - c.z) > R.siegeRange + 2) continue;
        if (h.team === king.team) this.blockers.add(Math.floor(h.z) * W + Math.floor(h.x)); else if (!(h.hidden > 0)) att.push(h);
      }
      const cover = new Set(); let checkers = 0; const who = [];
      const kc = king.cj * W + king.ci;
      for (const h of att) {
        let gives = false;
        for (const [a, b] of this.courtControl(h, [])) {
          if (Math.abs(a - c.i) > 2 || Math.abs(b - c.j) > 2) continue;
          const key = b * W + a; cover.add(key);
          if (key === kc && !(a === Math.floor(h.x) && b === Math.floor(h.z))) gives = true;
        }
        if (gives) { checkers++; who.push(h); }
      }
      // Besieging pawns hold the squares diagonally ahead of them.
      if (att.length) for (const m of this.units) {
        if (m.k !== K.creep || m.dead || m.team === king.team || Math.abs(m.x - c.x) > 4 || Math.abs(m.z - c.z) > 4) continue;
        const i = Math.floor(m.x), j = Math.floor(m.z), f = forward(m.team);
        cover.add((j + f) * W + i - 1); cover.add((j + f) * W + i + 1); cover.add(j * W + i);
      }
      let mask = 0, safeMask = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const b = (dj + 2) * 5 + di + 2;
        if (cover.has((c.j + dj) * W + c.i + di)) mask |= 1 << b;
        if (this.courtAlive(king, c.i + di, c.j + dj)) safeMask |= 1 << b;
      }
      king.cover = mask; king.alive = safeMask;
      const escapes = []; let total = 0;
      for (const [a, b] of ALL8) {
        const i = king.ci + a, j = king.cj + b;
        if (!this.courtAlive(king, i, j)) continue;
        total++;
        if (!cover.has(j * W + i)) escapes.push([i, j]);
      }
      king.esc = escapes; king.escapes = escapes.length; king.held = total - escapes.length;
      const was = king.check;
      king.check = checkers > 0; king.checkers = who.map(h => h.id); king.att = att.length;
      if (king.check && !was) {
        king.stepT = R.kingStepSec;
        for (const h of who) h.checks++;
        if (this.t - (king.calledAt ?? -9) > 4) { king.calledAt = this.t; this.ev('check', king.team, who[0].id); this.gain(1 - king.team, 'check', who[0], king); }
      }
    }
    const mated = king.check && king.escapes === 0;
    if (king.fall) {
      king.fall += DT;
      king.net = Math.min(1, king.net + DT / 1.2);
      if (king.net >= 1 || king.fall > 1.5) { king.hp = 0; king.dead = true; this.finish(1 - king.team, 'mate'); }
      return;
    }
    if (mated) {
      if (king.net === 0) this.ev('net', king.team);
      // A net closes faster as the King weakens. Above 80% it only wears him down.
      const f = king.hp / king.max;
      const rate = f > 0.8 ? 0.5 : 1.1 + (0.8 - f) * 3;
      king.net = Math.min(f > 0.8 ? Math.max(king.net, 0.5) : 1, king.net + DT / R.mateHoldSec * rate);
      king.hp -= king.max * R.netDrainPerSec * DT; king.lastHurt = this.t;
      if (king.net >= 1) { king.hp = 0; king.dead = true; this.finish(1 - king.team, 'mate'); return; }
      if (king.hp <= 0) { king.hp = 1; king.fall = 0.01; }
    } else king.net = Math.max(0, king.net - R.mateDecayPerSec * DT);

    if (king.check && !king.step && king.esc && king.esc.length) {
      king.stepT -= DT;
      if (king.stepT <= 0) {
        // Prefer the escape farthest from attackers, toward home.
        let best = king.esc[0], bs = -1e9;
        for (const [i, j] of king.esc) {
          let s = -Math.hypot(i - c.i, j - c.j) * 0.5 + this.rand() * 0.5;
          for (const id of king.checkers) { const h = this.byId.get(id); s += Math.min(5, Math.hypot(h.x - i - 0.5, h.z - j - 0.5)); }
          if (s > bs) { bs = s; best = [i, j]; }
        }
        this.stepKingTo(king, best[0], best[1]);
        king.stepT = R.kingStepSec;
      }
    } else if (!king.check && !king.step && !this.courtAliveRaw(king)) {
      // standing on a crumbled square: retreat inward
      const i = king.ci + Math.sign(c.i - king.ci), j = king.cj + Math.sign(c.j - king.cj);
      this.stepKingTo(king, i, j);
    }
    if (!king.check && this.t - king.lastHurt > R.kingRegenDelaySec) {
      if (king.hp < king.max) king.hp = Math.min(king.max, king.hp + king.max * R.kingRegenPerSec * DT);
      if (!king.step && (king.ci !== c.i || king.cj !== c.j) && !king.att) { king.stepT -= DT; if (king.stepT <= 0) { this.stepKingTo(king, king.ci + Math.sign(c.i - king.ci), king.cj + Math.sign(c.j - king.cj)); king.stepT = 1; } }
    }
    // Royal wrath
    king.pulseT -= DT;
    if (king.pulseT <= 0) {
      const near = this.heroes.some(h => h.team !== king.team && !h.dead && dist(h, king) < R.kingPulseRadius + 0.5);
      if (near) {
        king.pulseT = R.kingPulseEverySec;
        const dmg = 120 + this.t * 0.5;
        this.zone({ src: king, team: king.team, code: 40, shape: Z.circle, x: king.x, z: king.z, r: R.kingPulseRadius, delay: R.kingPulseWarnSec,
          fire: zz => this.zoneHits(zz, o => { this.damage(king, o, o.k === K.creep ? dmg * 1.5 : dmg, 1); this.cc(o, 'slow', 1.5, 0.3); }) });
      } else king.pulseT = 1;
    }
  }
  courtAliveRaw(king) { const c = MAP.courts[king.team]; return COURT_ORDER[courtIndex(king.ci - c.i, king.cj - c.j, king.team)] < this.courtLeft(king); }
  stepKingTo(king, i, j) {
    king.ci = i; king.cj = j; king.evalT = 0;
    king.step = { x0: king.x, z0: king.z, x1: i + 0.5, z1: j + 0.5, t: 0 };
    this.ev('kstep', king.id, i + 0.5, j + 0.5);
  }

  // ------------------------------------------------------------ main loop
  step() {
    if (this.winner >= 0) return;
    this.tick++; this.t = this.tick * DT;
    this.director();
    if (this.winner >= 0) return;
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const u = this.units[i];
      if (u.k === K.hero) this.stepHero(u);
      else if (!u.dead) {
        if (u.k === K.creep) this.stepCreep(u);
        else if (u.k === K.neutral) this.stepNeutral(u);
        else { if (u.k === K.king) this.stepKing(u); if (this.winner < 0) this.stepTower(u); }
      }
      if (this.winner >= 0) return;
    }
    this.stepShots();
    this.stepZones();
    if (this.winner < 0) this.stepClocks();
    if (this.tick % 2 === 0) this.separate();
    if (this.tick % 10 === 0) {
      let w = 0;
      for (const u of this.units) { if (u.dead && u.k !== K.hero && u.k < K.tower) this.byId.delete(u.id); else this.units[w++] = u; }
      this.units.length = w;
    }
  }

  director() {
    if (!this.noCreeps && this.t >= this.nextWave) { this.spawnWave(); this.nextWave += R.waveEverySec; }
    for (let s = 0; s < 2; s++) if (this.teamBuff[s] > 0) this.teamBuff[s] = Math.max(0, this.teamBuff[s] - DT);
    if (this.t >= this.nextRune) {
      this.nextRune += R.runeEverySec;
      // never the same rune twice running
      const a = ((this.lastRune ?? Math.floor(this.rand() * RUNES.length)) + 1 + Math.floor(this.rand() * (RUNES.length - 1))) % RUNES.length;
      this.runes[0].kind = this.lastRune = a;
      this.ev('runes');
    }
    for (const r of this.runes) if (r.kind >= 0) for (const h of this.heroes) {
      if (h.dead || h.gone > 0 || dist(h, r) > 1.1) continue;
      const k = r.kind; r.kind = -1;
      if (k === 0) h.runeHaste = R.runeBuffSec; else if (k === 1) h.fury = R.runeBuffSec; else if (k === 2) h.renew = 10;
      else if (k === 3) for (const o of this.heroes) if (o.team === h.team) { this.giveGold(o, 80 + this.t * 0.4, o === h ? h : null); this.giveXp(o, 60); }
      this.ev('rune', h.id, k);
      this.gain(h.team, 'rune', h, h, k === 4 ? 3 : 1);
      break;
    }
    if (this.tick % 10 === 0) {
      if (!this.noCreeps) {
        for (const c of this.camps) if (c.alive <= 0 && this.t >= c.next) this.spawnCamp(c);
        if (!this.boss.unit && this.t >= this.boss.next) {
          const b = this.spawn(U.boss, 2, MAP.pit.x, MAP.pit.z);
          b.max = b.hp = Math.round(b.max * (1 + Math.max(0, this.t - R.bossFirstSec) / 240)); b.home = MAP.pit; b.slamT = 4; b.face = 0;
          this.boss.unit = b; this.ev('bossup');
        }
      }
      for (const h of this.heroes) if (h.autoBuy) this.autoShop(h);
    }
    if (this.tick % 100 === 0) this.timeline.push([this.material(0), this.material(1)]);
  }
  material(team) {
    let m = this.score[team] * 100;
    for (const t of this.towers) if (t.team === team && !t.dead) m += 400 + 400 * t.hp / t.max;
    const k = this.kings[team]; m += 2000 * k.hp / k.max;
    for (const h of this.heroes) if (h.team === team) m += h.earned * 0.1;
    return Math.round(m);
  }

  spawnWave() {
    this.wave++;
    const count = [0, 0];
    for (const u of this.units) if (u.k === K.creep && !u.dead && !u.owner) count[u.team]++;
    const grow = 1 + this.wave * 0.07;
    for (let team = 0; team < 2; team++) for (let lane = 0; lane < 3; lane++) {
      if (count[team] > R.maxCreepsPerSide) break;
      const promoted = this.towers.some(t => t.team !== team && t.lane === lane && t.tier === 1 && t.dead);
      const list = [U.footman, U.footman, U.footman, U.archer];
      if (this.wave % R.siegeEvery === 0) list.push(U.siege);
      list.forEach((type, n) => {
        const L = laneLength(lane), s = 1.5 - n * 0.7 + 2 + (this.wave === 1 ? R.firstWaveLead : 0);
        const p = lanePoint(lane, team ? L - s : s);
        const q = nearestOpen(p.x + ((n % 3) - 1) * 0.7, p.z);
        const u = this.spawn(type, team, q.x, q.z);
        const g = grow * (promoted ? 1.6 : 1) * (this.trouble ? 1.5 : 1);
        u.max = u.hp = Math.round(u.max * g); u.atk *= g; u.lane = lane; u.elite = promoted; u.off = ((n % 3) - 1) * 0.8;
        count[team]++;
      });
    }
    this.ev('wave', this.wave);
  }
  spawnCamp(c) {
    const list = c.kind ? [U.golem, U.wisp] : [U.imp, U.imp, U.imp];
    const g = 1 + this.t / 300;
    list.forEach((type, n) => {
      const a = n * 2.1, p = nearestOpen(c.x + Math.cos(a) * 0.8, c.z + Math.sin(a) * 0.8);
      const u = this.spawn(type, 2, p.x, p.z);
      u.max = u.hp = Math.round(u.max * g); u.atk *= g; u.camp = c; u.home = { x: p.x, z: p.z };
    });
    c.alive = list.length;
  }
  wakeCamp(u, src) {
    if (u.returning) return;
    for (const o of this.units) if (!o.dead && o.k === K.neutral && (o === u || (u.camp && o.camp === u.camp)) && !o.target) o.target = src;
  }

  status(u) {
    if (u.stun > 0) u.stun -= DT;
    if (u.root > 0) u.root -= DT;
    if (u.slow > 0) u.slow -= DT;
    if (u.haste > 0) u.haste -= DT;
    if (u.shieldT > 0) { u.shieldT -= DT; if (u.shieldT <= 0) u.shield = 0; }
    if (u.burn > 0) { u.burn -= DT; if (this.tick % 10 === 0) this.damage(u.burnBy, u, u.burnDps * 0.5, 1, 16); }
    if (u.cd > 0) u.cd -= DT;
  }
  speedOf(u) {
    let s = u.speed;
    if (u.haste > 0) s *= 1 + u.hasteAmt;
    if (u.runeHaste > 0) s *= 1.4;
    else if (u.k === K.hero && this.t - u.lastCombat > R.marchDelaySec) s *= 1 + R.marchHaste;
    if (u.slow > 0) s *= 1 - u.slowAmt;
    return s;
  }
  stepForced(u) {
    const f = u.forced, dx = f.x - u.x, dz = f.z - u.z, d = Math.hypot(dx, dz), s = f.sp * DT;
    if (d <= s) { u.x = f.x; u.z = f.z; u.forced = null; if (u.k === K.hero) u.epoch++; }
    else { u.x += dx / d * s; u.z += dz / d * s; }
  }
  walk(u, x, z, sp = this.speedOf(u)) {
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
    if (d < 0.02) return true;
    const s = Math.min(d, sp * DT);
    slideMove(u, dx / d * s, dz / d * s);
    u.face = Math.atan2(dz, dx); u.moving = true;
    return d <= s + 0.02;
  }
  follow(u) {
    if (!u.path) return true;
    const x = u.path[u.pi], z = u.path[u.pi + 1];
    const before = u.x + u.z * 1000;
    const arrived = this.walk(u, x, z) || Math.hypot(x - u.x, z - u.z) < 0.12;
    if (arrived) { u.pi += 2; if (u.pi >= u.path.length) { u.path = null; return true; } }
    else if (before === u.x + u.z * 1000) { u.stuck = (u.stuck || 0) + 1; if (u.stuck > 6) { u.stuck = 0; const o = nearestOpen(Math.floor(u.x) + 0.5, Math.floor(u.z) + 0.5); u.x += (o.x - u.x) * 0.5; u.z += (o.z - u.z) * 0.5; this.route(u, u.gx, u.gz); } }
    return false;
  }
  inRange(u, t, pad = 0) {
    const r = t.k === K.king && u.k === K.hero && t.checkers.includes(u.id) ? Math.max(u.range, R.checkReach) : u.range;
    return dist(u, t) <= r + t.r + pad;
  }

  stepHero(u) {
    for (let i = 0; i < 4; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - DT);
    for (const k in u.itemCd) if (u.itemCd[k] > 0) u.itemCd[k] -= DT;
    if (u.recallCd > 0) u.recallCd -= DT;
    if (u.aegis > 0) u.aegis -= DT;
    if (this.t > R.openingSec) { const g = R.goldPerSec * DT * this.income[u.team] * this.pace; u.gold += g; u.earned += g; if (this.tick % 20 === 0) this.giveXp(u, R.xpPerSec); }
    if (u.charges < u.maxCharges) { u.chargeT += DT; if (u.chargeT >= u.recharge) { u.chargeT = 0; u.charges++; } } else u.chargeT = 0;
    u.moving = false;
    if (u.dead) {
      u.respawn -= DT;
      if (u.respawn <= 0) {
        const f = MAP.fountains[u.team];
        u.dead = false; u.respawn = 0; u.hp = u.max; u.mana = u.maxMana; u.charges = u.maxCharges;
        u.x = f.x + ((u.slot % 3) - 1) * 1.6; u.z = f.z; u.epoch++; u.face = u.team ? Math.PI / 2 : -Math.PI / 2;
        this.ev('respawn', u.id);
      }
      return;
    }
    this.status(u);
    if (u.dead) return;
    for (const k of TIMERS) if (u[k] > 0) u[k] -= DT;
    if (u.promo > 0) { u.promo -= DT; if (u.promo <= 0) { u.promo = 0; this.recalc(u); } }
    u.hp = Math.min(u.max, u.hp + (u.regen + (u.renew > 0 ? u.max * 0.08 : 0) + (u.salve > 0 ? 320 / 6 : 0) + (this.t - u.lastCombat > R.marchDelaySec ? u.max * R.restRegen : 0)) * DT);
    u.mana = Math.min(u.maxMana, u.mana + (u.mregen + (u.renew > 0 ? u.maxMana * 0.06 : 0)) * DT);
    const home = MAP.fountains[u.team], away = MAP.fountains[1 - u.team];
    if (dist(u, home) < R.fountainRadius) { u.hp = Math.min(u.max, u.hp + u.max * R.fountainHealPerSec * DT); u.mana = Math.min(u.maxMana, u.mana + u.maxMana * R.fountainHealPerSec * DT); }
    if (dist(u, away) < R.fountainRadius && this.tick % 5 === 0) { this.damage(this.kings[1 - u.team], u, u.max * R.fountainBurnPerSec / 4, 2); if (u.dead) return; }

    if (u.chan) { this.stepChan(u); return; }
    if (u.dash) { this.stepDash(u); return; }
    if (u.forced) { this.stepForced(u); return; }
    if (u.buffer) {
      u.buffer.t -= DT;
      const b = u.buffer;
      if (u.stun <= 0 && u.lock <= 0 && (b.c.t !== 'cast' || u.cds[b.c.i] <= 0) && (b.c.t !== 'gambit' || u.charges > 0)) { u.buffer = null; this.cmd(u.slot, b.c); if (u.dash || u.chan) return; }
      else if (b.t <= 0) u.buffer = null;
    }
    if (u.stun > 0) return;
    if (u.recall > 0) {
      u.recall -= DT;
      if (u.recall <= 0) { u.recall = 0; u.x = home.x; u.z = home.z; u.recallCd = R.recallCdSec; u.epoch++; this.dropTarget(u); this.ev('arrive', u.id); }
      return;
    }
    const canMove = u.root <= 0;
    if (u.remote) { this.stepRemote(u); return; }

    if (u.steer) {
      if (canMove) {
        const s = this.speedOf(u) * DT;
        slideMove(u, u.steer.x * s, u.steer.z * s);
        u.face = Math.atan2(u.steer.z, u.steer.x); u.moving = true;
      }
      return;
    }
    const o = u.order;
    if (o && o.t === 'move') {
      if (!canMove) return;
      if (!u.path) this.route(u, o.x, o.z);
      if (this.follow(u)) u.order = null;
      return;
    }
    if (u.target && !this.targetable(u.target, u)) { u.target = null; u.path = null; if (o && o.t === 'attack') u.order = null; }
    if (o && o.t === 'attack' && !u.target) { const t = this.byId.get(o.id); if (this.targetable(t, u)) u.target = t; else u.order = null; }
    if (!u.target && !(u.hidden > 0) && (!u.order || u.order.t === 'amove' || u.order.t === 'hold')) {
      if ((u.acq = (u.acq || 0) - DT) <= 0) {
        u.acq = 0.15;
        const r = u.range + (u.order?.t === 'amove' ? 3.5 : u.order?.t === 'hold' || u.noChase ? 0.2 : R.acquirePad * 0.5);
        u.target = this.acquire(u, r);
      }
    }
    const t = u.target;
    if (t) {
      if (this.inRange(u, t, 0.1)) {
        u.path = null;
        u.face = Math.atan2(t.z - u.z, t.x - u.x);
        if (u.cd <= 0) this.attack(u, t);
        return;
      }
      if (!u.order || u.order.t === 'hold') { if (!this.inRange(u, t, u.order || u.noChase ? 0.4 : 2.5)) { u.target = null; return; } if (u.order || u.noChase) return; }
      if (!canMove) return;
      this.chase(u, t);
      return;
    }
    if (u.order && u.order.t === 'amove' && canMove) {
      if (!u.path || u.gx !== u.order.x || u.gz !== u.order.z) this.route(u, u.order.x, u.order.z);
      if (this.follow(u)) u.order = null;
    }
  }
  acquire(u, r) {
    let best = null, bs = 1e9;
    for (const o of this.units) {
      if (!this.targetable(o, u)) continue;
      if (o.k === K.neutral && o.target !== u) continue;
      const d = dist(u, o) - o.r;
      if (d > r) continue;
      const s = d + (o.k >= K.tower ? 3 : 0) + (o.k === K.hero ? 0.5 : 0) - (o.k === K.creep && o.hp < u.atk * 1.2 ? 2 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  chase(u, t) {
    u.repath -= DT;
    if (lineClear(u.x, u.z, t.x, t.z, 0.2)) { u.path = null; this.walk(u, t.x, t.z); return; }
    if (!u.path || (u.repath <= 0 && Math.hypot(u.gx - t.x, u.gz - t.z) > 1)) this.route(u, t.x, t.z);
    this.follow(u);
  }

  // A remotely driven hero: its browser owns locomotion and reports position.
  stepRemote(u) {
    const rm = u.remote;
    rm.budget = Math.min(rm.budget + this.speedOf(u) * DT * 1.3, 4);
    if (rm.epoch === u.epoch && u.root <= 0) {
      const dx = rm.x - u.x, dz = rm.z - u.z, d = Math.hypot(dx, dz);
      if (d > 0.001) {
        const s = Math.min(d, rm.budget, this.speedOf(u) * DT * 2.5 + 0.05);
        const nx = u.x + dx / d * s, nz = u.z + dz / d * s;
        if (!blocked(nx, nz)) { u.x = nx; u.z = nz; rm.budget -= s; }
        else if (d > 1.5 || (rm.bad = (rm.bad || 0) + 1) > 10) { rm.bad = 0; u.epoch++; }
        if (d > 6) u.epoch++;
      }
      u.moving = rm.moving;
      if (rm.moving) u.face = rm.face;
    } else if (u.root > 0 && rm.epoch === u.epoch && Math.hypot(rm.x - u.x, rm.z - u.z) > 0.8) u.epoch++;
    if (u.target && !this.targetable(u.target, u)) u.target = null;
    let t = u.target;
    if (t && !this.inRange(u, t, 0.6)) t = null;
    if (!t && !rm.moving && rm.idle && !(u.hidden > 0)) {
      if ((u.acq = (u.acq || 0) - DT) <= 0 || u.autoT) { u.acq = 0.15; if (!u.autoT || !this.targetable(u.autoT, u) || !this.inRange(u, u.autoT, 0.3)) u.autoT = this.acquire(u, u.range + 0.2); }
      t = u.autoT;
    } else u.autoT = null;
    if (t) { u.face = Math.atan2(t.z - u.z, t.x - u.x); if (u.cd <= 0) this.attack(u, t); }
  }

  // ------------------------------------------------------------ creeps
  stepCreep(u) {
    this.status(u); u.moving = false;
    if (u.dead) return;
    if (u.owner) { u.life -= DT; if (u.life <= 0) { this.remove(u); this.ev('poof', u.id, u.x, u.z); return; } }
    if (u.forced) { this.stepForced(u); return; }
    if (u.stun > 0) return;
    u.think -= DT;
    if (u.aggroT > 0) u.aggroT -= DT;
    let t = u.target;
    if (t && (!this.targetable(t, u) || dist(u, t) > R.leash)) t = u.target = null;
    if (u.owner) {
      const o = u.owner;
      if (o.dead || dist(u, o) > 9) t = u.target = null;
      if (u.think <= 0) {
        u.think = 0.3;
        const want = o.target || o.autoT;
        if (want && this.targetable(want, u) && dist(want, o) < 7) t = u.target = want;
        else if (!t && !o.dead) t = u.target = this.nearest(u, o.x, o.z, 4.5, m => m.k !== K.neutral || m.target);
      }
      if (!t) { if (!o.dead && dist(u, o) > 1.8 && u.root <= 0) this.chase(u, o); return; }
    } else if (u.think <= 0) {
      u.think = 0.35 + this.rand() * 0.2;
      if (!t || (t.k !== K.creep && !(u.aggroT > 0))) {
        let best = null, bs = 1e9;
        for (const o of this.units) {
          if (o.team === u.team || o.team > 1 || o.dead) continue;
          const dx = o.x - u.x, dz = o.z - u.z;
          if (dx > 7 || dx < -7 || dz > 7 || dz < -7) continue;
          if (!this.targetable(o, u)) continue;
          const d = Math.hypot(dx, dz) - o.r;
          if (d > Math.max(R.creepAggro, u.range)) continue;
          let s = d + (o.k === K.creep ? 0 : o.k === K.hero ? 4 : 2.5);
          if (u.type === U.siege && o.k >= K.tower) s -= 8;
          if (s < bs) { bs = s; best = o; }
        }
        if (best) t = u.target = best;
      }
    }
    if (t) {
      if (this.inRange(u, t)) { u.face = Math.atan2(t.z - u.z, t.x - u.x); if (u.cd <= 0) this.attack(u, t); }
      else if (u.root <= 0) { if (u.owner) this.chase(u, t); else this.walk(u, t.x, t.z); }
      return;
    }
    if (u.root > 0) return;
    const L = laneLength(u.lane), dir = u.team ? -1 : 1;
    if (u.s === undefined || this.tick % 10 === u.id % 10) u.s = laneProject(u.lane, u.x, u.z).s;
    else u.s += dir * this.speedOf(u) * DT;
    const ahead = u.s + dir * 1.5;
    if (ahead < 0.2 || ahead > L - 0.2) {
      const k = this.kings[1 - u.team];
      if (k.exposed) { u.target = k; return; }
      const tw = this.towers.find(w => w.team !== u.team && !w.dead && !this.warded(w));
      if (tw) { u.repath = (u.repath || 0) - DT; if (!u.path || u.repath <= -3) { this.route(u, tw.x, tw.z); } this.follow(u); if (dist(u, tw) < 5) u.target = tw; }
      return;
    }
    const p = lanePoint(u.lane, ahead, TMP), q = lanePoint(u.lane, ahead + dir, TMP2);
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    let gx = p.x - (q.z - p.z) / l * u.off, gz = p.z + (q.x - p.x) / l * u.off;
    if (blocked(gx, gz)) { gx = p.x; gz = p.z; }
    this.walk(u, gx, gz);
  }

  stepNeutral(u) {
    this.status(u); u.moving = false;
    if (u.dead) return;
    if (u.forced) { this.stepForced(u); return; }
    if (u.stun > 0) return;
    const boss = u.type === U.boss;
    let t = u.target;
    if (t && (!this.targetable(t, u) || dist(u, u.home) > (boss ? 5 : R.leash) || dist(t, u.home) > (boss ? 7 : 9))) {
      t = u.target = this.nearest(u, u.home.x, u.home.z, boss ? 4.5 : 4, o => o.k === K.hero || o.owner, false);
      if (!t || dist(u, u.home) > (boss ? 5 : R.leash)) { t = u.target = null; u.returning = true; }
    }
    if (!t) {
      if (dist(u, u.home) > 0.3) { this.walk(u, u.home.x, u.home.z, u.speed * 1.5); u.hp = Math.min(u.max, u.hp + u.max * (boss ? 0.05 : 0.25) * DT); }
      else { u.returning = false; if (u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * 0.1 * DT); }
      return;
    }
    if (boss) {
      u.slamT -= DT;
      if (u.slamT <= 0) {
        u.slamT = 6;
        const n = (u.slams = (u.slams || 0) + 1);
        const shape = n % 2 ? Z.circle : Z.cross;
        this.zone({ src: u, team: 2, code: 41, shape, x: shape === Z.circle ? t.x : u.x, z: shape === Z.circle ? t.z : u.z, r: shape === Z.circle ? 2.6 : 7, w: 1, delay: 1.1,
          fire: zz => { if (!u.dead) this.zoneHits(zz, o => { this.damage(u, o, 260, 1); this.cc(o, 'stun', 0.8); }); } });
        this.ev('roar', u.id);
      }
    }
    if (this.inRange(u, t)) { u.face = Math.atan2(t.z - u.z, t.x - u.x); if (u.cd <= 0) this.attack(u, t); }
    else if (u.root <= 0) this.walk(u, t.x, t.z);
  }

  stepTower(u) {
    if (u.cd > 0) u.cd -= DT;
    if (u.k === K.king && !u.exposed) return;
    let t = u.target;
    if (t && (!this.targetable(t, u) || !this.inRange(u, t, 0.3))) t = u.target = null;
    if (!t && (u.think -= DT) <= 0) {
      u.think = 0.25;
      t = u.target = this.nearest(u, u.x, u.z, u.range, o => o.k === K.creep, false) || this.nearest(u, u.x, u.z, u.range, o => o.k === K.hero, false);
    }
    if (t && u.cd <= 0) { const f = u.face; this.attack(u, t); if (u.k === K.tower) u.face = f; }
  }

  stepShots() {
    let w = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      let live = true;
      const step = s.sp * DT;
      if (s.tgt) {
        const t = s.tgt;
        if (t.dead || t.gone > 0) live = false;
        else {
          const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz);
          if (d <= step + t.r * 0.5) {
            live = false;
            if (s.spell) { this.hitSpell(s.src, t, s.dmg); s.onHit?.(t); } else this.land(s.src, t, s.dmg, s.flags);
          } else { s.x += dx / d * step; s.z += dz / d * step; }
        }
      } else {
        const m = Math.min(step, s.left), nx = s.x + s.dx * m, nz = s.z + s.dz * m;
        const hits = [];
        for (const o of this.units) {
          if (o.dead || o.team === s.team || o.k >= K.tower || o.gone > 0 || s.hit.has(o)) continue;
          if (Math.abs(o.x - nx) > 3 || Math.abs(o.z - nz) > 3) continue;
          if (segDist(o.x, o.z, s.x, s.z, nx, nz) <= s.w + o.r) hits.push(o);
        }
        if (hits.length > 1) hits.sort((a, b) => dist(a, s) - dist(b, s));
        for (const o of hits) {
          s.hit.add(o); this.hitSpell(s.src, o, s.dmg); s.onHit?.(o);
          if (!s.pierce && (!s.stopHero || o.k === K.hero)) { live = false; break; }
        }
        s.x = nx; s.z = nz; s.left -= m;
        if (s.left <= 0.001) live = false;
        if (!live) s.onEnd?.(s);
      }
      if (live) this.shots[w++] = s;
    }
    this.shots.length = w;
  }
  stepZones() {
    if (!this.zones.length) return;
    const keep = [];
    for (const z of this.zones) {
      z.t += DT;
      if (z.follow && !z.fired) { if (z.follow.dead) continue; z.x = z.follow.x; z.z = z.follow.z; }
      if (z.t < z.delay) { keep.push(z); continue; }
      if (!z.fired) { z.fired = true; this.ev('blast', z.code, z.shape, z.x, z.z, z.r, z.team); z.fire?.(z); }
      if (z.dur > 0) {
        z.tickT -= DT;
        if (z.tickT <= 0) { z.tickT += z.every; z.pulse(z); }
        if (z.t < z.delay + z.dur) keep.push(z);
      }
    }
    this.zones = keep;
  }

  separate() {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      if (a.dead || a.dash || a.gone > 0) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j];
        if (b.dead || b.dash || b.gone > 0) continue;
        const min = (a.r + b.r) * (a.k >= K.tower || b.k >= K.tower ? 1 : 0.85);
        let dx = b.x - a.x, dz = b.z - a.z;
        if (dx > min || dx < -min || dz > min || dz < -min) continue;
        const fa = a.k >= K.tower || a.remote, fb = b.k >= K.tower || b.remote;
        if (fa && fb) continue;
        let d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 1e-4) { dx = ((a.id * 7) % 5 - 2) * 0.1 + 0.05; dz = 0.1; d = Math.hypot(dx, dz); }
        const push = Math.min(0.12, (min - d) * 0.5) * (a.k >= K.tower || b.k >= K.tower ? 2 : 1);
        dx /= d; dz /= d;
        let wa = fa ? 0 : fb ? 1 : 0.5;
        // creeps make way for heroes
        if (!fa && !fb) { if (a.k === K.hero && b.k !== K.hero) wa = 0.1; else if (b.k === K.hero && a.k !== K.hero) wa = 0.9; }
        if (wa > 0) slideMove(a, -dx * push * wa * 2 * 0.75, -dz * push * wa * 2 * 0.75);
        if (wa < 1) slideMove(b, dx * push * (1 - wa) * 2 * 0.75, dz * push * (1 - wa) * 2 * 0.75);
      }
    }
  }
}

const TMP = { x: 0, z: 0 }, TMP2 = { x: 0, z: 0 };
const NO_PERK = {};
export const INC_KINDS = ['move', 'pawns', 'check', 'rune', 'kill', 'tower', 'boss', 'steal'];
const TIMERS = ['lock', 'tempo', 'decree', 'hidden', 'immune', 'fury', 'renew', 'runeHaste', 'salve', 'fort'];

// Order in which court squares survive: centre first, then outward, home side last to fall.
function courtIndex(di, dj, team) { const back = team === 0 ? dj : -dj; return (back + 2) * 5 + di + 2; }
export const COURT_ORDER = (() => {
  const cells = [];
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) cells.push({ k: (b + 2) * 5 + a + 2, s: Math.max(Math.abs(a), Math.abs(b)) * 10 + Math.abs(a) + Math.abs(b) - b * 0.6 + (a > 0 ? 0.1 : 0) });
  cells.sort((p, q) => p.s - q.s);
  const out = new Array(25); cells.forEach((c, n) => { out[c.k] = n; });
  return out;
})();
export function courtMask(team, left) {
  let m = 0;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (COURT_ORDER[courtIndex(di, dj, team)] < left) m |= 1 << ((dj + 2) * 5 + di + 2);
  return m;
}

const EXTRA = ['regalia', 'colossus', 'vorpal', 'orrery', 'aegisplate', 'hourglass'];
export function nextBuy(u) {
  const plan = HEROES[u.type].items;
  const has = id => u.items.includes(ITEM[id].i) || (u.owned && u.owned.has(ITEM[id].i));
  for (const id of plan) if (!has(id)) return ITEM[id].i;
  for (const id of EXTRA) if (!has(id)) {
    if (u.items.length < R.maxItems || u.items.some(i => ITEMS[i].cost < 1500)) return ITEM[id].i;
  }
  return -1;
}

export function statusBits(u) {
  let s = 0;
  if (u.stun > 0) s |= S.stun; if (u.root > 0) s |= S.root; if (u.slow > 0) s |= S.slow;
  if (u.haste > 0 || u.runeHaste > 0) s |= S.haste; if (u.shield > 0) s |= S.shield; if (u.moving) s |= S.moving;
  if (u.k === K.hero) {
    if (u.hidden > 0) s |= S.hidden; if (u.immune > 0) s |= S.immune; if (u.dash) s |= S.air;
    if (u.recall > 0) s |= S.recall; if (u.promo > 0) s |= S.promo; if (u.fury > 0) s |= S.fury; if (u.renew > 0 || u.salve > 0) s |= S.renew;
    if (u.decree > 0 || u.tempo > 0) s |= S.decree; if (u.aegis > 0) s |= S.aegis; if (u.gone > 0) s |= S.gone; if (u.fort > 0) s |= S.fort;
  }
  return s;
}
