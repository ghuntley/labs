// Leaflet Run: the Five Fishes post leaflets along St John Street before dawn.
// It wears the same shape as a Director so the stage and HUD can show it.
import { T } from './tuning.js';
import { World, clamp, wrap, dampAngle, dist2, mulberry } from './world.js';
import { Body, Walker } from './sim.js';
import { LAYOUT } from './layout.js';
import { NET, ACT, door, LocalRound } from '../net.js';

export const RUNNERS = ['gascoigne', 'miriam', 'luke', 'rolf', 'julian'];
const LANES = [[-1.5, -88, 14], [1.8, 10, -80], [0, -50, -5], [-2.2, -20, -92], [2.4, -60, 16]];
const START = i => ({ x: (i % 2 ? 5.4 : -5.4), z: -94 + (i >> 1) * 1.5, ry: 0 });

// Patrols keep to a timetable so every client sees them in the same place.
export function patrol(i, t, seed, level) {
  const [x, a, b] = LANES[i], len = Math.abs(b - a), sp = 1.5 + level * 0.18, leg = len / sp + 3;
  const u = (t + ((seed * (i + 3) * 7.31) % (leg * 2))) % (leg * 2), back = u >= leg, s = Math.min(len, (u % leg) * sp);
  const dir = Math.sign(b - a) * (back ? -1 : 1), z = (back ? b : a) + dir * s;
  const waiting = (u % leg) * sp > len;
  return { x: x + Math.sin(t * 0.2 + i) * 0.6, z, ry: (dir > 0 ? 0 : Math.PI) + Math.sin(t * 0.7 + i * 2) * (waiting ? 1.4 : 0.45), speed: waiting ? 0 : sp };
}

export class Run {
  constructor(hooks = {}, { bots = 2, seed = 7 } = {}) {
    this.h = hooks; this.mode = 'load'; this.sc = { set: 'street', look: 'night', music: 'tense', amb: 'night', place: 'St John Street, before dawn', me: ['gascoigne', 'start'], cast: {}, steps: [{ guards: [{ model: 'ssp' }, { model: 'grenadier' }, ...RUNNERS.map(model => ({ model }))] }] };
    this.w = new World(LAYOUT.street); this.look = 'night'; this.music = 'tense'; this.tags = new Set(); this.props = {}; this.fires = {}; this.fadeTo = 0;
    this.step = { k: 'stealth' }; this.dlg = null; this.overQ = []; this.overCur = null; this.cam = null; this.gait = 'walk'; this.time = 0; this.clock = 0;
    this.local = new LocalRound(bots + 1, seed); this.world = this.local.w; this.link = null; this.seat = 1; this.rand = mulberry(seed);
    this.doors = Array.from({ length: NET.doors }, (_, i) => { const p = door(i); return { i, p: this.w.free({ ...p, y: 0.12 }), done: false, label: 'Post a leaflet' }; });
    this.items = this.doors; this.me = this.actor('me', RUNNERS[0], START(0)); this.me.isMe = true;
    this.cast = { me: this.me }; this.ch_ = { alert: 0, guards: [], cool: 0 }; this.bots = []; this.nBots = bots;
    this.round = 0; this.mine = 0; this.score = 0; this.total = 0; this.sneak = false; this.camYaw = 0; this.safe = 0; this.goal = ''; this.got = 0; this.need = 8; this.limit = 0; this.assist = false;
  }
  emit(e, d) { this.h.on?.(e, d); }
  actor(id, model, p) { return { id, model, b: new Body({ ...p, y: this.w.height(p.x, p.z) }), anim: 'idle' }; }
  who(id) { return id === 'me' ? this.me : this.cast[id] || null; }
  pos(at) { return typeof at === 'string' && at[0] === '$' ? this.who(at.slice(1)).b : this.w.anchor(at); }
  get free() { return this.mode === 'play' && this.world.live; }
  start() { if (this.h.load) this.h.load(this.sc, () => this.begin()); else this.begin(); }
  begin() { this.mode = 'play'; this.emit('scene', this.sc); this.local.tick(this.clock); this.sync(this.world); }
  now() { return this.link ? this.link.now() : this.clock; }

  // Hand the round to the hub, or take it back.
  attach(link, w) { this.link = link; this.seat = link.seat; this.me.model = RUNNERS[(this.seat - 1) % 5]; this.clearBots(); this.round = 0; this.sync(w); }
  detach() { if (!this.link) return; this.link = null; this.seat = 1; this.me.model = RUNNERS[0]; this.local = new LocalRound(this.nBots + 1, 11); this.local.tick(this.clock); this.round = 0; this.sync(this.local.w); }
  clearBots() { for (const b of this.bots) { delete this.cast[b.id]; this.emit('uncast', b.id); } this.bots = []; }

  sync(w) {
    const prev = this.world; this.world = w;
    if (w.n !== this.round) {
      this.round = w.n; this.mine = 0; this.score = 0; this.ended = false; this.lureAt = 0; this.strikes = w.strikes; this.lastGot = w.got; this.ended = !w.live;
      this.spawn(); this.makeGuards(); this.makeBots(); if (w.live) this.emit('round', w);
    }
    this.got = w.got; this.need = w.need;
    if (this.link) this.muster(w.allies || []);
    for (const d of this.doors) d.done = !!((w.doors | this.mine) & (1 << d.i));
    if (w.got > this.lastGot) { if (w.by !== this.seat) this.emit('ally', w.by); this.lastGot = w.got; }
    if (w.strikes > this.strikes) { this.strikes = w.strikes; this.emit('strike', w.by === this.seat); }
    if (w.lure && w.lure.at !== this.lureAt) { this.lureAt = w.lure.at; this.lure = { x: w.lure.x / 10, z: w.lure.z / 10, until: w.lure.at + T.distractSec * 1000 }; this.emit('lure', this.lure); }
    if (!w.live && !this.ended) {
      this.ended = true;
      const mine = w.seats.find(s => s.seatId === this.seat)?.got || 0;
      this.score = Math.min(20000, mine * 100 + w.got * 25 + (w.won ? 500 + w.level * 150 + (NET.strikes - w.strikes) * 100 : 0));
      this.total += this.score; this.emit('roundEnd', { won: w.won, score: this.score, mine, got: w.got, need: w.need });
    }
    return prev;
  }
  spawn() { const p = START((this.seat - 1) % 5); this.me.b.place({ ...p, y: this.w.height(p.x, p.z) }); this.camYaw = 0; this.ch_.alert = 0; this.safe = 3; for (const g of this.ch_.guards) g.alert = 0; this.emit('retry'); }
  makeGuards() {
    for (const id in this.cast) if (this.cast[id].guard) { delete this.cast[id]; this.emit('uncast', id); }
    const n = Math.min(LANES.length, 3 + Math.floor(this.world.level / 2)); this.ch_.guards = [];
    for (let i = 0; i < n; i++) {
      const g = { id: i, ...patrol(i, 0, this.world.seed + this.world.n, this.world.level), alert: 0, sight: 12 + this.world.level };
      const a = this.cast['guard' + i] = this.actor('guard' + i, i % 2 ? 'grenadier' : 'ssp', g); a.guard = g; a.hold = 'flashlight'; this.ch_.guards.push(g);
    }
  }
  makeBots(n = this.link ? 0 : this.nBots) {
    this.clearBots();
    for (let i = 0; i < n; i++) { const b = this.actor('bot' + i, RUNNERS[(this.seat + i) % 5], START(i + 1)); b.n = i + 2; b.wait = 4 + i * 5; b.side = i % 2; this.cast[b.id] = b; this.bots.push(b); }
  }
  // The hub's allies for a player who came alone.
  muster(allies) { if (allies.length !== this.bots.length) this.makeBots(allies.length); this.bots.forEach((b, i) => { b.errand = allies[i]; }); }
  follow(o, dt) {
    const e = o.errand, d = this.doors[e.door]; o.anim = 'idle';
    if (!d || d.done || this.world.helped >= NET.allyMax) { o.b.speed = 0; o.anim = 'sneakIdle'; return; }
    if (o.goal !== d) { o.goal = d; const left = Math.max(2, (e.at - this.now()) / 1000 - 1); o.walker = new Walker(o.b, this.w.path(o.b, d.p), clamp(dist2(o.b, d.p) * 1.2 / left, 1.2, 4.5), true); }
    if (o.walker.update(this.w, dt)) { o.b.speed = 0; o.b.ry = d.p.x > 0 ? Math.PI / 2 : -Math.PI / 2; o.anim = 'reach'; }
  }

  sees(g, p, sneak) {
    const d = dist2(g, p), range = g.sight * (sneak ? T.sneakSightMul : 1) * (this.assist ? 0.75 : 1);
    if (d > range) return 0;
    if (Math.abs(wrap(Math.atan2(p.x - g.x, p.z - g.z) - g.ry)) > T.guardFovDeg * Math.PI / 360 && (sneak || d > T.guardHearM)) return 0;
    return this.w.clear(g, p, 1.2) ? 1.4 - d / range : 0;
  }

  update(dt, inp = {}) {
    if (this.mode !== 'play') return;
    this.time += dt; this.clock += dt * 1000;
    if (!this.link) { this.local.tick(this.clock); this.sync(this.local.w); }
    const w = this.world, now = this.now(), b = this.me.b, c = this.ch_;
    this.limit = Math.max(0, (w.end - now) / 1000);
    this.goal = w.live ? 'Post the leaflets before dawn' : w.won ? 'Every leaflet delivered' : w.strikes >= NET.strikes ? 'The alarm was raised' : 'Dawn came too soon';
    const t = (now - w.start) / 1000, lured = this.lure && now < this.lure.until;
    for (const g of c.guards) {
      const p = patrol(g.id, Math.max(0, t), w.seed + w.n, w.level);
      let tx = p.x, tz = p.z, ry = p.ry, sp = p.speed;
      if (lured && dist2(p, this.lure) < 24) { tx = this.lure.x; tz = this.lure.z; g.off = true; }
      if (g.off) {
        const d = Math.hypot(tx - g.x, tz - g.z), st = Math.min(d, 3 * dt);
        if (d > 0.8) { g.x += (tx - g.x) / d * st; g.z += (tz - g.z) / d * st; ry = Math.atan2(tx - g.x, tz - g.z); sp = 3; } else { sp = 0; ry = g.ry + dt; if (!lured) g.off = false; }
      } else { g.x = tx; g.z = tz; }
      if (g.alert > 0.3) ry = Math.atan2(b.x - g.x, b.z - g.z);
      g.ry = dampAngle(g.ry, ry, 6, dt); g.speed = sp;
      const a = this.cast['guard' + g.id]; Object.assign(a.b, { x: g.x, z: g.z, y: this.w.height(g.x, g.z), ry: g.ry, speed: sp });
    }
    if (!w.live) { b.move(this.w, 0, 0, 1, dt); this.focusItem = null; for (const o of this.bots) o.b.speed = 0; return; }

    if (inp.sneakToggle) { this.sneak = !this.sneak; this.emit('sneak', this.sneak); }
    let mx = inp.mx || 0, mz = inp.mz || 0;
    if (inp.mx === undefined) { const s = Math.sin(this.camYaw), co = Math.cos(this.camYaw), x = inp.x || 0, y = inp.y || 0; mx = s * y - co * x; mz = co * y + s * x; }
    b.move(this.w, mx, mz, this.sneak ? T.sneakMps * 1.3 : inp.run ? T.runMps : 2.6, dt);
    b.z = clamp(b.z, -98, 26);
    this.safe -= dt; c.cool -= dt;
    if (inp.alt && c.cool <= 0) {
      c.cool = T.distractCooldownSec; const x = clamp(b.x + Math.sin(this.camYaw) * 10, -6, 6), z = b.z + Math.cos(this.camYaw) * 10;
      if (this.link) this.link.lure(x, z); else this.local.lure(x, z, now);
    }
    let top = 0;
    for (const g of c.guards) {
      const s = this.safe > 0 || this.god ? 0 : this.sees(g, b, this.sneak);
      if (s > 0) { if (g.alert === 0) this.emit('ch', { e: 'notice' }); g.alert += s * T.detectPerSec * 0.8 * dt; } else g.alert = Math.max(0, g.alert - T.calmPerSec * dt);
      top = Math.max(top, g.alert);
    }
    c.alert = Math.min(1, top);
    if (top >= 1) { this.emit('ch', { e: 'spotted' }); if (this.link) this.link.caught(); else this.local.caught(now); this.spawn(); this.safe = 4; return; }

    this.focusItem = null; let bd = T.reachOutdoorM;
    for (const d of this.doors) { const k = dist2(b, d.p); if (!d.done && k < bd) { bd = k; this.focusItem = d; } }
    if (this.focusItem && inp.press) this.post(this.focusItem);
    for (const o of this.bots) if (o.errand) this.follow(o, dt); else this.think(o, dt);
  }
  post(d) {
    d.done = true; this.focusItem = null; this.me.b.ry = Math.atan2(d.p.x - this.me.b.x, d.p.z - this.me.b.z);
    if (this.link) { this.mine |= 1 << d.i; this.link.flush(); } else this.local.post(d.i, this.clock);
    this.emit('use', { it: d, remote: false, got: this.got, need: this.need });
  }
  think(o, dt) {
    if (o.wait > 0) { o.wait -= dt; o.b.speed = 0; return; }
    if (!o.goal || o.goal.done) {
      const taken = new Set(this.bots.map(x => x.goal));
      const opts = this.doors.filter(d => !d.done && !taken.has(d)).sort((p, q) => dist2(p.p, o.b) + (p.i % 2 === o.side ? 0 : 15) - dist2(q.p, o.b) - (q.i % 2 === o.side ? 0 : 15));
      o.goal = opts[Math.min(opts.length - 1, 1 + Math.floor(this.rand() * 3))]; if (!o.goal) { o.b.speed = 0; return; }
      o.walker = new Walker(o.b, this.w.path(o.b, o.goal.p), 1.7, true);
    }
    if (this.ch_.guards.some(g => dist2(g, o.b) < 9 && this.sees(g, o.b, false) > 0 || dist2(g, o.b) < 5)) { o.b.speed = 0; o.anim = 'sneakIdle'; o.hide = (o.hide || 0) + dt; if (o.hide < 6) return; } else o.hide = 0;
    o.anim = 'idle';
    if (o.walker.update(this.w, dt)) { this.local.post(o.goal.i, this.clock, o.n); o.goal.done = true; o.goal = null; o.wait = 9 + this.rand() * 8; }
  }
  markers() { return this.world.live ? this.doors.filter(d => !d.done).sort((p, q) => dist2(p.p, this.me.b) - dist2(q.p, this.me.b)).slice(0, 5).map(d => d.p) : []; }
  pose() { const b = this.me.b; return { round: this.round, mask: this.mine, b, act: this.sneak ? ACT.sneak : b.speed > 0.3 ? ACT.move : ACT.idle }; }
}

export function runPilot(r) {
  const inp = {}; if (!r.free) return inp;
  if (r.focusItem) { inp.press = true; return inp; }
  const t = r.markers()[0]; if (!t) return inp;
  const b = r.me.b, l = dist2(b, t) || 1; inp.mx = (t.x - b.x) / l; inp.mz = (t.z - b.z) / l; inp.run = true; return inp;
}
