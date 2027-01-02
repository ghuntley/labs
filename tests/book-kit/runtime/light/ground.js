// Grounds moving figures on baked floors. Baked light cannot be shadowed by things that move, so each figure
// lays soft occlusion under its feet and a broad shadow thrown away from the dominant light. One draw call for all.
import * as THREE from '../three.js';
import { luminance, makeSample } from '../core/lighting.js';
import { clamp, smooth } from '../core/util.js';
import { TUNING } from './tuning.js';

// An atlas of the same soft disc at 16 strengths, so that strength travels in the UVs and any unlit material can draw it.
let tex = null;
const LV = 4;
function falloff() {
  if (tex) return tex;
  const n = 64, W = n * LV, d = new Uint8Array(W * W * 4);
  for (let l = 0; l < LV * LV; l++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), a = clamp(1 - r * r);
    const o = (((l >> 2) * n + y) * W + (l & 3) * n + x) * 4;
    // blended in linear light, so the curve is steepened to read evenly on screen
    d[o + 3] = Math.round(255 * (1 - (1 - 0.97 * a * a * (l + 1) / (LV * LV)) ** 2));
  }
  tex = new THREE.DataTexture(d, W, W, THREE.RGBAFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

const PER = 4, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _h = new THREE.Vector3();
const lum = (a, i = 0) => luminance(a[i], a[i + 1], a[i + 2]);

// How the light arriving at the floor is made up: total, and the part with a clear direction.
export function floorLight(s, out = {}) {
  const sh = s.sh; let amb = Math.max(0, lum(sh) + lum(sh, 6)), dx = lum(sh, 3), dz = lum(sh, 9), dy = lum(sh, 6), key = 0, soft = 0;
  for (const k of s.keys) {
    const e = lum(k.col) * Math.max(0, k.dir[1] * 0.8 + 0.2);
    key += e; dx += k.dir[0] * e; dy += k.dir[1] * e; dz += k.dir[2] * e; soft += (k.soft || 0) * e;
  }
  const tot = amb + key, l = Math.hypot(dx, dy, dz);
  out.total = tot; out.dirness = tot > 1e-6 ? clamp(l / (tot * 1.2)) : 0;
  const hz = Math.hypot(dx, dz);
  out.x = hz > 1e-6 ? -dx / hz : 1; out.z = hz > 1e-6 ? -dz / hz : 0;       // the way the shadow falls
  out.slope = l > 1e-6 ? hz / Math.max(dy, l * 0.35) : 0;
  out.soft = key > 1e-6 ? soft / key : 1;
  return out;
}

export class Grounding {
  constructor(api) {
    this.api = api; this.items = []; this.cap = 0; this.mesh = null; this.s = makeSample(); this.f = {};
    this.grow(16);
  }
  grow(n) {
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
    const q = n * PER, g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(q * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(q * 8), 2).setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let i = 0; i < q; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); g.setIndex(idx);
    this.mat ||= new THREE.MeshBasicMaterial({ color: 0x000000, map: falloff(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.mat.userData.kitSkip = true;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'light:ground'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.userData.kit = { noGI: true, noShadow: true, noProbe: true, noReflect: true, dynamic: true }; this.mesh.userData.kitInternal = true;
    this.cap = n; (this.api.options.groundParent || this.api.engine.scene).add(this.mesh);
  }
  // target: a Figure or an Object3D. o: { radius, height, strength, floor: y | (x, z) => y }
  add(target, o = {}) {
    const had = this.items.find(i => i.target === target);
    if (had) { had.o = { ...had.o, ...o }; had.auto = false; return had; }
    const fig = target.root && target.bone ? target : null, obj = fig ? fig.root : target;
    let radius = o.radius, height = o.height;
    if (!fig && (!radius || !height)) { const b = new THREE.Box3().setFromObject(obj), s = b.getSize(new THREE.Vector3()); radius ||= Math.max(0.1, (s.x + s.z) / 4); height ||= Math.max(0.2, s.y); }
    const it = { target, fig, obj, o, radius, height: height || fig?.height || 1.75, f: {}, t: 0, remove: () => { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); } };
    this.items.push(it); if (this.items.length > this.cap) this.grow(this.cap * 2);
    return it;
  }
  quad(x, y, z, ax, az, len, wid, a) {
    const l = Math.min(LV * LV, Math.round(a * LV * LV)) - 1; if (l < 0) return;
    const i = this.n++, P = this.pos.array, U = this.uv.array, bx = -az, bz = ax, e = 0.5 / 64;
    for (let k = 0; k < 4; k++) {
      const su = k === 1 || k === 2 ? 1 : 0, sv = k >= 2 ? 1 : 0, u = (su * 2 - 1) * len, v = (sv * 2 - 1) * wid, j = i * 4 + k;
      P[j * 3] = x + ax * u + bx * v; P[j * 3 + 1] = y; P[j * 3 + 2] = z + az * u + bz * v;
      U[j * 2] = ((l & 3) + e + su * (1 - 2 * e)) / LV; U[j * 2 + 1] = ((l >> 2) + e + sv * (1 - 2 * e)) / LV;
    }
  }
  // Figures made by the cast module are grounded without being asked.
  follow(figs) {
    for (const it of [...this.items]) if (it.auto && !figs.has(it.target)) it.remove();
    for (const f of figs) if (f.root?.userData?.ground !== false && !this.items.some(i => i.target === f)) this.add(f).auto = true;
  }
  update(dt) {
    const T = TUNING.ground, api = this.api; this.n = 0;
    for (const it of this.items) {
      const o = it.obj; let vis = !!o.parent; for (let p = o; p && vis; p = p.parent) vis = p.visible;
      if (!vis) continue;
      o.getWorldPosition(_c);
      const set = api.setAt(_c); if (!set) continue;
      const fl = it.o.floor, y = (typeof fl === 'function' ? fl(_c.x, _c.z) : fl ?? _c.y) + T.liftM;
      if ((it.t -= dt) <= 0 || set.fading) {
        it.t = T.refreshS;
        _h.set(_c.x, y + 0.5, _c.z); api.sampleIn(set, _h, this.s, { raw: true });
        floorLight(this.s, it.f);
        // direct sun casts its own shadow, which this must not darken twice
        const sun = set.L?.hasSun ? set.L.meta.sun : null;
        const se = sun ? sun.intensity * lum(sun.color) * Math.max(0, sun.dir[1]) * this.s.sun : 0;
        it.k = (it.o.strength ?? 1) * T.strength * (it.f.total / Math.max(it.f.total + se, 1e-6));
      }
      const f = it.f, k = it.k, H = it.height;
      let cx = _c.x, cz = _c.z, lift = 0;
      if (it.fig) {
        const s = H / 1.75; let low = 1e9;
        for (const side of ['L', 'R']) {
          const ft = it.fig.bone('ft' + side), toe = it.fig.bone('toe' + side); if (!ft) continue;
          ft.getWorldPosition(_a); if (toe) toe.getWorldPosition(_b); else _b.copy(_a);
          const up = Math.max(0, Math.min(_a.y - 0.08 * s, _b.y - 0.03 * s) - y); low = Math.min(low, up);
          let ax = _b.x - _a.x, az = _b.z - _a.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; if (l === 1 && !ax && !az) ax = 1;
          const a = T.foot * k * (1 - smooth(0, 0.3 * s, up)), g = 1 + up * 2;
          if (a > 0.01) this.quad((_a.x + _b.x) / 2 + ax * 0.02 * s, y, (_a.z + _b.z) / 2 + az * 0.02 * s, ax, az, 0.2 * s * g, 0.11 * s * g, a);
        }
        lift = low < 1e8 ? low : 0;
        const hips = it.fig.bone('hips'); if (hips) { hips.getWorldPosition(_h); cx = _h.x; cz = _h.z; }
      }
      const fade = 1 - smooth(0.2, 1.5, lift), r = it.radius || 0.3 * H / 1.75;
      if (fade <= 0 || k <= 0.01) continue;
      // occlusion right beneath the body
      this.quad(cx, y, cz, 1, 0, r * 2.1, r * 2.1, T.body * k * fade);
      // the shadow of the dominant light
      const reach = Math.min(T.maxReachM, H * 0.45 * f.slope), w = r * (1.5 + f.soft * 0.8);
      if (f.dirness > 0.05) this.quad(cx + f.x * reach * 0.7, y, cz + f.z * reach * 0.7, f.x, f.z, w + reach, w, T.cast * k * fade * f.dirness * (1 - 0.4 * f.soft));
    }
    this.mesh.geometry.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0;
    if (this.n) { this.pos.needsUpdate = this.uv.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.items = []; }
}
