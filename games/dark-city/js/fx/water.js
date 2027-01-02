// Bodies of water: bath, pool, canal, river, ocean and flood.
import * as THREE from '../vendor/three.js';
import { NW, NR, WATER_VERT_PARS, WATER_VERT, WATER_FRAG_PARS, WATER_FRAG_PRE, WATER_FRAG_NORMAL, WATER_FRAG_POST } from './waterglsl.js';
import { vel } from './recipes.js';
import { vec, col, num, clamp, damp, objOf, makeRng, attached, shown } from './util.js';

// len/amp: longest swell. chop: [texture repeats per metre, strength]. rip: [speed, wavelength].
const KINDS = {
  bath: { size: [0.62, 1.5], shape: 'tub', depth: 0.35, len: 0.5, amp: 0.002, steep: 0, chop: [1.6, 0.10], agit: 0.15, rough: 0.04, deep: [0.16, 0.17, 0.15], shallow: [0.36, 0.37, 0.33], abs: [3.2, 3.0, 3.0], clarity: 1, foam: 0, caus: 0.2, rip: [0.35, 0.07], flow: 0, grid: 24 },
  pool: { size: [10, 10], shape: 'rect', depth: 1.6, len: 1.6, amp: 0.008, steep: 0.3, chop: [0.45, 0.16], agit: 0.25, rough: 0.04, deep: [0.01, 0.16, 0.15], shallow: [0.05, 0.42, 0.36], abs: [0.55, 0.12, 0.14], clarity: 1, foam: 0, caus: 1.0, rip: [0.8, 0.22], flow: 0, under: [0.1, 0.6, 0.55], glow: 0.12, grid: 48 },
  canal: { size: [12, 80], shape: 'rect', depth: 3, len: 3.5, amp: 0.015, steep: 0.4, chop: [0.22, 0.13], agit: 0.2, rough: 0.05, deep: [0.006, 0.009, 0.007], shallow: [0.03, 0.035, 0.02], abs: [2.5, 2.2, 2.8], clarity: 1, foam: 0, caus: 0, rip: [0.8, 0.3], flow: 0.12, scum: 0.3, grid: 64 },
  river: { size: [60, 300], shape: 'rect', depth: 5, len: 7, amp: 0.06, steep: 0.6, chop: [0.12, 0.2], agit: 0.35, rough: 0.06, deep: [0.008, 0.014, 0.014], shallow: [0.04, 0.06, 0.05], abs: [1.4, 0.9, 1.0], clarity: 1, foam: 0, caus: 0, rip: [1.0, 0.4], flow: 0.8, grid: 96, wide: true },
  ocean: { size: [400, 400], shape: 'open', depth: 30, len: 38, amp: 0.32, steep: 0.9, chop: [0.09, 0.24], agit: 0.4, rough: 0.09, deep: [0.005, 0.07, 0.16], shallow: [0.03, 0.38, 0.38], abs: [0.6, 0.14, 0.1], clarity: 1, foam: 0.7, caus: 0.5, rip: [1.4, 0.6], flow: 0, grid: 128, wide: true },
  flood: { size: [16, 80], shape: 'rect', depth: 1.5, len: 5, amp: 0.12, steep: 0.8, chop: [0.16, 0.4], agit: 0.8, rough: 0.12, deep: [0.02, 0.04, 0.06], shallow: [0.08, 0.14, 0.17], abs: [2.2, 1.8, 1.8], clarity: 1, foam: 0.6, caus: 0, rip: [1.5, 0.5], flow: 5, grid: 96 },
};

const U = value => ({ value });
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const _v = new THREE.Vector3(), _inv = new THREE.Matrix4();

function gridGeo(w, d, n, stretch = 1) {
  const nx = clamp(Math.round(n * Math.sqrt(w / d) * (w > d ? stretch : 1 / stretch)), 1, 512), nz = clamp(Math.round(n * Math.sqrt(d / w) * (w > d ? 1 / stretch : stretch)), 1, 512);
  const g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2);
  return g;
}
// Rings of quads whose spacing grows with distance, out to the horizon.
function radialGeo(n, far) {
  const rings = n, segs = Math.round(n * 1.5), pos = [0, 0, 0], idx = [];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings, r = 0.4 * i * (60 / n) * 0.5 + far * t ** 5 + 30 * t * t;
    for (let j = 0; j < segs; j++) { const a = (j / segs) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) {
    const a = 1 + i * segs + j, b = 1 + i * segs + ((j + 1) % segs), c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nr = new Float32Array(pos.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx); return g;
}

function inject(sh, u, defines, host) {
  Object.assign(sh.uniforms, u);
  if (host) {
    defines = { ...defines, FX_HOST: 1 };
    if (/vec3 gRefl\(/.test(sh.fragmentShader)) defines.FX_PLANAR = 1;
    if (/gCellIds/.test(sh.fragmentShader)) defines.FX_LAMPS = 1;
    if (/vec3 gEnv\(/.test(sh.fragmentShader) && /uProbe/.test(sh.fragmentShader) && /uInd/.test(sh.fragmentShader)) defines.FX_ENV = 1;
  }
  const defs = Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join('');
  let vs = sh.vertexShader, fs = sh.fragmentShader;
  const need = (s, inc) => s.includes(`#include <${inc}>`);
  if (!need(vs, 'begin_vertex') || !need(vs, 'project_vertex') || !need(fs, 'normal_fragment_maps') || !need(fs, 'opaque_fragment')) {
    // the renderer rewrote its shader beyond recognition: fall back to the stock one
    vs = THREE.ShaderLib.physical.vertexShader; fs = THREE.ShaderLib.physical.fragmentShader;
    for (const k in THREE.ShaderLib.physical.uniforms) if (!sh.uniforms[k]) sh.uniforms[k] = THREE.UniformsUtils.clone({ [k]: THREE.ShaderLib.physical.uniforms[k] })[k];
  }
  vs = vs.replace('#include <common>', `#include <common>\n${defs}${WATER_VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WATER_VERT}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvFxClip = gl_Position;`);
  fs = fs.replace('#include <common>', `#include <common>\n${defs}${WATER_FRAG_PARS}`)
    .replace('void main() {', `void main() {\n${WATER_FRAG_PRE}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${WATER_FRAG_NORMAL}`)
    .replace('#include <opaque_fragment>', `${WATER_FRAG_POST}\n#include <opaque_fragment>`);
  if (!fs.includes('float fEdge')) fs = fs.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, m => `${m}\n${WATER_FRAG_PRE}`);
  sh.vertexShader = vs; sh.fragmentShader = fs;
}

export class Waters {
  constructor(fx) { this.fx = fx; this.list = []; this.n = 0; this.hit = { y: 0, fx: 0, fz: 0, w: null }; }
  add(o = {}) { const w = new Water(this.fx, KINDS[o.kind] ? o.kind : 'pool', o, this.n++); this.list.push(w); return w.handle; }
  at(x, z) {
    for (const w of this.list) {
      if (!w.contains(x, z) || (w.obj.parent && !shown(w.obj))) continue;
      const h = this.hit; h.y = w.heightAt(x, z); h.fx = w.flowW[0]; h.fz = w.flowW[1]; h.w = w; return h;
    }
    return null;
  }
  update(dt) { for (let i = this.list.length - 1; i >= 0; i--) { const w = this.list[i]; if (w.dead || (w.seen && !attached(w.obj, this.fx.R.scene))) { w.remove(); continue; } w.update(dt); } }
  rebed() { for (const w of this.list) w.bedDirty = true; }
  get refracts() { return this.list.some(w => w.grab); }
  clear() { while (this.list.length) this.list[this.list.length - 1].remove(); this.n = 0; }
}

class Water {
  constructor(fx, kind, o, i) {
    this.fx = fx; this.kind = kind; this.o = o;
    const K = (this.K = KINDS[kind]), L = fx.level, T = fx.T;
    let size = o.size; if (typeof size === 'number') size = [size, size];
    const [w, d] = Array.isArray(size) ? (size.length >= 3 ? [size[0], size[2]] : size) : K.size;
    this.w = Math.max(0.05, num(w, K.size[0])); this.d = Math.max(0.05, num(d, K.size[1]));
    this.open = kind === 'ocean' ? o.bounded !== true && o.infinite !== false && (!size || o.infinite || Math.max(this.w, this.d) >= 200) : !!o.infinite && kind !== 'flood';
    const pos = vec(o.pos, [0, 0, 0], [0, 0, 0]);
    this.base = pos.slice(); this.level = this.levelTo = pos[1];
    this.agit = this.agitTo = clamp(num(o.agitation, K.agit), 0, 2);
    this.depth = num(o.depth, Array.isArray(size) && size.length >= 3 ? size[1] : K.depth);
    this.t = i * 3.7; this.rips = []; this.acc = 0;
    // flow runs down the longer side unless told otherwise
    this.axis = this.w > this.d ? [1, 0] : [0, 1];
    this.flow = [this.axis[0] * K.flow, this.axis[1] * K.flow]; this.flowW = [0, 0];
    if (o.flow !== undefined) this.setFlow(o.flow);
    this.flowNow = this.flow.slice();

    const shape = o.shape || (o.round || o.radius ? 'round' : K.shape);
    if (o.radius && !size) this.w = this.d = o.radius * 2;
    this.shape = this.open ? 2 : shape === 'round' || shape === 'circle' || shape === 'ellipse' || shape === 'oval' ? 1 : 0;
    this.corner = num(o.corner, shape === 'tub' ? Math.min(this.w, this.d) * 0.42 : 0);

    // swell
    const R = makeRng(77 + i * 13 + kind.length);
    this.waves = [];
    const heading = kind === 'ocean' ? Math.atan2(1, 0.25) : Math.atan2(this.axis[1], this.axis[0]) + 0.4;
    this.shore = [0, 1]; this.shoreAt = 0; this.surf = 0; this.slope = 0;
    if (kind === 'ocean' || o.surf || o.shore) this.setShore(o.shore, num(o.surf, kind === 'ocean' ? 1 : 0.6), !size);
    const head = this.surf ? Math.atan2(this.shore[1], this.shore[0]) : heading;
    const scaleL = K.wide ? 1 : clamp(Math.sqrt(Math.max(this.w, this.d) / Math.max(...K.size)), 0.5, 1.5);
    for (let k = 0; k < NW; k++) {
      const len = K.len * scaleL * 0.62 ** k * R.range(0.9, 1.1), a = head + R.s(0.5 + k * 0.22) * (kind === 'ocean' ? 1 : 1.6), kk = (2 * Math.PI) / len;
      this.waves.push({ x: Math.cos(a), z: Math.sin(a), k: kk, a: K.amp * scaleL * 0.66 ** k, om: Math.sqrt(9.81 * kk) * (kind === 'bath' || kind === 'pool' ? 0.6 : 1), q: K.steep });
    }

    // flood front
    this.frontOn = false; this.front = 1; this.surge = 0;
    if (kind === 'flood') {
      this.surge = o.surge === false || o.front === 1 ? 0 : num(o.surge, 0);
      if (o.front !== undefined) { this.front = clamp(o.front, 0, 1); this.frontOn = this.front < 1; }
      else if (o.surge !== false) { this.front = num(o.start, 0.02); this.frontOn = true; this.surge ||= this.span() / Math.max(2, Math.hypot(...this.flow) * 1.6); }
    }

    const tintc = col(o.color);
    const deep = tintc ? tintc.map(v => v * 0.25) : K.deep, shallow = tintc || K.shallow;
    const E = fx.env.u;
    const u = (this.u = {
      fxT: U(0), fxAgit: U(this.agit), fxRain: U(0), fxDay: U(0), fxGlow: E.fxGlow, fxLdr: E.fxLdr,
      fxWave: U(this.waves.map(() => new THREE.Vector4())), fxWaveB: U(this.waves.map(w => new THREE.Vector4(w.om, w.q, 0, 0))),
      fxRip: U(Array.from({ length: NR }, () => new THREE.Vector4())), fxRipP: U(new THREE.Vector4(K.rip[0], K.rip[1], T.rippleLifeS, 0)),
      fxSize: U(new THREE.Vector4(this.w / 2, this.d / 2, this.corner, this.shape)),
      fxFlow: U(new THREE.Vector4()), fxShore: U(new THREE.Vector4()), fxBed: U(new THREE.Vector4(this.depth, 0, 0, num(o.bore, 0.9))), fxBedR: U(new THREE.Vector4(0, 0, 1, 1)),
      fxLook: U(new THREE.Vector4(K.chop[0], K.chop[1], 0, num(o.caustics, K.caus))),
      fxLook2: U(new THREE.Vector4(K.rough, num(o.clarity, K.clarity), num(o.glow, K.glow || 0), num(o.scum, K.scum || 0))),
      fxDeep: U(v3(deep)), fxShallow: U(v3(shallow)), fxAbs: U(v3(K.abs)), fxSky: U(new THREE.Vector3()), fxSkyH: U(new THREE.Vector3()),
      fxAmbW: E.fxAmb, fxSunW: E.fxSunCol, fxSunD: E.fxSunDir, fxUnder: U(v3(col(o.under) || K.under || [0.1, 0.4, 0.5])),
      fxWaterT: E.fxWater, fxDetailT: E.fxDetail, fxNoiseT: E.fxNoise, fxBedT: U(fx.tex.noise), fxFollow: U(new THREE.Vector2()), fxBedOff: U(0), fxLift: U(new THREE.Vector4()),
      fxScene: E.fxScene, fxDepth: E.fxDepth, fxGrab: E.fxGrab, fxClip: E.fxClip, fxProj: U(new THREE.Matrix4()), fxModel: U(new THREE.Matrix4()),
    });

    const defs = {};
    if (this.open) defs.FX_OPEN = 1; else if (K.wide || Math.max(this.w, this.d) > 150) defs.FX_WIDE = 1;
    if (K.flow || o.flow) defs.FX_FLOWING = 1;
    if (kind === 'flood') defs.FX_FLOOD = 1;
    if (kind === 'ocean' || kind === 'river' || kind === 'flood' || this.surf) defs.FX_SHOREFOAM = 1;
    if (L <= 1) defs.FX_LOW = 1;
    this.grab = L >= 1 && T.on.refraction && o.refract !== false;
    if (this.grab) defs.FX_REFRACT = 1;
    const ssr = o.reflect ?? (kind === 'ocean' ? L >= 4 : L >= 3 || (L === 2 && (kind === 'canal' || kind === 'pool')));
    if (this.grab && ssr && T.on.reflections) defs.FX_SSR = L >= 3 ? 28 : 14;

    const q = [0.25, 0.5, 0.75, 1, 1.4][L] ?? 1;
    const geo = this.open && L === 0 && size ? gridGeo(this.w, this.d, 1) : this.open ? radialGeo(Math.round(110 * q), Math.min(6000, (fx.R.camera?.far || 3000) * 0.95)) : gridGeo(this.w, this.d, K.amp * 10 < 0.05 && L < 2 ? 1 : Math.max(4, Math.round(K.grid * q * (kind === 'flood' ? 1.4 : 1))), kind === 'flood' ? 1.5 : 1);
    let mat;
    if (L === 0) mat = this.cheap(deep, shallow);
    else {
      const key = 'water:' + Object.entries(defs).join();
      mat = fx.surf.custom({ color: 0xffffff, roughness: K.rough, metalness: 0, transparent: true, depthWrite: true, forceSinglePass: true, side: kind === 'pool' || kind === 'ocean' ? THREE.DoubleSide : THREE.FrontSide }, key, (sh, host) => inject(sh, u, defs, host));
      mat.transparent = true; mat.depthWrite = true;
    }
    this.mat = mat;
    const mesh = (this.mesh = new THREE.Mesh(geo, mat));
    mesh.name = 'fxWater:' + kind; mesh.userData.fx = true; mesh.renderOrder = -10; mesh.receiveShadow = L >= 2; mesh.castShadow = false;
    mesh.frustumCulled = !this.open;
    if (!this.open) { geo.computeBoundingSphere(); geo.boundingSphere.radius += 2; }
    mesh.onBeforeRender = (r, s, cam) => { u.fxProj.value.copy(cam.projectionMatrix); u.fxModel.value.extractRotation(mesh.matrixWorld); };
    this.obj = new THREE.Group(); this.obj.name = 'water:' + kind; this.obj.userData.fx = true;
    this.obj.add(mesh); this.obj.position.set(pos[0], pos[1], pos[2]);
    if (o.yaw) this.obj.rotation.y = o.yaw;
    (objOf(o.parent) || fx.R.world || fx.R.scene).add(this.obj);
    this.obj.updateWorldMatrix(true, true);
    this.obj.userData.dynamic = true; mesh.userData.noBake = true;
    this.bedDirty = true;
    // calm, broad water borrows the renderer's planar mirror
    const planar = o.mirror ?? ((kind === 'canal' || kind === 'river' || kind === 'pool') && this.w * this.d > 6);
    if (planar && L >= 2 && fx.surf.full && fx.R.reflector && T.on.reflections) {
      try { this.mirror = fx.R.reflector(mesh, { mirror: false, water: true, strength: 1, normal: [0, 1, 0], stretch: 0.02, tolerance: 0.5, range: 300 + Math.max(this.w, this.d), priority: 2 }); } catch { this.mirror = null; }
      if (this.mirror && mesh.material !== mat) { mesh.material = mat; }
    }

    const self = this;
    this.handle = {
      obj: this.obj, kind, mesh,
      set(p) { self.set(p || {}); return this; },
      ripple(p, k = 1) { self.ripple(p, k); return this; },
      remove() { self.remove(); }, stop() { self.remove(); },
      heightAt: (x, z) => self.heightAt(x, z),
      contains: (x, z) => self.contains(x, z),
      get level() { return self.level; }, get front() { return self.front; },
    };
    if (o.level !== undefined) this.set({ level: o.level, instant: true });
    this.update(0);
  }

  cheap(deep, shallow) {
    const c = new THREE.Color(...deep.map((v, i) => v + shallow[i] * 0.5));
    const m = new THREE.MeshLambertMaterial({ color: c, emissive: c.clone().multiplyScalar(0.3), transparent: this.kind === 'bath' || this.kind === 'pool', opacity: 0.7 });
    this.fx.surf.own.add(m); return m;
  }

  span() { const f = Math.hypot(...this.flow) || 1; return Math.abs(this.flow[0] / f) * this.w + Math.abs(this.flow[1] / f) * this.d; }

  // shore: direction toward land as [x,z], an angle, or { dir, at }.
  setShore(s, surf, unsized) {
    this.surf = s === false || s === null ? 0 : surf;
    let dir = [0, 1], at = null;
    if (typeof s === 'number') dir = [Math.sin(s), Math.cos(s)];
    else if (Array.isArray(s)) dir = s.length >= 3 ? [s[0], s[2]] : [s[0], s[1]];
    else if (s && typeof s === 'object') { const d = s.dir || [0, 1]; dir = d.length >= 3 ? [d[0], d[2]] : [d[0], d[1]]; if (s.at !== undefined) at = s.at; }
    const l = Math.hypot(dir[0], dir[1]) || 1; this.shore = [dir[0] / l, dir[1] / l];
    const half = Math.abs(this.shore[0]) * this.w / 2 + Math.abs(this.shore[1]) * this.d / 2;
    if (Array.isArray(at)) at = at[0] * this.shore[0] + (at[2] ?? at[1]) * this.shore[1];
    // by default the waterline lies a little way behind `pos` on an open sea, or near the edge of a bounded one
    this.shoreAt = at ?? (this.open || unsized ? 12 : half * 0.8);
    this.shoreGiven = s !== undefined && s !== null;
    this.shoreGuess = !this.shoreGiven && this.o.surf === undefined;
    this.slope = this.surf ? 0.07 : 0;
  }

  setFlow(f) {
    if (typeof f === 'number') { const l = Math.hypot(...this.flow); const a = l > 1e-4 ? [this.flow[0] / l, this.flow[1] / l] : this.axis; this.flow = [a[0] * f, a[1] * f]; }
    else if (f) { const x = f[0] ?? f.x ?? 0, z = (f.length === 2 ? f[1] : f[2]) ?? f.z ?? 0; this.flow = [x, z]; }
  }

  set(p) {
    const now = p.instant || p.snap;
    if (p.level !== undefined && Number.isFinite(p.level)) { this.levelTo = p.level; if (now) this.level = p.level; }
    if (p.rise !== undefined) { this.levelTo = this.base[1] + p.rise; if (now) this.level = this.levelTo; }
    if (p.agitation !== undefined) { this.agitTo = clamp(num(p.agitation, this.K.agit), 0, 2); if (now) this.agit = this.agitTo; }
    if (p.flow !== undefined) { this.setFlow(p.flow); if (now) this.flowNow = this.flow.slice(); }
    if (p.front !== undefined) { this.front = clamp(num(p.front, 1), 0, 1); this.frontOn = this.front < 1; this.surge = 0; }
    if (p.surge !== undefined) { this.surge = num(p.surge, 0); if (this.surge && this.front >= 1) this.front = 0; this.frontOn = this.front < 1; }
    if (p.glow !== undefined) this.u.fxLook2.value.z = p.glow;
    if (p.caustics !== undefined) this.u.fxLook.value.w = p.caustics;
    if (p.surf !== undefined) this.surf = p.surf;
    if (p.rate !== undefined) this.rate = p.rate;
    if (now) this.update(0);
  }

  toLocal(x, z, out = [0, 0]) { _inv.copy(this.obj.matrixWorld).invert(); _v.set(x, this.obj.matrixWorld.elements[13], z).applyMatrix4(_inv); out[0] = _v.x; out[1] = _v.z; return out; }
  contains(x, z) {
    if (this.dead) return false;
    if (this.open) { if (!this.lift) return true; const [lx, lz] = this.toLocal(x, z, this._l || (this._l = [0, 0])); return this.bedAt(lx, lz) > 0; }
    const [lx, lz] = this.toLocal(x, z, this._l || (this._l = [0, 0]));
    if (this.shape === 1) return (lx / (this.w / 2)) ** 2 + (lz / (this.d / 2)) ** 2 <= 1;
    if (Math.abs(lx) > this.w / 2 || Math.abs(lz) > this.d / 2) return false;
    if (this.frontOn) { const f = Math.hypot(...this.flowNow) || 1; if ((lx * this.flowNow[0] + lz * this.flowNow[1]) / f > this.frontPos()) return false; }
    return true;
  }
  frontPos() { const s = this.span(); return -s / 2 - 4 + this.front * (s + 16); }
  ampK() { return 0.25 + this.agit * 1.9; }
  bedAt(lx, lz) {
    if (this.bed) {
      const { n, x0, z0, sx, sz, data } = this.bed;
      const i = clamp(Math.round(((lx - x0) / sx) * (n - 1)), 0, n - 1), j = clamp(Math.round(((lz - z0) / sz) * (n - 1)), 0, n - 1);
      return data[j * n + i] + (this.level - this.bedLevel);
    }
    if (this.slope > 0) return Math.min(this.depth, (this.shoreAt - (lx * this.shore[0] + lz * this.shore[1])) * this.slope);
    return this.depth;
  }
  heightAt(x, z) {
    const y0 = this.obj.matrixWorld.elements[13];
    if (this.fx.level === 0) return y0;
    const [lx, lz] = this.toLocal(x, z, this._h || (this._h = [0, 0]));
    const att = this.bed || this.slope > 0 ? clamp(this.bedAt(lx, lz) / 3, 0.15, 1) : 1, k = this.ampK() * att;
    let h = 0; for (const w of this.waves) h += w.a * k * Math.sin(w.k * (w.x * lx + w.z * lz) - w.om * this.t);
    if (!this.lift) return y0 + h;
    const dep = this.bedAt(lx, lz), i = clamp(dep / 0.6, 0, 1), f = clamp((dep - 1) / 11, 0, 1); return y0 + Math.max(0.02, h * i * (0.4 + 0.6 * f) + this.lift * (0.4 + 0.6 * i) + f * 0.6);
  }

  ripple(p, k = 1) {
    const q = vec(p); if (!q || this.dead) return;
    const [lx, lz] = this.toLocal(q[0], q[2]);
    k = clamp(num(k, 1), 0, 4); if (k <= 0) return;
    const max = this.fx.level >= 2 ? NR : 8;
    // fold into a fresh neighbour rather than spend a slot
    const last = this.rips[this.rips.length - 1];
    if (last && last.t < 0.08 && Math.hypot(last.x - lx, last.z - lz) < this.K.rip[1]) { last.k = Math.min(4, Math.max(last.k, k) + 0.1); return; }
    if (this.rips.length >= max) { let wi = 0, ws = 1e9; this.rips.forEach((r, i) => { const s = r.k * (1 - r.t / this.fx.T.rippleLifeS); if (s < ws) { ws = s; wi = i; } }); this.rips.splice(wi, 1); }
    this.rips.push({ x: lx, z: lz, t: 0, k });
  }

  // A tub that brings still water of its own gives way to this.
  adopt() {
    if (this.kind !== 'bath' || this.hid || !this.fx.R.world) return;
    this.hid = [];
    const c = new THREE.Vector3().setFromMatrixPosition(this.obj.matrixWorld), q = new THREE.Vector3();
    this.fx.R.world.traverse(o => {
      if (o.name !== 'water' || !o.visible || o.userData.fx === true) return;
      o.getWorldPosition(q);
      if (Math.hypot(q.x - c.x, q.z - c.z) < Math.max(this.w, this.d) * 0.6 && Math.abs(q.y - c.y) < 1) { o.visible = false; this.hid.push(o); }
    });
  }

  // Sample the ground beneath, so that shores, shallows and surf follow the real bed.
  bakeBed() {
    this.bedDirty = false;
    const fx = this.fx; if (!fx.groundFn || this.o.bed === false || this.kind === 'bath' || (this.kind === 'pool' && !this.o.bed) || fx.level === 0) return;
    const n = fx.level >= 3 ? 96 : 64, ext = this.open ? 400 : 0;
    const sx = this.open ? ext : this.w, sz = this.open ? ext : this.d, x0 = -sx / 2, z0 = -sz / 2;
    const y0 = this.obj.matrixWorld.elements[13], data = new Float32Array(n * n);
    let lo = 1e9, hi = -1e9, shallow = 0, mid = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      _v.set(x0 + (i / (n - 1)) * sx, 0, z0 + (j / (n - 1)) * sz).applyMatrix4(this.obj.matrixWorld);
      const g = fx.groundAt(_v.x, _v.z, y0 + 50);
      let dep = g > -1e5 ? y0 - g : this.depth;
      dep = clamp(dep, -20, Math.max(this.depth, 60)); data[j * n + i] = dep; lo = Math.min(lo, dep); hi = Math.max(hi, dep);
      if (dep > -0.5 && dep < 1) shallow++;
      if (dep > 1 && dep < 8) mid++;
    }
    const N = n * n, sea = this.kind === 'ocean';
    if (sea && !this.o.bed) {
      if (shallow > N * 0.5) { this.overFloor(); return; }
      // walls, piers and decks are no beach: without a sloping bed there is no surf line
      if (mid < N * 0.03) { if (this.shoreGuess) { this.surf = 0; this.slope = 0; } return; }
    }
    // a flat floor, or ground everywhere at the surface, says nothing useful about a bed
    if (hi - lo < 0.05 || hi < 0.05) return;
    if (!this.o.bed && mid < N * 0.03) return;
    this.bed = { n, x0, z0, sx, sz, data }; this.bedLevel = this.level;
    const half = new Uint16Array(n * n); for (let i = 0; i < n * n; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    this.bedTex?.dispose();
    const t = (this.bedTex = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType));
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.u.fxBedT.value = t; this.u.fxBed.value.y = 1;
    this.u.fxBedR.value.set(x0 - sx / (n - 1) / 2, z0 - sz / (n - 1) / 2, 1 / (sx * n / (n - 1)), 1 / (sz * n / (n - 1)));
    if (this.surf && !this.shoreGiven) { // face the surf up the slope of the bed
      let gx = 0, gz = 0;
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { gx += data[j * n + i - 1] - data[j * n + i + 1]; gz += data[(j - 1) * n + i] - data[(j + 1) * n + i]; }
      const l = Math.hypot(gx, gz); if (l > 1e-3) this.turn(gx / l, gz / l);
    }
  }
  // A sea laid a few centimetres over flat sand: imagine the deep beneath it and put the
  // waterline on the edge nearest the middle of the set.
  overFloor() {
    if (!this.shoreGiven && this.o.size) {
      const B = this.fx.R.set?.bounds, e = this.obj.matrixWorld.elements;
      const tx = B ? (B[0] + B[3]) / 2 : 0, tz = B ? (B[2] + B[5]) / 2 : 0;
      let [lx, lz] = this.toLocal(tx, tz);
      if (Math.hypot(lx, lz) < 1) [lx, lz] = this.toLocal(this.fx.camPos[0], this.fx.camPos[2]);
      if (Math.abs(lx) < this.w / 2 && Math.abs(lz) < this.d / 2 && Math.hypot(e[12] - tx, e[14] - tz) < 1) return; // centred: leave it be
      const d = Math.abs(lx) / this.w > Math.abs(lz) / this.d ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1];
      this.turn(d[0], d[1]);
      this.shoreAt = Math.abs(d[0]) * this.w / 2 + Math.abs(d[1]) * this.d / 2;
    }
    if (!this.surf && this.shoreGuess) this.surf = 1;
    this.slope = 0.12; this.lift = 0.14;
    this.u.fxLift.value.set(this.lift, 1, 0, 0);
    this.mat.polygonOffset = true; this.mat.polygonOffsetFactor = -2; this.mat.polygonOffsetUnits = -8;
  }
  turn(x, z) {
    const da = Math.atan2(z, x) - Math.atan2(this.shore[1], this.shore[0]), c = Math.cos(da), s = Math.sin(da);
    for (const w of this.waves) [w.x, w.z] = [w.x * c - w.z * s, w.x * s + w.z * c];
    this.shore = [x, z];
  }

  update(dt) {
    const fx = this.fx, u = this.u, K = this.K, rate = this.rate || fx.T.waterFollowPerS;
    if (!this.seen && attached(this.obj, fx.R.scene)) this.seen = true;
    if (this.bedDirty && fx.frames > 0) { this.obj.updateWorldMatrix(true, false); this.bakeBed(); this.adopt(); }
    this.t += dt;
    this.level = damp(this.level, this.levelTo, rate, dt); this.agit = damp(this.agit, this.agitTo, rate, dt);
    this.flowNow[0] = damp(this.flowNow[0], this.flow[0], rate, dt); this.flowNow[1] = damp(this.flowNow[1], this.flow[1], rate, dt);
    if (this.obj.position.y !== this.level) { this.obj.position.y = this.level; }
    this.obj.updateWorldMatrix(true, false);
    const e = this.obj.matrixWorld.elements;
    this.flowW[0] = e[0] * this.flowNow[0] + e[8] * this.flowNow[1]; this.flowW[1] = e[2] * this.flowNow[0] + e[10] * this.flowNow[1];
    if (this.surge > 0 && this.frontOn) { this.front = Math.min(1, this.front + dt / this.surge); if (this.front >= 1) { this.frontOn = false; this.surge = 0; } }

    const life = fx.T.rippleLifeS;
    for (const r of this.rips) { r.t += dt; r.x += this.flowNow[0] * dt * 0.8; r.z += this.flowNow[1] * dt * 0.8; }
    if (this.rips.length && this.rips.some(r => r.t >= life)) this.rips = this.rips.filter(r => r.t < life);

    if (this.open) {
      const [cx, cz] = this.toLocal(fx.camPos[0], fx.camPos[2]);
      if (fx.level === 0) { if (!this.o.size) this.mesh.position.set(cx, 0, cz); } else u.fxFollow.value.set(Math.round(cx * 2) / 2, Math.round(cz * 2) / 2);
    }
    if (fx.level === 0) { if (this.frontOn) { const f = Math.max(0.001, this.front); if (Math.abs(this.flow[0]) > Math.abs(this.flow[1])) { this.mesh.scale.x = f; this.mesh.position.x = -Math.sign(this.flow[0]) * this.w * (1 - f) / 2; } else { this.mesh.scale.z = f; this.mesh.position.z = -Math.sign(this.flow[1]) * this.d * (1 - f) / 2; } } else if (this.kind === 'flood') { this.mesh.scale.set(1, 1, 1); this.mesh.position.set(0, 0, 0); } return; }

    const k = this.ampK(); let tot = 0;
    this.waves.forEach((w, i) => { u.fxWave.value[i].set(w.x, w.z, w.k, w.a * k); tot += w.a * k; });
    u.fxT.value = this.t; u.fxAgit.value = this.agit; u.fxRain.value = Math.max(fx.weather.rain, num(fx.R.shared?.uRain?.value, 0));
    u.fxLook.value.z = K.foam ? Math.max(0.05, (K.amp * 2.2) * (1.25 - this.agit * 0.5)) / K.foam * (this.kind === 'flood' ? 0.5 : 1) : this.agit > 1 ? tot * 0.8 : 0;
    this.rips.forEach((r, i) => u.fxRip.value[i].set(r.x, r.z, r.t, r.k)); u.fxRipP.value.w = this.rips.length;
    let fl = this.flowNow; if (this.frontOn && Math.hypot(fl[0], fl[1]) < 0.01) fl = [this.axis[0] * 0.01, this.axis[1] * 0.01];
    u.fxFlow.value.set(fl[0], fl[1], this.frontPos(), this.frontOn ? 1 : 0);
    u.fxShore.value.set(this.shore[0], this.shore[1], this.shoreAt, this.surf);
    u.fxBed.value.x = this.depth; u.fxBed.value.z = this.slope;
    if (this.bed) u.fxBedOff.value = this.level - this.bedLevel;

    // stand-in sky for renderers without an environment map
    const env = fx.env, day = env.day; u.fxDay.value = day;
    const a = env.amb, fog = fx.R.scene.fog?.color;
    u.fxSky.value.set(a[0] * 0.9 + 0.0, a[1] * 1.1 + day * 0.1, a[2] * 1.5 + day * 0.35);
    if (fog) u.fxSkyH.value.set(fog.r * 1.2 + a[0] * 0.6, fog.g * 1.2 + a[1] * 0.6, fog.b * 1.2 + a[2] * 0.6); else u.fxSkyH.value.set(a[0] * 1.6, a[1] * 1.6, a[2] * 1.6);

    if (dt > 0) this.emit(dt);
  }

  // Spray off the bore of a flood and off breaking surf.
  emit(dt) {
    const fx = this.fx, { K, rand: R } = fx, m = this.obj.matrixWorld;
    const W = (x, y, z) => _v.set(x, y, z).applyMatrix4(m);
    if (this.kind === 'flood') {
      const f = Math.hypot(...this.flowNow) || 1, dx = this.flowNow[0] / f, dz = this.flowNow[1] / f, width = Math.abs(dz) * this.w + Math.abs(dx) * this.d;
      this.acc += dt * fx.pk * (this.frontOn ? 40 : 10) * clamp(width / 12, 0.5, 3) * Math.min(1.5, this.agit + 0.2);
      const [cx, cz] = this.toLocal(fx.camPos[0], fx.camPos[2]);
      while (this.acc >= 1) {
        this.acc--;
        let lx, lz;
        if (this.frontOn) { const s = R.s(width / 2), a = this.frontPos() - R() * 4; lx = dx * a - dz * s; lz = dz * a + dx * s; }
        else { lx = cx + R.s(25); lz = cz + R.s(25); }
        if (Math.abs(lx) > this.w / 2 || Math.abs(lz) > this.d / 2) continue;
        const p = W(lx, this.frontOn ? 0.2 : 0.1, lz), x = p.x, y = p.y, z = p.z, sp = this.frontOn ? 1.3 : 1;
        if (R() < 0.45) { const q = K.puff(x, y + 0.3, z, R.range(0.8, 1.6), R.range(0.8, 1.6), [0.8, 0.86, 0.88], 0.25, 2.4); vel(q, this.flowW[0] * sp, R.range(0.8, 2.5) * sp, this.flowW[1] * sp); q.grav = 3; q.drag = 1; q.erode = 0.3; q.erode1 = 0.85; q.frame = 4 + R.int(4); }
        else for (let i = 0; i < 3; i++) K.drop(x, y, z, this.flowW[0] * sp + R.s(1.5), R.range(1.5, 4.5) * sp, this.flowW[1] * sp + R.s(1.5), R.range(0.03, 0.07), 1.2, y - 0.8);
      }
    } else if (this.surf > 0 && fx.level >= 1) {
      this.acc += dt * fx.pk * 14 * this.surf;
      const [cx, cz] = this.toLocal(fx.camPos[0], fx.camPos[2]);
      while (this.acc >= 1) {
        this.acc--;
        const lx = cx + fx.camDir[0] * 25 + R.s(35), lz = cz + fx.camDir[2] * 25 + R.s(35);
        if (!this.open && (Math.abs(lx) > this.w / 2 || Math.abs(lz) > this.d / 2)) continue;
        const dep = this.bedAt(lx, lz); if (dep < 0.3 || dep > 1.8) continue;
        const along = lx * this.shore[0] + lz * this.shore[1], ph = (along * 0.42 - this.t * 1.25 + 2.5) / 6.28318, s = ph - Math.floor(ph);
        if (s < 0.6 || s > 0.95) continue;
        const p = W(lx, 0.3, lz), e = m.elements, wx = e[0] * this.shore[0] + e[8] * this.shore[1], wz = e[2] * this.shore[0] + e[10] * this.shore[1];
        const q = K.puff(p.x, p.y, p.z, R.range(0.8, 1.5), R.range(1, 1.8), [0.95, 0.97, 1], 0.22, 2.4); vel(q, wx * 2.5, R.range(0.6, 1.6), wz * 2.5); q.grav = 1.2; q.drag = 1.2; q.wind = 1; q.frame = 5 + R.int(3);
      }
    }
  }

  remove() {
    if (this.dead) return; this.dead = true;
    this.mirror?.remove?.();
    for (const m of this.hid || []) m.visible = true;
    this.obj.removeFromParent(); this.mesh.geometry.dispose(); this.bedTex?.dispose(); this.fx.surf.release(this.mat);
    const l = this.fx.waters.list, i = l.indexOf(this); if (i >= 0) l.splice(i, 1);
  }
}
