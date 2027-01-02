// People and props on stage.
import { T } from './tuning.js';
import { CAST } from './vocab.js';
import { clip } from './clips.js';
import { clamp, damp, turn, wrap, approach, smooth } from './util.js';

export const EASE = {
  linear: t => t, inOut: smooth, out: t => 1 - (1 - t) ** 3, in: t => t * t * t,
  back: t => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  elastic: t => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1),
};
const LOW = { sit: 0.78, drive: 0.78, ride: 0.8, kneel: 0.68, crouch: 0.62, sneak: 0.75, cower: 0.7, lie: 0.2, sleep: 0.2, faint: 0.2, crawl: 0.3, beg: 0.68, tied: 0.75, play: 0.6, organ: 0.78, eat: 0.78, lounge: 0.7, sitGround: 0.5, carried: 0.25 };

export class Actor {
  constructor(g, id, cast, o = {}) {
    const [kind, costume = ''] = cast.split(':');
    const def = CAST[kind] || CAST.extra;
    Object.assign(this, { g, id, kind, costume: costume || def.c[0], def, name: o.name || def.name, isActor: true });
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0;
    this.scale = o.scale || 1; this.h = def.h * this.scale; this.r = (o.r || T.bodyR) * (def.wide || 1) * Math.min(1.3, this.scale);
    this.loop = o.pose || 'idle'; this.act = null; this.actN = 0;
    this.lookAt = null; this.faceTo = null; this.mood = null; if (o.mood) this.feel(o.mood); this.talk = null; this.hear = null;
    this.held = { R: o.held || null, L: o.heldL || null };
    this.fx = { ...(o.fx || {}) }; this.st = { ...(o.st || {}) };
    this.visible = o.visible !== false; this.solid = o.solid ?? !def.fixed; this.fixed = !!o.fixed || !!def.fixed;
    this.hp = this.maxHp = o.hp || 100; this.alive = true; this.team = o.team || 'none';
    this.path = null; this.leader = null; this.attach = null; this.data = o.data || {}; this.o = o;
    this.gait = o.gait || null; this.pace = o.pace || 1; this.seed = o.seed ?? g.rand();
    if (kind === 'helmet' && this.st.visor === undefined) this.st.visor = 0; // 0 down, 1 up
  }
  get eye() { return this.along(0.93); }
  get chest() { return this.along(0.72); }
  get head() { return this.along(1); }
  // A point up the body, leaning back with positive pitch.
  along(k) {
    const u = this.h * k * (LOW[this.loop] || 1) + (this.seat || 0);
    if (!this.pitch) return { x: this.x, y: this.y + u, z: this.z };
    const b = u * Math.sin(this.pitch);
    return { x: this.x - Math.sin(this.yaw) * b, y: this.y + u * Math.cos(this.pitch), z: this.z - Math.cos(this.yaw) * b };
  }
  // A point relative to the body: right, up, forward.
  rel(r = 0, u = 0, f = 0) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { x: this.x + s * f - c * r, y: this.y + u, z: this.z + c * f + s * r }; }
  dist(t) { const p = this.g.pos(t); return Math.hypot(p.x - this.x, p.z - this.z); }

  place(t, yaw) {
    const p = this.g.spot(t); this.stop(); this.x = p.x; this.y = p.y; this.z = p.z;
    if (yaw !== undefined) this.yaw = yaw; else if (p.yaw !== undefined) this.yaw = p.yaw;
    this.faceTo = null; this.cut = (this.cut || 0) + 1; return this;
  }
  // Walk to a target or along a list of them. Resolves on arrival.
  go(t, o = {}) {
    if (typeof o === 'number') o = { speed: o };
    this.stop(); this.leader = null;
    const list = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] !== 'number') ? t : [t];
    let pts = [], cur = { x: this.x, y: this.y, z: this.z }, last;
    for (const q of list) {
      last = this.g.spot(q);
      const seg = o.direct || this.fixed ? [{ x: last.x, z: last.z }] : this.g.world.path(cur, last);
      pts.push(...seg); cur = { x: last.x, y: last.y, z: last.z };
    }
    if (o.near && pts.length) { // stop short of the target
      const e = pts[pts.length - 1], s = pts[pts.length - 2] || this, d = Math.hypot(e.x - s.x, e.z - s.z) || 1, k = Math.max(0, d - o.near) / d;
      pts[pts.length - 1] = { x: s.x + (e.x - s.x) * k, z: s.z + (e.z - s.z) * k };
    }
    return this.g.promise(res => { this.path = { pts, i: 0, speed: (o.speed || T.walkMps) * this.pace, res, end: o.face ?? last.yaw, stuck: 0, then: o.then }; if (this.g.skipping || (this.g.quick && !this.g.activity && !o.real)) this.finish(); });
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { speed: T.runMps * 1.15, ...o }); }
  hurry(t, o = {}) { return this.go(t, { speed: 2.8, ...o }); }
  finish() {
    const P = this.path; if (!P) return; const e = P.pts[P.pts.length - 1];
    this.x = e.x; this.z = e.z; if (!this.fixed) this.y = this.g.world.ground(e.x, e.z, this.y + 1);
    if (P.end !== undefined) this.face(P.end, true);
    this.path = null; this.speed = 0; this.vx = this.vz = 0; P.res();
  }
  stop() { if (this.path) { const r = this.path.res; this.path = null; r(); } this.vx = this.vz = 0; return this; }
  follow(leader, gap = T.followGapM, side = 0) { this.stop(); this.leader = leader ? this.g.thing(leader) : null; this.gap = gap; this.side = side; this.repath = 0; this.fpts = null; return this; }
  face(t, now) {
    if (t === 'cam') t = this.feed ? this.feed.cam.pos : this.g.cam.pos;
    const p = typeof t === 'number' ? null : this.g.pos(t);
    if (p && Math.hypot(p.x - this.x, p.z - this.z) < 0.05) return this;
    const yaw = p ? Math.atan2(p.x - this.x, p.z - this.z) : t;
    if (now || this.g.skipping) { this.yaw = yaw; this.faceTo = null; } else this.faceTo = yaw;
    return this;
  }
  look(t) { this.lookAt = t == null ? null : t === 'cam' ? 'cam' : this.g.thing(t, true) || this.g.pos(t); this.autoLook = false; return this; }
  pose(loop) { this.loop = loop || 'idle'; if (this.act?.hold) this.act = null; return this; }
  // Play a one-shot. o: { speed, hold, upper, loop }
  do(name, o = {}) {
    const c = clip(name), speed = o.speed || 1;
    if (this.act?.res) this.act.res();
    return this.g.promise(res => {
      this.act = { name, t: 0, d: c.d, hit: c.hit, speed, n: ++this.actN, hold: !!o.hold, upper: !!o.upper, loop: !!o.loop, down: o.hold === false ? null : c.down, res };
      if (this.g.skipping || o.loop || (this.g.quick && !this.g.activity && !o.real)) { this.endAct(); }
    });
  }
  endAct() {
    const a = this.act; if (!a) return;
    const r = a.res; a.res = null;
    if (!a.loop) { if (a.down) { this.loop = a.down; this.act = null; } else if (a.hold) a.t = a.d; else this.act = null; }
    r?.();
  }
  feel(mood, k = 2) { this.mood = mood ? (typeof mood === 'object' ? mood : { mood, k }) : null; this.moodT = 0; return this; }
  hold(item, hand = 'R') { this.held[hand] = item || null; return this; }
  set(k, v = 1) { if (typeof k === 'object') Object.assign(this.st, k); else this.st[k] = v; return this; }
  // Ease numeric state, e.g. a.tween({ visor: 1 }, 0.3)
  tween(st, dur = 0.4, ease) { const a = {}; for (const k in st) a[k] = +this.st[k] || 0; return this.g.tween(dur, u => { for (const k in st) this.st[k] = a[k] + (st[k] - a[k]) * u; }, ease); }
  effect(k, v = 1) { this.fx[k] = v; return this; }
  show(v = true) { this.visible = v; return this; }
  hide() { return this.show(false); }
  wear(costume) { this.costume = costume; return this; }
  // Ride along with a prop or actor at a local offset.
  ride(on, x = 0, y = 0, z = 0, yaw = 0) { this.attach = on ? { on: this.g.thing(on), x, y, z, yaw } : null; if (on) { this.stop(); this.fixed = true; this.syncRide(); } else this.fixed = !!this.o.fixed; return this; }
  syncRide() { const A = this.attach, p = A.on, s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.x = p.x + A.x * c + A.z * s; this.z = p.z - A.x * s + A.z * c; this.y = p.y + A.y; this.yaw = p.yaw + A.yaw; }
  remove() { this.stop(); this.g.actors.delete(this.id); if (this.g.player === this) this.g.player = null; this.gone = true; }

  step(dt) {
    const W = this.g.world;
    if (this.act) { const a = this.act; if (a.t < a.d || a.loop) { a.t += dt * a.speed; if (a.t >= a.d && !a.loop) { a.t = a.d; this.endAct(); } } }
    if (this.attach) { this.syncRide(); this.speed = 0; return; }
    if (this.driven) return;
    let tvx = 0, tvz = 0;
    if (this.path) {
      const P = this.path; let q = P.pts[P.i], d = Math.hypot(q.x - this.x, q.z - this.z);
      while (d < T.arriveM && P.i < P.pts.length - 1) { q = P.pts[++P.i]; d = Math.hypot(q.x - this.x, q.z - this.z); }
      if (d < Math.max(T.arriveM, this.speed * dt)) { this.finish(); }
      else { const sp = P.i === P.pts.length - 1 ? Math.min(P.speed, 0.6 + d * 3) : P.speed; tvx = (q.x - this.x) / d * sp; tvz = (q.z - this.z) / d * sp; P.stuck += dt; if (P.stuck > 40) this.finish(); }
    } else if (this.leader) {
      const L = this.leader; if (L.gone) this.leader = null;
      else {
        const d = this.dist(L);
        if (d > 30) this.place(L.rel(this.side, 0, -this.gap));
        else if (d > this.gap + (this.moving ? 0 : 0.8)) {
          this.moving = true; this.repath -= dt;
          if (this.repath <= 0 || !this.fpts) { this.repath = 0.5; this.fpts = W.path(this, this.side ? L.rel(this.side, 0, -0.5) : L); }
          let q = this.fpts[0]; if (this.fpts.length > 1 && Math.hypot(q.x - this.x, q.z - this.z) < 0.4) { this.fpts.shift(); q = this.fpts[0]; }
          const e = Math.hypot(q.x - this.x, q.z - this.z) || 1, sp = clamp((d - this.gap) * 1.8 + 1, 1, 6.5);
          tvx = (q.x - this.x) / e * sp; tvz = (q.z - this.z) / e * sp;
        } else { this.moving = false; this.fpts = null; }
      }
    } else if (this.ctl) { tvx = this.ctl.x; tvz = this.ctl.z; }
    const sp0 = Math.hypot(tvx, tvz), rate = (sp0 > 0.01 ? 1 / T.accelS : 1 / T.stopS) * Math.max(3, sp0, this.speed) * (this.ctl ? 1 : 0.6);
    this.vx = approach(this.vx, tvx, rate * dt); this.vz = approach(this.vz, tvz, rate * dt);
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!this.fixed && (this.ctl || this.leader) && this.solid) W.collide(this, this.r);
    if (!this.fixed) { const gy = W.ground(this.x, this.z, this.y); if (this.y > gy + 0.05 || this.vy > 0) { this.vy -= T.gravity * dt; this.y = Math.max(gy, this.y + this.vy * dt); if (this.y === gy) this.vy = 0; } else { this.y = damp(this.y, gy, 20, dt); this.vy = 0; } }
    const moved = Math.hypot(this.x - ox, this.z - oz) / (dt || 1);
    this.speed = this.path ? Math.hypot(this.vx, this.vz) : damp(this.speed, moved, 20, dt);
    if (sp0 > 0.2 && !this.strafe) { this.yaw = turn(this.yaw, Math.atan2(tvx, tvz), this.ctl ? T.turnPerS : T.actorTurnPerS * 1.4, dt); this.faceTo = null; }
    else if (this.faceTo !== null) { this.yaw = turn(this.yaw, this.faceTo, T.actorTurnPerS, dt); if (Math.abs(wrap(this.faceTo - this.yaw)) < 0.01) this.faceTo = null; }
  }
}

export class Prop {
  constructor(g, id, o = {}) {
    Object.assign(this, { g, id, isProp: true, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, visible: true });
    const M = g.models?.[o.model];
    this.model = o.model || null; this.shape = o.shape || null; this.size = o.size || M?.size || [1, 1, 1]; this.def = M || null; this.color = o.color;
    this.st = { ...(M?.st || {}), ...(o.st || {}) }; this.o = o; this.data = o.data || {}; this.temp = !!o.temp; this.attach = null;
    if (o.yaw !== undefined) this.yaw = o.yaw; if (o.pitch) this.pitch = o.pitch; if (o.roll) this.roll = o.roll;
    if (o.scale) this.scale = o.scale; if (o.visible === false) this.visible = false;
    const at = o.at ?? o.pos; if (at) { const p = g.spot(at); this.x = p.x; this.y = p.y; this.z = p.z; if (o.yaw === undefined && p.yaw !== undefined) this.yaw = p.yaw; }
    if (o.solid) this.solidify();
  }
  solidify(on = true) {
    if (this.col) { this.g.world.remove(this.col); this.col = null; }
    if (on) { const [w, h, d] = this.size.map(v => v * this.scale); this.col = this.g.world.add(this.o.solid === 'round' ? { cyl: [this.x, this.z, w / 2], y0: this.y - 1, y1: this.y + h } : { box: [this.x, this.z, w, d], yaw: this.yaw, y0: this.y - 1, y1: this.y + h, cam: h > 1.5 }); }
    return this;
  }
  rel(r = 0, u = 0, f = 0) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { x: this.x + s * f - c * r, y: this.y + u, z: this.z + c * f + s * r }; }
  // Forward, up and right in full 3D (yaw, then pitch up, then roll).
  get fwd() { const cp = Math.cos(this.pitch); return { x: Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * cp }; }
  // A named point on the model, in the world. Model +x is to the left.
  mark(n) { const m = this.def?.marks?.[n]; if (!m) return { x: this.x, y: this.y, z: this.z }; const s = this.scale; return this.rel(-m[0] * s, m[1] * s, m[2] * s); }
  tween(st, dur = 0.5, ease) { return this.move({ st }, dur, ease); }
  place(t, yaw) { const p = this.g.spot(t); this.x = p.x; this.y = p.y; this.z = p.z; if (yaw !== undefined) this.yaw = yaw; else if (p.yaw !== undefined) this.yaw = p.yaw; if (this.col) this.solidify(); this.cut = (this.cut || 0) + 1; return this; }
  set(k, v = 1) { if (typeof k === 'object') Object.assign(this.st, k); else this.st[k] = v; return this; }
  show(v = true) { this.visible = v; if (this.col) { this.col.off = !v; this.g.world.grid = null; } return this; }
  hide() { return this.show(false); }
  // Animate any of x y z yaw pitch roll scale, `to` a target, or numeric st values under `st`.
  move(to, dur = 1, ease = 'inOut') {
    const a = {}, b = {};
    if (to.to !== undefined || Array.isArray(to)) { const p = this.g.spot(Array.isArray(to) ? to : to.to); Object.assign(b, { x: p.x, y: p.y, z: p.z }); }
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'scale']) if (to[k] !== undefined) b[k] = to[k];
    const arc = to.arc || 0; if (arc && b.y === undefined) b.y = this.y;
    for (const k in b) a[k] = this[k];
    const sa = {}, sb = to.st || {}; for (const k in sb) sa[k] = this.st[k] || 0;
    return this.g.tween(dur, u => {
      for (const k in b) this[k] = a[k] + (b[k] - a[k]) * u;
      if (arc) this.y += Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) * arc;
      for (const k in sb) this.st[k] = sa[k] + (sb[k] - sa[k]) * u;
    }, ease).then(() => { if (this.col) this.solidify(); return this; });
  }
  face(t) { const p = this.g.pos(t); this.yaw = Math.atan2(p.x - this.x, p.z - this.z); return this; }
  aimAt(t) { const p = this.g.pos(t), dx = p.x - this.x, dy = p.y - this.y, dz = p.z - this.z; this.yaw = Math.atan2(dx, dz); this.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return this; }
  ride(on, x = 0, y = 0, z = 0, yaw = 0) { this.attach = on ? { on: this.g.thing(on), x, y, z, yaw } : null; return this; }
  remove() { if (this.col) this.g.world.remove(this.col); this.g.props.delete(this.id); this.gone = true; }
  step() { if (this.attach) { const A = this.attach, p = A.on, s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.x = p.x + A.x * c + A.z * s; this.z = p.z - A.x * s + A.z * c; this.y = p.y + A.y; this.yaw = p.yaw + A.yaw; } }
}
