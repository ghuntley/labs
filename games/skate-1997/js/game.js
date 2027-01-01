// One session in Port Hunter: the player, the city around them, stories and events.
import { getCity, districtAt, HERO } from './city.js';
import { Skater, noInput } from './skater.js';
import { T, F } from './tuning.js';
import { Traffic, carHit, carDist } from './traffic.js';
import { Crowd, BARKS } from './people.js';
import { Heat } from './heat.js';
import { Pilot } from './pilot.js';
import { getNav } from './nav.js';
import { MISSIONS, PHOTOS, SHOP } from './missions.js';
import { nodeAt, route } from './roads.js';
import * as L from './rules.js';
import { rng, clamp, dist2 } from './util.js';

const inR = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
export const SESSION_SEC = 120;
const CREW = [1, 2, 3, 4, 5, 6];

export class Game {
  constructor(o = {}) {
    this.city = getCity(); this.world = this.city.world;
    this.r = rng(o.seed ?? 1997);
    this.save = { ...L.SAVE0, ...(o.save || {}) };
    this.events = [];
    this.time = 0; this.acc = 0;
    this.mode = o.mode || 'free'; // free | session | attract
    this.opts = o;
    this.player = new Skater(this.world, { player: true, assist: o.assist });
    this.traffic = new Traffic(this.world, this.r, o.traffic ?? 20);
    this.crowd = new Crowd(this.city, this.r, o.crowd ?? 22);
    this.heat = new Heat(this);
    this.cans = this.city.cans.map((c, i) => ({ ...c, i, ox: c.x, oy: c.y, oz: c.z, t: 0, pull: false }));
    this.smash = this.city.smash.map(s => ({ ...s, down: false, t: 0, vx: 0, vy: 0, vz: 0, ox: s.x, oy: s.y, oz: s.z, spin: 0 }));
    this.bots = []; this.peers = [];
    this.health = T.healthMax; this.hurtT = 9;
    this.mission = null; this.out = null; // out: busted / knocked out pause
    this.view = { x: 0, z: 0, yaw: 0 };
    this.stats = { earned: 0, smashed: 0, near: 0, cans: 0, busts: 0, escapes: 0 };
    this.rideArm = {}; this.district = ''; this.prompt = null; this.waypoint = null; this.gps = null; this.gpsT = 0;
    this.dirty = false; this.saveT = 0; this.cheerT = 0; this.fails = {};
    this.streak = 0; this.streakT = 0;
    this.ref = null; this.ev = { e: 0, v: 0 }; this.live = false;
    this.applyPerks();
    const st = o.start || (this.mode === 'session' ? { x: -128, z: 44, yaw: Math.PI } : { x: HERO.skater.x, z: HERO.skater.z, yaw: -Math.PI / 2 });
    this.place(st.x, st.z, st.yaw);
    if (this.mode === 'session') { this.clock = o.sessionSec || SESSION_SEC; this.heat.enabled = false; this.player.fizz = 60; }
    if (this.mode === 'attract') this.heat.enabled = false;
    this.populate();
    this.setBots(o.bots ?? 3);
    if (this.mode === 'free' && o.events !== false) this.localEvents();
    this.over = false;
  }

  emit(type, d = {}) {
    d.type = type; this.events.push(d);
    if (type === 'escaped') { this.stats.escapes++; this.earn(25 * d.was, 'escape'); this.player.addTrick('pose', 300 * d.was, `${d.was}-Star Getaway`); }
    if (type === 'dodge') this.player.addTrick('nearmiss', 200, 'Sidestep');
    return d;
  }
  applyPerks() { this.player.perks = this.mode === 'session' ? {} : { ...SHOP.decks[this.save.deck].perk }; }
  place(x, z, yaw) { this.player.reset(x, z, yaw); this.player.events.length = 0; this.emit('warp'); }
  populate() {
    const p = this.player;
    this.traffic.clear(); this.crowd.clear();
    this.traffic.populate(p.x, p.z, 25); this.crowd.populate(p.x, p.z, 8);
  }
  inView(x, z) {
    const dx = x - this.view.x, dz = z - this.view.z, d = Math.hypot(dx, dz) || 1;
    return d < 90 && (dx * Math.sin(this.view.yaw) + dz * Math.cos(this.view.yaw)) / d > 0.5;
  }
  earn(n, why) {
    n = Math.round(n); if (n <= 0 || this.mode !== 'free') return;
    this.save.cash = Math.min(L.CASH_MAX, this.save.cash + n); this.stats.earned += n; this.dirty = true;
    this.emit('cash', { n, why });
  }

  // ---------- crew ----------
  setBots(n) {
    while (this.bots.length > n) this.bots.pop();
    while (this.bots.length < n) {
      const used = new Set([this.save.look, ...this.bots.map(b => b.look)]);
      const look = CREW.find(l => !used.has(l)) ?? 1;
      const sk = new Skater(this.world, { assist: { balance: true, noBail: true } });
      const b = { id: 100 + this.bots.length + look, bot: true, look, deck: (look * 3) % 8, name: SHOP.looks[look].name, sk, pilot: new Pilot(sk, this.r, { tricks: 0.6, pace: 0.95 }), think: 0, val: 0, say: '', sayT: 0, trickT: -9 };
      this.spawnBot(b, 8 + this.bots.length * 5);
      this.bots.push(b);
    }
  }
  spawnBot(b, d = 14, around = this.player) {
    const nav = getNav(this.world);
    for (let i = 0; i < 20; i++) {
      const a = this.r() * 6.283, x = around.x + Math.sin(a) * d, z = around.z + Math.cos(a) * d;
      if (nav.ok(x, z) && Math.abs(this.world.height(x, z) - this.world.height(around.x, around.z)) < 4) { b.sk.reset(x, z, this.r() * 6.28 - 3.14); b.pilot.stop(); b.warp = true; return; }
    }
    const [x, z] = nav.pos(nav.open(nav.idx(around.x, around.z)));
    b.sk.reset(x, z, 0); b.pilot.stop(); b.warp = true;
  }
  crew() { // everyone else, as plain records
    const out = this.bots.map(b => ({ id: b.id, name: b.name, x: b.sk.x, y: b.sk.y, z: b.sk.z, yaw: b.sk.yaw, speed: b.sk.speed, mode: b.sk.mode, trickT: b.trickT, heat: 0, bot: true, ref: b }));
    for (const p of this.peers) out.push(p);
    return out;
  }

  // ---------- events referee ----------
  localEvents() {
    this.live = false; this.refNow = 1000;
    this.ref = L.createReferee(this.r.int(1, 1e9), this.refNow);
    this.ref.at = this.refNow + (this.opts.firstEventMs ?? 45000);
    L.setSeats(this.ref, [1, ...this.bots.map(b => b.id)], this.refNow);
    this.me = 1; this.ev = { e: 0, v: 0 }; this.refSeen = null;
  }
  setLive(on, seat) {
    if (on) { this.live = true; this.me = seat; this.ref = null; this.ev = { e: 0, v: 0 }; this.refSeen = null; }
    else if (this.live) { this.live = false; this.peers = []; if (this.mode === 'free' && this.opts.events !== false) this.localEvents(); else this.ref = null; }
  }
  get eventKind() { return this.ref ? L.KINDS[this.ref.kind] : null; }
  get inEvent() { return !!this.ref && this.ref.phase === 'play' && !this.mission; }
  eventTarget() {
    const w = this.ref; if (!w || (w.phase !== 'gather' && w.phase !== 'play')) return null;
    if (this.eventKind === 'sprint') { const g = L.SPRINTS[w.venue].gates, i = Math.min(g.length - 1, w.phase === 'play' ? (w.scores[this.me] || 0) : 0); return { x: g[i][0], z: g[i][1] }; }
    const v = L.VENUES[w.venue]; return { x: v.x, z: v.z };
  }
  joinEvent() {
    const t = this.eventTarget(); if (!t || this.mission || this.heat.stars) return false;
    const nav = getNav(this.world);
    let x = t.x, z = t.z, yaw = 0;
    if (this.eventKind === 'sprint') {
      const g = L.SPRINTS[this.ref.venue].gates; yaw = Math.atan2(g[1][0] - g[0][0], g[1][1] - g[0][1]);
      const off = ((this.me % 5) - 2) * 1.5; x -= Math.sin(yaw) * 10 - Math.cos(yaw) * off; z -= Math.cos(yaw) * 10 + Math.sin(yaw) * off;
    } else {
      const spots = L.CAN_SPOTS[this.ref.venue], s = spots[(this.me * 5) % spots.length];
      [x, z] = nav.pos(nav.open(nav.idx(s[0] + 3, s[1] + 3))); yaw = Math.atan2(t.x - x, t.z - z);
    }
    this.place(x, z, yaw); this.populate();
    for (const b of this.bots) if (dist2(b.sk.x, b.sk.z, x, z) > 60) this.spawnBot(b, 10);
    return true;
  }
  addEventPoints(v) {
    if (!this.inEvent) return;
    const k = this.eventKind; if (k !== 'jam' && k !== 'crew') return;
    const V = L.VENUES[this.ref.venue];
    if (dist2(V.x, V.z, this.player.x, this.player.z) <= V.r + 6) this.ev.v = Math.min(L.SCORE_MAX, this.ev.v + v);
  }
  updateEvents(dt) {
    if (!this.ref) return;
    if (!this.live) {
      if (this.mission && this.ref.phase === 'rest') this.ref.at = Math.max(this.ref.at, this.refNow + 15000);
      this.refNow += dt * 1000;
      L.tickReferee(this.ref, this.refNow);
    }
    const w = this.ref, p = this.player, kind = this.eventKind;
    if (this.ev.e !== w.n) this.ev = { e: w.n, v: 0 };
    if (this.inEvent) {
      if (kind === 'rush') for (let i = 0; i < L.RUSH_CANS; i++) {
        if (!L.canOpen(w, i) || this.ev.v >> i & 1) continue;
        const [x, z] = L.canSpot(w, i);
        if (dist2(x, z, p.x, p.z) < 2.4 && Math.abs(this.world.height(x, z) - p.y) < 3) { this.ev.v |= 1 << i; this.emit('pickup', { x, y: p.y + 1, z, gold: true }); }
      }
      if (kind === 'sprint') {
        const g = L.SPRINTS[w.venue].gates, i = this.ev.v;
        if (i < g.length && dist2(g[i][0], g[i][1], p.x, p.z) < L.GATE_R) { this.ev.v++; this.emit('gate', { n: this.ev.v, of: g.length }); }
      }
      if (!this.live) L.contribute(w, this.me, { e: w.n, v: this.ev.v, x: p.x * 10, z: p.z * 10 }, this.refNow);
      else if (kind === 'sprint') this.ev.v = Math.max(this.ev.v, w.scores[this.me] || 0);
    }
    const key = w.n + w.phase;
    if (key !== this.refSeen) {
      const first = this.refSeen === null; this.refSeen = key;
      if (!first || w.phase !== 'result') {
        if (w.phase === 'gather') { for (const b of this.bots) { b.val = 0; b.think = 0; } this.emit('event', { phase: 'gather', kind }); }
        if (w.phase === 'play') { for (const b of this.bots) b.grabT = this.r.range(2, 5); this.emit('event', { phase: 'play', kind }); }
        if (w.phase === 'result') {
          const mine = w.scores[this.me] || 0, won = kind === 'crew' ? w.total >= w.goal && mine > 0 : w.winner === this.me;
          let pay = 0;
          if (mine > 0) pay = won ? 120 : 40;
          if (won) { this.save.wins = Math.min(1e6, this.save.wins + 1); this.cheerT = 2; }
          this.earn(pay, 'event');
          this.emit('event', { phase: 'result', kind, won, pay, mine, winner: w.winner });
        }
      }
    }
  }

  updateBots(dt) {
    const p = this.player, w = this.ref, kind = this.eventKind;
    for (const b of this.bots) {
      const s = b.sk; b.think -= dt; if (b.sayT > 0) b.sayT -= dt;
      const active = w && !this.live && (w.phase === 'gather' || w.phase === 'play') && !this.mission;
      if (b.think <= 0) {
        b.think = 0.5;
        b.pilot.boost = false; b.pilot.arrive = 2.5;
        if (active && kind === 'sprint') {
          const g = L.SPRINTS[w.venue].gates, i = Math.min(b.val, g.length - 1);
          b.pilot.tricks = 0.1; b.pilot.pace = 1; b.pilot.arrive = 1;
          if (w.phase === 'gather') { if (dist2(s.x, s.z, g[0][0], g[0][1]) > 50) this.spawnBot(b, 6, { x: g[0][0], z: g[0][1] }); b.pilot.go(g[0][0] + (b.look - 3) * 1.5, g[0][1]); b.pilot.arrive = 4; }
          else { b.pilot.go(g[i][0], g[i][1]); const lead = b.val - this.ev.v; b.sk.perks.speed = clamp(0.86 + (b.look % 3) * 0.03 - lead * 0.04, 0.78, 0.95); }
        } else if (active) {
          const V = L.VENUES[w.venue];
          if (dist2(s.x, s.z, V.x, V.z) > 90 && !this.inView(s.x, s.z)) { const c = L.CAN_SPOTS[w.venue][b.look]; this.spawnBot(b, 4, { x: c[0], z: c[1] }); }
          b.sk.perks.speed = 0.85;
          if (kind === 'rush' && w.phase === 'play') {
            b.pilot.tricks = 0.15; b.pilot.pace = 0.8; b.pilot.arrive = 0.8; b.sk.perks.speed = 0.7;
            let best = -1, bd = 1e9;
            for (let i = 0; i < L.RUSH_CANS; i++) if (L.canOpen(w, i)) { const [x, z] = L.canSpot(w, i), d = dist2(x, z, s.x, s.z) + ((i * 7 + b.look * 13) % 10) * 2; if (d < bd) { bd = d; best = i; } }
            if (best >= 0) b.pilot.go(...L.canSpot(w, best));
          } else {
            b.pilot.tricks = 0.9; b.pilot.pace = 0.9;
            if (b.pilot.arrived || !b.roam || dist2(b.roam[0], b.roam[1], V.x, V.z) > V.r + 15) { b.roam = this.r.pick(L.CAN_SPOTS[w.venue]); b.pilot.go(b.roam[0], b.roam[1]); }
          }
        } else if (!b.script) {
          b.sk.perks.speed = 1; b.pilot.tricks = 0.5; b.pilot.pace = 0.9;
          const d = dist2(s.x, s.z, p.x, p.z);
          if (d > 110) this.spawnBot(b, 30);
          if (this.mission) { b.pilot.tricks = 0.8; if (b.pilot.arrived) { const c = this.r.pick(L.CAN_SPOTS[b.home ??= this.r.int(0, 7)]); if (dist2(c[0], c[1], s.x, s.z) > 80) this.spawnBot(b, 5, { x: c[0], z: c[1] }); b.pilot.go(c[0], c[1]); } }
          else if (d > 22 || (p.speed > 4 && d > 8)) {
            const side = (b.look % 2 ? 1 : -1) * (2 + b.look % 3);
            b.pilot.go(p.x + p.vx * 0.8 + Math.cos(p.yaw) * side, p.z + p.vz * 0.8 - Math.sin(p.yaw) * side);
            b.pilot.boost = d > 35; s.fizz = Math.max(s.fizz, 30);
          } else if (b.pilot.arrived && p.speed < 3 && this.r() < 0.3) {
            const a = this.r() * 6.283; b.pilot.go(p.x + Math.sin(a) * 16, p.z + Math.cos(a) * 16);
          }
        }
        if (b.pilot.stuckN > 4) { b.pilot.stuckN = 0; const g = b.pilot.goal; if (g && !b.script && !this.inView(s.x, s.z)) this.spawnBot(b, 6, g); }
      }
      const inp = b.pilot.update(dt);
      if (active && kind === 'sprint' && w.phase === 'gather' && b.pilot.arrived) inp.y = Math.min(inp.y, 0);
      s.step(dt, inp);
      if (active && w.phase === 'play') {
        if (kind === 'rush') {
          b.grabT = (b.grabT || 0) - dt;
          if (b.grabT <= 0) for (let i = 0; i < L.RUSH_CANS; i++) if (L.canOpen(w, i)) { const [x, z] = L.canSpot(w, i); if (dist2(x, z, s.x, s.z) < 2.2) { b.val |= 1 << i; b.grabT = this.r.range(4, 7); b.think = 0; break; } }
        } else if (kind === 'sprint') { const g = L.SPRINTS[w.venue].gates; if (b.val < g.length && dist2(g[b.val][0], g[b.val][1], s.x, s.z) < L.GATE_R) { b.val++; b.think = 0; } }
      }
      for (const e of s.events) {
        if (e.type === 'trick' && e.trick.kind !== 'bonus' && e.trick.id !== 'ollie') b.trickT = this.time;
        if (e.type === 'bank' && active && w.phase === 'play' && (kind === 'jam' || kind === 'crew')) b.val += Math.round(e.value * (kind === 'crew' ? 0.36 : 0.45 + (b.look % 3) * 0.12));
        if ((e.type === 'land' || e.type === 'grind' || e.type === 'ollie') && dist2(s.x, s.z, p.x, p.z) < 30) this.emit('botfx', { e, b });
      }
      s.events.length = 0;
      if (active && w.phase === 'play') L.contribute(w, b.id, { e: w.n, v: b.val, x: s.x * 10, z: s.z * 10 }, this.refNow);
    }
  }

  // ---------- main update ----------
  update(dt, inp) {
    this.acc = Math.min(this.acc + dt, 0.5);
    let first = true;
    const I = this._inp || (this._inp = noInput());
    while (this.acc >= T.stepSec - 1e-9) {
      Object.assign(I, inp);
      if (!first) I.jumpP = I.flipP = I.grabP = I.boostP = I.actP = I.manualP = I.poseP = false;
      else this.consumed = true;
      this.tick(T.stepSec, I);
      first = false; this.acc -= T.stepSec;
    }
    return !first;
  }

  tick(dt, inp) {
    this.time += dt;
    const p = this.player;
    this.cheerT -= dt; this.hurtT += dt; this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;

    if (this.out) {
      this.out.t += dt;
      inp = this._none || (this._none = noInput());
      if (p.mode === 'bail') p.bailT = Math.min(p.bailT, 0.8);
      if (this.out.t > (this.out.dur || 3)) this.respawn();
    } else if (this.over) inp = this._none || (this._none = noInput());

    // context action
    this.slowT = (this.slowT || 0) - dt;
    if (this.slowT <= 0) { this.slowT = 0.1; this.slow(0.1); }
    if (this.pilot && !this.out && !this.over) inp = this.pilot.update(dt);
    if (inp.actP && !this.out && p.mode !== 'skitch') this.act();
    p.step(dt, inp);

    // world at 60 Hz
    this.half = !this.half;
    this.collideCars(dt);
    for (const e of p.events) this.onSkater(e);
    p.events.length = 0;
    if (this.half) {
      const h = dt * 2;
      this.traffic.update(h, p, this.mode === 'attract' ? null : [p]);
      for (const e of this.traffic.events) this.emit('honk', e);
      this.traffic.events.length = 0;
      this.crowd.update(h, p);
      this.interact(h);
      if (!this.out) this.heat.update(h);
      this.updateBots(h);
      this.updateEvents(h);
      if (this.mission && !this.out) this.updateMission(h);
    }
    if (this.hurtT > T.healthRegenDelaySec && !this.out) this.health = Math.min(T.healthMax, this.health + T.healthRegenPerSec * dt);
    if (this.mode === 'session' && !this.over) {
      const before = Math.ceil(this.clock);
      this.clock -= dt;
      if (Math.ceil(this.clock) !== before && this.clock < 5 && this.clock > 0) this.emit('tick');
      if (this.clock <= 0) {
        // let a combo in flight finish, within reason
        if (!p.combo.list.length || this.clock < -6 || p.mode === 'ride' && !p.manual) { p.bank(); for (const e of p.events) this.onSkater(e); p.events.length = 0; this.endSession(); }
      }
    }
  }
  endSession() {
    this.over = true; this.clock = 0;
    const sc = Math.min(L.SCORE_MAX, this.player.score), best = sc > this.save.best;
    if (best) this.save.best = sc;
    this.save.combo = Math.max(this.save.combo, Math.min(L.SCORE_MAX, this.player.best));
    this.emit('sessionEnd', { score: sc, best });
  }

  // ---------- skater events ----------
  onSkater(e) {
    const p = this.player;
    this.events.push(e);
    const m = this.mission, st = m && m.step;
    switch (e.type) {
      case 'bank': {
        if (this.mode === 'free') {
          this.earn(Math.min(60, Math.floor(e.value / 150)), 'combo');
          if (e.value > this.save.combo) { this.save.combo = Math.min(L.SCORE_MAX, e.value); this.dirty = true; }
        }
        this.addEventPoints(e.value);
        if (e.value >= 1500) { this.cheerT = 1.2; for (const q of this.crowd.peds) if (q.state === 'walk' && dist2(q.x, q.z, p.x, p.z) < 18) { q.state = 'cheer'; q.t = 0; q.look = p; if (this.r() < 0.4) this.crowd.say(q, BARKS.cheer); } }
        if (st) {
          if (st.t === 'combo' && e.value >= m.need) this.advance();
          else if (st.t === 'score' && dist2(st.zone.x, st.zone.z, p.x, p.z) < st.zone.r + 8) { m.n += e.value; if (m.n >= m.need) this.advance(); }
        }
        break;
      }
      case 'trick': {
        const k = e.trick.kind;
        if (st && st.t === 'do') { if ((st.what === 'flip' && k === 'flip') || (st.what === 'grind' && k === 'grind') || (st.what === 'grab' && k === 'grab')) this.count(); }
        if (k !== 'bonus' && k !== 'air' && this.time - (this.syncT || -9) > 3) {
          const c = this.crew().find(c => this.time - c.trickT < T.syncWindowSec && dist2(c.x, c.z, p.x, p.z) < T.syncRangeM);
          if (c) { this.syncT = this.time; p.addTrick('sync', 300, `Crew Sync: ${c.name}`); }
        }
        break;
      }
      case 'ollie': if (st && st.t === 'do' && st.what === 'ollie') this.count(); break;
      case 'boost': if (st && st.t === 'do' && st.what === 'boost') this.count(); break;
      case 'land': case 'grind':
        if (e.type === 'land' || !e.swap) this.checkGap(e);
        break;
      case 'bail':
        if (e.dmg) this.hurt(e.dmg, e.cause);
        break;
      case 'skitch':
        e.car.ridden = true;
        if ((e.car.kind === 'cop' || e.car.kind === 'ranger') && !e.car.target) this.heat.offend('skitchCop');
        break;
      case 'unskitch': e.car.ridden = false; break;
      case 'pose': this.pose(); break;
    }
  }
  checkGap(e) {
    const p = this.player, f = e.from; if (!f) return;
    for (const g of this.city.gaps) {
      if (g.ride || !inR(g.a, f.x, f.z) || !inR(g.b, p.x, p.z)) continue;
      if (g.minAir && !(e.airT >= g.minAir)) continue;
      if (g.minY && p.y < g.minY) continue;
      if (!g.minAir && (e.airT ?? 1) < 0.3) continue;
      this.gap(g); return;
    }
  }
  gap(g) {
    const p = this.player, bit = 1 << g.id, fresh = !(this.save.gaps & bit) && this.mode === 'free';
    p.addTrick('gap', g.pts, g.name);
    if (fresh) { this.save.gaps |= bit; this.earn(50, 'gap'); }
    this.emit('gap', { gap: g, fresh });
    const st = this.mission && this.mission.step;
    if (st && st.t === 'gap' && st.gap === g.name) { if (st.finale) { p.bank(); } this.advance(); }
  }

  pose() {
    const p = this.player;
    const i = PHOTOS.findIndex(f => dist2(f.x, f.z, p.x, p.z) < 7);
    if (i >= 0 && this.mode === 'free') {
      const bit = 1 << i, fresh = !(this.save.photos & bit);
      this.save.photos |= bit; if (fresh) this.earn(75, 'photo');
      p.addTrick('pose', 500, PHOTOS[i].name);
      this.emit('photo', { i, spot: PHOTOS[i], fresh });
      return;
    }
    // taunting an officer nearby draws attention; taunting a chasing crewmate's pursuers takes their heat
    const mate = this.peers.find(c => c.heat > 0 && dist2(c.x, c.z, p.x, p.z) < 25);
    if (mate && this.heat.enabled && !this.mission) { this.heat.set(Math.max(this.heat.stars, Math.min(3, mate.heat))); this.emit('decoy', { peer: mate }); p.addTrick('pose', 400, 'Decoy'); return; }
    if (this.heat.stars) { p.addTrick('pose', 250 * this.heat.stars, 'Cheeky'); return; }
    if (this.mode === 'free' && !this.mission) {
      this.taunts = (this.time - (this.tauntT || -99) < 6 ? this.taunts || 0 : 0) + 1; this.tauntT = this.time;
      if (this.taunts >= 3) { this.taunts = 0; this.heat.offend('taunt'); this.emit('toast', { text: 'Someone called the rangers' }); }
    }
  }

  hurt(n, cause) {
    if (this.mode !== 'free' || this.out || this.god) return;
    if (this.opts.assist?.soft) n *= 0.5;
    // the last sliver holds a little longer
    if (this.health < 20) n *= 0.6;
    this.health = Math.max(0, this.health - n); this.hurtT = 0;
    this.emit('hurt', { n, cause });
    if (this.health <= 0) this.knockOut('ko', cause);
  }
  tackle(u) {
    const p = this.player;
    if (p.mercy > 0 || p.mode === 'bail') return;
    p.bail('tackle', T.lungeDamage);
    this.emit('tackled', { x: u.x, y: u.y, z: u.z });
  }
  busted() { if (!this.god) this.knockOut('busted'); }
  knockOut(kind, cause) {
    if (this.out) return;
    const fine = Math.min(this.save.cash, kind === 'busted' ? 20 + this.heat.stars * 20 : 25);
    this.save.cash -= fine; this.dirty = true;
    if (kind === 'busted') this.stats.busts++;
    this.out = { kind, t: 0, fine, cause, dur: this.opts.quick ? 1.2 : 3.2 };
    this.player.dropCombo();
    if (this.player.mode === 'skitch') this.player.endSkitch(false);
    this.emit('out', { kind, fine, cause });
  }
  respawn() {
    const kind = this.out.kind; this.out = null;
    this.health = T.healthMax; this.heat.purge(); this.heat.clear(false); this.heat.cap = T.maxStars;
    if (this.mission) { this.fail(kind === 'busted' ? 'You got busted.' : 'You got knocked out.'); return; }
    const s = kind === 'busted' ? { x: 60, z: 10, yaw: Math.PI } : { x: -60, z: 9, yaw: 0 };
    this.place(s.x, s.z, s.yaw); this.populate();
    this.emit('respawn');
  }

  // ---------- traffic contact ----------
  collideCars() {
    const p = this.player;
    for (const c of this.traffic.cars) {
      if (Math.abs(c.x - p.x) > 9 || Math.abs(c.z - p.z) > 9) continue;
      if (p.car === c || (p.lastCar === c && this.player.time < p.carCool)) continue;
      const top = c.y + c.h;
      if (p.y > top - 0.45) {
        if (p.mode === 'air' && carDist(c, p.x, p.z) === 0) {
          if (p.y > top - 0.1) p.hopped = c.kind === 'cop' ? 'Cop Hop' : c.kind === 'bus' ? 'Bus Hop' : 'Car Hop';
          if (p.y < top && p.vy < 0) { p.y = top; p.vy = 4.5; p.hopped = 'Roof Bounce'; this.emit('bonk', { power: 0.4, x: p.x, y: p.y, z: p.z }); }
        }
        continue;
      }
      const h = carHit(c, p.x, p.z, T.radiusM * (p.mode === 'ride' ? T.hurtScale + 0.2 : 0.8));
      if (!h) {
        // near miss
        if (c.speed > 4 && p.speed > T.nearMissMinSpeed && !(c.nearT > this.time) && carDist(c, p.x, p.z) < T.nearMissM && p.mode === 'ride') {
          c.nearT = this.time + 6; this.stats.near++;
          p.addTrick('nearmiss', 100, null, { noMult: p.combo.list.length > 3 });
          p.fizz = Math.min(T.fizzMax, p.fizz + 6);
          this.emit('near', { x: c.x, y: c.y, z: c.z });
        }
        continue;
      }
      p.x += h.nx * h.pen; p.z += h.nz * h.pen;
      const cvx = Math.sin(c.yaw) * c.speed, cvz = Math.cos(c.yaw) * c.speed;
      const rel = -((p.vx - cvx) * h.nx + (p.vz - cvz) * h.nz);
      const carInto = cvx * h.nx + cvz * h.nz;
      if (p.mode !== 'bail' && p.mercy <= 0 && !this.god && (carInto > T.carBailSpeed + 1.5 || rel > T.wallBailSpeed)) {
        p.vx = cvx * 0.8 + h.nx * 4; p.vz = cvz * 0.8 + h.nz * 4;
        p.bail('car', T.carDamage); p.vy = 3;
        if (c.ai === 'lane') c.stopT = 2.5; else c.speed *= 0.3;
        this.emit('crash', { x: p.x, y: p.y, z: p.z, car: c });
      } else {
        const into = -(p.vx * h.nx + p.vz * h.nz);
        if (into > 0) { p.vx += h.nx * into; p.vz += h.nz * into; if (into > 3) this.emit('bonk', { power: 0.5, x: p.x, y: p.y, z: p.z }); }
        if (carInto > 0) { p.vx += h.nx * carInto * 0.5; p.vz += h.nz * carInto * 0.5; }
      }
    }
  }
  skitchTarget() {
    const p = this.player; if (p.mode !== 'ride') return null;
    let best = null, bd = 1e9;
    for (const c of this.traffic.cars) {
      if (c.ai === 'parked' || (c.speed < 2 && !c.target && !c.helper)) continue;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const bx = c.x - fx * (c.hl + 0.6), bz = c.z - fz * (c.hl + 0.6), d = dist2(bx, bz, p.x, p.z);
      const range = T.skitchRangeM + (c.target || c.helper ? 2.5 : 0);
      if (d < range && d < bd && Math.cos(c.yaw - p.yaw) > 0.2) { bd = d; best = c; }
    }
    return best;
  }

  // ---------- pickups, props, people ----------
  interact(dt) {
    const p = this.player, sp = p.speed;
    for (const c of this.cans) {
      if (c.t > 0) { c.t -= dt; continue; }
      const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) { if (c.pull) { c.pull = false; c.x = c.ox; c.y = c.oy; c.z = c.oz; } continue; }
      const dy = p.y + 0.9 - c.y, d = Math.hypot(dx, dy, dz);
      if (F.magnet && d < T.magnetM) c.pull = true;
      if (c.pull) { const k = Math.min(1, dt * 14); c.x += dx * k; c.y += dy * k; c.z += dz * k; }
      if (d < (c.pull ? 1.0 : T.pickupM)) {
        c.t = 40; c.pull = false; c.x = c.ox; c.y = c.oy; c.z = c.oz;
        p.fizz = Math.min(T.fizzMax, p.fizz + T.fizzCan * 0.5); this.stats.cans++;
        this.streak++; this.streakT = 1.5;
        if (this.mode === 'session') { p.score += 50; }
        this.emit('pickup', { x: p.x, y: p.y + 1, z: p.z, n: this.streak });
      }
    }
    if (this.mode === 'free') for (const t of this.city.tapes) {
      if (this.save.tapes >> t.id & 1) continue;
      if (Math.abs(t.x - p.x) < 2.2 && Math.abs(t.z - p.z) < 2.2 && Math.abs(t.y - (p.y + 0.9)) < 2.0) {
        this.save.tapes |= 1 << t.id; this.earn(100, 'tape'); this.emit('tape', { tape: t, n: L.popcount(this.save.tapes) });
      }
    }
    for (const s of this.smash) {
      if (s.down) {
        s.t += dt;
        if (s.y > s.floor || s.vy > 0) { s.vy -= 16 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.spin += dt * 9; if (s.y <= s.floor) { s.y = s.floor; if (s.vy < -4) { s.vy *= -0.3; s.vx *= 0.5; s.vz *= 0.5; } else s.vy = 0; } }
        if (s.t > 60 && !this.mission && dist2(s.ox, s.oz, p.x, p.z) > 60) Object.assign(s, { down: false, x: s.ox, y: s.oy, z: s.oz, spin: 0, t: 0 });
        continue;
      }
      if (Math.abs(s.x - p.x) > 1.1 || Math.abs(s.z - p.z) > 1.1 || Math.abs(s.y - p.y) > 1.5 || sp < 2.5) continue;
      s.down = true; s.t = 0; s.vx = p.vx * 1.1 + this.r.range(-2, 2); s.vz = p.vz * 1.1 + this.r.range(-2, 2); s.vy = 5 + sp * 0.3; s.floor = s.oy;
      this.stats.smashed++;
      p.addTrick('smash', s.kind === 'sign' ? 200 : 100, s.kind === 'sign' ? 'Sign Smash' : s.kind === 'bin' ? 'Bin Night' : 'Cone Zone');
      this.emit('smash', { x: s.x, y: s.y + 0.8, z: s.z, kind: s.kind });
      const st = this.mission && this.mission.step;
      if (st && st.t === 'smash') { if (s.kind === 'sign') { this.mission.n++; if (this.mission.n === st.heatAt) this.heat.set(1); if (this.mission.n >= this.mission.need) this.advance(); } }
      else if (s.kind !== 'cone' && !this.mission) this.heat.offend(s.kind);
    }
    // pedestrians
    if (sp > 3) for (const q of this.crowd.peds) {
      const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || q.state === 'down' || Math.abs(q.y - p.y) > 1.2) continue;
      const d = Math.hypot(dx, dz);
      if (d < 0.6 && sp > 5) {
        this.crowd.knock(q, p.vx, p.vz); p.vx *= 0.7; p.vz *= 0.7; p.wobble = 1;
        this.emit('thud', { x: q.x, y: q.y, z: q.z });
        if (!this.mission) this.heat.offend('ped');
      } else if (d < 3.2 && q.state !== 'dodge' && (dx * p.vx + dz * p.vz) > 0) {
        const side = (dx * p.vz - dz * p.vx) > 0 ? 1 : -1;
        q.state = 'dodge'; q.t = 0; q.look = p; q.vx = p.vz / sp * side * 5; q.vz = -p.vx / sp * side * 5;
        if (this.r() < 0.5) this.crowd.say(q, BARKS.near);
      }
    }
    // bowling through an officer at speed
    for (const u of this.heat.units) {
      if (u.car || u.leaving || u.state !== 'run' || sp < 9) continue;
      if (dist2(u.x, u.z, p.x, p.z) < 0.9 && Math.abs(u.y - p.y) < 1) {
        this.crowd.knock(u, p.vx, p.vz); u.downFor = 2.5; p.addTrick('smash', 300, 'Shoulder Charge'); this.heat.offend('officer', 0.5);
        this.emit('thud', { x: u.x, y: u.y, z: u.z });
      }
    }
    // drafting behind crew
    this.drafting = false;
    if (p.mode === 'ride' && sp > 6) for (const c of this.crew()) {
      const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
      if (d > 1.5 && d < T.draftRangeM && c.speed > 6 && (dx * p.vx + dz * p.vz) / (d * sp) > 0.93 && Math.cos(c.yaw - p.yaw) > 0.8) {
        this.drafting = true; if (sp < T.pushTopSpeed * 1.3) p.addSpeed(T.draftAccel * dt); break;
      }
    }
  }

  // ---------- 10 Hz housekeeping ----------
  slow(dt) {
    const p = this.player;
    const d = districtAt(p.x, p.z);
    if (d !== this.district) { this.districtT = (this.districtT || 0) + dt; if (this.districtT > 1 || !this.district) { const first = !this.district; this.district = d; this.districtT = 0; if (!first) this.emit('district', { name: d }); } } else this.districtT = 0;
    for (const g of this.city.gaps) if (g.ride) {
      if (inR(g.a, p.x, p.z)) this.rideArm[g.id] = this.time;
      else if (this.rideArm[g.id] && inR(g.b, p.x, p.z)) { if (this.time - this.rideArm[g.id] < 15 && p.speed >= g.minSpeed) this.gap(g); this.rideArm[g.id] = 0; }
    }
    if (p.y < -8) { const s = p.lastSafe; this.place(s.x, s.z, s.yaw); }
    this.prompt = this.out || this.over ? null : this.findPrompt();
    this.gpsT -= dt;
    if (this.gpsT <= 0) {
      this.gpsT = 1;
      const t = this.target();
      this.gps = t && dist2(t.x, t.z, p.x, p.z) > 30 ? route(p.x, p.z, t.x, t.z) : null;
      if (this.waypoint && dist2(this.waypoint.x, this.waypoint.z, p.x, p.z) < 8) this.waypoint = null;
    }
    this.saveT += dt;
  }

  get nextMission() { return this.save.done < MISSIONS.length ? MISSIONS[this.save.done] : null; }

  findPrompt() {
    const p = this.player;
    if (p.mode === 'skitch') return { k: 'release', text: 'Let go' };
    if (p.mode !== 'ride') return null;
    const car = this.skitchTarget();
    if (car) return { k: 'skitch', text: car.target ? 'Grab the ute!' : 'Skitch', car };
    if (this.mode !== 'free' || this.mission) return null;
    const m = this.nextMission;
    if (m && dist2(m.at.x, m.at.z, p.x, p.z) < 4.5) return this.heat.stars ? { k: 'none', text: 'Lose the heat first' } : { k: 'mission', text: `Start: ${m.title}`, m };
    const shop = this.city.spots.shop;
    if (dist2(shop.x, shop.z, p.x, p.z) < 4.5 && !this.heat.stars) return { k: 'shop', text: 'Enter Grip King' };
    const ph = PHOTOS.findIndex(f => dist2(f.x, f.z, p.x, p.z) < 7);
    if (ph >= 0 && !(this.save.photos >> ph & 1)) return { k: 'pose', text: `Photo: ${PHOTOS[ph].name}` };
    return null;
  }
  act() {
    const a = this.findPrompt(), p = this.player;
    if (!a || a.k === 'none') { this.emit('refuse', { what: 'act' }); return; }
    if (a.k === 'skitch') { p.startSkitch(a.car); this.prompt = null; }
    else if (a.k === 'mission') this.emit('offer', { m: a.m });
    else if (a.k === 'shop') this.emit('shop');
    else if (a.k === 'pose') { p.poseT = 1.3; p.emit('pose'); }
  }
  target() {
    const m = this.mission;
    if (m) return this.missionTarget();
    if (this.waypoint) return this.waypoint;
    if (this.mode !== 'free') return null;
    const nm = this.nextMission;
    return nm ? nm.at : null;
  }

  // ---------- shop ----------
  buy(kind, i) {
    const list = kind === 'deck' ? SHOP.decks : SHOP.looks, it = list[i]; if (!it) return false;
    const own = kind === 'deck' ? 'decks' : 'looks';
    if (!(this.save[own] >> i & 1)) {
      if (it.cost < 0 || this.save.cash < it.cost) { this.emit('refuse', { what: 'cash' }); return false; }
      this.save.cash -= it.cost; this.save[own] |= 1 << i; this.emit('buy', { kind, i });
    }
    this.save[kind] = i; this.dirty = true; this.applyPerks();
    this.emit('equip', { kind, i });
    return true;
  }

  // ---------- missions ----------
  startMission(i, fromStep = 0) {
    const def = typeof i === 'number' ? MISSIONS[i] : i; if (!def) return;
    this.endMissionCleanup();
    this.heat.purge(); this.heat.clear(false);
    this.health = T.healthMax; this.out = null;
    const fails = this.fails[def.id] || 0, ease = this.opts.assist?.soft ? 0.8 : 1;
    const m = this.mission = { def, i: -1, step: null, t: 0, n: 0, need: 0, clock: def.limit ? def.limit * (1 + Math.min(0.3, fails * 0.1)) / ease : 0, cars: [], ease: Math.max(0.7, 1 - fails * 0.1) * ease, cp: fromStep };
    this.heat.pressure = Math.max(0.85, m.ease);
    this.heat.enabled = !def.calm;
    for (const s of this.smash) Object.assign(s, { down: false, x: s.ox, y: s.oy, z: s.oz, spin: 0, t: 0 });
    this.place(def.start.x, def.start.z, def.start.yaw);
    this.player.fizz = Math.max(this.player.fizz, 50);
    this.traffic.avoid = def.calm ? (x, z) => Math.abs(z) < 8 && x > -100 && x < 30 : null;
    this.populate();
    this.emit('missionStart', { m: def });
    if (fromStep > 0) {
      // resume from a checkpoint with the heat that step expects
      let at = def.start;
      for (let k = 0; k < fromStep; k++) { const s = def.steps[k]; if (s.t === 'goto') at = { x: s.x, z: s.z, yaw: def.start.yaw }; if (s.t === 'heat') { this.heat.floor = s.floor || 0; this.heat.set(s.stars); } }
      const nx = def.steps[fromStep], tg = nx.x !== undefined ? nx : nx.mark || at;
      this.place(at.x, at.z, Math.atan2(tg.x - at.x, tg.z - at.z) || 0);
      if (m.clock) m.clock *= 0.75;
      m.i = fromStep - 1; this.populate();
    }
    this.advance();
  }
  endMissionCleanup() {
    if (this.mission) for (const c of this.mission.cars) { if (this.player.car === c) this.player.endSkitch(false); this.traffic.remove(c); }
    this.mission = null; this.traffic.avoid = null; this.heat.enabled = this.mode === 'free'; this.heat.pressure = 1; this.heat.floor = 0;
  }
  abandon() { this.endMissionCleanup(); this.heat.clear(false); this.emit('missionEnd'); }
  count() { const m = this.mission; m.n++; this.emit('progress', { n: m.n, of: m.need }); if (m.n >= m.need) this.advance(); }

  advance() {
    const m = this.mission; if (!m) return;
    const prev = m.step;
    if (prev) {
      if (prev.drop) { this.emit('drop'); this.earn(10, 'tip'); }
      if (prev.t === 'skitch' && prev.hold) { const c = m.car; if (this.player.car === c) this.player.endSkitch(true); if (c) { c.target = false; c.keep = false; c.loop = null; c.cruise = 8; } this.emit('grabbed'); }
      if (prev.t !== 'heat') this.emit('stepDone');
    }
    m.i++; m.n = 0; m.st = 0;
    if (m.i >= m.def.steps.length) { this.pass(); return; }
    const st = m.step = m.def.steps[m.i];
    const q = this.opts.quick ? 0.1 : 1;
    m.need = st.t === 'do' ? (this.opts.quick ? 1 : st.n) : st.t === 'smash' ? Math.max(1, Math.round(st.n * q)) : st.t === 'score' || st.t === 'combo' ? Math.round(st.n * m.ease * q / 50) * 50 || 50 : st.t === 'skitch' ? st.sec : 0;
    if (st.limit) m.stepClock = st.limit; else m.stepClock = 0;
    if (st.say) this.emit('say', { who: st.say[0], text: st.say[1] });
    if (st.fizz) this.player.fizz = Math.max(this.player.fizz, st.fizz);
    if (st.calm) { this.heat.clear(false); this.heat.enabled = false; }
    if (st.spawn) this.spawnMissionCar(st.spawn);
    if (st.t === 'heat') { this.heat.enabled = true; this.heat.floor = st.floor || 0; this.heat.set(st.stars); this.advance(); return; }
    if (st.t === 'evade') this.heat.floor = 0;
    if (st.finale) { this.heat.purge(); this.heat.clear(false); this.heat.enabled = false; this.player.fizz = 100; if (m.clock) m.clock = Math.max(m.clock, 60); }
    // mid-mission checkpoints
    if (m.def.steps.length > 5 && m.i >= 3 && st.t === 'goto' && prev && prev.t === 'goto') m.cp = m.i;
    if (st.t === 'gap' && m.i > 0 && m.def.steps[m.i - 1].t === 'goto') m.cp = m.i;
    this.gpsT = 0;
    this.emit('step', { step: st });
  }
  spawnMissionCar(s) {
    const a = nodeAt(...s.from), b = nodeAt(...s.to), e = a.edges.find(q => q.b === b);
    const c = this.traffic.spawnOn(e, e.len * s.at, s.kind, { keep: true, cruise: s.cruise || 9, ignoreSignals: true, noYield: true, target: !!s.target, helper: !s.target, col: 1 });
    c.path = (s.path || s.loop || []).map(n => nodeAt(...n));
    if (s.loop) c.loop = s.loop.map(n => nodeAt(...n));
    if (s.target) { c.skitchMax = 3; c.skitchName = 'Evidence Tampering'; c.siren = true; }
    for (const o of [...this.traffic.cars]) if (o !== c && dist2(o.x, o.z, c.x, c.z) < 30) this.traffic.remove(o);
    this.mission.car = c; this.mission.cars.push(c);
    return c;
  }
  missionTarget() {
    const m = this.mission, st = m.step, p = this.player; if (!st) return null;
    switch (st.t) {
      case 'goto': return st;
      case 'do': return st.mark || null;
      case 'gap': return st.mark;
      case 'score': return dist2(st.zone.x, st.zone.z, p.x, p.z) > st.zone.r ? st.zone : null;
      case 'skitch': { if (p.mode === 'skitch') return null; if (m.car && !m.car.dead && (m.car.target || dist2(m.car.x, m.car.z, p.x, p.z) < 80)) return m.car; let b = null, bd = 1e9; for (const c of this.traffic.cars) { const d = dist2(c.x, c.z, p.x, p.z); if (c.ai === 'lane' && d < bd) { bd = d; b = c; } } return b; }
      case 'smash': { let b = null, bd = 1e9; for (const s of this.smash) if (!s.down && s.kind === 'sign') { const d = dist2(s.x, s.z, p.x, p.z); if (d < bd) { bd = d; b = s; } } return b; }
    }
    return null;
  }
  updateMission(dt) {
    const m = this.mission, st = m.step, p = this.player;
    m.t += dt; m.st += dt;
    if (m.clock) { const b = Math.ceil(m.clock); m.clock -= dt; if (m.clock < 10 && Math.ceil(m.clock) !== b) this.emit('tick'); if (m.clock <= 0) { this.fail(m.def.id === 'drive' ? 'The chips went cold.' : 'You ran out of time.'); return; } }
    if (m.stepClock) { m.stepClock -= dt; if (m.stepClock <= 0) { this.fail('The live cross ended before you hit the score.'); return; } }
    if (m.st > 40 && !m['hint' + m.i] && st.hint) { m['hint' + m.i] = 1; this.emit('hint', { hint: st.hint }); }
    const c = m.car;
    if (c && c.loop && c.path.length < 2) c.path.push(...c.loop);
    switch (st.t) {
      case 'goto':
        if (c && c.helper && st.spawn) c.cruise = dist2(c.x, c.z, p.x, p.z) > 25 ? 3 : 8;
        if (dist2(st.x, st.z, p.x, p.z) < st.r) this.advance();
        break;
      case 'do':
        if (st.what === 'boost') { p.fizz = Math.max(p.fizz, 30); if (p.boosting) this.count(); }
        break;
      case 'skitch': {
        const on = p.mode === 'skitch' && (st.any || p.car === c);
        if (on) { m.n += dt; if (m.n >= m.need) { this.advance(); return; } }
        if (c && !c.dead) {
          const d = dist2(c.x, c.z, p.x, p.z), base = st.spawn?.cruise || 9;
          // rubber band so the chase stays a chase
          c.cruise = on ? base + 1 : d > 70 ? 3 : d > 35 ? base * 0.6 : d > 14 ? base * 0.85 : base;
          if (c.target && d > 160) c.cruise = 0; // wait up for a distant chaser
        }
        if (st.any && (!c || c.dead || dist2(c.x, c.z, p.x, p.z) > 90) && !on && m.st > 3) {
          if (c && !c.dead) this.traffic.remove(c);
          const near = this.traffic.spawn(p.x, p.z, 15, 60, 'wagon');
          if (near) { Object.assign(near, { keep: true, helper: true, cruise: 8, ignoreSignals: true, noYield: true }); m.car = near; m.cars.push(near); }
          m.st = 0;
        }
        break;
      }
      case 'evade': if (!this.heat.stars) this.advance(); break;
      case 'gap':
        if (st.retry && p.mode === 'ride') {
          m.far = p.z > -18 || Math.abs(p.x - st.retry.x) > 14 ? (m.far || 0) + dt : 0;
          if (m.far > 2.5) { m.far = 0; this.place(st.retry.x, st.retry.z, st.retry.yaw); p.fizz = 100; this.emit('toast', { text: 'One more take. Hit the ramp!' }); }
        }
        break;
    }
  }
  pass() {
    const m = this.mission, def = m.def, i = MISSIONS.indexOf(def);
    const first = i === this.save.done;
    const pay = first ? def.reward : Math.round(def.reward / 4);
    const fast = m.t < def.par;
    this.endMissionCleanup(); this.heat.clear(false); this.heat.purge();
    if (first) this.save.done = i + 1;
    if (this.save.done >= MISSIONS.length) { this.save.decks |= 1 << 6; this.save.looks |= 1 << 7; }
    this.earn(pay + (fast ? 50 : 0), 'mission');
    this.cheerT = 2.5; this.dirty = true; delete this.fails[def.id];
    this.emit('passed', { m: def, i, pay, bonus: fast ? 50 : 0, time: m.t, first });
  }
  fail(why) {
    const m = this.mission; if (!m) return;
    this.fails[m.def.id] = (this.fails[m.def.id] || 0) + 1;
    const i = MISSIONS.indexOf(m.def), cp = m.cp;
    this.endMissionCleanup(); this.heat.purge(); this.heat.clear(false);
    this.lastFail = { i, cp };
    this.emit('failed', { m: m.def, i, cp, why });
  }
}
