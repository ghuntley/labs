// The camera lives in the simulation so scripted shots behave the same with or without a screen.
import { TUNE } from './tuning.js';
import { clamp, mix, mixV, follow, followAngle, ease, EASES, sub, unit, along, dist, length, offset, headingTo } from './math.js';

// distance, look drop, fov, angle off the subject's facing
const FRAMES = { tight: [0.7, -0.02, 30, 0.3], close: [1.15, -0.08, 32, 0.35], medium: [2.1, -0.32, 38, 0.45], full: [4.2, -0.7, 42, 0.45], wide: [7.5, -0.6, 50, 0.5], low: [2.4, -0.3, 42, 0.4], high: [3.6, -0.5, 44, 0.4] };

export class Camera {
  constructor(g) {
    this.g = g; this.pos = [0, 1.7, -4]; this.look = [0, 1.4, 0]; this.fov = TUNE.camFovDeg; this.roll = 0;
    this.yaw = 0; this.pitch = -0.16; this.cuts = 0; this.trauma = 0; this.jolt = [0, 0, 0];
    this.reset();
  }
  reset() { this.mode = 'chase'; this.opts = {}; this.subject = null; this.shotNow = null; this.custom = null; this.blend = null; this.pivot = null; this.blur = 0; this.focus = 4; this.focusAt = null; this.sway = 0; this.trauma = 0; this.idle = 0; this.cur = null; this.direct(); }
  // Who a shot is about and how to light them (see subject.js). `light` is free-form data for the renderer, or false.
  direct(o = {}) { this.about = o.subject ? this.g.find(o.subject, true) : null; this.light = o.light; this.roam = o.roam; return this; }
  get forward() { return unit(sub(this.look, this.pos)); }
  snap() { return { pos: [...this.pos], look: [...this.look], fov: this.fov, roll: this.roll }; }
  cut(sec = 0) { if (sec > 0 && !this.g.skipping) this.blend = { from: this.snap(), t: 0, sec }; else { this.blend = null; this.cuts++; } }
  point(t, up) { const w = this.g.where(t); if (w.body && up === undefined) return w.body.chest || w.body.eye; return [w.pos[0], w.pos[1] + (up || 0), w.pos[2]]; }
  finish() { const s = this.shotNow; this.shotNow = null; s?.done?.(false); }

  // Follow the player (or opts.target). opts: { dist, height, shoulder, fov, yaw, pitch, blend, target, fixedYaw }
  chase(o = {}) {
    this.finish();
    const { blend = 0, yaw, pitch, ...keep } = o;
    this.direct({ light: o.light, roam: o.roam });
    const was = this.mode; this.mode = 'chase'; this.opts = keep; this.custom = null; this.blur = 0; this.focusAt = null; this.roll = 0;
    this.subject = o.target ? this.g.find(o.target) : null;
    const a = this.subject || this.g.me;
    if (a && (yaw !== undefined || pitch !== undefined || was !== 'chase' || !this.pivot || o.snap)) { this.yaw = yaw ?? a.heading; this.pitch = pitch ?? -0.16; this.pivot = null; }
    this.cut(blend); if (!blend) this.update(0);
    return this;
  }
  // A framed shot. { from, at, fov, roll, to: { from, at, fov }, sec, blend, ease, blur, track, mount, path }
  shot(o) {
    this.finish();
    const P = (v, d) => (v === undefined ? [...d] : Array.isArray(v) ? [v[0], v[1], v[2]] : this.point(v));
    const A = { pos: P(o.from, this.pos), look: P(o.at, this.look), fov: o.fov ?? 40, roll: o.roll ?? 0 };
    const B = o.to ? { pos: P(o.to.from, A.pos), look: P(o.to.at, A.look), fov: o.to.fov ?? A.fov, roll: o.to.roll ?? A.roll } : A;
    this.direct({ subject: o.subject ?? [o.at, o.track, o.orbit?.body].find(t => t && !Array.isArray(t) && this.g.find(t, true)?.eye), light: o.light, roam: o.roam });
    this.mode = 'shot'; this.custom = null; this.blur = o.blur ?? 0.4; this.focusAt = o.focus ?? null;
    this.cut(o.blend || 0);
    const s = this.shotNow = { A, B, t: 0, sec: o.sec || 0, ease: typeof o.ease === 'function' ? o.ease : EASES[o.ease || 'inOut'], track: o.track ? this.g.find(o.track) : null, trackUp: o.trackUp, mount: o.mount ? this.g.find(o.mount) : null, rel: o.rel, relAt: o.relAt, path: o.path, orbit: o.orbit };
    const p = s.sec ? this.g.promise(d => { s.done = d; }) : this.g.now(true);
    this.update(0);
    return p;
  }
  // Circle a subject. Angles are relative to its facing.
  orbit(t, o = {}) {
    const w = this.g.where(t), base = o.abs ? 0 : w.heading || 0;
    return this.shot({ subject: o.subject, light: o.light, sec: o.sec ?? 4, fov: o.fov ?? 45, blend: o.blend, blur: o.blur ?? 0.25, ease: o.ease, orbit: { body: w.body, c: [...w.pos], a0: base + (o.a0 ?? -0.6), a1: base + (o.a1 ?? 0.6), r0: o.r ?? 3.5, r1: o.r1 ?? o.r ?? 3.5, h0: o.h ?? 1.5, h1: o.h1 ?? o.h ?? 1.5, up: o.up ?? 1.2 } });
  }
  // Frame someone: tight | close | medium | full | wide | low | high | over (shoulder of o.with) | two (with o.with) | group
  frame(t, kind = 'medium', o = {}) {
    const a = this.g.find(t); if (!a) return this.g.now(false);
    const b = o.with ? this.g.find(o.with) : null, side = o.side ?? 1, eye = a.eye;
    let pos, look, fov;
    if (kind === 'over' && b) {
      const h = headingTo(b.pos, a.pos); pos = offset(b.pos, h, 0.5 * side, 0, -1.1); pos[1] = b.eye[1] + 0.06;
      look = [eye[0], eye[1] - 0.12, eye[2]]; fov = clamp(95 / Math.max(1, dist(pos, look)), 24, 44);
    } else if (kind === 'two' && b) {
      const m = mixV(eye, b.eye, 0.5), d = Math.max(2.6, dist(a.pos, b.pos) * 1.7);
      pos = offset(m, headingTo(a.pos, b.pos) + Math.PI / 2 * side, 0, -0.1, d); look = [m[0], m[1] - 0.25, m[2]]; fov = 40;
    } else if (kind === 'group') {
      const all = (o.all || [a]).map(x => this.g.find(x)).filter(Boolean), m = [0, 1, 2].map(i => all.reduce((s, x) => s + x.eye[i], 0) / all.length);
      const r = Math.max(1, ...all.map(x => dist(x.eye, m)));
      pos = offset(m, o.yaw ?? a.heading + 0.5 * side, 0, 0.2, r * 2.6 + 2); look = [m[0], m[1] - 0.35, m[2]]; fov = 42;
    } else {
      const [d, drop, f, ang] = FRAMES[kind] || FRAMES.medium, k = clamp(a.height / 1.8, 0.6, 1.1);
      const h = b ? headingTo(a.pos, b.pos) : a.heading;
      look = [eye[0], eye[1] + drop * k, eye[2]];
      pos = offset(look, h + (o.angle ?? ang * side), 0, kind === 'low' ? -0.9 : kind === 'high' ? 1.6 : 0.03, d * (o.zoom ?? 1)); fov = f;
    }
    if (!o.noclip) {
      const d = sub(pos, look), l = length(d), hit = this.g.world.ray(look, unit(d), l);
      if (hit) pos = along(look, unit(d), Math.max(0.5, hit.t - 0.15));
    }
    const push = o.push ?? (o.sec ? 0.06 : 0);
    return this.shot({ subject: o.subject ?? a, light: o.light, from: pos, at: look, fov: o.fov ?? fov, sec: o.sec, blend: o.blend, ease: 'linear', blur: o.blur ?? (/wide|full|group/.test(kind) ? 0.2 : 0.55), to: push ? { from: mixV(pos, look, push) } : undefined });
  }
  // Hand the camera to fn(cam, dt).
  manual(fn, blend = 0, o) { this.finish(); this.direct(o); this.mode = 'manual'; this.custom = fn; this.blur = 0; this.focusAt = null; this.roll = 0; this.cut(blend); this.update(0); return this; }
  shake(v) { if (TUNE.feel.shake) this.trauma = clamp(this.trauma + v); }

  update(dt) {
    const g = this.g; let { pos, look, fov, roll } = this;
    if (this.mode === 'chase') {
      const a = this.subject || g.me;
      if (a) {
        const o = this.opts, inp = g.input, indoor = !!g.placeDef?.indoor;
        const D = o.dist ?? (indoor ? TUNE.camIndoorDistM : TUNE.camDistM), H = (o.height ?? TUNE.camHeightM) * (a.height ? clamp(a.height / 1.8, 0.7, 1.1) : 1);
        if (inp.lookX || inp.lookY) this.idle = 0; else this.idle += dt;
        this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, TUNE.camPitchMin, TUNE.camPitchMax);
        if (o.fixedYaw !== undefined) this.yaw = o.fixedYaw;
        else if (TUNE.feel.autoCamera && this.idle > 1.2 && a.speed > 1 && (g.auto || inp.device !== 'keys' || o.swing)) this.yaw = followAngle(this.yaw, a.heading, (o.swing ?? TUNE.camAutoTurnRate) * (g.auto ? 2 : 1) * (inp.y < -0.3 && !g.auto ? 0 : 1), dt);
        const want = [a.pos[0], a.pos[1] + H, a.pos[2]];
        this.pivot = !this.pivot || !dt || dist(this.pivot, want) > 8 ? want : [follow(this.pivot[0], want[0], 18, dt), follow(this.pivot[1], want[1], TUNE.camFollowRate * 0.6, dt), follow(this.pivot[2], want[2], 18, dt)];
        const cp = Math.cos(this.pitch), f = [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp], r = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
        let piv = this.pivot; const sh = (o.shoulder ?? TUNE.camShoulderM) * (g.aspect < 1 ? 0.3 : 1);
        if (sh) { const dir = sh > 0 ? r : r.map(v => -v), hit = g.world.ray(piv, dir, Math.abs(sh) + 0.2); piv = along(piv, dir, hit ? Math.max(0, hit.t - 0.2) : Math.abs(sh)); }
        const back = f.map(v => -v), hit = g.world.ray(piv, back, D + 0.25), d = hit ? Math.max(0.35, hit.t - 0.25) : D;
        this.cur = !dt || this.cur === null || d < this.cur ? d : follow(this.cur, d, 4, dt);
        pos = along(piv, back, this.cur); look = along(pos, f, 10); roll = 0;
        const F = o.fov ?? TUNE.camFovDeg; fov = dt ? follow(this.fovNow ?? F, F, 5, dt) : F; this.fovNow = fov; this.focus = this.cur;
      }
    } else if (this.mode === 'shot' && this.shotNow) {
      const s = this.shotNow; s.t += dt; if (g.skipping) s.t = Math.max(s.t, s.sec);
      const u = s.sec ? s.ease(clamp(s.t / s.sec)) : 1;
      fov = mix(s.A.fov, s.B.fov, u); roll = mix(s.A.roll, s.B.roll, u);
      if (s.orbit) { const O = s.orbit, c = O.body ? O.body.pos : O.c, an = mix(O.a0, O.a1, u), r = mix(O.r0, O.r1, u); pos = [c[0] + Math.sin(an) * r, c[1] + mix(O.h0, O.h1, u), c[2] + Math.cos(an) * r]; look = [c[0], c[1] + O.up, c[2]]; }
      else {
        pos = s.path ? spline(s.path, u) : mixV(s.A.pos, s.B.pos, u); look = mixV(s.A.look, s.B.look, u);
        if (s.mount) { pos = s.mount.at(...(s.rel || [0, 2, -6])); if (s.relAt) look = s.mount.at(...s.relAt); }
        if (s.track) { const p = this.point(s.track, s.trackUp); look = s.sm && dt ? mixV(s.sm, p, 1 - Math.exp(-8 * dt)) : p; s.sm = look; }
      }
      if (s.done && s.t >= s.sec) { const d = s.done; s.done = null; d(true); }
    } else if (this.mode === 'manual' && this.custom) { this.custom(this, dt); ({ pos, look, fov, roll } = this); }
    if (this.mode !== 'chase') this.focus = this.focusAt ?? dist(pos, look);
    if (this.blend) {
      const b = this.blend; b.t += dt; const u = ease(b.t / b.sec), L = dist(pos, look);
      pos = mixV(b.from.pos, pos, u); look = mixV(along(b.from.pos, unit(sub(b.from.look, b.from.pos)), L), look, u); fov = mix(b.from.fov, fov, u); roll = mix(b.from.roll, roll, u);
      if (b.t >= b.sec) this.blend = null;
    }
    this.pos = pos; this.look = look; this.fov = fov; this.roll = roll;
    this.trauma = Math.max(0, this.trauma - TUNE.shakeDecayPerSec * dt);
    const k = this.trauma * this.trauma, t = g.clock, w = this.sway * 0.012;
    this.jolt = [Math.sin(t * 41) * k * TUNE.shakeMaxM + Math.sin(t * 0.8) * w, Math.sin(t * 47 + 1) * k * TUNE.shakeMaxM + Math.sin(t * 1.1 + 2) * w, Math.sin(t * 37 + 2) * k * TUNE.shakeMaxRad];
  }
}
function spline(p, u) {
  if (p.length < 2) return [...p[0]];
  const n = p.length - 1, x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
