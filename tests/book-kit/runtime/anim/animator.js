// The runtime animator for one figure.
import * as THREE from '../three.js';
import { rng } from '../core/util.js';
import { TUNE as T, TIERS } from './tuning.js';
import { clamp, lerp, damp, smooth, wrap, qaxis, qmul, qrot, qirot, qyaw } from './math.js';
import { B, MIRROR, Pose, Skel, weights, flipMask, driveTwist, LIMB } from './skeleton.js';
import { Inertia, layer, additive } from './blend.js';
import { Hands, setHand, HAND_POSES } from './hands.js';
import { SHIFTS, ageGroup } from './library.js';
import { makeStyle } from './style.js';
import { KINDS, gripFrame, socket, socketPoint } from './props.js';
import { Body } from './collide.js';
import { body } from './body.js';
import { Performer } from './perform.js';
import { targetPos, figureOf } from './target.js';

const _q = new Float64Array(4), _r0 = [0, 0, 0, 0], _r1 = [0, 0, 0, 0], _r2 = [0, 0, 0, 0], _r3 = [0, 0, 0, 0], _v = new Float64Array(3);
const _tv = new THREE.Vector3(), _tq = new THREE.Quaternion(), _ts = new THREE.Vector3();
const SPINE = [1, 2, 3];

const doneHandle = name => ({ name, t: 0, dur: 0, done: true, active: false, missing: true, promise: Promise.resolve(false), stop() { return this; }, release() { return this; }, seek() { return this; }, resume() { return this; }, setSpeed() { return this; }, deflect() { return this; } });

class Action {
  constructor(a, clip, mirror, o, name) {
    this.a = a; this.clip = clip; this.name = name || clip.name; this.o = o; this.mirror = mirror;
    const m = clip.m;
    this.dur = clip.dur; this.t = clamp(o.at || 0, 0, this.dur); this.prev = this.t - 1e-6; this.age = 0;
    this.loop = o.loop ?? false; this.speed = o.speed ?? 1; this.weight = o.weight ?? 1;
    this.hold = o.hold ?? !!m.hold; this.done = false; this.active = true; this.manual = false;
    this.priority = o.priority ?? (m.cat === 'react' ? 2 : m.hits ? 1 : 0);
    this.additive = !!o.additive; this.w = 0; this.out = false;
    const strike = !!m.hits, hit = m.cat === 'react';
    this.fade = o.fade ?? (hit ? T.hitFadeSec : strike ? T.strikeFadeSec : T.fadeSec);
    this.fadeOut = o.fadeOut ?? T.fadeOutSec; this.sharp = strike || hit;
    // time warp
    const wind = o.windup != null && o.windup !== false;
    if (wind && o.hold === undefined) this.hold = 'windup';
    this.hitT = clip.hit >= 0 ? clip.hit : (o.event ? clip.event(o.event) : -1);
    if (this.hitT < 0 && (o.hitAt != null || this.hold === 'windup')) this.hitT = m.key ?? (m.events?.[0]?.[0]) ?? this.dur * 0.5;
    this.pre = this.speed; this.post = this.speed; this.skipFrom = -1;
    if (this.hold === 'windup') {
      // draw back and wait: for release(), or until `windup` seconds have passed
      this.windT = this.end = clip.windup >= 0 ? clip.windup : Math.max(0.02, this.hitT - Math.min(T.windupLeadSec, this.hitT * 0.4));
      if (this.t > this.end) this.t = this.prev = this.end;
      const lead = this.hitT - this.end, draw = Math.max(1e-3, this.end - this.t);
      this.windLeft = 0; this.windHeld = 0;
      if (typeof o.windup === 'number' && o.windup > 0) {
        if (o.hold === 'windup') this.pre = Math.max(0.05, draw / o.windup);
        else {
          // contact lands `windup` seconds from now
          this.autoLead = Math.min(lead, o.windup * (1 - T.windupDrawShare));
          this.autoAt = o.windup - this.autoLead; this.pre = Math.max(0.05, draw / Math.max(0.02, o.windup * T.windupDrawShare));
        }
      }
    } else if (o.hitAt != null && this.hitT > this.t) this.warpTo(o.hitAt);
    else if (o.dur) this.pre = this.post = (this.dur - this.t) / o.dur;
    if (o.recover && this.hitT >= 0) this.post = (this.dur - this.hitT) / o.recover;
    if (this.hold !== 'windup') this.end = this.hold === 'key' ? (m.key ?? (clip.hit >= 0 ? clip.hit + T.holdAfterHitSec : this.dur * 0.5)) : (o.until ?? this.dur);
    if (o.dur && o.fadeOut == null) this.fadeOut = Math.min(this.fadeOut, o.dur * 0.4);
    if (o.dur && o.fade == null) this.fade = Math.min(this.fade, o.dur * 0.25);
    if (o.manual) this.manual = true;
    this.rootMode = o.root ?? a.rootMotion;
    this.rootK = 1; this.turnK = 1;
    if (o.travel != null) {
      const d = m.root ? Math.hypot(m.root.move[0], m.root.move[2]) * a.sk.k : 0;
      if (d > 0.05 && o.dir == null) { this.rootK = o.travel / d; this.dashDir = Math.atan2(m.root.move[0] * (mirror ? -1 : 1), m.root.move[2]); }
      else { this.glide = o.travel; this.dashDir = o.dir ?? (d > 0.05 ? Math.atan2(m.root.move[0] * (mirror ? -1 : 1), m.root.move[2]) : 0); }
      // stretched far past its own stride, a move becomes a dash: feet leave the ground and the body leans in
      this.dash = o.dash ?? ((this.glide ? o.travel > 0.5 : this.rootK > T.dashFrom) && !m.hits);
    }
    if (o.angle != null && m.root?.turn) this.turnK = Math.abs(o.angle / m.root.turn);
    this.promise = new Promise(r => { this._res = r; });
    this.events = m.events || [];
  }
  // Make contact land `hitAt` seconds from now. Very short leads start late in the clip.
  warpTo(hitAt) {
    const o = this.o, lead = this.hitT - this.t, from = this.t;
    if (hitAt <= 1e-3) { this.t = this.hitT - 1e-4; this.prev = this.t - 1e-6; }
    else {
      let k = lead / hitAt; const max = o.maxRate ?? T.maxWindupRate;
      if (k > max && o.trim !== false) { this.t = this.hitT - hitAt * max; this.prev = this.t; k = max; }
      this.pre = k;
    }
    if (this.t > from) { this.skipFrom = Math.max(0, from); this.skipTo = this.t; }
    if (o.fade == null) this.fade = Math.min(this.fade, Math.max(0.02, hitAt * 0.6));
  }
  get winding() { return this.hold === 'windup' && this.active; }
  rate() { return this.hitT >= 0 && this.t < this.hitT ? this.pre : this.post; }
  get cancellable() { const c = this.clip.m.cancel; return this.out || this.done || this.t >= (c ?? this.dur * 0.7); }
  stop(fade) { if (this.active) this.a._end(this, fade ?? this.fadeOut, false); return this; }
  // Let a held action go on. After hold 'windup', `hitAt` is the seconds until contact.
  release(hitAt) {
    if (this.hold === 'windup') {
      this.hold = false; this.held = false; this.end = this.o.until ?? this.dur; this.autoAt = undefined;
      if (hitAt != null) this.warpTo(hitAt); else this.pre = this.speed;
      if (this.aimAt && this === this.a.main) { this.steer = 0; this.a.aimStrike(this); }
      return this;
    }
    if (this.hold === 'key') { this.hold = false; this.held = false; this.end = this.dur; } else if (this.hold) { this.hold = false; if (this.t >= this.end) this.stop(); } return this; }
  // Drive the clock from outside. Events between the last and this time still fire.
  setPhase(p) { return this.seek(p * this.dur); }
  seek(t) { if (!this.manual) this.prev = this.t; this.manual = true; this.seekFrom ??= this.t; this.t = this.loop ? ((t % this.dur) + this.dur) % this.dur : clamp(t, 0, this.dur); return this; }
  resume() { this.manual = false; return this; }
  setSpeed(s) { this.pre = this.post = this.speed = s; return this; }
  // The strike was stopped (a block or parry): recoil out of the follow-through.
  deflect(k = 1) {
    if (!this.active || this.deflected) return this;
    this.deflected = true; this.pre = this.post = -0.6 * k; this.hold = false; this.carry = 0;
    this.recoil = T.deflectSec; this.rootMode = 'ignore';
    const y = this.a.yaw; this.a.flinch([-Math.sin(y), 0, -Math.cos(y)], 0.5 * k);
    return this;
  }
  finish(ok) { if (!this.active) return; this.active = false; this.done = true; this.o.onEnd?.(ok, this); this.a.emit('end', { name: this.name, ok }); this._res(ok); }
}

export class Animator {
  constructor(sys, figure, o = {}) {
    this.sys = sys; this.lib = sys.lib; this.figure = figure; this.o = o;
    const meta = figure.meta || {};
    this.rand = rng(o.seed ?? (figure.id || 1));
    const sx = o.sex ?? meta.sex ?? (meta.sexK != null ? (meta.sexK < 0.5 ? 'f' : 'm') : 'm');
    this.sex = typeof sx === 'number' ? (sx < 0.5 ? 'f' : 'm') : /^f|w/i.test(sx) ? 'f' : 'm';
    this.age = o.age ?? meta.age ?? 30; this.group = ageGroup(this.age);
    this.sk = new Skel(figure.joints); this.hands = new Hands(this.sk);
    this.body = new Body(this.sk, figure.colliders?.length ? figure.colliders : meta.colliders);
    this.vary = o.vary !== false;
    this.style = makeStyle(o.style, this.vary ? this.rand : null, T.styleJitter, { ...meta, age: this.age, height: figure.height });
    this.pace = this.style.pace * (this.vary ? 1 + (this.rand() * 2 - 1) * T.paceJitter : 1);
    this.ground = o.ground || sys.ground || null;
    this.rootMotion = o.rootMotion || 'apply';
    this.autoMove = !!o.autoMove; this.seat = o.seat ?? null; this.seatMode = o.seatFeet || 'auto'; this.swing = o.swing ?? (this.group === 'child' ? 1 : this.group === 'teen' ? 0.4 : 0.15); this.paused = false; this.timeScale = o.timeScale ?? 1; this.gaitScale = o.gaitScale ?? 1;
    this.fixedLod = o.lod ?? null; this.lod = 0; this.acc = 0;
    this.mixed = new Pose(); this.last = new Pose(); this.out = new Pose();
    this.t1 = new Pose(); this.t2 = new Pose(); this.t3 = new Pose(); this.t4 = new Pose();
    this.inert = new Inertia(); this.pending = null;
    this.rp = new Float64Array(3); this.rq = new Float64Array([0, 0, 0, 1]); this.rs = 1; this.yaw = 0;
    this.listeners = {}; this.fired = []; this.layers = new Map(); this.acts = []; this.main = null; this.queued = null;
    this.held = [null, null]; this.handOver = [null, null];
    this.reaches = [null, null, null, null];
    this.lookT = null; this.lookO = {}; this.aimT = null; this.aimO = {};
    this.sp = new Float64Array(64);
    this.feet = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, ox: 0, oz: 0, w: 0, lock: false, planted: false, step: -1, fx: 0, fz: 0, fyaw: 0, dur: 0.3, gw: null, gy: 0, nx: 0, ny: 1, nz: 0 }));
    this.state = { base: '', act: null, t: 0, speed: 0, moving: false, posture: 'stand', phase: 0, rootDelta: { x: 0, y: 0, z: 0, yaw: 0 }, lookYaw: 0, lookPitch: 0 };
    this.gaitName = o.gait || null; this.idleName = o.idle || null;
    this.perf = o.perform === false ? null : new Performer(this);
    this.time = 0; this.frozen = 0; this.bridge = null; this.ride = null; this.posed = null;
    this.setGait(this.gaitName);
    this.base = null; this.baseT = this.vary ? this.rand() * 10 : 0; this.baseO = {};
    this.reset();
    this.phase = this.vary ? this.rand() : 0;
    this.breath = this.rand() * 6.28;
    figure.anim = this;
    this.off1 = figure.on?.('anim', dt => this.update(dt));
  }

  // ------------------------------------------------------------ helpers
  find(name) { return this.lib.find(name, this.sex); }
  clip(name) { return this.find(name)?.clip || null; }
  has(name) { return !!this.lib.exact(name.replace(/@m$/, ''), this.sex); }
  get rootDelta() { return this.state.rootDelta; }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return () => { const l = this.listeners[ev]; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  emit(ev, data) {
    const l = this.listeners[ev], all = this.listeners['*'];
    if (l) for (const f of l) f(data, this);
    if (all) for (const f of all) f({ type: ev, ...data }, this);
  }
  toWorld(x, y, z, o, i = 0) { const s = this.rs; qrot(o, i, this.rq, 0, x * s, y * s, z * s); o[i] += this.rp[0]; o[i + 1] += this.rp[1]; o[i + 2] += this.rp[2]; return o; }
  toModel(x, y, z, o, i = 0) { qirot(o, i, this.rq, 0, x - this.rp[0], y - this.rp[1], z - this.rp[2]); const s = 1 / this.rs; o[i] *= s; o[i + 1] *= s; o[i + 2] *= s; return o; }

  // Sample a clip into figure space.
  sample(clip, t, out, mirror = false, loop = clip.loop) {
    clip.sample(t, out, this.cubic, loop);
    if (mirror) out.mirror();
    const m = clip.m, refY = out.p[1];
    this.sk.fit(out);
    if (m.seat != null) {
      // furniture keeps its height whatever the body's size
      const want = this.seat ?? m.seat, off = (refY - m.seat) * this.sk.k;
      const w = m.from || m.to ? clamp((0.93 - refY) / Math.max(0.1, 0.93 - (m.seat + 0.2)), 0, 1) : 1;
      out.p[1] = lerp(out.p[1], want + off + (this.sk.m.off[1] - this.sk.ref.off[1] * this.sk.k), w);
      this.seatW = Math.max(this.seatW, w);
    }
    return out;
  }

  // ------------------------------------------------------------ control
  setGait(name) {
    this.gaitName = name || null;
    let key = name || (this.group !== 'adult' && this.lib.gaits[this.group] ? this.group : 'default');
    let def = typeof key === 'object' ? key : this.lib.gaits[key];
    if (!def) { if (this.clip(key)?.m.speed) def = { idle: this.idleName || 'idle', f: [key] }; else def = this.lib.gaits.default; }
    const get = (list, exact) => (list || []).map(n => {
      const mir = n.endsWith('@m'), base = mir ? n.slice(0, -2) : n;
      let c = this.lib.exact(base, this.sex), mirror = mir;
      if (!c) { const opp = base.replace(/_(l|r)$/, (_, s) => (s === 'l' ? '_r' : '_l')); if (opp !== base && (c = this.lib.exact(opp, this.sex))) mirror = !mir; }
      if (!c && !exact) { const r = this.find(n); if (r) { c = r.clip; mirror = r.mirror; } }
      return c && c.m.speed ? { clip: c, mirror, v: c.m.speed * this.sk.k } : null;
    }).filter((g, i, a) => g && a.findIndex(h => h && h.clip === g.clip) === i).sort((a, b) => a.v - b.v);
    let g = { key, def, f: get(def.f, !!def.fallback), b: get(def.b, true), l: get(def.l, true), r: get(def.r, true) };
    if (!g.f.length) g.f = get(this.lib.gaits[def.fallback || 'default'].f, false);
    if (!g.f.length) g.f = get(def.f, false);
    if (!g.f.length) { const any = [...this.lib.clips.values()].find(c => c.m.speed); if (any) g.f = [{ clip: any, mirror: false, v: any.m.speed * this.sk.k }]; }
    const idle = (!name && this.idleName) || def.idle || 'idle';
    g.idle = this.find(idle) || this.find('idle');
    if (!name && !this.idleName && this.vary && g.idle && g.idle.clip.name.replace(/_f$/, '') === 'idle') {
      const vs = this.lib.variants('idle', this.sex); if (vs.length > 1) g.idle = { clip: vs[Math.floor(this.rand() * vs.length)], mirror: false };
    }
    this.gait = g;
    return this;
  }

  transition(dur, sharp = false) { if (!this.fresh) this.pending = { dur: this.pending ? Math.min(this.pending.dur, dur) : dur, sharp }; }

  play(name, o = {}) {
    this.posed = null;
    if (name == null || name === 'loco' || name === 'move') {
      if (this.base) { this.shiftFrom(this.base.clip, 'stand', o); this.base = null; this.baseO = {}; this.transition(o.fade ?? T.baseFadeSec); }
      return this;
    }
    if (this.lib.gaits[name] && !this.has(name)) { this.setGait(name); this.base = null; this.transition(o.fade ?? T.baseFadeSec); return this; }
    let r = this.find(name);
    if (!r) { this.lib.warn(name); return this; }
    if (o.vary) { const vs = this.lib.variants(name, this.sex); if (vs.length) r = { clip: vs[Math.floor(this.rand() * vs.length)], mirror: r.mirror }; }
    // a gait clip as base selects that gait
    if (r.clip.m.speed && r.clip.loop && o.gait !== false && !o.speed && this.autoMove) { this.setGait(name); this.base = null; this.transition(o.fade ?? T.baseFadeSec); return this; }
    const mirror = r.mirror !== !!o.mirror;
    if (this.base && this.base.clip === r.clip && this.base.mirror === mirror) { Object.assign(this.baseO, o); if (o.t != null) this.baseT = o.t; else if (o.phase != null) this.setPhase(o.phase); return this; }
    const from = this.base?.clip || this.gait.idle?.clip;
    this.shiftFrom(from, r.clip.m.posture || 'stand', o);
    this.base = { clip: r.clip, mirror, name }; this.baseO = { ...o };
    this.baseT = o.t ?? o.at ?? (this.vary && r.clip.loop ? this.rand() * r.clip.dur : 0);
    if (o.phase != null) this.setPhase(o.phase);
    this.transition(o.fade ?? T.baseFadeSec);
    return this;
  }
  shiftFrom(from, to, o) {
    if (!T.autoShift || o.shift === false || this.fresh || !from || o.fade === 0) return;
    const a = from.m.posture || 'stand'; if (a === to) return;
    const n = SHIFTS[a + '>' + to];
    if (n && this.has(n)) this.act(n, { fade: 0.2, fadeOut: 0.3, shift: true, root: o.root ?? 'ignore' });
  }

  // Drive the base clip's clock from outside, in seconds. seek(null) lets it run again.
  seek(t) { if (t == null) { this.baseO.t = null; this.phaseLock = false; } else { this.baseT = t; this.baseO.t = t; } return this; }
  // Same, as a fraction 0..1 of the base clip or of the gait cycle. Figures given one phase move in unison.
  setPhase(p) {
    if (p == null) return this.seek(null);
    const u = ((p % 1) + 1) % 1;
    if (this.base) { const c = this.base.clip, loop = this.baseO.loop ?? c.loop; this.baseT = this.baseO.t = (loop ? u : clamp(p, 0, 1)) * c.dur; }
    else { this.phase = u; this.phaseLock = true; const c = this.curIdle?.clip || this.gait.idle?.clip; if (c) this.baseT = this.baseO.t = u * c.dur; }
    return this;
  }
  // A handle on the base clip shaped like the one act() returns.
  get baseHandle() {
    const a = this;
    return (this._bh ||= {
      get name() { return a.state.base; }, get clip() { return a.base?.clip || a.baseClip; }, get dur() { return this.clip?.dur || 0; },
      get t() { return a.base ? (a.base.clip.loop ? a.baseT % a.base.clip.dur : a.baseT) : a.phase * this.dur; },
      get phase() { return a.base ? this.t / (this.dur || 1) : a.phase; }, get active() { return true; }, get done() { return !!a.baseO.ended; },
      seek(t) { a.seek(t); return this; }, setPhase(p) { a.setPhase(p); return this; }, resume() { a.seek(null); return this; },
      setSpeed(s) { a.baseO.speed = s; return this; }, stop(fade) { a.play(null, { fade }); return this; }, release() { return this.stop(); },
    });
  }

  move(speed, dir = 0, o) {
    if (typeof dir === 'object' && dir) { o = dir; dir = 0; }
    if (typeof speed !== 'number') {
      const v = targetPos(speed, _v); if (!v) return this;
      qirot(_v, 0, this.rq, 0, v[0], 0, v[2]);
      speed = Math.hypot(_v[0], _v[2]) / this.rs; dir = speed > 1e-3 ? Math.atan2(_v[0], _v[2]) : this.dirT;
    }
    if (o?.gait !== undefined && o.gait !== this.gaitName) { this.setGait(o.gait); this.transition(T.baseFadeSec); }
    if (speed < 0) { speed = -speed; dir = (dir || 0) + Math.PI; }
    if (o?.phase != null) this.setPhase(o.phase);
    this.speedT = Math.max(0, speed || 0); if (this.speedT > 0.01) this.dirT = wrap(dir || 0);
    this.autoMove = false;
    return this;
  }

  // Turn in place by `angle` radians.
  turn(angle, o = {}) {
    angle = wrap(angle); if (Math.abs(angle) < 0.05) return doneHandle('turn');
    const big = Math.abs(angle) > 2.3, n = `turn_${angle > 0 ? 'l' : 'r'}${big ? 180 : 90}`;
    if (Math.abs(angle) > 0.7 && (this.has(n) || this.has(n.replace(/_[lr](\d)/, (_, c) => '_' + (c === 'l' ? 'r' : 'l') + '$1'))) && !this.moving && !this.base && o.clip !== false) {
      return this.act(n, { angle, dur: o.dur, fade: 0.15, fadeOut: 0.25, root: 'apply', onEnd: o.onEnd });
    }
    this.spin = { left: angle, rate: Math.abs(angle) / (o.dur || Math.max(0.25, Math.abs(angle) / T.turnRadPerSec)), onEnd: o.onEnd };
    return this.spin;
  }
  face(target, o) {
    const p = targetPos(target, _v); if (!p) return null;
    this.readRoot(); this.toModel(p[0], p[1], p[2], _v);
    return this.turn(Math.atan2(_v[0], _v[2]), o);
  }

  act(name, o = {}) {
    let r = this.find(name);
    if (!r) { this.lib.warn(name); const h = doneHandle(name); o.onEnd?.(false, h); return h; }
    if (o.vary) { const vs = this.lib.variants(name, this.sex); if (vs.length) r = { clip: vs[Math.floor(this.rand() * vs.length)], mirror: r.mirror }; }
    if (o.queue && this.main?.active && !this.main.cancellable) {
      const h = new Action(this, r.clip, r.mirror !== !!o.mirror, o, name); h.wait = o.queue === true ? T.queueSec : o.queue; this.queued?.finish(false); this.queued = h; return h;
    }
    return this._start(new Action(this, r.clip, r.mirror !== !!o.mirror, o, name));
  }
  _start(h) {
    const o = h.o, m = h.clip.m;
    let mask = o.mask ?? (o.upper ? 'upper' : null);
    if (mask == null) {
      const posture = this.state.posture, gest = m.cat === 'gesture' || m.cat === 'talk' || m.tags?.includes('upper');
      if (m.mask && (this.moving || posture !== 'stand' || o.layer)) mask = m.mask;
      else if ((gest || o.layer) && (this.moving || posture !== (m.posture || 'stand'))) mask = posture === 'lie' || posture === 'prone' ? 'loose' : 'upper';
      else if (o.additive) mask = 'upper';
    }
    if (mask && mask !== 'full') {
      h.mask = weights(h.mirror && typeof mask === 'string' ? flipMask(mask) : mask);
      h.comp = o.comp ?? (h.clip.m.hits || m.cat === 'fight' ? 0.7 : 0);
      for (const a of this.acts) if (a.active && !a.out && (a.slot ?? 0) === (o.slot ?? 0) && !a.additive && !h.additive) { a.out = true; a.fadeOut = Math.max(0.05, h.fade); a.finish(false); }
      if (h.additive) this.sample(h.clip, o.ref ?? 0, (h.refPose = new Pose()), h.mirror);
      this.acts.push(h); h.slot = o.slot ?? 0;
    } else {
      if (this.main?.active) { if (o.priority != null && this.main.priority > h.priority && !this.main.cancellable) { h.finish(false); return h; } this.main.finish(false); }
      this.main = h; h.w = 1; this.transition(h.fade, h.sharp);
      if (o.target && m.hits && T.contact) this.aimStrike(h);
      else if (T.contact && (m.tags?.includes('block') || /block|parry/.test(h.clip.name))) this.guardAgainst(h);
    }
    this.emit('start', { name: h.name });
    return h;
  }
  // Fit a strike's travel and heading so that it lands on its target.
  aimStrike(h) {
    const hit = h.clip.m.hits[0], k = this.sk.k, o = h.o;
    this.readRoot();
    if (!this.contactPoint(o.target, _v, hit.at[1] * k)) return;
    h.aimAt = [_v[0], _v[1], _v[2]]; h.foe = figureOf(o.target)?.anim || null;
    this.toModel(_v[0], _v[1], _v[2], _v);
    const tx = _v[0], tz = _v[2];
    // where and along what line this body's strike lands
    let limb = B[hit.limb] ?? B.handR;
    if (h.mirror) limb = MIRROR[limb];
    const H = limb === B.handR ? this.held[1] : limb === B.handL ? this.held[0] : null;
    const along = H?.tip && H.tip[1] > 0.2 ? H.tip[1] * (h.clip.m.tags?.includes('thrust') ? 0.9 : 0.72) : 0;
    const at = (t, out) => {
      this.sample(h.clip, t, this.t4, h.mirror, false); this.sk.fk(this.t4);
      if (along) { this.propFrame(H, out, _q); qrot(_v, 0, _q, 0, 0, along, 0); out[0] += _v[0]; out[1] += _v[1]; out[2] += _v[2]; }
      else { out[0] = this.sk.wp[limb * 3]; out[1] = this.sk.wp[limb * 3 + 1]; out[2] = this.sk.wp[limb * 3 + 2]; }
      return out;
    };
    const p0 = at(Math.max(0, hit.t - 0.05), [0, 0, 0]), p1 = at(hit.t, [0, 0, 0]);
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], l = Math.hypot(...d) || 1;
    h.swing = d.map(v => v / l); h.limb = limb;
    h.hitP = along ? p1 : [hit.at[0] * k * (h.mirror ? -1 : 1), hit.at[1] * k, hit.at[2] * k];
    this.sk.fk(this.out);
    const ax = h.hitP[0], az = h.hitP[2];
    const dist = Math.hypot(tx, tz), ang = wrap(Math.atan2(tx, tz) - Math.atan2(ax, az));
    h.t0 = h.t;
    if (h.rootMode === 'apply' && Math.abs(ang) < 1.6 && o.steer !== false) h.steer = ang;
    if (o.travel == null && h.clip.m.rm && o.lunge !== false) {
      h.clip.rootAt(h.t, _r0); h.clip.rootAt(hit.t, _r1);
      const nat = (_r1[2] - _r0[2]) * k;
      if (nat > 0.03) h.rootK = clamp((dist - Math.hypot(ax, az) - (o.gap || 0)) / nat, 0, o.lunge ?? T.lungeMax);
    }
    if (h.foe && h.foe !== this) { h.foe.threat = h; if (h.foe.main?.guarding) h.foe.main.threat = h; }
  }
  guardAgainst(h) {
    h.guarding = true;
    const foe = figureOf(h.o.target)?.anim;
    h.threat = foe ? foe.main : this.threat?.active ? this.threat : null;
  }
  _end(h, fade, ok) {
    if (h === this.main) { this.main = null; this.transition(fade); }
    else { h.out = true; h.fadeOut = Math.max(0.01, fade); }
    h.finish(ok);
  }
  stop(fade = T.fadeOutSec) {
    if (this.main) this._end(this.main, fade, false);
    for (const a of this.acts) if (a.active) this._end(a, fade, false);
    this.queued?.finish(false); this.queued = null; this.spin = null;
    return this;
  }

  layer(id, name, o = {}) {
    const cur = this.layers.get(id);
    if (name == null) { if (cur) { cur.goal = 0; cur.fade = o.fade ?? cur.fade; } return this; }
    const r = this.find(name); if (!r) { this.lib.warn(name); return this; }
    if (o.phase != null) o = { ...o, t: o.phase * r.clip.dur };
    if (cur && cur.clip === r.clip) { cur.goal = o.weight ?? 1; Object.assign(cur.o, o); if (o.t != null) cur.t = o.t; return this; }
    const mirror = r.mirror !== !!o.mirror, mk = o.mask || r.clip.m.mask || 'upper';
    const L = { clip: r.clip, mirror, o: { ...o }, t: o.t ?? o.at ?? 0, w: o.fade === 0 ? (o.weight ?? 1) : 0, goal: o.weight ?? 1, fade: o.fade ?? T.layerFadeSec,
      mask: weights(mirror && typeof mk === 'string' ? flipMask(mk) : mk), comp: o.comp ?? (r.clip.m.cat === 'fight' ? 0.7 : 0), prev: cur && cur.w > 0.01 ? cur : null };
    if (L.prev) { L.prev.prev = null; L.prev.goal = 0; }
    if (o.additive) L.ref = this.sample(r.clip, o.ref ?? 0, new Pose(), mirror);
    this.layers.set(id, L);
    return this;
  }

  lookAt(target, o = {}) { this.lookT = target || null; this.lookO = o; if (o.snap) this.lookSnap = true; return this; }
  aim(target, o = {}) { this.aimT = target || null; this.aimO = o; return this; }

  reach(side, target, o = {}) {
    if (side === 'auto' || side == null) {
      if (!target) { this.reach('L', null, o); this.reach('R', null, o); return this; }
      this.readRoot(); const p = this.reachPoint({ target, o }, _v);
      if (!p) return this;
      this.toModel(p[0], p[1], p[2], _v);
      side = this.held[1] && !this.held[0] ? 'L' : this.held[0] && !this.held[1] ? 'R' : _v[0] > 0.08 ? 'L' : 'R';
    }
    const i = LIMB[side]; if (i == null) return this;
    const cur = this.reaches[i];
    if (!target) { if (cur) { cur.goal = 0; cur.fade = o.fade ?? cur.fade; } return this; }
    const R = { target, o, w: cur ? cur.w : 0, goal: o.weight ?? 1, fade: o.fade ?? T.reachSec, t: 0, p: new Float64Array(3), n: new Float64Array(3), hasN: false, touched: false, side };
    if (o.touch) { R.touch = true; R.holdFor = o.hold ?? T.touchHoldSec; }
    if (o.fade === 0) R.w = R.goal;
    R.promise = new Promise(r => { R.res = r; });
    R.stop = f => { R.goal = 0; if (f != null) R.fade = f; return R; };
    this.reaches[i] = R;
    return R;
  }

  hold(obj, o = {}) {
    const kindName = o.kind || obj?.userData?.hold || 'generic', K = KINDS[kindName] || KINDS.generic;
    if (!obj) {
      for (const s of o.hand ? [o.hand === 'L' ? 0 : 1] : [0, 1]) this._drop(s);
      this._stance(); return this;
    }
    const s = (o.hand || K.side || 'R') === 'L' ? 0 : 1;
    this._drop(s);
    const grip = o.grip || K.grip, sock = socket(this.figure, this.sk, s ? 'handR' : 'handL', grip);
    const H = { obj, kind: kindName, K, s, grip, frame: gripFrame(grip, s, this.sk.palm), hand: o.pose || K.hand, stance: o.stance ?? true, parent: obj.parent };
    const g = socketPoint(obj, 'grip') || [0, 0, 0];
    sock.add(obj); obj.position.set(-g[0], -g[1], -g[2]); obj.quaternion.identity();
    if (o.offset?.rot) { const r = o.offset.rot; if (r.length === 4) obj.quaternion.fromArray(r); else obj.rotation.set(r[0], r[1], r[2]); obj.position.applyQuaternion(obj.quaternion); }
    if (o.offset?.pos) obj.position.add(_tv.fromArray(o.offset.pos));
    const sup = o.support ?? (K.two ? socketPoint(obj, 'support') || K.support : null);
    if (sup) {
      const sp = sup === true ? socketPoint(obj, 'support') || K.support || [0, 0.3, 0] : sup;
      _tv.fromArray(sp).applyQuaternion(obj.quaternion).add(obj.position);
      H.support = [_tv.x, _tv.y, _tv.z]; H.supFrame = gripFrame(K.supportGrip || grip, 1 - s, this.sk.palm); H.supAlways = o.support != null || !this.has((K.stance || '') + '_idle');
    }
    const tip = socketPoint(obj, 'tip') || socketPoint(obj, 'muzzle') || K.tip;
    if (tip) { _tv.fromArray(tip).applyQuaternion(obj.quaternion).add(obj.position); H.tip = [_tv.x, _tv.y, _tv.z]; }
    this.held[s] = H; this._stance();
    return H;
  }
  // Let go of a held prop, leaving it where it is in the world. Returns the object.
  drop(side = 'R', parent = this.figure.root.parent) {
    const s = side === 'L' ? 0 : 1, H = this.held[s]; if (!H) return null;
    if (parent) { H.obj.updateWorldMatrix(true, false); parent.attach(H.obj); this.held[s] = null; if (H.carry) this.layer('_carry' + s, null); } else this._drop(s);
    this._stance(); return H.obj;
  }
  _drop(s) { const H = this.held[s]; if (!H) return; H.obj.removeFromParent(); this.held[s] = null; if (H.carry) this.layer('_carry' + s, null); }
  _stance() {
    const H = this.held[1] || this.held[0];
    const want = H && H.stance && T.autoStance ? (typeof H.stance === 'string' ? H.stance : H.K.stance) : null;
    const ok = want && this.lib.gaits[want] && this.has(this.lib.gaits[want].idle);
    if (ok && this.gaitName !== want) { if (this.preStance === undefined) this.preStance = this.gaitName; this.setGait(want); this.transition(T.baseFadeSec); }
    else if (!ok && this.preStance !== undefined) { this.setGait(this.preStance); this.preStance = undefined; this.transition(T.baseFadeSec); }
    for (const h of this.held) if (h && h.stance && h.K.carry && this.has(h.K.carry) && !h.carry) { h.carry = true; this.layer('_carry' + h.s, h.K.carry, { mask: h.s ? 'armR' : 'armL', mirror: !h.s }); }
  }
  hand(side, pose, w = 1) { const s = side === 'L' || side === 0 ? 0 : 1; this.handOver[s] = pose ? { pose: typeof pose === 'string' ? HAND_POSES[pose] || HAND_POSES.relaxed : pose, w } : null; return this; }

  // Hit stop for `sec` seconds. freeze() or freeze(true) holds until freeze(false) or freeze(0).
  freeze(sec = true) {
    if (sec === true || sec === Infinity) this.paused = true;
    else if (!sec) { this.paused = false; this.frozen = 0; }
    else this.frozen = Math.max(this.frozen, sec);
    return this;
  }
  unfreeze() { return this.freeze(false); }
  setStyle(s) { this.style = makeStyle(s, null, 0, { ...(this.figure.meta || {}), age: this.age, height: this.figure.height }); this.pace = this.style.pace; return this; }
  setGround(fn) { this.ground = fn; for (const f of this.feet) f.gw = null; return this; }
  // Seat height in metres. feet: 'auto' (plant if they reach, else dangle), 'plant' or 'dangle'. swing scales dangling motion.
  setSeat(h, o) { this.seat = h ?? null; if (o) { if (o.feet !== undefined) this.seatMode = o.feet; if (o.swing !== undefined) this.swing = o.swing; } return this; }

  // Sit on a mount. `ride` is a beasts ride handle ({ state }) or a socket Object3D.
  mount(ride, o = {}) {
    if (!ride) { if (this.ride) { this.ride = null; this.play(null); this.reach('L', null); this.reach('R', null); this.reach('footL', null); this.reach('footR', null); } return this; }
    this.ride = { ride, o, state: ride.state || o.state || {} };
    const clip = o.clip || 'ride';
    if (this.find(clip)) this.play(clip, { fade: o.fade ?? 0.2, shift: false });
    if (o.reins) { this.reach('L', o.reins[0] || o.reins, { hand: 'grip' }); this.reach('R', o.reins[1] || o.reins, { hand: 'grip' }); }
    if (o.stirrups) { this.reach('footL', o.stirrups[0]); this.reach('footR', o.stirrups[1]); }
    return this;
  }

  // Show one frame of a clip with no procedural motion (inspection, portraits).
  pose(name, t = 0, o = {}) { const r = this.find(name); this.posed = r ? { ...r, mirror: r.mirror !== !!o.mirror, t, o } : null; return this; }

  reset() {
    this.fresh = true; this.inert.on = false; this.pending = null;
    this.speedT = this.speedT || 0; this.speed = this.speedT; this.dirT = this.dirT || 0; this.dir = this.dirT;
    this.moving = this.speed > T.moveStartMps; this.moveW = this.moving ? 1 : 0; this.warp = 0; this.strideK = 1;
    this.lag = 0; this.turning = false; this.pelvis = 0; this.yawRate = 0; this.accel = 0; this.lookW = 0; this.aimW = 0; this.seatW = 0;
    this.sp.fill(0); this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
    for (const f of this.feet) Object.assign(f, { w: 0, lock: false, planted: false, step: -1, gw: null, gy: 0, ox: 0, oz: 0, nx: 0, ny: 1, nz: 0 });
    this.hands.invalidate(); this.perf?.reset();
    this.shiftX = this.shiftY = this.shiftZ = 0; this.armD ||= new Float64Array(3); this.guardAt ||= new Float64Array(9); this.armE = this.armE0 = this.guardW = 0; this.threat = null; this.frozen = 0; this.rawSpeed = this.speedT;
    if (this.main?.o.shift) { this.main.finish(true); this.main = null; }   // a cut skips sitting down
    for (const L of this.layers.values()) { L.w = L.goal; L.prev = null; }
    for (const r of this.reaches) if (r) r.w = r.goal;
    this.acts = this.acts.filter(a => !a.out); for (const a of this.acts) a.w = 1;
    this.readRoot();
    return this;
  }

  readRoot() {
    const r = this.figure.root; r.updateWorldMatrix(true, false);
    r.matrixWorld.decompose(_tv, _tq, _ts);
    this.rp[0] = _tv.x; this.rp[1] = _tv.y; this.rp[2] = _tv.z; _tq.toArray(this.rq, 0); this.rs = _ts.y || 1;
    this.yaw = qyaw(this.rq, 0);
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    const tier = this.sys.tier || TIERS.high;
    if (this.figure.cut !== undefined && this.figure.cut !== this.cut) { if (this.cut !== undefined) this.reset(); this.cut = this.figure.cut; }
    if (this.posed) return this._posed();
    // level of detail
    let lod = this.fixedLod;
    if (lod == null) {
      lod = 0;
      const cam = this.sys.engine?.camera;
      if (cam && T.throttle) {
        const e = cam.matrixWorld.elements, d = Math.hypot(e[12] - this.rp[0], e[13] - this.rp[1], e[14] - this.rp[2]);
        lod = d > tier.farM ? 3 : d > tier.midM ? 2 : d > tier.ikM ? 1 : 0;
      }
      if (this.figure.lod >= 3) lod = Math.max(lod, 2);
    }
    this.lod = lod; this.cubic = tier.cubic && lod < 2; this.fingers = tier.fingers && lod < 2;
    if (lod >= 2 && !this.fresh && T.throttle) {
      this.acc += dt; if (this.acc < (lod === 2 ? tier.midSec : tier.farSec)) { this.sk.write(this.out, this.figure.pose); return; } dt = this.acc;
    }
    this.acc = 0;
    if (this.paused && !this.fresh) { this.sk.write(this.out, this.figure.pose); return; }
    if (this.frozen > 0) { const f = Math.min(this.frozen, dt); this.frozen -= f; dt -= f; if (dt <= 0 && !this.fresh) { this.sk.write(this.out, this.figure.pose); return; } }
    dt = Math.min(dt, 0.25) * this.timeScale;
    this.time += dt;
    if (this.bridge) this.bridge.pre(dt);
    this.sense(dt);
    this.evaluate(dt);
    this.solve(dt);
    this.write();
    this.fresh = false;
    // callbacks see the pose of the frame that fired them
    if (this.fired.length) { const f = this.fired.splice(0); for (const fn of f) fn(); }
  }

  _posed() {
    const p = this.posed; this.cubic = true; this.fingers = true; this.seatW = 0;
    this.readRoot();
    this.sample(p.clip, p.t, this.out, p.mirror, false);
    this.sk.fk(this.out);
    this.gripHands(this.out, 1);
    if (p.o.hand) { setHand(this.out.c, 0, p.o.hand); setHand(this.out.c, 1, p.o.hand); }
    this.write();
  }

  sense(dt) {
    const px = this.rp[0], py = this.rp[1], pz = this.rp[2], pyaw = this.yaw;
    this.readRoot();
    let dx = this.rp[0] - px, dz = this.rp[2] - pz, dist = Math.hypot(dx, dz);
    if (!this.fresh && (dist > T.teleportM || Math.abs(this.rp[1] - py) > T.teleportM)) { this.reset(); dx = dz = dist = 0; }
    this.dyaw = this.fresh ? 0 : wrap(this.yaw - pyaw);
    if (this.applied) { this.dyaw = wrap(this.dyaw - this.applied); this.applied = 0; }
    if (dt > 0) {
      this.yawRate = damp(this.yawRate, this.dyaw / dt, 8, dt);
      if (this.autoMove) {
        const v = dist / dt / this.rs;
        this.speedT = damp(this.speedT, v, v > this.speedT ? T.autoMoveK * 1.5 : T.autoMoveK, dt);
        if (this.speedT < 0.03 && v === 0) this.speedT = 0;
        if (v > T.moveStartMps) { qirot(_v, 0, this.rq, 0, dx, 0, dz); this.dirT = Math.atan2(_v[0], _v[2]); }
        this.rawSpeed = v;
      } else this.rawSpeed = this.speedT;
    }
    const before = this.speed;
    this.speed = this.fresh ? this.speedT : damp(this.speed, this.speedT, T.speedDampK, dt);
    if (dt > 0) this.accel = damp(this.accel, clamp((this.speed - before) / dt, -20, 20), 6, dt);
    if (!this.moving && this.speedT > T.moveStartMps) { this.moving = true; if (this.moveW < 0.05) { this.dir = this.dirT; if (!this.phaseLock) this.phase = 0.3; } }
    else if (this.moving && this.speedT < T.moveStopMps) { this.moving = false; this.stopV = this.speed; }
    if (this.moving) this.dir = wrap(this.dir + wrap(this.dirT - this.dir) * (1 - Math.exp(-T.dirDampK * dt)));
    const rd = this.state.rootDelta; rd.x = rd.y = rd.z = rd.yaw = 0;
  }

  // ------------------------------------------------------------ locomotion
  gait1(list, speed, out) {
    let lo = null, hi = null;
    for (const g of list) { if (g.v <= speed) lo = g; else if (!hi) hi = g; }
    // returns metres per cycle; natV is the natural speed of the blend
    if (!lo || !hi) { const g = lo || hi; this.sample(g.clip, this.phase * g.clip.dur, out, g.mirror, true); this.natV = g.v; return g.v * g.clip.dur; }
    let w = (speed - lo.v) / (hi.v - lo.v); this.natV = speed;
    // walking and running do not mix well: cross over in a narrow band
    const edge = T.runFromMps * this.sk.k;
    if (lo.v < edge && hi.v >= edge) { w = smooth((w - 0.5) / T.gaitBand + 0.5); this.natV = lerp(lo.v, hi.v, w); }
    if (w > 0.99) { this.sample(hi.clip, this.phase * hi.clip.dur, out, hi.mirror, true); return hi.v * hi.clip.dur; }
    this.sample(lo.clip, this.phase * lo.clip.dur, out, lo.mirror, true);
    if (w > 0.01) { this.sample(hi.clip, this.phase * hi.clip.dur, this.t3, hi.mirror, true); out.blend(this.t3, w); }
    return lerp(lo.v * lo.clip.dur, hi.v * hi.clip.dur, w);
  }

  locomotion(dt, out) {
    const G = this.gait, sp = Math.max(this.speed * this.gaitScale, 0.3 * this.sk.k), d = this.dir, ad = Math.abs(d);
    const one = (list, o) => this.gait1(list, sp, o);
    let stride, warp = 0; this.reverse = false;
    const side = d > 0 ? G.l : G.r, sideA = d > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (!side.length || G.def.free) {
      if (ad > 1.9 && !G.def.free) {
        if (G.b.length) stride = one(G.b, out); else { stride = one(G.f, out); this.reverse = true; }
        warp = clamp(wrap(d - Math.PI), -1.2, 1.2);
      } else { stride = one(G.f, out); warp = clamp(d, -1.3, 1.3); }
    } else if (ad < 1.75) {
      const w = smooth((ad - T.diagFromRad) / T.diagBandRad);
      if (w < 1) { stride = one(G.f, out); warp = clamp(d, -T.maxWarpRad, T.maxWarpRad) * (1 - w); }
      if (w > 0) { const s2 = one(side, w < 1 ? this.t2 : out); if (w < 1) { out.blend(this.t2, w); stride = lerp(stride, s2, w); } else stride = s2; warp += clamp(wrap(d - sideA), -0.8, 0.8) * w; }
    } else {
      const w = smooth((ad - 1.75) / 0.6);
      if (w < 1) stride = one(side, out);
      if (w > 0) {
        const o2 = w < 1 ? this.t2 : out; let s2;
        if (G.b.length) s2 = one(G.b, o2); else { s2 = one(G.f, o2); if (w >= 0.5) this.reverse = true; }
        if (w < 1) { out.blend(this.t2, w); stride = lerp(stride, s2, w); } else stride = s2;
      }
      warp = lerp(clamp(wrap(d - sideA), -0.5, 0.5), clamp(wrap(d - Math.PI), -T.maxWarpRad, T.maxWarpRad), w);
    }
    this.warp = this.fresh || this.moveW < 0.05 ? warp : damp(this.warp, warp, 10, dt);
    // outside the sampled range, change step length as well as cadence
    const nat = this.natV || 1.4;
    const k = clamp(Math.sqrt(Math.max(this.speed, 0.05) / Math.max(0.2, nat)), T.strideMin, T.strideMax);
    this.strideK = this.fresh || this.moveW < 0.2 ? k : damp(this.strideK, k, 6, dt);
    const adv = this.phaseLock ? 0 : (this.rawSpeed * dt) / Math.max(0.15, stride * this.strideK);
    this.phase = (((this.phase + (this.reverse ? -adv : adv)) % 1) + 1) % 1;
    if (Math.abs(this.warp) > 0.01) {
      qaxis(_q, 0, 0, 1, 0, this.warp); qmul(out.q, 0, _q, 0, out.q, 0); qrot(out.p, 0, _q, 0, out.p[0], out.p[1], out.p[2]);
      qaxis(_q, 0, 0, 1, 0, -this.warp * 0.28);
      for (const b of SPINE) qmul(out.q, b * 4, _q, 0, out.q, b * 4);
    }
  }
  // ------------------------------------------------------------ evaluation
  advance(h, dt) {
    h.age += dt; h.prev = h.t;
    if (h.manual) { h.prev = h.seekFrom ?? h.t; h.seekFrom = undefined; if (h.prev > h.t) h.prev = h.loop ? -1e-6 : h.t; }
    else {
      let left = dt;
      if (h.hold === 'windup') {
        if (h.autoAt !== undefined && h.age >= h.autoAt) { left = Math.min(dt, h.age - h.autoAt); h.release(h.autoLead); h.prev = h.t; }
        else if (h.t >= h.end - 1e-6) {
          // keep tension in a held wind-up by creeping toward the strike
          h.windHeld += dt; h.t = h.end = h.windT + (h.hitT - h.windT) * T.windupCreep * (1 - Math.exp(-h.windHeld * 1.5)); left = 0;
        }
      }
      if (h.hitT >= 0 && h.t < h.hitT && h.pre > 0) {
        const need = (h.hitT - h.t) / h.pre;
        if (left >= need) { h.t = h.hitT; left -= need; h.t += left * h.post; } else h.t += left * h.pre;
      } else h.t += left * (h.hitT >= 0 ? h.post : h.pre);
      // show the contact frame itself; the overshoot is made up next frame
      if (h.carry) { h.t += h.carry; h.carry = 0; }
      else if (T.landOnHit && h.clip.hit >= 0 && h.prev < h.hitT && h.t > h.hitT && !h.deflected) { h.carry = h.t - h.hitT; h.t = h.hitT; }
    }
    if (h.deflected) { h.recoil -= dt; if (h.t < 0) h.t = 0; if (h.recoil <= 0) { h.fadeOut = T.deflectOutSec; return true; } return false; }
    if (h.loop) { if (h.t >= h.dur) { this.fire(h, h.prev, h.dur + 1e-6); h.t %= h.dur; h.prev = -1e-6; } }
    else if (h.t > h.end) h.t = h.end;
    this.fire(h, h.prev, h.t);
    if (h.glide) {
      if (h.rootMode !== 'ignore' && h === this.main && h.t > h.prev) {
        const span = Math.max(1e-3, h.end - (h.o.at || 0)), e = t => { const u = clamp((t - (h.o.at || 0)) / span, 0, 1); return 1 - (1 - u) * (1 - u); };
        const d = (e(h.t) - e(h.prev)) * h.glide; this.rootMove(Math.sin(h.dashDir) * d, 0, Math.cos(h.dashDir) * d, 0, h.rootMode);
      }
    } else if (!h.clip.m.rm && h.steer && h.rootMode === 'apply' && h === this.main && h.prev < h.hitT && h.t > h.prev) this.rootMove(0, 0, 0, h.steer * (Math.min(h.t, h.hitT) - Math.max(h.t0, h.prev)) / Math.max(1e-3, h.hitT - h.t0), 'apply');
    if (!h.glide && h.clip.m.rm && h.rootMode !== 'ignore' && h === this.main && h.t > h.prev) {
      h.clip.rootAt(Math.max(0, h.prev), _r0); h.clip.rootAt(h.t, _r1);
      if (h.skipFrom >= 0 && !h.aimAt && h.prev < h.hitT) {
        // ground covered by the skipped part of the wind-up is folded into what remains
        const s0 = h.clip.rootAt(h.skipFrom, _r2), s1 = h.clip.rootAt(h.skipTo, _r3), span = Math.max(1e-3, h.hitT - h.skipTo);
        const f = (Math.min(h.t, h.hitT) - Math.max(h.skipTo, h.prev)) / span;
        for (let i = 0; i < 3; i++) _r1[i] += (s1[i] - s0[i]) * f;
      }
      // delta in the frame of the previous root
      let dx = _r1[0] - _r0[0], dz = _r1[2] - _r0[2], dyaw = (_r1[3] - _r0[3]) * h.turnK, y0 = _r0[3];
      const c = Math.cos(-y0), s = Math.sin(-y0), k = this.sk.k * h.rootK;
      let lx = (dx * c + dz * s) * k; const lz = (-dx * s + dz * c) * k;
      if (h.mirror) { lx = -lx; dyaw = -dyaw; }
      if (h.steer && h.prev < h.hitT) dyaw += h.steer * (Math.min(h.t, h.hitT) - Math.max(h.t0, h.prev)) / Math.max(1e-3, h.hitT - h.t0);
      this.rootMove(lx, (_r1[1] - _r0[1]) * this.sk.k, lz, dyaw, h.rootMode);
    }
    return !h.loop && !h.manual && h.t >= h.end;
  }
  rootMove(x, y, z, yaw, mode) {
    const rd = this.state.rootDelta; rd.x += x; rd.y += y; rd.z += z; rd.yaw += yaw;
    if (mode !== 'apply') return;
    const r = this.figure.root;
    _tv.set(x * r.scale.x, y * r.scale.y, z * r.scale.z).applyQuaternion(r.quaternion);
    r.position.add(_tv);
    if (yaw) {
      // keep an upright root's heading readable in rotation.y
      if (Math.abs(r.rotation.x) < 1e-6 && Math.abs(r.rotation.z) < 1e-6) r.rotation.y += yaw; else r.rotateY(yaw);
      this.applied = (this.applied || 0) + yaw;
    }
    this.readRoot();
  }
  fire(h, a, b) {
    if (b <= a || !h.active) return;
    const ev = h.events;
    for (let i = 0; i < ev.length; i++) {
      const t = ev[i][0]; if (t <= a || t > b) continue;
      let n = ev[i][1];
      if (h.mirror && /^step_/.test(n)) n = n === 'step_l' ? 'step_r' : 'step_l';
      const data = { name: n, clip: h.name, t, action: h };
      if (n === 'hit') data.hit = h.clip.m.hits?.find(x => x.t === t);
      else if (n.startsWith('step_')) { if (h === this.main) this.stepEvent(n === 'step_l' ? 0 : 1, 1); continue; }
      this.fired.push(() => { if (n === 'hit') h.o.onHit?.(data, h); h.o.onEvent?.(n, data, h); this.emit(n, data); });
    }
    if (h.o.onHit && h.clip.hit < 0 && h.hitT > a && h.hitT <= b) this.fired.push(() => h.o.onHit({ name: 'hit', clip: h.name, t: h.hitT }, h));
  }
  stepEvent(i, v) {
    const cb = this.o.onStep || this.sys.onStep;
    if (!cb && !this.listeners.step && !this.listeners['*']) return;
    const e = (i ? B.ftR : B.ftL) * 3, p = [0, 0, 0];
    this.toWorld(this.sk.wp[e], 0, this.sk.wp[e + 2], p);
    const side = i ? 'R' : 'L';
    cb?.(side, p, v, this); this.emit('step', { side, pos: p, speed: v });
  }

  evaluate(dt) {
    const P = this.mixed; this.seatW = 0;
    if (this.spin) {
      const s = this.spin, st = Math.sign(s.left) * Math.min(Math.abs(s.left), s.rate * dt);
      s.left -= st; this.rootMove(0, 0, 0, st, 'apply'); this.applied -= st;
      if (Math.abs(s.left) < 1e-4) { this.spin = null; s.onEnd?.(true); }
    }
    // full-body action
    let h = this.main;
    if (h) {
      const ended = this.advance(h, dt);
      if (this.queued) { this.queued.wait -= dt; if (h.cancellable || ended) { const q = this.queued; this.queued = null; if (ended) h.finish(true); this._start(q); h = this.main; } else if (this.queued.wait < -1) { this.queued.finish(false); this.queued = null; } }
      if (ended && h === this.main) {
        if (h.hold) { if (!h.held) { h.held = true; h.o.onHold?.(h); this.emit('hold', { name: h.name }); } }
        else if (h.o.then) { const n = h.o.then; h.finish(true); this.main = null; this.play(n, { fade: h.fadeOut, shift: false }); this.transition(h.fadeOut); h = null; }
        else { this._end(h, h.fadeOut, true); h = null; }
      }
    } else if (this.queued) { const q = this.queued; this.queued = null; h = this._start(q); if (h !== this.main) h = null; }

    // base
    const G = this.gait;
    let cur;
    if (this.base) {
      const c = this.base.clip, loop = this.baseO.loop ?? c.loop;
      const t0 = this.baseT; if (this.baseO.t == null) this.baseT += dt * (this.baseO.speed ?? 1) * (c.m.speed ? 1 : this.pace);
      if (!loop && this.baseT > c.dur) { this.baseT = c.dur; if (t0 <= c.dur && !this.baseO.ended) { this.baseO.ended = true; this.baseO.onEnd?.(); } }
      if (!h) this.sample(c, this.baseT, P, this.base.mirror, loop);
      cur = c; this.moveW = 0;
    } else {
      this.moveW = this.fresh ? (this.moving ? 1 : 0) : clamp(this.moveW + (this.moving ? dt / T.moveInSec : -dt / T.moveOutSec), 0, 1);
      if (!G.f.length) this.moveW = 0;
      if (this.baseO.t == null) this.baseT += dt * this.pace;
      const idle = (this.perf?.idle && !this.gaitName && !this.idleName && this.perf.idle) || G.idle;
      if (idle !== this.curIdle) { if (this.curIdle && idle && !h) this.transition(0.6); this.curIdle = idle; }
      cur = idle?.clip;
      if (!h) {
        if (this.moveW < 1) { if (idle) this.sample(idle.clip, this.baseT, P, idle.mirror, true); else { P.reset(); this.sk.fit(P); } }
        if (this.moveW > 0) {
          const o = this.moveW < 1 ? this.t1 : P;
          this.locomotion(dt, o);
          if (this.moveW < 1) P.blend(o, smooth(this.moveW));
          if (this.moveW > 0.5) cur = G.f[0].clip;
        }
      }
    }
    this.baseClip = cur;
    if (h) { this.sample(h.clip, h.t, P, h.mirror, h.loop); if (h.weight < 1 && cur) { this.sample(cur, this.baseT, this.t1, this.base?.mirror, true); this.t1.blend(P, h.weight); P.copy(this.t1); } cur = h.clip; }
    this.cur = cur;

    // inertialized transition on the base layer
    if (this.pending) { this.inert.start(this.last, P, this.pending.dur, this.pending.sharp); this.pending = null; }
    this.inert.apply(P, dt);
    this.last.copy(P);

    const m = cur?.m || {};
    this.state.posture = (h && m.to ? (h.t > h.dur * 0.5 ? m.to : m.from) : m.posture) || 'stand';
    this.full = !!h;

    // performance under explicit layers
    this.perf?.update(dt, P);

    for (const [id, L] of this.layers) {
      for (const l of [L.prev, L]) {
        if (!l) continue;
        const r = l.fade > 0 && !this.fresh ? dt / l.fade : 1; l.w += clamp(l.goal - l.w, -r, r);
        if (l.o.t == null) l.t += dt * (l.o.speed ?? 1);
        if (l.w <= 0) continue;
        this.sample(l.clip, l.t, this.t1, l.mirror, l.o.loop ?? true);
        const w = smooth(l.w) * (h && id[0] === '_' ? 0 : 1);
        if (l.ref) additive(P, this.t1, l.ref, w, l.mask); else layer(P, this.t1, w, l.mask, l.comp);
      }
      if (L.prev && L.prev.w <= 0) L.prev = null;
      if (L.w <= 0 && L.goal <= 0) this.layers.delete(id);
    }

    for (let i = 0; i < this.acts.length; i++) {
      const a = this.acts[i];
      const ended = this.advance(a, dt);
      if (!a.out) {
        a.w = a.fade > 0 && !this.fresh ? Math.min(1, a.w + dt / a.fade) : 1;
        const left = (a.end - a.t) / Math.max(0.05, a.rate());
        if (!a.loop && !a.hold && !a.manual && left <= a.fadeOut) { a.out = true; a.natural = true; a.fadeOut = Math.max(0.03, left); }
        else if (ended && !a.hold) a.out = true;
        else if (ended && !a.held) { a.held = true; a.o.onHold?.(a); this.emit('hold', { name: a.name }); }
      }
      if (a.out) { a.w -= dt / Math.max(0.01, a.fadeOut); if (a.w <= 0) { a.finish(!!a.natural || ended); this.acts.splice(i--, 1); continue; } }
      this.sample(a.clip, a.t, this.t1, a.mirror, a.loop);
      const w = smooth(a.w) * a.weight;
      if (a.additive) additive(P, this.t1, a.refPose, w, a.mask); else layer(P, this.t1, w, a.mask, a.comp);
    }

    // fidgets
    if (T.fidgets && this.o.fidget !== false && this.vary && !this.base && !h && !this.moving && !this.acts.length && !this.held[0] && !this.held[1] && !this.perf?.busy && this.lod < 2) {
      this.idleT += dt;
      if (this.idleT > this.fidgetAt) {
        this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
        const f = this.sys.fidgets(); if (f.length) this.act(f[Math.floor(this.rand() * f.length)], { fade: 0.4, fadeOut: 0.5, mask: 'upper', priority: -1 });
      }
    } else if (this.moving || h) this.idleT = 0;

    const st = this.state;
    st.base = this.base ? this.base.clip.name : cur && !h ? cur.name : this.baseClip?.name || '';
    const top = h || this.acts[this.acts.length - 1];
    st.act = top ? top.clip.name : null; st.t = top ? top.t : this.baseT; st.speed = this.speed; st.moving = this.moving; st.phase = this.base ? (this.base.clip.loop ? (this.baseT / this.base.clip.dur) % 1 : this.baseT / this.base.clip.dur) : this.phase; st.frozen = this.paused || this.frozen > 0;
  }

  write() {
    const f = this.figure, q = f.pose.q;
    if (this.bridge) { this.bridge.mix(this.out); }
    this.sk.write(this.out, f.pose);
    if (this.fingers || this.fresh) this.hands.write(this.out.c, q, this.fresh);
    if (f.meta?.twist !== 'cast') driveTwist(q);
  }
  dispose() {
    this.off1?.();
    this.main?.finish(false); for (const a of this.acts) a.finish(false);
    this._drop(0); this._drop(1);
    if (this.figure.anim === this) this.figure.anim = null;
    if (this.bridge) { const b = this.bridge; this.bridge = null; b.hook(); }
    this.sys.animators?.delete(this);
  }
}
Object.assign(Animator.prototype, body);
