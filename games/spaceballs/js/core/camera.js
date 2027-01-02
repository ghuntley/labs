// The director's camera: follow, framed coverage, scripted moves.
import { T } from './tuning.js';
import { EASE } from './actor.js';
import { clamp, damp, lerp, turn, wrap } from './util.js';

const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
const mix = (a, b, u) => V(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u));
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const len = a => Math.hypot(a.x, a.y, a.z);

// distance, look height as share of body, fov, for a 1.8 m figure
const FRAMES = { ecu: [0.75, 0.93, 30], close: [1.25, 0.9, 32], medium: [2.3, 0.8, 36], full: [4.6, 0.52, 40], wide: [8, 0.55, 48], low: [2.6, 0.85, 42], high: [3.6, 0.7, 40] };

export class Camera {
  constructor(g) {
    this.g = g; this.pos = V(0, 2, -5); this.at = V(0, 1, 0); this.fov = T.camFov; this.roll = 0; this.dof = 0; this.focus = 5;
    this.mode = 'follow'; this.yaw = 0; this.pitch = 0.22; this.opt = {}; this.s = null; this.from = null; this.blendT = 1; this.blendD = 0; this.cuts = 0; this.shakeK = 0; this.hand = 0; this.side = 1;
    this.out = { pos: V(), at: V(), fov: 50, roll: 0 };
  }
  reset() { const E = this.g.set?.shots?.est; if (E) { this.pos = this.g.pos(E.pos); this.at = this.g.pos(E.at); } else { this.pos = V(0, 2.2, -6); this.at = V(0, 1.2, 0); }
    this.mode = 'follow'; this.opt = {}; this.s = null; this.from = null; this.roll = 0; this.dof = 0; this.hand = 0; this.fov = T.camFov; this.snapNext = true; this.side = 1; this.zoom = 1; }
  P(t) { if (t && t.isActor) return t.chest; if (typeof t === 'string' && this.g.actors.has(t)) return this.g.actors.get(t).chest; return this.g.pos(t); }
  begin(mode, blend = 0) {
    if (blend > 0 && !this.g.skipping) { this.from = { pos: { ...this.pos }, at: { ...this.at }, fov: this.fov, roll: this.roll }; this.blendT = 0; this.blendD = blend; }
    else { this.from = null; this.cuts++; }
    this.mode = mode; this.snapNext = true; this.light = undefined;
  }
  // o: { dist, height, shoulder, yaw, pitch, fov, blend, fixed (lock yaw), min, max, lag, target, ahead }
  follow(o = {}) {
    this.opt = o; this.s = null; this.dof = 0; this.roll = 0;
    const p = this.subject();
    if (o.yaw !== undefined) this.yaw = o.yaw; else if (p && (this.mode !== 'follow' || o.behind)) this.yaw = p.yaw;
    this.pitch = o.pitch ?? 0.22; this.userT = 9;
    this.begin('follow', o.blend ?? 0);
    return this;
  }
  subject() { return this.opt.target ? this.g.thing(this.opt.target) : this.g.player; }
  // o: { pos, at, fov, roll, to:{pos,at,fov,roll}, dur, ease, blend, dof, track, rel, hand, orbit }
  // With `rel`, pos and at are [right, up, forward] from that thing.
  shot(o, more) {
    let name; if (typeof o === 'string') { const S = this.g.set.shots?.[o]; if (!S) throw new Error(`unknown shot "${o}" in set ${this.g.setId}`); name = o; o = { ...S, ...more }; }
    const rel = o.rel ? this.g.thing(o.rel) : null;
    const R = (v, isAt) => (rel && Array.isArray(v) ? () => rel.rel(v[0], v[1], v[2]) : typeof v === 'function' ? v : (isAt || o.track) && (v?.isActor || v?.isProp || (typeof v === 'string' && this.g.thing(v, true))) ? () => this.P(v) : (p => () => p)(this.P(v)));
    const s = { o, name, t: 0, dur: o.dur || 0, p0: R(o.pos), a0: R(o.at, true), f0: o.fov ?? 40, r0: o.roll || 0, ease: EASE[o.ease || 'inOut'] };
    if (o.to) { s.p1 = o.to.pos ? R(o.to.pos) : s.p0; s.a1 = o.to.at ? R(o.to.at, true) : s.a0; s.f1 = o.to.fov ?? s.f0; s.r1 = o.to.roll ?? s.r0; }
    this.s = s; this.dof = o.dof ?? 0; this.hand = o.hand || 0;
    this.begin('shot', o.blend || 0); this.aim(o); this.solve(0);
    return s.dur ? this.g.wait(s.dur) : Promise.resolve();
  }
  // Circle a subject. Angles in radians, 0 puts the camera on +z of the subject.
  orbit(t, o = {}) {
    const s = { o, t: 0, dur: o.dur || 4, orbit: t, ease: EASE[o.ease || 'inOut'] };
    this.s = s; this.dof = o.dof ?? 0; this.hand = 0; this.begin('shot', o.blend || 0); this.aim(o); s.on ||= this.g.thing(t, true); this.solve(0);
    return this.g.wait(s.dur);
  }
  // Hand the camera to code: fn(cam, dt) sets cam.pos, cam.at, cam.fov.
  drive(fn, blend = 0, o = {}) { this.s = { fn, o }; this.dof = o.dof ?? 0; this.roll = 0; this.hand = 0; this.begin('drive', blend); this.aim(o); fn(this, 0); return this; }
  // Who a shot is about and how they are lit. `light` is free-form data for the renderer, or false for none.
  aim(o) { this.light = o.light; if (o.subject) this.s.on = this.g.thing(o.subject, true); }
  // The thing this shot is about, if anyone said.
  get focusOn() { return this.mode === 'follow' ? this.subject() : this.s?.on || null; }

  // Frame an actor. kind: ecu close medium full wide low high ots two. o: { from (another actor), angle, side, push, dur, blend, fov }
  frame(t, kind = 'medium', o = {}) {
    const a = this.g.thing(t); if (!a) return Promise.resolve();
    const other = o.from ? this.g.thing(o.from, true) : null;
    const eye = a.isActor ? a.eye : this.P(a), h = a.isActor ? a.h : 1.8, k = clamp(h / 1.8, 0.7, 1.3) * (a.def?.wide > 1.2 ? 1.15 : 1);
    const facing = a.faceTo ?? a.yaw;
    let base = other ? Math.atan2(other.x - a.x, other.z - a.z) : facing + (a.st?.backwards ? Math.PI : 0);
    // seated people are covered from the front quarter
    if (other && a.isActor && ['sit', 'drive', 'ride', 'type', 'eat', 'tied', 'organ', 'lounge'].includes(a.loop) && kind !== 'two') { const d = wrap(base - a.yaw); if (Math.abs(d) > 0.9) { if (kind === 'ots') kind = 'medium'; base = a.yaw + Math.sign(d) * 0.5; o = { ...o, angle: o.angle ?? 0.1 }; } }
    else if (other && a.isActor && kind !== 'two' && !a.st?.backwards) { const d = wrap(base - facing); if (Math.abs(d) > 1.3) { if (kind === 'ots') kind = 'medium'; base = facing + Math.sign(d) * 0.5; o = { ...o, angle: o.angle ?? 0.1 }; } }
    const side = o.side ?? this.side;
    let pos, at, fov;
    const tall = this.g.aspect < 1 ? 1.25 : 1;
    if (kind === 'two' && other) {
      const e2 = other.isActor ? other.eye : this.P(other), mid = mix(eye, e2, 0.5), sep = Math.hypot(other.x - a.x, other.z - a.z);
      let ang = base + side * (Math.PI / 2 - (o.angle ?? 0.25));
      // two people side by side are seen from the front
      if (a.isActor && other.isActor) { const fx = Math.sin(facing) + Math.sin(other.yaw), fz = Math.cos(facing) + Math.cos(other.yaw); if (Math.hypot(fx, fz) > 1.4 && Math.cos(ang - Math.atan2(fx, fz)) < 0) ang = base - side * (Math.PI / 2 - (o.angle ?? 0.25)); }
      const d = Math.max(2.6, sep * 1.5 + 1.2) * tall * (this.g.aspect < 1 ? 1.5 : 1);
      at = V(mid.x, mid.y - 0.3, mid.z); fov = o.fov || 40;
      pos = this.free(at, ang, d, 0.05, side);
    } else if (kind === 'ots' && other) {
      const e2 = other.isActor ? other.eye : this.P(other), sep = Math.hypot(other.x - a.x, other.z - a.z) || 1;
      const ux = (other.x - a.x) / sep, uz = (other.z - a.z) / sep, off = 0.55 * side;
      pos = V(e2.x + ux * 0.9 + uz * off, e2.y + 0.08, e2.z + uz * 0.9 - ux * off); at = V(eye.x, eye.y - 0.12 * k, eye.z); fov = o.fov || 34;
      pos = this.pull(at, pos);
    } else {
      const [d0, hy, f0] = FRAMES[kind] || FRAMES.medium; fov = o.fov || f0;
      const ang = base + (o.angle ?? 0.45) * side, drop = (0.93 - hy) * h;
      at = V(eye.x, eye.y - drop, eye.z);
      const lift = kind === 'low' ? -0.9 * k : kind === 'high' ? 1.8 : 0.02, d = d0 * k * tall;
      pos = this.free(at, ang, d, lift, side, a.isActor ? facing + (a.st?.backwards ? Math.PI : 0) : undefined);
      // hemmed in, open the lens to keep the framing
      const got = Math.hypot(pos.x - at.x, pos.z - at.z);
      if (got < d * 0.85 && !o.fov) fov = Math.min(fov * 1.6, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * d / Math.max(got, 0.3)) * 180 / Math.PI);
    }
    const spec = { light: o.light, pos, at, fov, dof: o.dof ?? (kind === 'wide' || kind === 'full' ? 0.25 : T.dofK), blend: o.blend, hand: o.hand ?? 0.3, dur: o.dur };
    const push = o.push ?? 0.06;
    if (push) { spec.to = { pos: mix(pos, at, push) }; spec.dur = o.dur || 6; spec.ease = 'out'; }
    if (o.track) { const off = sub(at, this.P(a)), po = sub(pos, at); spec.at = () => { const c = this.P(a); return V(c.x + off.x, c.y + off.y, c.z + off.z); }; spec.pos = () => { const c = spec.at(); return V(c.x + po.x, c.y + po.y, c.z + po.z); }; delete spec.to; }
    const fixed = this.g.set?.shots?.[kind];
    if (fixed) { const p = this.shot({ ...fixed, blend: o.blend, light: o.light ?? fixed.light }); this.s.auto = !o.dur; this.s.kind = kind; this.s.on = a; this.s.with = other; return o.dur ? p : Promise.resolve(); }
    const p = this.shot(spec); this.s.auto = !o.dur; this.s.kind = kind; this.s.on = a; this.s.with = other;
    return o.dur ? p : Promise.resolve();
  }
  pull(at, pos) {
    const f = this.g.world.cast(at, pos, 'cam', 0.15);
    return f >= 1 ? pos : mix(at, pos, Math.max(0.15, f - 0.05));
  }
  // Find a clear vantage near the wanted angle. With `face`, the way the subject looks, stay in front of them.
  free(at, ang, d, lift, side, face) {
    let best = null, score = -1e9;
    for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.4, 3.14]) {
      const q = ang + da * side, want = V(at.x + Math.sin(q) * d, at.y + lift, at.z + Math.cos(q) * d);
      let f = this.g.world.cast(at, want, 'cam', 0.15), crowd = 0;
      // avoid other heads in the way
      for (const b of this.g.actors.values()) {
        if (!b.visible || b.feed || f < 0.3) continue; const e = b.eye; if (Math.hypot(e.x - at.x, e.z - at.z) < 0.5) continue;
        const u = clamp(((e.x - at.x) * (want.x - at.x) + (e.z - at.z) * (want.z - at.z)) / (d * d), 0, 1), r = Math.max(0.35, b.r || 0.3);
        if (u > 0.15 && Math.hypot(at.x + (want.x - at.x) * u - e.x, at.z + (want.z - at.z) * u - e.z) < r && at.y < e.y + 0.4 && at.y > b.y) crowd = 1;
      }
      let sc = Math.min(1, f * 1.15) - crowd * 0.45 - Math.abs(da) * 0.12;
      if (face !== undefined) { const off = Math.abs(wrap(q - face)); if (off > 1.5) sc -= 0.6 + (off - 1.5) * 0.4; }
      if (sc > score) { score = sc; best = want; }
      if (f >= 1 && !crowd && da === 0 && sc > 0.99) break;
    }
    const p = this.pull(at, best), gy = this.g.world.ground(p.x, p.z, at.y);
    if (this.g.world.base !== null && p.y < gy + 0.25) p.y = gy + 0.25;
    return p;
  }
  // A quick crash zoom, the house style for double takes.
  zoomTo(fov, dur = 0.25) { const s = this.s; if (this.mode === 'shot' && s && !s.orbit) { const f0 = this.fov; return this.g.tween(dur, u => { s.f0 = s.f1 = lerp(f0, fov, u); }, 'out'); } const f0 = this.fov; return this.g.tween(dur, u => { this.fovOver = lerp(f0, fov, u); }); }

  // Where a world point falls on screen, in -1..1 with y up. z < 0 is behind.
  project(p) {
    const f = sub(this.at, this.pos), fl = len(f) || 1, F = V(f.x / fl, f.y / fl, f.z / fl);
    let R = V(-F.z, 0, F.x); const rl = len(R) || 1; R = V(R.x / rl, 0, R.z / rl);
    const U = V(R.y * F.z - R.z * F.y, R.z * F.x - R.x * F.z, R.x * F.y - R.y * F.x), d = sub(p, this.pos);
    const z = d.x * F.x + d.y * F.y + d.z * F.z, a = this.g.aspect, fov = a < 1.3 ? Math.min(100, this.fov * lerp(1.45, 1, clamp((a - 0.45) / 0.85, 0, 1))) : this.fov, t = Math.tan(fov * Math.PI / 360);
    return { x: (d.x * R.x + d.z * R.z) / (z * t * a), y: (d.x * U.x + d.y * U.y + d.z * U.z) / (z * t), z };
  }
  // The world direction through a screen point.
  ray(x, y) {
    const f = sub(this.at, this.pos), fl = len(f) || 1, F = V(f.x / fl, f.y / fl, f.z / fl);
    let R = V(-F.z, 0, F.x); const rl = len(R) || 1; R = V(R.x / rl, 0, R.z / rl);
    const U = V(R.y * F.z - R.z * F.y, R.z * F.x - R.x * F.z, R.x * F.y - R.y * F.x), a = this.g.aspect, fov = a < 1.3 ? Math.min(100, this.fov * lerp(1.45, 1, clamp((a - 0.45) / 0.85, 0, 1))) : this.fov, t = Math.tan(fov * Math.PI / 360);
    const d = V(F.x + (R.x * x * a + U.x * y) * t, F.y + U.y * y * t, F.z + (R.z * x * a + U.z * y) * t), l = len(d); return V(d.x / l, d.y / l, d.z / l);
  }

  solve(dt) {
    const g = this.g;
    if (this.mode === 'drive') { this.s.fn(this, dt); }
    else if (this.mode === 'shot') {
      const s = this.s; s.t += dt; const u = s.dur ? s.ease(clamp(s.t / s.dur, 0, 1)) : 1;
      if (s.orbit) {
        const o = s.o, c = this.P(s.orbit), a = lerp(o.from ?? 0, o.to ?? 1.5, u), r = lerp(o.r ?? 6, o.r1 ?? o.r ?? 6, u), h = lerp(o.h ?? 1.5, o.h1 ?? o.h ?? 1.5, u);
        this.at = V(c.x, c.y + (o.lift || 0), c.z); this.pos = V(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); this.fov = o.fov || 45; this.roll = 0;
      } else if (s.p1) { this.pos = mix(s.p0(), s.p1(), u); this.at = mix(s.a0(), s.a1(), u); this.fov = lerp(s.f0, s.f1, u); this.roll = lerp(s.r0, s.r1, u); }
      else { this.pos = { ...s.p0() }; this.at = { ...s.a0() }; this.fov = s.f0; this.roll = s.r0; }
    } else {
      const p = this.subject(), o = this.opt;
      if (p) {
        const inp = g.input, k = p.isActor ? clamp(p.h / 1.8, 0.6, 1.3) : 1;
        if (o.fixed) this.yaw = o.yaw ?? this.yaw;
        else if (g.control !== 'none' || o.free) {
          if (inp.lx || inp.ly) { this.yaw -= inp.lx; this.pitch = clamp(this.pitch + inp.ly, o.pmin ?? -0.25, o.pmax ?? 1.0); this.userT = 0; }
          else { this.userT = (this.userT || 0) + dt; if (this.userT > 1.5 && p.speed > 1 && Math.abs(inp.x) > 0.3 && inp.y > -0.3) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt); }
        }
        if (o.yawRange) { const c = o.yaw ?? 0; this.yaw = c + clamp(wrap(this.yaw - c), -o.yawRange, o.yawRange); }
        const tall = g.aspect < 1 ? 1.3 : 1, dist = (o.dist ?? T.camDistM * k) * tall, hgt = o.height ?? T.camHeightM * (p.isActor ? p.h / 1.8 : 1);
        const sh = (o.shoulder ?? (o.fixed ? 0 : T.camShoulderM)) * (g.aspect < 1 ? 0.3 : 1);
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const tgt = V(p.x - fz * sh + fx * (o.ahead || 0), p.y + hgt, p.z + fx * sh + fz * (o.ahead || 0));
        this.pivot = this.snapNext || !this.pivot ? tgt : V(damp(this.pivot.x, tgt.x, o.lag || 14, dt), damp(this.pivot.y, tgt.y, 8, dt), damp(this.pivot.z, tgt.z, o.lag || 14, dt));
        const cp = Math.cos(this.pitch), want = V(this.pivot.x - fx * cp * dist, this.pivot.y + Math.sin(this.pitch) * dist, this.pivot.z - fz * cp * dist);
        const head = V(p.x, p.y + hgt, p.z), f = o.noclip ? 1 : g.world.cast(head, want, 'cam', 0.2);
        this.reach = this.snapNext || f < (this.reach ?? 1) ? f : damp(this.reach, f, 4, dt);
        this.pos = mix(head, want, Math.max(0.12, this.reach)); this.at = { ...this.pivot };
        if (this.reach < 0.98) this.at = mix(head, this.pivot, this.reach);
        this.fov = this.fovOver || o.fov || T.camFov; this.roll = 0;
      }
    }
    this.snapNext = false;
    if (this.from && this.blendT === 0 && this.mode === 'follow') {
      // never sweep through the hero on the way round behind them
      const p = this.subject(), A = this.from.pos, B = this.pos;
      if (p) { const dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz; if (l2 > 0.25) { const u = clamp(((p.x - A.x) * dx + (p.z - A.z) * dz) / l2, 0, 1); if (Math.hypot(A.x + dx * u - p.x, A.z + dz * u - p.z) < 0.9) { this.from = null; this.cuts++; } } }
    }
    if (this.from) {
      this.blendT += dt / this.blendD; const u = EASE.inOut(clamp(this.blendT, 0, 1));
      this.raw = { pos: this.pos, at: this.at };
      this.pos = mix(this.from.pos, this.pos, u); this.at = mix(this.from.at, this.at, u); this.fov = lerp(this.from.fov, this.fov, u); this.roll = lerp(this.from.roll, this.roll, u);
      if (u >= 1) this.from = null;
    }
    this.focus = len(sub(this.at, this.pos));
  }
}
