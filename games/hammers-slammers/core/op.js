// The joint operation as one commander sees it. Mirrors the shared battle into a Sim.
import { N, FOES, initial, presence, tick, reduce, blankState } from './net.js';
import { Sim } from './sim.js';
import { World } from './world.js';
import { damp, wrap } from './util.js';

export const OP_MAP = { seed: 2704, map: 'hills' };

// Offline stand-in for the hub.
export class LocalHub {
  constructor(seed = 11) { this.w = initial(seed); this.now = 1000; this.prev = null; this.seat = 1; presence(this.w, [{ seatId: 1, online: true }], this.now); }
  step(dt, s) { this.now += dt * 1000; const c = { ...s, p: [...s.p], h: [...s.h] }; reduce(this.w, c, this.prev, { seatId: 1, now: this.now }); this.prev = c; tick(this.w, this.now); return this.w; }
}

export function opWorld() {
  const W = new World(OP_MAP.seed, OP_MAP.map, 4, {});
  const c = W.stops[2]; W.center = { x: c.x, z: c.z };
  // clear a broad killing ground around the firebase
  for (const o of W.solids) if (Math.hypot(o.x - c.x, o.z - c.z) < 90) o.alive = false;
  W.trees = W.trees.filter(t => Math.hypot(t.x - c.x, t.z - c.z) > 200);
  return W;
}

export class Operation {
  constructor(o = {}) {
    const W = this.world = o.world || opWorld(); this.c = W.center;
    this.m = { id: 'op', index: -1, title: 'Joint operation', seed: OP_MAP.seed, map: OP_MAP.map, sky: 'dusk', camo: 'standard', foe: 'Assault force', veh: 'tank', vehName: 'Anvil', a4: true, allies: [], opts: {}, dmgK: 0.8, rateK: 0.8, foeK: 1, noSurrender: true, moon: 0.7,
      phases: [{ k: 'op', goal: 'Hold the firebase', x: this.c.x, z: this.c.z, foes: {} }] };
    const S = this.sim = new Sim(this.m, { world: W, respawn: true, difficulty: o.difficulty, god: o.god, allyNet: true, seed: o.seed ?? 5 });
    S.onNetDamage = (u, amt) => this.hit(u, amt);
    this.base = S.spawn('outpost', 0, this.c.x, this.c.z); this.base.name = 'Firebase'; this.base.guns = []; this.base.safe = true; this.base.remote = true;
    this.place(o.seat || 1);
    this.map = new Map(); this.events = []; this.score = 0; this.bots = [];
    this.bind(o.state || blankState());
  }
  place(seat) {
    const a = seat * 1.05, P = this.sim.player;
    P.x = this.c.x + Math.cos(a) * 40; P.z = this.c.z + Math.sin(a) * 40; P.yaw = P.tyaw = Math.atan2(-Math.cos(a), -Math.sin(a)); P.y = this.sim.groundAt(P);
    this.sim.cp = { x: P.x, z: P.z, yaw: P.yaw };
  }
  bind(state) {
    this.state = state; state.z = N.opZone; state.r = 0; state.h = [0, 0, 0, 0, 0, 0];
    this.round = 0; this.wave = 0; this.st = -1; this.dealt = new Map(); this.order = []; this.view = null;
    for (const u of this.map.values()) { u.alive = false; u.gone = true; }
    this.map.clear();
  }
  // AI wingmen fill in when nobody else is here.
  setBots(n) {
    while (this.bots.length > n) { const b = this.bots.pop(); b.alive = false; b.gone = true; }
    while (this.bots.length < n) { const i = this.bots.length, a = 2 + i * 2.5; const b = this.sim.spawn(i ? 'car' : 'tank', 0, this.c.x + Math.cos(a) * 50, this.c.z + Math.sin(a) * 50); b.ally = true; b.ai.mode = 'follow'; b.ai.slot = [i ? 30 : -30, 10]; b.name = ['Blue Steel', 'Junebug'][i % 2]; b.hp = b.maxHp = 3000; this.bots.push(b); }
  }
  hit(u, amt) {
    const id = u.netId, tot = Math.min(N.maxCount, (this.dealt.get(id) || 0) + Math.max(1, Math.round(amt)));
    this.dealt.set(id, tot); u.hp = Math.max(1, u.hp - amt);
    this.order = [id, ...this.order.filter(q => q !== id)].slice(0, 3);
    for (let i = 0; i < 3; i++) { const q = this.order[i] || 0; this.state.h[i * 2] = q; this.state.h[i * 2 + 1] = q ? this.dealt.get(q) : 0; }
  }
  sync(w, me, now) {
    const O = w?.op; if (!O) return;
    this.view = O; this.now = now;
    const seat = w.seats.find(s => s.id === me); if (seat) this.score = seat.score;
    if (O.r !== this.round) {
      this.round = O.r; this.state.r = O.r; this.state.h = [0, 0, 0, 0, 0, 0]; this.dealt.clear(); this.order = []; this.wave = 0; this.st = 0;
      for (const u of this.map.values()) { u.alive = false; u.gone = true; } this.map.clear();
      const P = this.sim.player; if (P.alive) { P.hp = P.maxHp; P.wear = [0, 0, 0]; }
      this.events.push({ t: 'round', depth: O.depth });
    }
    if (O.wave !== this.wave) { this.wave = O.wave; if (O.wave) this.events.push({ t: 'wave', n: O.wave }); }
    if (O.st !== this.st) { this.st = O.st; if (O.st) this.events.push({ t: O.st === 1 ? 'won' : 'lost', score: this.score }); }
    this.base.hp = O.hp; this.base.maxHp = O.max;
    const live = new Set(), S = this.sim;
    for (const [id, t, hp, max, x, z, yaw, tgt] of O.foes) {
      live.add(id); const wx = this.c.x + x, wz = this.c.z + z;
      let u = this.map.get(id);
      if (!u) { u = S.spawn(FOES[t][0], 1, wx, wz, yaw); u.x = wx; u.z = wz; u.netId = id; u.noSurrender = true; u.group = 0; u.ai.mode = 'attack'; u.puppet = { x: wx, z: wz, vx: 0, vz: 0, yaw, at: S.time }; this.map.set(id, u); }
      const q = u.puppet, dt = S.time - q.at;
      if (dt > 0.05) { q.vx = damp(q.vx, (wx - q.x) / dt, 6, dt); q.vz = damp(q.vz, (wz - q.z) / dt, 6, dt); q.at = S.time; }
      q.x = wx; q.z = wz; q.yaw = yaw; q.tgt = tgt === me || (!tgt && id % 2) ? S.player : this.base;
      u.maxHp = max; u.hp = u.synced ? Math.min(hp, Math.max(u.hp, hp - 120)) : hp; u.synced = true;
    }
    for (const [id, u] of this.map) if (!live.has(id)) {
      this.map.delete(id);
      if (O.st === 2) { u.alive = false; u.gone = true; continue; }
      S.kill(u, this.dealt.has(id) ? S.player : { team: 0, def: {} });
    }
    const left = O.foes.length + O.queue.length;
    S.opInfo = { text: O.st === 1 ? 'Firebase held' : O.st === 2 ? 'Firebase overrun' : O.wave ? `Hold the firebase · wave ${O.wave} of ${N.waves}` : 'Take up positions', info: O.st ? 'Next operation shortly' : left ? `${left} left` : 'Regroup', hp: O.hp / O.max, prog: O.wave / N.waves, zone: 60 };
  }
  report() {
    const P = this.sim.player, s = this.state;
    s.p = [Math.round((P.x - this.c.x) * 10), Math.round((P.z - this.c.z) * 10), Math.round(wrap(P.yaw) * 100), Math.round(wrap(P.tyaw) * 100)];
    s.f = P.alive ? 1 : 0;
    return s;
  }
  update(dt) {
    const P = this.sim.player, dx = P.x - this.c.x, dz = P.z - this.c.z, d = Math.hypot(dx, dz);
    if (d > N.arena - 20) { P.x = this.c.x + dx / d * (N.arena - 20); P.z = this.c.z + dz / d * (N.arena - 20); }
    for (const b of this.bots) if (b.alive) b.hp = b.maxHp;
    this.sim.update(dt);
  }
}

// Other commanders on the same ground.
export class Peers {
  constructor(sim, origin = { x: 0, z: 0 }) { this.sim = sim; this.o = origin; this.map = new Map(); }
  sync(list) {
    const seen = new Set();
    for (const p of list) {
      const s = p.s; if (!(s.f & 1)) continue;
      seen.add(p.id); let u = this.map.get(p.id);
      const x = this.o.x + s.p[0] / 10, z = this.o.z + s.p[1] / 10;
      if (!u) { u = this.sim.spawn(s.f & 2 ? 'car' : 'tank', 0, x, z, s.p[2] / 100); u.remote = true; u.ghost = true; u.guns = []; u.name = p.name; u.color = p.color; u.peer = p.id; u.tyaw = s.p[3] / 100; this.map.set(p.id, u); }
      u.net = { x, z, yaw: s.p[2] / 100, tyaw: s.p[3] / 100 };
    }
    for (const [id, u] of this.map) if (!seen.has(id)) { u.alive = false; u.gone = true; this.map.delete(id); }
  }
  update(dt) {
    for (const u of this.map.values()) {
      const n = u.net, far = Math.hypot(n.x - u.x, n.z - u.z) > 80;
      const nx = far ? n.x : damp(u.x, n.x, 8, dt), nz = far ? n.z : damp(u.z, n.z, 8, dt);
      if (dt > 0) { u.vx = damp(u.vx, far ? 0 : (nx - u.x) / dt, 6, dt); u.vz = damp(u.vz, far ? 0 : (nz - u.z) / dt, 6, dt); }
      u.x = nx; u.z = nz; u.speed = Math.hypot(u.vx, u.vz);
      u.yaw = wrap(u.yaw + wrap(n.yaw - u.yaw) * Math.min(1, dt * 8)); u.tyaw = wrap(u.tyaw + wrap(n.tyaw - u.tyaw) * Math.min(1, dt * 10));
      u.y = this.sim.groundAt(u);
    }
  }
  clear() { this.sync([]); }
}
