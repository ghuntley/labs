// The effects engine: pooled particles, timed sequences, lights and screen response.
// Recipes live in bursts.js and emitters.js.
import * as THREE from '../gfx/three.js';
import { U, noiseTexture } from '../gfx/materials.js';
import { tex } from '../app/assets.js';
import { Batch, shared, veilReset, G, S, O } from './sprites.js';
import { Ribbons, RB, jag } from './ribbons.js';
import { Debris, Scars } from './debris.js';
import { Volumes } from './volumes.js';
import { Warp } from './warp.js';
import { weather } from './weather.js';
import { iconAtlas } from './icons.js';
import { FXT, FXON, rand, rr, rs } from './tuning.js';

const C = new THREE.Color(), C2 = new THREE.Color(), V3 = () => new THREE.Vector3();
export const col = (c, out = new THREE.Color()) => (c?.isColor ? out.copy(c) : Array.isArray(c) ? out.setRGB(c[0], c[1], c[2]) : out.set(c ?? 0xffffff));

// a list of colours rather than one [r, g, b]
const isList = c => Array.isArray(c) && (c.length !== 3 || c.some(v => v > 8));

// fade curves over life u in 0..1
const FADE = {
  out: u => 1 - u * u,
  lin: u => 1 - u,
  hold: u => (u < 0.7 ? 1 : (1 - u) / 0.3),
  bell: u => Math.sin(u * Math.PI),
  pop: u => (u > 0.8 ? (1 - u) * 5 : 1),
  fast: u => (1 - u) ** 3,
  none: () => 1,
};

function blank() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 0.1, s1: 0.1, r: 1, g: 1, b: 1, R1: 1, G1: 1, B1: 1, a: 1, drag: 0, grav: 0, rot: 0, spin: 0, shape: 0, asp: 1, seed: 0, mode: 0,
    b0: 0, b1: 0, b2: 0, b3: 0, e0: 0, e1: 0, fin: 0, fade: FADE.out, ease: 0, floor: -Infinity, bounce: 0, stick: 0, stretch: 0, ax: 0, ay: 1, az: 0, turb: 0, flut: 0, tw: 0, pop: 0, onHit: null, wind: 0, d: 0, kill: 0, att: null, ox: 0, oy: 0, oz: 0 };
}

export class FX {
  constructor(R, V) {
    this.R = R; this.V = V; this.k = R.q.fx ?? 1;
    this.root = new THREE.Group(); this.root.name = 'fx'; this.root.userData.reactiveRoot = true; R.scene.add(this.root);
    this.U = shared(noiseTexture());
    this.time = 0; this.parts = { glow: [], soft: [], icon: [] }; this.free = [];
    this.seqs = []; this.temp = []; this.emitters = []; this.decals = new Map();
    this.env = { space: false, indoor: false, day: 0, sunlit: 0, ground: null, wind: new THREE.Vector3(0.6, 0, 0.3), room: null };
    this.screen = { flash: 0, aberr: 0, bloom: 0, shocks: [], tint: new THREE.Color(1, 1, 1), tintK: 0, wash: new THREE.Color(0, 0, 0), lines: 0, murk: new THREE.Color(), murkK: 0 };
    this.cam = V3(); this.camR = V3(); this.camU = V3(); this.camF = V3();
    this.jbuf = new Float32Array(3 * 257); this.jbuf2 = new Float32Array(3 * 65);
    this.build();
  }
  build() {
    const q = Math.max(0.35, Math.min(1.3, this.k)), n = v => Math.round(v * q);
    this.glow = new Batch('glow', n(FXT.glowMax), this.U, 20); this.soft = new Batch('soft', n(FXT.softMax), this.U, 10); this.icon = new Batch('icon', n(FXT.iconMax), this.U, 30);
    this.rib = new Ribbons(n(FXT.ribbonMax), this.U);
    this.debris = new Debris(n(FXT.debrisMax)); this.scars = new Scars(n(FXT.scarMax), this.U);
    this.vol = new Volumes(this.U, FXT.volumeMax); this.warp = new Warp(this.U, n(900));
    this.veil ||= veilReset();
    this.root.add(this.veil, this.scars.mesh, this.debris.group, this.warp.group, this.soft.mesh, this.vol.group, this.glow.mesh, this.rib.mesh, this.icon.mesh);
    this.cap = { glow: this.glow.max - Math.round(this.glow.max * 0.25), soft: this.soft.max - 100, icon: this.icon.max - 150 };
    // legacy handles
    this.add = { p: this.parts.glow, mesh: this.glow.mesh, add: o => this.emit(o.x, o.y, o.z, o) }; this.soft.p = this.parts.soft; this.soft.add = o => this.emit(o.x, o.y, o.z, { ...o, soft: true });
    this.beamGeo ||= new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  }
  async load() {
    if (!this.U.tIcon.value && typeof document !== 'undefined') this.U.tIcon.value = iconAtlas(this.R.q.detail ? 128 : 96);
    if (!this.U.tSmoke.value) {
      try { const [t, n] = await Promise.all([tex('fx/smoke.webp', { srgb: false, repeat: false }), tex('fx/noise.webp', { srgb: false })]); this.U.tSmoke.value = t; this.U.tNoise.value = n; this.U.uHasSmoke.value = 1; } catch (e) { console.warn(e.message); }
    }
  }
  setQuality() {
    const k = this.R.q.fx ?? 1; if (k === this.k) return;
    const w = this.weatherKind; this.clear();
    for (const b of [this.glow, this.soft, this.icon, this.rib, this.debris, this.scars, this.vol, this.warp]) b.dispose();
    this.k = k; this.build(); if (w) this.setWeather(w);
  }
  clear() {
    for (const l of Object.values(this.parts)) { for (const p of l) { p.onHit = p.att = null; this.free.push(p); } l.length = 0; }
    this.clearing = true; for (const s of this.seqs) if (s.fn) s.end?.(); this.seqs = []; this.clearing = false;
    for (const t of this.temp) this.drop(t); this.temp = []; this.emitters = [];
    for (const d of this.decals.values()) this.dropDecal(d); this.decals.clear();
    this.R.clearFlashes?.();
    this.debris.clear(); this.scars.clear(); this.vol.clear(); this.warp.clear(); this.setWeather(null);
    Object.assign(this.screen, { flash: 0, aberr: 0, bloom: 0, shocks: [], tintK: 0, lines: 0, murkK: 0 }); this.screen.wash.setRGB(0, 0, 0);
    this.applyScreen(true);
    for (const b of [this.glow, this.soft, this.icon, this.rib]) { b.n = 0; if (b.ni !== undefined) b.ni = 0; b.flush(); }
  }
  drop(t) { this.root.remove(t.o); t.o.material.dispose(); if (t.own) t.o.geometry.dispose(); }

  // ------------------------------------------------------------ surroundings
  get flashK() { return this.V?.opts?.flash ?? 1; }
  get motionK() { return this.V?.opts?.motion ?? 1; }
  n(c) { const v = c * this.k; return Math.floor(v) + (rand() < v % 1 ? 1 : 0); }
  floorAt(x, y, z) { return this.env.ground ? this.env.ground(x, z, y) : -Infinity; }

  // Light falling on smoke and paper, read from the renderer each frame.
  sense() {
    const R = this.R, cam = R.cam, e = cam.matrixWorld.elements, u = this.U;
    this.cam.setFromMatrixPosition(cam.matrixWorld); this.camR.set(e[0], e[1], e[2]); this.camU.set(e[4], e[5], e[6]); this.camF.set(-e[8], -e[9], -e[10]);
    const px = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, R.h || 720); u.uPx.value = px; this.rib.px = px; this.rib.cam.copy(this.cam);
    const exp = R.post?.grade?.uExp?.value || 1, env = this.env;
    const sun = R.sun.intensity;
    C.copy(R.sun.color).multiplyScalar(sun * 0.32);
    C2.copy(R.hemi.color).multiplyScalar(R.hemi.intensity * 0.45);
    const vac = env.vacuum ?? env.space, amb = (R.scene.environmentIntensity || 1) * (env.indoor ? 0.22 : vac ? 0.14 : 0.3 * Math.min(1.5, (R.env?.L ? (R.env.L.zen.g + R.env.L.hor.g) : 0.5)));
    if (env.indoor) { const h = R.hemi.color, m = Math.max(h.r, h.g, h.b, 0.01); C2.r += amb * (0.5 + 0.5 * h.r / m); C2.g += amb * (0.5 + 0.5 * h.g / m); C2.b += amb * (0.5 + 0.5 * h.b / m); }
    else if (!vac && R.env?.L) { const z = R.env.L.zen, m = Math.max(z.g, 0.01); C2.r += amb * Math.min(1.5, z.r / m); C2.g += amb; C2.b += amb * Math.min(1.5, z.b / m); }
    else { C2.r += amb; C2.g += amb; C2.b += amb * 1.05; }
    if (env.indoor) { C2.multiplyScalar(1.3); C.multiplyScalar(0.8); }
    // never pitch black, so smoke still reads at night
    const floor = 0.05 / exp; C2.r = Math.max(C2.r, floor); C2.g = Math.max(C2.g, floor); C2.b = Math.max(C2.b, floor * 1.2);
    C2.add(this.screen.wash);
    u.uAmb.value.copy(C2); u.uKey.value.copy(C);
    u.uKeyV.value.copy(R.sunDir).transformDirection(cam.matrixWorldInverse);
    // how bright the backdrop is: energy effects cover more of it and burn hotter in daylight
    const bright = vac ? 0 : Math.min(1, Math.max(0, ((C.g + C2.g) * exp - 0.4) / 0.8));
    env.day = bright; env.sunlit = env.indoor ? bright * 0.25 : bright; u.uDay.value = env.sunlit;
    u.uCover.value = bright * 0.4; u.uGain.value = (1 + bright * 0.25) / Math.max(0.75, Math.min(1.5, exp));
    this.icon.u.uGain.value = 1.15 / Math.max(0.6, exp);
    u.uTime.value = this.time;
  }

  // ------------------------------------------------------------ particles
  // Spawn into batch `kind`. o carries any field of a particle plus color, color1, i (intensity), i1.
  spawn(kind, shape, x, y, z, o) {
    const L = this.parts[kind]; if (L.length >= this.cap[kind]) return null;
    const p = this.free.pop() || blank();
    p.x = x; p.y = y; p.z = z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.t = -(o.delay || 0) + (o.age || 0); p.life = Math.max(0.01, o.life ?? 1); p.s0 = o.s0 ?? 0.1; p.s1 = o.s1 ?? p.s0;
    col(o.color, C); const I = o.i ?? 1; p.r = C.r * I; p.g = C.g * I; p.b = C.b * I;
    if (o.color1 !== undefined || o.i1 !== undefined) { if (o.color1 !== undefined) col(o.color1, C); const J = o.i1 ?? I; p.R1 = C.r * J; p.G1 = C.g * J; p.B1 = C.b * J; } else { p.R1 = p.r; p.G1 = p.g; p.B1 = p.b; }
    p.a = o.a ?? 1; p.drag = o.drag || 0; p.grav = o.grav || 0; p.rot = o.rot ?? rand() * 6.283; p.spin = o.spin || 0;
    p.shape = shape; p.asp = o.asp || 1; p.seed = o.seed ?? rand(); p.mode = o.mode || 0;
    p.b0 = o.b0 || 0; p.b1 = o.b1 || 0; p.b2 = o.b2 || 0; p.b3 = o.b3 || 0; p.e0 = o.e0 ?? p.b0; p.e1 = o.e1 ?? p.b1;
    p.fin = o.fin || 0; p.fade = FADE[o.fade] || FADE.out; p.ease = o.ease || 0;
    p.floor = o.floor ?? -Infinity; p.bounce = o.bounce || 0; p.stick = o.stick || 0; p.stretch = o.stretch || 0;
    if (p.stretch) p.mode = O.stretch;
    p.ax = o.ax || 0; p.ay = o.ay ?? 1; p.az = o.az || 0;
    p.turb = o.turb || 0; p.flut = o.flut || 0; p.tw = o.tw || 0; p.pop = o.pop || 0; p.onHit = o.onHit || null; p.wind = o.wind || 0; p.kill = 0;
    p.att = o.att || null; if (p.att) { p.ox = x - p.att.x; p.oy = y - p.att.y; p.oz = z - p.att.z; }
    L.push(p); return p;
  }
  G(shape, x, y, z, o) { return this.spawn('glow', shape, x, y, z, o); }
  S(shape, x, y, z, o) { return this.spawn('soft', shape, x, y, z, o); }
  I(shape, x, y, z, o) { return this.spawn('icon', shape, x, y, z, o); }

  step(kind, B, dt) {
    const L = this.parts[kind], cam = this.cam, W = this.env.wind; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life || p.kill) { p.onHit = p.att = null; this.free.push(p); continue; }
      L[n++] = p;
      if (p.t < 0) continue;
      if (p.stick !== 2) {
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vy -= p.grav * dt;
        if (p.turb) { const t = this.time * 1.3 + p.seed * 40; p.vx += Math.sin(t + p.y) * p.turb * dt; p.vy += Math.sin(t * 1.3 + p.z * 1.7) * p.turb * 0.5 * dt; p.vz += Math.cos(t * 0.9 + p.x * 1.3) * p.turb * dt; }
        if (p.wind) { const k = Math.min(1, p.wind * dt); p.vx += (W.x - p.vx) * k; p.vz += (W.z - p.vz) * k; }
        let mx = p.vx * dt, my = p.vy * dt, mz = p.vz * dt;
        if (p.flut) { const ph = p.t * 5 + p.seed * 30; mx += Math.sin(ph) * p.flut * dt; mz += Math.cos(ph * 0.8) * p.flut * dt;
          // tumble, but mostly show a face to the eye
          const F = this.camF; p.ax = -F.x + Math.sin(ph * 1.3) * 1.1; p.ay = -F.y + Math.cos(ph) * 0.9; p.az = -F.z + Math.cos(ph * 1.3 + 1) * 1.1; }
        if (p.att) { p.ox += mx; p.oy += my; p.oz += mz; p.x = p.att.x + p.ox; p.y = p.att.y + p.oy; p.z = p.att.z + p.oz; }
        else { p.x += mx; p.y += my; p.z += mz; }
        p.rot += p.spin * dt;
        if (p.y < p.floor) {
          p.y = p.floor;
          if (p.onHit) { const f = p.onHit; p.onHit = null; if (f(p) === false) { p.kill = 1; continue; } }
          if (p.stick) { p.stick = 2; p.vx = p.vy = p.vz = 0; if (p.mode === O.plane) { p.mode = O.flat; p.y += 0.01 + p.seed * 0.01; } p.life = Math.min(p.life, p.t + 2.5); }
          else if (p.bounce) { p.vy = -p.vy * p.bounce; p.vx *= 0.7; p.vz *= 0.7; p.spin *= 0.5; if (p.vy < 0.3) { p.vy = 0; p.grav = 0; p.vx *= 0.9; p.vz *= 0.9; } }
          else { p.vy = 0; }
        }
      }
      p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
    }
    L.length = n;
    if (kind === 'soft' && n > 1) L.sort((a, b) => b.d - a.d);
    if (kind === 'soft') { this.veilD = this.veilN = 0; }
    for (let i = 0; i < n; i++) {
      const p = L[i]; if (p.t < 0 || p.kill) continue;
      const u = p.t / p.life, g = p.ease ? 1 - (1 - u) ** p.ease : u;
      let s = p.s0 + (p.s1 - p.s0) * g, a = p.a * p.fade(u);
      if (p.fin) a *= Math.min(1, u / p.fin);
      if (p.tw) a *= 0.35 + 0.65 * Math.abs(Math.sin(p.t * p.tw + p.seed * 50));
      if (p.mode === O.face && p.shape === S.toon && kind === 'soft' && u > 0.45) s *= 1 - ((u - 0.45) / 0.55) ** 1.5; // cartoon puffs dwindle away
      if (p.pop) { const k = Math.min(1, p.t / p.pop); s *= k < 1 ? 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 : 1; }
      if (kind === 'soft' && p.mode === O.face && !p.b3) { const d = Math.sqrt(p.d); a *= Math.min(1, Math.max(0, (d - s * 0.3) / (s * 1.2 + 0.2))); }
      if (a <= 0.002) continue;
      if (kind !== 'glow') { this.veilD += Math.sqrt(p.d) * a; this.veilN += a; }
      const r = p.r + (p.R1 - p.r) * u, gg = p.g + (p.G1 - p.g) * u, b = p.b + (p.B1 - p.b) * u;
      if (p.mode === O.stretch) B.push(p.x, p.y, p.z, s, r, gg, b, a, p.shape, p.rot, p.asp, p.seed, 1, p.vx * p.stretch, p.vy * p.stretch, p.vz * p.stretch, p.b0 + (p.e0 - p.b0) * u, p.b1 + (p.e1 - p.b1) * u, p.b2, p.b3);
      else B.push(p.x, p.y, p.z, s, r, gg, b, a, p.shape, p.rot, p.asp, p.seed, p.mode, p.ax, p.ay, p.az, p.b0 + (p.e0 - p.b0) * u, p.b1 + (p.e1 - p.b1) * u, p.b2, p.b3);
    }
  }

  // ------------------------------------------------------------ one-frame drawing
  dot(shape, x, y, z, s, c, i = 1, a = 1, rot = 0, asp = 1, b0 = 0, b1 = 0, b2 = 0, push = 0) { this.glow.push(x, y, z, s, c.r * i, c.g * i, c.b * i, a, shape, rot, asp, 0.5, 0, 0, 0, 0, b0, b1, b2, push); }
  flat(shape, x, y, z, s, c, i = 1, a = 1, b0 = 0.1, b1 = 0, rot = 0) { this.glow.push(x, y, z, s, c.r * i, c.g * i, c.b * i, a, shape, rot, 1, 0.5, O.flat, 0, 0, 0, b0, b1, 0, 0); }
  streak(shape, x, y, z, s, vx, vy, vz, c, i = 1, a = 1) { this.glow.push(x, y, z, s, c.r * i, c.g * i, c.b * i, a, shape, 0, 1, 0.5, O.stretch, vx, vy, vz, 0, 0, 0, 0); }
  ico(shape, x, y, z, s, a = 1, rot = 0, c, asp = 1) { this.icon.push(x, y, z, s, c ? c.r : 1, c ? c.g : 1, c ? c.b : 1, a, shape, rot, asp, 0, 0, 0, 0, 0, 0, 0, Math.max(0.45, s * 2.5), s); }

  // ------------------------------------------------------------ sequences
  // fn(u, t, dt) runs every frame for `dur` seconds; return false to end early.
  seq(dur, fn, end, delay = 0) { const s = { t: -delay, dur, fn, end, sp: this.env.space }; this.seqs.push(s); return s; }
  after(delay, fn) { if (delay <= 0) return fn(); this.seqs.push({ t: -delay, dur: 0, fn: null, end: fn, sp: this.env.space }); }

  // ------------------------------------------------------------ light and screen
  light(p, color, i, range, life) { if (!FXON.lights || !(i > 0)) return; if (Array.isArray(color)) color = col(color); const k = 0.3 + 0.7 * this.flashK; this.R.flashLight?.(p, color, i * k, range, life); }
  lamp(color, i, range) { if (Array.isArray(color)) color = col(color); return FXON.lights && this.R.fxLight && this.R.pool?.length ? this.R.fxLight(color, i, range) : null; }
  kick(flash = 0, aberr = 0, bloom = 0) {
    const s = this.screen;
    // never more than three full-screen flashes a second
    if (flash > 0.02) { if (this.time - (this.lastKick ?? -9) < FXT.flashGapS) flash = 0; else this.lastKick = this.time; }
    s.flash = Math.min(FXT.flashMaxK, Math.max(s.flash, flash * this.flashK)); s.aberr = Math.max(s.aberr, aberr * this.motionK); s.bloom = Math.max(s.bloom, bloom * this.flashK); }
  // How large something of radius r at p looks, roughly 0..1 of the screen.
  looming(p, r) { const d = Math.hypot(p.x - this.cam.x, p.y - this.cam.y, p.z - this.cam.z) || 1; return Math.min(1, r / d); }
  shock(p, r, k = 1, dur = 0.5) {
    if (!FXON.distort || this.motionK <= 0 || !this.R.q.bloom) return;
    const s = this.screen.shocks; if (s.length >= 3) s.shift();
    s.push({ p: new THREE.Vector3(p.x, p.y, p.z), r, k: k * this.motionK, t: 0, dur });
  }
  applyScreen(reset) {
    const g = this.R.post?.grade; if (!g?.uFx5) return;
    const s = this.screen;
    g.uFx5.value.set(reset ? 0 : s.aberr * FXT.aberrK, reset ? 0 : s.flash, reset ? 0 : s.bloom, reset ? 0 : s.lines);
    g.uTintFx.value.set(s.tint.r, s.tint.g, s.tint.b, reset ? 0 : s.tintK);
    if (g.uMurk) { const m = s.murk, A = this.U.uAmb.value, K = this.U.uKey.value; g.uMurk.value.set(m.r * (A.r + K.r * 0.5), m.g * (A.g + K.g * 0.5), m.b * (A.b + K.b * 0.5), reset ? 0 : s.murkK); }
    const w = s.wash; if (g.uWashFx) { if (reset || !(w.r + w.g + w.b > 0.001)) g.uWashFx.value.set(0, 0, 0, 0); else g.uWashFx.value.set(w.r, w.g, w.b, 1); } else { U.uWash?.value.copy(w); if (reset) U.uWash?.value.setRGB(0, 0, 0); }
    if (reset && g.uVeil) { g.uVeil.value.y = 0; if (this.veil) this.veil.visible = false; }
    const arr = g.uShock.value, v = this._v ||= V3(), cam = this.R.cam;
    for (let i = 0; i < arr.length; i++) {
      const w = !reset && s.shocks[i];
      if (!w) { arr[i].w = 0; continue; }
      v.copy(w.p).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.5 || Math.abs(v.y) > 1.5) { arr[i].w = 0; continue; }
      const u = w.t / w.dur, d = w.p.distanceTo(this.cam) || 1, sr = w.r / d / (2 * Math.tan(cam.fov * Math.PI / 360));
      arr[i].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.min(1.5, sr * (1 - (1 - u) ** 2)), FXT.shockDistortK * w.k * (1 - u));
    }
  }

  // ------------------------------------------------------------ building blocks
  flashAt(p, color, size, life = 0.15, i = 4, shape = G.glow) { return this.G(shape, p.x, p.y, p.z, { color, i: i * (0.5 + 0.5 * this.flashK), s0: size, s1: size * 1.25, life, fade: 'fast', b0: shape === G.glow ? Math.min(1, Math.max(0, (i - 1.5) / 2)) : 0, b3: size * 0.3 }); }
  ring(p, color, size, life = 0.5, { i = 3, flat = false, axis, w = 0.08, fill = 0.5, from = 0.1, delay = 0 } = {}) {
    return this.G(G.ring, p.x, p.y, p.z, { color, i, s0: size * from, s1: size, life, ease: 3, b0: w, b1: fill, mode: axis ? O.axis : flat ? O.flat : O.face, ax: axis?.x, ay: axis?.y, az: axis?.z, delay, rot: 0 });
  }
  // A ragged pressure wave.
  pressure(p, color, size, life = 0.5, { i = 2, flat = false, axis, w = 0.07, from = 0.1, delay = 0 } = {}) {
    return this.G(G.wave, p.x, p.y, p.z, { color, i, s0: size * from, s1: size * 1.2, life, ease: 3, b0: 0, e0: 1, b1: w, mode: axis ? O.axis : flat ? O.flat : O.face, ax: axis?.x, ay: axis?.y, az: axis?.z, delay });
  }
  // Hot sparks that streak, fall and bounce.
  sparks(p, { n = 16, color = 0xffb060, color1 = 0xff4010, speed = 6, life = 0.6, size = 0.014, s = 1, dir, spread = 1, grav = 1, i = 5, up = 0.3, drag = 1.2, stretch = 0.04 } = {}) {
    const cnt = this.n(n), floor = this.floorAt(p.x, p.y, p.z), g = this.env.space ? 0 : FXT.gravityMps2 * grav * s / Math.min(2.6, Math.max(0.7, s ** 0.22)) ** 2;
    for (let j = 0; j < cnt; j++) {
      let x = rs(), y = rs() + up, z = rs(); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      if (dir) { x = dir.x + x * spread; y = dir.y + y * spread; z = dir.z + z * spread; }
      const v = speed * s * rr(0.3, 1.2);
      this.G(G.spark, p.x, p.y, p.z, { vx: x * v, vy: y * v, vz: z * v, color, color1, i, i1: i * 0.4, s0: size * s * rr(0.7, 1.4), life: life * rr(0.5, 1.3), grav: g, drag, stretch, floor: floor + 0.01, bounce: FXT.sparkBounceK, fade: 'hold' });
    }
  }
  // Billows of lit smoke.
  smoke(p, { n = 6, color = 0x555555, size = 0.6, grow = 2.5, speed = 1, life = 2.5, a = 0.5, up = 0.5, s = 1, shape = S.smoke, spread = 0.3, dir, heat = 0, drag = 1.5, delay = 0, flat = false, glow = 0, grav = 0, ring = 0 } = {}) {
    const cnt = Math.max(1, this.n(n));
    for (let j = 0; j < cnt; j++) {
      let x = rs(), y = flat ? rr(0, 0.15) : rs(0.6), z = rs();
      if (flat) { const an = (j / cnt) * 6.283 + rr(0, 0.5); x = Math.cos(an); z = Math.sin(an); }
      const v = speed * s * rr(0.5, 1.2), d = dir || { x: 0, y: 0, z: 0 };
      // shade the cloud as one body: billows on the sunny side and on top are brighter
      const K = this.R.sunDir, lit = glow ? 1 : 1 + 0.18 * this.env.sunlit * Math.max(-1, Math.min(1, (x * K.x + y * K.y + z * K.z) * 1.2 + y * 0.4));
      this.S(shape, p.x + x * ring + rs(spread * s), p.y + rs(spread * s) * (flat ? 0.2 : 1), p.z + z * ring + rs(spread * s), { vx: (x + d.x) * v, vy: (y + d.y) * v + up * s * rr(0.5, 1.3), vz: (z + d.z) * v, color, i: lit, a: a * rr(0.7, 1.1), s0: size * s * rr(0.6, 1), s1: size * s * grow * rr(0.8, 1.2), ease: 2,
        life: life * rr(0.7, 1.3), drag, grav: grav * s, spin: rs(0.5), fin: 0.08, b0: heat, e0: 0, b1: 0.05, e1: 0.6, b2: glow, delay: delay * rand(), wind: this.env.space || this.env.indoor ? 0 : 0.3, turb: 0.3 * s });
    }
  }
  chunks(p, { n = 10, kind = 0, color = 0x555555, speed = 5, size = 0.06, s = 1, life = 3, heat = 0, up = 0.8, dir, trail = 0, vary = 0.3 } = {}) {
    if (!FXON.debris) return;
    const cnt = this.n(n), space = this.env.space, floor = this.floorAt(p.x, p.y + 0.2, p.z);
    for (let j = 0; j < cnt; j++) {
      const v = speed * s * rr(0.4, 1.2), d = dir || { x: 0, y: 0, z: 0 };
      col(isList(color) ? color[(rand() * color.length) | 0] : color, C2).multiplyScalar(1 + rs(vary));
      this.debris.add(Array.isArray(kind) ? kind[j % kind.length] : kind, p.x + rs(size * s * 2), p.y + rs(size * s), p.z + rs(size * s * 2), (rs() + d.x * 1.5) * v, (space ? rs() : rr(0.2, 1.2) * up + d.y) * v, (rs() + d.z * 1.5) * v,
        size * s * rr(0.4, 1.4), C2, { life: life * rr(0.7, 1.3), grav: space ? 0 : FXT.gravityMps2 * s / Math.min(2.6, Math.max(0.7, s ** 0.22)) ** 2, floor, heat: heat * rr(0.5, 1.2), trail: trail * rr(0.5, 1.2), spin: 14 / Math.sqrt(Math.max(1, s)), drag: space ? 0.3 : 0.1 });
    }
  }
  scar(kind, p, size, o = {}) {
    if (!FXON.scars || this.env.space) return false;
    let n = o.n, at = p;
    if (!n) {
      const f = this.floorAt(p.x, p.y + 0.3, p.z);
      if (p.y - f < Math.max(0.6, size * 1.2)) { at = { x: p.x, y: f, z: p.z }; n = this.groundNormal(p.x, p.z, f, size); }
      else { const w = this.wallNear(p, Math.max(0.5, size), o.dir); if (!w) return false; at = w.p; n = w.n; }
    }
    this.scars.add(kind, at, n, size, { ...o, now: this.time }); return true;
  }
  groundNormal(x, z, y, r) {
    if (!this.env.terrain) return { x: 0, y: 1, z: 0 };
    const e = Math.max(0.3, r * 0.7), f = (a, b) => this.env.ground(a, b, y + 1);
    return new THREE.Vector3(f(x - e, z) - f(x + e, z), 2 * e, f(x, z - e) - f(x, z + e)).normalize();
  }
  // Find a wall close to p, looking along dir first.
  wallNear(p, reach, dir) {
    const W = this.env.world; if (!W) return null;
    const dirs = dir ? [dir] : [];
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) dirs.push({ x: d[0], y: d[1], z: d[2] });
    const room = this.env.room;
    for (const d of dirs) {
      if (room) for (const [ax, lo, hi] of [['x', room[0], room[3]], ['z', room[2], room[5]]]) {
        if (Math.abs(d[ax]) < 0.3) continue;
        const wall = d[ax] > 0 ? hi : lo, gap = (wall - p[ax]) / d[ax];
        if (gap > -0.6 && gap < reach + 0.6) { const q = { x: p.x + d.x * gap, y: p.y + d.y * gap, z: p.z + d.z * gap }; q[ax] = wall; return { p: q, n: { x: ax === 'x' ? -Math.sign(d.x) : 0, y: 0, z: ax === 'z' ? -Math.sign(d.z) : 0 } }; }
      }
      const a = { x: p.x - d.x * 0.3, y: p.y - d.y * 0.3, z: p.z - d.z * 0.3 }, b = { x: p.x + d.x * reach, y: p.y + d.y * reach, z: p.z + d.z * reach }, t = W.cast(a, b, 'shot');
      if (t > 0 && t < 1) {
        const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
        // which face was struck: probe each axis alone
        let n = { x: -d.x, y: 0, z: -d.z };
        const tx = W.cast(a, { x: b.x, y: a.y, z: a.z }, 'shot'), tz = W.cast(a, { x: a.x, y: a.y, z: b.z }, 'shot');
        if (tx < 1 && (tz >= 1 || Math.abs(d.x) > Math.abs(d.z))) n = { x: -Math.sign(d.x), y: 0, z: 0 }; else if (tz < 1) n = { x: 0, y: 0, z: -Math.sign(d.z) };
        return { p: q, n };
      }
    }
    return null;
  }
  // A forked discharge drawn for this frame.
  arc(a, b, c, w, alpha = 1, { jagK = 0.12, forks = 3, levels = 5, i = 3 } = {}) {
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (len < 1e-4) return;
    const P = this.jbuf, n = jag(P, a, b, levels, len * jagK, rand);
    C2.copy(c).multiplyScalar(i);
    this.rib.strip(P, n, w, C2, alpha, RB.energy);
    const Q = this.jbuf2, nf = this.n(forks);
    for (let f = 0; f < nf; f++) {
      const k = ((0.15 + rand() * 0.7) * (n - 1)) | 0, o = { x: P[k * 3], y: P[k * 3 + 1], z: P[k * 3 + 2] }, l = len * rr(0.1, 0.3) / len;
      const e = { x: o.x + (b.x - a.x) * l + rs(len * 0.15), y: o.y + (b.y - a.y) * l + rs(len * 0.15), z: o.z + (b.z - a.z) * l + rs(len * 0.15) };
      const m = jag(Q, o, e, 3, len * l * 0.25, rand);
      this.rib.strip(Q, m, u => w * 0.6 * (1 - u), C2, alpha * 0.7, RB.energy);
    }
  }

  // ------------------------------------------------------------ legacy interface
  emit(x, y, z, o = {}) {
    const k = o.k || 0, base = { vx: o.vx, vy: o.vy, vz: o.vz, life: o.life || 1, s0: o.s0 ?? 0.1, s1: o.s1 ?? o.s0 ?? 0.1, color: o.color ?? 0xffffff, i: o.i ?? 1, a: o.a ?? 1, drag: o.drag, grav: o.grav, spin: o.spin, fin: 1 / (o.fin || 20) };
    if (o.soft) return this.S(S.smoke, x, y, z, { ...base, e1: 0.5 });
    if (k === 2) return this.G(G.fire, x, y, z, { ...base, b0: 1, e0: 0.2, e1: 0.6, b2: 2 });
    if (k >= 3) return this.G(G.ring, x, y, z, { ...base, b0: 0.07, mode: k > 3.5 ? O.flat : 0 });
    return this.G(G.glow, x, y, z, base);
  }
  burst(p, { n = 12, color = 0xffc080, i = 4, speed = 6, life = 0.4, size = 0.06, grav = 9, dir, up = 0.3 } = {}) { this.sparks(p, { n, color, color1: color, i, speed, life, size: size * 0.3, grav: grav / 9.8, dir, up }); }
  puff(p, { n = 5, color = 0x8a7a68, size = 0.5, speed = 1.5, life = 1, a = 0.35, up = 0.5 } = {}) { this.smoke(p, { n, color, size: size * 0.6, grow: 2.6, speed, life, a, up }); }
  glowAt(p, color, size = 1, life = 0.15, i = 4) { this.flashAt(p, color, size, life, i); }
  wave(p, color, size = 4, life = 0.5, i = 3, flat = false) { this.ring(p, color, size, life, { i, flat }); }
  explode(p, s = 1, color) { if (this.owner) this.owner.play({ name: 'explode', p, scale: s, color, o: {} }); else this.burst(p, { color: color ?? 0xff8030, n: 24, speed: 16 * s }); }
  beam(a, b, color = 0x60c0ff, w = 0.05, life = 0.12, i = 5) { const A = V3().copy(a), B = V3().copy(b), c = col(color).multiplyScalar(i * 0.6); this.seq(life, u => this.rib.line(A, B, w * 3 * (1 - u * 0.6), c, 1 - u * 0.5)); }
  bolt(a, b, color = 0x90a0ff, w = 0.08, life = 0.25, jagK = 0.12) { const A = V3().copy(a), B = V3().copy(b), c = col(color); this.seq(life, u => this.arc(A, B, c, w * 2.5, 1 - u * u, { jagK })); }

  // Ground telegraphs keyed by id; call each frame they live.
  decal(id, x, y, z, r, fill, color = 0xff3020, shape = 0, yaw = 0, len = 1) {
    let d = this.decals.get(id);
    if (!d) {
      const m = new THREE.Mesh(this.quad ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4,
        uniforms: { uC: { value: new THREE.Color() }, uF: { value: 0 }, uS: { value: shape }, uTime: U.uTime, uA: { value: 1 } },
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uF,uS,uTime,uA;
          void main(){ float a;
            if(uS<.5){ float r=length(vP); if(r>1.) discard; float ang=atan(vP.y,vP.x);
              a=smoothstep(.92,.97,r)*.9 + step(r,uF)*.16 + .05 + step(.5,fract(ang*3.82+uTime*.5))*smoothstep(.78,.8,r)*step(r,.86)*.6; }
            else if(uS<1.5){ float e=abs(vP.x); float v=vP.y*.5+.5; a=smoothstep(.88,.97,e)*.8+step(v,uF)*.15+.05+step(.7,fract(v*6.-abs(vP.x)*.8-uTime*2.))*.15; }
            else { float r=length(vP); if(r>1.) discard; a=smoothstep(.93,.98,r)*.7+ (1.-r)*.15 + .06*sin(r*18.-uTime*4.); }
            gl_FragColor=vec4(uC*a*uA,1.); }`,
      }));
      m.renderOrder = 5; this.root.add(m); d = { m }; this.decals.set(id, d);
    }
    d.live = true; d.m.position.set(x, y + 0.08, z); d.m.rotation.y = yaw;
    if (shape === 1) d.m.scale.set(r, 1, len / 2); else d.m.scale.set(r, 1, r);
    d.m.material.uniforms.uC.value.set(color); d.m.material.uniforms.uF.value = fill; d.m.material.uniforms.uS.value = shape;
    return d.m;
  }
  dropDecal(d) { this.root.remove(d.m); d.m.material.dispose(); }
  emitter(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color, acc: rand() }); }

  setWeather(kind, o = {}) {
    if (this.weather) { this.weather.userData.dispose(); this.weather = null; }
    this.storm = kind === 'storm'; this.weatherKind = kind || null;
    if (!kind) return;
    this.weather = weather(kind, this.U, this.k, o);
    if (this.weather) this.root.add(this.weather);
  }

  // ------------------------------------------------------------ frame
  begin(dt) { this.time += dt; this.sense(); }
  update(dt) {
    if (!this.begun) this.begin(dt);
    this.begun = false;
    for (const e of this.emitters) this.legacyEmit?.(e, dt);
    const seqs = this.seqs; this.seqs = [];
    const keep = [];
    const sp = this.env.space;
    for (const s of seqs) {
      s.t += dt; this.env.space = s.sp;
      if (s.t < 0) { keep.push(s); continue; }
      if (!s.fn) { s.end?.(); continue; }
      // every sequence is drawn at least once, however long the frame
      const u = s.seen ? Math.min(1, s.t / s.dur) : Math.min(0.5, s.t / s.dur); s.seen = true;
      if (s.dead || s.fn(u, s.t, dt) === false || u >= 1) { s.end?.(); continue; }
      keep.push(s);
    }
    this.seqs = keep.concat(this.seqs); this.env.space = sp;
    this.step('soft', this.soft, dt); this.step('glow', this.glow, dt); this.step('icon', this.icon, dt);
    this.debris.update(dt, d => rand() < 0.6 * this.k && this.S(S.smoke, d.x, d.y, d.z, { color: 0x2a2624, a: 0.4, s0: d.size * 1.5, s1: d.size * 5, life: 0.9, b0: d.heat, e0: 0, e1: 0.6, ease: 2 }));
    this.scars.update(this.time);
    this.glow.flush(); this.soft.flush(); this.icon.flush(); this.rib.flush();
    const any = this.glow.mesh.visible || this.soft.mesh.visible || this.icon.mesh.visible || this.rib.mesh.visible || this.vol.live.size > 0 || !!this.weather || this.weatherN > 0;
    this.veil.visible = any;
    const veil = this.R.post?.grade?.uVeil?.value;
    if (veil) { const f = this.V?.focus ? this.V.focus.distanceTo(this.cam) : 10; veil.set(this.veilN ? this.veilD / this.veilN : f, any ? 1 : 0); }
    this.R.ageFlashes?.(dt);
    const s = this.screen, k = Math.exp(-dt * 7);
    s.flash *= k; s.aberr *= k; s.bloom *= Math.exp(-dt * 4);
    s.shocks = s.shocks.filter(w => (w.t += dt) < w.dur);
    this.applyScreen(false);
    this.temp = this.temp.filter(t => { t.t += dt; const u = t.t / t.life; if (u >= 1) { this.drop(t); return false; } t.o.material.opacity = 1 - u; return true; });
    for (const [id, d] of this.decals) { if (!d.live) { this.dropDecal(d); this.decals.delete(id); } else d.live = false; }
  }
}
