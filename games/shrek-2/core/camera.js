// Camera in the simulation, so scripted shots behave the same in tests and on screen.
import { TUNE } from './tuning.js';
import { clamp, damp, damp3, dampAngle, lerp, mix, dist, sub, norm, along, offset, yawTo, smooth, spline, EASE } from './math.js';

// distance, look drop, fov, angle — for a 1.8 m subject
const FRAMES = { ecu: [0.6, 0, 28, 0.2], close: [1.15, -0.06, 32, 0.35], medium: [2.3, -0.32, 38, 0.45], full: [4.6, -0.75, 40, 0.45], wide: [9, -0.6, 50, 0.55], low: [2.8, -0.3, 42, 0.45], high: [3.8, -0.5, 42, 0.45] };

export class Camera {
  constructor(g) { this.g = g; Object.assign(this, { pos: [0, 2, -5], look: [0, 1.5, 0], fov: TUNE.camFovDeg, roll: 0, focus: 5, blur: 0, yaw: 0, pitch: TUNE.camPitchRest, cuts: 0 }); this.reset(); }
  reset() { Object.assign(this, { mode: 'follow', target: null, opts: {}, shotState: null, custom: null, blendState: null, pivot: null, trauma: 0, shake: [0, 0, 0], sway: 0, assist: null, zoom: 1, idleLook: 9, dist: TUNE.camDistM }); }
  get forward() { return norm(sub(this.look, this.pos)); }
  cut(sec = 0) { if (sec > 0) this.blendState = { pos: [...this.pos], look: [...this.look], fov: this.fov, roll: this.roll, t: 0, dur: sec }; else { this.blendState = null; this.cuts++; } }
  point(t, up) { const w = this.g.locate(t); if (w.actor && up === undefined) return w.actor.chest.map((v, i) => (i === 1 ? lerp(v, w.actor.eye[1], 0.6) : v)); return [w.pos[0], w.pos[1] + (up || 0), w.pos[2]]; }
  endShot() { const d = this.shotState?.done; if (d) { this.shotState.done = null; d(false); } }

  // Gameplay camera. { target, dist, height, shoulder, fov, yaw, pitch, blend, snap, fixedYaw, align }
  follow(o = {}) {
    const was = this.mode; this.endShot();
    this.opts = { ...o, blend: undefined, snap: undefined, yaw: undefined, pitch: undefined };
    this.target = o.target ? this.g.actor(o.target) || this.g.thing(o.target) : null;
    Object.assign(this, { mode: 'follow', shotState: null, custom: null, blur: 0, roll: 0, baseFov: o.fov ?? TUNE.camFovDeg });
    const a = this.target || this.g.player;
    if (a && (o.snap || was !== 'follow')) { this.yaw = o.yaw ?? a.yaw; this.pitch = o.pitch ?? TUNE.camPitchRest; this.pivot = null; this.cur = undefined; }
    if (o.yaw !== undefined) this.yaw = o.yaw; if (o.pitch !== undefined) this.pitch = o.pitch;
    this.cut(o.blend ?? 0); if (!o.blend) this.update(0, 0);
    return this;
  }
  // { pos, look, fov, roll, to: {pos, look, fov, roll}, path, dur, blend, ease, blur, focus, track, attach, rel }
  shot(o) {
    const P = (v, d) => (v === undefined ? d : this.point(v));
    const A = { pos: P(o.pos ?? o.path?.[0], [...this.pos]), look: P(o.look, [...this.look]), fov: o.fov ?? 40, roll: o.roll ?? 0 };
    const B = o.to ? { pos: P(o.to.pos, A.pos), look: P(o.to.look, A.look), fov: o.to.fov ?? A.fov, roll: o.to.roll ?? A.roll } : A;
    this.endShot(); this.mode = 'shot'; this.custom = null; this.blur = o.blur ?? 0.4; this.focusAt = o.focus; this.cut(o.blend ?? 0);
    const tr = o.track === true ? o.look : o.track || (o.look !== undefined && !Array.isArray(o.look) && this.g.locate(o.look).actor) || null;
    const s = this.shotState = { A, B, t: 0, dur: o.dur ?? 0, ease: typeof o.ease === 'function' ? o.ease : EASE[o.ease] || EASE.inOut, track: tr, trackUp: o.trackUp, attach: o.attach ? this.g.actor(o.attach) || this.g.thing(o.attach) : null, rel: o.rel, path: o.path?.map(p => this.point(p)), subject: o.subject || (tr && this.g.locate(tr).actor) || null };
    // Remember where the shot expects faces, so the view can settle it on the drawn ones.
    const faces = o.faces || (s.subject && !o.attach && o.trackUp === undefined ? [s.subject] : null);
    if (faces) s.faces = { kind: o.kind || 'track', live: !!tr, list: faces.map(a => ({ a, eye: sub(a.eye, a.pos) })) };
    const p = this.g.promise(done => { s.done = done; });
    this.update(0, 0);
    if (!s.dur) this.finish(s);
    return p;
  }
  // Frame a character: ecu close medium full wide low high ots two. { from, side, angle, zoom, dur, push, blend, fov }
  frame(subject, kind = 'medium', o = {}) {
    const a = this.g.actor(subject); if (!a) return this.g.promise(r => r(false));
    const b = o.from ? this.g.actor(o.from) : null, eye = a.eye, side = o.side ?? 1;
    const k = clamp(a.frameScale || a.data.frame || (a.rig === 'quad' ? a.height / 1.5 : a.height / 1.8), 0.22, 30);
    const yaw = b ? yawTo(a.pos, b.pos) : a.yaw;
    let pos, look, fov, faces = [a], as = kind;
    if (kind === 'ots' && b && Math.abs(b.eye[1] - eye[1]) < 1.2) {
      const kb = clamp(b.height / 1.8, 0.4, 20), y2 = yawTo(b.pos, a.pos);
      pos = offset(b.pos, y2, Math.max(0.55 * kb, b.radius + 0.3) * side, 0, -1.3 * kb); pos[1] = b.eye[1] + 0.1 * kb;
      look = [eye[0], eye[1] - 0.12 * k, eye[2]]; fov = clamp((100 * k) / Math.max(0.5, dist(pos, look)), 22, 45);
    } else if ((kind === 'two' || kind === 'ots') && b) {
      const mid = mix(eye, b.eye, 0.5), span = Math.max(dist(eye, b.eye), a.height * 0.6, b.height * 0.6);
      look = [mid[0], mid[1] - 0.15 * Math.max(a.height, b.height), mid[2]]; faces = [a, b]; as = 'two';
      pos = offset(look, yaw + (Math.PI / 2) * side, 0, 0.1 * k, Math.max(1.2, span * 1.9)); fov = 40;
    } else {
      const [d, dy, f, an] = FRAMES[kind] || FRAMES.medium;
      look = [eye[0], eye[1] + dy * k, eye[2]];
      let ang = o.angle ?? an * side;
      // Swing wide of a partner who stands between the subject and the lens.
      if (b && o.angle === undefined && !a.mount && !b.mount) {
        const gap = Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]), clear = (b.radius || 0.35) + 0.35 * k;
        if (gap < d * k * (o.zoom ?? 1) + clear) ang = side * Math.max(an, Math.min(1.25, Math.asin(Math.min(1, clear / Math.max(gap, 0.01)))));
      }
      pos = offset(look, yaw + ang, 0, (kind === 'low' ? -0.9 : kind === 'high' ? 1.8 : 0.03) * k, d * k * (o.zoom ?? 1)); fov = f;
    }
    const dir = sub(pos, look), l = Math.hypot(...dir), n = norm(dir), hit = o.noclip ? null : this.g.world.ray(look, n, l, 'cam');
    if (hit) pos = along(look, n, Math.max(0.3 * k, hit.t - 0.15));
    const push = o.push ?? (o.dur ? 0.08 : 0);
    return this.shot({ pos, look, fov: o.fov ?? fov, dur: o.dur, blend: o.blend, blur: o.blur ?? (kind === 'wide' || kind === 'full' ? 0.2 : 0.6), to: push ? { pos: mix(pos, look, push) } : undefined, track: o.track, subject: a, faces: o.fit === false ? [] : faces, kind: as, ease: 'linear' });
  }
  orbit(subject, o = {}) {
    this.endShot(); const w = this.g.locate(subject), base = o.abs ? 0 : w.yaw || 0, h = w.actor?.height || 1.8;
    this.mode = 'orbit'; this.custom = null; this.blur = o.blur ?? 0.3; this.focusAt = undefined; this.cut(o.blend ?? 0);
    const r = o.radius ?? h * 1.8, up = o.height ?? h * 0.7;
    const s = this.shotState = { w, t: 0, dur: o.dur ?? 3, a0: base + (o.from ?? 0), a1: base + (o.to ?? Math.PI), r0: r, r1: o.radiusTo ?? r, h0: up, h1: o.heightTo ?? up, up: o.up ?? h * 0.6, fov: o.fov ?? 50, ease: EASE[o.ease] || EASE.inOut };
    const p = this.g.promise(done => { s.done = done; }); this.update(0, 0); return p;
  }
  // fn(cam, dt, realDt) writes cam.pos, cam.look, cam.fov.
  drive(fn, o = {}) { this.endShot(); this.mode = 'custom'; this.custom = fn; this.shotState = null; this.blur = o.blur ?? 0; this.focusAt = undefined; this.cut(o.blend ?? 0); this.update(0, 0); return this; }
  addShake(v) { this.trauma = clamp(this.trauma + v); }

  update(dt, rdt = dt) {
    const g = this.g; let { pos, look, fov, roll } = this;
    if (this.mode === 'follow') {
      const a = this.target || g.player;
      if (a) {
        const inp = g.input, o = this.opts, body = a.mount?.on?.height ? a.mount.on : a, h = body.height || 1.8;
        const k = h < 1.2 ? Math.max(0.3, h / 1.2) : h > 2.4 ? h / 2.1 : 1;
        const want = (o.dist ?? TUNE.camDistM * k * (a.mount ? 1.3 : 1)) * (this.assist ? this.zoom || 1 : 1); this.dist = want;
        if (inp.lookX || inp.lookY) this.idleLook = 0; else this.idleLook += rdt;
        if (o.fixedYaw !== undefined) this.yaw = rdt ? dampAngle(this.yaw, o.fixedYaw, 4, rdt) : o.fixedYaw;
        else { this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, TUNE.camPitchMin, TUNE.camPitchMax); }
        if (o.align !== false && o.fixedYaw === undefined && this.idleLook > TUNE.camAutoAlignDelaySec && body.speed > 1 && (inp.device !== 'keys' || o.align || a.mount) && Math.abs(inp.x) > 0.2 || (o.align && body.speed > 1 && this.idleLook > 1))
          this.yaw = dampAngle(this.yaw, body.yaw, (o.alignRate || TUNE.camAutoAlignRate) * (a.mount ? 2 : 1), rdt);
        this.assist?.(this, a, rdt);
        const goal = [body.pos[0], body.pos[1] + (o.height ?? h * TUNE.camHeightFrac * (body.crouch ? 0.75 : 1)), body.pos[2]];
        this.pivot = !this.pivot || !rdt || dist(this.pivot, goal) > 10 * k ? goal : [damp(this.pivot[0], goal[0], 25, rdt), damp(this.pivot[1], goal[1], TUNE.camFollowRate * 0.6, rdt), damp(this.pivot[2], goal[2], 25, rdt)];
        const cp = Math.cos(this.pitch), f = [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp], r = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
        let piv = this.pivot; const sh = (o.shoulder ?? TUNE.camShoulderM) * k;
        if (sh) { const hs = g.world.ray(piv, sh > 0 ? r : r.map(v => -v), Math.abs(sh) + 0.2, 'cam'); piv = along(piv, r, Math.sign(sh) * (hs ? Math.max(0, hs.t - 0.2) : Math.abs(sh))); }
        const back = f.map(v => -v), hit = g.world.ray(piv, back, want + 0.25, 'cam'), d = hit ? Math.max(0.3 * k, hit.t - 0.25) : want;
        this.cur = !rdt || this.cur === undefined || d < this.cur ? d : damp(this.cur, d, 4, rdt);
        pos = along(piv, back, this.cur); look = along(pos, f, 10); roll = 0; this.focus = this.cur;
        fov = rdt ? damp(this.fov, this.baseFov ?? TUNE.camFovDeg, 6, rdt) : this.baseFov ?? TUNE.camFovDeg;
      }
    } else if (this.mode === 'shot' && this.shotState) {
      const s = this.shotState; s.t += rdt; const u = s.dur ? s.ease(clamp(s.t / s.dur)) : 1;
      pos = s.path ? spline(s.path, u) : mix(s.A.pos, s.B.pos, u); look = mix(s.A.look, s.B.look, u); fov = lerp(s.A.fov, s.B.fov, u); roll = lerp(s.A.roll, s.B.roll, u);
      if (s.attach && s.rel) pos = offset(s.attach.pos, s.attach.yaw || 0, ...s.rel);
      if (s.track) { const tp = this.point(s.track, s.trackUp); look = s.sm && rdt ? damp3(s.sm, tp, 8, rdt) : tp; s.sm = look; }
      this.finish(s);
    } else if (this.mode === 'orbit' && this.shotState) {
      const s = this.shotState; s.t += rdt; const u = s.ease(clamp(s.t / s.dur)), c = s.w.actor ? s.w.actor.pos : s.w.thing ? s.w.thing.pos : s.w.pos;
      const an = lerp(s.a0, s.a1, u), r = lerp(s.r0, s.r1, u);
      pos = [c[0] + Math.sin(an) * r, c[1] + lerp(s.h0, s.h1, u), c[2] + Math.cos(an) * r]; look = [c[0], c[1] + s.up, c[2]]; fov = s.fov; roll = 0;
      this.finish(s);
    } else if (this.mode === 'custom' && this.custom) { this.custom(this, dt, rdt); ({ pos, look, fov, roll } = this); }
    if (this.mode !== 'follow') this.focus = this.focusAt ?? dist(pos, look);
    const b = this.blendState;
    if (b) {
      b.t += rdt; const u = smooth(b.t / b.dur), from = along(b.pos, norm(sub(b.look, b.pos)), dist(pos, look));
      pos = mix(b.pos, pos, u); look = mix(from, look, u); fov = lerp(b.fov, fov, u); roll = lerp(b.roll, roll, u);
      if (b.t >= b.dur) this.blendState = null;
    }
    Object.assign(this, { pos, look, fov, roll });
    this.trauma = Math.max(0, this.trauma - TUNE.shakeDecayPerSec * rdt);
    const q = this.trauma * this.trauma * (this.mode === 'follow' ? Math.max(1, this.dist / 5) : 1), t = g.clock, w = this.sway * 0.012;
    this.shake = [Math.sin(t * 41) * 0.6 * q * TUNE.shakeMaxM + Math.sin(t * 23.3) * 0.4 * q * TUNE.shakeMaxM + Math.sin(t * 0.8) * w, Math.sin(t * 47.1) * 0.6 * q * TUNE.shakeMaxM + Math.sin(t * 29.9) * 0.4 * q * TUNE.shakeMaxM + Math.sin(t * 1.1 + 2) * w, Math.sin(t * 37.7) * this.trauma * this.trauma * TUNE.shakeMaxRad];
  }
  finish(s) { if (s.done && s.t >= s.dur) { const d = s.done; s.done = null; d(true); } }
}
