// Camera state lives in the simulation so scripted shots and tests agree with the picture.
import { T } from './tuning.js';
import { cover, pick, axis, subjectOf } from './coverage.js';
import { clamp, damp, damp3, dampAngle, lerp, mix3, easeInOut, dist, dist2, sub, norm, madd, local, yawTo, smooth, spline, wrap } from './math.js';

// [distance, look offset, fov, angle] for a 1.8 m person.
const FRAMES = { ecu: [0.7, 0, 30, 0.25], close: [1.25, -0.05, 32, 0.35], medium: [2.4, -0.3, 38, 0.5], full: [4.8, -0.75, 40, 0.5], wide: [9, -0.6, 50, 0.6], low: [2.8, -0.3, 42, 0.5], high: [4, -0.5, 42, 0.5] };

export class Camera {
  constructor(g) {
    this.g = g; this.pos = [0, 2.5, -6]; this.look = [0, 1.5, 0]; this.fov = T.camFov; this.roll = 0; this.focus = 6; this.aperture = 0;
    this.yaw = 0; this.pitch = T.camPitch; this.mode = 'follow'; this.target = null;
    this.dist = T.camDistM; this.trauma = 0; this.shake = [0, 0, 0]; this.handheld = 0; this.cuts = 0; this.idleLook = 9;
    this.reset();
  }
  reset() { Object.assign(this, { opts: {}, assist: null, handheld: 0, trauma: 0, custom: null, s: null, mode: 'follow', target: null, group: null, zoom: 1, fovAdd: 0, blend: null, pivot: null, subject: null, light: undefined, kind: '', guess: false, _axis: null, _dir: null }); }
  // Who a shot is about and how to light them. `light` is free-form data for the renderer, or false.
  aim(o, who, kind) { this.subject = (o.subject !== undefined ? (o.subject && this.g.actor(o.subject)) : who) || null; this.light = o.light; this.kind = kind; this.guess = o.subject === undefined && !this.subject && kind !== 'follow'; }
  // The actor a shot is about, named or inferred.
  get star() { return this.subject || (this.guess && this.g.cine ? subjectOf(this.g, this) : null); }
  // Film-style coverage; see coverage.js.
  cover(subject, kind, o) { return cover(this, subject, kind, o); }
  pick(line, a, other, o) { return pick(this, line, a, other, o); }
  axis(a, b, prefer) { return axis(this, a, b, prefer); }
  get forward() { return norm(sub(this.look, this.pos)); }
  transition(sec) { if (sec > 0) this.blend = { from: { pos: [...this.pos], look: [...this.look], fov: this.fov, roll: this.roll }, t: 0, dur: sec }; else { this.blend = null; this.cuts++; } }
  pt(t, up) { const w = this.g.where(t); if (w.actor) return up === undefined ? w.actor.eye : [w.pos[0], w.pos[1] + up, w.pos[2]]; return [w.pos[0], w.pos[1] + (up || 0), w.pos[2]]; }

  // Gameplay camera. o: {dist, height, fov, yaw, pitch, fixedYaw, blend, snap, target, auto}
  follow(o = {}) {
    const was = this.mode; this.endShot();
    this.opts = { ...o, blend: undefined, snap: undefined };
    this.target = o.target ? this.g.actor(o.target) : null;
    const a = this.target || this.g.player;
    const k = a ? clamp(0.45 + a.height * 0.3, 0.5, 3) : 1;
    this.dist = o.dist ?? T.camDistM * k; this.height = o.height ?? (a ? Math.max(0.35, a.height * T.camHeightFrac) : 1.5); this.baseFov = o.fov ?? T.camFov;
    this.mode = 'follow'; this.s = this.custom = null; this.aperture = 0; this.roll = 0; this.aim(o, null, 'follow');
    if (a && (o.snap || was !== 'follow')) { this.yaw = o.yaw ?? o.fixedYaw ?? a.yaw; this.pitch = o.pitch ?? T.camPitch; this.pivot = null; }
    else if (o.yaw !== undefined) this.yaw = o.yaw;
    this.transition(o.blend ?? 0);
    if (!o.blend) this.update(0, 0);
    return this;
  }
  // {pos, look, fov, roll, to:{pos,look,fov,roll}, path, dur, blend, ease, linear, aperture, focus, track, attach, rel}
  shot(o) {
    const P = (v, d) => (v === undefined ? d : this.pt(v));
    const from = { pos: P(o.pos, [...this.pos]), look: P(o.look, [...this.look]), fov: o.fov ?? 40, roll: o.roll ?? 0 };
    const to = o.to ? { pos: P(o.to.pos, from.pos), look: P(o.to.look, from.look), fov: o.to.fov ?? from.fov, roll: o.to.roll ?? from.roll } : from;
    this.endShot();
    this.mode = 'shot'; this.custom = null; this.aperture = o.aperture ?? 0.4; this.focusOverride = o.focus;
    this.transition(o.blend ?? 0);
    const tr = o.track === true ? o.look : o.track ?? o.look;
    const s = this.s = { from, to, t: 0, dur: o.dur ?? 0, ease: o.ease || (o.linear ? t => t : easeInOut), track: tr != null && o.track !== false ? this.g.where(tr).actor || this.g.where(tr).prop || null : null, trackUp: o.trackUp, trackOff: o.trackOff, attach: o.attach ? this.g.actor(o.attach) : null, rel: o.rel, path: o.path?.map(p => this.pt(p)) };
    this.aim(o, (o.look != null && !Array.isArray(o.look) && this.g.where(o.look).actor) || (s.track?.uid ? s.track : null), o.kind || 'shot');
    const pr = this.g.promise(done => { s.done = done; });
    this.update(0, 0);
    if (!s.dur) { s.done = null; return this.g.promise(r => r(true)); }
    return pr;
  }
  endShot() { const d = this.s?.done; if (d) { this.s.done = null; d(false); } }
  // Frame an actor: ecu close medium full wide low high ots two.
  frame(subject, kind = 'medium', o = {}) {
    if (o.cover) return cover(this, subject, kind, o);
    const a = this.g.actor(subject); if (!a) return this.g.promise(r => r(false));
    const other = o.from ? this.g.actor(o.from) : null, eye = a.eye, k = a.frame, side = o.side ?? 1;
    const yaw = other && other !== a ? yawTo(a.pos, other.pos) : a.yaw;
    let pos, look, fov;
    if (kind === 'ots' && other) {
      const y2 = yawTo(other.pos, a.pos), ko = other.frame;
      pos = local(other.pos, y2, (0.45 + other.radius * 0.6) * side, 0, -1.3 * Math.max(0.6, ko)); pos[1] = Math.max(other.eye[1] + 0.1, lerp(other.eye[1], eye[1], 0.3));
      look = [eye[0], eye[1] - 0.12 * k, eye[2]]; fov = clamp(95 / Math.max(1, dist(pos, look)) * k, 26, 48);
    } else if (kind === 'two' && other) {
      const mid = mix3(eye, other.eye, 0.5), kk = Math.max(k, other.frame), d = Math.max(2.6 * kk, dist(eye, other.eye) * 1.7);
      pos = local(mid, yaw + Math.PI / 2 * side * 0.85, 0, 0.05, d); look = [mid[0], mid[1] - 0.25 * kk, mid[2]]; fov = 40;
    } else {
      const [d, dy, f, ang] = FRAMES[kind] || FRAMES.medium;
      look = [eye[0], eye[1] + dy * k, eye[2]];
      pos = local(look, yaw + (o.angle ?? ang * side), 0, (kind === 'low' ? -0.8 : kind === 'high' ? 1.8 : 0.05) * k, d * k * (o.zoom ?? 1)); fov = f;
    }
    const gy = this.g.world.ground(pos[0], pos[1] + 0.5, pos[2]); if (gy && pos[1] < gy.y + 0.25 * Math.min(1, k)) pos[1] = gy.y + 0.25 * Math.min(1, k);
    const dir = sub(pos, look), l = Math.hypot(...dir), hit = this.g.world.raycast(look, norm(dir), l, 'cam');
    if (hit && !o.noclip) pos = madd(look, norm(dir), Math.max(0.3, hit.t - 0.15));
    const push = o.push ?? (o.dur ? 0.08 : 0);
    return this.shot({ pos, look, fov: o.fov ?? fov, dur: o.dur, blend: o.blend, aperture: o.aperture ?? (kind === 'wide' || kind === 'full' ? 0.2 : 0.6), to: push ? { pos: mix3(pos, look, push) } : undefined, track: o.track === true ? a : o.track ?? false, trackOff: o.track === true ? sub(look, eye) : undefined, linear: true, subject: o.subject ?? a, light: o.light, kind });
  }
  // Frame several actors or points at once.
  frameAll(list, o = {}) {
    const pts = list.map(t => this.pt(t)); if (!pts.length) return this.g.promise(r => r(false));
    const c = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length);
    const r = Math.max(1.5, ...pts.map(p => dist(p, c) + 1)), yaw = o.yaw ?? this.yaw + Math.PI;
    const d = r / Math.tan((o.fov ?? 42) * Math.PI / 360) * (this.g.aspect < 1 ? 1.5 : 1.05);
    const pos = local(c, yaw, 0, (o.up ?? 0.25) * d, d);
    return this.shot({ pos, look: [c[0], c[1] - 0.3, c[2]], fov: o.fov ?? 42, dur: o.dur, blend: o.blend, aperture: 0.2, subject: o.subject, light: o.light, kind: 'group' });
  }
  orbit(subject, o = {}) {
    this.endShot(); const w = this.g.where(subject);
    this.aim(o, w.actor, 'orbit');
    this.mode = 'orbit'; this.custom = null; this.aperture = o.aperture ?? 0.25; this.focusOverride = undefined; this.transition(o.blend ?? 0);
    const base = o.abs ? 0 : w.yaw || 0, h = w.actor?.height || 1.8;
    const s = this.s = { w, t: 0, dur: o.dur ?? 3, a0: base + (o.from ?? 0), a1: base + (o.to ?? Math.PI), r0: o.radius ?? 4, r1: o.radiusTo ?? o.radius ?? 4, h0: o.height ?? h, h1: o.heightTo ?? o.height ?? h, up: o.up ?? h * 0.6, fov: o.fov ?? 48, fov1: o.fovTo ?? o.fov ?? 48, ease: o.ease || easeInOut };
    const pr = this.g.promise(done => { s.done = done; }); this.update(0, 0); return pr;
  }
  drive(fn, o = {}) { this.endShot(); this.aim(o, null, 'drive'); this.mode = 'custom'; this.custom = fn; this.s = null; this.aperture = o.aperture ?? 0; this.focusOverride = o.focus; this.transition(o.blend ?? 0); this.update(0, 0); return this; }
  addTrauma(v) { this.trauma = clamp(this.trauma + v); }

  update(dt, rdt = dt) {
    const g = this.g; let pos = this.pos, look = this.look, fov = this.fov, roll = this.roll;
    if (this.mode === 'follow') {
      const a = this.target || g.player;
      if (a) {
        const inp = g.input, o = this.opts;
        if (inp.lookX || inp.lookY) this.idleLook = 0; else this.idleLook += rdt;
        if (o.fixedYaw !== undefined) { this.yaw = rdt ? dampAngle(this.yaw, o.fixedYaw, 4, rdt) : o.fixedYaw; if (o.pitch !== undefined) this.pitch = o.pitch; }
        else {
          this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, T.camMinPitch, T.camMaxPitch);
          // Drift behind a running player when nobody is steering the camera.
          if (o.auto !== false && this.idleLook > T.camAutoDelaySec && a.speed > 2 && !this.assist && Math.abs(inp.mx) > 0.2) {
            const d = wrap(a.yaw - this.yaw); if (Math.abs(d) < 2.2) this.yaw += d * Math.min(1, T.camAutoK * rdt * (inp.device === 'keys' ? 0.5 : 1));
          }
        }
        if (this.assist) this.assist(this, a, rdt);
        let want = [a.pos[0], a.pos[1] + this.height, a.pos[2]], zoom = this.zoom;
        if (this.group?.length) {
          let cx = 0, cz = 0, n = 0, far = 0;
          for (const m of this.group) if (m && !m.removed && m.alive !== false && dist2(m.pos, a.pos) < 14) { cx += m.pos[0]; cz += m.pos[2]; n++; far = Math.max(far, dist2(m.pos, a.pos)); }
          if (n) { want = [lerp(want[0], cx / n, 0.3), want[1], lerp(want[2], cz / n, 0.3)]; zoom *= 1 + clamp(far / 14) * 0.45; }
        }
        this.zoomNow = rdt ? damp(this.zoomNow ?? zoom, zoom, 2.5, rdt) : zoom;
        this.pivot = !this.pivot || !rdt || dist(this.pivot, want) > 10 ? want : [damp(this.pivot[0], want[0], 18, rdt), damp(this.pivot[1], want[1], T.camFollowK * 0.5, rdt), damp(this.pivot[2], want[2], 18, rdt)];
        const cp = Math.cos(this.pitch), f = [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp], back = mul3(f, -1);
        const D = this.dist * this.zoomNow, hit = g.world.raycast(this.pivot, back, D + 0.3, 'cam');
        const d = hit ? Math.max(0.6, hit.t - 0.3) : D;
        this.curDist = !rdt || this.curDist === undefined || d < this.curDist ? d : damp(this.curDist, d, 4, rdt);
        pos = madd(this.pivot, back, this.curDist); look = madd(pos, f, 10);
        const fv = (this.baseFov ?? T.camFov) + this.fovAdd; fov = this.fovNow = rdt ? damp(this.fovNow ?? fv, fv, 5, rdt) : fv; roll = 0;
        this.focus = this.curDist;
      }
    } else if (this.mode === 'shot' && this.s) {
      const s = this.s; s.t += rdt; const u = s.dur ? s.ease(clamp(s.t / s.dur)) : 1;
      pos = s.path ? spline(s.path, u) : mix3(s.from.pos, s.to.pos, u); look = mix3(s.from.look, s.to.look, u); fov = lerp(s.from.fov, s.to.fov, u); roll = lerp(s.from.roll, s.to.roll, u);
      if (s.attach && s.rel) pos = s.attach.at(...s.rel);
      if (s.track) { let tp = this.pt(s.track, s.trackUp); if (s.trackOff) tp = madd(tp, s.trackOff, 1); look = s.sm && rdt ? damp3(s.sm, tp, 8, rdt) : tp; s.sm = look; }
      this.finish(s);
    } else if (this.mode === 'orbit' && this.s) {
      const s = this.s; s.t += rdt; const u = s.ease(clamp(s.t / s.dur)), c = (s.w.actor || s.w.prop || s.w).pos, an = lerp(s.a0, s.a1, u), r = lerp(s.r0, s.r1, u);
      pos = [c[0] + Math.sin(an) * r, c[1] + lerp(s.h0, s.h1, u), c[2] + Math.cos(an) * r]; look = [c[0], c[1] + s.up, c[2]]; fov = lerp(s.fov, s.fov1, u); roll = 0;
      this.finish(s);
    } else if (this.mode === 'custom' && this.custom) { this.custom(this, dt, rdt); ({ pos, look, fov, roll } = this); }
    if (this.mode !== 'follow') this.focus = this.focusOverride ?? dist(pos, look);
    if (this.blend) {
      const b = this.blend; b.t += rdt; const u = smooth(b.t / b.dur), F = b.from;
      const l2 = mix3(madd(F.pos, norm(sub(F.look, F.pos)), dist(pos, look)), look, u);
      pos = mix3(F.pos, pos, u); look = l2; fov = lerp(F.fov, fov, u); roll = lerp(F.roll, roll, u);
      if (b.t >= b.dur) this.blend = null;
    }
    this.pos = pos; this.look = look; this.fov = fov; this.roll = roll;
    this.trauma = Math.max(0, this.trauma - T.shakeDecay * rdt);
    const k = this.trauma * this.trauma, t = g.realTime, hh = this.handheld * 0.012;
    this.shake = [(Math.sin(t * 47) + Math.sin(t * 31.7)) * 0.5 * k * T.shakeMaxM + Math.sin(t * 0.9) * hh, (Math.sin(t * 53.3) + Math.sin(t * 27.1)) * 0.5 * k * T.shakeMaxM + Math.sin(t * 1.3 + 1) * hh, Math.sin(t * 39.1) * k * T.shakeMaxRad];
  }
  finish(s) { if (s.done && s.t >= s.dur) { const d = s.done; s.done = null; d(true); } }
}
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
