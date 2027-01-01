// Lamps. Each draw gets the handful of lights that reach it; everything
// else arrives as baked bounce so the far tunnel never goes flat black.
import * as THREE from 'three';
import * as M from '../mine.js';

export const QUALITY = {
  high: { name: 'High', dpr: 1.5, maxL: 6, step: 0.25, tex: 1024, post: true, bloom: 5, msaa: 4, dust: 900, lightsDyn: 3, shadow: true, scale: 1 },
  medium: { name: 'Medium', dpr: 1, maxL: 5, step: 0.3, tex: 1024, post: true, bloom: 4, msaa: 0, dust: 500, lightsDyn: 2, scale: 1 },
  low: { name: 'Low', dpr: 0.8, maxL: 4, step: 0.36, tex: 512, post: true, bloom: 3, msaa: 0, dust: 220, lightsDyn: 1, cheap: false, scale: 1 },
  minimal: { name: 'Minimal', dpr: 0.5, maxL: 3, step: 0.5, tex: 256, post: false, bloom: 0, msaa: 0, dust: 60, lightsDyn: 0, cheap: true, scale: 1 },
};

export function makeLight(x, y, z, color, power, range, o = {}) {
  const c = new THREE.Color(color);
  return { x, y, z, r: c.r * power, g: c.g * power, b: c.b * power, power, range, base: [c.r * power, c.g * power, c.b * power],
    dx: 0, dy: -1, dz: 0, outer: -2, inner: 1, flicker: 0, seed: Math.random() * 100, on: 1, k: 1, ...o };
}

// Is the straight line between two plan points inside the workings?
export function clear(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.6);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (M.sdf(ax + (bx - ax) * t, az + (bz - az) * t) > 0.35) return false;
  }
  return true;
}

export class Rig {
  constructor(maxL) {
    this.maxL = maxL;
    this.fixed = [];
    this.moving = [];
    // bounce grid
    const B = M.BOUNDS;
    this.res = 1;
    this.gw = Math.ceil(B.x1 - B.x0) + 1; this.gh = Math.ceil(B.z1 - B.z0) + 1;
    this.grid = new Float32Array(this.gw * this.gh * 3);
  }
  add(l) { this.fixed.push(l); return l; }
  // Soft, wide irradiance that stands in for interreflection and far lamps.
  bakeGrid() {
    const B = M.BOUNDS, g = this.grid;
    g.fill(0);
    for (const l of this.fixed) {
      if (l.noBake) continue;
      const R = l.range * 1.7;
      for (let j = Math.max(0, Math.floor(l.z - R - B.z0)); j <= Math.min(this.gh - 1, l.z + R - B.z0); j++)
        for (let i = Math.max(0, Math.floor(l.x - R - B.x0)); i <= Math.min(this.gw - 1, l.x + R - B.x0); i++) {
          const x = B.x0 + i, z = B.z0 + j, d = Math.hypot(x - l.x, z - l.z);
          if (d > R || M.sdf(x, z) > 1.5) continue;
          let vis = 1;
          if (d > 2 && !clear(l.x, l.z, x, z)) vis = 0.25;
          const k = (1 - d / R) ** 2 * vis * 0.022 * (l.bakeK ?? 1);
          const o = (j * this.gw + i) * 3;
          g[o] += l.base[0] * k; g[o + 1] += l.base[1] * k; g[o + 2] += l.base[2] * k;
        }
    }
  }
  bounce(x, z, out = [0, 0, 0]) {
    const B = M.BOUNDS;
    const fx = Math.min(this.gw - 1.001, Math.max(0, x - B.x0)), fz = Math.min(this.gh - 1.001, Math.max(0, z - B.z0));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = (j * this.gw + i) * 3, w = this.gw * 3;
    for (let c = 0; c < 3; c++) {
      const g = this.grid;
      out[c] = (g[o + c] * (1 - u) + g[o + 3 + c] * u) * (1 - v) + (g[o + w + c] * (1 - u) + g[o + w + 3 + c] * u) * v;
    }
    return out;
  }
  // Fixed lights touching a box, strongest first.
  touching(box) {
    const c = box.getCenter(new THREE.Vector3()), out = [];
    for (const l of this.fixed) {
      const p = new THREE.Vector3(l.x, l.y, l.z);
      const d = box.distanceToPoint(p);
      if (d < l.range) out.push({ l, s: d + p.distanceTo(c) * 0.3 - l.power * 0.05 });
    }
    return out.sort((a, b) => a.s - b.s).map((e) => e.l);
  }
  uniforms() {
    const arr = () => Array.from({ length: this.maxL }, () => new THREE.Vector4());
    return { uLP: { value: arr() }, uLC: { value: arr() }, uLD: { value: arr() }, uLN: { value: 0 } };
  }
  // Fill a uniform block. `fixed` is a precomputed candidate list or null to search.
  assign(u, x, y, z, radius, fixed, maxMoving = 3) {
    let n = 0;
    const put = (l, k = 1) => {
      u.uLP.value[n].set(l.x, l.y, l.z, l.range);
      const s = l.k * l.on * k;
      u.uLC.value[n].set(l.base[0] * s, l.base[1] * s, l.base[2] * s, l.outer);
      u.uLD.value[n].set(l.dx, l.dy, l.dz, l.inner);
      n++;
    };
    let mv = 0;
    for (const l of this.moving) {
      if (mv >= maxMoving || n >= this.maxL - 1) break;
      if (l.on <= 0.01) continue;
      if (Math.hypot(l.x - x, l.y - y, l.z - z) > l.range + radius) continue;
      put(l); mv++;
    }
    let list = fixed;
    if (!list) {
      list = this._tmp || (this._tmp = []);
      list.length = 0;
      for (const l of this.fixed) {
        if (l.on <= 0.01) continue;
        const d = Math.hypot(l.x - x, l.y - y, l.z - z);
        if (d < l.range + radius) { l._s = d / l.range - l.power * 0.01; list.push(l); }
      }
      list.sort((a, b) => a._s - b._s);
    }
    for (const l of list) {
      if (n >= this.maxL) break;
      if (l.on > 0.01) put(l);
    }
    u.uLN.value = n;
  }
}
