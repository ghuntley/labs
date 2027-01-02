// Baked light: the probe volume of a set, the pool of real-time lights, and the lighting of things that move.
import * as THREE from './three.js';
import { If, Loop, float, int, vec3, uniform, texture3D, pmremTexture, normalView, normalWorld, positionViewDirection, cameraWorldMatrix, roughness, luminance, max, mix, dot, isolate, smoothstep } from '../vendor/three.tsl.js';
import { lumJS, clamp, sstep, rgb, pack } from './common.js';

// Rolls off the brightness of one L1 record in place, keeping its direction and hue.
export function tameSH(d, o, knee = 5) {
  const l = lumJS(d[o], d[o + 1], d[o + 2]); if (l <= knee) return;
  const over = l - knee, k = (knee + over / (1 + over / (knee * 1.5))) / l;
  for (let i = 0; i < 12; i++) d[o + i] *= k;
}

// L1 spherical harmonics: irradiance(n) = c0 + cx n.x + cy n.y + cz n.z
export class Probes {
  constructor(meta, buf) {
    this.min = new THREE.Vector3(...meta.min); this.max = new THREE.Vector3(...meta.max); this.dims = meta.dims;
    const h = new Uint16Array(buf), n = h.length / 13; this.n = n;
    this.data = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) { const v = THREE.DataUtils.fromHalfFloat(h[i]); this.data[i] = Number.isFinite(v) ? v : 0; }
    // the same ceiling the bake puts on lightmaps, for probes that sit right beside a lamp
    for (let i = 0; i < n; i++) tameSH(this.data, i * 13);
    this.offset = 0; this.wrap = 0; // set.scroll: world z = probe z + offset
    this.size = this.max.clone().sub(this.min); this.cell = this.size.clone().divide(new THREE.Vector3(...this.dims));
    // four stacked slabs in one 3D texture: c0+sun, cx, cy, cz
    const [X, Y, Z] = this.dims, out = new Uint16Array(n * 16);
    for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) {
      const o = (s * n + i) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = THREE.DataUtils.toHalfFloat(this.data[i * 13 + s * 3 + c]); out[o + 3] = s ? 0 : THREE.DataUtils.toHalfFloat(this.data[i * 13 + 12]);
    }
    this.tex = new THREE.Data3DTexture(out, X, Y, Z * 4); this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.HalfFloatType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    const L = new Float32Array(n); let sun = 0; const mean = [0, 0, 0];
    for (let i = 0; i < n; i++) { const d = this.data, o = i * 13; L[i] = lumJS(d[o], d[o + 1], d[o + 2]); sun += d[o + 12]; mean[0] += d[o]; mean[1] += d[o + 1]; mean[2] += d[o + 2]; }
    L.sort();
    this.stats = { p10: L[Math.floor(n * 0.1)] || 0, median: L[n >> 1] || 0, p90: L[Math.floor(n * 0.9)] || 0, sun: sun / Math.max(n, 1), mean: mean.map(v => v / Math.max(n, 1)) };
  }
  // Median brightness of the probes inside the walkable rectangles.
  measure(walk) {
    const [X, Y, Z] = this.dims, L = []; let sun = 0;
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      const px = this.min.x + (x + 0.5) * this.cell.x, py = this.min.y + (y + 0.5) * this.cell.y, pz = this.min.z + (z + 0.5) * this.cell.z;
      if (py > this.min.y + 3 || !walk.some(r => px > r[0] && px < r[2] && pz > r[1] && pz < r[3])) continue;
      const o = ((z * Y + y) * X + x) * 13; L.push(lumJS(this.data[o], this.data[o + 1], this.data[o + 2])); sun += this.data[o + 12];
    }
    if (L.length < 4) return this.stats;
    L.sort((a, b) => a - b); const n = L.length;
    return Object.assign(this.stats, { p10: L[Math.floor(n * 0.1)], median: L[n >> 1], p90: L[Math.floor(n * 0.9)], sun: sun / n });
  }
  localZ(z) { if (!this.wrap) return z; const a = this.min.z; return a + ((((z - this.offset - a) % this.wrap) + this.wrap) % this.wrap); }
  // -> { sh: Float32Array(12), sun }
  sample(p, out = { sh: new Float32Array(12), sun: 1 }) {
    const [X, Y, Z] = this.dims, f = (v, a, b, n) => Math.min(n - 1, Math.max(0, (v - a) / (b - a) * n - 0.5));
    const x = f(p.x, this.min.x, this.max.x, X), y = f(p.y, this.min.y, this.max.y, Y);
    let z, z0, z1;
    if (this.wrap) { z = ((this.localZ(p.z) - this.min.z) / this.size.z * Z - 0.5 + Z) % Z; z0 = Math.floor(z) % Z; z1 = (z0 + 1) % Z; }
    else { z = f(p.z, this.min.z, this.max.z, Z); z0 = Math.floor(z); z1 = Math.min(Z - 1, z0 + 1); }
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, fz = z - Math.floor(z);
    const x1 = Math.min(X - 1, x0 + 1), y1 = Math.min(Y - 1, y0 + 1);
    out.sh.fill(0); out.sun = 0;
    for (let k = 0; k < 8; k++) {
      const w = (k & 1 ? fx : 1 - fx) * (k & 2 ? fy : 1 - fy) * (k & 4 ? fz : 1 - fz); if (!w) continue;
      const i = (((k & 4 ? z1 : z0) * Y + (k & 2 ? y1 : y0)) * X + (k & 1 ? x1 : x0)) * 13;
      for (let j = 0; j < 12; j++) out.sh[j] += this.data[i + j] * w;
      out.sun += this.data[i + 12] * w;
    }
    return out;
  }
  // World position -> position in the baked volume.
  local(p) {
    if (!this.wrapU) return p;
    const a = this.min.z;
    return vec3(p.x, p.y, p.z.sub(this.wrapU).sub(a).div(this.wrap).fract().mul(this.wrap).add(a));
  }
  enableWrap(len, u) { this.wrap = len; this.wrapU = u; }
  // TSL: { c0, cx, cy, cz, sun } at a world position
  nodes(p = positionWorld, only0 = false) {
    const Z = this.dims[2], q = this.local(p).sub(vec3(...this.min.toArray())).div(vec3(...this.size.toArray())).clamp(0, 1).toVar();
    const z = q.z.mul(Z).clamp(0.5, Z - 0.5);
    const at = s => texture3D(this.tex, vec3(q.x, q.y, z.add(s * Z).div(Z * 4))).level(0);
    const a = at(0);
    if (only0) return { c0: a.rgb, sun: a.a };
    return { c0: a.rgb, sun: a.a, cx: at(1).rgb, cy: at(2).rgb, cz: at(3).rgb };
  }
  dispose() { this.tex.dispose(); }
}

export const shIrradiance = (s, n = normalWorld) => max(s.c0.add(s.cx.mul(n.x)).add(s.cy.mul(n.y)).add(s.cz.mul(n.z)), vec3(0));

// Uniform-driven SH for one moving object.
export function objectLight() {
  const u = { c0: uniform(new THREE.Vector3(0.5, 0.5, 0.5)), cx: uniform(new THREE.Vector3()), cy: uniform(new THREE.Vector3()), cz: uniform(new THREE.Vector3()), sun: uniform(1),
    keyDir: uniform(new THREE.Vector3(0, 1, 0)), key: uniform(new THREE.Vector3()), rim: uniform(new THREE.Vector3()), rimDir: uniform(new THREE.Vector3(0, 0.5, -1)),
    fillDir: uniform(new THREE.Vector3(0, 0, 1)), fill: uniform(new THREE.Vector3()), misc: uniform(new THREE.Vector4(0, 1, 0, 0)) };
  u.set = s => { const a = s.sh; u.c0.value.set(a[0], a[1], a[2]); u.cx.value.set(a[3], a[4], a[5]); u.cy.value.set(a[6], a[7], a[8]); u.cz.value.set(a[9], a[10], a[11]); u.sun.value = s.sun; };
  return u;
}

// Reflections only: diffuse light comes from the bake. `k` scales reflections to the local light level.
class EnvOnly extends THREE.LightingNode {
  constructor(env, k) { super(); this.env = env; this.k = k; }
  setup(builder) {
    const r2 = roughness.mul(roughness);
    const r = mix(positionViewDirection.negate().reflect(normalView), normalView, r2.mul(r2)).normalize().transformDirection(cameraWorldMatrix);
    builder.context.radiance.addAssign(isolate(pmremTexture(this.env, r, roughness).mul(this.k)));
  }
}
// Lights a standard node material with baked irradiance instead of scene.environment.
export function useBaked(mat, irradiance, env, gain = 1) {
  const irr = vec3(irradiance);
  mat.lightMapNode = irr;
  const k = env ? luminance(irr).div(Math.PI * Math.max(env.userData.mean || 1, 1e-4)).clamp(0.05, 3).mul(gain) : null;
  const node = env ? new EnvOnly(env, k) : null;
  mat.envNode = k; // takes part in the program cache key
  mat.setupEnvironment = () => node;
  return mat;
}

// ------------------------------------------------------------------ real-time lights
// A fixed number of slots, refilled each frame with the lights that matter most to the camera,
// so that lights come and go without recompiling a shader.
//   P: position, range    C: colour, diffuse weight (0 = highlight of a baked light)
//   D: direction, cos of outer cone (-2 omni)    E: cos of inner cone, radius², shadow slot, haze weight
export class LightPool {
  constructor(max, shadows = 0) {
    this.max = Math.max(1, max); this.list = new Set(); this.active = [];
    [this.P, this.C, this.D, this.E] = pack([this.max, this.max, this.max, this.max]);
    this.count = uniform(0, 'int');
    this.full = uniform(0, 'int'); // the first `full` slots give diffuse light
  }
  add(l) {
    const o = { pos: new THREE.Vector3(), color: new THREE.Color(1, 1, 1), power: 1, range: 10, dir: null, cosOut: -2, cosIn: 1, radius: 0.1, diffuse: 1, vol: 1, shadow: -1, on: true, prio: 0, ...l };
    this.list.add(o); return o;
  }
  remove(o) { this.list.delete(o); }
  update(cam) {
    const eye = _e.setFromMatrixPosition(cam.matrixWorld), fwd = cam.getWorldDirection(_fw), c = [];
    for (const l of this.list) {
      l.sync?.();
      if (!l.on || l.power <= 0) continue;
      const w = lumJS(l.color.r, l.color.g, l.color.b) * l.power; if (w <= 1e-5) continue;
      _d.subVectors(l.pos, eye); const d = _d.length();
      if (_d.dot(fwd) < -l.range) continue;
      const near = Math.max(d - l.range * 0.5, 1);
      l.score = (w / (near * near)) * (l.diffuse > 0 ? 4 : 1) * (l.was ? 1.3 : 1) + l.prio;
      c.push(l);
    }
    for (const l of this.list) l.was = false;
    c.sort((a, b) => b.score - a.score); c.length = Math.min(c.length, this.max);
    c.sort((a, b) => (b.diffuse > 0) - (a.diffuse > 0));
    let full = 0;
    c.forEach((l, i) => {
      l.was = true; if (l.diffuse > 0) full++;
      this.P.arr[i].set(l.pos.x, l.pos.y, l.pos.z, l.range);
      this.C.arr[i].set(l.color.r * l.power, l.color.g * l.power, l.color.b * l.power, l.diffuse);
      if (l.dir) this.D.arr[i].set(l.dir.x, l.dir.y, l.dir.z, l.cosOut); else this.D.arr[i].set(0, -1, 0, -2);
      this.E.arr[i].set(l.cosIn, Math.max(l.radius * l.radius, 0.02), l.shadow, l.vol);
    });
    this.count.value = c.length; this.full.value = full; this.active = c;
  }
  // Calls fn({L, col, diffuse, d2, i}) for every light that reaches P.
  each(P, fn, onlyFull = false, keys = null) {
    Loop({ start: int(0), end: onlyFull ? this.full : this.count, type: 'int', condition: '<', name: 'li' }, ({ li }) => {
      const p = this.P.at(li).toVar(), v = p.xyz.sub(P).toVar(), d2 = dot(v, v).toVar(), r2 = p.w.mul(p.w);
      If(d2.lessThan(r2), () => {
        const c = this.C.at(li).toVar(), D = this.D.at(li).toVar(), E = this.E.at(li).toVar();
        const L = v.div(max(d2.sqrt(), 1e-4)).toVar();
        const k = d2.div(r2), w = k.mul(k).oneMinus().saturate().toVar(); w.mulAssign(w);
        w.mulAssign(smoothstep(D.w, max(E.x, D.w.add(1e-3)), dot(L.negate(), D.xyz)));
        const col = c.rgb.mul(w).div(d2.add(E.y)).toVar();
        if (keys) If(E.z.greaterThan(-0.5), () => { col.mulAssign(keys.sample(E.z, P)); });
        fn({ L, col, diffuse: c.w, d2, E, i: li });
      });
    });
  }
}
const _e = new THREE.Vector3(), _fw = new THREE.Vector3(), _d = new THREE.Vector3();

// Describes a light of the bake in the pool's terms.
export function fromMeta(l, gain = 1) {
  const o = { color: new THREE.Color(), power: 1, radius: Math.max(l.radius ?? 0.05, 0.05), meta: l };
  let c = (l.color || [1, 1, 1]).map(v => v * gain), pos = l.pos || [0, 0, 0];
  if (l.type === 'tube' && l.a && l.b) { pos = l.a.map((v, i) => (v + l.b[i]) / 2); o.radius = Math.max(0.2, Math.hypot(l.a[0] - l.b[0], l.a[1] - l.b[1], l.a[2] - l.b[2]) * 0.35); }
  if (l.type === 'rect' && l.u && l.v) {
    const n = new THREE.Vector3(...l.u).cross(new THREE.Vector3(...l.v)), A = 4 * n.length();
    c = c.map(v => v * A); o.radius = Math.sqrt(A * 0.3); o.dir = l.dir ? new THREE.Vector3(...l.dir).normalize() : n.normalize(); o.cosOut = -0.1; o.cosIn = 0.9;
    if (l.two) o.dir = null;
  }
  if (l.type === 'spot') {
    const d = l.dir || (l.at ? l.at.map((v, i) => v - pos[i]) : [0, -1, 0]), cone = l.cone || 60, inner = l.inner ?? cone * 0.5;
    o.dir = new THREE.Vector3(...d).normalize(); o.cosOut = Math.cos(cone * Math.PI / 360); o.cosIn = Math.cos(Math.min(inner, cone - 0.5) * Math.PI / 360);
  }
  const peak = Math.max(c[0], c[1], c[2], 1e-5);
  o.color.setRGB(c[0] / peak, c[1] / peak, c[2] / peak); o.power = peak; o.pos = new THREE.Vector3(...pos);
  o.range = l.range || clamp(Math.sqrt(peak / 0.03), 3, 30);
  return o;
}

// Irradiance a pool light would deliver at p, facing it.
export function lightAt(l, p, out) {
  _d.subVectors(l.pos, p); const d2 = _d.lengthSq(), r2 = l.range * l.range; if (d2 >= r2) return 0;
  const d = Math.sqrt(d2) || 1e-3; _d.divideScalar(d);
  let w = 1 - (d2 / r2) ** 2; w *= w;
  if (l.dir) w *= sstep(l.cosOut, Math.max(l.cosIn, l.cosOut + 1e-3), -_d.dot(l.dir));
  const k = w * l.power / (d2 + Math.max(l.radius * l.radius, 0.02));
  if (out) { out.dir.copy(_d); out.col[0] = l.color.r * k; out.col[1] = l.color.g * k; out.col[2] = l.color.b * k; }
  return lumJS(l.color.r, l.color.g, l.color.b) * k;
}

export function makeHandle(pool, { pos, color = 0xffffff, power = 5, range, radius = 0.15, vol = 1 } = {}) {
  const c = rgb(color);
  const l = pool.add({ color: new THREE.Color(c[0], c[1], c[2]), power: +power || 0, range: range || clamp(Math.sqrt(Math.max(+power || 1, 0.01) / 0.02), 2, 40), radius, vol, prio: 1, fx: true });
  const put = p => { if (!p) return; if (Array.isArray(p)) l.pos.fromArray(p); else l.pos.set(p.x, p.y, p.z); };
  put(pos);
  return { light: l, set(pw, p) { if (pw !== undefined && pw !== null) l.power = Math.max(0, +pw || 0); put(p); return this; }, stop() { pool.remove(l); } };
}
