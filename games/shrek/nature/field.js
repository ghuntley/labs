// Pure helpers over a terrain: fast path distance, water coverage, paint masks and placement rules.
import { clamp, toSegment, fbm, noise } from '../engine/math.js';

export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Signed distance-like coverage of a region spec. Returns 0..1 inside with a soft edge.
// region: { area:[x0,z0,x1,z1] } | { disc:[x,z,r] } | { at:[x,z], r } | { ring:[x,z,r0,r1] } | { path:[[x,z]..], width } | { poly:[[x,z]..] }
export function regionDist(s, x, z) {
  if (s.area) { const [a, b, c, d] = s.area; return Math.max(a - x, x - c, b - z, z - d); }
  const disc = s.disc || (s.at && s.r !== undefined ? [s.at[0], s.at[s.at.length - 1], s.r] : null) || s.circle;
  if (disc) return Math.hypot(x - disc[0], z - disc[1]) - disc[2];
  if (s.ring) { const d = Math.hypot(x - s.ring[0], z - s.ring[1]); return Math.max(s.ring[2] - d, d - s.ring[3]); }
  if (s.path) return polyDist(s.path, x, z).d - (s.width || 3) / 2;
  if (s.poly) return sdPoly(s.poly, x, z);
  if (s.ellipse) { const [cx, cz, rx, rz] = s.ellipse; return (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz); }
  return -1e9;
}
export const regionMask = (s, x, z, edge = s.edge ?? 1.5) => (edge <= 0 ? (regionDist(s, x, z) <= 0 ? 1 : 0) : smooth(edge * .5, -edge * .5, regionDist(s, x, z)));

export function polyDist(pts, x, z) {
  let best = { d: Infinity, i: 1, t: 0, s: 0 }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[b.length - 1] - a[a.length - 1]), r = toSegment(x, z, a, b);
    if (r.d < best.d) best = { d: r.d, i, t: r.t, s: acc + r.t * l };
    acc += l;
  }
  return best;
}
function sdPoly(P, x, z) {
  let d = Infinity, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i]; d = Math.min(d, toSegment(x, z, a, b).d);
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? -d : d;
}
export function regionBox(s, dflt) {
  if (s.area) return s.area;
  const disc = s.disc || (s.at && s.r !== undefined ? [s.at[0], s.at[s.at.length - 1], s.r] : null) || s.circle;
  if (disc) return [disc[0] - disc[2], disc[1] - disc[2], disc[0] + disc[2], disc[1] + disc[2]];
  if (s.ring) return [s.ring[0] - s.ring[3], s.ring[1] - s.ring[3], s.ring[0] + s.ring[3], s.ring[1] + s.ring[3]];
  if (s.ellipse) return [s.ellipse[0] - s.ellipse[2], s.ellipse[1] - s.ellipse[3], s.ellipse[0] + s.ellipse[2], s.ellipse[1] + s.ellipse[3]];
  const pts = s.path || s.poly || s.points?.map(p => [p[0], p[p.length === 2 ? 1 : 2]]);
  if (pts?.length) { const w = s.path ? (s.width || 3) / 2 + (s.offset || 0) : 0, xs = pts.map(p => p[0]), zs = pts.map(p => p[p.length - 1]); return [Math.min(...xs) - w, Math.min(...zs) - w, Math.max(...xs) + w, Math.max(...zs) + w]; }
  return dflt;
}

// Height of a water surface at (x, z), or null outside it.
export function waterLevel(w, x, z, T) {
  if (w.kind === 'waterfall') return null;
  if (w.path) {
    const r = polyDist(w.path, x, z); if (r.d > (w.width || 4) / 2) return null;
    return pathY(w, r, T);
  }
  if (regionDist(w, x, z) > 0) return null;
  return w.y ?? 0;
}
export function pathY(w, r, T) {
  const a = w.path[r.i - 1], b = w.path[r.i];
  if (a.length === 3 && b.length === 3) return a[1] + (b[1] - a[1]) * r.t;
  if (w.y !== undefined) return w.y;
  return T ? T.height(a[0] + (b[0] - a[0]) * r.t, a[a.length - 1] + (b[b.length - 1] - a[a.length - 1]) * r.t) + (w.lift ?? .15) : 0;
}

// A raster over the terrain holding everything scattering and shading need.
export class Field {
  constructor(world, def = {}, o = {}) {
    this.world = world; this.def = def; this.T = world?.terrain || null;
    const T = this.T, b = def.bounds || world?.bounds || [-50, -10, -50, 50, 30, 50];
    [this.x0, this.z0, this.w, this.d] = T ? [T.x0, T.z0, T.w, T.d] : [b[0], b[2], b[3] - b[0], b[5] - b[2]];
    this.floor = world?.floor ?? def.floor ?? 0;
    const n = o.res || 256, k = n / Math.max(this.w, this.d);
    this.nx = Math.max(8, Math.round(this.w * k)); this.nz = Math.max(8, Math.round(this.d * k)); this.cell = this.w / this.nx;
    const N = this.nx * this.nz;
    this.h = new Float32Array(N); this.path = new Float32Array(N).fill(99); this.wet = new Float32Array(N).fill(-99); this.block = new Float32Array(N); this.shade = new Float32Array(N);
    this.waters = (o.water || def.water || world?.water || []).filter(w => w.kind !== 'waterfall');
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = this.height(this.cx(i), this.cz(j));
    // a sunken path that carries a stream is its bed
    const isBed = s => s.paint === undefined && (s.y !== undefined || s.path[0].length === 3) && this.waters.some(w => w.path && w.kind !== 'lava' && s.path.every(p => polyDist(w.path, p[0], p[p.length - 1]).d < (w.width || 4) / 2));
    this.paths = (T?.def.shapes || []).filter(s => s.path && s.paint !== false && !isBed(s));
    for (const s of this.paths) this.stampPath(s.path, (s.width || 3) / 2, 6);
    for (const w of this.waters) this.each(regionBox(w, [this.x0, this.z0, this.x0 + this.w, this.z0 + this.d]), 8, (c, x, z) => {
      // wet = water level minus ground, extended a little past the shore for bank effects
      let y;
      if (w.path) { const r = polyDist(w.path, x, z), hw = (w.width || 4) / 2, e = r.d - hw; if (e > 6 + hw) return; y = pathY(w, r, T); const spill = T && w.depth === undefined && this.h[c] < y ? Math.min(hw * .8, 6) : 0; y -= Math.max(0, e - spill) * .5; }
      else { const e = regionDist(w, x, z); if (e > 6) return; y = (w.y ?? 0) - Math.max(0, e) * .5; }
      this.wet[c] = Math.max(this.wet[c], y - this.h[c]);
    });
  }
  cx(i) { return this.x0 + (i + .5) * this.cell; }
  cz(j) { return this.z0 + (j + .5) * (this.d / this.nz); }
  height(x, z) { return this.T ? this.T.height(x, z) : this.floor ?? 0; }
  each(box, pad, fn) {
    const cz = this.d / this.nz;
    const i0 = clamp(Math.floor((box[0] - pad - this.x0) / this.cell), 0, this.nx - 1), i1 = clamp(Math.ceil((box[2] + pad - this.x0) / this.cell), 0, this.nx - 1);
    const j0 = clamp(Math.floor((box[1] - pad - this.z0) / cz), 0, this.nz - 1), j1 = clamp(Math.ceil((box[3] + pad - this.z0) / cz), 0, this.nz - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * this.nx + i, this.cx(i), this.cz(j));
  }
  stampPath(pts, hw, pad) {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], az = a[a.length - 1], bz = b[b.length - 1];
      this.each([Math.min(a[0], b[0]), Math.min(az, bz), Math.max(a[0], b[0]), Math.max(az, bz)], hw + pad, (c, x, z) => { const d = toSegment(x, z, a, b).d - hw; if (d < this.path[c]) this.path[c] = d; });
    }
  }
  at(arr, x, z) {
    const fx = clamp((x - this.x0) / this.cell - .5, 0, this.nx - 1.001), fz = clamp((z - this.z0) / (this.d / this.nz) - .5, 0, this.nz - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, c = j * this.nx + i;
    return (arr[c] * (1 - u) + arr[c + 1] * u) * (1 - v) + (arr[c + this.nx] * (1 - u) + arr[c + this.nx + 1] * u) * v;
  }
  pathDist(x, z) { return this.at(this.path, x, z); }     // metres outside the nearest path edge (negative inside)
  depth(x, z) { return this.at(this.wet, x, z); }         // water depth; negative is height above the nearest water
  slope(x, z) { return this.T ? 1 - this.T.normal(x, z)[1] : 0; }
  inside(x, z, m = 0) { return x > this.x0 + m && z > this.z0 + m && x < this.x0 + this.w - m && z < this.z0 + this.d - m; }
  stamp(arr, x, z, r, v = 1, soft = .5) { this.each([x - r, z - r, x + r, z + r], 0, (c, px, pz) => { const k = smooth(r, r * (1 - soft), Math.hypot(px - x, pz - z)) * v; if (k > arr[c]) arr[c] = k; }); }

  // Marks colliders, props, marks and avoid zones as occupied.
  occupy(avoid = []) {
    const W = this.world, def = this.def;
    this.avoid = []; this.keep = [];
    for (const a of avoid) { const s = Array.isArray(a) ? (a.length === 3 ? { disc: a } : { area: a }) : a; this.avoid.push(s); }
    for (const k in def.marks || {}) { const m = def.marks[k], p = Array.isArray(m) ? m : m.at; if (p) this.keep.push([p[0], p[p.length === 2 ? 1 : 2]]); }
    this.cols = (W?.list || []).filter(c => !c.off && !c.src.ghost && c.tag !== 'ceiling');
    for (const c of this.cols) {
      const g = this.height(c.x, c.z); if (c.y0 > g + 2.5 || c.y1 < g - .5) continue;
      this.each([c.x - c.reach, c.z - c.reach, c.x + c.reach, c.z + c.reach], 1, (i, x, z) => { const d = colDist(c, x, z); const k = smooth(.6, -.2, d); if (k > this.block[i]) this.block[i] = k; });
    }
    for (const s of this.avoid) if (s.bare) this.each(regionBox(s, [0, 0, 0, 0]), 1, (i, x, z) => { this.block[i] = Math.max(this.block[i], regionMask(s, x, z, 1)); });
  }
  // Is (x, z) free for something of radius r?
  free(x, z, r = .5, o = {}) {
    if (!o.anywhere) {
      if (!o.onPath && this.pathDist(x, z) < (o.pathGap ?? r)) return false;
      for (const s of this.avoid || []) if (regionDist(s, x, z) < r * .5) return false;
      const gap = o.markGap ?? 0; if (gap) for (const k of this.keep || []) if (Math.hypot(k[0] - x, k[1] - z) < gap + r) return false;
      if (this.world && !o.ignoreColliders) {
        const g = this.height(x, z);
        for (const c of this.world.near(x, z, r + .5)) { if (c.src.ghost || c.tag === 'ceiling' || c.y0 > g + (o.tall || 2) || c.y1 < g - .3) continue; if (colDist(c, x, z) < r + (o.colGap ?? .2)) return false; }
      }
    }
    return true;
  }
}
export function colDist(c, x, z) {
  const dx = x - c.x, dz = z - c.z;
  if (c.k === 'cyl') return Math.hypot(dx, dz) - c.r;
  const lx = Math.abs(dx * c.c - dz * c.s) - c.hx, lz = Math.abs(dx * c.s + dz * c.c) - c.hz;
  return lx > 0 || lz > 0 ? Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) : Math.max(lx, lz);
}
export { fbm, noise };

// Distance in metres from where play happens (marks, paths, clearings), on a coarse raster.
export function roamDistance(field, regions = [], centre, clearR = 0, cell = 4) {
  const nx = Math.max(2, Math.ceil(field.w / cell)), nz = Math.max(2, Math.ceil(field.d / cell)), D = new Float32Array(nx * nz);
  const paths = (field.paths || []).map(s => ({ path: s.path.map(p => [p[0], p[p.length - 1]]), width: s.width || 3 }));
  const all = [...regions, ...paths], keep = field.keep || [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = field.x0 + (i + .5) * cell, z = field.z0 + (j + .5) * cell;
    let d = centre ? Math.hypot(x - centre[0], z - centre[1]) - clearR : 1e9;
    for (const k of keep) d = Math.min(d, Math.hypot(x - k[0], z - k[1]) - 4);
    for (const r of all) if (d > 0) d = Math.min(d, regionDist(r, x, z));
    D[j * nx + i] = Math.max(0, d);
  }
  return (x, z) => D[clamp(Math.floor((z - field.z0) / cell), 0, nz - 1) * nx + clamp(Math.floor((x - field.x0) / cell), 0, nx - 1)];
}
