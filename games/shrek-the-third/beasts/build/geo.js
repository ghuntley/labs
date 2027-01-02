// Geometry kernel for the character builder. Pure JS, no three.js, runs in node and the browser.
// A Model collects bones, surface materials and skinned vertices, then packs them into typed arrays.

export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x, s) => Math.exp(-(x * x) / (s * s));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mx = (a, k) => [a[0] * k, a[1], a[2]];

// ---------------------------------------------------------------- colour
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
// sRGB hex -> linear [r,g,b]
export function col(c) {
  if (Array.isArray(c)) return c;
  let r = cache.get(c); if (r) return r;
  if (typeof c === 'string' && c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  const n = typeof c === 'number' ? c : parseInt(c.slice(1), 16);
  r = [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
  cache.set(c, r); return r;
}
export const shade = (c, k) => { c = col(c); return [c[0] * k, c[1] * k, c[2] * k]; };
export const tint = (a, b, t) => mix(col(a), col(b), t);
export function hsl(h, s, l) {
  h = ((h % 1) + 1) % 1; const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return lin(l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}

// ---------------------------------------------------------------- noise
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  const n = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  n.r = (a, b) => a + (b - a) * n(); n.pick = a => a[Math.floor(n() * a.length)]; n.i = (a, b) => a + Math.floor(n() * (b - a + 1));
  return n;
}
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = lerp(lerp(h3(i, j, k), h3(i + 1, j, k), u), lerp(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v);
  const b = lerp(lerp(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), lerp(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v);
  return lerp(a, b, w);
}
export const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f + i * 7.1, y * f, z * f); a *= 0.5; f *= 2.03; } return s; };

// ---------------------------------------------------------------- curves
// Piecewise smooth interpolation through [[t, v...], ...] (monotone-ish Catmull-Rom).
export function curve(keys) {
  const n = keys.length, d = keys[0].length - 1;
  return t => {
    if (t <= keys[0][0]) return keys[0].slice(1);
    if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
    const h = k2[0] - k1[0], u = (t - k1[0]) / h, u2 = u * u, u3 = u2 * u, out = [];
    for (let c = 1; c <= d; c++) {
      const m1 = i === 0 ? 0 : (k2[c] - k0[c]) / (k2[0] - k0[0]) * h, m2 = i + 2 >= n ? 0 : (k3[c] - k1[c]) / (k3[0] - k1[0]) * h;
      out.push((2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * k2[c] + (u3 - u2) * m2);
    }
    return out;
  };
}
export const curve1 = keys => { const c = curve(keys); return t => c(t)[0]; };
export function spline(p, u) {
  const n = p.length - 1; if (n === 0) return p[0].slice();
  const x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)], o = [];
  for (let k = 0; k < b.length; k++) o.push(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  return o;
}
export const bez = (a, b, c, d, t) => { const s = 1 - t; return [0, 1, 2].map(k => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); };

// Rotation matrix (row-major 3x3) from euler XYZ applied as Y*X*Z.
export function rot(x = 0, y = 0, z = 0) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  // R = Ry * Rx * Rz
  return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
}
export const ap = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export const apT = (R, v) => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
// Frame whose local +Z points along f and +Y roughly along up. Returns basis columns [x,y,z].
export function frame(f, up = [0, 1, 0]) {
  const z = norm(f); let x = cross(up, z); if (len(x) < 1e-6) x = cross([1, 0, 0], z); x = norm(x); const y = cross(z, x); return [x, y, z];
}
export const inF = (F, o, v) => [o[0] + F[0][0] * v[0] + F[1][0] * v[1] + F[2][0] * v[2], o[1] + F[0][1] * v[0] + F[1][1] * v[1] + F[2][1] * v[2], o[2] + F[0][2] * v[0] + F[1][2] * v[1] + F[2][2] * v[2]];

// ---------------------------------------------------------------- surfaces
// Surface classes understood by rt/material.js.
export const KIND = { skin: 0, cloth: 1, leather: 2, metal: 3, hair: 4, fur: 5, eye: 6, gloss: 7, scales: 8, wood: 9, cookie: 10, mail: 11, brocade: 12, velvet: 13, feather: 14, glow: 15, mouth: 16, knit: 17, plaid: 18, stripes: 19, leaf: 20, horn: 21, bark: 22, quilt: 23, tabby: 24, satin: 25, wool: 26, spots: 27, trim: 28, linen: 29, gem: 30, card: 31 };
const DEF = { // rough, metal, scale (tiles per metre), bump
  skin: [0.52, 0, 9, 0.5], cloth: [0.85, 0, 14, 0.8], leather: [0.5, 0, 8, 0.8], metal: [0.32, 1, 5, 0.5], hair: [0.45, 0, 10, 1], fur: [0.8, 0, 9, 1], eye: [0.08, 0, 1, 0], gloss: [0.25, 0, 6, 0.2],
  scales: [0.5, 0, 7, 1.2], wood: [0.6, 0, 4, 0.8], cookie: [0.8, 0, 30, 1.2], mail: [0.4, 0.9, 12, 1.2], brocade: [0.55, 0, 6, 0.8], velvet: [0.8, 0, 8, 0.4], feather: [0.6, 0, 10, 1], glow: [0.5, 0, 4, 0],
  mouth: [0.35, 0, 8, 0.3], knit: [0.95, 0, 10, 1.2], plaid: [0.85, 0, 8, 0.8], stripes: [0.8, 0, 8, 0.7], leaf: [0.6, 0, 3, 1], horn: [0.4, 0, 8, 0.6], bark: [0.9, 0, 1.5, 1.6], quilt: [0.8, 0, 8, 1.2],
  tabby: [0.8, 0, 5, 1], satin: [0.35, 0, 10, 0.3], wool: [0.95, 0, 10, 1], spots: [0.6, 0, 6, 0.5], trim: [0.45, 0.5, 12, 1], linen: [0.9, 0, 12, 1], gem: [0.1, 0.3, 6, 0], card: [0.7, 0, 1, 0.5],
};
// mat('cloth', '#884422', {rough, metal, scale, bump, c2, wear, sss, fur, sheen, emit})
export function mat(kind, c, o = {}) {
  const d = DEF[kind] || DEF.cloth;
  return { kind, k: KIND[kind] ?? 1, c: col(c), c2: col(o.c2 ?? shade(c, 0.6)), rough: o.rough ?? d[0], metal: o.metal ?? d[1], scale: o.scale ?? d[2], bump: o.bump ?? d[3],
    wear: o.wear ?? (kind === 'metal' || kind === 'leather' ? 0.5 : kind === 'skin' || kind === 'eye' ? 0 : 0.3), sss: o.sss ?? (kind === 'skin' ? 1 : kind === 'leaf' ? 0.6 : kind === 'fur' || kind === 'tabby' ? 0.3 : 0),
    fur: o.fur ?? 0, emit: o.emit ?? (kind === 'glow' ? 2 : 0), pat: o.pat ?? 0, ...(o.vary !== undefined ? { vary: o.vary } : {}), ...(o.sheen !== undefined ? { sheen: o.sheen } : {}) };
}
export const M_ = (m, kind = 'cloth') => (m && m.k !== undefined ? m : mat(kind, m));

// ---------------------------------------------------------------- weights
// Weights travel as flat arrays [b0, w0, b1, w1, ...].
export function wmix(a, b, t) {
  if (t <= 0.001) return a; if (t >= 0.999) return b;
  const o = []; for (let i = 0; i < a.length; i += 2) o.push(a[i], a[i + 1] * (1 - t));
  for (let i = 0; i < b.length; i += 2) { let f = false; for (let j = 0; j < o.length; j += 2) if (o[j] === b[i]) { o[j + 1] += b[i + 1] * t; f = true; break; } if (!f) o.push(b[i], b[i + 1] * t); }
  return o;
}
export function wsum(list) { // [[w, k], ...]
  const o = []; let tot = 0;
  for (const [w, k] of list) { if (k <= 1e-4) continue; tot += k; for (let i = 0; i < w.length; i += 2) { let f = false; for (let j = 0; j < o.length; j += 2) if (o[j] === w[i]) { o[j + 1] += w[i + 1] * k; f = true; break; } if (!f) o.push(w[i], w[i + 1] * k); } }
  if (tot > 0) for (let i = 1; i < o.length; i += 2) o[i] /= tot; else return list[0][0];
  return o;
}

// ---------------------------------------------------------------- model
export class Model {
  constructor(detail = 1) {
    this.detail = detail; this.bones = []; this.bi = {}; this.mats = []; this.mi = new Map();
    this.P = []; this.N = []; this.C = []; this.U = []; this.S = []; this.W = []; this.I = []; this.A = [];
    this.sockets = {}; this.info = {}; this.springs = []; this.xf = null; this.parts = []; this.tag = 0;
    this.cur = 0; this.curC = [1, 1, 1]; this.curW = [0, 1];
  }
  seg(n, min = 3) { return Math.max(min, Math.round(n * this.detail)); }
  bone(name, parent, p) {
    if (this.bi[name] !== undefined) { this.bones[this.bi[name]].p = p.slice(); return this.bi[name]; }
    const i = this.bones.length; this.bones.push({ name, parent: parent == null ? -1 : this.b(parent), p: p.slice() }); this.bi[name] = i; return i;
  }
  b(n) { if (typeof n === 'number') return n; const i = this.bi[n]; if (i === undefined) throw new Error('no bone ' + n); return i; }
  has(n) { return this.bi[n] !== undefined; }
  at(n) { return this.bones[this.b(n)].p; }
  w(n) { return [this.b(n), 1]; }
  use(m, w) {
    m = M_(m); let i = this.mi.get(m);
    if (i === undefined) { const key = JSON.stringify(m); i = this.mi.get(key); if (i === undefined) { i = this.mats.length; this.mats.push(m); this.mi.set(key, i); } this.mi.set(m, i); }
    this.cur = i; this.curC = m.c; if (w !== undefined) this.curW = typeof w === 'string' ? this.w(w) : w; return this;
  }
  get nv() { return this.P.length / 3; }
  v(p, u = 0, v = 0, w = this.curW, c = this.curC, ao = 1, n = null) {
    if (this.xf) { p = this.xf(p); if (n) n = this.xfN ? this.xfN(n) : n; }
    this.P.push(p[0], p[1], p[2]); this.U.push(u, v); this.C.push(c[0], c[1], c[2]); this.A.push(ao); this.S.push(this.cur);
    this.W.push(typeof w === 'string' ? this.w(w) : w);
    if (n) this.N.push(n[0], n[1], n[2]); else this.N.push(0, 0, 0);
    return this.P.length / 3 - 1;
  }
  pos(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  tri(a, b, c) { if (this.flip) this.I.push(a, c, b); else this.I.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // Mark a range of triangles as belonging to a group (for optional toggles / fur).
  socket(n, bone, p, q) { this.sockets[n] = { bone: this.b(bone), p, q: q || null }; }

  // Grid surface. fn(u, v, i, j) -> [x,y,z] or {p, w, c, uv, ao, n}. u across columns, v down rows.
  // Winding: with u going +X and v going +Y the face points +Z.
  grid(nu, nv, fn, o = {}) {
    const wrap = !!o.wrap, cols = nu + 1, base = this.nv, idx = [];
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv; let r = fn(wrap && i === nu ? 0 : u, v, i, j); if (Array.isArray(r)) r = { p: r };
      P.push(r);
    }
    // metric uv
    let su = o.su, sv = o.sv;
    if (su === undefined) { su = 0; const j = nv >> 1; for (let i = 0; i < nu; i++) su += dist(P[j * cols + i].p, P[j * cols + i + 1].p); su = Math.max(su, 1e-3); }
    if (sv === undefined) { sv = 0; const i = nu >> 1; for (let j = 0; j < nv; j++) sv += dist(P[j * cols + i].p, P[(j + 1) * cols + i].p); sv = Math.max(sv, 1e-3); }
    const uvs = o.uvs || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const r = P[j * cols + i], uv = r.uv || (o.uv01 ? [i / nu, j / nv] : [(i / nu) * su * uvs, (j / nv) * sv * uvs]);
      idx.push(this.v(r.p, uv[0], uv[1], r.w ?? this.curW, r.c ?? this.curC, r.ao ?? 1, r.n));
    }
    const fl = !!o.flip;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv, i, j)) continue;
      const a = base + j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      if (fl) this.quad(a, d, c, b); else this.quad(a, b, c, d);
    }
    if (wrap) for (let j = 0; j <= nv; j++) this.weld(base + j * cols, base + j * cols + nu);
    if (o.cap0) this.cap(idx.slice(0, nu), !fl, o.cap0, P[0]);
    if (o.cap1) this.cap(idx.slice(nv * cols, nv * cols + nu), fl, o.cap1, P[nv * cols]);
    return { base, cols, at: (i, j) => base + j * cols + i, nu, nv };
  }
  cap(ring, flip, c, r0) {
    let m = [0, 0, 0]; for (const i of ring) m = add(m, this.pos(i)); m = mul(m, 1 / ring.length);
    const xf = this.xf; this.xf = null; if (Array.isArray(c)) m = xf ? xf(c) : c;
    const ci = this.v(m, 0, 0, this.W[ring[0]], [this.C[ring[0] * 3], this.C[ring[0] * 3 + 1], this.C[ring[0] * 3 + 2]], this.A[ring[0]]); this.xf = xf;
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (flip) this.tri(ci, b, a); else this.tri(ci, a, b); }
    return ci;
  }
  weld(a, b) { (this.welds ||= []).push(a, b); }

  // Ellipsoid. o: {R (rot matrix) | F (frame), nu, nv, w, c, fn(dir)->scale|point, v0, v1, u0, u1}
  ball(c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    const nu = o.nu || this.seg(14, 6), nv = o.nv || this.seg(10, 4), v0 = o.v0 ?? -1, v1 = o.v1 ?? 1, u0 = o.u0 ?? 0, u1 = o.u1 ?? 1, full = u0 === 0 && u1 === 1;
    return this.grid(nu, nv, (u, v) => {
      const a = lerp(u0, u1, u) * TAU + (o.a0 ?? PI), e = Math.asin(clamp(lerp(v0, v1, v), -1, 1)) , th = o.lin ? lerp(v0, v1, v) * PI / 2 : lerp(Math.asin(clamp(v0, -1, 1)), Math.asin(clamp(v1, -1, 1)), v);
      const ce = Math.cos(th), d = [Math.sin(a) * ce, Math.sin(th), Math.cos(a) * ce];
      let k = o.k ? o.k(d, u, v) : 1; let q = o.shape ? o.shape(d, u, v) : [d[0] * r[0] * k, d[1] * r[1] * k, d[2] * r[2] * k];
      if (o.R) q = ap(o.R, q); const p = o.F ? inF(o.F, c, q) : add(c, q);
      if (!o.w && !o.c && !o.ao) return p;
      return { p, w: typeof o.w === 'function' ? o.w(p, d, u, v) : o.w, c: typeof o.c === 'function' ? o.c(p, d, u, v) : o.c, ao: typeof o.ao === 'function' ? o.ao(p, d, u, v) : o.ao };
    }, { wrap: full, flip: o.flip, su: o.su, sv: o.sv, uv01: o.uv01 });
  }

  // Sweep along a path. path: array of points or fn(t). rad: number | fn(t)->r|[rx,ry] | array of keys.
  // o: {nu, nv, up, w(t,a,p), c(t,a,p), cap0, cap1, round0, round1, shape(a,t)->k, sq}
  tube(path, rad, o = {}) {
    const nv = o.nv || this.seg(10, 2), nu = o.nu || this.seg(10, 4);
    const at = typeof path === 'function' ? path : path.length === 2 ? t => mix(path[0], path[1], t) : t => spline(path, t);
    let R = typeof rad === 'function' ? rad : typeof rad === 'number' ? () => rad : Array.isArray(rad[0]) ? (rad[0].length === 2 && o.keys !== false && rad.keyed ? curve(rad) : t => spline(rad, t)) : (rad.length === 2 && o.ell ? () => rad : t => spline(rad.map(x => [x]), t)[0]);
    const C = [], T = [], X = [], Y = [];
    for (let j = 0; j <= nv; j++) C.push(at(j / nv));
    for (let j = 0; j <= nv; j++) T.push(norm(sub(C[Math.min(nv, j + 1)], C[Math.max(0, j - 1)])));
    let up = o.up || (Math.abs(T[0][1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
    let x = cross(up, T[0]); if (len(x) < 1e-5) x = cross([1, 0, 0], T[0]); x = norm(x);
    for (let j = 0; j <= nv; j++) {
      if (o.upFix) x = norm(cross(o.upFix, T[j]));
      else { x = norm(madd(x, T[j], -dot(x, T[j]))); }
      X.push(x); Y.push(cross(T[j], x));
    }
    // rows with optional rounded ends
    const rows = [];
    const rr = t => { const r = R(t); return typeof r === 'number' ? [r, r] : r; };
    const r0 = rr(0), r1 = rr(1), ncap = o.ncap || Math.max(2, Math.round(3 * this.detail));
    if (o.round0) for (let k = ncap; k > 0; k--) { const a = (k / ncap) * PI / 2; rows.push({ j: 0, t: 0, s: Math.cos(a), off: -Math.sin(a) * Math.min(r0[0], r0[1]) * (o.round0 === true ? 1 : o.round0) }); }
    for (let j = 0; j <= nv; j++) rows.push({ j, t: j / nv, s: 1, off: 0 });
    if (o.round1) for (let k = 1; k <= ncap; k++) { const a = (k / ncap) * PI / 2; rows.push({ j: nv, t: 1, s: Math.cos(a), off: Math.sin(a) * Math.min(r1[0], r1[1]) * (o.round1 === true ? 1 : o.round1) }); }
    const L = [0]; for (let j = 1; j <= nv; j++) L.push(L[j - 1] + dist(C[j], C[j - 1]));
    const circ = PI * (rr(0.5)[0] + rr(0.5)[1]), sq = o.sq || 2, e = 2 / sq;
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = a1 - a0 > TAU - 1e-4;
    return this.grid(nu, rows.length - 1, (u, v, i, jj) => {
      const rw = rows[jj], t = rw.t, a = lerp(a0, a1, u) + (o.twist ? o.twist * t : 0) + (o.phase || 0), r = rr(t);
      let ca = Math.cos(a), sa = Math.sin(a);
      if (sq !== 2) { ca = Math.sign(ca) * Math.abs(ca) ** e; sa = Math.sign(sa) * Math.abs(sa) ** e; }
      const k = (o.shape ? o.shape(a, t) : 1) * rw.s;
      let p = madd(madd(C[rw.j], X[rw.j], ca * r[0] * k), Y[rw.j], sa * r[1] * k);
      if (rw.off) p = madd(p, T[rw.j], rw.off);
      if (o.warp) p = o.warp(p, a, t);
      const nn = o.nrm ? o.nrm(p, norm(sub(p, C[rw.j])), t, a) : undefined;
      return { p, n: nn, uv: o.uv01 ? [u, t] : [u * circ * (o.uvs || 1), (L[rw.j] + rw.off) * (o.uvs || 1)], w: typeof o.w === 'function' ? o.w(t, a, p) : o.w, c: typeof o.c === 'function' ? o.c(t, a, p) : o.c, ao: typeof o.ao === 'function' ? o.ao(t, a, p) : o.ao };
    }, { wrap: full, cap0: o.cap0, cap1: o.cap1, flip: o.flip });
  }

  // Lathe around Y. prof: [[r, y], ...] bottom to top. o: {at, sz, R, nu, c}
  lathe(prof, o = {}) {
    const c = o.at || [0, 0, 0], nu = o.nu || this.seg(16, 6), nv = (o.smooth && o.nv) || (o.smooth ? this.seg(prof.length * 3, 4) : prof.length - 1), sx = o.sx ?? 1, sz = o.sz ?? 1;
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = a1 - a0 > TAU - 1e-4;
    return this.grid(nu, nv, (u, v, i, j) => {
      const pr = o.smooth ? spline(prof, v) : prof[j], a = lerp(a0, a1, u) + (o.phase ?? PI), k = o.shape ? o.shape(a, v) : 1;
      let q = [Math.sin(a) * pr[0] * sx * k, pr[1], Math.cos(a) * pr[0] * sz * k];
      if (o.warp) q = o.warp(q, a, v);
      if (o.R) q = ap(o.R, q); const p = o.F ? inF(o.F, c, q) : add(c, q);
      return { p, w: typeof o.w === 'function' ? o.w(p, a, v) : o.w, c: typeof o.c === 'function' ? o.c(p, a, v) : o.c, ao: typeof o.ao === 'function' ? o.ao(p, a, v) : o.ao };
    }, { wrap: full, flip: o.flip, cap0: o.cap0, cap1: o.cap1 });
  }

  // Rounded box with bevelled edges.
  box(c, s, o = {}) {
    const b = Math.min(o.b ?? Math.min(...s) * 0.25, s[0] * 0.99, s[1] * 0.99, s[2] * 0.99), n = o.n || (this.detail > 0.7 ? 2 : 1);
    const h = [s[0] - b, s[1] - b, s[2] - b];
    // sample coordinates along each axis: bevel steps on both sides
    const ax = k => { const out = []; for (let i = n; i >= 0; i--) out.push([-1, i / n]); for (let i = 0; i <= n; i++) out.push([1, i / n]); return out; };
    const A = [ax(0), ax(1), ax(2)];
    const faces = [[0, 1, 2, 1], [0, -1, 2, 1], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1]];
    const start = this.nv;
    for (const [f, sg, ua, va] of faces) {
      const U = A[ua], V = A[va];
      // determine winding
      const e1 = [0, 0, 0], e2 = [0, 0, 0]; e1[ua] = 1; e2[va] = 1; const cr = cross(e1, e2)[f] * sg;
      this.grid(U.length - 1, V.length - 1, (u, v, i, j) => {
        const q = [0, 0, 0], d = [0, 0, 0];
        q[f] = h[f] * sg; d[f] = sg;
        q[ua] = h[ua] * U[i][0]; d[ua] = U[i][0] * Math.tan(U[i][1] * PI / 4);
        q[va] = h[va] * V[j][0]; d[va] = V[j][0] * Math.tan(V[j][1] * PI / 4);
        let nn = norm(d), p = madd(q, nn, b);
        if (o.warp) p = o.warp(p);
        const uv = [p[ua], p[va]];
        if (o.R) { p = ap(o.R, p); nn = ap(o.R, nn); }
        if (o.F) { nn = inF(o.F, [0, 0, 0], nn); p = inF(o.F, c, p); } else p = add(c, p);
        return { p, n: o.warp ? null : nn, uv, w: typeof o.w === 'function' ? o.w(p) : o.w, c: typeof o.c === 'function' ? o.c(p) : o.c, ao: o.ao };
      }, { flip: cr < 0 });
    }
    return start;
  }

  // Torus around local Y.
  torus(c, R, r, o = {}) {
    const nu = o.nu || this.seg(20, 8), nv = o.nv || this.seg(6, 4), a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = a1 - a0 > TAU - 1e-4;
    return this.grid(nu, nv, (u, v) => {
      const a = lerp(a0, a1, u), b = v * TAU, rr = typeof r === 'function' ? r(u) : r;
      let q = [Math.sin(a) * (R + Math.cos(b) * rr) * (o.sx ?? 1), Math.sin(b) * rr * (o.sy ?? 1), Math.cos(a) * (R + Math.cos(b) * rr) * (o.sz ?? 1)];
      if (o.R) q = ap(o.R, q); const p = o.F ? inF(o.F, c, q) : add(c, q);
      return { p, w: typeof o.w === 'function' ? o.w(p, u) : o.w, c: typeof o.c === 'function' ? o.c(p, u) : o.c };
    }, { wrap: full });
  }

  // Extruded flat outline [[x,y],...] in local XY, thickness along Z, with a bevel.
  slab(outline, th, o = {}) {
    const c = o.at || [0, 0, 0], n = outline.length, b = Math.min(o.b ?? th * 0.4, th);
    let cx = 0, cy = 0; for (const p of outline) { cx += p[0] / n; cy += p[1] / n; }
    let area = 0; for (let i = 0; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    const O = area < 0 ? outline.slice().reverse() : outline;
    const T = q => { if (o.R) q = ap(o.R, q); return o.F ? inF(o.F, c, q) : add(c, q); };
    const inset = O.map((p, i) => { const a = O[(i + n - 1) % n], d = O[(i + 1) % n]; let nx = -(d[1] - a[1]), ny = d[0] - a[0]; const l = Math.hypot(nx, ny) || 1; return [p[0] + nx / l * b, p[1] + ny / l * b]; });
    const W = p => (typeof o.w === 'function' ? o.w(p) : o.w ?? this.curW), Cc = p => (typeof o.c === 'function' ? o.c(p) : o.c ?? this.curC);
    const rings = [[inset, -th], [O, -th + b], [O, th - b], [inset, th]];
    const base = this.nv;
    for (const [ring, z] of rings) for (let i = 0; i <= n; i++) { const q = ring[i % n], p = T([q[0], q[1], z]); this.v(p, i / n * 0.5, z, W(p), Cc(p)); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; this.quad(a, a + 1, a + n + 2, a + n + 1); }
    const tris = triangulate(inset);
    for (const sg of [-1, 1]) {
      const b0 = this.nv; for (const q of inset) { const p = T([q[0], q[1], sg * th]); this.v(p, q[0], q[1], W(p), Cc(p)); }
      for (let i = 0; i < tris.length; i += 3) sg > 0 ? this.tri(b0 + tris[i], b0 + tris[i + 1], b0 + tris[i + 2]) : this.tri(b0 + tris[i], b0 + tris[i + 2], b0 + tris[i + 1]);
    }
  }

  // Run fn with a transform applied to emitted points.
  with(xf, fn, flip = false) { const o = this.xf, of = this.flip; this.xf = o ? p => o(xf(p)) : xf; if (flip) this.flip = !of; fn(); this.xf = o; this.flip = of; }

  // Smooth normals for vertices lacking them.
  normals() {
    const P = this.P, N = this.N, I = this.I, n = this.nv, acc = new Float32Array(n * 3);
    const rep = new Int32Array(n); for (let i = 0; i < n; i++) rep[i] = i;
    const find = i => { while (rep[i] !== i) { rep[i] = rep[rep[i]]; i = rep[i]; } return i; };
    const W = this.welds || []; for (let i = 0; i < W.length; i += 2) { const a = find(W[i]), b = find(W[i + 1]); if (a !== b) rep[b] = a; }
    // weld coincident vertices of the same surface (poles, seams)
    const q = 1 / (this.weldEps || 2e-5), Q = new Int32Array(n * 3), next = new Int32Array(n).fill(-1); let size = 64; while (size < n * 2) size *= 2;
    const head = new Int32Array(size).fill(-1), S = this.S;
    for (let i = 0; i < n; i++) {
      if (N[i * 3] || N[i * 3 + 1] || N[i * 3 + 2]) continue;
      const x = Q[i * 3] = Math.round(P[i * 3] * q), y = Q[i * 3 + 1] = Math.round(P[i * 3 + 1] * q), z = Q[i * 3 + 2] = Math.round(P[i * 3 + 2] * q);
      const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ S[i]) & (size - 1);
      let j = head[h]; while (j >= 0 && (Q[j * 3] !== x || Q[j * 3 + 1] !== y || Q[j * 3 + 2] !== z || S[j] !== S[i])) j = next[j];
      if (j < 0) { next[i] = head[h]; head[h] = i; } else { const a = find(j), b = find(i); if (a !== b) rep[b] = a; }
    }
    for (let i = 0; i < n; i++) rep[i] = find(i);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const r = rep[I[t + k]] * 3; acc[r] += nx; acc[r + 1] += ny; acc[r + 2] += nz; }
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3; if (N[o] || N[o + 1] || N[o + 2]) continue; const r = rep[i] * 3;
      const l = Math.hypot(acc[r], acc[r + 1], acc[r + 2]) || 1; N[o] = acc[r] / l; N[o + 1] = acc[r + 1] / l; N[o + 2] = acc[r + 2] / l; if (l === 1 && !acc[r]) N[o + 1] = N[o + 1] || 1;
    }
    this.rep = rep;
  }

  pack() {
    this.normals();
    const n = this.nv, pos = new Float32Array(this.P), nrm = new Float32Array(this.N), uv = new Float32Array(this.U);
    const color = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
    const enc = c => Math.round(255 * Math.sqrt(clamp(c))); // gamma-2 storage
    const wb = new Float64Array(4), wv = new Float64Array(4);
    for (let i = 0; i < n; i++) {
      color[i * 4] = enc(this.C[i * 3]); color[i * 4 + 1] = enc(this.C[i * 3 + 1]); color[i * 4 + 2] = enc(this.C[i * 3 + 2]); color[i * 4 + 3] = Math.round(255 * clamp(this.A[i]));
      const m = this.mats[this.S[i]]; surf[i * 4] = this.S[i]; surf[i * 4 + 1] = m.k; surf[i * 4 + 2] = Math.round(255 * clamp(this.X?.[i] ?? 0)); surf[i * 4 + 3] = Math.round(255 * clamp(this.Y?.[i] ?? 0));
      const w = this.W[i]; let nw = 0;
      for (let k = 0; k < w.length; k += 2) { const v = w[k + 1]; if (!(v > 1e-3)) continue;
        let j = nw; while (j > 0 && wv[j - 1] < v) j--; if (j >= 4) continue;
        for (let l = Math.min(nw, 3); l > j; l--) { wv[l] = wv[l - 1]; wb[l] = wb[l - 1]; } wv[j] = v; wb[j] = w[k]; if (nw < 4) nw++; }
      if (!nw) { wb[0] = 0; wv[0] = 1; nw = 1; }
      let tot = 0; for (let k = 0; k < nw; k++) tot += wv[k]; let acc = 0;
      for (let k = 0; k < nw; k++) { si[i * 4 + k] = wb[k]; const q = Math.round(wv[k] / tot * 255); sw[i * 4 + k] = q; acc += q; }
      sw[i * 4] = clamp(sw[i * 4] + 255 - acc, 0, 255);
    }
    // drop degenerate triangles
    const T = this.I, I = n > 65535 ? new Uint32Array(T.length) : new Uint16Array(T.length); let ni = 0;
    for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t + 1], c = T[t + 2]; if (a !== b && b !== c && a !== c) { I[ni++] = a; I[ni++] = b; I[ni++] = c; } }
    const index = ni === T.length ? I : I.slice(0, ni);
    return { bones: this.bones, mats: this.mats, pos, nrm, uv, color, surf, si, sw, index, sockets: this.sockets, info: this.info, springs: this.springs, groups: this.groups || {} };
  }
}

// Ear clipping for simple polygons (counter-clockwise).
export function triangulate(P) {
  const idx = P.map((_, i) => i), out = []; let guard = 0;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = P[ia], b = P[ib], c = P[ic];
      if (cr(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const p = P[j]; if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { ok = false; break; } }
      if (ok) { out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break; }
    }
    if (!cut) break;
  }
  if (idx.length >= 3) for (let i = 1; i < idx.length - 1; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

// Chain weights along a list of bones by parameter t in [0, n-1].
export function chainW(bones, t, soft = 0.5) {
  const n = bones.length; if (n === 1) return [bones[0], 1];
  // bones[i] owns [i, i+1]; blend around integer boundaries
  const x = clamp(t, 0, n - 1e-4), i = Math.floor(x), f = x - i;
  if (f < soft && i > 0) { const k = 0.5 + 0.5 * ss(0, soft, f); return [bones[i], k, bones[i - 1], 1 - k]; }
  if (f > 1 - soft && i < n - 1) { const k = 0.5 * ss(1 - soft, 1, f); return [bones[i], 1 - k, bones[i + 1], k]; }
  return [bones[i], 1];
}
