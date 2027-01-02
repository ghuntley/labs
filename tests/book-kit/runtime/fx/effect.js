// One running effect and the interpreter for its layers.
import * as THREE from '../three.js';
import { TUNE } from './tuning.js';
import { FACE, COLLIDE, TINT_RAMP } from './particles.js';
import { MODE } from './atlas.js';
import { RAMP_NAMES } from './ramp.js';
import { makeLight } from './light.js';
import { Rand, vec, rgb, anchor, flicker, sat, noise1 } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);
const _d = [0, 0, 0], _p = [0, 0, 0], _v = new THREE.Vector3();
const avg = (v, d) => (v == null ? d : typeof v === 'number' ? v : (v[0] + v[1]) / 2);
const maxOf = (v, d) => (v == null ? d : typeof v === 'number' ? v : Math.max(v[0], v[1]));

// Basis whose +y is `dir`. Returns [right, up, fwd] as flat arrays.
export function basis(dir, out = new Float32Array(9)) {
  const x = dir.x, y = dir.y, z = dir.z;
  let rx, ry, rz;
  if (Math.abs(y) > 0.999) { rx = 1; ry = 0; rz = 0; }
  else { const l = Math.hypot(z, x); rx = z / l; ry = 0; rz = -x / l; } // up x dir
  // fwd = right x dir
  out[0] = rx; out[1] = ry; out[2] = rz; out[3] = x; out[4] = y; out[5] = z;
  out[6] = ry * z - rz * y; out[7] = rz * x - rx * z; out[8] = rx * y - ry * x;
  return out;
}

export class Effect {
  constructor(fx, name, recipe, o, info) {
    this.fx = fx; this.name = name; this.info = info; this.o = o; this.src = recipe;
    this.pos = vec(o.pos); this.prev = this.pos.clone(); this.moved = new THREE.Vector3(); this.vel = vec(o.vel);
    this.to = new THREE.Vector3(); this.target = anchor(o.to); if (this.target) this.target(this.to);
    this.dir = new THREE.Vector3(); this.normal = vec(o.normal || o.dir || [0, 1, 0]).normalize();
    this.B = new Float32Array(9);
    this.seed = o.seed ?? Math.floor(fx.rand() * 2 ** 31); this.rand = Rand(this.seed);
    this.age = 0; this.delay = o.delay || 0; this.alive = true; this.stopping = false; this.started = false;
    this.parts = 0; this.alpha = 1; this.fade = 1; this.fadeRate = 0; this.rate = o.timeScale ?? 1; this.hidden = false;
    this.light = makeLight(); this.lights = []; this.held = []; this.layers = []; this.state = {}; this.children = [];
    this.follow = o.follow ? anchor(o.follow) : null; this.prio = o.priority ?? recipe.priority ?? 0;
    this.done = new Promise(r => (this._done = r));
    this.configure();
  }

  configure() {
    const o = this.o, R = this.src;
    this.dir.copy(vec(o.dir || (R.useNormal !== false && o.normal) || (R.faceCamera ? _v.subVectors(this.fx.camPos, this.pos).setY(0) : null) || R.dir || UP, _v)); if (this.dir.lengthSq() < 1e-8) this.dir.set(0, 1, 0); this.dir.normalize();
    if (this.target && R.aim !== false && !o.dir) { _v.subVectors(this.to, this.pos); if (_v.lengthSq() > 1e-8) this.dir.copy(_v).normalize(); }
    basis(this.dir, this.B);
    const nominal = R.size || this.info?.size || 1;
    this.scale = (o.scale ?? 1) * (o.radius && R.size && R.scaleByRadius !== false ? o.radius / nominal : 1);
    this.size = nominal * this.scale;
    this.radius = o.radius ?? this.size;
    this.color = o.color != null ? rgb(o.color) : R.color || null; this.tinted = o.color != null || !!R.tint;
    this.color2 = o.color2 != null ? rgb(o.color2) : R.color2 || this.color;
    this.intensity = o.intensity ?? 1; this.opacity = o.opacity ?? 1; this.emitK = o.rate ?? 1;
    this.loop = !!R.loop;
    const base = R.dur ?? (this.loop ? Infinity : this.info?.dur ?? 1);
    this.dur = this.loop ? (o.dur ?? Infinity) : (o.dur ?? base);
    this.stretchT = !this.loop && o.dur && R.dur && R.stretch !== false ? o.dur / R.dur : 1;
    if (!this.recipe || R.build) this.recipe = R.build ? { ...R, ...R.build(this) } : R;
    if (this.recipe.dur && !this.loop && !o.dur) this.dur = this.recipe.dur;
  }

  rebase() { basis(this.dir, this.B); return this; }
  // local offset (x right, y along dir, z) to world, scaled
  at(x, y, z, out = [0, 0, 0], s = this.scale) {
    const B = this.B; out[0] = this.pos.x + (B[0] * x + B[3] * y + B[6] * z) * s; out[1] = this.pos.y + (B[1] * x + B[4] * y + B[7] * z) * s; out[2] = this.pos.z + (B[2] * x + B[5] * y + B[8] * z) * s; return out;
  }
  vecTo(x, y, z, out = [0, 0, 0]) { const B = this.B; out[0] = B[0] * x + B[3] * y + B[6] * z; out[1] = B[1] * x + B[4] * y + B[7] * z; out[2] = B[2] * x + B[5] * y + B[8] * z; return out; }
  // 0 when a layer group is switched off, else its multiplier
  k(group) { if (!group) return 1; const v = this.o[group]; return v === false ? 0 : typeof v === 'number' ? v : 1; }
  get level() { return this.intensity * this.fade * (this.o.throttle ?? 1); }

  // ------------------------------------------------------------ public handle
  set(o) {
    Object.assign(this.o, o);
    if (o.pos) { vec(o.pos, this.pos); }
    if (o.to) { this.target = anchor(o.to); this.target(this.to); }
    if (o.normal) vec(o.normal, this.normal).normalize();
    if (o.dir) { if (this.localDir) vec(o.dir, this.localDir); else { vec(o.dir, this.dir).normalize(); basis(this.dir, this.B); } }
    if (o.color != null) { this.color = rgb(o.color); this.tinted = true; for (const l of this.lights) l.color = this.color.slice(); for (const p of this.held) this.tint(p, p.layer); }
    if (o.color2 != null) this.color2 = rgb(o.color2);
    if (o.intensity != null) this.intensity = o.intensity;
    if (o.opacity != null) this.opacity = o.opacity;
    if (o.rate != null) this.emitK = o.rate;
    if (o.timeScale != null) this.rate = o.timeScale;
    if (o.visible != null) this.userHidden = !o.visible;
    if (o.scale != null || o.radius != null) {
      const nominal = this.src.size || this.info?.size || 1;
      this.scale = (this.o.scale ?? 1) * (this.o.radius && this.src.size && this.src.scaleByRadius !== false ? this.o.radius / nominal : 1);
      this.size = nominal * this.scale; this.radius = this.o.radius ?? this.size;
    }
    this.recipe.onSet?.(this, o);
    return this;
  }
  stop(fadeS = this.recipe.fadeOut ?? TUNE.fadeOutS) {
    if (this.stopping || !this.alive) return this;
    this.stopping = true; this.stopAt = this.age; this.fadeRate = 1 / Math.max(fadeS, 1e-3);
    for (const c of this.children) c.stop(fadeS);
    this.recipe.onStop?.(this);
    return this;
  }
  kill() { if (this.alive) this.fx._end(this, true); return this; }
  hit(pos, strength = 1) { this.recipe.onHit?.(this, vec(pos), strength); return this; }
  seek(t) {
    if (!this.alive) return this;
    this.reset();
    const step = t > 4 ? TUNE.seekStepS : TUNE.stepS, fx = this.fx;
    fx.seeking = true;
    try {
      this.begin();
      for (let s = 0; s < t - 1e-6 && this.alive; s += step) fx._stepOne(this, Math.min(step, t - s));
    } finally { fx.seeking = false; }
    return this;
  }

  // ------------------------------------------------------------ internals
  reset() {
    this.release(true);
    this.rand = Rand(this.seed); this.age = 0; this.delay = this.o.delay || 0; this.stopping = false; this.started = false; this.fade = 1; this.alpha = 1; this.state = {}; this.layers = []; this.warmed = 0;
  }
  release(hard) {
    for (const l of this.lights) this.fx.light.remove(l);
    this.lights = []; this.selfLight = null;
    if (hard) { this.fx.parts.killOwner(this); for (const c of this.children) c.kill(); }
    else for (let i = this.fx.parts.live.length - 1; i >= 0; i--) { const p = this.fx.parts.live[i]; if (p.owner === this && p.hold) this.fx.parts.kill(i); }
    this.held = []; this.children = []; this.draws = null; this.ups = null;
    this.recipe.dispose?.(this);
  }

  track() {
    this.prev.copy(this.pos);
    if (this.follow) this.follow(this.pos);
    if (this.target && !this.target.fixed) this.target(this.to);
    if (this.orient) this.orient();
    else if (this.target && this.recipe.aim !== false && !this.o.dir && !this.target.fixed) { _v.subVectors(this.to, this.pos); if (_v.lengthSq() > 1e-8) { this.dir.copy(_v).normalize(); basis(this.dir, this.B); } }
  }

  begin() {
    if (this.started) return; this.started = true;
    this.track(); this.prev.copy(this.pos);
    this.relight();
    const q = this.fx.q;
    for (const L of this.recipe.layers || []) {
      if (L.min != null && q.detail < L.min) continue;
      if (L.max != null && q.detail > L.max) continue;
      const k = this.k(L.group); if (!k) continue;
      if (L.when && !L.when(this)) continue;
      this.layers.push({ L, k, acc: L.rate ? this.rand() * (L.prefill ?? 1) : 0, fired: 0, next: (L.delay || 0) * this.stretchT });
    }
    this.recipe.start?.(this);
    const warm = this.o.prewarm ?? this.recipe.prewarm;
    if (warm && this.loop) this.warm(Math.min(TUNE.prewarmMaxS, warm === true ? this.warmTime() : warm));
  }
  relight() { this.fx.light.sampleAt(this.lightPos(), this.light, this.recipe.onSurface && this.o.normal ? this.normal : null); }
  lightPos() { return _v.copy(this.pos).addScaledVector(this.dir, Math.min(this.size, 3) * 0.5); }
  warmTime() { let t = 0; for (const s of this.layers) if (s.L.rate) t = Math.max(t, maxOf(s.L.life, 1)); return t; }
  warm(t) {
    if (t <= 0) return;
    const n = Math.min(60, Math.ceil(t / 0.1)), dt = t / n;
    for (let i = 0; i < n; i++) { this.age += dt; this.emitLayers(dt); this.fx._stepOwned(this, dt); }
    this.warmed = this.age;
  }

  update(dt) {
    if (this.delay > 0) { this.delay -= dt; if (this.delay > 0) return; dt = -this.delay; this.delay = 0; }
    if (!this.started) this.begin();
    const d = dt * this.rate;
    this.age += d;
    this.moved.subVectors(this.pos, this.prev);
    if (dt > 0 && this.follow) this.vel.copy(this.moved).divideScalar(dt);
    if (!this.stopping && this.age - (this.warmed || 0) >= this.dur && (this.loop || this.recipe.hold)) this.stop();
    if (this.stopping) this.fade = Math.max(0, this.fade - d * this.fadeRate);
    const fin = this.recipe.fadeIn && !this.warmed ? sat(this.age / this.recipe.fadeIn) : 1;
    this.env = fin * this.fade;
    this.alpha = this.opacity;
    if (this.fx.time - this.light.t > TUNE.lightRefreshS * (this.follow ? 0.5 : 2) || this.fx.time < this.light.t) {
      if (this.fx.lightBudget-- > 0) this.relight();
    }
    // far loops idle
    const far = this.loop && !this.recipe.noCull && this.prio <= 0 && this.pos.distanceToSquared(this.fx.camPos) > (TUNE.cullDistanceM + this.size * 30) ** 2;
    this.culled = far;
    if (!far) { this.emitLayers(d); this.recipe.update?.(this, d); if (this.ups) for (const f of this.ups) f(d); }
    for (const p of this.held) {
      const L = p.layer; this.at(p.ox, p.oy, p.oz, _p); p.x = _p[0]; p.y = _p[1]; p.z = _p[2];
      const s = p.base * this.scale * (0.6 + 0.4 * this.env) * (L.byLevel ? 0.4 + 0.6 * (this.o.throttle ?? 1) : 1);
      p.s0 = p.s1 = s; p.a = p.baseA * this.env * (far ? 0 : 1);
      if (p.book.mode === MODE.fire) p.gain = (L.gain ?? 1) * this.intensity * (0.5 + 0.5 * this.env);
      else if (p.book.mode === MODE.mask && !p.lit) p.gain = (L.gain ?? 1) * this.intensity;
      if ((p.face === FACE.axis || p.face === FACE.flat) && !L.flatUp) { p.ax = this.dir.x; p.ay = this.dir.y; p.az = this.dir.z; }
    }
    for (const l of this.lights) {
      const L = l.layer; if (!L) continue;
      this.at(...(L.offset || [0, 0.5, 0]), _p); l.pos.set(_p[0], _p[1], _p[2]);
      let k = this.level * fin;
      if (L.flicker) k *= 1 + L.flicker * flicker(this.age * (L.flickerRate || 1), this.seed % 97) * (0.3 + 0.7 * (this.fx.engine.comfort?.flash ?? 1));
      if (L.pulse) k *= 1 - 0.35 * (0.5 + 0.5 * Math.sin(this.age * L.pulse * 6.283));
      l.k = far || this.userHidden ? 0 : Math.max(0, k);
    }
    this.hidden = !!this.userHidden;
    this.prev.copy(this.pos);
  }

  get finished() {
    if (!this.started) return false;
    if (this.recipe.busy?.(this)) return false;
    if (this.state.streaks && !this.stopping && this.state.streaks.some(s => !s.dead || s.pts.length > 1)) return false;
    if (this.loop || this.recipe.hold) return this.stopping && this.fade <= 0 && this.parts - this.held.length <= 0;
    if (this.stopping) return this.fade <= 0;
    return this.age >= this.dur && (this.parts <= 0 || this.age > this.dur + 20);
  }

  emitLayers(d) {
    const t = this.age;
    for (const s of this.layers) {
      const L = s.L;
      if (t < s.next && !s.started) continue;
      const end = L.until != null ? (L.delay || 0) * this.stretchT + L.until * this.stretchT : this.loop ? Infinity : L.rate ? this.dur : Infinity;
      if (!s.started) { s.started = true; s.t0 = t; }
      if (L.hold) { if (!s.fired) { s.fired = 1; this.fire(s, 1); } continue; }
      if (L.rate) {
        if (this.stopping || t > end) continue;
        let r = L.rate * s.k * this.emitK * this.density(L) * (this.o.throttle ?? 1);
        if (L.curve) r *= L.curve(this, (t - s.t0) / Math.max(1e-3, (end === Infinity ? 1 : end - s.t0)));
        if (L.gust) r *= Math.max(0, 1 + L.gust * 2 * noise1(t * 1.3 + this.seed % 50));
        if (L.perMetre) s.acc += this.moved.length() * r; else s.acc += r * d;
        let n = Math.floor(s.acc); s.acc -= n; n = Math.min(n, 200);
        for (let i = 0; i < n; i++) this.fire(s, 1, (i + 1) / n, true);
        continue;
      }
      const reps = L.repeat || 1;
      while (s.fired < reps && t >= s.next && !this.stopping) { s.fired++; s.next += (L.every || 0.1) * this.stretchT; this.fire(s, 0); }
    }
  }
  density(L) {
    if (L.fixed) return 1;
    const q = this.fx.q.density, load = this.fx.parts.load;
    return (q < 1 ? q ** (L.lod ?? 0.8) : q) * (load > 0.7 && this.prio <= 0 ? Math.max(0.2, 1 - (load - 0.7) * 3) : 1);
  }

  fire(s, one, frac = 1, stream = false) {
    const L = s.L, type = L.type || 'sprite';
    if (type === 'sprite') {
      let n = one;
      if (!one) { const c = this.rand.val(L.count, 1) * s.k * (L.fixed ? 1 : (this.o.count && L.countable !== false ? this.o.count / avg(L.count, 1) : 1)); n = L.fixed || c <= 1 ? Math.round(c) : Math.max(1, this.rand.count(c * this.density(L))); }
      for (let i = 0; i < n; i++) this.spawn(L, i, n, stream ? frac : 1);
    } else this.fx.layer(type, this, L, s);
  }

  tint(p, L) {
    const mode = p.book.mode;
    let c = L.color;
    const useTint = (this.tinted || L.tint === true) && this.color && L.tint !== false;
    if (mode === MODE.fire || mode === MODE.blast) {
      p.ramp = useTint ? TINT_RAMP : Math.max(0, RAMP_NAMES.indexOf(L.ramp || 'fire'));
      if (useTint) c = this.color;
    } else if (useTint && (mode === MODE.mask ? !L.lit || L.tint : L.tint || (this.o.color != null && L.tint !== 0))) {
      c = L.tint2 ? this.color2 : this.color;
      if (L.tintK) c = c.map(v => v * L.tintK);
      if (mode === MODE.lit && p.glow > 0) p.ramp = TINT_RAMP;
    } else if (mode === MODE.lit && p.glow > 0) p.ramp = Math.max(0, RAMP_NAMES.indexOf(L.ramp || 'fire'));
    if (L.colors) c = this.rand.pick(L.colors);
    c = c || (mode === MODE.blast ? [0.12, 0.11, 0.1] : mode === MODE.lit ? [0.5, 0.5, 0.5] : [1, 1, 1]);
    const j = L.vary ? 1 + this.rand.sym(L.vary) : 1;
    p.r = c[0] * j; p.g = c[1] * j; p.b = c[2] * j;
    if (L.color1 && !useTint) { p.r1 = L.color1[0]; p.g1 = L.color1[1]; p.b1 = L.color1[2]; }
  }

  // Creates one particle of layer L. `from` overrides the origin (sub-emitters).
  spawn(L, i = 0, n = 1, frac = 1, from = null) {
    const R = this.rand, fx = this.fx, S = this.scale;
    const name = Array.isArray(L.book || L.flipbook || L.sprite) ? R.pick(L.book || L.flipbook || L.sprite) : L.book || L.flipbook || L.sprite || 'glow';
    const book = fx.book(name, L);
    const p = fx.parts.alloc(L.hold || L.fixed ? Math.max(1, this.prio) : this.prio);
    if (!p) return null;
    p.book = book; p.owner = this; this.parts++; p.layer = L;
    // position in local space
    let x = 0, y = 0, z = 0; const rad = (L.radius ?? 0);
    const shape = L.shape || (rad ? 'sphere' : 'point');
    if (shape === 'sphere' || shape === 'shell' || shape === 'hemi') {
      R.dir(_d); const r = rad * (shape === 'shell' ? 1 : Math.cbrt(R())); x = _d[0] * r; y = (shape === 'hemi' ? Math.abs(_d[1]) : _d[1]) * r; z = _d[2] * r;
    } else if (shape === 'disc' || shape === 'ring') {
      const a = L.even && n > 1 ? (i + R() * 0.7) / n * 6.2832 : R() * 6.2832, r = shape === 'ring' ? rad * (1 + R.sym(L.jitter ?? 0.05)) : rad * Math.sqrt(R());
      x = Math.cos(a) * r; z = Math.sin(a) * r; y = R() * (L.tall || 0);
    } else if (shape === 'box') { const b = L.box || [rad, rad, rad]; x = R.sym(b[0] / 2); y = R.sym(b[1] / 2); z = R.sym(b[2] / 2); }
    else if (shape === 'line') y = R() * (L.length ?? 1);
    const lx = x, ly = y, lz = z;
    const off = L.offset; if (off) { x += off[0]; y += off[1]; z += off[2]; }
    if (shape === 'span' && this.target) { const u = R(); p.x = this.pos.x + (this.to.x - this.pos.x) * u; p.y = this.pos.y + (this.to.y - this.pos.y) * u; p.z = this.pos.z + (this.to.z - this.pos.z) * u; }
    else if (from) { this.vecTo(x, y, z, _p); p.x = from.x + _p[0] * S; p.y = from.y + _p[1] * S; p.z = from.z + _p[2] * S; }
    else { this.at(x, y, z, _p); const b = 1 - frac; p.x = _p[0] - this.moved.x * b; p.y = _p[1] - this.moved.y * b; p.z = _p[2] - this.moved.z * b; }

    // velocity
    const sp = R.val(L.speed, 0) * S * (L.speedK ?? 1);
    if (sp || L.rise || L.vel) {
      let dx, dy, dz;
      if (L.radial) { const l = Math.hypot(lx, ly, lz); if (l > 1e-5) { dx = lx / l; dy = ly / l; dz = lz / l; } else [dx, dy, dz] = R.dir(_d); this.vecTo(dx, dy, dz, _d); }
      else { const ax = L.axis ? this.vecTo(L.axis[0], L.axis[1], L.axis[2], _p) : null; R.cone(ax ? ax[0] : this.dir.x, ax ? ax[1] : this.dir.y, ax ? ax[2] : this.dir.z, L.spread ?? 0.5, _d); }
      if (from && L.inheritDir) { _d[0] += from.vx * L.inheritDir; _d[1] += from.vy * L.inheritDir; _d[2] += from.vz * L.inheritDir; }
      p.vx = _d[0] * sp; p.vy = _d[1] * sp; p.vz = _d[2] * sp;
      if (L.rise) p.vy += R.val(L.rise) * S;
      if (L.vel) { this.vecTo(L.vel[0], L.vel[1], L.vel[2], _d); p.vx += _d[0] * S; p.vy += _d[1] * S; p.vz += _d[2] * S; }
    }
    const inh = L.inherit ?? this.o.inherit ?? 0;
    if (inh) { p.vx += this.vel.x * inh; p.vy += this.vel.y * inh; p.vz += this.vel.z * inh; }
    if (from && L.carry) { p.vx += from.vx * L.carry; p.vy += from.vy * L.carry; p.vz += from.vz * L.carry; }

    const vol = book.mode !== MODE.mask;
    p.life = Math.max(0.01, R.val(L.life, 1) * this.stretchT);
    if (L.stagger) p.age = -R() * L.stagger * this.stretchT;
    const sz = L.size ?? 0.1, j = 1 + R.sym(L.sizeVar ?? (vol && !L.fixed ? 0.2 : 0));
    let fill = 1; // fewer particles on low tiers: each a little larger
    if (vol && !L.fixed && fx.q.density < 1) fill = 1 + (1 - fx.q.density) * 0.35;
    p.s0 = (typeof sz === 'number' ? sz : sz[0]) * S * j * fill; p.s1 = (typeof sz === 'number' ? sz : sz[1]) * S * j * fill;
    p.grow = L.grow ?? (vol ? 2 : 0); p.aspect = R.val(L.aspect, 1);
    p.a = R.val(L.opacity, 1); p.fin = L.fadeIn ?? (vol ? 0.1 : 0.05); p.fout = L.fadeOut ?? 0.5;
    p.drag = L.drag ?? 0; p.grav = (L.gravity ?? 0) * (L.gravity > 5 ? 1 : S); p.wind = L.wind ?? 0; p.turb = (L.turb ?? 0) * S; p.turbF = (L.turbF ?? 1) / Math.max(S, 0.1);
    p.seed = R() * 100; if (L.coherent) p.coh = 1 + (this.seed % 50);
    p.face = FACE[L.face || (L.stretch ? 'stretch' : book.anchor ? 'upright' : 'camera')];
    if (p.face === FACE.upright || p.face === FACE.axis) { p.rot = R.val(L.rot, 0); p.spin = 0; }
    else { p.rot = L.rot != null ? R.val(L.rot) : R() * 6.2832; p.spin = R.val(L.spin ?? (vol ? [-0.4, 0.4] : 0)); }
    p.flip = L.flip === false || !vol ? 1 : R() < 0.5 ? -1 : 1;
    p.stretch = L.stretch || 0; p.len = (L.len || 0) * S;
    if (p.face === FACE.flat || p.face === FACE.axis || L.orbit) { const a = L.flatUp ? UP : this.dir; p.ax = a.x; p.ay = a.y; p.az = a.z; }
    if (book.loop) { p.phase = R() * book.n; p.fps = book.fps * R.val(L.fps, 1); }
    else if (book.still) p.phase = R.int(book.n);
    else { p.t0 = R.val(L.from, 0); p.t1 = L.till ?? 1; p.warp = L.warp ?? 1; }
    p.heat = R.val(L.heat, 1); p.cool = L.cool ?? 0; p.erode = L.erode ?? 0; p.glow = R.val(L.glow, 0);
    p.gain = (L.gain ?? 1) * this.intensity; p.cover = L.cover ?? -1;
    p.add = L.additive ?? 1; p.lit = L.lit ? 1 : 0; p.extra = L.hot ?? 0.5;
    if (book.fallback && vol === false && book.stand) { p.lit = book.stand === 'lit' ? 1 : 0; if (book.stand === 'fire') { p.temp = 0.7; p.temp1 = 0.3; } }
    if (L.temp || (L.ramp && !vol)) { p.temp = R.val(L.temp, 0.85); p.temp1 = L.temp1 ?? p.temp * 0.4; p.ramp = Math.max(0, RAMP_NAMES.indexOf(L.ramp || 'fire')); }
    this.tint(p, L);
    if ((L.temp || (L.ramp && !vol)) && this.tinted && this.color && L.tint !== false) { p.temp = 0; p.gain *= 1.5; }
    if (book.stand === 'fire' && !(this.tinted && this.color)) { p.r = p.g = p.b = 1; p.a *= 0.8; }
    else if (book.stand === 'fire') { p.temp = 0; p.gain *= 2; }
    p.collide = COLLIDE[L.collide || 'none'] || 0; p.bounce = L.bounce ?? 0.35;
    if (p.collide) p.floor = fx.groundFn(p.x, p.z);
    p.soft = L.soft != null ? L.soft * S : -1; p.bias = (L.bias || 0) * S; p.flick = L.flicker || 0; p.minPx = L.minPx ?? 1; p.near = L.near ?? 1;
    p.orbit = R.val(L.orbit, 0); p.pull = (L.pull || 0) * S; p.local = L.local || 0;
    if (L.sub) p.sub = L.sub;
    if (L.hold) { p.hold = true; p.life = 1e9; p.fin = p.fout = 0; p.ox = x; p.oy = y; p.oz = z; p.base = p.s0 / S; p.baseA = p.a; this.held.push(p); }
    if (L.shadow) { // `shadow` is the radius of the body this particle belongs to
      const kd = this.light.keyDir, o = L.shadowAt || [0, 0, 0], rr = L.shadow;
      this.vecTo(x - o[0], L.shadowAxis ? 0 : y - o[1], z - o[2], _p);
      const d = (_p[0] * kd[0] + _p[1] * kd[1] + _p[2] * kd[2]) / rr;
      p.shade = Math.min(1.25, Math.max(0.25, 0.75 + d * 0.6));
    }
    L.init?.(p, this, i, n);
    return p;
  }

  // Helpers for custom behaviours.
  addLight(color, intensity, range, life = Infinity, o = {}) {
    if (!this.k('light')) return null;
    const l = this.fx.light.add(o.pos || this.pos, color, intensity * this.k('light') * (life === Infinity ? 1 : this.intensity), range, life, o);
    l.owner = this;
    if (life === Infinity) { l.k = 0; l.cur = 0; this.lights.push(l); }
    return l;
  }
  child(name, o) { const c = this.fx.spawn(name, { seed: Math.floor(this.rand() * 2 ** 31), ...o }); if (c.loop) this.children.push(c); return c; }
}
