// Computer commander. Issues the same orders a player does and plans only
// from what its side has actually seen.
import { R } from './rules.js';
import { BUILDINGS, POWERS, COUNTER, D, WORKER, GUARD, STRIKER, LANCER, SIEGE, CHAMPION,
  B_HQ, B_OUTPOST, B_BARRACKS, B_FOUNDRY, B_TOWER, B_WELL, P_RAISE, P_WAVE, P_STORM, P_SIG, UPGRADE_COST } from './data.js';
import { rng, N, segDist } from './map.js';
import { findSite, O_IDLE, O_ATTACK, O_AMOVE, O_RETREAT, O_MOVE } from './sim.js';

export const LEVELS = [
  { name: 'Deckhand', think: 2.0, income: 0.7, firstAttack: 240, wave: 600, micro: 0, powers: 0.2, expand: 240, barracks: 1, harass: false, cap: 24, towers: 0, greed: 1.5, party: 6, rest: 100 },
  { name: 'Captain', think: 1.4, income: 0.78, firstAttack: 210, wave: 750, micro: 0.15, powers: 0.35, expand: 170, barracks: 2, harass: false, cap: 32, towers: 1, greed: 1.3, party: 8, rest: 85 },
  { name: 'Admiral', think: 0.6, income: 1.0, firstAttack: 100, wave: 1000, micro: 0.8, powers: 0.9, expand: 65, barracks: 3, harass: true, cap: 76, towers: 1, greed: 1.0 },
  { name: 'Tempest', think: 0.4, income: 1.35, firstAttack: 80, wave: 1000, micro: 1, powers: 1, expand: 55, barracks: 3, harass: true, cap: 76, towers: 2, greed: 0.9 },
];
export const STYLES = ['balanced', 'rush', 'boom', 'tech'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const centroid = us => { let x = 0, z = 0; for (const u of us) { x += u.x; z += u.z; } return { x: x / (us.length || 1), z: z / (us.length || 1) }; };
const worth = u => u.def.value * (0.4 + 0.6 * u.hp / u.max) * (1 + 0.12 * u.rank);
const slots = us => us.map(u => u.slot);

export class Commander {
  constructor(sim, side, level = 1, style) {
    this.sim = sim; this.side = side; this.level = level; this.L = LEVELS[level];
    this.rand = rng(sim.seed * 31 + side * 7 + 1);
    this.style = style || STYLES[Math.floor(this.rand() * STYLES.length)];
    this.S = sim.sides[side];
    this.S.income = this.L.income; this.S.steward = 1;
    this.next = 0.5 + side * 0.3;
    this.mode = 'gather'; this.target = null; this.modeT = 0;
    this.known = new Map(); // enemy id -> {role, v, t, x, z}
    this.waves = 0; this.squads = new Map(); // unit id -> task
    this.lastScout = -60; this.lastHarass = 0; this.lastPower = 0;
    this.home = sim.map.homes[side]; this.enemyHome = sim.map.homes[1 - side];
    const d = dist(this.home, this.enemyHome);
    this.stage = sim.nav.nearest(this.home.x + (N / 2 - this.home.x) / (d / 2) * 13, this.home.z + (N / 2 - this.home.z) / (d / 2) * 13) || this.home;
    this.saving = 0;
  }
  cmd(c) { return this.sim.cmd(this.side, c); }

  update() {
    const sim = this.sim;
    if (sim.winner >= 0 || sim.t < this.next) return;
    this.next = sim.t + this.L.think * (0.85 + this.rand() * 0.3);
    const hq = sim.hq(this.side); if (!hq) return;
    this.hqE = hq;
    this.army = sim.units.filter(u => u.side === this.side && u.role !== WORKER);
    this.mine = sim.blds.filter(b => b.side === this.side);
    this.foes = [];
    for (const u of sim.units) if (u.side !== this.side && sim.canSee(this.side, u)) {
      this.foes.push(u);
      if (u.role !== WORKER) this.known.set(u.id, { role: u.role, v: worth(u), t: sim.t, x: u.x, z: u.z });
    }
    for (const [id, k] of this.known) {
      const e = sim.byId.get(id);
      // forget the dead we watched die, and stale sightings
      if ((!e && sim.visible(this.side, k.x, k.z)) || sim.t - k.t > 90 || (!e && sim.t - k.t > 20)) this.known.delete(id);
    }
    for (const id of this.squads.keys()) if (!sim.byId.has(id)) this.squads.delete(id);
    if (this.S.offer) this.pickDoctrine();
    this.economy();
    this.produce();
    this.tactics();
    if (this.rand() < this.L.powers) this.powers();
  }

  pickDoctrine() {
    const score = { [D.vanguard]: 6, [D.raiders]: this.style === 'rush' ? 7 : 4, [D.deadeye]: 7, [D.foundries]: this.style === 'tech' ? 10 : 6,
      [D.gilded]: this.style === 'boom' ? 10 : 7, [D.tidecaller]: 5 + this.level, [D.salvagers]: 5, [D.bastion]: 3, [D.veterans]: 7,
      [D.amphibian]: this.S.f === 1 ? 2 : 5, [D.dominion]: 5, [D.muster]: 8 };
    let bi = 0, bs = -1;
    this.S.offer.forEach((d, i) => { const s = score[d] + this.rand() * 3; if (s > bs) { bs = s; bi = i; } });
    this.cmd({ t: 'doctrine', i: bi });
  }

  build(type) {
    const p = findSite(this.sim, this.side, type);
    return !!p && !this.cmd({ t: 'build', b: type, x: p.x, z: p.z });
  }
  n(type, done) { return this.sim.count(this.side, type, done); }

  economy() {
    const sim = this.sim, S = this.S, L = this.L, t = sim.t;
    this.saving = 0;
    const pending = this.mine.filter(b => b.built < 1).length;
    const want = (type, reserve = true) => {
      const def = BUILDINGS[type];
      if (S.gold >= def.gold && S.aether >= def.aether) return this.build(type);
      if (reserve) this.saving = Math.max(this.saving, def.gold);
      return false;
    };
    if (!this.n(B_BARRACKS)) { want(B_BARRACKS); return; }
    if (pending >= 2) return;
    const rush = this.style === 'rush';
    if (this.n(B_WELL) < 1 && t > (rush ? 40 : 25)) { want(B_WELL, false); }
    // expansion
    const expandAt = L.expand * (this.style === 'boom' ? 0.7 : 1);
    const outs = this.n(B_OUTPOST);
    const served = sim.servedLodes(this.side);
    const low = served.reduce((a, l) => a + l.gold, 0) < 1500;
    if ((t > expandAt + outs * 150 || low || S.supply > S.cap - 6) && outs < 3 && !this.mine.some(b => b.type === B_OUTPOST && b.built < 1)) {
      const l = this.expansionSite();
      if (l) {
        if (S.gold >= BUILDINGS[B_OUTPOST].gold) {
          const p = sim.placement(this.side, B_OUTPOST, l.px, l.pz);
          if (!p.err) { this.cmd({ t: 'build', b: B_OUTPOST, x: l.px, z: l.pz }); this.release('expand'); return; }
          if (p.err.startsWith('Send')) this.sendSquad('expand', 1, l.px, l.pz);
        } else if (this.army.length >= 6 || low) this.saving = BUILDINGS[B_OUTPOST].gold;
      }
    } else this.release('expand');
    const techAt = this.style === 'tech' ? 70 : rush ? 120 : 100;
    if (!this.n(B_FOUNDRY) && t > techAt + (this.level === 0 ? 80 : 0) && this.n(B_BARRACKS, true)) {
      if (S.aether < 50) this.saveAether = true; else this.saveAether = false;
      if (want(B_FOUNDRY, this.army.length >= 7)) { this.saveAether = false; return; }
    }
    const nb = this.n(B_BARRACKS);
    if (nb < Math.min(L.barracks, 1 + outs + (t > (rush ? 100 : 150) ? 1 : 0)) && t > 50 && S.gold > 250) { if (want(B_BARRACKS, false)) return; }
    if (this.n(B_WELL) < Math.min(3, 1 + Math.floor(t / 150)) && S.gold > 180 && S.aether < 200) want(B_WELL, false);
    if (!S.res && t > [300, 200, 150, 130][this.level] - (this.style === 'tech' ? 30 : 0)) {
      const i = S.up[0] < S.up[1] ? 0 : S.up[1] < S.up[0] ? 1 : (this.rand() < 0.5 ? 0 : 1), c = UPGRADE_COST[S.up[i]];
      const full = S.supply >= Math.min(S.cap, L.cap) - 6;
      if (c && (S.gold > c.gold + 150 || full) && S.aether >= c.aether + (full ? 0 : 40)) {
        if (S.gold >= c.gold) this.cmd({ t: 'research', i }); else if (full) this.saving = Math.max(this.saving, c.gold);
      }
    }
    if (this.n(B_TOWER) < L.towers + (this.underAttack ? 1 : 0) * (this.level > 0 ? 1 : 0) && t > 120 && S.gold > 200) want(B_TOWER, false);
    if (S.gold > 900 && nb < L.barracks + 1) want(B_BARRACKS, false);
    if (S.gold > 900 && this.n(B_FOUNDRY) === 1 && t > 300 && this.level > 0) want(B_FOUNDRY, false);
  }
  expansionSite() {
    let best = null, bs = 1e9;
    for (const l of this.sim.lodes) {
      if (l.home || l.gold < 600) continue;
      if (this.sim.blds.some(b => Math.hypot(b.x - l.px, b.z - l.pz) < 5 && (b.side === this.side || this.S.ghosts.has(b.id)))) continue;
      const dh = dist(l, this.home), de = dist(l, this.enemyHome);
      if (de < dh && this.sim.t < 400) continue;
      if (this.foes.some(f => f.role && dist(f, l) < 10)) continue;
      if (dh < bs) { bs = dh; best = l; }
    }
    return best;
  }

  chooseRole(heavy) {
    const sim = this.sim, mine = [0, 0, 0, 0, 0, 0], foe = [0, 0, 0, 0, 0, 0];
    for (const u of this.army) mine[u.role]++;
    for (const b of this.mine) for (const r of b.queue) mine[r]++;
    for (const k of this.known.values()) foe[k.role]++;
    const total = mine.reduce((a, b) => a + b, 0);
    if (heavy) {
      const champs = mine[CHAMPION], sieges = mine[SIEGE];
      if (champs < 1 + Math.floor(total / 14) && (sim.t > 180 || this.style === 'tech')) return CHAMPION;
      if (sieges < 1 + total / 7) return SIEGE;
      return champs <= sieges / 2 ? CHAMPION : SIEGE;
    }
    const prior = { balanced: [0, 1, 0.8, 1], rush: [0, 1.05, 1.05, 0.95], boom: [0, 1.2, 0.6, 1.1], tech: [0, 1.3, 0.5, 1] }[this.style];
    const w = [0, prior[1], prior[2], prior[3]];
    const seen = foe.reduce((a, b) => a + b, 0);
    if (seen && this.level > 0) for (let r = 1; r <= 3; r++) {
      let s = 0;
      for (let e = 1; e <= 5; e++) s += foe[e] * (COUNTER[r][e] - COUNTER[e][r] + (e === CHAMPION && r === LANCER ? 0.8 : 0)) * (e >= SIEGE ? 2 : 1);
      w[r] *= Math.max(0.3, 1 + (s / seen) * (1 + this.level * 0.6));
    }
    const sum = w[1] + w[2] + w[3], have = mine[1] + mine[2] + mine[3] + 1;
    let best = 1, bs = -1e9;
    for (let r = 1; r <= 3; r++) { const s = w[r] / sum - mine[r] / have + this.rand() * 0.15; if (s > bs) { bs = s; best = r; } }
    return best;
  }
  produce() {
    const sim = this.sim, S = this.S;
    if (S.supply + sim.queued(this.side) >= this.L.cap) return;
    const reserve = this.underAttack ? 0 : this.saving;
    let hold = 0;
    for (const b of this.mine) {
      if (b.type !== B_FOUNDRY || b.built < 1 || b.queue.length) continue;
      const r = this.chooseRole(true), c = sim.unitCost(this.side, r);
      if (S.gold - reserve >= c.gold && S.aether >= c.aether) this.cmd({ t: 'train', r, id: b.id });
      else if (S.aether >= c.aether * 0.7 && !this.underAttack && this.army.length > 8) hold = c.gold;
    }
    for (const b of this.mine) {
      if (b.type !== B_BARRACKS || b.built < 1 || b.queue.length >= (S.gold > 600 ? 2 : 1)) continue;
      const r = this.chooseRole(false), c = sim.unitCost(this.side, r);
      if (S.gold - reserve - hold >= c.gold) this.cmd({ t: 'train', r, id: b.id });
    }
    if (!S.rally || this.rand() < 0.05) this.cmd({ t: 'rally', x: this.stage.x, z: this.stage.z });
  }

  release(task) { for (const [id, t] of this.squads) if (t.task === task) this.squads.delete(id); }
  busy(task) { for (const t of this.squads.values()) if (t.task === task) return true; return false; }
  sendSquad(task, n, x, z, prefer = STRIKER, attack = true) {
    if (this.busy(task)) return false;
    const free = this.army.filter(u => !this.squads.has(u.id) && u.role !== CHAMPION && u.role !== SIEGE && !(u.tgt && !u.tgt.b));
    if (free.length < n + 2 && task !== 'expand') return false;
    if (!free.length) return false;
    free.sort((a, b) => ((a.role === prefer ? 0 : 20) + Math.hypot(a.x - x, a.z - z)) - ((b.role === prefer ? 0 : 20) + Math.hypot(b.x - x, b.z - z)));
    const sq = free.slice(0, n);
    for (const u of sq) this.squads.set(u.id, { task, x, z, t: this.sim.t });
    this.cmd({ t: 'move', u: slots(sq), x, z, a: attack });
    return true;
  }

  estimate() {
    let v = 0; for (const k of this.known.values()) v += k.v;
    // prior for an unseen army grows with time
    const prior = Math.max(0, 350 + this.sim.t * 4 - this.S.stats.kills * 30);
    return Math.max(v, Math.min(prior, 2500) * 0.6);
  }

  tactics() {
    const sim = this.sim, L = this.L, t = sim.t;
    // expire squad tasks
    for (const [id, s] of this.squads) {
      const u = sim.byId.get(id);
      const age = t - s.t;
      if (age > (s.task === 'harass' ? 50 : 40) || (age > 4 && u.o.k === O_IDLE && s.task !== 'expand' && !(s.task === 'cap' && sim.spires.some(p => p.owner !== this.side && dist(p, u) < 6)))) this.squads.delete(id);
      else if (s.task === 'harass' && u.hp < u.max * 0.35) { this.squads.delete(id); this.cmd({ t: 'retreat', u: [u.slot] }); }
    }
    const foes = this.foes.filter(f => f.role !== WORKER);
    // defence
    let threat = null, tv = 0;
    for (const b of this.mine) {
      let v = 0; const near = foes.filter(f => dist(f, b) < 16);
      for (const f of near) v += worth(f);
      if (b.type === B_HQ) v *= 1.5;
      if (v > tv) { tv = v; threat = { b, near, c: centroid(near) }; }
    }
    this.underAttack = tv > 150;
    const main = this.army.filter(u => !this.squads.has(u.id));
    const myV = main.reduce((a, u) => a + worth(u), 0);

    if (threat && (threat.b.type === B_HQ || tv < myV * 1.3 || this.mode !== 'attack')) {
      const allIn = threat.b.type === B_HQ || this.mode !== 'attack' || dist(centroid(main), threat.c) < 35;
      if (allIn) {
        if (threat.b.type === B_HQ && tv > 300) this.squads.clear();
        let force = this.army.filter(u => !this.squads.has(u.id));
        if (tv < myV * 0.4 && this.mode === 'attack') force = [];
        else if (tv < 250 && this.mode !== 'defend') {
          force = force.filter(u => dist(u, threat.c) < 45).sort((a, b) => dist(a, threat.c) - dist(b, threat.c)).slice(0, Math.ceil(tv / 60) + 2);
        } else if (this.mode !== 'defend') { this.mode = 'defend'; this.modeT = t; }
        this.advance(force, threat.c.x, threat.c.z);
        if (this.mode === 'defend' || !force.length) { this.micro(foes); if (this.mode === 'defend') return; }
      }
    } else if (this.mode === 'defend' && t - this.modeT > 5) { this.mode = 'gather'; this.modeT = t; }

    // early caches and scouting
    if (t > 3 && t < 120) {
      const c = sim.loot.find(l => l.cache && dist(l, this.home) < dist(l, this.enemyHome) - 5);
      if (c && !this.busy('cache')) this.sendSquad('cache', 1, c.x, c.z);
    }
    if (this.level > 0 && t - this.lastScout > 75 && t > 15) {
      const a = (this.rand() - 0.5) * 1.2, ang = Math.atan2(this.home.z - this.enemyHome.z, this.home.x - this.enemyHome.x) + a;
      if (this.sendSquad('scout', 1, this.enemyHome.x + Math.cos(ang) * 12, this.enemyHome.z + Math.sin(ang) * 12, STRIKER, false)) this.lastScout = t;
    }
    // spires
    if (!this.busy('cap') && t > (this.level === 0 ? 60 : this.level === 1 ? Math.max(40, (this.lastCap || 0) + 35) : 20)) {
      const opts = sim.spires.filter(s => s.owner !== this.side).map(s => ({ s, d: dist(s, this.home) + (s.owner >= 0 ? 10 : 0) + this.rand() * 10 })).sort((a, b) => a.d - b.d);
      if (opts.length && !(this.level === 0 && sim.spires.some(s => s.owner === this.side))) if (this.sendSquad('cap', opts[0].s.owner >= 0 ? 3 : 2, opts[0].s.x + 1.5, opts[0].s.z + 1.5, GUARD)) this.lastCap = t;
    }
    // harassment
    if (L.harass && t - this.lastHarass > 70 && t > 120) {
      const strikers = this.army.filter(u => u.role === STRIKER && !this.squads.has(u.id));
      const tgt = [...this.S.ghosts.values()].find(g => g.type === B_OUTPOST);
      if (strikers.length >= 4 && tgt) { if (this.sendSquad('harass', 4, tgt.x, tgt.z)) this.lastHarass = t; }
      else this.lastHarass = t - 50;
    }

    let force = this.army.filter(u => !this.squads.has(u.id));
    if (this.party && this.mode === 'attack') force = force.filter(u => this.party.has(u.id));
    const val = force.reduce((a, u) => a + worth(u), 0);
    const c = centroid(force);
    const est = this.estimate();

    if (this.mode === 'gather' || this.mode === 'defend') {
      if (this.mode === 'defend') return;
      const first = L.firstAttack * (this.style === 'rush' ? 0.85 : this.style === 'boom' ? 1.2 : 1);
      const need = 1 * L.wave * (1 + Math.min(1.5, this.waves * 0.35));
      const maxed = this.S.supply >= Math.min(this.S.cap, L.cap) - 4;
      const desperate = sim.sides[1 - this.side].dom > 650;
      // Gentler commanders wait out the opening, rest between waves and send limited parties.
      const open = !L.party || desperate || (t > first && (!this.waves || t - this.modeT > L.rest));
      if (open && ((t > first && val > need && val > est * L.greed * (this.style === 'rush' ? 0.95 : 1)) || (maxed && val > 600) || (desperate && val > 500) || (t > first + 150 + this.waves * 60 && val > need * 0.7 && this.level < 2 && t - this.modeT > 60))) {
        this.mode = 'attack'; this.modeT = t; this.waves++;
        let party = force;
        if (L.party) { party = force.slice(0, L.party + (this.waves - 1) * 3); this.party = new Set(party.map(u => u.id)); }
        this.peak = party.reduce((a, u) => a + worth(u), 0);
        this.target = this.pickTarget(c, val > est * 1.6 || maxed);
        this.cmd({ t: 'move', u: slots(party), x: this.target.x, z: this.target.z, a: true });
      } else {
        // regroup stragglers
        const idle = force.filter(u => u.o.k === O_IDLE && !u.tgt && dist(u, this.stage) > 9);
        if (idle.length) this.cmd({ t: 'move', u: slots(idle), x: this.stage.x, z: this.stage.z, a: true });
      }
    } else if (this.mode === 'attack') {
      this.peak = Math.max(this.peak, val);
      const local = foes.filter(f => dist(f, c) < 18);
      let lv = local.reduce((a, f) => a + worth(f), 0);
      for (const b of sim.blds) if (b.side !== this.side && b.def.dmg && b.built >= 1 && dist(b, c) < 16) lv += b.type === B_HQ ? 450 : 250;
      const engaged = force.filter(u => dist(u, c) < 20).reduce((a, u) => a + worth(u), 0);
      const allIn = (!L.party && this.S.supply > this.S.cap - 6) || sim.sides[1 - this.side].dom > 800;
      if (!force.length || val < 200 || (L.party && val < this.peak * 0.3)) { this.mode = 'gather'; this.modeT = t; }
      else if (!allIn && this.level > 0 && ((lv > engaged * 1.5 && t - this.modeT > 8) || val < this.peak * 0.35)) {
        this.mode = 'fallback'; this.modeT = t;
        this.cmd({ t: 'retreat', u: slots(force) });
        return;
      } else {
        const tg = this.target;
        const done = tg.spire !== undefined ? sim.spires[tg.spire].owner === this.side : tg.id > 0 && !sim.byId.has(tg.id) && sim.visible(this.side, tg.x, tg.z);
        if (done) this.target = this.pickTarget(c, true);
        // late reinforcements join in groups
        const reinf = force.filter(u => dist(u, this.stage) < 12 && dist(u, c) > 25);
        const front = force.filter(u => !reinf.includes(u));
        this.advance(front.length ? front : force, this.target.x, this.target.z);
        if (front.length && reinf.length >= 5) this.cmd({ t: 'move', u: slots(reinf), x: c.x, z: c.z, a: true });
      }
    } else if (this.mode === 'fallback') {
      if (t - this.modeT > 12) { this.mode = 'gather'; this.modeT = t; }
    }
    this.micro(foes);
  }
  advance(force, x, z) {
    const go = force.filter(u => {
      if (u.o.k === O_RETREAT && u.haste > 0) return false;
      if (u.o.k === O_ATTACK) return false;
      if (u.tgt && u.tgt.hp > 0) return false;
      if (u.o.k === O_AMOVE && Math.hypot(u.o.x - x, u.o.z - z) < 8) return false;
      return Math.hypot(u.x - x, u.z - z) > 5;
    });
    if (go.length) this.cmd({ t: 'move', u: slots(go), x, z, a: true });
  }
  pickTarget(c, lethal) {
    const sim = this.sim;
    let best = null, bs = 1e9;
    for (const g of this.S.ghosts.values()) {
      if (g.type === B_HQ) continue;
      const s = dist(g, c) + (g.type === B_OUTPOST ? -10 : 0) + (g.type === B_TOWER ? 8 : 0);
      if (s < bs) { bs = s; best = { x: g.x, z: g.z, id: g.id }; }
    }
    if (!lethal || sim.sides[1 - this.side].dom > 600) for (const s of sim.spires) {
      if (s.owner === this.side) continue;
      const v = dist(s, c) - (s.owner >= 0 ? 15 : 0);
      if (v < bs) { bs = v; best = { x: s.x, z: s.z, spire: s.i }; }
    }
    if (best && !(lethal && this.rand() < 0.5 && sim.sides[1 - this.side].dom < 600)) return best;
    const ehq = [...this.S.ghosts.values()].find(g => g.type === B_HQ);
    return { x: this.enemyHome.x, z: this.enemyHome.z, id: ehq ? ehq.id : -1 };
  }

  micro(foes) {
    const sim = this.sim, m = this.L.micro;
    if (!m || !foes.length) {
      if (m) this.dodge();
      return;
    }
    for (const u of this.army) {
      if (this.rand() > m) continue;
      const e = u.tgt;
      if (!e || e.b || e.hp <= 0) continue;
      // pull wounded units out of the front
      if (u.hp < u.max * 0.25 && u.role !== CHAMPION && u.o.k !== O_RETREAT && m >= 0.8 && this.rand() < 0.3) {
        const near = this.army.filter(o => o !== u && dist(o, u) < 6).length;
        if (near >= 3) { this.cmd({ t: 'retreat', u: [u.slot] }); continue; }
      }
      // kite with ranged units while reloading
      if (u.role === LANCER && e.def.range < 2 && u.cd > 0.6 && dist(u, e) < 3.5 && m >= 0.8) {
        const d = dist(u, e) || 1;
        const x = u.x + (u.x - e.x) / d * 3, z = u.z + (u.z - e.z) / d * 3;
        if (sim.nav.free(x, z)) { this.cmd({ t: 'move', u: [u.slot], x, z }); this.cmd({ t: 'move', u: [u.slot], x: e.x, z: e.z, a: true, q: true }); }
        continue;
      }
      // retarget onto something we counter, or finish a weak one
      if (u.o.k !== O_ATTACK && (COUNTER[u.role][e.role] < 1 || u.role === STRIKER)) {
        let best = null, bs = 0;
        for (const f of foes) {
          const d = dist(u, f); if (d > sim.rangeOf(u) + 6) continue;
          const s = COUNTER[u.role][f.role] * (1.6 - f.hp / f.max) - d * 0.05;
          if (COUNTER[u.role][f.role] > 1.2 && s > bs) { bs = s; best = f; }
        }
        if (best && best !== e) this.cmd({ t: 'attack', u: [u.slot], id: best.id });
      }
    }
    this.dodge();
  }
  dodge() {
    for (const zn of this.sim.zones) {
      if (zn.side === this.side || zn.key !== 'lance' || zn.t > -0.3) continue;
      for (const u of this.army) {
        const d = dist(u, zn);
        if (d < zn.r + 0.5 && u.o.k !== O_MOVE && this.rand() < this.L.micro * 0.5) {
          const a = d > 0.1 ? Math.atan2(u.z - zn.z, u.x - zn.x) : this.rand() * 6;
          this.cmd({ t: 'move', u: [u.slot], x: zn.x + Math.cos(a) * (zn.r + 2.5), z: zn.z + Math.sin(a) * (zn.r + 2.5) });
        }
      }
    }
  }

  powers() {
    const sim = this.sim, S = this.S;
    if (sim.t - this.lastPower < 4) return;
    const ready = p => S.cds[p] <= 0 && S.aether >= sim.powerCost(this.side, p).aether + (this.saveAether ? 50 : 0);
    const foes = this.foes.filter(f => f.role !== WORKER);
    // flank with raised land when marching out
    if (this.mode === 'attack' && ready(P_RAISE) && sim.t - this.modeT < 6 && this.level > 0 && (sim.tide.high || this.rand() < 0.3)) {
      const c = centroid(this.army);
      if (this.army.length > 5 && !this.cmd({ t: 'power', p: P_RAISE, x: c.x, z: c.z, x2: this.target.x, z2: this.target.z })) { this.lastPower = sim.t; return; }
    }
    if (foes.length < 3) return;
    // densest enemy cluster
    let best = null, bv = 0;
    for (const f of foes) {
      let v = 0; for (const o of foes) if (dist(o, f) < 4.5) v += worth(o);
      if (v > bv) { bv = v; best = f; }
    }
    const friends = this.army.filter(u => dist(u, best) < 12);
    if (bv < 320 || (!friends.length && !this.underAttack)) return;
    const P = POWERS[S.f];
    const cast = (p, x, z, x2 = x, z2 = z) => { if (!this.cmd({ t: 'power', p, x, z, x2, z2 })) { this.lastPower = sim.t; return true; } return false; };
    if (ready(P_SIG)) {
      if (P[P_SIG].key === 'bloom') {
        const hurt = friends.filter(u => u.hp < u.max * 0.7);
        if (hurt.length >= 2 || bv > 500) { if (!hurt.length) hurt.push(...friends); if (hurt.length) { const c = centroid(hurt); if (cast(P_SIG, (c.x + best.x) / 2, (c.z + best.z) / 2)) return; } }
      } else if (bv > 400 && cast(P_SIG, best.x, best.z)) return;
    }
    const enemyRoad = sim.roads.find(r => r.side !== this.side && segDist(best.x, best.z, r.x, r.z, r.x2, r.z2) < 3);
    if (ready(P_STORM) && (bv > 450 || enemyRoad) && !sim.roads.some(r => r.side === this.side && segDist(best.x, best.z, r.x, r.z, r.x2, r.z2) < 6)) { if (cast(P_STORM, best.x, best.z)) return; }
    if (ready(P_WAVE) && friends.length) {
      const c = centroid(friends), d = dist(c, best) || 1;
      const dx = (best.x - c.x) / d, dz = (best.z - c.z) / d;
      const sx = best.x - dx * 5, sz = best.z - dz * 5;
      if (cast(P_WAVE, sim.visible(this.side, sx, sz) ? sx : best.x, sim.visible(this.side, sx, sz) ? sz : best.z, best.x + dx * 10, best.z + dz * 10)) return;
    }
  }
}
