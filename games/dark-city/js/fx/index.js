// Effects and loose physics for Dark City. See README.md beside this file.
import * as THREE from '../vendor/three.js';
import { TUNING, MATTER, PALETTE } from './tuning.js';
import { loadTextures } from './textures.js';
import { Env } from './env.js';
import { Particles, S, O, tint, vel } from './particles.js';
import { Distortion, D } from './distort.js';
import { Ribbons } from './ribbons.js';
import { Surfaces } from './surface.js';
import { Debris } from './debris.js';
import { kit, DUST, WATER } from './recipes.js';
import { BURSTS, ALIASES, glassBits } from './bursts.js';
import { Emitters, EMITTERS } from './emitters.js';
import { Beams } from './beam.js';
import { Auras } from './aura.js';
import { Aliens } from './alien.js';
import { Waters } from './water.js';
import { Weather } from './weather.js';
import { caustics } from './caustics.js';
import { Fields } from './fields.js';
import { will, groundOf } from './will.js';
import { Scene } from './scene.js';
import { goalMark } from './goal.js';
import { Missiles } from './missiles.js';
import { makeRng, vec, dirOf, col, hex, num, clamp, isVec, wob, norm, NONE } from './util.js';

export { TUNING, PALETTE };
export const NAMES = { bursts: Object.keys(BURSTS), emitters: Object.keys(EMITTERS), beams: ['tune', 'clash', 'alien'], auras: ['tunable', 'held', 'shield', 'alien'],
  debris: Object.keys(MATTER), water: ['pool', 'bath', 'canal', 'river', 'ocean', 'flood'], weather: ['rain', 'mist', 'ash'] };

const SEED = 19980227;
// Effects that belong exactly where they are put.
const MATTERY = new Set(['dust', 'debris', 'rubble', 'crumble', 'riseDust', 'sparks', 'impact', 'splinters']);
const ANCHORED = new Set(['splash', 'riseDust', 'glassDust', 'muzzle', 'imprint', 'alienGlimpsed', 'alienDeath', 'tuneShieldHit']);

// Lights owned by effects. A few real lights are shared among everything that glows;
// all of them also light the smoke directly.
class Lamps {
  constructor(fx) { this.fx = fx; this.all = []; this.real = []; this.flashes = []; this.max = (fx.env.clustered ? [1, 3, 5, 8, 10] : [0, 2, 3, 4, 6])[fx.level] ?? 3; }
  add(p, c, r) {
    const L = { p: [p[0], p[1], p[2]], c, i: 0, r, slot: null,
      set(x, y, z, i, c2, r2) { L.p[0] = x; L.p[1] = y; L.p[2] = z; L.i = i; if (c2) L.c = c2; if (r2) L.r = r2; },
      remove: () => { const k = this.all.indexOf(L); if (k >= 0) this.all.splice(k, 1); if (L.slot) { L.slot.L = null; L.slot = null; } } };
    this.all.push(L); return L;
  }
  flash(p, c, i, dur, r) {
    if (i <= 0.05) return;
    // merge with a flash already burning close by
    for (const f of this.flashes) if (f.t < 0.05 && Math.hypot(f.L.p[0] - p[0], f.L.p[1] - p[1], f.L.p[2] - p[2]) < 1) { f.i = Math.max(f.i, i); f.dur = Math.max(f.dur, dur); return; }
    if (this.flashes.length > 8) this.flashes.shift().L.remove();
    const L = this.add(p, c, r); L.i = i; L.flash = true; this.flashes.push({ L, i, t: 0, dur: Math.max(0.03, dur) });
  }
  update(dt) {
    for (let k = this.flashes.length - 1; k >= 0; k--) {
      const f = this.flashes[k]; f.t += dt; const u = f.t / f.dur;
      if (u >= 1) { f.L.remove(); this.flashes.splice(k, 1); } else f.L.i = f.i * (1 - u) ** 2;
    }
    const fx = this.fx, c = fx.camPos;
    fx.env.own = this.all;
    if (!this.max || !fx.R.light) return;
    const on = fx.T.on.lights;
    const rank = on ? this.all.filter(L => L.i > 0.05).map(L => [L, L.i / (4 + Math.hypot(L.p[0] - c[0], L.p[1] - c[1], L.p[2] - c[2])) * (L.slot ? 1.3 : 1)]).sort((a, b) => b[1] - a[1]).slice(0, this.max).map(x => x[0]) : [];
    for (let k = this.real.length - 1; k >= 0; k--) if (this.real[k].h.light?.dead) { const s = this.real[k]; if (s.L) s.L.slot = null; this.real.splice(k, 1); }
    for (const s of this.real) if (s.L && !rank.includes(s.L)) { s.L.slot = null; s.L = null; }
    for (const L of rank) {
      if (L.slot) continue;
      let s = this.real.find(s => !s.L);
      if (!s) {
        let h = null;
        try { h = fx.R.light({ type: 'point', pos: L.p.slice(), color: hex(L.c), intensity: 0, range: L.r, shadow: false, priority: 2, parent: fx.root, bounce: false, haze: 0.35 }); } catch { this.max = 0; return; }
        if (!h) { this.max = 0; return; }
        if (h.obj?.userData) h.obj.userData.fxOwn = true;
        // marked as a flash, the light does not dim the renderer's fill for unlit rooms
        if (h.light && 'k' in h.light && fx.R.flash) h.light.flash = { age: 0, dur: 1e9, i: 0 };
        s = { h, L: null, key: '' }; this.real.push(s);
      }
      s.L = L; L.slot = s;
    }
    for (const s of this.real) {
      if (!s.L) { if (s.key !== 'off') { s.h.set?.({ intensity: 0 }); s.key = 'off'; } continue; }
      const L = s.L, m = Math.max(L.c[0], L.c[1], L.c[2], 1e-3);
      const o = s.h.obj, G = s.h.light;
      if (G && o?.color?.isColor) { // the renderer's own record: drive it directly and skip its fade-in
        o.position.set(L.p[0], L.p[1], L.p[2]); o.intensity = Math.min(L.i, 400); o.distance = L.r; o.color.setRGB(L.c[0] / m, L.c[1] / m, L.c[2] / m);
        if ('k' in G) G.k = 1;
        if (G.flash) G.flash.age = 0;
      } else {
        s.h.set?.({ pos: [L.p[0], L.p[1], L.p[2]], intensity: L.i, color: hex([L.c[0] / m, L.c[1] / m, L.c[2] / m]), range: L.r });
        if (o?.isLight) o.distance = L.r;
      }
      s.key = 'on';
    }
  }
  clear() {
    for (const L of this.all) L.slot = null;
    this.all.length = 0; this.flashes.length = 0; this.fx.env.own = this.all;
    for (const s of this.real) { s.L = null; s.h.set?.({ intensity: 0 }); s.key = 'off'; }
  }
  dispose() { this.clear(); for (const s of this.real) s.h.remove?.(); this.real.length = 0; }
}

export async function createFx(R) {
  const T = structuredClone(TUNING);
  const level = clamp(Math.round(num(R.q?.level, 2)), 0, 4);
  const tex = await loadTextures(R);
  const root = new THREE.Group(); root.name = 'fx'; root.userData.fx = true;
  R.scene.add(root);

  const fx = {
    R, T, tex, root, level, pk: clamp(num(R.q?.particles, 0.7), 0.05, 3),
    rand: makeRng(R.capture ? SEED : (SEED ^ (Date.now() & 0xffffff)) >>> 0),
    time: 0, frames: 0, fresh: true, camPos: [0, 1.7, 5], camDir: [0, 0, -1], tanFov: 0.5, wind: [T.windX, 0, T.windZ],
    groundFn: null, timers: [], warned: new Set(), traumaV: 0, flashLog: [], decals: [], blasts: [],
  };
  const env = (fx.env = new Env(R, tex, T));
  fx.surf = new Surfaces(R);
  const P = (fx.P = new Particles(env, Math.round(600 + 4400 * fx.pk)));
  const Dz = (fx.Dz = new Distortion(env, level ? 40 : 12));
  const Rb = (fx.Rb = new Ribbons(env, level >= 2 ? 2400 : 900));
  P.rand = Dz.rand = fx.rand; P.wind = fx.wind;
  fx.K = kit(fx);
  const K = fx.K, rnd = fx.rand;
  const lamps = new Lamps(fx);
  fx.F = new Fields(fx);
  fx.W = will(fx);
  root.add(env.grab.group, fx.F.group, Dz.mesh, P.mesh, Rb.mesh);
  env.grab.wantDepth = level >= 1;

  // ------------------------------------------------------------ services for the recipes
  const setting = k => clamp(num(R.settings?.[k], 1), 0, 1);
  fx.flashSetting = () => setting('flash');
  fx.motionK = () => T.motionFloor + (1 - T.motionFloor) * setting('motion');
  // Strength for a flash starting now: honours the comfort setting and thins out rapid repeats.
  fx.flashK = (weight = 1) => {
    const s = T.flashFloor + (1 - T.flashFloor) * setting('flash');
    fx.flashLog = fx.flashLog.filter(f => fx.time - f.t < 1);
    const used = fx.flashLog.reduce((a, f) => a + f.w, 0);
    fx.flashLog.push({ t: fx.time, w: weight });
    const over = used + weight - T.flashesPerS;
    return (setting('flash') <= 0 ? T.flashFloor * 0.5 : s) * (over > 0 ? Math.max(0.15, 1 / (1 + over * 1.5)) : 1);
  };
  fx.light = (p, c, i, dur, r = 8) => lamps.flash(p, c, i, dur, r);
  fx.lamp = (p, c, r) => lamps.add(p, c, r);
  fx.after = (t, fn) => { if (t <= 0) fn(); else fx.timers.push({ t, fn }); };
  fx.unknown = (what, name) => { const k = what + name; if (!fx.warned.has(k)) { fx.warned.add(k); console.warn(`fx: unknown ${what} "${name}"`); } };
  fx.trauma = (p, k) => {
    if (!T.on.impulse) return;
    const d = Math.hypot(p[0] - fx.camPos[0], p[1] - fx.camPos[1], p[2] - fx.camPos[2]);
    fx.traumaV = Math.min(1, fx.traumaV + k * clamp(1 - d / (T.traumaRangeM * (1 + k)), 0, 1));
  };
  fx.groundAt = (x, z, y = 0) => {
    if (!fx.groundFn) return 0;
    let g = fx.groundFn(x, z, y);
    if (g && typeof g === 'object') g = g.y ?? g.height;
    return typeof g === 'number' && g === g && g !== Infinity ? g : -1e9;
  };
  fx.waterAt = (x, z) => (fx.waters.list.length ? fx.waters.at(x, z) : null);
  // Height of whatever stands over (x, z), when the ground function can tell.
  fx.topAt = (x, z) => (fx.groundFn ? fx.groundAt(x, z, 1e5) : 0);
  // The game aims at the middle of buildings and other masses. A point buried deep inside one is
  // brought out to the face that looks toward `from`. Returns { p, n, depth } or null.
  fx.unbury = (p, from, minDepth = 1.5) => {
    if (!fx.groundFn) return null;
    const top = fx.topAt(p[0], p[2]);
    if (!(top > p[1] + 1.0)) return null;
    let dx = from[0] - p[0], dz = from[2] - p[2]; const L = Math.hypot(dx, dz);
    if (L < 0.5) return null;
    dx /= L; dz /= L;
    const inside = t => fx.topAt(p[0] + dx * t, p[2] + dz * t) > p[1] + 0.8;
    if (inside(L)) return null; // under one roof with the viewer
    let a = 0, b = -1;
    for (let t = 0.5; t < Math.min(L, 60); t += t < 8 ? 0.5 : 1.5) { if (!inside(t)) { b = t; break; } a = t; }
    if (b < 0) return null;
    for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (inside(m)) a = m; else b = m; }
    if (b < minDepth) return null;
    const x = p[0] + dx * b, z = p[2] + dz * b, e = 0.6;
    // facing of the wall, from where the mass ends to either side
    let nx = 0, nz = 0;
    for (let i = 0; i < 8; i++) { const c = Math.cos(i * 0.7854), s = Math.sin(i * 0.7854); if (fx.topAt(x + c * e, z + s * e) < p[1] + 0.8) { nx += c; nz += s; } }
    const n = norm([nx, 0, nz], [dx, 0, dz]);
    return { p: [x + n[0] * 0.35, p[1], z + n[2] * 0.35], n, depth: b, top };
  };
  // Share of particles an effect may spend: many bursts in quick succession each get fewer.
  fx.load = 0;
  fx.spend = w => { fx.load += w; return clamp(1.6 / (1 + fx.load * 0.25), 0.25, 1); };
  fx.blast = (p, r, dur, f) => fx.blasts.push({ x: p[0], y: p[1], z: p[2], R: r, t: 0, dur, f, r: 0, w: Math.max(0.5, r * 0.15) });
  fx.auraHit = (p, k) => fx.auras.hitAt(p, k);
  fx.decal = (kind, p, n, size) => {
    if (!T.on.decals || !R.decal || level === 0) return;
    try {
      const m = R.decal(kind, [p[0], p[1], p[2]], [n[0], n[1], n[2]], size, { parent: root, fx: true });
      const o = m?.isObject3D ? m : m?.obj || m?.mesh;
      if (m) { fx.decals.push({ m, o }); if (fx.decals.length > 24) dropDecal(fx.decals.shift()); }
    } catch { /* decals are optional */ }
  };
  const dropDecal = d => { if (d.m.remove && !d.m.isObject3D) d.m.remove(); else { d.o?.removeFromParent?.(); if (d.o?.userData?.own) d.o.geometry?.dispose(); } };
  fx.customEmitter = (kind, e) => caustics(fx, e);

  // water responses
  fx.waterRing = (p, k, reach = 3) => { const w = fx.waterAt(p[0], p[2]); if (w && Math.abs(w.y - p[1]) < reach) { w.w.ripple(p, k); return true; } return false; };
  fx.splashAt = (x, y, z, s = 1, dir = null, c = null) => {
    let w = fx.waterAt(x, z), fl;
    if (w && y > w.y + 1.5 + s * 0.5) w = null;
    if (w) { y = fl = w.y; w.w.ripple([x, y, z], clamp(s * 1.3, 0.3, 4)); if (s > 0.8) fx.after(0.25, () => fx.waterRing([x, y, z], s * 0.7)); }
    else { const g = fx.groundAt(x, z, y + 0.1); fl = y - g < 0.6 ? g : y; if (y - g < 0.6) y = Math.max(y, g); }
    const q = Math.sqrt(s), cc = c || WATER, dx = dir ? dir[0] : 0, dz = dir ? dir[2] : 0, life = 2 * clamp(q, 1, 2.5);
    if (!w) { const r = K.ring(x, fl + 0.02, z, [0, 1, 0], 0.1 * s, 0.9 * s, 0.9, cc, 1, 0, 0.08); r.a = 0.5; }
    // crown
    for (let i = 0, n = K.n(46 * clamp(s, 0.4, 2.5), 8); i < n; i++) {
      const a = rnd() * 6.283, out = rnd.range(0.6, 2.2) * q, up = rnd.range(1.5, 4.5) * q, r0 = 0.12 * s * rnd();
      const p = K.drop(x + Math.cos(a) * r0, y + 0.02, z + Math.sin(a) * r0, Math.cos(a) * out + dx * 2, up, Math.sin(a) * out + dz * 2, rnd.range(0.012, 0.035) * clamp(q, 0.6, 4), life, fl);
      if (c) tint(p, c);
    }
    // the column that rebounds from the middle
    if (s > 0.4) for (let i = 0, n = K.n(14 * Math.min(s, 4), 3); i < n; i++) { const p = K.drop(x + rnd.s(0.05 * s), y, z + rnd.s(0.05 * s), rnd.s(0.4 * q), rnd.range(3, 5.5) * q, rnd.s(0.4 * q), rnd.range(0.02, 0.045) * clamp(q, 0.6, 4), life, fl); p.t = -rnd.range(0.08, 0.2); }
    const heavy = clamp((s - 1) / 3, 0, 1), sc = c || [0.8, 0.86, 0.88];
    for (let i = 0, n = K.n(9 * clamp(s, 0.5, 3), 2); i < n; i++) {
      const a = rnd() * 6.283, o = rnd.range(0.3, 1.2) * q * (1 + heavy);
      const p = K.puff(x + Math.cos(a) * 0.15 * s, y + 0.1 * s, z + Math.sin(a) * 0.15 * s, 0.3 * s * rnd.range(0.6, 1.3), rnd.range(0.5, 1.0) * clamp(q, 0.7, 2.2), sc, 0.4 - 0.15 * heavy, 2.4);
      vel(p, Math.cos(a) * o + dx, rnd.range(1.2, 3) * q, Math.sin(a) * o + dz); p.grav = 5; p.drag = 1.5; p.frame = 3 + rnd.int(5); p.erode = 0.25 + 0.1 * heavy; p.erode1 = 0.85;
    }
    if (s > 1.5) {
      for (let i = 0, n = K.n(4 + s * 2, 2); i < n; i++) { // a plume for heavy falls, torn into sheets
        const h = rnd(), a = rnd() * 6.283, o = rnd.range(0.2, 1.4) * q;
        const p = K.puff(x + rnd.s(0.25 * s), y + h * 0.4 * s, z + rnd.s(0.25 * s), s * rnd.range(0.25, 0.5), rnd.range(1.0, 2.0), sc, 0.2, 2.4);
        vel(p, Math.cos(a) * o + dx, (1.5 + h * 3.5) * q, Math.sin(a) * o + dz); p.grav = 4.5; p.drag = 1.1; p.t = -h * 0.25; p.frame = 4 + rnd.int(4); p.erode = 0.3; p.erode1 = 0.85; p.aspect = 0.75; p.rot = rnd.s(0.5); p.spin *= 0.3;
      }
      for (let i = 0, n = K.n(10 + s * 5, 4); i < n; i++) { // jets of thrown water
        const a = rnd() * 6.283, o = rnd.range(0.5, 2.5) * q;
        const p = K.streak(x + Math.cos(a) * 0.2 * s, y + 0.1, z + Math.sin(a) * 0.2 * s, Math.cos(a) * o + dx * 2, rnd.range(2.5, 6) * q, Math.sin(a) * o + dz * 2, rnd.range(0.02, 0.045) * s, 0.08, life * 0.8, sc, 0.22);
        p.grav = 9.8; p.drag = 0.4; p.floor = fl; p.t = -rnd() * 0.15; p.fin = 0.02;
      }
      for (let i = 0, n = K.n(3 + s, 1); i < n; i++) { // and the mist that hangs after
        const p = K.puff(x + rnd.s(0.5 * s), y + rnd.range(0.1, 0.6) * s, z + rnd.s(0.5 * s), s * 0.6, rnd.range(2, 3.2), sc, 0.1, 2.2);
        p.shape = S.MIST; vel(p, rnd.s(0.6) + dx, 0.2, rnd.s(0.6) + dz); p.t = -rnd.range(0.2, 0.5); p.fin = 0.3; p.wind = 0.6; p.aspect = 1.4; p.rot = 0; p.spin = 0;
      }
    }
    const f = P.spawn(S.SMOKE, x, fl + 0.03, z, 1.6 * clamp(q, 0.6, 2), 0.5 * s, 1.5 * s); // foam left on the surface
    f.mode = O.PLANE; f.ax = 0; f.ay = 1; f.az = 0; tint(f, [0.9, 0.93, 0.95]); f.a = w ? 0.45 : 0.25; f.grow = 1; f.erode = 0.3; f.erode1 = 0.9; f.fout = 0.8;
  };
  fx.dripLand = (x, y, z, k = 1) => {
    const w = fx.waterAt(x, z);
    if (w && Math.abs(w.y - y) < 0.3) w.w.ripple([x, y, z], 0.35 * k);
    else { const r = K.ring(x, y + 0.01, z, [0, 1, 0], 0.01, 0.09 * k + 0.03, 0.5, WATER, 1, 0, 0.12); r.a = 0.35; }
    for (let i = 0; i < 3; i++) K.drop(x, y + 0.01, z, rnd.s(0.5), rnd.range(0.6, 1.3), rnd.s(0.5), 0.008, 0.4, y);
  };
  fx.dripLandP = p => fx.dripLand(p.x, p.y, p.z, 1);
  fx.bubblePop = p => { const w = fx.waterAt(p.x, p.z); if (w) w.w.ripple([p.x, p.y, p.z], 0.15); };
  fx.pourLand = p => {
    const w = fx.waterAt(p.x, p.z), s = clamp(p.s0 * 12, 0.3, 3);
    if (w) w.w.ripple([p.x, p.y, p.z], 0.5 * s);
    for (let i = 0; i < 3; i++) K.drop(p.x, p.y + 0.02, p.z, rnd.s(1.2) * s, rnd.range(1, 2.5) * Math.sqrt(s), rnd.s(1.2) * s, 0.012 + p.s0 * 0.2, 0.8, p.y);
    if (s > 1) { const q = K.puff(p.x, p.y + 0.2, p.z, 0.5 * s, 1.2, [0.85, 0.9, 0.92], 0.3); vel(q, rnd.s(1), 1, rnd.s(1)); }
  };
  fx.rainSplash = (x, y, z) => {
    const w = fx.waterAt(x, z); if (w && w.y > y - 0.05) return; // the water shader draws its own
    const r = K.ring(x, y + 0.012, z, [0, 1, 0], 0.02, rnd.range(0.08, 0.16), 0.35, WATER, 1.2, 0, 0.15); r.a = 0.3;
    if (rnd() < 0.5) { const p = K.drop(x, y + 0.02, z, rnd.s(0.4), rnd.range(0.8, 1.6), rnd.s(0.4), 0.01, 0.25, y); p.a = 0.5; }
  };
  fx.rainLand = p => fx.rainSplash(p.x, p.y, p.z);

  // glass giving up its shape and pouring down in glittering threads
  fx.glassCurtain = (C, U, V, w, h, dir = [0, 0, 0], c = null) => {
    if (Math.abs(U[1]) > Math.abs(V[1])) { [U, V] = [V, U]; [w, h] = [h, w]; }
    const last = fx.lastCurtain; // asked for twice in one breath: once is enough
    if (last && fx.time - last.t < 0.4 && Math.hypot(last.p[0] - C[0], last.p[1] - C[1], last.p[2] - C[2]) < 1.5) return;
    fx.lastCurtain = { t: fx.time, p: C.slice() };
    const cc = c || [0.72, 0.86, 0.92], L = T.glassDustS;
    let fl = fx.groundAt(C[0], C[2], C[1]);
    const bottom0 = C[1] - Math.abs(V[1]) * h / 2;
    if (!(fl > -1e5) || bottom0 - fl > 30) fl = bottom0 - 3;
    fl = Math.min(fl, bottom0 + 0.05);
    const area = w * h, dens = clamp(area / 2, 0.4, 4), sg = V[1] < 0 ? -1 : 1;
    const at = (u, v) => [C[0] + U[0] * u * w + V[0] * v * sg * h, C[1] + U[1] * u * w + V[1] * v * sg * h, C[2] + U[2] * u * w + V[2] * v * sg * h];
    const lanes = Math.round(clamp(w * 30, 14, 110)), lag = Array.from({ length: lanes }, (_, i) => 0.12 + 0.1 * Math.sin(i * 0.45) + rnd() * 0.25);
    // the craze runs across the pane first; the sheet then lets go in ragged columns
    const when = (lane, v) => 0.05 + lag[lane] + (0.5 - v) * 0.35 + rnd() * 0.15;
    const fallT = y => Math.sqrt((2 * Math.max(0.1, y - fl)) / 7) + 0.1;
    for (let i = 0, n = K.n(380 * dens, 50); i < n; i++) {
      const lane = rnd.int(lanes), u = (lane + 0.5 + rnd.s(0.5)) / lanes - 0.5, v = rnd.s(0.5), p = at(u, v);
      const s = K.streak(p[0], p[1], p[2], dir[0] * 0.3 + rnd.s(0.04), -rnd.range(0.3, 1.4), dir[2] * 0.3 + rnd.s(0.04), rnd.range(0.008, 0.03), rnd.range(0.05, 0.16), Math.min(3, fallT(p[1])), cc, rnd.range(0.15, 0.5));
      s.grav = 7; s.drag = 0.5; s.t = -when(lane, v); s.emit = 0.2; tint(s, cc, rnd.range(0.7, 1.3)); s.floor = fl; s.fin = 0.04; s.fout = 0.1;
    }
    for (let i = 0, n = K.n(260 * dens, 30); i < n; i++) {
      const lane = rnd.int(lanes), v = rnd.s(0.5), p = at((lane + rnd()) / lanes - 0.5, v), g = i % 5 === 0;
      const m = g ? K.glint(p[0], p[1], p[2], rnd.range(0.03, 0.07), rnd.range(0.3, 0.8), cc, 2) : K.mote(p[0], p[1], p[2], rnd.range(0.01, 0.022), Math.min(3, fallT(p[1]) + 0.1), cc, rnd.range(0.8, 1.8));
      vel(m, dir[0] * 0.5 + rnd.s(0.12), -rnd() * 0.8, dir[2] * 0.5 + rnd.s(0.12)); m.grav = 7; m.drag = 0.6; m.t = g ? -rnd() * 0.6 : -when(lane, v); m.floor = fl; m.flick = 0.8; m.fin = 0.05; m.fout = 0.2;
    }
    for (let i = 0, n = K.n(10 * dens, 3); i < n; i++) { // the body of the falling sheet, and the breath of powder after
      const p = at(rnd.s(0.45), rnd.s(0.4)), m = K.puff(p[0], p[1], p[2], clamp(w * 0.3, 0.25, 1.2), rnd.range(0.9, 1.6), cc, 0.07, 1.8); m.shape = S.MIST;
      vel(m, dir[0] * 0.4, -1.6, dir[2] * 0.4); m.drag = 1.2; m.grav = 2.5; m.t = -0.1 - rnd() * 0.4; m.frame = 6 + (i & 1); m.aspect = 0.7; m.rot = 0; m.spin = 0;
    }
    const tl = 0.3 + fallT(bottom0);
    fx.after(tl, () => {
      for (let i = 0, n = K.n(12 * dens, 3); i < n; i++) {
        const u = rnd.s(0.5), x = C[0] + U[0] * u * w, z = C[2] + U[2] * u * w;
        const m = K.puff(x, fl + 0.06, z, 0.25, rnd.range(0.8, 1.5), cc, 0.1, 2.5); m.shape = S.MIST; vel(m, rnd.s(0.5), 0.25, rnd.s(0.5)); m.t = -rnd() * 0.5; m.frame = 6 + (i & 1);
        const g = K.glint(x + rnd.s(0.15), fl + 0.02, z + rnd.s(0.15), 0.05, rnd.range(0.5, 2.5), cc, 1.5); g.t = -rnd() * 1.5;
      }
    });
    K.wave(D.RIPPLE, C, Math.max(w, h) * 0.7, 0.7, { c: cc, k: 0.3, bend: 0.04 });
  };

  fx.debrisHit = (b, v) => {
    fx.onImpact?.(b.kind, [b.x, b.y, b.z], v, b.rad);
    if (v < 3 || level === 0) return;
    const y = b.y - b.hy * 0.5;
    if (b.kind === 'glass') { if (rnd() < 0.5) K.glint(b.x, y + 0.02, b.z, 0.06, 0.25); }
    else if (b.kind === 'metal') { if (v > 5) for (let i = 0; i < 4; i++) { const p = K.spark(b.x, y, b.z, rnd.s(3), rnd.range(1, 3), rnd.s(3), 0.3); p.floor = y; p.bounce = 0.3; } }
    else if (b.rad > 0.06) {
      const c = MATTER[b.kind]?.dust || DUST;
      if (b.rad > 0.25 && v > 6) { // a heavy fall throws dust out along the floor
        K.dustRing(b.x, y, b.z, b.rad, 6, { c, size: clamp(b.rad * 2.5, 0.6, 4), speed: 2 + b.rad * 5, a: 0.35, life: 2.2 });
        for (let i = 0, n = K.n(6, 2); i < n; i++) { const q = K.chip(b.x, y + 0.1, b.z, b.rad * rnd.range(0.1, 0.25), 1.2); vel(q, rnd.s(3), rnd.range(2, 4.5), rnd.s(3)); q.floor = y; }
      } else { const p = K.puff(b.x, y + 0.05, b.z, clamp(b.rad * 3, 0.2, 3), rnd.range(0.8, 1.4), c, 0.25, 2.2); vel(p, rnd.s(0.5), 0.4, rnd.s(0.5)); }
    }
  };
  fx.debrisTrail = b => {
    if (b.vy > -4 && Math.abs(b.vx) + Math.abs(b.vz) < 5) return;
    const q = K.puff(b.x, b.y, b.z, clamp(b.rad * 2.2, 0.3, 3), rnd.range(0.7, 1.3), MATTER[b.kind].dust, 0.22, 2.2);
    vel(q, b.vx * 0.2, b.vy * 0.15, b.vz * 0.2); q.frame = 3 + rnd.int(5); q.erode = 0.2; q.fin = 0.15;
  };
  // Dust and chips around loose debris the game throws.
  fx.debrisFx = (p, kind, size, count, spread) => {
    if (!count) return;
    const M = MATTER[kind], fl = fx.groundAt(p[0], p[2], p[1] + 0.1), k = clamp(size / 0.2, 0.5, 6);
    if (kind === 'glass') { glassBits(fx, p, [0, 0.3, 0], clamp(spread, 0.4, 1.5), fl, 16); return; }
    if (kind === 'metal') { for (let i = 0, n = K.n(10, 3); i < n; i++) { const q = K.spark(p[0], p[1], p[2], rnd.s(4), rnd.range(0, 4), rnd.s(4), rnd.range(0.3, 0.7)); q.floor = fl; q.bounce = 0.3; } return; }
    const share = fx.spend(0.8);
    // far from the eye, as in the fight above the roofs, small pieces need a larger mark
    const far = clamp(Math.hypot(p[0] - fx.camPos[0], p[1] - fx.camPos[1], p[2] - fx.camPos[2]) / 12, 1, 3);
    for (let i = 0, n = K.n(clamp(count * 0.4, 3, 10) * share, 2); i < n; i++) {
      const b = rnd.ball(), q = K.puff(p[0] + b[0] * spread * 0.4, p[1] + b[1] * spread * 0.3, p[2] + b[2] * spread * 0.4, 0.5 * Math.max(k, far) * rnd.range(0.7, 1.3), rnd.range(1.2, 2.4), M.dust, kind === 'wood' ? 0.2 : 0.3, 2.4);
      vel(q, b[0] * 1.2 * k * far, b[1] * 0.6 * far + 0.3, b[2] * 1.2 * k * far); q.frame = 2 + rnd.int(6); q.erode = 0.12;
    }
    for (let i = 0, n = K.n(16 * share, 3); i < n; i++) { const b = rnd.ball(), q = K.chip(p[0], p[1], p[2], rnd.range(0.015, 0.04) * Math.max(k, far * 1.5), rnd.range(1, 2) * Math.sqrt(k)); vel(q, b[0] * 3 * Math.sqrt(k) * far, b[1] * 2 * far + 1.5, b[2] * 3 * Math.sqrt(k) * far); q.floor = fl; }
  };
  fx.shatterFx = (ctx, size, maxDim, n) => {
    const { kind, P: p, C, dir, speed } = ctx, s = clamp(maxDim * 0.7, 0.25, 5), M = MATTER[kind];
    const fl = fx.groundAt(C[0], C[2], C[1]);
    if (ctx.spill) fx.splashAt(C[0], C[1] - 0.1, C[2], clamp(maxDim * 2, 0.4, 2.5), dir);
    if (ctx.paper) {
      for (let i = 0, k = K.n(24, 6); i < k; i++) {
        const o = [0, 1, 2].map(a => C[a] + rnd.s(maxDim * 0.4) * (1 - Math.abs(n[a]) * 0.9)), q = P.spawn(S.FLAKE, o[0], o[1], o[2], rnd.range(2, 3.5), rnd.range(0.06, 0.16));
        tint(q, [0.75, 0.75, 0.72]); vel(q, dir[0] * 1.5 + rnd.s(1), rnd.s(1) + 0.5, dir[2] * 1.5 + rnd.s(1)); q.grav = 2.5; q.drag = 2.5; q.turb = 3; q.spin = rnd.s(5); q.floor = fl + 0.01; q.bounce = 0; q.fin = 0; q.fout = 0.2;
      }
      return;
    }
    if (kind === 'glass') { glassBits(fx, p, dir, clamp(s, 0.3, 2.5), fl, 40 * clamp(s, 0.5, 3)); for (let i = 1; i < 4 * s; i++) glassBits(fx, [C[0] + rnd.s(maxDim * 0.35) * (1 - Math.abs(n[0])), C[1] + rnd.s(maxDim * 0.3) * (1 - Math.abs(n[1])), C[2] + rnd.s(maxDim * 0.35) * (1 - Math.abs(n[2]))], dir, 0.5, fl, 10); return; }
    if (kind === 'metal') { for (let i = 0, k = K.n(24, 6); i < k; i++) { const d = K.cone(dir, 1.2), v = rnd.range(2, 8); const q = K.spark(p[0], p[1], p[2], d[0] * v, d[1] * v, d[2] * v, rnd.range(0.3, 0.9)); q.floor = fl; q.bounce = 0.3; } fx.light(p, PALETTE.spark, 15, 0.2, 6); }
    const amt = (kind === 'metal' ? 0.3 : kind === 'wood' ? 0.5 : 1) * fx.spend(1);
    for (let i = 0, k = K.n(14 * amt * clamp(s, 0.6, 3), 3); i < k; i++) {
      const o = [0, 1, 2].map(a => C[a] + rnd.s(maxDim * 0.4) * (1 - Math.abs(n[a]) * 0.9)), d = K.cone(dir, 1), v = rnd.range(0.3, 1) * Math.min(4, speed * 0.5 + 0.5);
      const q = K.puff(o[0], o[1], o[2], clamp(s * 0.5, 0.2, 2.5) * rnd.range(0.7, 1.3), rnd.range(1.5, 3.2), M.dust, 0.3 * amt + 0.05, 2.4);
      vel(q, d[0] * v, d[1] * v + 0.3, d[2] * v); q.drag = 2; q.t = -rnd() * 0.25; q.wind = 0.3; q.frame = 2 + rnd.int(6); q.erode = 0.12;
    }
    for (let i = 0, k = K.n(40 * amt, 6); i < k; i++) {
      const d = K.cone(dir, 1), v = rnd.range(1, 5) * clamp(speed / 5, 0.3, 2);
      const q = K.chip(p[0] + rnd.s(0.2 * s), p[1] + rnd.s(0.2 * s), p[2] + rnd.s(0.2 * s), rnd.range(0.012, 0.04) * clamp(s, 0.6, 2), rnd.range(1, 2), M.dust.map(c => c * 0.6));
      vel(q, d[0] * v, d[1] * v + 1, d[2] * v); q.floor = fl;
    }
    if (kind === 'brick' || kind === 'stone') fx.debris.spawn({ pos: p, count: 8, kind, size: clamp(size * 0.25, 0.05, 0.16), vel: dir.map(v => v * speed * 0.8), spread: 0.4 * s });
    fx.trauma(C, clamp(0.1 * s * (speed / 5), 0, 0.6));
  };

  fx.waters = new Waters(fx);
  fx.debris = new Debris(fx); root.add(fx.debris.group);
  fx.emitters = new Emitters(fx);
  fx.beams = new Beams(fx);
  fx.auras = new Auras(fx);
  fx.aliens = new Aliens(fx);
  fx.weather = new Weather(fx);
  fx.scene = new Scene(fx);
  fx.actorAt = (p, r) => fx.scene.actorAt(p, r);
  let missiles = null;
  fx.scene.loaders.push(async info => {
    if (info.beats.has('duel')) { if (level > 0) await Promise.resolve(R.preload?.(['concrete'])).catch(() => {}); await (missiles ||= new Missiles(fx)).warm(); }
  });

  const _f = new THREE.Vector3(), _c = new THREE.Vector3();
  function see(cam) {
    if (!cam) return;
    cam.updateMatrixWorld();
    cam.getWorldPosition(_c); cam.getWorldDirection(_f);
    fx.camPos[0] = _c.x; fx.camPos[1] = _c.y; fx.camPos[2] = _c.z; fx.camDir[0] = _f.x; fx.camDir[1] = _f.y; fx.camDir[2] = _f.z;
    Rb.cam = fx.camPos; fx.tanFov = 1 / (cam.projectionMatrix.elements[5] || 2); fx.cam = cam; env.grab.camera = cam;
  }
  see(R.camera);
  if (R.camera) env.update(0, R.camera);

  const impulse = { trauma: 0, shake: 0, x: 0, y: 0, roll: 0 };

  function update(dt, camera) {
    dt = clamp(num(dt, 0), 0, T.maxStepS);
    const cam = camera || R.camera;
    see(cam);
    if (!root.parent) R.scene.add(root);
    fx.time += dt; fx.frames++;
    fx.load = Math.max(0, fx.load - dt * 6) * Math.exp(-dt * 1.5);
    env.u.fxTime.value = fx.time;
    if (env.fresh) env.update(0, cam);
    if (fx.timers.length) {
      const due = []; fx.timers = fx.timers.filter(t => ((t.t -= dt) <= 0 ? (due.push(t), false) : true));
      for (const t of due) t.fn();
    }
    for (let i = fx.blasts.length - 1; i >= 0; i--) { const b = fx.blasts[i]; b.t += dt; const k = b.t / b.dur; if (k >= 1) { fx.blasts.splice(i, 1); continue; } b.r = b.R * (1 - (1 - k) ** 2.5); P.blasts.push(b); }
    fx.scene?.update(dt);
    fx.waters.update(dt);
    fx.weather.update(dt);
    fx.emitters.update(dt);
    missiles?.update(dt);
    fx.beams.update(dt);
    fx.auras.update(dt);
    fx.aliens.update(dt);
    fx.debris.update(dt);
    lamps.update(dt);
    env.update(dt, cam);
    P.update(dt); P.blasts.length = 0;
    Dz.update(dt); Rb.update(dt); fx.F.update(dt);
    Dz.u.fxBend.value = env.u.fxBendK.value = T.on.distortion ? fx.motionK() : 0;
    const nd = Dz.draw() + fx.F.draw() + (fx.wantsGrab ? 1 : 0); fx.wantsGrab = false;
    if (!T.on.distortion && !T.on.shimmer) Dz.mesh.visible = false;
    P.draw(cam); Rb.draw();
    const early = level >= 1 && fx.waters.refracts;
    const late = level >= 1 && ((nd > 0 && T.on.distortion) || fx.beams.count > 0 || (level >= 2 && T.on.softParticles && (P.mesh.visible || fx.weather.active)) || fx.emitters.list.some(e => e.custom?.needsDepth));
    env.grab.request(early, late);

    fx.traumaV = Math.max(0, fx.traumaV - T.traumaDecayPerS * dt);
    const s = fx.traumaV * fx.traumaV * setting('shake');
    impulse.trauma = fx.traumaV; impulse.shake = s;
    impulse.x = wob(fx.time * 38, 1) * s * 0.12; impulse.y = wob(fx.time * 41, 2) * s * 0.12; impulse.roll = wob(fx.time * 33, 3) * s * 0.03;
    if (dt > 0) fx.fresh = false;
  }

  function clear() {
    fx.timers.length = 0; fx.blasts.length = 0; fx.flashLog.length = 0; fx.load = 0; fx.lastCurtain = null; fx.lastShot = null;
    fx.emitters.clear(); fx.beams.clear(); fx.auras.clear(); fx.aliens.clear(); fx.waters.clear(); fx.weather.clear(); fx.debris.clear();
    missiles?.clear(); fx.F.clear(); fx.scene?.clear(); fx.ctx = null; fx.W.ground = groundOf(null, null);
    P.clear(); Dz.clear(); Rb.clear(); lamps.clear();
    fx.decals.forEach(dropDecal); fx.decals.length = 0;
    fx.debris.world.boxes.length = 0; fx.debris.world.collide = null;
    fx.traumaV = 0; Object.assign(impulse, { trauma: 0, shake: 0, x: 0, y: 0, roll: 0 });
    env.fresh = true; env.override = null; env.look = null; fx.fresh = true;
    fx.wind[0] = T.windX; fx.wind[1] = 0; fx.wind[2] = T.windZ;
    if (R.capture) { rnd.seed(SEED); fx.time = 0; fx.frames = 0; }
  }

  const api = {
    root, tuning: T, names: NAMES, impulse,

    async preload(names) {
      const list = names ? [].concat(names) : [...NAMES.bursts, ...NAMES.water, 'beam', 'aura', 'rain'];
      const has = re => list.some(n => re.test(n));
      const jobs = [];
      const kinds = new Set();
      for (const n of list) { if (MATTER[n]) kinds.add(n); }
      if (has(/^(debris|rubble|crumble|shatter)$/)) { kinds.add('stone'); kinds.add('brick'); }
      if (has(/splinter/)) kinds.add('wood');
      if (has(/glass/)) kinds.add('glass');
      const ids = [...kinds].filter(k => k !== 'glass').map(k => MATTER[k].mat);
      if (ids.length && R.preload) jobs.push(Promise.resolve(R.preload(ids)).catch(() => {}));
      await Promise.all(jobs);
      for (const k of kinds) fx.debris.kind(k);
      // compile the programs now rather than on the first shot
      if (R.renderer?.compile && R.camera && level > 0) {
        const warm = new THREE.Group(), tmp = [];
        const show = [P.mesh, Dz.mesh, Rb.mesh, ...fx.F.group.children]; const was = show.map(m => m.visible); show.forEach(m => (m.visible = true));
        try {
          if (has(/beam|clash|tune/)) tmp.push(api.beam({ from: [0, -900, 0], to: [0, -900, 1] }));
          if (has(/aura|tunable|held|shield/)) tmp.push(api.aura(null, { pos: [0, -900, 0], kind: 'shield' }));
          if (has(/alien/)) { const A = fx.aliens.take(); fx.aliens.list.pop(); A.mesh.position.set(0, -900, 0); warm.add(A.mesh); fx.aliens.free.push(A); }
          for (const k of NAMES.weather) if (list.includes(k) && !(k === 'rain' && !names)) warm.add(fx.weather.layer(k).mesh);
          const ws = NAMES.water.filter(k => list.includes(k) && names).map(k => api.water({ kind: k, pos: [0, -900, 0], size: [2, 2], parent: warm }));
          R.scene.add(warm);
          if (R.renderer.compileAsync) await R.renderer.compileAsync(root, R.camera, R.scene).then(() => R.renderer.compileAsync(warm, R.camera, R.scene));
          else { R.renderer.compile(root, R.camera, R.scene); R.renderer.compile(warm, R.camera, R.scene); }
          ws.forEach(w => w.remove());
        } catch (e) { console.warn('fx: preload', e?.message || e); }
        for (const h of tmp) h.remove();
        fx.beams.update(0); fx.auras.update(0);
        for (const c of [...warm.children]) { c.removeFromParent(); }
        for (const k in fx.weather.layers) if (fx.weather.layers[k].to > 0 || fx.weather.layers[k].k > 0) root.add(fx.weather.layers[k].mesh);
        warm.removeFromParent(); show.forEach((m, i) => (m.visible = was[i]));
      }
      return api;
    },

    // Called by the stage before a set is built, and again once it stands.
    load: info => fx.scene.load(info),
    attach: ctx => fx.scene.attach(ctx),
    // Stand-ins for the marks of play in view/marks.js.
    goalMark: () => goalMark(fx),
    missiles: () => (missiles ||= new Missiles(fx)),

    // Returns false for a name it does not know.
    burst(name, o = {}) {
      const fn = BURSTS[name] || BURSTS[ALIASES[name]];
      if (!fn) { fx.unknown('effect', name); return false; }
      o = o || {};
      if (isVec(o) && !o.pos) o = { pos: o };
      const p = vec(o.pos ?? o.position ?? o.at, [0, 0, 0], [0, 0, 0]);
      const hasDir = isVec(o.dir), hasN = isVec(o.normal);
      const n = hasN ? dirOf(o.normal) : [0, 1, 0], d = hasDir ? dirOf(o.dir) : n.slice();
      const s = clamp(num(o.scale, 1) || 1, 0.05, 50), key = BURSTS[name] ? name : ALIASES[name];
      let buried = null;
      if (!hasN && o.exact !== true && fx.groundFn && !ANCHORED.has(key)) {
        buried = fx.unbury(p, fx.camPos);
        if (buried) { p[0] = buried.p[0]; p[2] = buried.p[2]; }
      }
      let floor = fx.groundAt(p[0], p[2], p[1] + 0.05);
      if (floor > p[1] + 0.5) floor = p[1];
      const w = fx.waterAt(p[0], p[2]);
      let wet = false;
      // over water, or over the stand-in floor some sets lay just across it
      if (w && w.y > floor - 0.6 && w.y < p[1] + 8) { floor = w.y; wet = true; if (p[1] < w.y - 0.5 && !ANCHORED.has(key)) p[1] = w.y + 0.3 * Math.min(s, 3); }
      const e = { p, d, n, hasDir, hasN, s, c: col(o.color), to: isVec(o.to) || o.to?.isObject3D ? vec(o.to) : null, floor, o, wet, buried, name: key };
      const run = () => { K.share = MATTERY.has(key) ? fx.spend(hasN ? 0.7 : 1) : 1; try { fn(fx, e); } finally { K.share = 1; } };
      if (o.delay > 0) fx.after(o.delay, run); else run();
      return true;
    },
    emit: (name, o) => fx.emitters.add(name, o || {}),
    beam: o => (o ? fx.beams.add(o) : NONE),
    aura: (obj, o) => fx.auras.add(obj, o || {}),
    debris: o => fx.debris.spawn(o || {}, true),
    shatter: (obj, o) => fx.debris.shatter(obj, o || {}),
    water: o => fx.waters.add(o || {}),
    weather: (kind, k, o) => fx.weather.set(kind ?? null, k ?? 1, o || {}),
    setGround(fn) {
      fx.groundFn = typeof fn === 'function' ? fn : typeof fn === 'number' ? () => fn : fn?.floorAt ? (x, z, y) => fn.floorAt(x, z, y).y : null;
      if (fn?.floor && fn.collide && fn.solids) { fx.groundFn = (x, z, y) => fn.floor(x, z, y); api.setColliders(fn); }
      else if (fn?.floorAt && fn.collide) api.setColliders(fn);
      fx.waters.rebed();
    },
    // Extra: static boxes [x0,y0,z0,x1,y1,z1], a list of them, or a City whose walls stop debris.
    setColliders(c) {
      const W = fx.debris.world; W.boxes = []; W.collide = null;
      if (!c) return;
      if (c.collide && (c.list || c.solids)) { // a City, or the game's collision World
        const q = [0, 0, 0];
        W.collide = b => {
          if (b.rad < 0.02) return;
          q[0] = b.x; q[1] = b.y - b.rad * 0.5; q[2] = b.z;
          if (!c.collide(q, b.rad, b.rad, 0.3)) { b.free = true; return; }
          if (!b.free) return; // born inside: let it out
          if (Math.abs(q[0] - b.x) > 1e-6) b.vx *= -b.bounce; if (Math.abs(q[2] - b.z) > 1e-6) b.vz *= -b.bounce; b.x = q[0]; b.z = q[2];
        };
      } else if (typeof c === 'function') W.collide = c;
      else W.boxes = (typeof c[0] === 'number' ? [c] : c).map(b => (b.isBox3 ? [...b.min.toArray(), ...b.max.toArray()] : b));
    },
    // Extra: shove loose debris and smoke outward from a point.
    push(pos, radius = 5, speed = 6) { const p = vec(pos, [0, 0, 0], [0, 0, 0]); fx.debris.world.push(p[0], p[1], p[2], radius, speed); fx.blast(p, radius, 0.5, speed * 4); },
    // Extra: tell the effects about the light when guessing is not good enough.
    setEnv(o) {
      if (!o) { env.override = null; env.look = null; env.fresh = true; return; }
      if (o.look !== undefined) env.look = o.look;
      if (o.wind) { const w = o.wind.length === 2 ? [o.wind[0], 0, o.wind[1]] : o.wind; fx.wind[0] = w[0]; fx.wind[1] = w[1]; fx.wind[2] = w[2]; }
      env.override = { ...env.override, ...o, ambient: col(o.ambient) || env.override?.ambient, sun: col(o.sun) || env.override?.sun };
      if (o.instant !== false) { env.fresh = true; if (fx.cam) env.update(0, fx.cam); }
    },
    set onImpact(f) { fx.onImpact = f; }, get onImpact() { return fx.onImpact; },
    waterAt(x, z) { const w = fx.waterAt(x, z); return w ? w.y : null; },
    stats: () => ({ particles: P.count, maxParticles: P.max, debris: fx.debris.world.count, awake: fx.debris.world.awake, maxDebris: fx.debris.world.max, emitters: fx.emitters.list.length,
      beams: fx.beams.count, auras: fx.auras.list.length, waters: fx.waters.list.length, distortions: Dz.live.length, grab: { color: env.grab.okColor, depth: env.grab.okDepth, hdr: env.grab.hdr } }),
    update, clear,
    dispose() {
      clear();
      for (const s of [fx.debris, fx.F, fx.beams, fx.auras, fx.aliens, fx.weather, lamps, P, Dz, Rb]) s.dispose();
      missiles?.dispose(); fx.surf.dispose(); env.dispose(); tex.dispose(); root.removeFromParent();
    },
  };
  api._fx = fx;
  return api;
}
