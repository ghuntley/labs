// Authoritative battle simulation. Runs identically in the browser and on the hub.
import { R, DT } from './rules.js';
import { UNITS, BUILDINGS, POWERS, COUNTER, DOCTRINES, D, TRAINED_AT, WORKER, GUARD, STRIKER, LANCER, SIEGE, CHAMPION,
  B_HQ, B_OUTPOST, B_BARRACKS, B_FOUNDRY, B_TOWER, B_WELL, P_RAISE, P_WAVE, UPGRADE_COST, UPGRADE_STEP } from './data.js';
import { getMap, rng, N, LAND, FLAT, tideInfo, segDist } from './map.js';
import { Nav } from './nav.js';

export const FOG = N / R.fogCell;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clampMap = v => Math.min(N - 2, Math.max(2, v));

export const O_IDLE = 0, O_MOVE = 1, O_AMOVE = 2, O_ATTACK = 3, O_HOLD = 4, O_GATHER = 5, O_RETREAT = 6;

export class Sim {
  constructor({ seed = 1, map = 0, factions = [0, 1], limit = R.matchLimitSec, hpBonus = [1, 1], income = [1, 1], steward = [1, 1], empty = false } = {}) {
    this.seed = seed >>> 0;
    this.rand = rng(this.seed);
    this.map = getMap(map);
    this.nav = new Nav(this.map);
    this.t = 0; this.tick = 0;
    this.limit = limit;
    this.nextId = 1;
    this.units = []; this.blds = [];
    this.byId = new Map();
    this.shots = []; this.zones = []; this.roads = []; this.loot = [];
    this.events = [];
    this.winner = -1; this.reason = '';
    this.tide = tideInfo(0);
    this.nav.setFlooded(this.tide.high);
    this.pathsLeft = R.pathBudgetPerTick;
    this.lodes = this.map.lodes.map((l, i) => ({ i, x: l.x, z: l.z, px: l.px, pz: l.pz, home: l.home, gold: l.home ? R.homeLodeGold : R.lodeGold, max: l.home ? R.homeLodeGold : R.lodeGold }));
    for (const l of this.lodes) this.nav.stampCircle(this.nav.occ, l.x, l.z, 1.3, 1);
    this.spires = this.map.spires.map((s, i) => ({ i, x: s.x, z: s.z, owner: -1, cap: 0, contested: false }));
    for (const s of this.spires) this.nav.stampCircle(this.nav.occ, s.x, s.z, 0.9, 1);
    this.sides = [0, 1].map(i => ({
      i, f: factions[i] % 3, gold: R.startGold, aether: R.startAether, supply: 0, cap: R.baseSupply,
      slots: new Array(R.maxUnits).fill(null), cds: [0, 0, 0, 0], auto: [0, 0, 0, 0, 0, 0], steward: steward[i],
      dom: 0, doc: [], up: [0, 0], res: null, offer: null, offers: 0, wind: false, windT: 0, retreatCd: 0,
      vis: new Uint8Array(FOG * FOG), seen: new Uint8Array(FOG * FOG), ghosts: new Map(),
      hpBonus: hpBonus[i], income: income[i], rally: null,
      stats: { mined: 0, trained: 0, kills: 0, lost: 0, built: 0, razed: 0, powers: 0, salvage: 0, caps: 0, peak: 0, cmds: 0, lostTo: [0, 0, 0, 0, 0, 0, 0] },
      timeline: [],
    }));
    // Shared doctrine offers keep the draft fair.
    const pool = DOCTRINES.map((_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    this.draft = [pool.slice(0, 3), pool.slice(3, 6)];
    this.grid = new Array(24 * 24).fill(null).map(() => []);
    if (!empty) {
      for (const s of this.sides) {
        const h = this.map.homes[s.i];
        this.addBuilding(s.i, B_HQ, h.x, h.z, true);
        const lode = this.lodes[s.i * (this.lodes.length / 2)];
        const dir = Math.atan2(N / 2 - h.z, N / 2 - h.x);
        for (let k = 0; k < 5; k++) {
          const a = Math.atan2(lode.z - h.z, lode.x - h.x) + (k - 2) * 0.3;
          const u = this.addUnit(s.i, WORKER, h.x + Math.cos(a) * 4, h.z + Math.sin(a) * 4);
          this.order(u, { k: O_GATHER, id: lode.i });
        }
        const start = [GUARD, GUARD, GUARD, LANCER, LANCER, STRIKER];
        start.forEach((r, k) => {
          const fwd = r === LANCER ? 5.5 : 7.5, side = ((k % 3) - 1) * 1.8 + (k === 5 ? 3.6 : 0);
          const u = this.addUnit(s.i, r, h.x + Math.cos(dir) * fwd - Math.sin(dir) * side, h.z + Math.sin(dir) * fwd + Math.cos(dir) * side);
          u.face = dir;
        });
      }
      for (const c of this.map.caches) this.addLoot(c.x, c.z, c.gold, 1e9, true);
    }
    this.nav.rebuild();
    this.events.length = 0;
    this.updateFog();
  }

  emit(e, o) { if (this.events.length < 300) { o.e = e; this.events.push(o); } }
  has(side, d) { return this.sides[side].doc.includes(d); }

  // ---------- entities ----------
  unitCost(side, role) {
    const s = UNITS[this.sides[side].f][role];
    let k = 1, tk = 1;
    if (role === STRIKER && this.has(side, D.raiders)) k = 0.75;
    if (role >= SIEGE && this.has(side, D.foundries)) { k = 0.75; tk = 0.7; }
    if (role >= GUARD && role <= LANCER && this.has(side, D.muster)) tk = 0.65;
    return { gold: Math.round(s.gold * k), aether: Math.round(s.aether * k), time: s.time * tk };
  }
  powerCost(side, p) {
    const P = POWERS[this.sides[side].f][p], k = this.has(side, D.tidecaller) ? 0.7 : 1;
    return { aether: Math.round(P.aether * k), cd: P.cd * k };
  }
  maxHp(side, role, rank) {
    const S = this.sides[side];
    let hp = UNITS[S.f][role].hp * (1 + R.vetBonus * rank) * S.hpBonus;
    if (role !== WORKER) hp *= 1 + UPGRADE_STEP * S.up[1];
    if (role === GUARD && this.has(side, D.vanguard)) hp *= 1.3;
    if (role === STRIKER && this.has(side, D.raiders)) hp *= 1.15;
    return Math.round(hp);
  }
  addUnit(side, role, x, z) {
    const S = this.sides[side];
    const slot = S.slots.indexOf(null);
    if (slot < 0) return null;
    const def = UNITS[S.f][role];
    const p = this.nav.nearest(x, z) || { x, z };
    const rank = role !== WORKER && this.has(side, D.veterans) ? 1 : 0;
    const hp = this.maxHp(side, role, rank);
    const u = {
      id: this.nextId++, b: false, side, role, slot, def, x: p.x, z: p.z, face: side ? Math.PI * 0.75 : -Math.PI * 0.25,
      hp, max: hp, sh: def.shield, r: def.r, cd: this.rand() * 0.3, rank, xp: 0,
      o: { k: O_IDLE, x: p.x, z: p.z }, q: [], tgt: null, path: null, pi: 0, pv: 0, repath: 0, gx: p.x, gz: p.z,
      hurtT: -99, hitBy: null, atkT: -99, carry: 0, work: 0, moving: false, stuck: 0, slow: 0, haste: 0, kx: 0, kz: 0, scan: (this.nextId % 5) / 10,
      born: this.t,
    };
    S.slots[slot] = u; this.units.push(u); this.byId.set(u.id, u);
    S.supply += def.supply;
    return u;
  }
  addBuilding(side, type, x, z, done = false) {
    const def = BUILDINGS[type];
    const max = Math.round(def.hp * (this.has(side, D.bastion) ? 1.35 : 1) * (type === B_HQ ? this.sides[side].hpBonus : 1));
    const b = { id: this.nextId++, b: true, side, type, def, x, z, r: def.r, max, hp: done ? max : max * 0.1, built: done ? 1 : 0,
      queue: [], prog: 0, cd: 0, rally: null, hurtT: -99, tgt: null, atkT: -99, role: 6 };
    this.blds.push(b); this.byId.set(b.id, b);
    this.nav.stampCircle(this.nav.occ, x, z, def.r - 0.2, 1);
    if (!done) {
      this.nav.rebuild();
      for (const u of this.units) if (!this.nav.free(u.x, u.z)) { const p = this.nav.nearest(u.x, u.z); if (p) { u.x = p.x; u.z = p.z; } }
      this.emit('place', { id: b.id, side, x, z, k: type });
    }
    this.recount(side);
    return b;
  }
  recount(side) {
    const S = this.sides[side];
    let cap = R.baseSupply + (this.has(side, D.muster) ? 8 : 0);
    for (const b of this.blds) if (b.side === side && b.type === B_OUTPOST && b.built >= 1) cap += R.outpostSupply;
    S.cap = Math.min(R.maxSupply, cap);
  }
  hq(side) { return this.blds.find(b => b.side === side && b.type === B_HQ); }
  addLoot(x, z, gold, life = R.salvageSec, cache = false) {
    if (!cache) {
      for (const l of this.loot) if (!l.cache && Math.abs(l.x - x) < 2 && Math.abs(l.z - z) < 2) { l.gold += gold; l.life = life; return; }
      if (this.loot.length >= R.maxSalvage) { const i = this.loot.findIndex(l => !l.cache); if (i >= 0) this.loot.splice(i, 1); }
    }
    this.loot.push({ id: this.nextId++, x, z, gold: Math.round(gold), life, cache });
  }

  // ---------- queries ----------
  visible(side, x, z) {
    const i = Math.min(FOG - 1, Math.max(0, (x / R.fogCell) | 0)), j = Math.min(FOG - 1, Math.max(0, (z / R.fogCell) | 0));
    return this.sides[side].vis[j * FOG + i] === 1;
  }
  canSee(side, e) {
    if (e.side === side || this.reveal) return true;
    if (this.visible(side, e.x, e.z)) return true;
    return e.b && (this.visible(side, e.x + e.r, e.z) || this.visible(side, e.x - e.r, e.z) || this.visible(side, e.x, e.z + e.r) || this.visible(side, e.x, e.z - e.r));
  }
  queued(side) {
    let n = 0;
    for (const b of this.blds) if (b.side === side) for (const r of b.queue) n += UNITS[0][r].supply;
    return n;
  }
  count(side, type, doneOnly = false) {
    let n = 0; for (const b of this.blds) if (b.side === side && b.type === type && (!doneOnly || b.built >= 1)) n++; return n;
  }
  armyValue(side) {
    let v = 0; for (const u of this.units) if (u.side === side && u.role !== WORKER) v += u.def.value * (0.4 + 0.6 * u.hp / u.max); return v;
  }

  // Why a building can't go here, or '' when it can. May snap outposts.
  placement(side, type, x, z) {
    const def = BUILDINGS[type], S = this.sides[side];
    if (!def || type === B_HQ) return { err: 'Cannot build that' };
    if (def.needs !== undefined && !this.count(side, def.needs, true)) return { err: 'need:' + def.needs, x, z };
    if (def.limit && this.count(side, type) >= def.limit) return { err: `Limit of ${def.limit} reached`, x, z };
    if (this.blds.filter(b => b.side === side).length >= R.maxBuildings) return { err: 'Building limit reached', x, z };
    let err = '';
    if (type === B_OUTPOST) {
      let best = null, bd = R.outpostSnap + 4;
      for (const l of this.lodes) {
        if (l.home) continue;
        const d = Math.min(Math.hypot(l.px - x, l.pz - z), Math.hypot(l.x - x, l.z - z));
        if (d < bd) { bd = d; best = l; }
      }
      if (!best) return { err: 'Place beside a free gold lode', x, z };
      x = best.px; z = best.pz;
      if (best.gold <= 0) err = 'That lode is exhausted';
      else if (this.blds.some(b => Math.hypot(b.x - x, b.z - z) < 5)) err = 'Lode already claimed';
      else if (!this.units.some(u => u.side === side && Math.hypot(u.x - x, u.z - z) < 12) && !this.inTerritory(side, x, z)) err = 'Send a unit to the lode first';
      else if (this.units.some(u => u.side !== side && u.role !== WORKER && Math.hypot(u.x - x, u.z - z) < 6)) err = 'Enemies hold this lode';
    } else {
      x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
      err = siteError(this.map, this.blds, this.lodes, this.spires, side, type, x, z);
    }
    if (!err && S.gold < def.gold) err = 'Not enough gold';
    if (!err && S.aether < def.aether) err = 'Not enough aether';
    return { err, x, z };
  }
  inTerritory(side, x, z) { return inTerritory(this.blds, side, x, z); }

  // ---------- commands ----------
  pick(side, slots) {
    const out = [], S = this.sides[side];
    if (!Array.isArray(slots)) return out;
    for (const s of slots) { const u = S.slots[s]; if (u && u.hp > 0 && !out.includes(u)) out.push(u); }
    return out;
  }
  cmd(side, c) {
    if (this.winner >= 0 || !c) return 'Match over';
    const S = this.sides[side];
    S.stats.cmds++;
    switch (c.t) {
      case 'move': {
        const us = this.pick(side, c.u); if (!us.length) return 'No units';
        this.groupMove(us, clampMap(c.x), clampMap(c.z), c.a ? O_AMOVE : O_MOVE, !!c.q);
        return '';
      }
      case 'attack': {
        const us = this.pick(side, c.u), e = this.byId.get(c.id);
        if (!us.length) return 'No units';
        if (e && e.side === side) return 'No target';
        if (!e || !this.canSee(side, e)) {
          const g = S.ghosts.get(c.id);
          if (!g) return 'No target';
          this.groupMove(us, g.x, g.z, O_AMOVE, !!c.q); return '';
        }
        for (const u of us) this.order(u, { k: O_ATTACK, id: e.id, x: e.x, z: e.z }, !!c.q);
        return '';
      }
      case 'gather': {
        const us = this.pick(side, c.u), l = this.lodes[c.id];
        if (!l || !us.length) return 'No target';
        const others = [];
        for (const u of us) if (u.role === WORKER) this.order(u, { k: O_GATHER, id: l.i }); else others.push(u);
        if (others.length) this.groupMove(others, l.px, l.pz, O_AMOVE, false);
        return '';
      }
      case 'stop': for (const u of this.pick(side, c.u)) this.order(u, { k: O_IDLE, x: u.x, z: u.z }); return '';
      case 'hold': for (const u of this.pick(side, c.u)) this.order(u, { k: O_HOLD, x: u.x, z: u.z }); return '';
      case 'retreat': {
        const us = this.pick(side, c.u); if (!us.length) return 'No units';
        let cx = 0, cz = 0; for (const u of us) { cx += u.x / us.length; cz += u.z / us.length; }
        let home = this.hq(side) || this.map.homes[side], bd = 1e9;
        for (const b of this.blds) if (b.side === side && b.def.drop && b.built >= 1) {
          // prefer the citadel unless an outpost is much closer and not the fight itself
          const d = Math.hypot(b.x - cx, b.z - cz) + (b.type === B_HQ ? 0 : 15);
          if (d < bd) { bd = d; home = b; }
        }
        const d = Math.hypot(cx - home.x, cz - home.z) || 1;
        const boost = S.retreatCd <= 0;
        if (boost) S.retreatCd = 20;
        this.groupMove(us, home.x + (cx - home.x) / d * 5, home.z + (cz - home.z) / d * 5, O_RETREAT, false);
        if (boost) for (const u of us) u.haste = Math.max(u.haste, 4);
        return '';
      }
      case 'build': {
        const p = this.placement(side, c.b, c.x, c.z);
        if (p.err) return p.err;
        const def = BUILDINGS[c.b];
        S.gold -= def.gold; S.aether -= def.aether;
        const b = this.addBuilding(side, c.b, p.x, p.z);
        if (S.rally && def.trains.length && c.b !== B_OUTPOST) b.rally = { ...S.rally };
        return '';
      }
      case 'scrap': {
        const b = this.byId.get(c.id);
        if (!b || !b.b || b.side !== side || b.type === B_HQ) return 'Cannot salvage that';
        const k = b.built < 1 ? 1 : 0.5 * b.hp / b.max;
        S.gold += Math.round(b.def.gold * k); S.aether = Math.min(R.aetherCap, S.aether + Math.round(b.def.aether * k));
        for (const r of b.queue) { const q = this.unitCost(side, r); S.gold += q.gold; S.aether = Math.min(R.aetherCap, S.aether + q.aether); }
        this.removeBuilding(b);
        this.emit('scrap', { id: b.id, side, x: b.x, z: b.z, k: b.type });
        return '';
      }
      case 'train': return this.train(side, c.r, c.id);
      case 'cancel': {
        const b = this.byId.get(c.id);
        if (!b || !b.b || b.side !== side || !b.queue.length) return 'Nothing to cancel';
        const i = c.i === undefined || c.i < 0 || c.i >= b.queue.length ? b.queue.length - 1 : c.i;
        const [r] = b.queue.splice(i, 1);
        if (i === 0) b.prog = 0;
        const q = this.unitCost(side, r); S.gold += q.gold; S.aether = Math.min(R.aetherCap, S.aether + q.aether);
        return '';
      }
      case 'rally': {
        const pt = { x: clampMap(c.x), z: clampMap(c.z) };
        if (c.id) { const b = this.byId.get(c.id); if (!b || !b.b || b.side !== side) return 'No building'; b.rally = pt; return ''; }
        S.rally = pt;
        for (const b of this.blds) if (b.side === side && (b.type === B_BARRACKS || b.type === B_FOUNDRY)) b.rally = { ...pt };
        return '';
      }
      case 'auto': if (!(c.r >= 1 && c.r <= 5)) return 'Bad unit'; S.auto[c.r] = c.on ? 1 : 0; return '';
      case 'steward': S.steward = Math.max(0, Math.min(2, c.v | 0)); return '';
      case 'power': return this.cast(side, c.p, c.x, c.z, c.x2, c.z2);
      case 'doctrine': {
        if (!S.offer || !(c.i >= 0 && c.i < S.offer.length)) return 'No doctrine on offer';
        this.adopt(side, S.offer[c.i]); return '';
      }
      case 'research': {
        if (!(c.i === 0 || c.i === 1)) return 'Unknown research';
        if (S.res) return 'Research already under way';
        if (!this.count(side, B_BARRACKS, true)) return 'need:' + B_BARRACKS;
        const cost = UPGRADE_COST[S.up[c.i]];
        if (!cost) return 'Fully upgraded';
        if (S.gold < cost.gold) return 'Not enough gold';
        if (S.aether < cost.aether) return 'Not enough aether';
        S.gold -= cost.gold; S.aether -= cost.aether; S.res = { i: c.i, t: 0, time: cost.time };
        return '';
      }
      case 'surrender': this.finish(1 - side, 'surrender'); return '';
    }
    return 'Unknown order';
  }

  rehp(side) { for (const u of this.units) if (u.side === side && u.hp > 0) { const m = this.maxHp(side, u.role, u.rank); if (m !== u.max) { u.hp += m - u.max; u.max = m; } } }
  adopt(side, d) {
    const S = this.sides[side];
    S.doc.push(d); S.offer = null;
    this.rehp(side);
    if (d === D.bastion) for (const b of this.blds) if (b.side === side) { const m = Math.round(b.max * 1.35); b.hp += m - b.max; b.max = m; }
    this.recount(side);
    this.emit('doctrine', { side, k: d });
  }

  train(side, role, id) {
    if (!(role >= 0 && role <= 5)) return 'Bad unit';
    const S = this.sides[side], def = UNITS[S.f][role];
    let b = id ? this.byId.get(id) : null;
    if (b && (!b.b || b.side !== side || !b.def.trains.includes(role) || b.built < 1)) b = null;
    if (!b) {
      let best = 1e9;
      for (const o of this.blds) {
        if (o.side !== side || o.built < 1 || !o.def.trains.includes(role) || o.queue.length >= R.maxQueue) continue;
        let score = o.queue.length * 10 - o.prog;
        if (role === WORKER) { const l = this.lodeNear(o); score += l ? this.workersOn(side, l.i) * 3 : 100; }
        if (score < best) { best = score; b = o; }
      }
    }
    if (!b) return this.count(side, TRAINED_AT[role], true) ? 'Queue is full' : 'need:' + TRAINED_AT[role];
    if (b.queue.length >= R.maxQueue) return 'Queue is full';
    const cost = this.unitCost(side, role);
    if (S.gold < cost.gold) return 'Not enough gold';
    if (S.aether < cost.aether) return 'Not enough aether';
    if (def.supply && S.supply + this.queued(side) + def.supply > S.cap) return 'Supply cap reached';
    if (role === WORKER && this.units.filter(u => u.side === side && u.role === WORKER).length >= 20) return 'Harvester limit reached';
    S.gold -= cost.gold; S.aether -= cost.aether;
    b.queue.push(role);
    return '';
  }
  lodeNear(b) {
    let best = null, bd = 16;
    for (const l of this.lodes) { if (l.gold <= 0) continue; const d = dist(l, b); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  workersOn(side, li) { let n = 0; for (const u of this.units) if (u.side === side && u.role === WORKER && u.o.k === O_GATHER && u.o.id === li) n++; return n; }
  // Lodes served by one of this side's drop-offs.
  servedLodes(side) {
    const out = [];
    for (const b of this.blds) if (b.side === side && b.def.drop && b.built >= 1) { const l = this.lodeNear(b); if (l && !out.includes(l)) out.push(l); }
    return out;
  }
  bestLode(side, near) {
    let best = null, bs = 1e9;
    for (const l of this.servedLodes(side)) {
      const n = this.workersOn(side, l.i);
      const s = n * 10 + (n >= R.workersPerLode + 2 ? 500 : 0) + (near ? dist(near, l) * 0.5 : 0);
      if (s < bs) { bs = s; best = l; }
    }
    return best;
  }

  order(u, o, queue = false) {
    if (queue && u.o.k !== O_IDLE && u.o.k !== O_HOLD && u.o.k !== O_GATHER) {
      if (u.q.length < R.maxOrderQueue) u.q.push(o);
      return;
    }
    u.o = o; u.q.length = 0; u.tgt = null; u.path = null; u.repath = 0; u.stuck = 0; u.work = 0; u.jam = 0; u.jams = 0; u.lostT = 0;
    if (o.k === O_ATTACK) u.tgt = this.byId.get(o.id) || null;
  }
  next(u) {
    const o = u.q.shift();
    const rest = u.q; u.q = [];
    this.order(u, o || { k: O_IDLE, x: u.x, z: u.z });
    u.q = rest;
  }

  // Formation: front-liners ahead, ranged behind, each unit to a nearby slot.
  groupMove(us, x, z, k, queue) {
    if (us.length === 1) { const u = us[0]; this.order(u, { k: u.role === WORKER && k === O_AMOVE ? O_MOVE : k, x, z }, queue); return; }
    let cx = 0, cz = 0; for (const u of us) { cx += u.x; cz += u.z; }
    cx /= us.length; cz /= us.length;
    let dx = x - cx, dz = z - cz; const dl = Math.hypot(dx, dz);
    if (dl < 0.5) { dx = Math.cos(us[0].face); dz = Math.sin(us[0].face); } else { dx /= dl; dz /= dl; }
    const from = this.nav.nearest(us[0].x, us[0].z) || us[0];
    const region = this.nav.regionAt(from.x, from.z);
    const goal = this.nav.nearest(x, z, region) || { x, z };
    const rankOf = u => u.def.range > 3 ? (u.role === SIEGE ? 3 : u.role === CHAMPION ? 1 : 2) : u.role === WORKER ? 4 : u.role === CHAMPION ? 0 : u.role === GUARD ? 0.5 : 0.7;
    const sorted = [...us].sort((a, b) => rankOf(a) - rankOf(b) || a.id - b.id);
    const big = us.some(u => u.r > 1);
    const gap = big ? 1.9 : 1.45;
    const cols = Math.max(2, Math.ceil(Math.sqrt(us.length * 1.8)));
    const rows = Math.ceil(us.length / cols);
    // one shared trunk path for far moves
    let trunk = null;
    if (dl > 14) { trunk = this.nav.path(cx, cz, goal.x, goal.z, true); this.pathsLeft--; }
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const row = sorted.slice(idx, idx + cols); idx += cols;
      row.sort((a, b) => ((a.x - cx) * -dz + (a.z - cz) * dx) - ((b.x - cx) * -dz + (b.z - cz) * dx));
      row.forEach((u, c) => {
        const off = (c - (row.length - 1) / 2) * gap, back = (r - (rows - 1) / 2) * gap;
        let tx = goal.x - dz * off - dx * back, tz = goal.z + dx * off - dz * back;
        if (!this.nav.free(tx, tz) || !this.nav.line(goal.x, goal.z, tx, tz)) {
          const p = this.nav.nearest(tx, tz, region, 8) || goal; tx = p.x; tz = p.z;
        }
        const o = { k: u.role === WORKER && k === O_AMOVE ? O_MOVE : k, x: tx, z: tz };
        const now = !(queue && u.o.k !== O_IDLE && u.o.k !== O_HOLD && u.o.k !== O_GATHER);
        this.order(u, o, queue);
        if (now && trunk && trunk.length > 2 && Math.hypot(u.x - cx, u.z - cz) < 10) {
          // join the trunk at the first waypoint this unit can see
          for (let w = Math.min(trunk.length - 4, 4); w >= 0; w -= 2) {
            if (this.nav.line(u.x, u.z, trunk[w], trunk[w + 1])) {
              const p = trunk.slice(w, trunk.length - 2);
              const lx = p[p.length - 2], lz = p[p.length - 1];
              if (this.nav.line(lx, lz, tx, tz)) p.push(tx, tz); else p.push(goal.x, goal.z, tx, tz);
              u.path = p; u.pi = 0; u.pv = this.nav.version; u.gx = tx; u.gz = tz;
              break;
            }
          }
        }
      });
    }
  }

  // ---------- powers ----------
  cast(side, p, x, z, x2, z2) {
    const S = this.sides[side], P = POWERS[S.f][p];
    if (!P) return 'Unknown power';
    if (S.cds[p] > 0) return 'Power recharging';
    const cost = this.powerCost(side, p);
    if (S.aether < cost.aether) return 'Not enough aether';
    if (this.zones.length >= R.maxZones) return 'Too many powers active';
    x = clampMap(x); z = clampMap(z);
    if (P.shape === 'line') {
      if (x2 === undefined || !Number.isFinite(x2) || !Number.isFinite(z2)) return 'Needs a direction';
      let dx = x2 - x, dz = z2 - z, l = Math.hypot(dx, dz);
      if (l < 1) { const h = this.map.homes[side]; dx = x - h.x; dz = z - h.z; l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; l = p === P_RAISE ? 14 : P.len; }
      else { dx /= l; dz /= l; l = p === P_WAVE ? P.len : Math.max(6, Math.min(P.len, l)); }
      x2 = clampMap(x + dx * l); z2 = clampMap(z + dz * l);
    } else { x2 = x; z2 = z; }
    if (p === P_RAISE) {
      if (this.roads.length >= R.maxCauseways) this.dropRoad(this.roads[0]);
    } else if (!this.visible(side, x, z) && !this.reveal) return 'Target must be in sight';
    S.aether -= cost.aether; S.cds[p] = cost.cd; S.stats.powers++;
    const zn = { id: this.nextId++, side, p, key: P.key, x, z, x2, z2, r: P.radius || P.width, t: -P.delay, delay: P.delay, dur: P.dur || (p === P_WAVE ? 1.0 : 0.6), hit: null };
    if (p === P_WAVE) zn.hit = new Set();
    this.zones.push(zn);
    this.emit('cast', { side, k: p, x, z, x2, z2, id: zn.id });
    return '';
  }
  roadCells(rd, d) {
    const w = R.causewayWidth;
    const x0 = Math.max(1, Math.floor(Math.min(rd.x, rd.x2) - w)), x1 = Math.min(N - 2, Math.ceil(Math.max(rd.x, rd.x2) + w));
    const z0 = Math.max(1, Math.floor(Math.min(rd.z, rd.z2) - w)), z1 = Math.min(N - 2, Math.ceil(Math.max(rd.z, rd.z2) + w));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++)
      if (segDist(i + 0.5, j + 0.5, rd.x, rd.z, rd.x2, rd.z2) <= w) this.nav.road[j * N + i] = Math.max(0, this.nav.road[j * N + i] + d);
  }
  dropRoad(rd) {
    this.roads.splice(this.roads.indexOf(rd), 1);
    this.roadCells(rd, -1);
    this.nav.rebuild();
    for (const u of this.units) if (!this.nav.free(u.x, u.z)) {
      const p = this.nav.nearest(u.x, u.z, 0, 60);
      if (p) { u.x = p.x; u.z = p.z; }
      u.path = null;
      this.damage(u, u.max * 0.1, null, 1 - u.side);
    }
    this.emit('sunk', { id: rd.id, side: rd.side, x: (rd.x + rd.x2) / 2, z: (rd.z + rd.z2) / 2 });
  }
  updateZones() {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i]; if (!zn) continue;
      const P = POWERS[this.sides[zn.side].f][zn.p];
      const before = zn.t; zn.t += DT;
      if (zn.t < 0) continue;
      const first = before < 0;
      if (zn.key === 'raise') {
        if (first) {
          const rd = { id: zn.id, side: zn.side, x: zn.x, z: zn.z, x2: zn.x2, z2: zn.z2, life: R.causewaySec };
          this.roads.push(rd); this.roadCells(rd, 1); this.nav.rebuild();
          this.emit('impact', { side: zn.side, k: zn.p, x: zn.x, z: zn.z, x2: zn.x2, z2: zn.z2 });
        }
      } else if (zn.key === 'wave') {
        if (first) this.emit('impact', { side: zn.side, k: zn.p, x: zn.x, z: zn.z, x2: zn.x2, z2: zn.z2 });
        const L = Math.hypot(zn.x2 - zn.x, zn.z2 - zn.z) || 1, dx = (zn.x2 - zn.x) / L, dz = (zn.z2 - zn.z) / L;
        const front = Math.min(1, zn.t / zn.dur) * L;
        const mult = this.tide.high ? 1.3 : 1;
        for (const u of this.units) {
          if (u.side === zn.side || zn.hit.has(u.id) || u.hp <= 0) continue;
          const rx = u.x - zn.x, rz = u.z - zn.z, along = rx * dx + rz * dz, across = Math.abs(-rx * dz + rz * dx);
          if (along > -1 && along <= front + 0.5 && across <= P.width + u.r * 0.5) {
            zn.hit.add(u.id);
            const push = P.push * (u.role === CHAMPION ? 0.4 : 1);
            u.kx += dx * push * 4; u.kz += dz * push * 4; u.slow = Math.max(u.slow, 2);
            this.damage(u, P.dmg * mult, null, zn.side);
          }
        }
        if (first) for (const b of this.blds) if (b.side !== zn.side && segDist(b.x, b.z, zn.x, zn.z, zn.x2, zn.z2) < P.width + b.r) this.damage(b, P.dmg, null, zn.side);
      } else if (zn.key === 'lance') {
        if (first) {
          this.emit('impact', { side: zn.side, k: zn.p, x: zn.x, z: zn.z, x2: zn.x, z2: zn.z });
          for (const u of this.units) if (u.side !== zn.side) { const d = dist(u, zn); if (d < P.radius + u.r * 0.5) this.damage(u, P.dmg * (d < P.radius * 0.6 ? 1 : 0.75), null, zn.side); }
          for (const b of this.blds) if (b.side !== zn.side && dist(b, zn) < P.radius + b.r) this.damage(b, P.dmg * 1.2, null, zn.side);
        }
      } else {
        if (first) {
          this.emit('impact', { side: zn.side, k: zn.p, x: zn.x, z: zn.z, x2: zn.x, z2: zn.z });
          if (zn.key === 'sink') for (const rd of [...this.roads]) if (segDist(zn.x, zn.z, rd.x, rd.z, rd.x2, rd.z2) < P.radius) this.dropRoad(rd);
        }
        for (const u of this.units) {
          if (u.hp <= 0) continue;
          const d = dist(u, zn); if (d > P.radius + u.r * 0.5) continue;
          if (u.side === zn.side) {
            if (zn.key === 'bloom') u.hp = Math.min(u.max, u.hp + P.hps * DT);
            if (zn.key === 'squall') u.haste = Math.max(u.haste, 1.5);
            continue;
          }
          if (zn.key === 'sink') {
            u.slow = Math.max(u.slow, 0.5);
            if (d > 0.6) { const pull = (u.role === CHAMPION ? 0.8 : 2.2) * DT; this.slide(u, (zn.x - u.x) / d * pull - (zn.z - u.z) / d * pull * 0.6, (zn.z - u.z) / d * pull + (zn.x - u.x) / d * pull * 0.6); }
          }
          if (zn.key === 'bloom') { u.slow = Math.max(u.slow, first ? 2.5 : 0.5); if (first) u.root = 2; }
          this.damage(u, P.dps * DT, null, zn.side, true);
        }
        if (zn.key === 'squall') for (const b of this.blds) if (b.side !== zn.side && dist(b, zn) < P.radius + b.r) this.damage(b, P.dps * DT, null, zn.side, true);
      }
      if (zn.t >= zn.dur) this.zones.splice(this.zones.indexOf(zn), 1);
    }
    for (let i = this.roads.length - 1; i >= 0; i--) { const rd = this.roads[i]; rd.life -= DT; if (rd.life <= 0) this.dropRoad(rd); }
  }

  // ---------- combat ----------
  damage(e, amt, src, side, quiet = false) {
    if (e.hp <= 0 || this.winner >= 0) return;
    if (e.b) {
      const S = this.sides[e.side];
      if (e.type === B_HQ && S.windT > 0) amt *= 0.25;
    } else {
      if (this.nav.wet(e.x, e.z) && !this.amphib(e)) amt *= R.wadeDamageTaken;
      if (e.sh > 0) { const a = Math.min(e.sh, amt); e.sh -= a; amt -= a; }
    }
    e.hp -= amt; e.hurtT = this.t;
    if (src) e.hitBy = src;
    if (e.b && e.type === B_HQ) {
      const S = this.sides[e.side];
      if (!S.wind && e.hp < e.max * R.windAtFrac && e.hp > 0) this.secondWind(e);
    }
    if (e.hp <= 0) this.kill(e, src, side);
  }
  amphib(u) { return this.sides[u.side].f === 1 || this.has(u.side, D.amphibian); }
  secondWind(hq) {
    const S = this.sides[hq.side];
    S.wind = true; S.windT = R.windShieldSec; S.aether = Math.min(R.aetherCap, S.aether + R.windAether);
    S.cds = S.cds.map(() => 0);
    const dir = Math.atan2(N / 2 - hq.z, N / 2 - hq.x);
    [GUARD, GUARD, LANCER, LANCER, STRIKER, GUARD].forEach((r, k) => {
      const a = dir + (k - 2.5) * 0.45;
      const u = this.addUnit(hq.side, r, hq.x + Math.cos(a) * 4.5, hq.z + Math.sin(a) * 4.5);
      if (u) u.face = a;
    });
    // shockwave clears the doorstep
    for (const u of this.units) if (u.side !== hq.side) {
      const d = dist(u, hq);
      if (d < 10 && d > 0.1) { u.kx += (u.x - hq.x) / d * 18; u.kz += (u.z - hq.z) / d * 18; u.slow = 2.5; }
    }
    this.emit('wind', { side: hq.side, x: hq.x, z: hq.z });
  }
  kill(e, src, side) {
    e.hp = 0; e.dead = true;
    const V = this.sides[e.side], K = this.sides[side];
    if (e.b) {
      K.stats.razed++;
      this.emit('razed', { id: e.id, side: e.side, x: e.x, z: e.z, k: e.type });
      if (e.type === B_HQ) { this.finish(side, 'citadel'); return; }
      this.addLoot(e.x, e.z, e.def.gold * R.salvageShare);
      this.removeBuilding(e);
      return;
    }
    V.stats.lost++; K.stats.kills++;
    V.stats.lostTo[src ? src.role : 6]++;
    if (K.f === 2) K.aether = Math.min(R.aetherCap, K.aether + 3);
    if (src && !src.b && src.hp > 0 && src.role !== WORKER) {
      src.xp += (e.role === CHAMPION ? 4 : e.role === WORKER ? 0.5 : 1) * (this.has(src.side, D.veterans) ? 2 : 1) ;
      const base = this.has(src.side, D.veterans) ? 1 : 0;
      let rank = base; for (const k of R.vetKills) if (src.xp >= k) rank++;
      rank = Math.min(3, rank);
      if (rank > src.rank) {
        src.rank = rank; const m = this.maxHp(src.side, src.role, rank);
        src.hp = Math.min(m, src.hp + (m - src.max) + m * 0.15); src.max = m;
        this.emit('rank', { id: src.id, side: src.side, x: src.x, z: src.z, k: rank });
      }
    }
    if (e.role !== WORKER) this.addLoot(e.x, e.z, e.def.gold * R.salvageShare);
    this.emit('die', { id: e.id, side: e.side, x: e.x, z: e.z, k: e.role });
  }
  removeBuilding(b) {
    b.dead = true; b.hp = 0;
    this.blds.splice(this.blds.indexOf(b), 1); this.byId.delete(b.id);
    this.nav.stampCircle(this.nav.occ, b.x, b.z, b.def.r - 0.2, -1);
    this.nav.rebuild();
    this.recount(b.side);
  }
  finish(w, reason) {
    if (this.winner >= 0) return;
    this.winner = w; this.reason = reason;
    this.emit('end', { side: w, k: reason });
  }

  rangeOf(u) { return u.def.range + ((u.role === LANCER || u.role === SIEGE) && this.has(u.side, D.deadeye) ? 1.5 : 0); }
  reach(u, e) { return dist(u, e) - e.r - (u.def.range > 3 ? 0 : u.r); }

  // ---------- spatial hash ----------
  rehash() {
    for (const c of this.grid) c.length = 0;
    for (const u of this.units) this.grid[Math.min(23, (u.z / 4) | 0) * 24 + Math.min(23, (u.x / 4) | 0)].push(u);
  }
  near(x, z, r, fn) {
    const i0 = Math.max(0, ((x - r) / 4) | 0), i1 = Math.min(23, ((x + r) / 4) | 0), j0 = Math.max(0, ((z - r) / 4) | 0), j1 = Math.min(23, ((z + r) / 4) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.grid[j * 24 + i]; for (let k = 0; k < c.length; k++) fn(c[k]); }
  }
  acquire(u, radius) {
    let best = null, bs = 1e9;
    const range = this.rangeOf(u);
    this.near(u.x, u.z, radius + 1.5, e => {
      if (e.side === u.side || e.hp <= 0) return;
      const d = this.reach(u, e);
      if (d > radius || !this.canSee(u.side, e)) return;
      if (u.def.minRange && d < u.def.minRange) return;
      // prefer what we counter, what's close, what's wounded
      let s = d - (COUNTER[u.role][e.role] - 1) * 4 + (e.hp / e.max) * 1.5;
      if (e.role === WORKER && u.role !== STRIKER) s += 5;
      if (d > range) s += 2;
      if (s < bs) { bs = s; best = e; }
    });
    if (best && !(u.role === SIEGE)) return best;
    for (const b of this.blds) {
      if (b.side === u.side || b.hp <= 0) continue;
      const d = this.reach(u, b);
      if (d > radius || !this.canSee(u.side, b)) continue;
      const s = d + (b.def.dmg ? -2 : 4) + (u.role === SIEGE ? -6 : 6);
      if (s < bs) { bs = s; best = b; }
    }
    return best;
  }

  fire(u, e) {
    const def = u.def;
    u.cd = def.cd * (u.haste > 0 && u.o.k !== O_RETREAT ? 0.85 : 1);
    u.atkT = this.t;
    u.face = Math.atan2(e.z - u.z, e.x - u.x);
    const dmg = def.dmg * (1 + R.vetBonus * u.rank) * (u.role ? 1 + UPGRADE_STEP * this.sides[u.side].up[0] : 1);
    this.emit('atk', { id: u.id, side: u.side, k: u.role, to: e.id, x: e.x, z: e.z });
    if (def.shot) {
      if (this.shots.length < R.maxShots) this.shots.push({ src: u, side: u.side, role: u.role, tgt: e, x: e.x, z: e.z, t: Math.max(0.1, dist(u, e) / def.shot), dmg, splash: def.splash, lob: !!def.lob });
    } else this.hit(u, u.side, u.role, e, e.x, e.z, dmg, def.splash);
  }
  mult(side, role, e) {
    if (role === 6) return e.b ? 0.5 : 1;
    const def = UNITS[this.sides[side].f][role];
    if (e.b) return def.vsB;
    if (role === STRIKER && e.role === WORKER && this.has(side, D.raiders)) return 3;
    return COUNTER[role][e.role];
  }
  hit(src, side, role, e, x, z, dmg, splash) {
    if (e && e.hp > 0) this.damage(e, dmg * this.mult(side, role, e), src, side);
    if (splash) {
      for (const o of this.units) {
        if (o === e || o.side === side || o.hp <= 0) continue;
        const d = Math.hypot(o.x - x, o.z - z) - o.r;
        if (d < splash) this.damage(o, dmg * this.mult(side, role, o) * (role === SIEGE ? 0.7 : 0.4), src, side);
      }
    }
    const chain = role < 6 ? UNITS[this.sides[side].f][role].chain : 0;
    if (chain) {
      let n = 0, from = e || { x, z };
      const done = [e];
      while (n < chain) {
        let nx = null, bd = 4.5;
        for (const o of this.units) if (o.side !== side && o.hp > 0 && !done.includes(o)) { const d = dist(o, from); if (d < bd) { bd = d; nx = o; } }
        if (!nx) break;
        this.emit('chain', { side, x: from.x, z: from.z, x2: nx.x, z2: nx.z });
        this.damage(nx, dmg * 0.45, src, side); done.push(nx); from = nx; n++;
      }
    }
  }

  // ---------- movement ----------
  slide(u, dx, dz) {
    const nx = u.x + dx, nz = u.z + dz;
    if (this.nav.free(nx, nz)) { u.x = nx; u.z = nz; return true; }
    if (Math.abs(dx) > 1e-4 && this.nav.free(nx, u.z)) { u.x = nx; return true; }
    if (Math.abs(dz) > 1e-4 && this.nav.free(u.x, nz)) { u.z = nz; return true; }
    return false;
  }
  speedOf(u) {
    let s = u.def.speed;
    const c = this.nav.cell(u.x, u.z);
    if (this.nav.road[c]) { if (this.roads.some(r => r.side === u.side && segDist(u.x, u.z, r.x, r.z, r.x2, r.z2) <= R.causewayWidth + 0.5)) s *= R.roadSpeed; }
    else if (this.nav.flooded && this.map.kind[c] === FLAT) {
      if (this.has(u.side, D.amphibian)) s *= 1.25; else if (this.sides[u.side].f !== 1) s *= R.wadeSpeed;
    }
    if (u.role === GUARD && this.has(u.side, D.vanguard)) s *= 1.1;
    if (u.haste > 0) s *= 1.4;
    if (u.slow > 0) s *= 0.55;
    if (u.root > 0) s = 0;
    return s;
  }
  // Walk toward a point. Returns true on arrival.
  walk(u, x, z, tol = 0.25) {
    const d = Math.hypot(x - u.x, z - u.z);
    if (d <= tol) { u.path = null; return true; }
    const moved = Math.hypot(x - u.gx, z - u.gz);
    if (!u.path || moved > 1.5 || (u.pv !== this.nav.version && u.repath <= 0)) {
      if (u.path && u.repath > 0 && moved < 6) { /* keep */ }
      else if (this.nav.line(u.x, u.z, x, z, 1, this.nav.flooded && !this.amphib(u)) ) { u.path = [x, z]; u.pi = 0; u.gx = x; u.gz = z; u.pv = this.nav.version; u.repath = 0.5; }
      else if (this.pathsLeft > 0) {
        this.pathsLeft--;
        u.path = this.nav.path(u.x, u.z, x, z, u.r > 1);
        u.pi = 0; u.gx = x; u.gz = z; u.pv = this.nav.version; u.repath = R.repathSec * (0.7 + this.rand() * 0.6);
        if (!u.path) return true;
      } else if (!u.path) return false;
    }
    let tx = u.path[u.pi], tz = u.path[u.pi + 1];
    const last = u.pi >= u.path.length - 2;
    let dx = tx - u.x, dz = tz - u.z, l = Math.hypot(dx, dz);
    if (!last && l < 0.7) { u.pi += 2; tx = u.path[u.pi]; tz = u.path[u.pi + 1]; dx = tx - u.x; dz = tz - u.z; l = Math.hypot(dx, dz); }
    else if (last && l <= Math.max(tol, 0.2)) { u.path = null; return true; }
    const step = Math.min(l, this.speedOf(u) * DT);
    if (step <= 0) return false;
    const ox = u.x, oz = u.z;
    this.slide(u, dx / l * step, dz / l * step);
    u.face = Math.atan2(dz, dx);
    u.moving = true;
    const prog = Math.hypot(u.x - ox, u.z - oz);
    if (prog < step * 0.3) { u.stuck += DT; if (u.stuck > 0.6) { u.path = null; u.repath = 0; } if (u.stuck > 3) { u.stuck = 0; return true; } }
    return false;
  }

  // ---------- per-unit ----------
  updateUnit(u) {
    u.moving = false;
    if (u.cd > 0) u.cd -= DT;
    if (u.repath > 0) u.repath -= DT;
    if (u.slow > 0) u.slow -= DT;
    if (u.haste > 0) u.haste -= DT;
    if (u.root > 0) u.root -= DT;
    if (u.kx || u.kz) {
      this.slide(u, u.kx * DT, u.kz * DT);
      u.kx *= 0.72; u.kz *= 0.72;
      if (Math.abs(u.kx) + Math.abs(u.kz) < 0.3) u.kx = u.kz = 0;
      else { u.path = u.o.k === O_ATTACK || u.tgt ? null : u.path; return; }
    }
    const S = this.sides[u.side];
    if (this.t - u.hurtT > R.regenDelaySec) {
      if (u.def.shield && u.sh < u.def.shield) u.sh = Math.min(u.def.shield, u.sh + u.def.shield * 0.2 * DT);
      if (S.f === 1 && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * 0.025 * DT);
    }
    if (u.def.aura && this.tick % 5 === 0) this.near(u.x, u.z, 7, o => { if (o.side === u.side && o !== u && o.hp > 0 && dist(o, u) < 7) o.hp = Math.min(o.max, o.hp + u.def.aura * 0.5); });

    const o = u.o;
    switch (o.k) {
      case O_GATHER: return this.gather(u);
      case O_MOVE: case O_RETREAT:
        if (this.walk(u, o.x, o.z, 0.3) || this.crowded(u, o)) {
          if (u.role === WORKER && !u.q.length && S.steward && !(S.settler === u.id && S.steward >= 2 && S.saving)) { const l = this.bestLode(u.side, u); if (l && dist(l, u) < 14) return this.order(u, { k: O_GATHER, id: l.i }); }
          this.next(u);
        }
        return;
      case O_ATTACK: {
        const e = u.tgt;
        if (!e || e.hp <= 0 || e.dead) { this.next(u); return; }
        if (!this.canSee(u.side, e)) {
          if (e.b) { if (this.walk(u, o.x, o.z, e.r + 1)) this.next(u); return; }
          u.lostT = (u.lostT || 0) + DT;
          if (u.lostT > 3 || this.walk(u, o.x, o.z, 1)) { u.lostT = 0; this.next(u); }
          return;
        }
        u.lostT = 0; o.x = e.x; o.z = e.z;
        this.engage(u, e, true);
        return;
      }
    }
    if (u.role === WORKER) {
      if (o.k === O_IDLE && S.steward && this.tick % 20 === u.slot % 20 && !(S.settler === u.id && S.steward >= 2 && S.saving)) { const l = this.bestLode(u.side, u); if (l) this.order(u, { k: O_GATHER, id: l.i }); }
      return;
    }
    // idle, hold, attack-move: autonomous fighting
    u.scan -= DT;
    if (u.tgt && (u.tgt.hp <= 0 || u.tgt.dead || !this.canSee(u.side, u.tgt))) { u.tgt = null; u.path = null; u.scan = 0; }
    const range = this.rangeOf(u);
    if (u.scan <= 0) {
      u.scan = 0.4 + this.rand() * 0.2;
      const radius = o.k === O_HOLD ? range : Math.max(range + R.acquireBonus, 7);
      if (!u.tgt || u.tgt.b || this.reach(u, u.tgt) > range || this.tick % 3 === 0) {
        let e = this.acquire(u, u.role === SIEGE && o.k !== O_HOLD ? range + 2 : radius);
        if (!e && u.hitBy && u.hitBy.hp > 0 && this.t - u.hurtT < 2 && o.k !== O_HOLD && dist(u, u.hitBy) < 16) e = u.hitBy;
        if (e && e !== u.tgt && (!u.tgt || u.tgt.b || this.reach(u, u.tgt) > range + 0.5)) { u.tgt = e; }
      }
      if (u.tgt && o.k === O_IDLE && Math.hypot(u.x - o.x, u.z - o.z) > R.leash && this.reach(u, u.tgt) > range) { u.tgt = null; u.hitBy = null; u.scan = 2; }
      if (u.tgt && o.k === O_HOLD && this.reach(u, u.tgt) > range + 0.3) u.tgt = null;
    }
    if (u.tgt) { this.engage(u, u.tgt, o.k !== O_HOLD); return; }
    if (o.k === O_AMOVE) { if (this.walk(u, o.x, o.z, 0.3) || this.crowded(u, o)) this.next(u); }
    else if (o.k === O_IDLE && Math.hypot(u.x - o.x, u.z - o.z) > 3) { if (this.walk(u, o.x, o.z, 1)) { o.x = u.x; o.z = u.z; } }
  }
  // Give up on an exact slot when friends already fill it.
  crowded(u, o) {
    const d = Math.hypot(o.x - u.x, o.z - u.z);
    if (u.lx !== undefined && Math.hypot(u.x - u.lx, u.z - u.lz) < 0.05 && u.path) u.jam = (u.jam || 0) + DT; else u.jam = Math.max(0, (u.jam || 0) - DT * 0.5);
    u.lx = u.x; u.lz = u.z;
    if (d < 3 && u.jam > 0.5) { u.jam = 0; return true; }
    if (u.jam > 4) { u.jam = 0; u.path = null; u.repath = 0; u.jams = (u.jams || 0) + 1; if (u.jams > 2) { u.jams = 0; return true; } }
    return false;
  }
  engage(u, e, chase) {
    const range = this.rangeOf(u), d = this.reach(u, e);
    if (d <= range + (u.atkT > this.t - u.def.cd ? 0.4 : 0)) {
      u.path = null;
      u.face = Math.atan2(e.z - u.z, e.x - u.x);
      if (u.cd <= 0) this.fire(u, e);
      return;
    }
    if (!chase) { u.tgt = null; return; }
    if (u.def.range <= 3 && d < 3 && this.nav.line(u.x, u.z, e.x, e.z) ) {
      const l = dist(u, e) || 1, step = Math.min(d - range * 0.5, this.speedOf(u) * DT);
      if (step > 0) { this.slide(u, (e.x - u.x) / l * step, (e.z - u.z) / l * step); u.face = Math.atan2(e.z - u.z, e.x - u.x); u.moving = true; }
      u.path = null;
      return;
    }
    let tx = e.x, tz = e.z;
    if (e.b) { const l = dist(u, e) || 1; tx = e.x + (u.x - e.x) / l * (e.r + 0.6); tz = e.z + (u.z - e.z) / l * (e.r + 0.6); }
    if (this.walk(u, tx, tz, 0.2) && this.reach(u, e) > range + 0.5) {
      // unreachable: drop it for a while
      if (u.o.k === O_ATTACK) { if (e.b && this.reach(u, e) < range + 1.5) { if (u.cd <= 0) this.fire(u, e); } else this.next(u); }
      else { u.tgt = null; u.scan = 1.5; u.hitBy = null; }
    }
  }
  gather(u) {
    let l = this.lodes[u.o.id];
    if (!l || (l.gold <= 0 && !u.carry)) {
      l = this.bestLode(u.side, u);
      if (!l) { this.order(u, { k: O_IDLE, x: u.x, z: u.z }); return; }
      u.o = { k: O_GATHER, id: l.i }; u.path = null;
    }
    if (u.carry > 0) {
      let drop = null, bd = 1e9;
      for (const b of this.blds) if (b.side === u.side && b.def.drop && b.built >= 1) { const d = dist(b, u); if (d < bd) { bd = d; drop = b; } }
      if (!drop) return;
      if (bd - drop.r < 1.3) {
        const S = this.sides[u.side], g = u.carry * S.income;
        S.gold += g; S.stats.mined += g; u.carry = 0; u.path = null;
        return;
      }
      const k = (drop.r + 0.7) / bd;
      if (this.walk(u, drop.x + (u.x - drop.x) * k, drop.z + (u.z - drop.z) * k, 0.5) && dist(drop, u) - drop.r < 4) {
        const S = this.sides[u.side], g = u.carry * S.income; S.gold += g; S.stats.mined += g; u.carry = 0;
      }
      return;
    }
    const d = dist(u, l);
    if (d < 2.9) {
      u.path = null; u.face = Math.atan2(l.z - u.z, l.x - u.x);
      u.work += DT; u.atkT = this.t;
      if (u.work >= R.mineSec) {
        u.work = 0;
        const amt = Math.min(l.gold, R.carryGold);
        l.gold -= amt; u.carry = amt * (this.has(u.side, D.gilded) ? 1.3 : 1);
        if (l.gold <= 0) this.emit('dry', { side: u.side, x: l.x, z: l.z, k: l.i });
      }
      return;
    }
    // each worker takes its own spot around the lode
    const a = Math.atan2(u.z - l.z, u.x - l.x) + ((u.slot % 5) - 2) * 0.35;
    let tx = l.x + Math.cos(a) * 2.3, tz = l.z + Math.sin(a) * 2.3;
    if (!this.nav.free(tx, tz)) { tx = l.x + (u.x - l.x) / d * 2.3; tz = l.z + (u.z - l.z) / d * 2.3; }
    if (u.path) { tx = u.gx; tz = u.gz; }
    if (this.walk(u, tx, tz, 0.3) && dist(u, l) >= 2.9) {
      if (dist(u, l) < 5) { u.carry = Math.min(l.gold, R.carryGold); l.gold -= u.carry; }
      else this.walk(u, l.x, l.z, 2.5);
    }
  }

  separate() {
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      this.near(u.x, u.z, 3, o => {
        if (o.id <= u.id || o.hp <= 0) return;
        let dx = o.x - u.x, dz = o.z - u.z;
        const min = (u.r + o.r) * (u.role === WORKER && o.role === WORKER ? 0.6 : 0.95);
        if (Math.abs(dx) > min || Math.abs(dz) > min) return;
        let d = Math.hypot(dx, dz);
        if (d >= min) return;
        if (d < 1e-3) { dx = Math.cos(u.id); dz = Math.sin(u.id); d = 1; }
        const push = Math.min(0.25, (min - Math.min(d, min)) * 0.5);
        // anchored units yield less; big units shove small ones
        let wu = u.r * u.r * (u.moving ? 1 : 2.5) * (u.o.k === O_HOLD ? 4 : 1), wo = o.r * o.r * (o.moving ? 1 : 2.5) * (o.o.k === O_HOLD ? 4 : 1);
        if (u.side === o.side && u.moving !== o.moving) { if (u.moving && !o.tgt) { wu *= 4; } else if (o.moving && !u.tgt) { wo *= 4; } }
        const ku = wo / (wu + wo) * 2 * push, ko = wu / (wu + wo) * 2 * push;
        dx /= d; dz /= d;
        this.slide(u, -dx * ku, -dz * ku); this.slide(o, dx * ko, dz * ko);
      });
    }
  }

  // ---------- buildings ----------
  updateBuilding(b) {
    const S = this.sides[b.side];
    if (b.built < 1) {
      const inc = DT / b.def.time;
      b.built = Math.min(1, b.built + inc); b.hp = Math.min(b.max, b.hp + b.max * 0.9 * inc);
      if (b.built >= 1) {
        S.stats.built++; this.recount(b.side);
        this.emit('built', { id: b.id, side: b.side, x: b.x, z: b.z, k: b.type });
        if (b.type === B_OUTPOST) {
          const l = this.lodeNear(b);
          if (l) {
            for (let k = 0; k < 2; k++) { const u = this.spawn(b, WORKER); if (u) this.order(u, { k: O_GATHER, id: l.i }); }
          }
        }
      }
      return;
    }
    if (b.type === B_WELL) S.aether = Math.min(R.aetherCap, S.aether + R.wellAetherPerSec * DT * S.income);
    if (this.t - b.hurtT > 8 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + b.max * 0.01 * DT);
    if (b.queue.length) {
      const r = b.queue[0];
      b.prog += DT / this.unitCost(b.side, r).time;
      if (b.prog >= 1) {
        const u = this.spawn(b, r);
        if (u) { b.queue.shift(); b.prog = 0; S.stats.trained++; this.emit('trained', { id: u.id, side: b.side, x: u.x, z: u.z, k: r }); }
        else b.prog = 1;
      }
    }
    if (b.def.dmg) {
      b.cd -= DT;
      if (b.cd <= 0) {
        let best = null, bs = 1e9;
        this.near(b.x, b.z, b.def.range + b.r, e => {
          if (e.side === b.side || e.hp <= 0) return;
          const d = dist(b, e) - b.r; if (d > b.def.range) return;
          const s = d + (e.role === WORKER ? 8 : 0) + (e === b.tgt ? -3 : 0);
          if (s < bs) { bs = s; best = e; }
        });
        b.tgt = best;
        if (best) {
          b.cd = b.def.cd; b.atkT = this.t;
          const dmg = b.def.dmg * (this.has(b.side, D.bastion) ? 1.4 : 1);
          this.emit('atk', { id: b.id, side: b.side, k: 6 + b.type, to: best.id, x: best.x, z: best.z });
          if (this.shots.length < R.maxShots) this.shots.push({ src: b, side: b.side, role: 6, tgt: best, x: best.x, z: best.z, t: Math.max(0.1, dist(b, best) / b.def.shot), dmg, splash: 0 });
        } else b.cd = 0.3;
      }
    }
  }
  spawn(b, role) {
    let tx = N / 2, tz = N / 2, lode = null;
    if (role === WORKER) { lode = this.lodeNear(b); const bl = this.bestLode(b.side, b); if (!lode || this.workersOn(b.side, lode.i) >= R.workersPerLode) lode = bl || lode; if (lode) { tx = lode.x; tz = lode.z; } }
    else if (b.rally) { tx = b.rally.x; tz = b.rally.z; }
    const a = Math.atan2(tz - b.z, tx - b.x) + (this.rand() - 0.5) * 0.8;
    const u = this.addUnit(b.side, role, b.x + Math.cos(a) * (b.r + 1), b.z + Math.sin(a) * (b.r + 1));
    if (!u) return null;
    u.face = a;
    if (role === WORKER) { if (lode) this.order(u, { k: O_GATHER, id: lode.i }); }
    else if (b.rally) this.order(u, { k: O_AMOVE, x: b.rally.x + (this.rand() - 0.5) * 4, z: b.rally.z + (this.rand() - 0.5) * 4 });
    else {
      const k = 5 + this.rand() * 3, s = (this.rand() - 0.5) * 1.2, c = Math.atan2(N / 2 - b.z, N / 2 - b.x) + s;
      this.order(u, { k: O_AMOVE, x: b.x + Math.cos(c) * k, z: b.z + Math.sin(c) * k });
    }
    return u;
  }

  // ---------- automation ----------
  automate(side) {
    const S = this.sides[side];
    if (S.steward >= 1) {
      const want = Math.min(18, this.servedLodes(side).length * R.workersPerLode);
      let have = 0; for (const u of this.units) if (u.side === side && u.role === WORKER) have++;
      let q = 0; for (const b of this.blds) if (b.side === side) for (const r of b.queue) if (r === WORKER) q++;
      if (have + q < want && q < 1 && S.gold >= 50) this.train(side, WORKER);
    }
    let autos = [];
    for (let r = 1; r <= 5; r++) if (S.auto[r]) autos.push(r);
    if (S.steward >= 2 && !autos.length) autos = this.stewardMix(side);
    if (autos.length) {
      // rotate so every chosen role gets a turn
      const start = (S.rot = ((S.rot || 0) + 1) % 997);
      for (let i = 0; i < autos.length; i++) {
        const r = autos[(start + i) % autos.length];
        const b = this.blds.find(b => b.side === side && b.built >= 1 && b.def.trains.includes(r) && b.queue.length === 0);
        if (S.steward >= 2 && S.saving && !S.auto[r] && S.gold - this.unitCost(side, r).gold < S.saving) break;
        if (b && !this.train(side, r, b.id)) break;
      }
    }
  }
  // Full stewardship: a balanced mix leaning against what has been seen.
  stewardMix(side) {
    const S = this.sides[side];
    const mine = [0, 0, 0, 0, 0, 0], theirs = S.intel || [0, 0, 0, 0, 0, 0];
    for (const u of this.units) if (u.side === side) mine[u.role]++;
    const want = [0, 3 + theirs[STRIKER] * 0.8, 2 + (theirs[LANCER] + theirs[SIEGE] * 2) * 0.6, 3 + (theirs[GUARD] + theirs[CHAMPION] * 3) * 0.7];
    const tot = want[1] + want[2] + want[3], have = mine[1] + mine[2] + mine[3] + 1;
    let best = 1, bs = -1e9;
    for (let r = 1; r <= 3; r++) { const s = want[r] / tot - mine[r] / have; if (s > bs) { bs = s; best = r; } }
    const out = [];
    if (this.count(side, B_FOUNDRY, true)) {
      if (mine[CHAMPION] < 1 + (have > 14 ? 1 : 0)) out.push(CHAMPION);
      if (mine[SIEGE] < have / 6) out.push(SIEGE);
    }
    // hold back for the foundry while one heavy unit is affordable soon
    if (out.length && S.gold < 420 && this.blds.some(b => b.side === side && b.type === B_FOUNDRY && b.built >= 1 && !b.queue.length) && have > 8) return out;
    // save for a foundry once the opening army exists
    if (!this.count(side, B_FOUNDRY) && this.t > 100 && have >= 8 && S.gold < 300) return [];
    out.push(best);
    return out;
  }
  // Nearest unclaimed lode on this side's half of the map.
  expansionFor(side) {
    const h = this.map.homes[side], e = this.map.homes[1 - side];
    let best = null, bd = 1e9;
    for (const l of this.lodes) {
      if (l.home || l.gold < 800 || this.blds.some(b => Math.hypot(b.x - l.px, b.z - l.pz) < 5)) continue;
      const d = dist(l, h); if (d > dist(l, e) || d > bd) continue;
      bd = d; best = l;
    }
    return best;
  }
  stewardBuild(side) {
    const S = this.sides[side];
    const hq = this.hq(side); if (!hq) return;
    const cost = BUILDINGS[B_OUTPOST].gold;
    // claim ground for an outpost once the opening is done
    const wantOut = this.t > 90 + this.count(side, B_OUTPOST) * 120 || S.supply > S.cap - 8;
    S.saving = 0;
    if (wantOut && this.count(side, B_BARRACKS, true) && this.t > 60) {
      const l = this.expansionFor(side);
      if (l && !this.units.some(u => u.side !== side && u.role && Math.hypot(u.x - l.px, u.z - l.pz) < 10)) {
        if (S.gold >= cost) {
          const p = this.placement(side, B_OUTPOST, l.px, l.pz);
          if (!p.err) { this.cmd(side, { t: 'build', b: B_OUTPOST, x: l.px, z: l.pz }); return; }
          if (p.err.startsWith('Send')) {
            S.saving = cost;
            let w = this.byId.get(S.settler);
            if (!w) { w = this.units.find(u => u.side === side && u.role === WORKER); if (w) S.settler = w.id; }
            if (w && w.o.k !== O_MOVE) this.order(w, { k: O_MOVE, x: l.px, z: l.pz });
          }
        } else if (S.supply >= 16) S.saving = cost;
      }
    }
    if (!S.res && this.t > 150 && S.gold > 450 + S.saving) this.cmd(side, { t: 'research', i: S.up[0] <= S.up[1] ? 0 : 1 });
    if (this.blds.some(b => b.side === side && b.built < 1 && b.type !== B_OUTPOST)) return;
    const tryBuild = (type) => { const p = findSite(this, side, type); return p && !this.cmd(side, { t: 'build', b: type, x: p.x, z: p.z }); };
    const nb = this.count(side, B_BARRACKS), spare = S.gold - S.saving;
    if (nb < 1) return tryBuild(B_BARRACKS);
    if (this.count(side, B_WELL) < 1 && this.t > 30) return tryBuild(B_WELL);
    if (this.t > 100 && !this.count(side, B_FOUNDRY)) return spare >= 250 && tryBuild(B_FOUNDRY);
    if (nb < 2 && this.t > 120 && spare > 250) return tryBuild(B_BARRACKS);
    if (this.count(side, B_TOWER) < 1 && this.t > 160 && spare > 250) return tryBuild(B_TOWER);
    if (this.count(side, B_WELL) < 2 && this.t > 180 && spare > 250) return tryBuild(B_WELL);
    if (spare > 700 && nb < 3) return tryBuild(B_BARRACKS);
  }

  // ---------- objectives ----------
  updateSpires() {
    const held = [0, 0];
    for (const s of this.spires) {
      const n = [0, 0];
      this.near(s.x, s.z, R.spireRadius + 1, u => { if (u.role !== WORKER && u.hp > 0 && dist(u, s) <= R.spireRadius + 0.5) n[u.side] += u.role === CHAMPION ? 3 : 1; });
      s.contested = n[0] > 0 && n[1] > 0;
      // cap runs from -1 (side 0) to +1 (side 1)
      if (!s.contested && (n[0] || n[1])) {
        const side = n[0] ? 0 : 1, sign = side ? 1 : -1;
        const rate = DT / R.spireCaptureSec * (1 + Math.min(1, (n[side] - 1) * 0.25)) * (this.has(side, D.dominion) ? 2 : 1);
        s.cap = Math.max(-1, Math.min(1, s.cap + sign * rate * (s.owner >= 0 && s.owner !== side ? 1.5 : 1)));
        if (s.owner >= 0 && s.owner !== side && s.cap * sign >= 0) { this.emit('lost', { side: s.owner, k: s.i, x: s.x, z: s.z }); s.owner = -1; }
        if (s.owner !== side && s.cap * sign >= 1) { s.owner = side; this.sides[side].stats.caps++; this.emit('capped', { side, k: s.i, x: s.x, z: s.z }); }
      }
      if (s.owner >= 0) {
        held[s.owner]++;
        const S = this.sides[s.owner];
        S.aether = Math.min(R.aetherCap, S.aether + R.spireAetherPerSec * DT * S.income);
        if (this.has(s.owner, D.dominion)) this.near(s.x, s.z, 8, u => { if (u.side === s.owner && u.hp > 0) u.hp = Math.min(u.max, u.hp + 6 * DT); });
      }
    }
    if (this.t >= R.dominionStartSec) for (const i of [0, 1]) {
      const S = this.sides[i];
      S.dom = Math.min(R.dominionGoal, S.dom + DT * (held[i] * R.dominionHold + Math.max(0, held[i] - held[1 - i]) * R.dominionPerSpire));
      if (S.dom >= R.dominionGoal) this.finish(i, 'dominion');
    }
  }
  updateFog() {
    for (const S of this.sides) {
      const v = S.vis; v.fill(this.reveal ? 1 : 0);
      const mark = (x, z, r) => {
        const c = R.fogCell, fr = r / c, fx = x / c, fz = z / c;
        const j0 = Math.max(0, Math.floor(fz - fr)), j1 = Math.min(FOG - 1, Math.ceil(fz + fr)), i0 = Math.max(0, Math.floor(fx - fr)), i1 = Math.min(FOG - 1, Math.ceil(fx + fr));
        for (let j = j0; j <= j1; j++) { const dz = j + 0.5 - fz; for (let i = i0; i <= i1; i++) { const dx = i + 0.5 - fx; if (dx * dx + dz * dz <= fr * fr) v[j * FOG + i] = 1; } }
      };
      for (const u of this.units) if (u.side === S.i) mark(u.x, u.z, u.def.sight);
      for (const b of this.blds) if (b.side === S.i) mark(b.x, b.z, b.def.sight);
      for (const s of this.spires) if (s.owner === S.i) mark(s.x, s.z, R.spireVision);
      for (const zn of this.zones) if (zn.side === S.i && zn.p !== P_RAISE) mark(zn.x, zn.z, 6);
      // being shot reveals the shooter briefly
      for (const u of this.units) if (u.side === S.i && u.hitBy && this.t - u.hurtT < 1.5 && u.hitBy.hp > 0) mark(u.hitBy.x, u.hitBy.z, 3);
      for (let i = 0; i < v.length; i++) S.seen[i] |= v[i];
      for (const b of this.blds) if (b.side !== S.i && this.canSee(S.i, b)) S.ghosts.set(b.id, { id: b.id, side: b.side, type: b.type, x: b.x, z: b.z, hp: b.hp / b.max });
      for (const [id, g] of S.ghosts) if (!this.byId.has(id) && this.visible(S.i, g.x, g.z)) S.ghosts.delete(id);
    }
  }

  step() {
    if (this.winner >= 0) return;
    this.tick++; this.t = this.tick * DT;
    this.pathsLeft = R.pathBudgetPerTick;
    const was = this.tide.high;
    this.tide = tideInfo(this.t);
    if (was !== this.tide.high) { this.nav.setFlooded(this.tide.high); this.emit('tide', { k: this.tide.high ? 1 : 0, side: -1 }); }

    for (const S of this.sides) {
      S.gold += R.trickleGoldPerSec * DT * S.income;
      S.aether = Math.min(R.aetherCap, S.aether + R.baseAetherPerSec * DT * S.income);
      for (let i = 0; i < 4; i++) if (S.cds[i] > 0) S.cds[i] = Math.max(0, S.cds[i] - DT);
      if (S.windT > 0) S.windT -= DT;
      if (S.res && (S.res.t += DT) >= S.res.time) { S.up[S.res.i]++; this.emit('upgrade', { side: S.i, k: S.res.i * 4 + S.up[S.res.i] }); S.res = null; this.rehp(S.i); }
      if (S.retreatCd > 0) S.retreatCd -= DT;
      if (!S.offer && S.offers < R.doctrineAtSec.length && this.t >= R.doctrineAtSec[S.offers]) {
        S.offer = this.draft[S.offers++].slice(); S.offerT = this.t;
        this.emit('offer', { side: S.i });
      }
      if (S.offer && this.t - S.offerT > R.doctrineAutoSec) this.adopt(S.i, S.offer[0]);
      if ((this.tick + S.i * 5) % 10 === 0) this.automate(S.i);
      if (S.steward >= 2 && (this.tick + S.i * 7) % 20 === 0) this.stewardBuild(S.i);
      if (this.tick % 100 === 0) S.timeline.push(Math.round(this.armyValue(S.i)));
    }
    this.rehash();
    if (this.tick % 3 === 0) {
      this.updateFog();
      if (this.tick % 15 === 0) for (const S of this.sides) {
        const c = [0, 0, 0, 0, 0, 0]; let any = 0;
        for (const u of this.units) if (u.side !== S.i && u.role && this.canSee(S.i, u)) { c[u.role]++; any++; }
        S.intel = S.intel || [0, 0, 0, 0, 0, 0];
        for (let r = 1; r < 6; r++) S.intel[r] = Math.max(c[r], S.intel[r] * (any ? 0.97 : 0.995));
      }
    }
    for (const b of this.blds.slice()) if (!b.dead) this.updateBuilding(b);
    // alternate processing order to avoid first-mover bias
    const n = this.units.length, flip = this.tick & 1;
    for (let i = 0; i < n; i++) { const u = this.units[flip ? n - 1 - i : i]; if (u.hp > 0) this.updateUnit(u); }
    this.separate();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t -= DT;
      if (!s.lob && s.tgt.hp > 0) { s.x = s.tgt.x; s.z = s.tgt.z; }
      if (s.t <= 0) {
        this.shots.splice(i, 1);
        let e = s.tgt;
        if (s.lob && e && (e.hp <= 0 || Math.hypot(e.x - s.x, e.z - s.z) > e.r + 1)) e = null;
        this.hit(s.src, s.side, s.role, e, s.x, s.z, s.dmg, s.splash);
      }
    }
    this.updateZones();
    // salvage
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const l = this.loot[i]; l.life -= DT;
      if (l.life <= 0) { this.loot.splice(i, 1); continue; }
      if (!l.cache && l.life > R.salvageSec - 1.5) continue;
      let by = null, bd = R.salvageRadius + (l.cache ? 0.8 : 0);
      this.near(l.x, l.z, bd + 1.5, u => { if (u.hp > 0 && u.role !== WORKER) { const d = dist(u, l) - u.r; if (d < bd) { bd = d; by = u; } } });
      if (by) {
        const S = this.sides[by.side];
        let g = l.gold;
        if (!l.cache) { if (S.f === 2) g *= 1.75; if (this.has(by.side, D.salvagers)) { g *= 2; by.hp = Math.min(by.max, by.hp + by.max * 0.3); } }
        S.gold += g; S.stats.salvage += g;
        this.loot.splice(i, 1);
        this.emit('loot', { side: by.side, x: l.x, z: l.z, k: Math.round(g), id: by.id, c: l.cache ? 1 : 0 });
      }
    }
    this.updateSpires();
    if (this.units.some(u => u.dead)) {
      for (const u of this.units) if (u.dead) { const S = this.sides[u.side]; S.slots[u.slot] = null; S.supply -= u.def.supply; this.byId.delete(u.id); }
      this.units = this.units.filter(u => !u.dead);
      this.rehash();
    }
    if (this.winner < 0 && this.limit && this.t >= this.limit) {
      const sc = i => { const h = this.hq(i); return this.sides[i].dom + this.armyValue(i) * 0.2 + (h ? h.hp / h.max * 300 : 0); };
      this.finish(sc(0) >= sc(1) ? 0 : 1, 'time');
    }
  }
}

export function inTerritory(blds, side, x, z) {
  for (const b of blds) if (b.side === side && (b.type === B_HQ || (b.type === B_OUTPOST && b.built >= 1))) {
    if (Math.hypot(b.x - x, b.z - z) <= (b.type === B_HQ ? R.buildRadius + 3 : R.outpostRadius)) return true;
  }
  return false;
}
// Shared with the client's placement ghost.
export function siteError(map, blds, lodes, spires, side, type, x, z) {
  const r = BUILDINGS[type].r;
  if (x < r + 2 || z < r + 2 || x > N - r - 2 || z > N - r - 2) return 'Out of bounds';
  if (!inTerritory(blds, side, x, z)) return 'Build near your Citadel or an Outpost';
  for (let a = 0; a < 8; a++) {
    const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r;
    if (map.kind[(pz | 0) * N + (px | 0)] !== LAND) return 'Needs firm ground';
  }
  if (map.kind[(z | 0) * N + (x | 0)] !== LAND) return 'Needs firm ground';
  for (const b of blds) if (Math.hypot(b.x - x, b.z - z) < BUILDINGS[b.type].r + r + 1.2) return 'Too close to another building';
  for (const l of lodes) {
    if (Math.hypot(l.x - x, l.z - z) < r + 3.5) return 'Too close to the lode';
    if (!l.home && Math.hypot(l.px - x, l.pz - z) < r + 3) return 'Keep the outpost site clear';
    // keep mining lanes open
    for (const b of blds) if (BUILDINGS[b.type].drop && Math.hypot(b.x - l.x, b.z - l.z) < 16 && segDist(x, z, b.x, b.z, l.x, l.z) < r + 1.2) return 'Keep the mining lane clear';
  }
  for (const s of spires) if (Math.hypot(s.x - x, s.z - z) < r + 4) return 'Too close to a spire';
  return '';
}
// A tidy free site near home, used by the AI, the steward and quick-build.
export function findSite(sim, side, type, blds = sim.blds) {
  const anchors = blds.filter(b => b.side === side && (b.type === B_HQ || (b.type === B_OUTPOST && b.built >= 1)));
  const fwd = type === B_TOWER ? 1 : type === B_WELL ? -1 : 0.3;
  for (const a of anchors) {
    const dir = Math.atan2(N / 2 - a.z, N / 2 - a.x);
    const maxR = a.type === B_HQ ? R.buildRadius + 2 : R.outpostRadius;
    let best = null, bs = 1e9;
    for (let r = 6; r <= maxR; r += 1.5) for (let k = 0; k < 20; k++) {
      const ang = dir + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 10);
      const x = Math.round((a.x + Math.cos(ang) * r) * 2) / 2, z = Math.round((a.z + Math.sin(ang) * r) * 2) / 2;
      const along = Math.cos(ang - dir);
      let s = r * 0.5 - along * fwd * 6 + (Math.abs(along) > 0.95 && type !== B_TOWER ? 3 : 0);
      if (s >= bs) continue;
      if (siteError(sim.map, blds, sim.lodes, sim.spires, side, type, x, z)) continue;
      // leave breathing room for pathing
      if (blds.some(b => Math.hypot(b.x - x, b.z - z) < BUILDINGS[b.type].r + BUILDINGS[type].r + 2.2)) continue;
      bs = s; best = { x, z };
    }
    if (best) return best;
  }
  return null;
}
