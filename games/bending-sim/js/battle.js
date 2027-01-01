// One battle: benders, invaders, foundries and the temple, on top of the Sim.
// Runs unchanged in the browser and on the hub.
import { R, B, G, TECH, UNITS, UNIT_IDS } from './tuning.js';
import { W, H, M, DT, RX, RXI, idx } from './sim.js';
import { beginStroke, holdStroke, radius, affinity, costMul, SURGE, FROST, RAISE, CLEAVE, BLAZE, SMELT, GALE, VORTEX } from './bend.js';
import { buildMap } from './maps.js';
import { Nav } from './nav.js';
import { Rng, clamp, len, dsin, dcos, segDist } from './util.js';

export const CAUSES = ['drown', 'burn', 'lava', 'shatter', 'fling', 'crush', 'shock', 'scald', 'freeze', 'raw', 'mud'];
// Which family each reaction belongs to, for variety bonuses.
const MINOR = new Set(['erosion', 'bloom', 'thaw', 'mud', 'basalt']);
const WEAK = { flood: ['flood'], fire: ['fire', 'steam'], lava: ['lava'], shatter: ['shock', 'ice'], mud: ['mud', 'flood'] };

export class Battle {
  constructor(def, o = {}) {
    this.def = def; this.seed = o.seed ?? 1; this.mode = o.mode ?? 'campaign';
    this.sim = buildMap(def, this.seed);
    this.rng = new Rng(this.seed * 977 + 13);
    this.t = 0; this.tick = 0;
    this.assist = o.assist ?? 1; // >1 is gentler
    this.temple = { x: def.temple[0], y: def.temple[1], hp: def.hp, max: def.hp, hurt: 0 };
    if (this.assist !== 1) this.temple.hp = this.temple.max = Math.round(def.hp * this.assist);
    this.forges = this.mode === 'sandbox' ? [] : def.forges.map((f, i) => ({
      i, x: f.x, y: f.y, name: f.name, hint: f.hint, hp: f.hp * (o.forgeMul ?? 1), max: f.hp * (o.forgeMul ?? 1),
      plates: f.plates ?? def.plates ?? 3, plate: 0, ward: o.ward ?? def.ward ?? G.wardStartS, wardMax: Math.max(1, o.ward ?? def.ward ?? G.wardStartS), purge: 0, blocked: 0, resist: '', since: {},
      heat: 0, chillMark: 0, hotMark: 0, shockT: 0, dead: false, hurtBy: '', hurtT: 0, expo: {}, tally: {}, owner: -1, acc: 0, hurtK: 0,
    }));
    this.nav = new Nav(this.sim, this.temple.x, this.temple.y);
    this.navT = 0;
    this.units = []; this.uid = 0;
    this.players = new Map();
    this.events = [];
    this.queue = []; this.wave = 0; this.waveT = o.first ?? def.first ?? 10; this.spawnT = 0;
    this.over = null; this.overT = 0;
    this.score = 0; this.kills = 0; this.byCause = Object.fromEntries(CAUSES.map(c => [c, 0]));
    this.seen = new Set(); this.rxCount = new Array(RX.length).fill(0); this.lastRx = new Array(RX.length).fill(-99);
    this.combo = 0; this.comboT = 0; this.comboKinds = [];
    this.harmony = 0; this.ascend = 0; this.ascended = 0;
    this.limit = o.limit ?? 0;
    this.endless = this.mode === 'coop' || this.mode === 'endless';
    this.hd = [0, 0];
    this.allowed = o.allowed ?? null;
    this.stats = { strokes: 0, leaked: 0, links: 0 };
    this.cap = o.cap ?? G.maxUnits; this.waveMul = o.waveMul ?? 1; this.regenMul = def.regen ?? 1; this.links = new Map(); this.recent = [];
  }

  // ------------------------------------------------------------ players
  addPlayer(id, o = {}) {
    let p = this.players.get(id);
    if (p) return p;
    p = { id, chi: B.chiMax, idle: 9, s: null, x: this.temple.x, y: this.temple.y, tx: 0, ty: 0, held: false, endT: 0, score: 0, kills: 0, bot: !!o.bot, slot: o.slot ?? this.players.size, aff: 0, buf: null, rx: 0, spent: 0 };
    this.players.set(id, p);
    return p;
  }
  removePlayer(id) { const p = this.players.get(id); if (p) { this.release(id, true); this.players.delete(id); } }
  ev(e) { if (this.events.length < 400) this.events.push(e); }

  get power() { return this.ascend > 0 ? B.ascendPower : 1; }
  canAfford(p, tech) { return this.mode === 'sandbox' || this.ascend > 0 || p.chi >= TECH[tech].tap; }

  press(id, tech, x, y) {
    const p = this.players.get(id);
    if (!p || this.over || !TECH[tech]) return false;
    if (this.allowed && !this.allowed.includes(tech)) { this.ev({ k: 'refuse', o: id, why: 'locked' }); return false; }
    x = clamp(x, 1.5, W - 2.5); y = clamp(y, 1.5, H - 2.5);
    if (p.s) this.release(id, true);
    if (!this.canAfford(p, tech)) { p.buf = { tech, x, y, t: B.bufferS }; p.held = true; p.tx = x; p.ty = y; return false; }
    const grace = p.grace; p.grace = false;
    p.buf = null;
    p.aff = affinity(this.sim, tech, x, y);
    this.spend(p, TECH[tech].tap * costMul(p.aff));
    if (grace) p.chi = Math.max(p.chi, B.bufferGrace);
    p.s = beginStroke(this.sim, tech, x, y, id, this.power);
    p.held = true; p.endT = 0; p.x = p.tx = x; p.y = p.ty = y; p.ending = false;
    this.stats.strokes++;
    this.ev({ k: 'cast', o: id, tech, x, y, big: this.ascend > 0 });
    if (tech === RAISE && this.t - (p.lobT ?? -9) > G.lobGapS) {
      // Heaving up through lava sets off an eruption; Ascended, every pillar hurls stone.
      let molten = 0; this.sim.disc(x, y, 3, j => { if (this.sim.lava[j] > 0.05) molten++; });
      if (molten > 4) { p.lobT = this.t; this.volley(x, y, id, 1, 5, G.lobReachC); }
      else if (this.ascend > 0) { p.lobT = this.t; this.volley(x, y, id, 0, 3, G.lobReachC); }
    }
    return true;
  }
  move(id, x, y) { const p = this.players.get(id); if (p) { p.tx = clamp(x, 1.5, W - 2.5); p.ty = clamp(y, 1.5, H - 2.5); if (!p.s) { p.x = p.tx; p.y = p.ty; } } }
  release(id, now = false) {
    const p = this.players.get(id); if (!p) return;
    p.held = false;
    if (p.buf && !now) { p.buf.up = true; }
    if (now) p.buf = null;
    if (!p.s) return;
    if (!now && (p.s.age < B.minStrokeS || len(p.tx - p.s.x, p.ty - p.s.y) > 1)) { p.ending = true; return; }
    this.endStroke(p);
  }
  endStroke(p) {
    if (!p.s) return;
    this.ev({ k: 'end', o: p.id, tech: p.s.tech, x: p.s.x, y: p.s.y });
    p.s = null; p.ending = false; p.idle = 0;
  }
  spend(p, c) {
    if (this.mode === 'sandbox' || this.ascend > 0) return true;
    p.chi -= c; p.spent += c; p.idle = 0;
    if (p.chi <= 0) { p.chi = 0; return false; }
    return true;
  }
  gain(o, chi, score = 0) {
    const p = this.players.get(o);
    this.score += score;
    if (p) { p.chi = Math.min(B.chiMax, p.chi + chi); p.score += score; }
    else if (chi > 0) for (const q of this.players.values()) q.chi = Math.min(B.chiMax, q.chi + chi / this.players.size);
  }
  tryAscend(id) {
    if (this.harmony < B.harmonyMax || this.ascend > 0 || this.over) return false;
    this.harmony = 0; this.ascend = B.ascendS; this.ascended++;
    for (const p of this.players.values()) { p.chi = B.chiMax; if (p.s) p.s.power = B.ascendPower; }
    this.ev({ k: 'ascend', o: id });
    return true;
  }

  // ------------------------------------------------------------ main step
  step() {
    this.tick++; this.t += DT;
    const sim = this.sim;
    if (this.ascend > 0) { this.ascend -= DT; if (this.ascend <= 0) { this.ascend = 0; this.ev({ k: 'descend' }); for (const p of this.players.values()) if (p.s) p.s.power = 1; } }
    for (const p of this.players.values()) this.stepPlayer(p);
    if (this.players.size > 1 && this.tick % 4 === 0) this.stepLinks();
    sim.step();
    for (const e of sim.events) this.onSim(e);
    sim.events.length = 0;
    for (const im of sim.impacts) this.impact(im);
    sim.impacts.length = 0;

    this.navT -= DT;
    if (this.navT <= 0 && this.units.length + this.queue.length > 0 || this.navT < -3) { this.nav.build(); this.navT = G.navEveryS; }
    if (!this.over) this.stepWaves();
    this.stepUnits();
    if (this.tick % 4 === 0) for (const f of this.forges) if (!f.dead) this.stepForge(f, DT * 4);
    if (this.comboT > 0) { this.comboT -= DT; if (this.comboT <= 0) { this.combo = 0; this.comboKinds.length = 0; } }
    this.temple.hurt = Math.max(0, this.temple.hurt - DT);
    if (this.over) this.overT += DT;
    else if (this.mode !== 'sandbox') {
      if (this.temple.hp <= 0) this.finish(false, 'fallen');
      else if (this.forges.length && this.forges.every(f => f.dead)) this.finish(true, 'razed');
      else if (this.limit && this.t >= this.limit) this.finish(true, 'dawn');
    }
  }
  finish(won, why) {
    this.over = { won, why, t: this.t };
    for (const p of this.players.values()) this.release(p.id, true);
    if (won) {
      const hpK = this.temple.hp / this.temple.max;
      this.over.bonusHp = Math.round(hpK * 1000);
      this.over.bonusTime = why === 'razed' ? Math.max(0, Math.round((this.def.par * 1.5 - this.t) * 10)) : 0;
      this.score += this.over.bonusHp + this.over.bonusTime;
      for (const u of this.units) { u.rout = true; }
      this.queue.length = 0;
    }
    this.over.stars = this.stars();
    this.over.score = this.score;
    this.ev({ k: 'over', won, why });
  }
  goalProgress() {
    const g = this.def.goal; if (!g) return 0;
    if (g.kind === 'react') return this.seen.size;
    if (g.kind === 'burn') return this.byCause.burn + this.byCause.lava;
    return this.byCause[g.kind] || 0;
  }
  stars() {
    if (!this.over?.won) return 0;
    let s = 1;
    if (this.temple.hp >= this.temple.max * 0.6) s++;
    if (this.def.goal && this.goalProgress() >= this.def.goal.n) s++;
    return s;
  }

  stepPlayer(p) {
    if (p.buf) {
      p.buf.t -= DT;
      if (this.canAfford(p, p.buf.tech)) { const b = p.buf; p.buf = null; p.grace = true; const tx = p.tx, ty = p.ty; this.press(p.id, b.tech, b.x, b.y); this.move(p.id, tx, ty); if (b.up) this.release(p.id); }
      else if (p.buf.t <= 0) { p.buf = null; p.held = false; this.ev({ k: 'refuse', o: p.id, why: 'chi' }); }
    }
    if (p.s) {
      const s = p.s, ax = s.x, ay = s.y;
      if (this.tick % 5 === 0) p.aff = affinity(this.sim, s.tech, s.x, s.y);
      const ok = this.spend(p, TECH[s.tech].cost * costMul(p.aff) * DT * (p.bot ? 0.8 : 1));
      holdStroke(this.sim, s, p.tx, p.ty, DT);
      // Smelt held over one spot builds pressure until it erupts.
      if (s.tech === SMELT) {
        s.still = len(s.x - ax, s.y - ay) < 0.25 ? (s.still || 0) + DT : Math.max(0, (s.still || 0) - DT * 2);
        if (s.still > G.eruptHoldS && this.sim.lava[idx(s.x, s.y)] > 0.1) { s.still -= G.eruptGapS; this.volley(s.x, s.y, p.id, 1, 2, G.lobReachC * 0.8); }
      } else if (s.tech === FROST && s.power > 1 && (s.still = (s.still || 0) + DT) > G.lobGapS) { s.still = 0; this.volley(s.x, s.y, p.id, 2, 1, G.lobReachC); }
      if (s.extra > 0) this.spend(p, Math.min(p.chi, TECH[s.tech].cost * costMul(p.aff) * s.extra * (p.bot ? 0.8 : 1)));
      p.x = s.x; p.y = s.y;
      this.touch(s, ax, ay);
      if (!ok) { this.ev({ k: 'empty', o: p.id }); p.held = false; this.endStroke(p); }
      else if (p.ending) { p.endT += DT; if ((s.age >= B.minStrokeS && len(p.tx - s.x, p.ty - s.y) <= 1) || p.endT > 0.6) { p.endT = 0; this.endStroke(p); } }
    } else {
      p.idle += DT;
      if (p.idle > B.chiDelayS) p.chi = Math.min(B.chiMax, p.chi + B.chiPerS * DT * (this.assist > 1 ? 1.3 : 1) * (this.regenMul || 1));
    }
  }

  // Direct contact between a stroke and bodies.
  touch(s, ax, ay) {
    const r = radius(s) + 0.6, pw = s.power, o = s.o;
    for (const u of this.units) {
      if (u.dead) continue;
      const d = segDist(u.x, u.y, ax, ay, s.x, s.y);
      if (d > r + u.d.r) continue;
      const f = clamp(1.2 - d / (r + u.d.r), 0.2, 1) * pw, U = u.d;
      if (U.flies && s.tech !== GALE && s.tech !== VORTEX && s.tech !== FROST && s.tech !== BLAZE) continue;
      switch (s.tech) {
        case SURGE:
          u.wet = G.wetS; u.burn = 0;
          // Water drawn from a real source lands as a breaking wave.
          if (s.src) {
            const k = 70 * f * DT / Math.sqrt(U.mass);
            u.kx += s.dx * k; u.ky += s.dy * k; u.swept = 0.6;
            s.hit ||= new Set();
            if (!s.hit.has(u.id) && (s.dx || s.dy)) { s.hit.add(u.id); this.hurt(u, G.waveHit * pw * (U.mass > 5 ? 2 : 1), 'drown', o); }
            this.hurt(u, G.waveDps * f * DT, 'drown', o);
          } else {
            u.kx += s.dx * 50 * f * DT / U.mass; u.ky += s.dy * 50 * f * DT / U.mass;
            this.hurt(u, G.surgeDps * f * DT, 'drown', o, true);
          }
          break;
        case FROST:
          this.chill(u, G.frostChill * f * DT * (u.wet > 0 ? 2.5 : 1) * (U.mass > 5 ? 0.35 : 1), o); u.burn = 0; break;
        case BLAZE:
          if (u.frozen > 0) { this.shatterUnit(u, 30 * pw, o); break; }
          if (!U.fireRes || U.fireRes < 1) { this.hurt(u, G.blazeDps * f * DT * (1 - (U.fireRes || 0)), 'burn', o, true); if (u.wet <= 0) u.burn = Math.max(u.burn, 2.5); else u.wet -= DT * 4; u.by = o; }
          break;
        case SMELT:
          if (u.frozen > 0) { this.shatterUnit(u, 60 * pw, o); break; }
          this.hurt(u, G.smeltDps * f * DT * (1 - (U.fireRes || 0) * 0.6), 'lava', o, true); u.burn = 3; break;
        case GALE: {
          let gx = s.dx, gy = s.dy;
          if (gx === 0 && gy === 0) { const l = len(u.x - s.x, u.y - s.y) || 1; gx = (u.x - s.x) / l; gy = (u.y - s.y) / l; }
          const k = (U.flies ? 60 : 34) * f * DT / U.mass;
          u.kx += gx * k; u.ky += gy * k; u.blown = 2.5; u.by = o; if (U.mass < 5) u.flung = true;
          if (U.flies) this.hurt(u, 14 * f * DT, 'fling', o);
          break;
        }
        case CLEAVE: u.slow = Math.max(u.slow, 0.5); break;
      }
    }
    for (const fg of this.forges) {
      if (fg.dead) continue;
      const d = segDist(fg.x, fg.y, ax, ay, s.x, s.y);
      if (d > r + G.forgeR) continue;
      fg.owner = o;
      let dmg = G.fDirect * DT * pw;
      if (s.tech === FROST) this.forgeHeat(fg, -0.75 * DT * pw, o);
      else if (s.tech === BLAZE) this.forgeHeat(fg, 0.6 * DT * pw, o);
      else if (s.tech === SMELT) { this.forgeHeat(fg, 1.0 * DT * pw, o); dmg *= 3; }
      else if (s.tech === SURGE) { fg.heat -= fg.heat > 0 ? 0.3 * DT : 0; }
      else if (s.tech === GALE || s.tech === VORTEX) dmg *= 0.3;
      this.hurtForge(fg, dmg, 'raw', o);
    }
  }
  forgeHeat(f, dh, o) {
    if (f.ward > 0) return;
    // Swinging back across the middle is quick: that is the whole trick.
    if ((dh > 0 && f.chillMark > 0) || (dh < 0 && f.hotMark > 0)) dh *= 2.6;
    f.heat = clamp(f.heat + dh, -1, 1);
    if (f.heat < -0.6) { if (f.hotMark > 0) this.forgeShock(f, o); else { if (f.chillMark <= 0) this.ev({ k: 'primed', i: f.i, x: f.x, y: f.y, cold: true }); f.chillMark = 10; } }
    if (f.heat > 0.6) { if (f.chillMark > 0) this.forgeShock(f, o); else { if (f.hotMark <= 0) this.ev({ k: 'primed', i: f.i, x: f.x, y: f.y, cold: false }); f.hotMark = 10; } }
  }
  forgeShock(f, o) {
    f.chillMark = f.hotMark = 0; f.heat = 0;
    if (f.shockT > 0) return;
    f.shockT = G.forgeShockGapS;
    this.hurtForge(f, G.fShock, 'shock', o);
    this.ev({ k: 'fshock', x: f.x, y: f.y, i: f.i });
    this.reaction(RXI.shatter, f.x, f.y, o, true);
  }
  hurtForge(f, dmg, kind, o) {
    if (f.dead || dmg <= 0 || this.over) return;
    if (f.ward > 0) { f.blocked = 0.4; return; }
    const weak = WEAK[f.hint]?.includes(kind);
    if (weak) dmg *= G.weakMul;
    if (kind === f.resist) dmg *= G.resistMul;
    if (this.assist > 1) dmg *= 1.25;
    // No single instant can strip more than the plate in front of it.
    const floor_ = f.plate < f.plates - 1 ? f.max * (1 - (f.plate + 1) / f.plates) : 0;
    dmg = Math.min(dmg, f.hp - floor_);
    f.hp -= dmg;
    f.since[kind] = (f.since[kind] || 0) + dmg;
    if (kind !== 'raw') { f.tally[kind] = (f.tally[kind] || 0) + dmg; if (kind === f.hurtBy || f.hurtT <= 0 || dmg >= (f.hurtK || 0)) { f.hurtBy = kind; f.hurtK = dmg; } f.hurtT = 1; }
    f.acc += dmg;
    if (f.acc >= 10) { const pts = Math.floor(f.acc / 10); f.acc -= pts * 10; this.gain(o, kind === 'raw' ? 0 : pts * 0.12, pts); }
    if (floor_ > 0 && f.hp <= floor_ + 0.001) { this.breakPlate(f, o); return; }
    if (f.hp <= 0.001) {
      f.hp = 0; f.dead = true;
      this.gain(o, 50, 1000);
      this.addHarmony(25);
      this.queue = this.queue.filter(q => q.f !== f.i);
      this.ev({ k: 'razed', i: f.i, x: f.x, y: f.y, kind, o });
      // the blast flattens its escort
      for (const u of this.units) if (!u.dead && len(u.x - f.x, u.y - f.y) < 12) { this.launch(u, (u.x - f.x) * 1.5, (u.y - f.y) * 1.5, 12); this.hurt(u, 80, 'crush', o); }
    }
  }

  // A broken plate: the foundry throws up its ward, purges its surroundings,
  // hardens against whatever hurt it most and sends out a reprisal.
  breakPlate(f, o) {
    f.plate++;
    let worst = '', top = 0;
    for (const k in f.since) if (k !== 'raw' && f.since[k] > top) { top = f.since[k]; worst = k; }
    f.resist = worst; f.since = {};
    f.ward = f.wardMax = this.def.retemper ?? G.retemperS;
    f.heat = f.chillMark = f.hotMark = 0; f.purge = 1;
    this.gain(o, 30, 400); this.addHarmony(10);
    this.ev({ k: 'plate', i: f.i, x: f.x, y: f.y, kind: worst, left: f.plates - f.plate, o });
    this.waveT = Math.max(this.waveT, 14);
    const list = this.waveSpec(Math.max(0, this.wave - 1));
    // Reprisals are shared out when several foundries stand.
    const n = Math.ceil(list.length * G.reprisal / Math.sqrt(this.forges.length));
    for (let q = 0; q < n; q++) this.queue.push({ k: list[(q * 7 + f.plate) % list.length] === 'golem' ? 'shield' : list[(q * 7 + f.plate) % list.length], f: f.i });
    for (const u of this.units) if (!u.dead && len(u.x - f.x, u.y - f.y) < 10) this.launch(u, (u.x - f.x), (u.y - f.y), 8);
  }
  // Engineers of the foundry pump, quench and shovel while the ward holds.
  purge(f, dt) {
    const s = this.sim;
    s.disc(f.x, f.y, G.forgeR + 7, (j, q) => {
      const k = Math.min(1, dt * 1.5 * (0.4 + q));
      if (s.w[j] > 0 && s.rest[j] === 0) s.w[j] = Math.max(0, s.w[j] - s.w[j] * k - 0.02);
      if (s.lava[j] > 0 && !s.vent[j]) { const c = Math.min(s.lava[j], s.lava[j] * k + 0.01); s.lava[j] -= c; s.h[j] += c; if (s.lava[j] < 0.01) { s.h[j] += s.lava[j]; s.lava[j] = 0; s.t[j] = 100; if (!s.lock[j]) s.mat[j] = M.BASALT; } }
      if (s.fire[j] > 0) { s.fire[j] = 0; s.t[j] = 60; }
      if (s.lava[j] <= 0) s.t[j] += (s.amb(j) - s.t[j]) * k;
      if (s.moist[j] > 0.4 && s.rest[j] === 0) s.moist[j] -= (s.moist[j] - 0.4) * k;
      if (s.ice[j] > 0 && s.amb(j) > 0) s.ice[j] -= s.ice[j] * k;
    });
    const a = s.ai(idx(f.x, f.y)); s.steam[a] *= 0.7;
  }

  stepForge(f, dt) {
    const s = this.sim;
    if (f.blocked > 0) f.blocked -= dt;
    if (f.ward > 0) {
      f.ward -= dt;
      if (f.purge) this.purge(f, dt);
      f.hurtT -= dt; if (f.hurtT <= 0) f.hurtBy = '';
      if (f.ward <= 0) { f.ward = 0; f.purge = 0; this.ev({ k: 'unward', i: f.i, x: f.x, y: f.y }); }
      return;
    }
    let n = 0, flood = 0, cur = 0, lava = 0, fire = 0, mud = 0, ice = 0, own = -1, cold = 0;
    s.disc(f.x, f.y, G.forgeR + 4.5, (j, q, dx, dy) => {
      n++;
      const d = s.w[j];
      if (d > 0.6) { flood += Math.min(1.5, (d - 0.5) / 1.3); cur += Math.max(0, Math.abs(s.vx[j]) + Math.abs(s.vy[j]) - 3); }
      if (s.lava[j] > 0.03) lava += Math.min(2.5, 0.3 + s.lava[j] * 2.2);
      if (s.fire[j] > 0) fire++;
      if (s.moist[j] > R.mudAt && (s.mat[j] === M.SOIL || s.mat[j] === M.ASH) && d < 1) mud++;
      if (s.ice[j] > 0.1 || s.t[j] < -15) { ice += s.t[j] < -15 ? 1 : 0.3; if (s.t[j] < -15) cold++; }
      if (s.own[j] >= 0 && (d > 0.5 || s.lava[j] > 0 || s.fire[j] > 0)) own = s.own[j];
    });
    // fire counts over a wider ring: smoke and radiant heat
    let wide = 0, wn = 0;
    if (s.stats.burning > 0) s.disc(f.x, f.y, 13, j => { wn++; if (s.fire[j] > 0) wide++; });
    const a = s.ai(idx(f.x, f.y));
    const o = own >= 0 ? own : f.owner;
    const E = f.expo;
    E.flood = clamp(flood / n * 2 - 0.1, 0, 1.3);
    E.lava = clamp(lava / n * 3.5, 0, 1.2);
    E.fire = clamp(fire / n * 3 + (wn ? wide / wn * 4 : 0), 0, 1.2);
    E.mud = clamp((mud / n - 0.1) * 2.6, 0, 1);
    E.steam = clamp((s.steam[a] - 0.4) / 3, 0, 1);
    E.ice = clamp(ice / n * 1.5 - 0.3, 0, 1);
    for (const v of s.vortices) if (v.kind && len(v.x - f.x, v.y - f.y) < 9) {
      const k = [null, 'fire', 'flood', 'quake', 'steam', 'ice'][v.kind];
      this.hurtForge(f, 30 * dt, k, v.o);
      if (v.kind === 1) this.forgeHeat(f, 0.4 * dt, v.o); if (v.kind === 5) this.forgeHeat(f, -0.4 * dt, v.o);
    }
    this.hurtForge(f, E.flood * G.fFlood * dt + Math.min(60, cur / n * G.fCurrent * 3) * dt, 'flood', o);
    this.hurtForge(f, E.lava * G.fLava * dt, 'lava', o);
    this.hurtForge(f, E.fire * G.fFire * dt, 'fire', o);
    this.hurtForge(f, E.mud * G.fMud * dt, 'mud', o);
    this.hurtForge(f, E.steam * G.fSteam * dt, 'steam', o);
    this.hurtForge(f, E.ice * G.fIce * dt, 'ice', o);
    if (E.lava > 0.1 || E.fire > 0.3) this.forgeHeat(f, (E.lava + E.fire * 0.4) * 0.5 * dt, o);
    if (cold / n > 0.15) this.forgeHeat(f, -0.5 * dt, o);
    if (E.flood > 0.5 && f.hotMark > 0 && f.heat > 0.3 && cur / n > 1) { f.heat = -1; this.forgeHeat(f, -0.1, o); }
    f.heat -= f.heat * 0.08 * dt;
    f.chillMark -= dt; f.hotMark -= dt; f.shockT -= dt; f.hurtT -= dt;
    f.hurtK = (f.hurtK || 0) * 0.8;
    if (f.hurtT <= 0) f.hurtBy = '';
  }

  // Hurl bodies of stone, magma or ice, seeking invaders first.
  volley(x, y, o, kind, n, reach) {
    const marks = [];
    for (const u of this.units) if (!u.dead && !u.d.flies && !u.rout && len(u.x - x, u.y - y) < reach && len(u.x - x, u.y - y) > 3) marks.push([u.x + u.fx * 2, u.y + u.fy * 2]);
    for (let i = 0; i < n; i++) {
      let tx, ty;
      if (marks.length) [tx, ty] = marks.splice(this.rng.int(marks.length), 1)[0];
      else { const a = this.rng.next() * 6.283, d = this.rng.range(5, reach * 0.7); tx = x + dcos(a) * d; ty = y + dsin(a) * d; }
      tx = clamp(tx, 2, W - 3); ty = clamp(ty, 2, H - 3);
      this.sim.throwRock(x, y, tx, ty, 1, o, kind);
      this.ev({ k: 'lob', x, y, x2: tx, y2: ty, kind });
    }
  }

  impact(im) {
    const { x, y, r, dmg, kind, o } = im;
    for (const u of this.units) {
      if (u.dead) continue;
      const dx = u.x - x, dy = u.y - y, d = len(dx, dy);
      if (kind === 'bolt' && u.wet > 0 && d < 14) { this.hurt(u, dmg, 'shock', o); this.ev({ k: 'zap', x, y, x2: u.x, y2: u.y }); continue; }
      if (d > r + u.d.r) continue;
      if (u.d.flies && kind !== 'bolt' && kind !== 'gust') continue;
      const f = 1 - 0.5 * clamp(d / r, 0, 1), nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0, m = u.d.mass;
      switch (kind) {
        case 'heave':
          if (u.frozen > 0) { this.shatterUnit(u, dmg * 2, o); break; }
          this.launch(u, nx * 5 / m, ny * 5 / m, 15 / Math.sqrt(m)); this.hurt(u, dmg * f, 'crush', o, true); break;
        case 'quake':
          if (u.frozen > 0) { this.shatterUnit(u, dmg * 2, o); break; }
          u.stun = Math.max(u.stun, 1.2 / Math.sqrt(m)); this.hurt(u, dmg * f, 'crush', o, true); break;
        case 'splash': u.wet = G.wetS; u.burn = 0; u.kx += nx * 6 / m; u.ky += ny * 6 / m; this.hurt(u, dmg, 'drown', o, true); break;
        case 'gust': u.kx += nx * 9 / m; u.ky += ny * 9 / m; u.blown = 2; u.by = o; break;
        case 'bolt': this.hurt(u, dmg * f * (u.d.armor ? 2 : 1), 'shock', o); u.stun = 0.6; break;
        case 'shard':
          if (u.frozen > 0) this.shatterUnit(u, dmg, o); else { this.chill(u, 1.2 * (m > 5 ? 0.5 : 1), o); this.hurt(u, dmg * 0.5 * f, 'freeze', o); } break;
        default:
          if (u.frozen > 0) { this.shatterUnit(u, dmg, o); break; }
          this.launch(u, nx * 6 / m, ny * 6 / m, 8 / Math.sqrt(m));
          this.hurt(u, dmg * f, kind === 'magma' ? 'lava' : 'crush', o);
      }
    }
    for (const fg of this.forges) {
      if (fg.dead || len(fg.x - x, fg.y - y) > r + G.forgeR) continue;
      if (kind === 'heave' || kind === 'quake') this.hurtForge(fg, G.fQuake, 'quake', o);
      else if (kind === 'bolt') this.hurtForge(fg, 50, 'storm', o);
      else if (kind === 'rock' || kind === 'magma') this.hurtForge(fg, dmg * G.fImpact, kind === 'magma' ? 'lava' : 'quake', o);
      else if (kind === 'shard') this.forgeHeat(fg, -0.25, o);
    }
  }

  // Two benders working different elements on the same ground resonate.
  stepLinks() {
    this.recent = this.recent.filter(r => this.t - r.t < G.linkWindowS);
    for (const p of this.players.values()) if (p.s) {
      const el = TECH[p.s.tech].el, last = this.recent.find(r => r.o === p.id);
      if (last) { last.x = p.s.x; last.y = p.s.y; last.t = this.t; last.el = el; } else this.recent.push({ o: p.id, x: p.s.x, y: p.s.y, t: this.t, el });
    }
    for (let i = 0; i < this.recent.length; i++) for (let j = i + 1; j < this.recent.length; j++) {
      const a = this.recent[i], c = this.recent[j];
      if (a.el === c.el || len(a.x - c.x, a.y - c.y) > G.linkR) continue;
      const key = Math.min(a.o, c.o) * 16 + Math.max(a.o, c.o);
      if (this.t - (this.links.get(key) ?? -99) < G.linkGapS) continue;
      this.links.set(key, this.t);
      const x = (a.x + c.x) / 2, y = (a.y + c.y) / 2;
      this.stats.links++;
      for (const u of this.units) {
        const dx = u.x - x, dy = u.y - y, d = len(dx, dy);
        if (u.dead || d > G.linkR) continue;
        if (u.frozen > 0) this.shatterUnit(u, 30, a.o); else { this.launch(u, dx / (d || 1) * 8, dy / (d || 1) * 8, 12 / Math.sqrt(u.d.mass)); this.hurt(u, G.linkDmg, 'crush', a.o); }
      }
      for (const f of this.forges) if (!f.dead && len(f.x - x, f.y - y) < G.linkR + 2) this.hurtForge(f, G.linkDmg * 2, 'quake', a.o);
      this.gain(a.o, 10, 50); this.gain(c.o, 10, 50); this.addHarmony(6);
      this.ev({ k: 'link', x, y, o: a.o, o2: c.o, e1: a.el, e2: c.el });
      const has = e => a.el === e || c.el === e;
      this.volley(x, y, a.o, has(2) ? 1 : has(1) ? 0 : 2, 4, G.lobReachC);
    }
  }

  // ------------------------------------------------------------ reactions
  onSim(e) {
    if (e.k === 'rx') this.reaction(e.r, e.x, e.y, e.o, false);
    else this.ev(e);
  }
  addHarmony(v) {
    if (this.ascend > 0) return;
    const was = this.harmony;
    this.harmony = Math.min(B.harmonyMax, this.harmony + v / (1 + this.ascended * 0.6));
    if (was < B.harmonyMax && this.harmony >= B.harmonyMax) this.ev({ k: 'ready' });
  }
  reaction(r, x, y, o, forced) {
    // The world settling in the first seconds is nobody's doing.
    if (this.t < 1.5 && !forced) return;
    const name = RX[r], minor = MINOR.has(name);
    const fresh = !this.seen.has(r), recent = this.t - this.lastRx[r] < 8;
    if (recent && !forced && this.t - this.lastRx[r] < 2.5) return;
    this.lastRx[r] = this.t; this.rxCount[r]++; this.seen.add(r);
    let pts = minor ? 5 : 20;
    if (!minor) {
      if (!this.comboKinds.includes(r)) { this.combo = Math.min(B.comboMax, this.combo + 1); this.comboKinds.push(r); if (this.comboKinds.length > 6) this.comboKinds.shift(); }
      this.comboT = B.comboWindowS * 1.5;
      pts = Math.round(pts * (1 + 0.5 * (Math.min(5, this.combo) - 1)));
      this.addHarmony(G.harmonyPerRx * (recent ? G.harmonyRepeat : 1) * (1 + 0.25 * (this.combo - 1)));
    }
    if (fresh) pts += 50;
    this.gain(o, minor ? 0.5 : G.chiPerRx * (recent ? 0.4 : 1), pts);
    const p = this.players.get(o); if (p) p.rx++;
    this.ev({ k: 'rx', r, x, y, o, fresh, pts, combo: this.combo, minor });
  }

  // ------------------------------------------------------------ waves
  waveSpec(n) {
    const W_ = this.def.waves; if (!W_) return [];
    const spec = W_[Math.min(n, W_.length - 1)], out = [];
    const grow = n >= W_.length ? Math.min(this.endless ? 3 : 1.6, 1 + (n - W_.length + 1) * (this.endless ? 0.15 : 0.08)) : 1;
    const mul = grow * (this.waveMul || 1) * (this.assist > 1 ? 0.8 : 1);
    for (let i = 0; i < spec.length; i += 2) {
      const c = spec[i] === 'golem' ? Math.min(4, Math.round(spec[i + 1] * Math.min(grow, 1 + (n - W_.length) * 0.1 + 0.5))) : Math.round(spec[i + 1] * mul);
      for (let k = 0; k < Math.max(1, c); k++) out.push(spec[i]);
    }
    return out;
  }
  stepWaves() {
    if (this.mode === 'sandbox' || this.hold) return;
    this.waveT -= DT;
    // A cleared field calls the next wave sooner.
    if (!this.units.length && !this.queue.length && this.wave > 0 && this.waveT > 6) this.waveT = 6;
    if (this.waveT <= 0) this.callWave();
    this.spawnT -= DT;
    if (this.queue.length && this.spawnT <= 0 && this.units.length < this.cap) {
      const q = this.queue.shift(), f = this.forges[q.f];
      this.spawnT = G.spawnGapS / Math.max(1, this.waveMul) / Math.sqrt(Math.max(1, this.forges.filter(f => !f.dead).length)) * (q.k === 'runner' ? 0.6 : 1);
      if (f && !f.dead) {
        const dx = this.temple.x - f.x, dy = this.temple.y - f.y, l = len(dx, dy) || 1;
        this.spawn(q.k, f.x + dx / l * 4.5 + this.rng.range(-1.5, 1.5), f.y + dy / l * 4.5 + this.rng.range(-1.5, 1.5));
      }
    }
  }
  // With many fronts, each wave marches from two of them in rotation.
  fronts(n = this.wave) {
    const alive = this.forges.filter(f => !f.dead);
    return alive.length > 2 ? [alive[(n * 2 + (n >> 1)) % alive.length], alive[(n * 2 + (n >> 1) + 1) % alive.length]] : alive;
  }
  callWave() {
    const alive = this.fronts(); if (!alive.length) return;
    const list = this.waveSpec(this.wave);
    // interleave so mixed waves arrive mixed
    const keyed = list.map((k, i) => [k, this.rng.next() + (k === 'golem' ? 0.5 : 0)]).sort((a, b) => a[1] - b[1]);
    keyed.forEach(([k], i) => this.queue.push({ k, f: alive[(i + this.wave) % alive.length].i }));
    this.wave++;
    this.waveT = Math.max(14, (this.def.gap || 25) - (this.endless ? this.wave * 0.5 : 0));
    this.ev({ k: 'wave', n: this.wave, kinds: [...new Set(list)], from: alive.map(f => f.i) });
  }
  spawn(kind, x, y) {
    const d = UNITS[kind]; if (!d || this.units.length >= G.maxUnits + 20) return null;
    const hpK = this.endless && this.wave > 5 ? 1 + (this.wave - 5) * 0.08 : 1;
    const u = { id: ++this.uid, kind, k: UNIT_IDS.indexOf(kind), d, x: clamp(x, 2, W - 3), y: clamp(y, 2, H - 3), z: d.flies || 0, vx: 0, vy: 0, vz: 0, kx: 0, ky: 0,
      hp: d.hp * hpK, max: d.hp * hpK, fx: -1, fy: 0, chill: 0, frozen: 0, wet: 0, burn: 0, stun: 0, slow: 0, blown: 0, air: false, held: 0,
      by: -1, thrown: 0, flung: false, fall: false, swim: false, hitT: 0, off: this.rng.range(-1, 1), off2: this.rng.range(0.85, 1.15), seed: this.rng.next() * 100, atk: 0, dig: 0, dead: false, state: 0, swept: 0, age: 0, cause: '' };
    const l = len(this.temple.x - u.x, this.temple.y - u.y) || 1; u.fx = (this.temple.x - u.x) / l; u.fy = (this.temple.y - u.y) / l;
    this.units.push(u);
    return u;
  }

  // ------------------------------------------------------------ units
  chill(u, amt, o) {
    if (u.frozen > 0) { u.frozen = Math.min(G.frozenS, u.frozen + amt); return; }
    u.chill += amt; u.by = o;
    if (u.chill >= 1) {
      u.chill = 1; u.frozen = G.frozenS * (u.d.mass > 5 ? 0.5 : 1); u.burn = 0;
      this.ev({ k: 'frozen', x: u.x, y: u.y, id: u.id });
      if (u.d.flies) { u.air = true; u.vz = 0; u.fall = true; }
      this.hurt(u, 6, 'freeze', o, true);
    }
  }
  shatterUnit(u, dmg, o) {
    u.frozen = 0; u.chill = 0;
    this.ev({ k: 'shatter', x: u.x, y: u.y, z: u.z, id: u.id });
    this.reaction(RXI.shatter, u.x, u.y, o, false);
    this.hurt(u, Math.max(dmg, 25) * G.shatterMul + (u.d.mass > 5 ? 100 : 20), 'shatter', o);
  }
  launch(u, vx, vy, vz) {
    if (u.d.flies) { u.kx += vx; u.ky += vy; return; }
    if (vz < 3) { u.kx += vx; u.ky += vy; return; }
    u.air = true; u.vz = Math.max(u.vz, vz); u.vx = vx; u.vy = vy; u.z = Math.max(u.z, 0.05);
  }
  hurt(u, dmg, cause, o, raw = false) {
    if (u.dead || dmg <= 0) return;
    if (raw && u.d.armor) dmg *= 1 - u.d.armor;
    if (cause === 'burn' && u.d.fireRes && !raw) dmg *= 1 - u.d.fireRes;
    if (u.frozen > 0 && cause === 'crush') dmg *= 2;
    u.hp -= dmg; u.cause = cause; u.hitT = 0.15;
    if (o >= 0) u.by = o;
    if (u.hp <= 0) {
      u.dead = true; u.hp = 0;
      // Thrown into doom by the wind counts for the wind when that is the lesson.
      if (u.flung && (this.def.goal?.kind === 'fling' || cause === 'crush')) cause = 'fling';
      this.kills++; this.byCause[cause] = (this.byCause[cause] || 0) + 1;
      const p = this.players.get(u.by); if (p) p.kills++;
      const pts = Math.round(u.d.score * (raw ? 1 : 1.5) * (1 + Math.min(4, this.combo) * 0.25));
      this.gain(u.by, raw ? G.chiPerKill * 0.4 : G.chiPerKill, pts);
      if (!raw) this.addHarmony(G.harmonyPerKill);
      this.ev({ k: 'kill', id: u.id, kind: u.kind, x: u.x, y: u.y, z: u.z, cause, o: u.by, pts, fx: u.fx, fy: u.fy });
    }
  }

  stepUnits() {
    const s = this.sim, us = this.units, T = this.temple;
    for (let n = 0; n < us.length; n++) {
      const u = us[n]; if (u.dead) continue;
      const U = u.d, m = U.mass;
      u.age += DT;
      const i = idx(u.x, u.y), a = s.ai(i), own = s.own[i] >= 0 ? s.own[i] : u.by;
      if (u.hitT > 0) u.hitT -= DT;
      if (u.wet > 0) u.wet -= DT; if (u.blown > 0) u.blown -= DT; else if (!u.air && u.swept <= 0) u.flung = false;
      if (u.slow > 0) u.slow -= DT;
      if (u.frozen > 0) { u.frozen -= DT; if (u.frozen <= 0) { u.frozen = 0; u.chill = 0.3; } }
      else if (u.chill > 0) u.chill = Math.max(0, u.chill - G.chillDecay * DT);

      // vortices grab
      for (const v of s.vortices) {
        const dx = v.x - u.x, dy = v.y - u.y, d = len(dx, dy), R_ = 7 * v.power;
        if (d > R_) continue;
        u.by = v.o;
        if (v.kind === 1) { this.hurt(u, 22 * DT, 'burn', v.o); if (!U.fireRes) u.burn = 3; }
        else if (v.kind === 2) { u.wet = G.wetS; this.hurt(u, 8 * DT, 'drown', v.o); }
        else if (v.kind === 3) this.hurt(u, 13 * DT, 'fling', v.o);
        else if (v.kind === 4) this.hurt(u, 16 * DT, 'scald', v.o);
        else if (v.kind === 5) this.chill(u, 0.9 * DT, v.o);
        if (m > 5 || u.thrown > 0) continue;
        u.held += DT; u.flung = true; u.blown = 3;
        const pull = 16 / Math.sqrt(m), l = d || 1;
        const tvx = dx / l * pull * Math.min(1, d / 3) - dy / l * 14, tvy = dy / l * pull * Math.min(1, d / 3) + dx / l * 14;
        if (U.flies) { u.kx = tvx; u.ky = tvy; this.hurt(u, 12 * DT, 'fling', v.o); continue; }
        u.air = true; u.vx += (tvx - u.vx) * 0.2; u.vy += (tvy - u.vy) * 0.2;
        u.vz = u.z < 5 + (u.seed % 3) ? 6 : 0.5;
        if (u.held > 2.6 + (u.seed % 1)) { u.thrown = 3; u.held = 0; u.vx = -dy / l * 16 + dx / l * -8; u.vy = dx / l * 16 + dy / l * -8; u.vz = 8; }
      }
      if (u.thrown > 0) u.thrown -= DT;
      if (u.dead) continue;

      const flying = U.flies && !u.fall;
      // ---- environment
      if (!flying && u.z < 1.5) {
        const d = s.w[i], L = s.lava[i];
        if (L > 0.04) { this.hurt(u, G.lavaDps * DT * (U.fireRes ? 0.6 : 1) * (m > 5 ? 1.5 : 1), 'lava', own); u.burn = 3; if (u.frozen > 0) this.shatterUnit(u, 40, own); }
        if (s.fire[i] > 0) { if (u.frozen > 0) this.shatterUnit(u, 20, own); this.hurt(u, G.burnDps * DT * (0.6 + s.fire[i] * 0.6), 'burn', own); if (!U.fireRes) { u.burn = Math.max(u.burn, 3); if (s.own[i] !== -1) u.by = s.own[i]; } }
        else if (s.t[i] > 200 && L <= 0 && d <= 0) this.hurt(u, G.heatDps * DT, 'burn', own);
        if (s.t[i] < -20 && u.frozen <= 0) this.chill(u, 0.35 * DT, own);
        if (s.slide[i] > 0.3) { this.hurt(u, G.slideDps * DT * s.slide[i], s.isMud(i) ? 'mud' : 'crush', own); }
        const wade = U.wades || G.drownDepth;
        u.swept = Math.max(0, u.swept - DT);
        if (d > 0.25) {
          u.wet = G.wetS; if (u.burn > 0) u.burn = 0;
          const fx = s.vx[i] + s.px[i] * 0.25, fy = s.vy[i] + s.py[i] * 0.25, sp = len(fx, fy);
          const force = Math.min(sp, 16) * Math.min(1.6, d * 1.1) / m;
          if (force > G.sweepSpeed * 0.6 || d > wade) {
            const k = Math.min(1, (d > wade ? 5 : 3) * DT / Math.sqrt(m));
            u.kx += (fx * 1.1 - u.kx) * k; u.ky += (fy * 1.1 - u.ky) * k;
            if (force > G.sweepSpeed) { u.swept = 0.6; this.hurt(u, (4 + force * 2.2) * DT, 'drown', own); }
          }
          if (d > wade) { this.hurt(u, G.drownDps * DT * (0.7 + Math.min(1, d - wade)) * (m > 5 ? 3 : 1), 'drown', own); if (s.own[i] !== -1) u.by = s.own[i]; }
        }
        u.swim = d > wade;
      } else u.swim = false;
      if (s.steam[a] > 0.8 && u.z < 8) { this.hurt(u, G.steamDps * DT * Math.min(2, s.steam[a] / 2), 'scald', own); u.slow = Math.max(u.slow, 0.3); }
      if (u.burn > 0) { u.burn -= DT; this.hurt(u, G.burnDps * 0.4 * DT, 'burn', u.by); }
      if (u.dead) continue;

      // ambient gale push
      const gu = s.wu[a] - s.windU, gv = s.wv[a] - s.windV, g2 = gu * gu + gv * gv;
      if (g2 > 64 && !u.air) { const k = (flying ? 0.5 : 0.12) / m * DT * 6; u.kx += gu * k; u.ky += gv * k; if (g2 > 150) { u.blown = 2; u.flung = true; } }

      // ---- movement
      let mx = 0, my = 0;
      const dT = len(T.x - u.x, T.y - u.y);
      if (u.air) {
        u.vz -= 32 * DT; u.z += u.vz * DT;
        mx = u.vx * DT; my = u.vy * DT;
        if (u.z <= 0) {
          u.z = 0; u.air = false;
          const imp = -u.vz; u.kx = u.vx * 0.4; u.ky = u.vy * 0.4; u.vx = u.vy = u.vz = 0;
          const soft = s.w[idx(u.x, u.y)] > 0.8 ? 0.3 : 1;
          if (u.fall) { this.hurt(u, 999, u.frozen > 0 ? 'shatter' : 'fling', u.by); }
          else if (imp > G.safeFall) { this.hurt(u, (imp - G.safeFall) * G.fallDmg * soft + 4, u.flung ? 'fling' : 'crush', u.by); if (u.frozen > 0 && !u.dead) this.shatterUnit(u, 15, u.by); }
          u.stun = Math.max(u.stun, 0.4);
          this.ev({ k: 'land', x: u.x, y: u.y, id: u.id, hard: imp > 14 });
          if (u.dead) continue;
        }
      } else {
        let sp = U.speed * u.off2 * (this.assist > 1 ? 0.9 : 1);
        if (u.stun > 0) { u.stun -= DT; sp = 0; }
        if (u.frozen > 0) sp = 0;
        if (this.over && !this.over.won) sp *= 0.3;
        sp *= 1 - u.chill * 0.5;
        if (u.slow > 0) sp *= 0.6;
        if (u.swept > 0) sp *= 0.2;
        u.state = 0;
        if (!flying) {
          const d = s.w[i];
          if (d > 0.3) sp *= u.swim ? 0.35 : 1 - Math.min(0.5, d * 0.5);
          if (s.isMud(i) && d < 0.4) { sp *= m > 5 ? 0.3 : 0.45; u.state = 1; if (m > 5) this.hurt(u, 12 * DT, 'mud', own); }
          if (s.snow[i] > 0.5) sp *= 0.85;
          if (s.veg[i] > 0.6) sp *= 0.85;
          if (s.lava[i] > 0.04) sp *= 0.5;
        }
        if (sp > 0) {
          let hx, hy;
          if (flying || dT < 9) { hx = (T.x - u.x) / (dT || 1); hy = (T.y - u.y) / (dT || 1); }
          else { this.nav.heading(u.x, u.y, this.hd); hx = this.hd[0]; hy = this.hd[1]; }
          if (u.rout) { hx = -hx; hy = -hy; if (this.overT > 4) { u.dead = true; u.gone = true; continue; } }
          // personal lane offset keeps columns loose
          const lane = u.off * 0.35 * Math.min(1, dT / 20);
          let dx = hx - hy * lane, dy = hy + hx * lane;
          if (!flying) {
            // probe ahead for cliffs
            const look = 1.2 + U.r, j = idx(u.x + dx * look, u.y + dy * look);
            const rise = s.floor(j) - s.floor(i);
            const climb = (m > 5 ? 2.6 : 1.7) * (look / 1.9);
            if (rise > climb && !s.lock[j]) {
              // try sliding around, otherwise dig
              let found = false;
              for (const sgn of [1, -1]) {
                const c = 0.5 * sgn * (u.off > 0 ? 1 : -1), rx = dx * 0.8 - dy * c * 1.6, ry = dy * 0.8 + dx * c * 1.6, q = idx(u.x + rx * look, u.y + ry * look);
                if (s.floor(q) - s.floor(i) < climb * 0.8 && !U.digs) { dx = rx; dy = ry; found = true; break; }
              }
              if (!found) {
                sp = 0; u.state = 2; u.dig += DT;
                const rate = (U.digs || 0.35) * DT * (u.dig > 4 ? 2 : 1);
                s.disc(u.x + dx * (look + 0.5), u.y + dy * (look + 0.5), 1.8 + U.r * 0.5, (q, f) => {
                  if (s.lock[q]) return;
                  const fl = s.floor(i) + 0.3;
                  if (s.ice[q] > 0 && s.floor(q) > fl) s.ice[q] = Math.max(0, s.ice[q] - rate * 2 * (0.5 + f));
                  else if (s.h[q] > fl) s.h[q] = Math.max(fl, s.h[q] - rate * (0.5 + f));
                });
                if (this.rng.next() < 0.03) this.ev({ k: 'dig', x: u.x + dx * look, y: u.y + dy * look });
              }
            } else { u.dig = Math.max(0, u.dig - DT * 0.5); if (rise > 0) sp *= 1 - Math.min(0.5, rise * 0.3); }
          }
          const k = s.ice[i] > 0.1 && !flying ? 0.06 : 0.25;
          u.fx += (dx - u.fx) * k; u.fy += (dy - u.fy) * k;
          const l = len(u.fx, u.fy) || 1; u.fx /= l; u.fy /= l;
          if (dT > G.templeR + U.r * 0.5 || u.rout) { mx = u.fx * sp * DT; my = u.fy * sp * DT; }
        }
        // separation
        for (let q = n + 1; q < us.length; q++) {
          const o = us[q]; if (o.dead || o.air || !!o.d.flies !== !!U.flies) continue;
          const dx = o.x - u.x, dy = o.y - u.y, rr = (U.r + o.d.r) * 1.1;
          if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
          const d = len(dx, dy) || 0.01;
          if (d < rr) { const push = (rr - d) * 0.25 / d, wa = o.d.mass / (m + o.d.mass); u.x -= dx * push * wa; u.y -= dy * push * wa; o.x += dx * push * (1 - wa); o.y += dy * push * (1 - wa); }
        }
        mx += u.kx * DT; my += u.ky * DT;
        const decay = u.swim ? 0.92 : s.ice[i] > 0.1 ? 0.95 : u.frozen > 0 ? 0.85 : 0.86;
        u.kx *= decay; u.ky *= decay;
        if (flying) u.z += ((U.flies + dsin(u.age * 2 + u.seed) * 0.4) - u.z) * 0.1;
      }
      // integrate, stopping at walls when shoved
      let nx = u.x + mx, ny = u.y + my;
      if (!u.air && !flying) {
        const j = idx(nx, ny);
        if (j !== i && s.floor(j) - s.floor(i) > 2.2) {
          const sp = len(u.kx, u.ky);
          if (sp > 8) { this.hurt(u, sp * 1.5, u.flung ? 'fling' : 'crush', u.by); if (u.frozen > 0) this.shatterUnit(u, 20, u.by); }
          if (sp > 3 || s.floor(j) - s.floor(i) > 3) { nx = u.x; ny = u.y; u.kx *= -0.2; u.ky *= -0.2; }
        } else if (j !== i && s.floor(i) - s.floor(j) > 3 && len(u.kx, u.ky) > 3) {
          // shoved off a ledge
          u.air = true; u.z = s.floor(i) - s.floor(j); u.vx = u.kx; u.vy = u.ky; u.vz = 2; u.kx = u.ky = 0;
        }
      }
      if (nx < 1 || ny < 1 || nx > W - 1.5 || ny > H - 1.5) {
        if ((u.air || len(u.kx, u.ky) > 6 || u.swept > 0) && m < 5 && !u.rout) { u.flung = true; this.ev({ k: 'ringout', x: u.x, y: u.y }); this.hurt(u, 9999, 'fling', u.by); continue; }
        if (u.rout) { u.dead = true; u.gone = true; continue; }
        nx = clamp(nx, 1, W - 1.5); ny = clamp(ny, 1, H - 1.5);
      }
      u.x = nx; u.y = ny;
      if (u.dead) continue;

      // cinder adepts torch the woods they pass, once near the temple side
      if (U.ignites && !u.air && u.frozen <= 0 && !u.swim && dT < 45 && this.rng.next() < 0.02) {
        const j = idx(u.x + this.rng.range(-3, 3), u.y + this.rng.range(-3, 3));
        if (s.veg[j] > 0.3 && s.w[j] <= 0 && s.fire[j] <= 0) { s.t[j] = Math.max(s.t[j], 400); this.ev({ k: 'torch', x: u.x, y: u.y }); }
      }

      // ---- assault
      if (dT < G.templeR + U.r + 0.8 && !u.air && u.frozen <= 0 && u.stun <= 0 && !this.over && !u.rout) {
        u.atk += DT; u.state = 3;
        if (u.atk >= 1) {
          u.atk = 0;
          if (m > 5) { this.hurtTemple(U.dmg * G.golemHit, u); }
          else { this.hurtTemple(U.dmg, u); u.dead = true; u.gone = true; this.stats.leaked++; }
        }
      }
    }
    if (us.some(u => u.dead)) this.units = us.filter(u => !u.dead);
  }
  hurtTemple(d, u) {
    if (this.mode === 'sandbox') { this.ev({ k: 'leak', x: u.x, y: u.y, dmg: 0 }); return; }
    this.temple.hp = Math.max(0, this.temple.hp - d); this.temple.hurt = 0.5;
    this.ev({ k: 'leak', x: u.x, y: u.y, dmg: d, kind: u.kind });
  }
}
