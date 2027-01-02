// The co-op raid as seen from one deck. Mirrors the shared raid into a Course.
import { Course } from './course.js';
import { N, initial, presence, tick, reduce } from './net.js';

export const blankState = () => ({ z: 0, p: [0, 0, 0, 0], f: 0, l: 0, r: 0, d: 0, h: [0, 0], c: 0 });

// Offline stand-in for the hub, with two AI wingmen.
export class LocalHub {
  constructor(seed = 7, bots = 2) {
    this.w = initial(seed); this.now = 1000; this.prev = {}; this.bots = [];
    presence(this.w, [{ seatId: 1, online: true }, ...Array.from({ length: bots }, (_, i) => ({ seatId: 100 + i, online: true }))], this.now);
    for (let i = 0; i < bots; i++) this.bots.push({ id: 100 + i, name: ['Quine', 'Automatic Jack'][i % 2], s: { ...blankState(), z: N.raidZone }, t: i * 2 });
  }
  send(id, s) { const c = structuredClone(s); reduce(this.w, c, this.prev[id], { seatId: id, now: this.now }); this.prev[id] = c; }
  step(dt, mine) {
    this.now += dt * 1000; this.send(1, mine); tick(this.w, this.now);
    const R = this.w.raid;
    for (const b of this.bots) {
      b.t += dt; const s = b.s;
      s.p = [Math.round(Math.sin(b.t * 0.6 + b.id) * 1100), Math.round(Math.cos(b.t * 0.45 + b.id) * 500), 0, 0]; s.f = 1;
      if (R && R.st === 0) {
        s.r = R.r; b.acc = (b.acc || 0) + dt * 28; const n = Math.floor(b.acc); b.acc -= n;
        const f = R.foes[b.id % Math.max(1, R.foes.length)];
        if (f) s.h = [f[0], (s.h[0] === f[0] ? s.h[1] : 0) + n]; else s.d += n;
      }
      this.send(b.id, s);
    }
  }
}

export class Raid {
  constructor(state = blankState()) {
    this.state = state; state.z = N.raidZone; state.h = [0, 0]; state.c = 0;
    this.c = new Course('raid', { seed: 3 }); this.c.onHit = (t, n) => this.hit(t, n); this.c.onBit = t => { if (t.cache) state.c = t.cache; };
    this.map = new Map(); this.round = 0; this.layer = -1; this.st = -1; this.events = []; this.score = 0; this.view = null; this.down = 0; this.spawnT = 2;
    this.core = this.c.add({ type: 'core', s: 90, ahead: 90, x: 0, y: 0, r: 12, hp: 0, max: 1 });
  }
  // move between the local stand-in and the hub
  rebind(state) { state.z = N.raidZone; state.h = [0, 0]; state.c = 0; this.state = state; this.round = 0; this.layer = -1; this.st = -1; this.view = null; this.score = 0; for (const it of this.map.values()) it.dead = true; this.map.clear(); this.core.hp = 0; }
  hit(t, n) {
    const s = this.state;
    if (t.type === 'core') s.d = Math.min(N.maxCount, s.d + Math.round(n));
    else if (t.shared) { s.h = [t.shared, Math.min(100000, (s.h[0] === t.shared ? s.h[1] : 0) + Math.round(n))]; t.hp = Math.max(1, t.hp - n); }
  }
  sync(w, me) {
    const R = w?.raid; this.view = R; if (!R) return;
    const seat = w.seats.find(s => s.id === me); if (seat) this.score = seat.score;
    const c = this.c, d = c.def;
    if (R.r !== this.round) { this.round = R.r; this.state.r = R.r; this.state.h = [0, 0]; this.layer = -1; this.st = 0; this.events.push({ type: 'round', depth: R.depth }); }
    if (R.layer !== this.layer) { if (this.layer >= 0) this.events.push({ type: 'layer', layer: R.layer }); this.layer = R.layer; }
    if (R.st !== this.st) { this.st = R.st; if (R.st) this.events.push({ type: R.st === 1 ? 'won' : 'lost', score: this.score }); }
    this.core.max = R.max; this.core.left = R.hp; this.core.hp = R.foes.length || R.st ? 0 : R.hp; this.core.shield = R.foes.length > 0; this.core.hidden = R.st !== 0;
    const live = new Set();
    for (const [id, hp, k] of R.foes) {
      live.add(id); let it = this.map.get(id);
      if (!it) { it = c.add({ type: 'foe', shared: id, s: c.s + 150 + (k % 60), x: ((k % 100) / 50 - 1) * d.w * 0.8, y: (Math.floor(k / 10) / 50 - 1) * d.h * 0.8, r: 2.6, hp, max: hp, ph: k, shot: 1.5 + (k % 20) / 10, hold: 1 }); this.map.set(id, it); }
      it.hp = Math.min(it.hp, hp); it.net = hp;
    }
    for (const [id, k] of R.caches) {
      live.add(id);
      if (!this.map.has(id)) this.map.set(id, c.add({ type: 'bit', cache: id, gold: true, s: c.s + 200, x: ((k % 100) / 50 - 1) * d.w * 0.8, y: (Math.floor(k / 10) / 50 - 1) * d.h * 0.7, r: 2.6 }));
    }
    for (const [id, it] of this.map) if (!live.has(id)) {
      if (it.type === 'foe' && !R.st) { c.kills++; c.emit('kill', { it, pts: 200, combo: 1 }); }
      it.dead = true; this.map.delete(id);
    }
  }
  step(dt, inp) {
    const c = this.c;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { c.failed = false; c.hp = 100; c.safe = 2; this.events.push({ type: 'respawn' }); } inp = {}; if (c.failed) { c.s += c.speed * 0.5 * dt; c.t += dt; } }
    for (const it of this.map.values()) if (it.type === 'foe') { it.life = 0; const want = c.s + 55 + (it.ph % 30); it.hold = 1; it.s += (want - it.s) * Math.min(1, dt * 1.5); if (it.net) it.hp += (it.net - it.hp) * Math.min(1, dt * 2); }
    this.core.x = Math.sin(c.t * 0.3) * 4; this.core.y = Math.cos(c.t * 0.23) * 2;
    // loose data keeps the lane alive
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.st === 0) { this.spawnT = 3; const x = c.r.range(-12, 12), y = c.r.range(-6, 6); for (let i = 0; i < 5; i++) c.add({ type: 'bit', s: c.s + 220 + i * 9, x, y, r: 1.8 }); }
    if (!c.failed) c.step(dt, inp);
    if (c.failed && this.down <= 0) { this.down = 3; this.events.push({ type: 'down' }); }
    const s = this.state; s.p = [Math.round(c.x * 100), Math.round(c.y * 100), 0, 0]; s.f = (inp.fire ? 1 : 0) | (this.down > 0 ? 2 : 0);
  }
}
