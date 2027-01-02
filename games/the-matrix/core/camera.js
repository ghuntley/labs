// Camera state in the simulation, so scripted shots and tests agree with what is drawn.
import { T } from './tuning.js';
import { clamp, damp, damp3, lerp, mix3, easeInOut, dist, sub, norm, madd, local, yawTo, smooth } from './util.js';

export class Camera {
  constructor(g) {
    this.g = g;
    this.pos = [0, 2, -5]; this.look = [0, 1.5, 0]; this.fov = T.camFov; this.roll = 0; this.focus = 5; this.aperture = 0;
    this.yaw = 0; this.pitch = -0.15;       // orbit angles for follow mode; yaw is the view direction
    this.mode = 'follow';                   // follow | shot | orbit | fixed | custom
    this.target = null; this.dist = T.camDistM; this.height = T.camHeightM; this.shoulder = T.camShoulderM;
    this.trauma = 0; this.shake = [0, 0, 0]; this.handheld = 0;
    this.s = null; this.blend = null; this.pivot = null; this.custom = null; this.cuts = 0;
    this.light = null; this.subject = null; // per-shot hints for the renderer's shot lighting
    this.frameOn = null;                    // optional second subject for combat framing
  }
  get forward() { return norm(sub(this.look, this.pos)); }
  snapshot() { return { pos: [...this.pos], look: [...this.look], fov: this.fov, roll: this.roll }; }
  transition(sec) { if (sec > 0) this.blend = { from: this.snapshot(), t: 0, dur: sec }; else { this.blend = null; this.cuts++; } }
  pt(t, up = 0) { const w = this.g.where(t); return w.actor ? [w.pos[0], w.pos[1] + (up || w.actor.height * 0.85), w.pos[2]] : [w.pos[0], w.pos[1] + up, w.pos[2]]; }

  // Return to the gameplay camera behind the player.
  follow(o = {}) {
    const was = this.mode; this.followOpts = { ...o, blend: undefined, yaw: undefined, pitch: undefined, snap: undefined };
    this.target = o.target ? this.g.actor(o.target) : null;
    this.dist = o.dist ?? T.camDistM; this.height = o.height ?? T.camHeightM; this.shoulder = o.shoulder ?? T.camShoulderM; this.baseFov = o.fov ?? T.camFov;
    this.mode = 'follow'; this.light = this.subject = null; this.s = null; this.custom = null; this.aperture = 0; this.roll = 0;
    const a = this.target || this.g.player;
    if (a && (o.snap || was !== 'follow')) { this.yaw = o.yaw ?? a.yaw; this.pitch = o.pitch ?? -0.15; this.pivot = null; }
    if (o.yaw !== undefined) this.yaw = o.yaw;
    this.transition(o.blend ?? 0);
    if (!o.blend) this.update(0);
    return this;
  }
  // Cinematic shot. {pos, look, fov, roll, to:{pos,look,fov,roll}, dur, blend, ease, aperture, focus, track}
  // pos and look accept points, anchors or actors. Resolves when the move ends.
  shot(o) {
    const P = (v, d) => (v === undefined ? d : this.pt(v));
    const from = { pos: P(o.pos, [...this.pos]), look: P(o.look, [...this.look]), fov: o.fov ?? 40, roll: o.roll ?? 0 };
    const to = o.to ? { pos: P(o.to.pos, from.pos), look: P(o.to.look, from.look), fov: o.to.fov ?? from.fov, roll: o.to.roll ?? from.roll } : from;
    this.endShot();
    this.mode = 'shot'; this.custom = null; this.light = o.light ?? null; this.subject = o.subject ? this.g.actor(o.subject) : null;
    this.aperture = o.aperture ?? 0.5; this.focusOverride = o.focus;
    this.transition(o.blend ?? 0);
    const s = this.s = { from, to, t: 0, dur: o.dur ?? 0, ease: o.ease || (o.linear ? (t => t) : easeInOut), track: o.track ? this.g.where(o.track).actor || o.track : (this.g.where(o.look ?? from.look).actor || null), trackUp: o.trackUp, attach: o.attach ? this.g.actor(o.attach) : null, rel: o.rel, path: o.path };
    if (o.path) s.path = o.path.map(p => this.pt(p));
    const pr = this.g.promise(done => { s.done = done; });
    this.update(0);
    if (!s.dur) { s.done = null; return Promise.resolve(true); }
    return pr;
  }
  endShot() { const d = this.s?.done; if (d) { this.s.done = null; d(false); } }
  // Frame an actor. kind: close | medium | full | wide | low | high | ots (over the shoulder of `from`) | two
  frame(subject, kind = 'medium', o = {}) {
    const a = this.g.actor(subject); if (!a) return Promise.resolve(false);
    const other = o.from ? this.g.actor(o.from) : null;
    const eye = a.eye, h = a.height;
    let yaw = other ? yawTo(a.pos, other.pos) : a.yaw;
    const side = o.side ?? 1;
    const K = { ecu: [0.55, 0, 30, 0.25], close: [0.95, -0.04, 32, 0.35], medium: [1.9, -0.3, 38, 0.5], full: [4.2, -0.7, 40, 0.5], wide: [8, -0.6, 50, 0.6], low: [2.4, -0.35, 40, 0.5], high: [3.5, -0.5, 42, 0.5] };
    let pos, look, fov;
    if (kind === 'ots' && other) {
      const y2 = yawTo(other.pos, a.pos);
      pos = local(other.pos, y2, 0.55 * side, 0, -1.25); pos[1] = other.eye[1] + 0.08; look = [eye[0], eye[1] - 0.12, eye[2]]; fov = clamp(60 / Math.max(1, dist(pos, look)) * 1.6, 24, 42);
    } else if (kind === 'two' && other) {
      const mid = mix3(a.eye, other.eye, 0.5), d = Math.max(2.6, dist(a.pos, other.pos) * 1.5);
      pos = local(mid, yaw + Math.PI / 2 * side, 0, -0.1, d); look = [mid[0], mid[1] - 0.25, mid[2]]; fov = 40;
    } else {
      const [d, dy, f, ang] = K[kind] || K.medium;
      const k = h / 1.8;
      look = [eye[0], eye[1] + dy * k, eye[2]];
      pos = local(look, yaw + (o.angle ?? ang * side), 0, kind === 'low' ? -0.9 : kind === 'high' ? 1.8 : 0.02, d * (o.zoom ?? 1)); fov = f;
    }
    // keep out of walls
    const dir = sub(pos, look), l = Math.hypot(...dir), hit = this.g.world.raycast(look, norm(dir), l, 'cam');
    if (hit && !o.noclip) pos = madd(look, norm(dir), Math.max(0.4, hit.t - 0.15));
    const push = o.push ?? (o.dur ? 0.12 : 0);
    return this.shot({ light: o.light, subject: a, pos, look, fov: o.fov ?? fov, dur: o.dur, blend: o.blend, aperture: o.aperture ?? (kind === 'wide' || kind === 'full' ? 0.2 : 0.6), to: push ? { pos: mix3(pos, look, push) } : undefined, track: o.track, linear: true });
  }
  // Orbit around a subject: the bullet-time move. Angles in radians, relative to the subject's facing.
  orbit(subject, o = {}) {
    this.endShot();
    const w = this.g.where(subject);
    this.mode = 'orbit'; this.custom = null; this.light = o.light ?? null; this.subject = w.actor || null; this.aperture = o.aperture ?? 0.3; this.focusOverride = undefined;
    this.transition(o.blend ?? 0);
    const base = o.abs ? 0 : (w.actor ? w.actor.yaw : w.yaw || 0);
    const s = this.s = { w, t: 0, dur: o.dur ?? 3, a0: base + (o.from ?? 0), a1: base + (o.to ?? Math.PI), r0: o.radius ?? 3, r1: o.radiusTo ?? o.radius ?? 3, h0: o.height ?? 1.2, h1: o.heightTo ?? o.height ?? 1.2, up: o.up ?? 1.1, fov: o.fov ?? 50, fov1: o.fovTo ?? o.fov ?? 50, ease: o.ease || easeInOut, real: o.real ?? true, roll: o.roll || 0 };
    const pr = this.g.promise(done => { s.done = done; });
    this.update(0); return pr;
  }
  // fn(cam, dt, realDt) sets cam.pos/look/fov directly.
  drive(fn, o = {}) { this.endShot(); this.mode = 'custom'; this.custom = fn; this.light = o.light ?? null; this.subject = o.subject ? this.g.actor(o.subject) : null; this.s = null; this.transition(o.blend ?? 0); this.update(0); return this; }
  addTrauma(v) { this.trauma = clamp(this.trauma + v, 0, 1); }
  kick(v) { this.addTrauma(v); }

  update(dt, rdt = dt) {
    const g = this.g; let pos = this.pos, look = this.look, fov = this.fov, roll = this.roll;
    if (this.mode === 'follow') {
      const a = this.target || g.player;
      if (a) {
        const inp = g.input;
        this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, T.camMinPitch, T.camMaxPitch);
        if (this.assist) this.assist(this, a, rdt);
        const want = [a.pos[0], a.pos[1] + this.height * (a.crouch ? 0.7 : 1) * (a.height / 1.8), a.pos[2]];
        this.pivot = !this.pivot || !rdt || dist(this.pivot, want) > 8 ? want : [damp(this.pivot[0], want[0], 30, rdt), damp(this.pivot[1], want[1], T.camFollowK * 0.7, rdt), damp(this.pivot[2], want[2], 30, rdt)];
        const cp = Math.cos(this.pitch), f = [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp];
        const r = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
        let piv = this.pivot;
        const sh = this.curShoulder = rdt ? damp(this.curShoulder ?? this.shoulder, this.shoulder, 8, rdt) : this.shoulder;
        if (sh) { const hs = g.world.raycast(piv, sh > 0 ? r : r.map(v => -v), Math.abs(sh) + 0.2, 'cam'); piv = madd(piv, r, Math.sign(sh) * (hs ? Math.max(0, hs.t - 0.2) : Math.abs(sh))); }
        const back = [-f[0], -f[1], -f[2]];
        const hit = g.world.raycast(piv, back, this.dist + 0.25, 'cam');
        const d = hit ? Math.max(0.3, hit.t - 0.25) : this.dist;
        this.curDist = !rdt || this.curDist === undefined || d < this.curDist ? d : damp(this.curDist, d, 5, rdt);
        pos = madd(piv, back, this.curDist); look = madd(pos, f, 10); fov = rdt ? damp(this.fovNow ?? this.baseFov ?? T.camFov, this.baseFov ?? T.camFov, 6, rdt) : this.baseFov ?? T.camFov; this.fovNow = fov; roll = 0;
        this.focus = this.curDist;
      }
    } else if (this.mode === 'shot' && this.s) {
      const s = this.s; s.t += s.real === false ? dt : rdt;
      const u = s.dur ? s.ease(clamp(s.t / s.dur, 0, 1)) : 1;
      pos = s.path ? spline(s.path, u) : mix3(s.from.pos, s.to.pos, u); look = mix3(s.from.look, s.to.look, u); fov = lerp(s.from.fov, s.to.fov, u); roll = lerp(s.from.roll, s.to.roll, u);
      if (s.attach && s.rel) pos = s.attach.at(...s.rel);
      if (s.track) { const tp = this.pt(s.track, s.trackUp); look = s.sm && rdt ? damp3(s.sm, tp, 8, rdt) : tp; s.sm = look; }
      this.finish(s);
    } else if (this.mode === 'orbit' && this.s) {
      const s = this.s; s.t += s.real ? rdt : dt;
      const u = s.ease(clamp(s.t / s.dur, 0, 1)), c = s.w.actor ? s.w.actor.pos : s.w.pos, an = lerp(s.a0, s.a1, u), r = lerp(s.r0, s.r1, u);
      pos = [c[0] + Math.sin(an) * r, c[1] + lerp(s.h0, s.h1, u), c[2] + Math.cos(an) * r]; look = [c[0], c[1] + s.up, c[2]]; fov = lerp(s.fov, s.fov1, u); roll = s.roll;
      this.finish(s);
    } else if (this.mode === 'custom' && this.custom) {
      this.custom(this, dt, rdt); pos = this.pos; look = this.look; fov = this.fov; roll = this.roll;
    }
    if (this.mode !== 'follow') this.focus = this.focusOverride ?? dist(pos, look);
    if (this.blend) {
      const b = this.blend; b.t += rdt; const u = smooth(b.t / b.dur);
      pos = mix3(b.from.pos, pos, u); look = mix3(madd(b.from.pos, norm(sub(b.from.look, b.from.pos)), dist(pos, look)), look, u); fov = lerp(b.from.fov, fov, u); roll = lerp(b.from.roll, roll, u);
      if (b.t >= b.dur) this.blend = null;
    }
    this.pos = pos; this.look = look; this.fov = fov; this.roll = roll;
    this.trauma = Math.max(0, this.trauma - T.shakeDecay * rdt);
    const k = this.trauma * this.trauma, t = g.realTime;
    const hh = this.handheld * 0.01;
    this.shake = [(Math.sin(t * 47) + Math.sin(t * 31.7)) * 0.5 * k * T.shakeMaxM + Math.sin(t * 0.9) * hh, (Math.sin(t * 53.3) + Math.sin(t * 27.1)) * 0.5 * k * T.shakeMaxM + Math.sin(t * 1.3 + 1) * hh, Math.sin(t * 39.1) * k * T.shakeMaxRad];
  }
  finish(s) { if (s.done && s.t >= s.dur) { const d = s.done; s.done = null; d(true); } }
}
function spline(p, u) {
  if (p.length === 1) return p[0];
  const n = p.length - 1, x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
