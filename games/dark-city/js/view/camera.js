// Follow camera, conversation coverage and authored shots.
import { F } from '../core/feel.js';
import { Closer } from './lens.js';
import { Follow, pitches } from './follow.js';
import { clamp, lerp, damp, wrap, yawTo, dist2, dist3, smooth, turnTo } from '../core/util.js';

const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];

const faceOf = a => a.face();

export class Rig {
  constructor() { this.pos = [0, 2, 5]; this.at = [0, 1, 0]; this.fov = 55; this.dist = 3; this.pivot = null; this.key = ''; this.from = null; this.blend = 1; this.idle = 0; this.t = 0; this.focus = 4; this.aperture = 0; this.side = 1; this.mode = 'follow'; this.closer = new Closer(); }

  // Keeps a camera position on the near side of walls.
  fit(g, at, pos, pad = 0.25) {
    const d = [pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]], L = Math.hypot(...d) || 1e-3, n = d.map(v => v / L);
    const t = g.world.ray(at, n, L + pad, 'cam');
    const k = Math.max(0.3, Math.min(L, t - pad));
    return [at[0] + n[0] * k, at[1] + n[1] * k, at[2] + n[2] * k];
  }

  // Chooses the clearest of several angles around a subject.
  around(g, at, yaw, dist, up, prefer = [0.5, -0.5, 0.9, -0.9, 0.2, -0.2, 1.4, -1.4, 2.2, -2.2, 3.1]) {
    let best = null, bs = -1;
    for (const o of prefer) {
      const a = yaw + o * this.side, p = [at[0] + Math.sin(a) * dist, at[1] + up, at[2] + Math.cos(a) * dist];
      const q = this.fit(g, at, p), s = dist3(q, at) / dist - Math.abs(o) * 0.08;
      if (s > bs) { bs = s; best = q; }
      if (s > 0.9) break;
    }
    return best;
  }

  subject(g, s) {
    const ref = s.on, a = typeof ref === 'string' ? (ref === 'me' ? g.me : g.actors.get(ref)) : null;
    const kind = s.kind || 'mid';
    if (a) {
      const h = faceOf(a), o = s.with ? g.actor(s.with) : g.partner(a);
      const yaw = o && kind !== 'back' ? yawTo(a.p, o.p) : a.yaw;
      if (kind === 'two' && o) return this.two(g, a, o, s);
      if (kind === 'over' && o) return this.over(g, a, o);
      const [dist, up, drop, fov] = { close: [1.15, 0.02, 0.08, 38], mid: [2.1, -0.05, 0.35, 42], wide: [4.5, 0.4, 0.6, 50], low: [2.4, -0.9, 0.2, 50], high: [3.5, 2.2, 0.6, 50], back: [2.6, 0.2, 0.3, 50], watch: [3.6, 0.3, 0.5, 46], full: [3.4, -0.2, 0.7, 45] }[kind] || [2.1, 0, 0.35, 42];
      const at = add(h, 0, -drop, 0);
      const base = kind === 'back' ? a.yaw + Math.PI : yaw;
      const pos = this.around(g, at, base + (s.ang || 0), s.dist || dist, s.up ?? up, s.ang !== undefined ? [0, 0.3, -0.3, 0.7, -0.7] : undefined);
      return { pos, at, fov: s.fov || fov, ap: kind === 'close' ? 0.8 : kind === 'mid' ? 0.5 : 0.2, who: a };
    }
    const at = g.aim(ref), th = g.things[ref], b = !th && g.city?.get(ref);
    const size = b ? Math.max(b.w, b.h) * 0.6 : th ? Math.max(0.4, th.size) : 1;
    const dist = s.dist || (kind === 'close' ? size * 2.2 + 0.3 : kind === 'wide' ? size * 5 + 3 : size * 3 + 1.2);
    const yaw = (g.me && dist2(g.me.p, at) > 0.5 ? yawTo(at, g.me.p) : th ? th.yaw : 0) + (s.ang || 0);
    return { pos: this.around(g, at, yaw, dist, s.up ?? dist * 0.25), at, fov: s.fov || 45, ap: size < 1 ? 0.7 : 0.1 };
  }
  over(g, a, o) {
    const h = faceOf(a), k = faceOf(o), yaw = yawTo(a.p, o.p), d = dist2(h, k);
    const sx = Math.cos(yaw) * this.side, sz = -Math.sin(yaw) * this.side;
    const at = add(h, 0, -0.12, 0);
    let pos = [k[0] + Math.sin(yaw) * 0.9 + sx * 0.55, k[1] + 0.08, k[2] + Math.cos(yaw) * 0.9 + sz * 0.55];
    const q = this.fit(g, at, pos);
    if (dist3(q, at) < d + 0.3) return { pos: this.around(g, at, yaw, 1.8, 0), at, fov: 40, ap: 0.6, who: a };
    return { pos: q, at, fov: clamp(30 + d * 2, 32, 45), ap: 0.6, who: a };
  }
  two(g, a, o, s = {}) {
    const h = faceOf(a), k = faceOf(o), mid = V(h, k, 0.5), d = Math.max(1, dist2(h, k)), yaw = yawTo(h, k);
    const at = add(mid, 0, -0.35, 0), dist = s.dist || d * 1.1 + 2.2;
    return { pos: this.around(g, at, yaw, dist, s.up ?? 0.1, [1.57, 1.2, 1.9, -1.57, -1.2, -1.9, 0.6, 2.5]), at, fov: s.fov || 45, ap: 0.3, who: a, also: o };
  }

  cover(g) {
    const T = g.cam.talk;
    if (T.fixed) {
      if (this.fixedL !== T.lines) { this.fixedL = T.lines; this.fixedT = this.t; }
      return this.authored(g, typeof T.fixed === 'string' ? g.kit.shots[T.fixed] : T.fixed, this.t - this.fixedT);
    }
    let a = T.a;
    if (!a || !a.show || g.line?.inner) a = g.me && g.me.show ? g.me : [...g.actors.values()].find(x => x.show);
    if (!a) return null;
    const o = g.partner(a), i = T.i, n = T.lines.length;
    const hot = /grief|tender|fear|menace|pleading|whisper|sad|awe/.test(g.line?.l.mood || '');
    if (!o) return this.subject(g, { on: a.id, kind: hot || g.line?.inner ? 'close' : 'mid' });
    if (i === 0 && n > 2) return this.two(g, a, o);
    if (hot) return this.subject(g, { on: a.id, kind: 'close' });
    if (i % 4 === 3) return this.two(g, o, a);
    return this.over(g, a, o);
  }

  authored(g, s, t) {
    let v = this.frame(g, s, t);
    if (v && (s.lens || s.keep)) v = { ...v, keep: true };
    if (v && (s.light !== undefined || s.subject !== undefined)) return { ...v, light: v.light ?? s.light, subject: v.subject ?? s.subject };
    return v;
  }
  frame(g, s, t) {
    if (s.fn) return s.fn(g, t, this);
    if (s.on) {
      if (s.track || !this.cache || this.cache.s !== s) this.cache = { s, v: this.subject(g, s) };
      const v = this.cache.v;
      if (s.orbit) { const a = t * s.orbit, dx = v.pos[0] - v.at[0], dz = v.pos[2] - v.at[2]; return { ...v, pos: [v.at[0] + dx * Math.cos(a) + dz * Math.sin(a), v.pos[1], v.at[2] - dx * Math.sin(a) + dz * Math.cos(a)] }; }
      if (s.push) return { ...v, pos: V(v.pos, v.at, Math.min(0.5, t * s.push)) };
      return v;
    }
    const P = r => (Array.isArray(r) ? r : g.aim(r));
    const u = s.dur ? (s.linear ? clamp(t / s.dur, 0, 1) : smooth(t / s.dur)) : 0;
    let pos = P(s.pos), at = P(s.at);
    if (s.to) pos = V(pos, P(s.to), u);
    if (s.at2) at = V(at, P(s.at2), u);
    if (s.rel) { const o = g.where(s.rel), c = Math.cos(o.yaw), n = Math.sin(o.yaw), W = p => [o.p[0] + p[0] * c + p[2] * n, o.p[1] + p[1], o.p[2] - p[0] * n + p[2] * c]; pos = W(pos); if (Array.isArray(s.at)) at = W(at); }
    return { pos, at, fov: lerp(s.fov || 50, s.fov2 || s.fov || 50, u), ap: s.ap ?? 0.15, roll: s.roll ? lerp(s.roll, s.roll2 ?? s.roll, u) : 0 };
  }

  follow(g, dt, inp) {
    const me = g.me, c = g.cam, task = g.task, inside = g.kit.interior, sc = g.scene.cam || {};
    if (!F.camCompose || sc.plain || task?.b.k === 'travel' || me.ride || me.fly) return this.chase(g, dt, inp);
    const C = this.comp ||= new Follow(), snap = this.snap || !this.pivot;
    if (this.compN !== g.sceneN) { this.compN = g.sceneN; C.reset(); }
    C.comfort = this.comfort?.motion ?? 1;
    const [d0, fov0, h0, rise, look, sh0, lean] = C.stance(g, dt, snap);
    const kind = task?.b.k, tall = me.h / 1.8, narrow = clamp((1.5 - (this.aspect || 1.78)) / 0.8, 0, 1);
    const running = me.speed > 3.5;
    C.run = snap ? 0 : damp(C.run, running ? 1 : 0, 2, dt);
    let dist = (sc.dist ? sc.dist * (d0 / (inside ? 2.8 : 3.6)) : d0) + C.run * F.camRunBackM;
    if (g.tuner.holding) dist *= 0.92;
    C.hold = snap || !C.hold ? dist : damp(C.hold, dist, 5, dt); dist = C.hold;
    const low = /^(sit|kneel|crouch|cower)/.test(me.pose || '') ? 0.75 : 1;
    const target = [me.p[0], me.p[1] + (sc.h || h0) * tall * low, me.p[2]];
    if (!this.pivot || dist3(this.pivot, target) > 12) this.pivot = target.slice();
    const k = 1 - Math.exp(-F.camFollow * dt), ky = 1 - Math.exp(-(me.ground ? 8 : 3) * dt);
    this.pivot[0] += (target[0] - this.pivot[0]) * k; this.pivot[2] += (target[2] - this.pivot[2]) * k; this.pivot[1] += (target[1] - this.pivot[1]) * ky;

    if (inp && (inp.lx || inp.ly)) this.idle = 0; else this.idle += dt;
    if (this.idle > 1.5 && me.speed > 1 && inp && inp.my > 0.3 && !g.tuner.holding) c.yaw = turnTo(c.yaw, me.yaw, F.camAuto * dt * (task?.run ? 2 : 1));
    if (g.tuner.held && g.tuner.held.b && this.idle > 0.5) c.yaw = turnTo(c.yaw, yawTo(me.p, g.tuner.held.aim()), 0.8 * dt);

    const [boom, dip0] = pitches(c.pitch, rise, look);
    const room = (yaw, pitch) => { const q = Math.cos(pitch); return g.world.ray(this.pivot, [-Math.sin(yaw) * q, Math.sin(pitch), -Math.cos(yaw) * q], dist + 0.3, 'cam') - 0.25; };
    const roaming = !g.tuner.holding && ['go', 'find', 'follow', 'sneak', 'chase'].includes(kind);
    if (this.snap && roaming && !sc.fixedYaw) { // arriving with a wall at one's back: step aside for a clearer view
      const want = Math.min(dist, 2.2); let best = room(c.yaw, boom), pick = 0;
      if (best < want * 0.7) {
        for (const o of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const r = Math.min(want, room(c.yaw + o, boom)) - Math.abs(o) * 0.5; if (r > best + 0.3) { best = r; pick = o; } }
        c.yaw += pick;
      }
    }
    const r0 = room(c.yaw, boom), lift = r0 < 1.6 ? clamp((1.6 - r0) * 0.45, 0, 0.5) : 0;
    this.lift = this.snap ? lift : damp(this.lift || 0, lift, 4, dt);
    const pitch = Math.min(1.2, boom + this.lift), cp = Math.cos(pitch), back = [-Math.sin(c.yaw) * cp, Math.sin(pitch), -Math.cos(c.yaw) * cp];

    const wide = (sc.shoulder ?? sh0) * (1 - narrow * 0.6);
    // a little room ahead when moving across the frame
    const across = -(me.v[0] * Math.cos(c.yaw)) + me.v[2] * Math.sin(c.yaw);
    C.ahead = snap ? 0 : damp(C.ahead, clamp(across / 4, -1, 1) * F.camAheadM * C.comfort, F.camAheadK, dt);
    const sh = wide * clamp((this.snap ? Math.min(dist, room(c.yaw, pitch)) : this.dist) / 2.2, 0.4, 1) + C.ahead;
    let piv = [this.pivot[0] - Math.cos(c.yaw) * sh, this.pivot[1], this.pivot[2] + Math.sin(c.yaw) * sh];
    if (sh) piv = this.fit(g, this.pivot, piv, 0.15);
    const free = Math.max(0.35, Math.min(dist, g.world.ray(piv, back, dist + 0.3, 'cam') - 0.25));
    this.dist = free < this.dist ? damp(this.dist, free, F.camIn, dt) : damp(this.dist, free, F.camOut, dt);
    if (this.snap) this.dist = free;
    const pos = [piv[0] + back[0] * this.dist, piv[1] + back[1] * this.dist, piv[2] + back[2] * this.dist];

    const dip = dip0 + this.lift * 0.6;
    // pushed in by a wall, open the lens part of the way so the room stays readable
    const squeeze = clamp(1 - this.dist / Math.max(dist, 0.1), 0, 0.6);
    const base = (sc.fov || fov0 + narrow * 6) + squeeze * 12;
    // never so far up that the figure leaves the bottom of the frame
    const up = Math.tan(base * Math.PI / 360) * 0.72, waist = Math.atan2(pos[1] - (this.pivot[1] - 0.5 * tall), Math.max(0.5, this.dist * cp));
    C.lean(g, pos, c.yaw, dip, lean, dt, snap, inp, Math.atan(up) - (waist - dip));
    const lp = dip + C.tilt, lc = Math.cos(lp), ly = c.yaw + C.pan;
    const L = this.dist + 4, at = [pos[0] + Math.sin(ly) * lc * L, pos[1] - Math.sin(lp) * L, pos[2] + Math.cos(ly) * lc * L];
    let fov = base + C.run * F.fovRunAdd * 0.7 * C.comfort;
    if (g.tuner.holding) fov += F.fovTuneAdd * 0.7;
    return { pos, at, fov, ap: 0, focus: this.dist };
  }

  // The plainer camera, kept for vehicles and flight.
  chase(g, dt, inp) {
    const me = g.me, c = g.cam, task = g.task, inside = g.kit.interior, sc = g.scene.cam || {};
    const veh = task?.b.k === 'travel' || me.ride;
    let dist = sc.dist || (me.fly ? 7 : veh ? (task?.boat ? 6 : 7.5) : inside ? F.camDistInM : F.camDistM);
    if (task?.b.k === 'fight' || task?.b.k === 'duel') dist += inside ? 0.8 : 1.5;
    if (task?.b.k === 'shape' || task?.b.k === 'oppose') dist += inside ? 0.5 : 2.5;
    if (g.tuner.holding && !veh) dist *= 0.9;
    const h = me.fly ? 1.6 : veh ? (task?.boat ? 1.8 : 2) : (sc.h || F.camHeightM) * (me.h / 1.8);
    const target = [me.p[0], me.p[1] + h, me.p[2]];
    if (!this.pivot || dist3(this.pivot, target) > 12) this.pivot = target.slice();
    const k = 1 - Math.exp(-F.camFollow * dt), ky = 1 - Math.exp(-(me.ground || me.fly ? 8 : 3) * dt);
    this.pivot[0] += (target[0] - this.pivot[0]) * (veh ? 1 : k); this.pivot[2] += (target[2] - this.pivot[2]) * (veh ? 1 : k); this.pivot[1] += (target[1] - this.pivot[1]) * ky;

    // drift behind movement when the player isn't steering the view
    if (inp && (inp.lx || inp.ly)) this.idle = 0; else this.idle += dt;
    if (veh && task?.th) { if (this.idle > 1.2) { c.yaw = turnTo(c.yaw, task.th.yaw, (0.5 + Math.abs(wrap(task.th.yaw - c.yaw)) * 2.5) * dt); c.pitch = damp(c.pitch, 0.2, 2, dt); } }
    else if (this.idle > 1.5 && me.speed > 1 && inp && inp.my > 0.3 && !g.tuner.holding) c.yaw = turnTo(c.yaw, me.yaw, F.camAuto * dt * (task?.run ? 2 : 1));
    if (g.tuner.held && g.tuner.held.b && this.idle > 0.5) c.yaw = turnTo(c.yaw, yawTo(me.p, g.tuner.held.aim()), 0.8 * dt);

    const room = (yaw, pitch) => { const q = Math.cos(pitch); return g.world.ray(this.pivot, [-Math.sin(yaw) * q, Math.sin(pitch), -Math.cos(yaw) * q], dist + 0.3, 'cam') - 0.25; };
    const kind = task?.b.k, roaming = !veh && !me.fly && !g.tuner.holding && ['go', 'find', 'follow', 'sneak', 'chase'].includes(kind);
    if (this.snap && roaming && !sc.fixedYaw) { // arriving with a wall at one's back: step aside for a clearer view
      const want = Math.min(dist, 2.2); let best = room(c.yaw, c.pitch), pick = 0;
      if (best < want * 0.7) {
        for (const o of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const r = Math.min(want, room(c.yaw + o, c.pitch)) - Math.abs(o) * 0.5; if (r > best + 0.3) { best = r; pick = o; } }
        c.yaw += pick;
      }
    }
    // cramped against a wall, climb and look down over the shoulder
    let lift = 0;
    if (!veh && !me.fly) { const r0 = room(c.yaw, c.pitch); if (r0 < 1.6) lift = clamp((1.6 - r0) * 0.45, 0, 0.5); }
    this.lift = this.snap ? lift : damp(this.lift || 0, lift, 4, dt);
    const pitch = Math.min(1.2, c.pitch + this.lift), cp = Math.cos(pitch), f = [Math.sin(c.yaw) * cp, -Math.sin(pitch), Math.cos(c.yaw) * cp];
    const sh = veh || me.fly ? 0 : (sc.shoulder ?? F.camShoulderM) * (inside ? 0.8 : 1);
    let piv = [this.pivot[0] - Math.cos(c.yaw) * sh, this.pivot[1], this.pivot[2] + Math.sin(c.yaw) * sh];
    if (sh) piv = this.fit(g, this.pivot, piv, 0.15);
    const back = [-f[0], -f[1], -f[2]];
    let free = Math.min(dist, g.world.ray(piv, back, dist + 0.3, 'cam') - 0.25);
    free = Math.max(0.35, free);
    this.dist = free < this.dist ? damp(this.dist, free, F.camIn, dt) : damp(this.dist, free, F.camOut, dt);
    if (this.snap) this.dist = free;
    const pos = [piv[0] + back[0] * this.dist, piv[1] + back[1] * this.dist, piv[2] + back[2] * this.dist];
    const lp = c.pitch + this.lift * 0.6, lc = Math.cos(lp), at = [piv[0] + Math.sin(c.yaw) * lc * 4, piv[1] - Math.sin(lp) * 4, piv[2] + Math.cos(c.yaw) * lc * 4];
    let fov = sc.fov || (inside ? F.fovInDeg : F.fovDeg);
    if (me.speed > 3.5 || (veh && task?.v > 10) || me.fly) fov += F.fovRunAdd;
    if (g.tuner.holding) fov += F.fovTuneAdd;
    return { pos, at, fov, ap: 0, focus: this.dist };
  }

  update(g, dt, inp, aspect = 1.78) {
    this.t += dt; this.aspect = aspect;
    const c = g.cam; let v = null, key, mode, blend = F.camBlendSec;
    if (this.sceneN !== g.sceneN) { this.sceneN = g.sceneN; this.snap = true; this.pivot = null; this.key = ''; this.cache = null; this.last = null; this.held = 0; this.closer = new Closer(); }
    if (this.override) { v = this.override(dt, g, this); key = 'o'; mode = 'shot'; blend = 0; }
    else if (c.shot) { c.shot.t += dt; v = this.authored(g, c.shot, c.shot.t); key = 's' + c.shot.n; mode = 'shot'; blend = c.shot.blend || 0; }
    else if (c.talk && !g.scene.noCover) {
      key = c.talk.fixed ? 'tf' : 't' + c.talk.i + ':' + (c.talk.a?.id || '');
      if (this.talkLines !== c.talk.lines) { this.talkLines = c.talk.lines; this.side = -this.side; this.talkN = (this.talkN || 0) + 1; }
      key += ':' + this.talkN;
      if (key !== this.key || !this.cov) this.cov = this.cover(g);
      v = this.cov; mode = 'talk'; blend = 0;
      if (v) { const u = Math.min(0.12, (this.covT = key === this.key ? this.covT + dt : 0) * 0.012); v = { ...v, pos: V(v.pos, v.at, u) }; if (c.talk.light !== undefined) v.light = c.talk.light; if (c.talk.subject !== undefined) v.subject = c.talk.subject; }
    }
    let recut = false;
    if (v && !this.override) { v = this.closer.apply(g, v, key, this, dt, aspect); recut = this.closer.cut; }
    // A shot outlasts its beat: through the fade that ends a scene, and through a pause before the next shot.
    if (v) { this.last = { v, key, mode, n: c.freed }; this.held = 0; }
    else if (this.last && this.key === this.last.key) {
      const T = g.task, wait = T && (!T.free || g.locked) && !T.moves && c.freed === this.last.n && (g.choice || (this.held += dt) < F.camHoldSec);
      if (g.leaving || wait) ({ v, key, mode } = this.last);
    }
    if (!v) this.last = null;
    if (!v && g.me) { v = this.follow(g, dt, inp); key = 'f' + c.n; mode = 'follow'; blend = this.mode === 'follow' ? 0 : this.mode === 'talk' ? 0.5 : 0.6; }
    if (!v) { const s = g.kit.shots.main || Object.values(g.kit.shots)[0]; v = s ? this.authored(g, s, this.t) : { pos: [0, 3, 8], at: [0, 1, 0], fov: 50, ap: 0 }; key = 'idle'; mode = 'shot'; }
    let cut = recut && !this.from;
    if (key !== this.key) {
      if (this.snap || !blend || !this.key) { cut = true; this.from = null; if (mode === 'follow') { this.snap = true; this.pivot = null; v = this.follow(g, dt, inp); } }
      else { this.from = { pos: this.pos, at: this.at, fov: this.fov }; this.blend = 0; this.blendT = blend; }
      this.key = key; this.mode = mode;
    }
    this.snap = false;
    let { pos, at, fov } = v;
    if (this.from) { this.blend = Math.min(1, this.blend + dt / this.blendT); const u = smooth(this.blend); pos = V(this.from.pos, pos, u); at = V(this.from.at, at, u); fov = lerp(this.from.fov, fov, u); if (this.blend >= 1) this.from = null; }
    else if (mode === 'follow' && !cut) fov = damp(this.fov, fov, 4, dt);
    this.pos = pos; this.at = at; this.fov = fov; this.cut = cut; this.roll = v.roll || 0;
    this.who = v.subject !== undefined ? (v.subject === 'me' ? g.me : g.actors.get(v.subject) || null) : v.who || null; this.also = v.also || null; this.named = v.subject !== undefined;
    this.light = v.light !== undefined ? v.light : c.light;
    this.focus = v.focus ?? dist3(pos, at); this.aperture = damp(this.aperture, v.ap || 0, cut ? 100 : 5, dt);
    // portrait screens need a taller lens to keep the same width in view
    this.vfov = aspect < 1.3 ? Math.min(95, fov * (1 + (1.3 - aspect) * 0.75)) : fov;
    return this;
  }
}
