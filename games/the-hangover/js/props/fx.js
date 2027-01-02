// One-shot effects and lasting emitters.
import * as THREE from '../../vendor/three.js';
import { Sprites, Bits, SPR } from './particles.js';
import { PT } from './tuning.js';
import { crowd, roll, spot } from './weeds.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _o = new THREE.Vector3();
const CONFETTI = ['#e83a4a', '#f2c230', '#3a9ae8', '#48c070', '#e86ac0', '#f4f0e8', '#f08030'];
const CHIPS = ['#c8202a', '#1e7a3a', '#202024', '#2a50b0', '#e8e4dc', '#7a2a90'];
const WOODS = ['#b08858', '#8a6440', '#c8a070', '#6a4a30'];
const RUBBLE = ['#8a847c', '#6a665e', '#a09888', '#4a4844'];

export class Effects {
  constructor(R) {
    this.R = R; this.k = R.q?.particles ?? 0.7; this.detail = R.q?.detail ?? 2;
    this.seed = 12345; this.rnd = () => ((this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    this.sprites = null; this.bits = null; this.loops = new Set(); this.timers = []; this.decals = []; this.time = 0; this.wind = [0, 0];
    this.world = null; this.def = null; this.g = null; this.light = { l: [1, 1, 1], level: 1, night: 0, indoor: false }; this.lightT = 0;
  }
  init() {
    if (this.sprites) return;
    this.sprites = new Sprites(this.R, Math.round(PT.maxParticles * Math.max(0.25, Math.min(1.3, this.k))));
    this.bits = new Bits(this.R, (x, y, z) => this.ground(x, y, z), this.k);
  }
  setPlace(def, g) { this.clear(); for (const l of [...this.loops]) l.stop(); this.def = def; this.g = g; this.world = g?.world || null; this.lightT = 0; if (this.R.capture) this.seed = 12345; }

  r(a = 0, b = 1) { return a + (b - a) * this.rnd(); }
  pick(a) { return a[Math.floor(this.rnd() * a.length) % a.length]; }
  n(count, s = 1) { return Math.max(1, Math.round(count * this.k * Math.min(2.5, Math.max(0.3, s)))); }
  ground(x, y, z) {
    const w = this.g?.world || this.world;
    if (w) { const g = w.ground(x, y + 0.05, z, 0.05); return g ? g.y : -1e3; }
    return this.def?.floor ?? 0;
  }

  // Light falling on a point, as radiance off a white surface.
  lightAt(p) {
    const L = this.R.lightAt?.(p); if (!L) return { l: [0.8, 0.8, 0.8], level: 0.8, night: 0, indoor: false };
    const l = [0, 1, 2].map(i => (L.ambient[i] + L.sun[i] * 0.45) / Math.PI);
    const level = l[0] * 0.3 + l[1] * 0.6 + l[2] * 0.1;
    return { l, level, night: L.night || 0, indoor: L.indoor };
  }
  // Brightness that reads as "glowing" in the current light.
  get glowK() { return Math.min(3, Math.max(0.4, this.light.level * 1.8 + 0.3)); }

  // ------------------------------------------------------------ spawning
  // Context for one burst or emitter.
  ctx(pos, o = {}) {
    const s = o.scale ?? 1, L = this.lightAt(pos);
    const d = new THREE.Vector3(...(o.dir || [0, 1, 0])); if (d.lengthSq() < 1e-8) d.set(0, 1, 0); d.normalize();
    return { x: pos[0], y: pos[1], z: pos[2], s, d, aimed: !!o.dir, L, floor: this.ground(pos[0], pos[1], pos[2]), col: o.color !== undefined && o.color !== null ? new THREE.Color(o.color) : null, o };
  }
  // A random direction within `spread` (0..1, 1 = everywhere) of the context direction.
  dir(c, spread, out = _o) {
    const z = 1 - this.rnd() * 2 * spread, a = this.rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - z * z));
    _t.set(Math.abs(c.d.y) < 0.9 ? 0 : 1, Math.abs(c.d.y) < 0.9 ? 1 : 0, 0).cross(c.d).normalize(); _b.crossVectors(c.d, _t);
    return out.copy(c.d).multiplyScalar(z).addScaledVector(_t, Math.cos(a) * r).addScaledVector(_b, Math.sin(a) * r);
  }
  // p(c, cell, { life, size:[a,b], col, a, speed, spread, ... })
  p(c, cell, o) {
    const p = this.sprites.add(); if (!p) return null;
    const s = c.s, R = v => (Array.isArray(v) ? this.r(v[0], v[1]) : v);
    const j = (o.jit || 0) * s;
    p.x = c.x + (o.dx || 0) + (j ? this.r(-j, j) : 0); p.y = c.y + (o.dy || 0) + (j ? this.r(-j, j) : 0); p.z = c.z + (o.dz || 0) + (j ? this.r(-j, j) : 0);
    if (o.vel) { p.vx = o.vel[0]; p.vy = o.vel[1]; p.vz = o.vel[2]; }
    else if (o.speed) { const v = this.dir(c, o.spread ?? 0.3).multiplyScalar(R(o.speed) * (o.fixed ? 1 : Math.sqrt(s))); p.vx = v.x; p.vy = v.y; p.vz = v.z; }
    if (o.up) p.vy += R(o.up);
    p.life = R(o.life ?? 1); p.s0 = R(o.size ?? 0.1) * s; p.s1 = o.grow !== undefined ? p.s0 * R(o.grow) : p.s0;
    const col = o.col?.isColor ? o.col : _c.set(o.col ?? 0xffffff), k = o.glow ? (o.k ?? 2) * this.glowK : 1;
    p.r = col.r * k; p.g = col.g * k; p.b = col.b * k;
    if (o.to !== undefined) { const t = _c.set(o.to), k2 = o.glow ? (o.k2 ?? (o.k ?? 2) * 0.5) * this.glowK : 1; p.r1 = t.r * k2; p.g1 = t.g * k2; p.b1 = t.b * k2; }
    p.a = R(o.a ?? 1); p.fin = o.fin ?? 0.05; p.fout = o.fout ?? 0.6; p.cell = cell; p.glow = o.glow ?? 0; p.erode = o.erode || 0;
    p.rot = o.rot ?? this.r(0, TAU); p.spin = R(o.spin || 0); p.drag = o.drag || 0; p.grav = o.grav || 0; p.turb = o.turb || 0; p.seed = this.rnd(); p.twinkle = o.twinkle || 0; p.wind = o.wind || 0; p.delay = R(o.delay || 0);
    if (o.stretch) { p.mode = 1; p.stretch = o.stretch; } else if (o.flat) p.mode = 2; else if (o.face) { p.mode = 3; [p.ax, p.ay, p.az] = o.face; }
    p.lr = c.L.l[0]; p.lg = c.L.l[1]; p.lb = c.L.l[2]; p.floor = o.nofloor ? -1e4 : (o.floor ?? c.floor); p.kill = !!o.kill;
    return p;
  }
  smoke(c, o) { return this.p(c, o.cell ?? (this.rnd() < 0.5 ? SPR.smoke : SPR.smoke2), { fin: 0.12, fout: 0.7, erode: 0.6, spin: [-0.6, 0.6], drag: 2.5, a: 0.5, grow: 2.5, ...o }); }
  bit(c, kind, o) {
    const R = v => (Array.isArray(v) ? this.r(v[0], v[1]) : v), j = (o.jit || 0) * c.s;
    const v = o.vel ? _o.set(...o.vel) : this.dir(c, o.spread ?? 0.4).multiplyScalar(R(o.speed ?? 3));
    const col = o.col ?? 0xffffff;
    return this.bits.add(kind, c.x + this.r(-j, j), c.y + this.r(-j, j) * 0.5 + (o.dy || 0), c.z + this.r(-j, j), v.x, v.y + R(o.up || 0), v.z, R(o.size), col, R(o.life ?? [5, 7]), this.rnd);
  }
  flash(c, col, power, sec, range = 8) { this.R.flash?.([c.x, c.y + 0.2, c.z], col, power * Math.min(2, c.s), sec, range); }
  get calm() { return this.R.settings?.flash ?? 1; }
  later(sec, fn) { this.timers.push({ t: sec, fn }); }
  mark(kind, c, size, o = {}) {
    if (!this.R.decal || c.floor < -100 || c.y - c.floor > 2.5) return;
    const d = this.R.decal(kind, [c.x, c.floor + 0.005, c.z], [0, 1, 0], { size, turn: this.r(0, TAU), ...o });
    if (d) { this.decals.push(d); if (this.decals.length > PT.maxMarks) this.decals.shift().remove?.(); }
  }
  // Things thrown from the floor start a little above it.
  lift(c, h) { if (c.y - c.floor < h * 0.5) c.y = c.floor + h; return c; }

  burst(name, o = {}) {
    let pos = o.pos || o.at?.pos || (Array.isArray(o.at) ? o.at : null); if (!pos) return;
    if (pos.isVector3) pos = pos.toArray(); if (pos.length === 2) pos = [pos[0], this.ground(pos[0], 50, pos[1]), pos[1]];
    const f = BURSTS[name] || BURSTS[ALIAS[name]]; if (!f) return;
    this.init(); if (this.lightT <= 0) this.relight(pos);
    f(this, this.ctx(pos, o));
  }
  relight(pos) { this.light = this.lightAt(pos); this.lightT = PT.particleLightEverySec; }

  loop(name, o = {}) {
    const E = EMIT[name]; if (!E) return { set() {}, stop() {} };
    this.init();
    const l = { name, o: { ...o }, t: 0, acc: 0, acc2: 0, own: [], held: [], dead: false, warm: false, c: null, lt: 0, E };
    const place = () => {
      let pos = l.o.pos || l.o.follow?.pos || (Array.isArray(l.o.at) ? l.o.at : l.o.at?.pos) || [0, 0, 0];
      if (pos.length === 2) pos = [pos[0], this.ground(pos[0], 50, pos[1]), pos[1]];
      l.c = this.ctx(pos, l.o); l.lt = 1 + this.rnd();
    };
    place(); if (this.lightT <= 0) this.relight([l.c.x, l.c.y, l.c.z]);
    l.hold = (cell, o2) => { const p = this.p(l.c, cell, { nofloor: true, ...o2 }); if (p) { p.hold = true; p.base = [p.r, p.g, p.b, p.a, p.s0]; l.held.push(p); } return p; };
    l.light = d => { if (!this.R.light) return { set() {}, remove() {} }; const h = this.R.light({ parent: this.R.scene, bake: false, ...d }); l.own.push(() => h.remove()); return h; };
    l.rate = (perSec, dt, key = 'acc') => { l[key] += perSec * Math.max(0.25, this.k) * dt; const n = Math.floor(l[key]); l[key] -= n; return n; };
    l.set = p => { Object.assign(l.o, p); place(); E.set?.(this, l); };
    l.stop = () => { if (l.dead) return; l.dead = true; this.loops.delete(l); for (const f of l.own) f(); for (const p of l.held) this.sprites.drop(p); };
    this.loops.add(l); E.start?.(this, l);
    return { set: l.set, stop: () => l.stop() };
  }

  update(dt, cam, g) {
    if (g) this.g = g;
    if (!this.sprites) return;
    dt = Math.min(dt, 0.1); this.time += dt; cam ||= this.R.camera;
    this.lightT -= dt; if (this.lightT <= 0) this.relight([cam.position.x, cam.position.y, cam.position.z]);
    const wk = this.light.indoor ? 0 : (this.R.look?.wind ?? 1) * 0.8; this.wind[0] = wk; this.wind[1] = wk * 0.35;
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }
    for (const l of this.loops) {
      const f = l.o.follow && (l.o.follow.pos ? l.o.follow : this.g?.find?.(l.o.follow));
      if (f) { const off = l.o.off || [0, 0, 0], q = f.at ? f.at(off[0], off[1], off[2]) : f.pos; l.c.x = q[0]; l.c.y = q[1]; l.c.z = q[2]; }
      l.lt -= dt; if (l.lt <= 0) { l.lt = 1.5; l.c.L = this.lightAt([l.c.x, l.c.y + 0.3, l.c.z]); }
      const far = Math.hypot(l.c.x - cam.position.x, l.c.z - cam.position.z);
      if (!l.E.global && far > (l.E.range || 70) * Math.max(1, l.c.s)) { if (l.warm) l.warm = false; continue; }
      if (!l.warm) { // arrive mid-flow
        l.warm = true; const w = l.E.warm || 0;
        for (let i = 0; i < w * 10; i++) { const n0 = this.sprites.list.length; l.t += 0.1; l.E.step(this, l, 0.1, cam); advance(this.sprites.list, n0, w - i * 0.1); }
      }
      l.t += dt; l.E.step(this, l, dt, cam);
    }
    this.sprites.step(dt, this.wind, this.time); this.bits.step(dt, this.wind);
    cam.updateMatrixWorld();
    this.sprites.draw(cam); this.bits.draw();
  }

  clear() {
    this.timers.length = 0; for (const d of this.decals.splice(0)) d.remove?.();
    this.sprites?.clear(); this.bits?.clear();
    for (const l of this.loops) l.warm = false;
  }
}

// Moves freshly spawned particles forward in time, for pre-warming emitters.
function advance(L, i0, t) {
  for (let i = i0; i < L.length; i++) {
    const p = L[i]; if (p.hold) continue; p.age += t;
    const k = p.drag ? (1 - Math.exp(-p.drag * t)) / p.drag : t;
    p.x += p.vx * k; p.y += p.vy * k - 0.5 * p.grav * t * t * (p.drag ? 0.3 : 1); p.z += p.vz * k;
    if (p.drag) { const e = Math.exp(-p.drag * t); p.vx *= e; p.vy *= e; p.vz *= e; }
    p.vy -= p.grav * t * (p.drag ? 0.3 : 1);
  }
}

const ALIAS = { smoke: 'puff', spark: 'sparks', shatter: 'glass', money: 'cash', wood: 'splinters', impact: 'hit', water: 'splash', tire: 'skid', tyre: 'skid', glint: 'sparkle', electric: 'zap' };

// ------------------------------------------------------------ bursts
const BURSTS = {
  dust(F, c) {
    const col = c.col || (c.L.indoor ? '#b8ac98' : '#c8b090');
    for (let i = F.n(14, c.s); i--;) { const a = F.r(0, TAU), v = F.r(0.8, 2.6) * Math.sqrt(c.s); F.smoke(c, { vel: [Math.cos(a) * v, F.r(0.2, 0.9), Math.sin(a) * v], dy: 0.15 * c.s, jit: 0.2, life: [1.4, 2.6], size: [0.25, 0.45], grow: [2.5, 3.5], col, a: [0.4, 0.65], drag: 2, wind: 0.6, turb: 0.5 }); }
    for (let i = F.n(10, c.s); i--;) F.p(c, SPR.dot, { speed: [1, 3], spread: 0.4, life: [0.5, 1], size: 0.015, col, grav: 9, a: 0.8, kill: true });
  },
  puff(F, c) {
    for (let i = F.n(8, c.s); i--;) F.smoke(c, { speed: [0.4, 1.4], spread: c.aimed ? 0.2 : 1, jit: 0.08, life: [0.8, 1.4], size: [0.15, 0.25], grow: 2.6, col: c.col || '#c8c4bc', a: [0.5, 0.7], drag: 3, grav: -0.3, erode: 0.4 });
  },
  sparks(F, c) {
    const col = c.col || '#ffc060';
    for (let i = F.n(28, c.s); i--;) F.p(c, SPR.streak, { speed: [2.5, 8], spread: c.aimed ? 0.25 : 0.6, life: [0.3, 0.9], size: [0.012, 0.022], stretch: 0.03, col, to: '#ff4010', glow: 1, k: 6, k2: 2, grav: 9.8, drag: 0.8, fin: 0, fout: 0.4, kill: true });
    F.p(c, SPR.glow, { life: 0.15, size: 0.35, col, glow: 1, k: 3 * Math.max(0.3, F.calm), fin: 0 });
    F.smoke(c, { speed: 0.5, life: 0.8, size: 0.1, col: '#888', a: 0.25 });
    F.flash(c, '#ffa040', 12, 0.15, 6);
  },
  glass(F, c) {
    F.lift(c, 0.6); const col = c.col || _c.set('#b8d0d8').clone();
    for (let i = F.n(36, c.s); i--;) F.bit(c, 'glass', { speed: [1, 4.5], spread: c.aimed ? 0.3 : 0.8, up: 1, jit: 0.15 * c.s, size: [0.025, 0.08 * Math.min(1.6, c.s)], col: col.clone().multiplyScalar(F.r(0.6, 1.2)), life: [5, 8] });
    for (let i = F.n(16, c.s); i--;) F.p(c, SPR.star, { speed: [1, 4], spread: 0.8, life: [0.3, 0.7], size: [0.05, 0.1], col: '#e0f0ff', glow: 1, k: 4, grav: 9.8, twinkle: 40 });
    F.p(c, SPR.mist, { life: 0.5, size: 0.3, grow: 2, col: '#d0e0e8', a: 0.25 });
  },
  debris(F, c) {
    F.lift(c, 0.4);
    for (let i = F.n(22, c.s); i--;) { const m = i % 4 === 0; F.bit(c, m ? 'metal' : 'rock', { speed: [2, 6], spread: c.aimed ? 0.3 : 0.45, jit: 0.2, size: m ? [0.06, 0.16] : [0.03, 0.12 * Math.min(1.5, c.s)], col: c.col ? c.col.clone().multiplyScalar(F.r(0.6, 1.1)) : F.pick(RUBBLE), life: [5, 8] }); }
    BURSTS.dust(F, { ...c, y: c.y - c.floor < 1.5 ? c.floor : c.y - 0.5, s: c.s * 0.7, col: new THREE.Color('#9a9084') });
  },
  splinters(F, c) {
    F.lift(c, 0.5);
    for (let i = F.n(22, c.s); i--;) { const b = F.bit(c, 'splinter', { speed: [2, 6], spread: c.aimed ? 0.3 : 0.5, jit: 0.2, size: [0.1, 0.32], col: c.col || F.pick(WOODS), life: [5, 8] }); b.sz = F.r(1, 2.2); }
    for (let i = F.n(5); i--;) F.smoke(c, { speed: [0.5, 1.5], spread: 0.6, life: [0.8, 1.4], size: 0.2, col: '#c0a888', a: 0.3 });
  },
  paper(F, c) { F.lift(c, 1); for (let i = F.n(14, c.s); i--;) F.bit(c, 'paper', { speed: [1.5, 4], spread: 0.35, up: 1, jit: 0.15, size: [0.16, 0.22], col: c.col || '#ffffff', life: [6, 9] }); },
  feathers(F, c) {
    F.lift(c, 0.4);
    for (let i = F.n(30, c.s); i--;) F.bit(c, 'feather', { speed: [1, 3.5], spread: 0.5, up: 1.2, jit: 0.2, size: [0.08, 0.15], col: c.col || '#f6f2ea', life: [6, 9] });
    for (let i = F.n(4); i--;) F.smoke(c, { speed: [0.3, 1], spread: 0.6, life: 1, size: 0.2, col: '#f0ece4', a: 0.25 });
  },
  confetti(F, c) {
    const high = c.y - c.floor > 2.4; F.lift(c, 1.2);
    for (let i = F.n(220, c.s); i--;) F.bit(c, 'confetti', { speed: high ? [0.5, 3] : [2.5, 6], spread: high ? 1 : c.aimed ? 0.15 : 0.25, jit: high ? 1.2 : 0.1, size: [0.035, 0.055], col: c.col || F.pick(CONFETTI), life: [6, 9] });
  },
  cash(F, c) { F.lift(c, 1.2); for (let i = F.n(40, c.s); i--;) F.bit(c, 'cash', { speed: [2, 5], spread: 0.35, up: 1.5, jit: 0.15, size: 0.16, life: [7, 10] }); },
  chips(F, c) {
    F.lift(c, 0.8);
    for (let i = F.n(30, c.s); i--;) F.bit(c, 'chip', { speed: [1.5, 4], spread: c.aimed ? 0.2 : 0.3, up: 1, jit: 0.1, size: 0.055, col: c.col || F.pick(CHIPS), life: [6, 9] });
  },
  splash(F, c) {
    const col = c.col || '#dcecf4', base = c.y;
    for (let i = F.n(60, c.s); i--;) { const a = F.r(0, TAU), v = F.r(0.5, 2.2) * Math.sqrt(c.s); F.p(c, SPR.drop, { vel: [Math.cos(a) * v, F.r(2, 5.5) * Math.sqrt(c.s), Math.sin(a) * v], dx: Math.cos(a) * 0.2 * c.s, dz: Math.sin(a) * 0.2 * c.s, life: [0.8, 1.4], size: [0.02, 0.05], stretch: 0.02, col, a: 0.85, grav: 9.8, fin: 0, fout: 0.2, kill: true, floor: base - 0.1 }); }
    for (let i = F.n(12, c.s); i--;) { const a = F.r(0, TAU); F.p(c, SPR.mist, { vel: [Math.cos(a) * 0.8, F.r(1.5, 3.5) * Math.sqrt(c.s), Math.sin(a) * 0.8], life: [0.6, 1.1], size: [0.2, 0.35], grow: 2.2, col, a: 0.45, grav: 6, drag: 1, floor: base - 0.2 }); }
    for (let i = 0; i < 3; i++) F.p(c, SPR.ring, { flat: true, dy: 0.02, life: 1.2, size: 0.3, grow: 5, col, a: 0.6, delay: i * 0.15, fin: 0.05, fout: 0.8 });
  },
  spill(F, c) {
    F.lift(c, 1.0); const col = c.col || '#8a4a20';
    for (let i = F.n(30, c.s); i--;) F.p(c, SPR.drop, { speed: [0.5, 2], spread: 0.5, up: 0.5, life: 1.2, size: [0.018, 0.035], stretch: 0.02, col, a: 0.9, grav: 9.8, kill: true, delay: [0, 0.25], fin: 0 });
    F.later(0.4, () => F.mark('spill', c, 0.8 * c.s, { color: c.col ? '#' + c.col.getHexString() : undefined, opacity: 0.85 }));
  },
  fizz(F, c) {
    F.lift(c, 0.3); const col = c.col || '#f4e6b0';
    for (let i = F.n(50, c.s); i--;) F.p(c, i % 3 ? SPR.drop : SPR.bubble, { speed: [1.5, 4], spread: 0.08, life: [0.5, 1], size: [0.02, 0.05], col, a: 1, grav: 7, drag: 1, delay: [0, 0.6] });
    for (let i = F.n(10, c.s); i--;) F.p(c, SPR.mist, { speed: [1, 2.5], spread: 0.1, life: [0.5, 0.9], size: 0.06, grow: 3, col, a: 0.4, drag: 2, grav: 2, delay: [0, 0.5] });
  },
  cork(F, c) {
    F.lift(c, 1.2);
    F.bit(c, 'cork', { speed: 7, spread: 0.02, size: 0.04, col: '#b08a58', life: 6 });
    F.p(c, SPR.mist, { speed: 1.5, spread: 0.05, life: 0.6, size: 0.05, grow: 4, col: '#ffffff', a: 0.5, drag: 4 });
    F.p(c, SPR.ring, { life: 0.2, size: 0.04, grow: 4, col: '#ffffff', glow: 1, k: 1, fin: 0 });
  },
  flash(F, c) {
    const k = Math.max(0.15, F.calm), col = c.col || '#f4f8ff';
    F.p(c, SPR.flare, { life: 0.25, size: 0.7, grow: 1.3, col, glow: 1, k: 4 * k, fin: 0, fout: 0.9, rot: 0, nofloor: true });
    F.p(c, SPR.glow, { life: 0.3, size: 1.1, col, glow: 1, k: 0.8 * k, fin: 0, fout: 1, nofloor: true });
    F.flash(c, c.col ? '#' + c.col.getHexString() : '#f0f4ff', 25, 0.2, 12);
  },
  hit(F, c) {
    F.lift(c, 1.2); const col = c.col || '#fff0c8';
    F.p(c, SPR.burst, { life: 0.16, size: 0.22, grow: 1.6, col, glow: 1, k: 2.5, fin: 0, fout: 0.7, nofloor: true });
    F.p(c, SPR.rays, { life: 0.2, size: 0.3, grow: 1.8, col, glow: 1, k: 2, fin: 0, fout: 0.8, nofloor: true });
    F.p(c, SPR.glow, { life: 0.12, size: 0.3, col, glow: 1, k: 1.5, fin: 0, nofloor: true });
    for (let i = F.n(8, c.s); i--;) F.p(c, SPR.streak, { speed: [3, 6], spread: c.aimed ? 0.3 : 1, life: [0.12, 0.25], size: 0.012, stretch: 0.03, col, glow: 1, k: 3, drag: 6, fin: 0, nofloor: true });
    for (let i = F.n(3); i--;) F.smoke(c, { speed: [0.5, 1.2], spread: c.aimed ? 0.3 : 1, life: 0.5, size: 0.1, col: '#e0dcd4', a: 0.3 });
  },
  zap(F, c) {
    F.lift(c, 1.2); const col = c.col || '#70b0ff', k = 0.4 + 0.6 * F.calm;
    for (let i = F.n(24, c.s); i--;) F.p(c, SPR.bolt, { jit: 0.25, life: [0.05, 0.12], size: [0.2, 0.4], col, glow: 1, k: 6 * k, delay: [0, 0.5], fin: 0, fout: 0.3, nofloor: true });
    for (let i = 0; i < 4; i++) F.p(c, SPR.glow, { life: 0.12, size: 0.6, col, glow: 1, k: 1.5 * k, delay: i * 0.13, fin: 0, nofloor: true });
    for (let i = F.n(14, c.s); i--;) F.p(c, SPR.streak, { speed: [1.5, 4], spread: 1, life: [0.2, 0.4], size: 0.008, stretch: 0.02, col: '#a0d0ff', glow: 1, k: 5, grav: 6, delay: [0, 0.4], fin: 0 });
    F.flash(c, '#6090ff', 14, 0.25, 6); F.later(0.25, () => F.flash(c, '#6090ff', 10, 0.2, 6));
    F.later(0.4, () => { for (let i = 0; i < 3; i++) F.smoke(c, { speed: 0.4, spread: 0.5, life: 1.4, size: 0.12, col: '#999', a: 0.25, grav: -0.5 }); });
  },
  exhaust(F, c) {
    if (!c.aimed) c.d.set(0, 0.2, -1).normalize();
    for (let i = F.n(8, c.s); i--;) F.smoke(c, { speed: [1, 2.5], spread: 0.08, life: [1, 1.8], size: [0.06, 0.1], grow: 5, col: c.col || '#707078', a: 0.4, drag: 2.5, grav: -0.4, delay: [0, 0.3], wind: 0.5 });
  },
  skid(F, c) {
    c.y = Math.max(c.y, c.floor) + 0.15;
    for (let i = F.n(12, c.s); i--;) F.smoke(c, { dx: (i % 2 ? 0.8 : -0.8) * 0.6, speed: [0.4, 1.5], spread: 0.5, jit: 0.2, life: [1.2, 2.2], size: [0.25, 0.4], grow: 3.5, col: c.col || '#d8d8d8', a: [0.25, 0.4], drag: 1.8, grav: -0.3, delay: [0, 0.4], wind: 0.6 });
  },
  pop(F, c) {
    F.lift(c, 1); const col = c.col || '#ffffff';
    F.p(c, SPR.ring, { life: 0.25, size: 0.08, grow: 4, col, glow: 0.8, k: 1.5, fin: 0, fout: 0.8, nofloor: true });
    F.p(c, SPR.rays, { life: 0.2, size: 0.15, grow: 2.2, col, glow: 0.8, k: 1.5, fin: 0, nofloor: true });
    for (let i = F.n(10, c.s); i--;) F.p(c, SPR.dot, { speed: [1, 2.5], spread: 1, life: [0.25, 0.45], size: 0.025, col: c.col || F.pick(CONFETTI), glow: 0.6, k: 1.5, drag: 4, fin: 0, nofloor: true });
  },
  sparkle(F, c) {
    F.lift(c, 0.8); const col = c.col || '#ffe6a0';
    for (let i = F.n(14, c.s); i--;) F.p(c, SPR.star, { jit: 0.35, speed: [0.1, 0.5], spread: 1, up: 0.2, life: [0.5, 1.1], size: [0.08, 0.16], grow: 0.4, col, glow: 1, k: 5, delay: [0, 0.4], fin: 0.2, spin: [-2, 2], twinkle: 18, nofloor: true });
    F.p(c, SPR.glow, { life: 0.6, size: 0.5, col, glow: 1, k: 0.5, fin: 0.2, nofloor: true });
  },
};
export const BURST_NAMES = Object.keys(BURSTS);

// ------------------------------------------------------------ emitters
function tumbleweed() {
  const pos = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const v = () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
  for (let i = 0; i < 70; i++) {
    const n = v(), a = new THREE.Vector3().crossVectors(n, v()).normalize(), b = new THREE.Vector3().crossVectors(n, a), rad = 0.25 + r() * 0.75, off = (r() - 0.5) * 0.8, a0 = r() * 6, len = 1.5 + r() * 3;
    let prev = null;
    for (let j = 0; j <= 8; j++) {
      const t = a0 + len * j / 8, q = new THREE.Vector3().addScaledVector(a, Math.cos(t) * rad).addScaledVector(b, Math.sin(t) * rad).addScaledVector(n, off + (r() - 0.5) * 0.15);
      if (q.length() > 1) q.setLength(1);
      if (prev) { // two crossed slivers per twig
        const w = 0.025, d = new THREE.Vector3().subVectors(q, prev), e = new THREE.Vector3().crossVectors(d, n).setLength(w), f = n.clone().multiplyScalar(w);
        for (const o of [e, f]) pos.push(prev.x - o.x, prev.y - o.y, prev.z - o.z, prev.x + o.x, prev.y + o.y, prev.z + o.z, q.x + o.x, q.y + o.y, q.z + o.z, prev.x - o.x, prev.y - o.y, prev.z - o.z, q.x + o.x, q.y + o.y, q.z + o.z, q.x - o.x, q.y - o.y, q.z - o.z);
      }
      prev = q;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

// Works out where a fountain's water goes from the basin it stands in.
function fountainPlan(F, c) {
  const w = F.g?.world || F.world, floor = F.def?.floor ?? 0;
  let basin = null;
  if (w) for (const s of w.solids) if (s.kind === 'post' && s.r > 0.8 && Math.hypot(s.x - c.x, s.z - c.z) < s.r && (!basin || s.r > basin.r)) basin = s;
  const R = c.o.radius ?? (basin ? basin.r * 0.88 : 1.6 * c.s), cx = basin ? basin.x : c.x, cz = basin ? basin.z : c.z;
  const water = c.o.water ?? floor + (basin ? Math.min(0.55, basin.y1 - floor - 0.1) : Math.max(0, c.y - floor - 1.2 * c.s));
  const jets = [];
  const arc = (x0, y0, z0, x1, y1, z1, apex) => { // a jet from one point to another peaking `apex` above the higher end
    const top = Math.max(y0, y1) + apex, vy = Math.sqrt(2 * 9.8 * (top - y0)), t = vy / 9.8 + Math.sqrt(2 * (top - y1) / 9.8);
    jets.push({ x: x0, y: y0, z: z0, vx: (x1 - x0) / t, vy, vz: (z1 - z0) / t, t, floor: y1, x1, z1 });
  };
  const h = c.y - water, style = c.o.style || (h > 1.3 ? 'spout' : 'ring');
  if (style === 'spout') {
    const n = 8, reach = Math.min(R * 0.6, 0.4 + h * 0.4);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; arc(c.x, c.y, c.z, c.x + Math.cos(a) * reach, water, c.z + Math.sin(a) * reach, 0.35 * c.s + 0.1); }
    arc(c.x, c.y, c.z, c.x + 0.05, c.y, c.z + 0.05, 0.7 * c.s + 0.2);
  } else {
    const n = Math.round(Math.min(16, 8 + R * 1.5));
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, ca = Math.cos(a), sa = Math.sin(a); arc(cx + ca * R * 0.92, water, cz + sa * R * 0.92, cx + ca * R * 0.58, water, cz + sa * R * 0.58, Math.min(2.6, 0.3 + R * 0.4)); }
  }
  return { jets, water, R, cx, cz };
}

const setHeld = (p, k, s = 1) => { if (!p) return; p.a = p.base[3] * k; p.s0 = p.base[4] * s; };

const EMIT = {
  smoke: { warm: 4, step(F, l, dt) {
    const c = l.c, k = { ...c, s: Math.max(0.6, c.s) };
    for (let i = l.rate(8, dt); i--;) F.smoke(k, { vel: [F.r(-0.08, 0.08), F.r(0.5, 0.9) * Math.sqrt(k.s), F.r(-0.08, 0.08)], jit: 0.12, life: [3, 4.5], size: [0.18, 0.28], grow: [4, 5.5], col: c.col || '#4a4642', to: c.col ? undefined : '#7a7670', a: [0.4, 0.6], drag: 0.25, grav: -0.12, turb: 0.4, wind: 0.8, fin: 0.1, erode: 0.45, nofloor: true });
  } },
  steam: { warm: 2.5, step(F, l, dt) {
    const c = l.c;
    for (let i = l.rate(10, dt); i--;) F.smoke(c, { nofloor: true, speed: [1, 2], spread: 0.12, jit: 0.1, life: [1.6, 2.6], size: [0.16, 0.26], grow: [4, 6], col: c.col || '#f0f2f4', a: [0.35, 0.5], drag: 0.9, grav: -0.4, turb: 0.6, wind: 0.6 });
  } },
  dust_motes: { warm: 3, range: 30, step(F, l, dt) {
    const c = l.c, R = (l.o.radius ?? 3) * c.s, k = { ...c, s: 1 };
    for (let i = l.rate(22 * c.s, dt); i--;) F.p(k, SPR.dot, { dx: F.r(-R, R), dy: F.r(-1.2, 1.2), dz: F.r(-R, R), vel: [F.r(-0.04, 0.04), F.r(-0.03, 0.03), F.r(-0.04, 0.04)], life: [4, 7], size: [0.006, 0.012], col: c.col || '#fff0d8', glow: 0.7, k: 2, a: [0.4, 1], fin: 0.3, fout: 0.3, turb: 0.05, twinkle: 1.5, nofloor: true });
  } },
  heat_haze: { global: true,
    start(F, l) {
      if (!F.R.haze) return;
      // a fixed emitter far off shimmers across the whole horizon in front of the viewer
      l.wide = l.o.fixed || l.o.wide; l.h = [];
      for (let i = 0; i < (l.wide ? 3 : 1); i++) { const h = F.R.haze([l.c.x, l.c.y, l.c.z], l.wide ? 14 : (l.o.radius ?? 3) * l.c.s, l.wide ? 0.5 : 1); l.h.push(h); l.own.push(() => h.remove()); }
    },
    step(F, l, dt, cam) {
      if (!l.h) return;
      const day = 1 - (F.light.night || 0);
      if (!l.wide) { l.h[0].set([l.c.x, l.c.y, l.c.z], (l.o.k ?? 1)); return; }
      cam.getWorldDirection(_d); _d.y = 0; _d.normalize();
      l.h.forEach((h, i) => { const a = (i - 1) * 0.45, ca = Math.cos(a), sa = Math.sin(a), D = 60; h.set([cam.position.x + (_d.x * ca - _d.z * sa) * D, (F.def?.floor ?? 0) + 1.5, cam.position.z + (_d.x * sa + _d.z * ca) * D], 0.45 * day * (l.o.k ?? 1)); });
    } },
  fountain: { warm: 1.5, range: 90,
    start(F, l) { l.plan = fountainPlan(F, l.c); },
    set(F, l) { l.plan = fountainPlan(F, l.c); },
    step(F, l, dt) {
      const c = l.c, P = l.plan, col = c.col || '#e4f2fa', k = { ...c, s: 1 }, sz = 0.6 + 0.4 * Math.min(2, c.s);
      const per = Math.min(40, 420 / P.jets.length);
      for (let i = l.rate(per * P.jets.length, dt); i--;) {
        const j = P.jets[(l.ji = ((l.ji || 0) + 1) % P.jets.length)], e = 0.06 * (1 + j.t), adv = F.rnd() * dt;
        const p = F.p(k, SPR.drop, { vel: [j.vx + F.r(-e, e) * 2, j.vy * F.r(0.97, 1.03), j.vz + F.r(-e, e) * 2], life: j.t, size: [0.012, 0.026], stretch: 0.018, col, a: [0.25, 0.6], grav: 9.8, fin: 0.03, fout: 0.1, floor: j.floor - 0.3 });
        if (!p) break; p.s0 *= sz; p.s1 = p.s0 * 1.5; p.x = j.x + p.vx * adv; p.y = j.y + p.vy * adv; p.z = j.z + p.vz * adv; p.vy -= 9.8 * adv; p.age = adv;
        if (F.rnd() < 0.12) { const m = F.p(k, SPR.mist, { vel: [j.vx, j.vy, j.vz], life: j.t, size: 0.06 * sz, grow: 3.5, col, a: 0.12, grav: 9.8, floor: j.floor - 0.3 }); if (m) { m.x = j.x; m.y = j.y; m.z = j.z; } }
      }
      for (let i = l.rate(P.jets.length * 2.5, dt, 'acc2'); i--;) {
        const j = F.pick(P.jets), q = { ...k, x: j.x1, y: j.floor + 0.02, z: j.z1, floor: j.floor - 0.2 };
        if (F.rnd() < 0.5) F.p(q, SPR.ring, { flat: true, life: 0.9, size: 0.08 * sz, grow: 4, col, a: 0.35 });
        else F.p(q, SPR.mist, { vel: [0, 0.4, 0], dy: 0.1, life: 0.8, size: 0.12 * sz, grow: 2.5, col, a: 0.18 });
      }
    } },
  sprinkler: { warm: 1, step(F, l, dt) {
    const c = l.c, k = { ...c, s: 1 }, R = (l.o.radius ?? 4) * c.s, sweep = l.o.arc ?? 2.4, base = l.o.heading ?? 0;
    const a = base + Math.sin(l.t * 0.8) * sweep / 2, tick = (l.t * 6) % 1 < 0.5;
    const vy = 3.2, t = 2 * vy / 9.8, vh = R / t;
    for (let i = l.rate(160, dt); i--;) { const f = F.r(0.3, 1) * (tick ? 1 : 0.8), b = a + F.r(-0.06, 0.06); F.p(k, SPR.drop, { dy: 0.1, vel: [Math.sin(b) * vh * f, vy * F.r(0.8, 1.05), Math.cos(b) * vh * f], life: t * 1.05, size: [0.018, 0.03], stretch: 0.03, col: '#e4f2fa', a: 0.8, grav: 9.8, fin: 0, fout: 0.15 }); }
    for (let i = l.rate(8, dt, 'acc2'); i--;) F.p(k, SPR.mist, { dy: 0.1, vel: [Math.sin(a) * vh * 0.7, vy * 0.8, Math.cos(a) * vh * 0.7], life: t, size: 0.12, grow: 5, col: '#e4f2fa', a: 0.25, grav: 9.8 });
  } },
  siren_lights: { range: 150,
    start(F, l) {
      const c = l.c; l.L = [];
      for (const [s, col] of [[1, '#ff2010'], [-1, '#2050ff']]) {
        const pos = [c.x + s * 0.5 * c.s, c.y + (c.y - c.floor < 0.5 ? 1.6 : 0), c.z];
        const g = l.hold(SPR.glow, { size: 0.8, col, glow: 1, k: 3 }); if (g) [g.x, g.y, g.z] = pos;
        l.L.push({ s, g, y: pos[1] - c.y, h: l.light({ pos, color: col, power: 0.01, range: 16 * c.s, glow: 1.5, priority: 3 }) });
      }
    },
    step(F, l) {
      const calm = F.calm, c = l.c;
      for (const q of l.L) {
        const ph = (l.t * (calm < 0.6 ? PT.sirenCalmHz : PT.sirenHz) + (q.s > 0 ? 0 : 0.5)) % 1;
        const k = calm <= 0.05 ? 0.5 : calm < 0.6 ? 0.3 + 0.4 * Math.sin(ph * TAU) ** 2 * (ph < 0.5 ? 1 : 0) : ph < 0.5 ? ((ph * 8) % 1 < 0.6 ? 1 : 0.15) : 0;
        const pos = [c.x + q.s * 0.5 * c.s, c.y + q.y, c.z];
        q.h.set({ power: Math.max(0.01, PT.sirenPower * k * c.s), pos });
        if (q.g) { [q.g.x, q.g.y, q.g.z] = pos; setHeld(q.g, k); }
      }
    } },
  neon_glow: { range: 120,
    start(F, l) {
      const c = l.c, col = c.col || new THREE.Color('#ff3a8a');
      l.g = l.hold(SPR.glow, { size: 1.2, col, glow: 1, k: 0.8, a: 0.8 }); l.g2 = l.hold(SPR.glow, { size: 0.4, col, glow: 1, k: 1.5 });
      l.h = l.light({ pos: [c.x, c.y, c.z], color: '#' + col.getHexString(), power: 6 * c.s, range: 8 * c.s, glow: 1.2 });
    },
    step(F, l) {
      let k = 0.92 + 0.08 * Math.sin(l.t * 3);
      if (l.o.flicker !== false && F.calm > 0.5 && (l.t % 5.3) < 0.35) k *= Math.sin(l.t * 60) > 0 ? 1 : 0.35;
      setHeld(l.g, k); setHeld(l.g2, k); l.h.set({ power: 6 * l.c.s * k });
    } },
  tv_glow: { range: 40,
    start(F, l) {
      const c = l.c; l.cur = new THREE.Color('#8090c0'); l.to = l.cur.clone(); l.next = 0; l.pw = 1;
      l.h = l.light({ type: 'spot', pos: [c.x, c.y, c.z], dir: c.aimed ? c.d.toArray() : [0, -0.1, 1], angle: 1.2, penumbra: 1, color: '#8090c0', power: 5 * c.s, range: 7 * c.s, glow: 0.3 });
      l.g = l.hold(SPR.glow, { size: 0.6, col: '#8090c0', glow: 1, k: 0.5, a: 0.6 });
    },
    step(F, l, dt) {
      l.next -= dt;
      if (l.next <= 0) { l.next = F.r(0.4, 2.2) * (F.calm < 0.5 ? 2 : 1); l.to.setHSL(F.r(0.5, 0.7) + (F.rnd() < 0.25 ? -0.5 : 0), F.r(0.2, 0.6), F.r(0.4, 0.7)); l.tp = F.r(0.5, 1.3); }
      const e = 1 - Math.exp(-(F.calm < 0.5 ? 2 : 14) * dt); l.cur.lerp(l.to, e); l.pw += ((l.tp ?? 1) - l.pw) * e;
      const k = l.pw * (1 + 0.06 * Math.sin(l.t * 23) * F.calm);
      l.h.set({ power: 5 * l.c.s * k, color: '#' + l.cur.getHexString() });
      if (l.g) { const g = 0.6 * F.glowK; l.g.r = l.cur.r * g; l.g.g = l.cur.g * g; l.g.b = l.cur.b * g; l.g.a = 0.5 * k; }
    } },
  flies: { range: 25,
    start(F, l) { l.f = []; for (let i = 0; i < Math.round(7 * Math.min(2, l.c.s)); i++) { const p = l.hold(SPR.fly, { size: 0.012 / l.c.s, col: '#151515', a: 1 }); if (p) l.f.push({ p, a: F.r(0, 6), b: F.r(0, 6), w: F.r(2, 4.5), r: F.r(0.15, 0.45) * l.c.s }); } },
    step(F, l) { for (const f of l.f) { const t = l.t * f.w; f.p.x = l.c.x + Math.sin(t + f.a) * f.r + Math.sin(t * 2.3 + f.b) * f.r * 0.4; f.p.z = l.c.z + Math.cos(t * 0.8 + f.b) * f.r; f.p.y = l.c.y + Math.sin(t * 1.7 + f.a) * f.r * 0.5; f.p.rot = t * 3; } } },
  embers: { warm: 2, range: 50,
    start(F, l) { const c = l.c; l.g = l.hold(SPR.glow, { size: 0.5, col: '#ff7020', glow: 1, k: 0.8, a: 0.6 }); },
    step(F, l, dt) {
      const c = l.c, k = { ...c, s: 1 }, R = 0.3 * c.s;
      for (let i = l.rate(24 * c.s, dt); i--;) F.p(k, SPR.dot, { dx: F.r(-R, R), dz: F.r(-R, R), vel: [F.r(-0.2, 0.2), F.r(0.6, 1.6), F.r(-0.2, 0.2)], life: [1.2, 3], size: [0.015, 0.03], grow: 0.5, col: c.col || '#ffb050', to: '#ff3008', glow: 1, k: 6, k2: 2, turb: 2.5, drag: 0.3, twinkle: 12, wind: 0.5, fin: 0.05, nofloor: true });
      setHeld(l.g, 0.8 + 0.2 * Math.sin(l.t * 9) * Math.sin(l.t * 5.3));
    } },
  confetti_fall: { range: 50, step(F, l, dt) {
    const c = l.c, R = (l.o.radius ?? 4) * c.s, top = c.y - c.floor > 2 ? 0 : 4;
    for (let i = l.rate(45 * c.s, dt); i--;) F.bit(c, 'confetti', { vel: [F.r(-0.3, 0.3), -0.5, F.r(-0.3, 0.3)], jit: R / c.s, dy: top, size: [0.03, 0.045], col: c.col || F.pick(CONFETTI), life: [7, 9] });
  } },
  bubbles: { warm: 3, range: 40, step(F, l, dt) {
    const c = l.c;
    for (let i = l.rate(5, dt); i--;) F.p(c, SPR.bubble, { jit: 0.3, vel: [F.r(-0.3, 0.3), F.r(0.1, 0.5), F.r(-0.3, 0.3)], life: [3, 6], size: [0.03, 0.08], col: c.col || '#e8f4ff', glow: 0.35, k: 1.2, a: 0.8, turb: 0.6, drag: 0.5, wind: 0.5, fin: 0.05, fout: 0.03 });
  } },
  tumbleweed: { global: true,
    start(F, l) {
      F.weedGeo ||= tumbleweed();
      if (!F.weedMat) { F.weedMat = new THREE.MeshStandardMaterial({ color: '#9a8058', roughness: 1, side: THREE.DoubleSide }); if (F.R.tune) F.R.treat(F.weedMat, { kind: 'none' }); }
      l.w = [];
      for (let i = 0; i < (l.o.count ?? 2); i++) {
        const m = new THREE.Mesh(F.weedGeo, F.weedMat), r = F.r(0.4, 0.6) * l.c.s; m.scale.setScalar(r); m.castShadow = true; m.userData.hgIgnore = true; F.R.scene.add(m);
        l.own.push(() => m.removeFromParent()); l.w.push({ m, r, u: 0.3 + 0.25 * (i % 2) + F.r(-0.05, 0.05), span: l.o.span ?? (l.o.fixed ? 44 : 50), v: F.r(2.5, 4), ph: F.r(0, 6) }); m.visible = false;
      }
    },
    step(F, l, dt, cam) {
      // an emitter that belongs to a place keeps its crossings in the background of the view
      cam.getWorldDirection(_d); const eye = cam.position.toArray(l.eye ||= [0, 0, 0]), fwd = l.fwd ||= [0, 1];
      const fl = Math.hypot(_d.x, _d.z); if (fl > 0.1) { fwd[0] = _d.x / fl; fwd[1] = _d.z / fl; }
      const people = crowd(F.g, l.people ||= []), home = l.o.fixed ? null : [l.c.x, l.c.z];
      const cuts = F.g?.cam?.cuts, cut = l.cuts !== undefined && cuts !== l.cuts; l.cuts = cuts;
      for (const w of l.w) {
        w.cut = cut;
        const e = roll(w, dt, eye, fwd, people, F.rnd, home); w.m.visible = e > 0.01;
        if (!w.m.visible) continue;
        const [x, z] = spot(w, w.at);
        w.ph += dt * w.v * 1.3; const hop = Math.abs(Math.sin(w.ph)) * 0.35 * (0.5 + 0.5 * Math.sin(w.ph * 0.37));
        const g = F.ground(x, l.c.y + 2, z);
        w.m.position.set(x, (g < -100 ? l.c.y : g) + w.r * 0.9 + hop, z);
        w.m.rotateOnWorldAxis(_t.set(w.dz, 0, -w.dx), w.v * dt / w.r);
        w.m.scale.setScalar(w.r * e);
      }
    } },
  spotlights: { global: true,
    start(F, l) {
      const c = l.c, n = l.o.count ?? 3; l.b = [];
      for (let i = 0; i < n; i++) {
        const col = l.o.color ?? ['#c8d8ff', '#ffe8c8', '#d8c8ff'][i % 3], from = [c.x + (i - (n - 1) / 2) * 6 * c.s, c.y, c.z];
        const sh = F.R.shaft?.({ from, to: [from[0], from[1] + 60, from[2]], radius: 5 * c.s, spread: 0.08, color: col, power: 1.2, parent: F.R.scene });
        if (sh) l.own.push(() => sh.remove());
        const g = l.hold(SPR.glow, { size: 2.5, col, glow: 1, k: 2 }); if (g) [g.x, g.y, g.z] = from;
        l.b.push({ sh, from, ph: i * 2.1 });
      }
    },
    step(F, l) {
      const len = (l.o.length ?? 80) * l.c.s, mo = F.R.settings?.motion ?? 1;
      for (const b of l.b) { const t = l.t * 0.35 * mo + b.ph, tilt = 0.35 + 0.15 * Math.sin(t * 0.7); b.sh?.set({ to: [b.from[0] + Math.sin(t) * tilt * len, b.from[1] + len, b.from[2] + Math.cos(t * 0.8) * tilt * len] }); }
    } },
};
export const EMIT_NAMES = Object.keys(EMIT);
