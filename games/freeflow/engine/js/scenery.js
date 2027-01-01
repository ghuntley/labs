// Procedural geometry for terrain and breakable props.
import { makeNoise, rng, smooth, lerp, clamp } from './noise.js';
import { computeNormals } from './mesh.js';
import { hex } from './math.js';

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; this.count = 0; this.seg = [-1, 0]; }
  v(p, n, c, m) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2], m); this.s.push(this.seg[0], this.seg[1]); return this.count++; }
  /** grid surface with computed normals */
  surf(nu, nv, fn, col, mat, { wrap = true, flip = false, facet = 0, radial = null } = {}) {
    const P = [], base = this.count;
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) P.push(fn(x / nu, y / nv));
    const at = (x, y) => P[clamp(y, 0, nv) * (nu + 1) + (wrap ? (x + nu) % nu : clamp(x, 0, nu))];
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) {
      let a = at(x - 1, y), b = at(x + 1, y); const c = at(x, y - 1), d = at(x, y + 1);
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-6) { const yy = y === 0 ? 1 : y - 1; a = at(x - 1, yy); b = at(x + 1, yy); }
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = (Math.hypot(...n) || 1) * (flip ? -1 : 1);
      const cc = typeof col === 'function' ? col(x / nu, y / nv) : col;
      if (radial) { const q = at(x, y), r = [q[0] - radial[0], q[1] - radial[1] + radial[3], q[2] - radial[2]], rl = Math.hypot(...r) || 1; n = [r[0] / rl * 0.7 + n[0] / l * 0.3, r[1] / rl * 0.7 + n[1] / l * 0.3, r[2] / rl * 0.7 + n[2] / l * 0.3]; this.v(q, n, cc, mat); continue; }
      this.v(at(x, y), [n[0] / l, n[1] / l, n[2] / l], cc, mat);
    }
    if (facet) { // split every quad so rock reads as broken planes
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
        const a = y * (nu + 1) + x, q = [a, a + 1, a + nu + 2, a + nu + 1];
        const A = P[q[0]], B = P[q[1]], C = P[q[2]], D = P[q[3]];
        const u = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], v = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
        const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], fl = Math.hypot(...f) || 1;
        const ids = q.map(k => { const o = (base + k) * 3, c = (base + k) * 4; const m = [0, 1, 2].map(i => lerp(this.n[o + i], f[i] / fl, facet)), ml = Math.hypot(...m) || 1; return this.v(P[k], m.map(z => z / ml), [this.c[c], this.c[c + 1], this.c[c + 2]], mat); });
        this.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
      }
      return;
    }
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const a = base + y * (nu + 1) + x, b = a + 1, c = a + nu + 1, d = c + 1; flip ? this.i.push(a, c, d, a, d, b) : this.i.push(a, b, d, a, d, c); }
  }
  /** lathe: profile [[r,y],...] bottom to top; disp(angle,y,r)->scale */
  lathe(cx, cy, cz, prof, nu, col, mat, disp) {
    this.surf(nu, prof.length - 1, (u, v) => { const [r, y] = prof[Math.round(v * (prof.length - 1))], a = u * Math.PI * 2, k = disp ? disp(a, y, r) : 1; return [cx + Math.cos(a) * r * k, cy + y, cz - Math.sin(a) * r * k]; }, col, mat);
  }
  blob(c, r, nu, nv, col, mat, disp, o) {
    this.surf(nu, nv, (u, v) => { const th = (1 - v) * Math.PI, ph = u * Math.PI * 2, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), -Math.sin(th) * Math.sin(ph)], k = disp ? disp(d) : 1; return [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k]; }, col, mat, o);
  }
  box(c, h, yaw, col, mat, top = 1) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), T = (x, y, z) => { const k = y > 0 ? top : 1; x *= h[0] * k; z *= h[2] * k; return [c[0] + x * cs + z * sn, c[1] + y * h[1], c[2] - x * sn + z * cs]; };
    const F = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
    for (const [n, u, v] of F) {
      const wn = [n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs];
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.v(T(n[0] + u[0] * a + v[0] * b, n[1] + u[1] * a + v[1] * b, n[2] + u[2] * a + v[2] * b), wn, col, mat));
      this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  arrays() { return { pos: new Float32Array(this.p), nrm: new Float32Array(this.n), col: new Float32Array(this.c), seg: new Float32Array(this.s), index: new Uint32Array(this.i) }; }
}

/** One merged mesh for every prop; vertices carry (prop, segment). */
export function buildPropGeometry(props, groundAt, palette = {}, detail = 1) {
  const G = new Geo(), nz = makeNoise(99);
  const leaf = hex(palette.leaf ?? '#4f8f6a'), bark = hex(palette.bark ?? '#6b5a48'), shell = hex(palette.shell ?? '#e8e4d8'), stone = hex(palette.stone ?? '#b8b0a0');
  props.forEach((p, pi) => {
    const r = rng(p.seed), base = groundAt(p.x, p.z) + p.y, segs = clamp(p.segs | 0, 1, 8), H = p.height, R = p.radius, ox = r() * 100, oz = r() * 100;
    const tint = r.range(0.85, 1.12), col = [tint, tint * r.range(0.96, 1.03), tint * r.range(0.94, 1.04)];
    const nu = Math.round((R > 5 ? 22 : 15) * detail) + 4;
    const lean = [r.range(-1, 1) * H * 0.06, r.range(-1, 1) * H * 0.06];
    const style = p.style ?? p.kind;

    if (['spire', 'mesa', 'hoodoo', 'boulder', 'crystal'].includes(style) || (style === 'pillar' && R > 3)) {
      const prof = t => {
        let k = lerp(1, p.taper, t);
        if (style === 'spire') k = lerp(1.0, 0.55, t) * (t > 0.72 ? lerp(1, 0.35, Math.pow((t - 0.72) / 0.28, 1.3)) : 1) + 0.3 * (1 - smooth(0, 0.15, t));
        if (style === 'mesa') k = lerp(1.3, 1, smooth(0, 0.3, t)) * lerp(1, p.taper, t);
        if (style === 'hoodoo') k = 0.5 + 0.55 * (1 - smooth(0, 0.3, t)) + 0.8 * smooth(0.62, 0.9, t) * (1 - 0.25 * smooth(0.93, 1, t)) + 0.05 * Math.sin(t * 14 + ox);
        if (style === 'boulder') k = Math.sqrt(Math.max(0.02, 1 - ((t - 0.2) / 0.8) ** 2)) * 1.05;
        if (style === 'crystal') k = t < 0.75 ? 1 : (1 - t) / 0.25;
        return k;
      };
      const rough = style === 'crystal' ? 0.1 : style === 'hoodoo' ? 0.16 : style === 'boulder' ? 0.3 : 0.38;
      // Vertical flutes and a few ledges give crags rather than stacked rings.
      const ledges = Array.from({ length: 5 }, () => [r.range(0.12, 0.85), r.range(0.1, 0.24), r() * 6.28]);
      const shape = (a, t) => {
        const ca = Math.cos(a), sa = Math.sin(a), y = t * H;
        const fy = style === 'boulder' ? y * 3 : y;
        let d = 1 + rough * nz(ca * 1.1 + ox + fy * 0.04, sa * 1.1 + oz) + rough * 0.6 * nz(ca * 2.6 + ox, fy * 0.11 + sa * 2.6 + oz) + rough * 0.35 * nz(ca * 5 + ox, fy * 0.4 + sa * 5);
        if (style === 'mesa' || style === 'spire') for (const [lt, la, lang] of ledges) d -= la * smooth(lt, lt + 0.05, t) * smooth(-0.2, 0.8, Math.cos(a - lang)) - la * 0.35;
        return R * prof(t) * d;
      };
      const sides = style === 'crystal' ? 6 : nu, mat = style === 'crystal' ? 3 : 0, cc = style === 'crystal' ? hex(palette.crystal ?? '#48b8ff') : col;
      const rows = Math.max(style === 'boulder' ? 5 : 3, Math.round(clamp(H / segs / 1.8, style === 'boulder' ? 7 : 3, 9) * detail));
      const l = style === 'mesa' ? 0.2 : style === 'boulder' ? 3 : 1.3;
      const P = (u, t, inset = 1) => { const a = u * Math.PI * 2, rr = shape(a, clamp(t, 0, 1)) * inset; return [p.x + Math.cos(a) * rr + lean[0] * t * l, base + t * H, p.z - Math.sin(a) * rr + lean[1] * t * l]; };
      const shade = t => { const k = 0.72 + 0.33 * smooth(0, 0.5, t); return style === 'crystal' ? cc : cc.map(c => c * k); };
      const facet = style === 'hoodoo' || style === 'crystal' ? 0 : 0.3;
      for (let s = 0; s < segs; s++) {
        G.seg = [pi, s];
        const t0 = s === 0 ? -Math.min(0.3, (p.y < 0 ? 4 : 6) / H) : s / segs, t1 = (s + 1) / segs;
        G.surf(sides, rows, (u, v) => P(u, lerp(t0, t1, v)), (u, v) => shade(lerp(t0, t1, v)), mat, { facet });
        // fractured cap, hidden until the segment above breaks away (or the natural top)
        const last = s === segs - 1;
        const jag = last ? (style === 'hoodoo' ? 0.05 : style === 'spire' ? 0.08 : style === 'boulder' ? 0 : 0.03) : 0.25 / segs;
        G.surf(sides, 3, (u, v) => { const q = P(u, t1, 1 - v); const a = u * Math.PI * 2; q[1] += (v > 0 ? (nz(Math.cos(a) * 2 * (1 - v) + ox + s, Math.sin(a) * 2 * (1 - v) + oz) * 0.5 + (last ? 0.6 : 0.1)) * jag * H * Math.min(1, v * 3) : 0); return q; }, last ? shade(1) : cc.map(c => c * 0.8), mat);
      }
      return;
    }
    for (let s = 0; s < segs; s++) {
      G.seg = [pi, s]; const y0 = base + H * s / segs, h = H / segs;
      if (style === 'tree') {
        const top = s === segs - 1, sway = t => [lean[0] * 2 * t + Math.sin(t * 3 + ox) * 0.3, lean[1] * 2 * t];
        const trunkR = Math.min(0.36, R * 0.26);
        const tt = k => (s + k) / segs;
        G.surf(7, 4, (u, v) => { const t = tt(v) * 0.85, a = u * Math.PI * 2, o = sway(t), rr = trunkR * (1.35 - t * 0.8) * (s === 0 && v === 0 ? 1.7 : 1); return [p.x + o[0] + Math.cos(a) * rr, base + t * H - (s === 0 && v === 0 ? 0.5 : 0), p.z + o[1] - Math.sin(a) * rr]; }, bark, 1);
        if (top) {
          const o = sway(0.85), cr = H * 0.22 * r.range(0.85, 1.2), hue = r.range(0.85, 1.15), lc = [leaf[0] * hue, leaf[1] * r.range(0.9, 1.1), leaf[2] * hue];
          const c0 = [p.x + o[0], base + H * 0.85 + cr * 0.55, p.z + o[1]];
          const n = detail > 0.9 ? 9 : detail > 0.5 ? 6 : 3;
          for (let k = 0; k < n; k++) {
            const a = k * 2.4 + ox, el = k ? lerp(-0.3, 1.1, (k * 0.618) % 1) : 0, d = k ? cr * 0.62 : 0, rr = k ? cr * r.range(0.45, 0.62) : cr * 0.85;
            const c = [c0[0] + Math.cos(a) * Math.cos(el) * d, c0[1] + Math.sin(el) * d * 0.8, c0[2] + Math.sin(a) * Math.cos(el) * d];
            G.blob(c, [rr, rr * 0.85, rr], detail > 0.6 ? 8 : 6, detail > 0.6 ? 6 : 4, (u, v) => lc.map(q => q * (0.6 + 0.55 * clamp(0.5 + (c[1] - c0[1] + (v - 0.5) * rr * 1.7) / cr * 0.6, 0, 1))), 2,
              dd => 1 + 0.28 * nz(dd[0] * 2.2 + ox + k, dd[2] * 2.2 + dd[1] * 2), { radial: [c0[0], c0[1], c0[2], cr * 0.2] });
          }
        }
      } else if (style === 'dome') {
        const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = t * Math.PI / 2; prof.push([R * Math.cos(a) * (1 + 0.04 * Math.sin(t * 9)), (i === 0 ? -1 : 0) + H * Math.sin(a) * (0.9 + 0.1 * t)]); }
        prof[8][0] = 0.01;
        G.lathe(p.x, base, p.z, prof, 20, shell, 4);
        for (let k = 0; k < 3; k++) { const a = p.yaw + k * 2.1; // horns
          G.surf(6, 4, (u, v) => { const b = u * Math.PI * 2, rr = R * 0.09 * (1 - v) + 0.02, d = R * (0.45 + v * 0.35); return [p.x + Math.cos(a) * d + Math.cos(b) * rr, base + H * (0.8 + v * 0.45), p.z + Math.sin(a) * d - Math.sin(b) * rr]; }, shell, 4); }
        for (let k = 0; k < 5; k++) { const a = p.yaw + k * 1.256, d = R * 0.93; G.blob([p.x + Math.cos(a) * d, base + H * 0.36, p.z + Math.sin(a) * d], [R * 0.13, R * 0.13, R * 0.13], 8, 6, [0.08, 0.16, 0.2], 4); }
      } else if (style === 'tower') {
        const c = [0.55, 0.56, 0.6].map(v => v * tint);
        G.box([p.x, y0 + h / 2, p.z], [R * 0.8, h / 2, R * 0.8], p.yaw, c, 1);
        G.box([p.x, y0 + h * 0.55, p.z], [R * 0.81, h * 0.18, R * 0.81], p.yaw, [0.12, 0.16, 0.22], 4);
      } else if (style === 'wall' || style === 'tile') {
        G.box([p.x, y0 + h / 2, p.z], [R, h / 2, style === 'wall' ? R * 0.3 : R], p.yaw, stone.map(c => c * tint), 1);
      } else { // pillar / obelisk
        const k0 = lerp(1, p.taper, s / segs), k1 = lerp(1, p.taper, (s + 1) / segs);
        if (p.taper < 0.7) G.box([p.x, y0 + h / 2, p.z], [R * k0 * 0.8, h / 2, R * k0 * 0.8], p.yaw, stone, 1, s === segs - 1 ? 0.05 : k1 / k0);
        else G.lathe(p.x, y0, p.z, [[R * k0, s ? 0 : -1], [R * k1, h], [R * k1 * 0.98, h], [0.01, h]], 14, stone, 1, a => 1 + 0.04 * Math.cos(a * 7));
      }
    }
  });
  return G.arrays();
}

export function rockChunk(seed = 1) {
  const G = new Geo(), nz = makeNoise(seed);
  G.blob([0, 0, 0], [1, 0.75, 0.85], 7, 5, [1, 1, 1], 0, d => 0.75 + 0.5 * Math.abs(nz(d[0] * 1.5 + 3, d[1] * 1.5 + d[2])));
  // faceted look
  const A = G.arrays(), n = A.index.length, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4);
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(k => Array.from(A.pos.subarray(A.index[i + k] * 3, A.index[i + k] * 3 + 3)));
    const u = v[1].map((x, k) => x - v[0][k]), w = v[2].map((x, k) => x - v[0][k]);
    let f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...f) || 1; f = f.map(x => x / l);
    for (let k = 0; k < 3; k++) { pos.set(v[k], (i + k) * 3); nrm.set(f, (i + k) * 3); col.set([1, 1, 1, 0], (i + k) * 4); }
  }
  return { pos, nrm, col, count: n };
}

/** Grid mesh for the simulated square. `step` > 1 thins it for low quality. */
export function terrainGrid(n, size, heights, step = 1) {
  const m = Math.floor((n - 1) / step) + 1, pos = new Float32Array(m * m * 3), map = new Uint32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const si = Math.min(n - 1, i * step), sj = Math.min(n - 1, j * step), k = j * m + i;
    map[k] = sj * n + si; pos[k * 3] = (si / (n - 1) - 0.5) * size; pos[k * 3 + 1] = heights[map[k]]; pos[k * 3 + 2] = (sj / (n - 1) - 0.5) * size;
  }
  const idx = new Uint32Array((m - 1) * (m - 1) * 6); let o = 0;
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.set([a, c, b, b, c, d], o); o += 6; }
  return { m, pos, map, idx, nrm: computeNormals(pos, idx), scorch: new Float32Array(m * m) };
}
export function gridNormals(g, x0 = 0, z0 = 0, x1 = g.m - 1, z1 = g.m - 1) {
  const { m, pos, nrm } = g, e = pos[3] - pos[0];
  for (let j = Math.max(0, z0); j <= Math.min(m - 1, z1); j++) for (let i = Math.max(0, x0); i <= Math.min(m - 1, x1); i++) {
    const h = (a, b) => pos[(clamp(b, 0, m - 1) * m + clamp(a, 0, m - 1)) * 3 + 1];
    const x = h(i - 1, j) - h(i + 1, j), z = h(i, j - 1) - h(i, j + 1), y = 2 * e, l = Math.hypot(x, y, z), k = (j * m + i) * 3;
    nrm[k] = x / l; nrm[k + 1] = y / l; nrm[k + 2] = z / l;
  }
}

/** Surrounding landscape out to the horizon: a square ring grid that coarsens with distance. */
export function farTerrain(fn, inner, outer = 6000, rings = 48, per = 32) {
  const side = per * 4, pos = [], idx = [];
  const half = inner / 2;
  const at = (k, h) => { const s = Math.floor(k / per), f = (k % per) / per * 2 - 1; return s === 0 ? [f * h, -h] : s === 1 ? [h, f * h] : s === 2 ? [-f * h, h] : [-h, -f * h]; };
  // A skirt tucked under the simulated square hides any crack at the seam.
  for (let r = -1; r <= rings; r++) {
    const t = Math.max(0, r) / rings, h = r < 0 ? half - 12 : half + (outer - half) * (t * t * t * 0.8 + t * 0.2);
    for (let k = 0; k < side; k++) { const [x, z] = at(k, h); pos.push(x, fn(x, z) - (r < 0 ? 10 : r === 0 ? 0.8 : 0), z); }
  }
  for (let r = 0; r <= rings; r++) for (let k = 0; k < side; k++) {
    const a = r * side + k, b = r * side + (k + 1) % side, c = a + side, d = b + side; idx.push(a, b, c, b, d, c);
  }
  const P = new Float32Array(pos), I = new Uint32Array(idx), N = computeNormals(P, I);
  for (let k = 0; k < side; k++) { // the seam ring takes its normal from the height function
    const o = (side + k) * 3, x = P[o], z = P[o + 2], e = 6, nx = fn(x - e, z) - fn(x + e, z), nz = fn(x, z - e) - fn(x, z + e), l = Math.hypot(nx, 2 * e, nz);
    N.set([nx / l, 2 * e / l, nz / l], o); N.set([nx / l, 2 * e / l, nz / l], k * 3);
  }
  return { pos: P, idx: I, nrm: N, scorch: new Float32Array(P.length / 3) };
}
