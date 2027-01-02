// The shape of the mountain cut open for tunnelling: its skyline, the hollows carved
// into it and the light inside them. No renderer here, so it can be tested on its own.
import { CELL } from '../../../core/games/tunnel.js';
import { clamp, lerp, smooth, noise2 } from '../../../core/util.js';

export const FRONT = 0.8;   // the plane of the cut
export const DEEP = 1.0;   // how far a hollow reaches behind it
export const HALF = 0.43;   // half the width of a drift
// kinds of hollow
export const K = { NONE: 0, DRIFT: 1, ROOM: 2, POOL: 3, BORE: 4, PLAN: 5, SECRET: 6, FLOOD: 7, GOLD: 8, POCKET: 9 };

const isGround = v => v !== CELL.AIR && v !== CELL.LAKE && v !== CELL.DAM;

export function kindOf(m, i) {
  const v = m.g[i];
  if (!m.seen[i]) return K.NONE;
  switch (v) {
    case CELL.DUG: return m.mode === 'melt' ? K.BORE : K.DRIFT;
    case CELL.VAULT: return K.ROOM; case CELL.WATER: return K.POOL; case CELL.FLOOD: return K.FLOOD;
    case CELL.PLAN: return K.PLAN; case CELL.SECRET: return K.SECRET; case CELL.GOLD: return K.GOLD;
    case CELL.GOAL: return m.mode === 'escape' ? K.POCKET : m.reached.has(i) ? (m.mode === 'secret' ? K.SECRET : m.mode === 'melt' ? K.BORE : K.DRIFT) : K.NONE;
  }
  return K.NONE;
}
export const wet = k => k === K.POOL || k === K.FLOOD;
export const worked = k => k === K.DRIFT || k === K.SECRET || k === K.PLAN || k === K.ROOM;

const rbox = (x, y, hx, hy, r) => { const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, a = qx > 0 ? qx : 0, b = qy > 0 ? qy : 0, m = qx > qy ? qx : qy; return Math.sqrt(a * a + b * b) + (m < 0 ? m : 0) - r; };
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
const SHAPE = { [K.DRIFT]: [HALF, 0.3], [K.SECRET]: [0.4, 0.3], [K.PLAN]: [HALF, 0.2], [K.ROOM]: [0.46, 0.2], [K.POOL]: [0.43, 0.43], [K.BORE]: [0.34, 0.32], [K.FLOOD]: [0.43, 0.3], [K.GOLD]: [0.38, 0.3], [K.POCKET]: [0.44, 0.34] };

export class Section {
  constructor(m) {
    this.m = m; const W = this.W = m.W, H = this.H = m.H;
    this.n = noise2((m.def?.seed || 3) % 9973 + 11);
    this.kind = new Uint8Array(W * H); this.base = Uint8Array.from(m.g);
    // what each cell was before it was dug, for the walls around it
    this.top = new Float32Array(W); this.lake = null;
    for (let c = 0; c < W; c++) {
      let r = 0; while (r < H && !isGround(m.g[r * W + c])) { if (m.g[r * W + c] === CELL.LAKE) this.lake = Math.max(this.lake ?? -99, H / 2 - r); r++; }
      this.top[c] = H / 2 - r;
    }
    // remember whether each side runs on under water
    const edge = c => { for (let r = 0; r < H; r++) { const v = m.g[r * W + c]; if (v === CELL.LAKE) return true; if (isGround(v)) return false; } return false; };
    this.wetL = edge(0); this.wetR = edge(W - 1);
    this.sync();
  }
  cx(i) { return (i % this.W) - this.W / 2 + 0.5; }
  cy(i) { return this.H / 2 - ((i / this.W) | 0) - 0.5; }
  cell(x, y) { const c = Math.floor(x + this.W / 2), r = Math.floor(this.H / 2 - y); return c < 0 || r < 0 || c >= this.W || r >= this.H ? -1 : r * this.W + c; }
  k(c, r) { return c < 0 || r < 0 || c >= this.W || r >= this.H ? 0 : this.kind[r * this.W + c]; }
  open(c, r) { // air or lake beyond a hollow
    if (r >= this.H) return false;
    if (c < 0 || c >= this.W) { const e = c < 0 ? 0 : this.W - 1; return r < 0 || this.H / 2 - r - 0.5 > this.top[e] || this.base[r * this.W + e] === CELL.DUG; }
    return r < 0 || !isGround(this.base[r * this.W + c]);
  }

  // height of the ground along the cut
  ground(x) {
    const W = this.W, u = x + W / 2 - 0.5, T = this.top, n = this.n;
    const at = i => T[clamp(i, 0, W - 1)];
    let h;
    if (u >= 0 && u <= W - 1) {
      const i = Math.min(W - 2, Math.floor(u)), t = u - i, a = at(i), b = at(i + 1);
      // hold each column's middle level and round the step between
      const s = lerp(t, smooth(t), 0.5);
      h = lerp(a, b, s) + Math.max(0, Math.abs(b - a) - 1) * 0.08 * Math.sin(t * Math.PI);
      h += (n(x * 1.7, 3.1) - 0.5) * 0.16 + (n(x * 5.3, 8.7) - 0.5) * 0.06;
    } else {
      const left = u < 0, d = left ? -u : u - (W - 1), e = left ? T[0] : T[W - 1], under = left ? this.wetL : this.wetR;
      const roll = (n.fbm(x * 0.09 + 40, 1.3, 3) - 0.5) * 2;
      if (under) h = e - 0.6 * smooth(d / 6) + roll * 0.8 * smooth(d / 5) + smooth((d - 16) / 22) * ((this.lake - e) + 5);
      else if (this.m.mode === 'dam') h = e + smooth(d / 14) * 5 + roll * 2.5 * smooth(d / 6);
      else { h = e + (roll * 2.2 - 0.6) * smooth(d / 8) + smooth((d - 10) / 30) * 3; if (this.lake !== null) h = Math.max(h, lerp(e, Math.max(e, this.lake + 1), smooth(d / 4))); }
      h += (n(x * 1.7, 3.1) - 0.5) * 0.16 + (n(x * 5.3, 8.7) - 0.5) * 0.06;
    }
    return h;
  }
  // the land behind the cut
  land(x, z) {
    const g = this.ground(x), d = Math.max(0, FRONT - z), n = this.n, mode = this.m.mode;
    const far = n.fbm(x * 0.018 + 7, z * 0.018 + 3, 5), ridge = smooth((n.fbm(x * 0.008 + 21, z * 0.008, 3) - 0.3) / 0.4);
    let h = g + (n.fbm(x * 0.35, z * 0.35, 3) - 0.5) * 1.2 * smooth(d / 4);
    const under = this.lake !== null ? smooth((this.lake - g) / 1.5) : 0;
    let rise;
    if (mode === 'dam') { const open = smooth((d - 3) / 25); h = lerp(h, Math.min(h, this.top[7] - 1 + Math.max(0, Math.abs(x) - 14) * 0.5), open * (1 - smooth((Math.abs(x) - 20) / 20))); rise = smooth((d - 60) / 140) * (10 + ridge * 40) + smooth((Math.abs(x) - 25) / 60) * smooth(d / 20) * 12; }
    else rise = smooth((d - 8) / 60) * (4 + far * 22) * (1 - under * 0.9) + smooth((d - 70) / 180) * (12 + ridge * 55);
    if (under > 0) h += smooth((d - 25) / 40) * 8 * under;
    else if (this.lake !== null) h = Math.max(h, Math.min(g, this.lake + 0.8));
    return h + rise;
  }

  sync() {
    const m = this.m; let changed = false;
    for (let i = 0; i < this.kind.length; i++) {
      const k = kindOf(m, i), s = m.seen[i] | (m.g[i] << 1);
      if (k !== this.kind[i] || s !== this.stamp?.[i]) changed = true;
      this.kind[i] = k;
    }
    this.stamp = Uint16Array.from(m.g, (v, i) => m.seen[i] | (v << 1)); if (changed) this.cache = null;
    return changed;
  }

  // The boxes that make up the hollows, bucketed by the cells they reach.
  shapes(want) {
    const key = want || 'all'; this.cache ||= new Map(); if (this.cache.has(key)) return this.cache.get(key);
    const W = this.W, H = this.H, B = new Map(), on = (c, r) => { const k = this.k(c, r); return k && (!want || want(k)) ? k : 0; };
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const k = on(c, r); if (!k) continue;
      const [h, rad] = SHAPE[k], x = c - W / 2 + 0.5, y = H / 2 - r - 0.5, L = [[x, y, h, h, rad]];
      const R = on(c + 1, r), Lf = on(c - 1, r), U = on(c, r - 1), D = on(c, r + 1);
      const link = (o, dc, dr) => {
        if (o) { const w = Math.min(h, SHAPE[o][0]); L.push([x + dc * 0.5, y - dr * 0.5, dc ? 0.5 : w, dr ? 0.5 : w, 0]); }
        else if (k !== K.POOL && this.open(c + dc, r + dr)) { const l = c + dc < 0 || c + dc >= W ? 1.6 : 0.8; L.push([x + dc * l, y - dr * l, dc ? l : h, dr ? l : h, 0]); }
      };
      link(R, 1, 0); link(D, 0, 1); if (!Lf) link(0, -1, 0); if (!U) link(0, 0, -1);
      if (R && D && on(c + 1, r + 1)) L.push([x + 0.5, y - 0.5, 0.5, 0.5, 0]);
      const e = { L, blend: k === K.POOL || k === K.POCKET || k === K.SECRET || k === K.FLOOD ? 0.3 : 0.15 };
      const ext = c === 0 || c === W - 1 ? 5 : 1;
      for (let b = -2; b <= 2; b++) for (let a = -ext; a <= ext; a++) { const id = (r + b + 8) * 64 + c + a + 8; if (!B.has(id)) B.set(id, []); B.get(id).push(e); }
    }
    this.cache.set(key, B); return B;
  }
  // Signed distance to the hollows that pass `want`; negative inside.
  dist(x, y, want = null) {
    const c0 = Math.floor(x + this.W / 2), r0 = Math.floor(this.H / 2 - y), list = this.shapes(want).get((r0 + 8) * 64 + c0 + 8);
    if (!list) return 2;
    let d = 2;
    for (const { L, blend } of list) {
      let e = 2; for (let i = 0; i < L.length; i++) { const q = L[i], v = rbox(x - q[0], y - q[1], q[2], q[3], q[4]); if (v < e) e = v; }
      d = smin(d, e, blend);
    }
    if (d > 1) return d;
    const k = this.k(c0, r0), rough = k === K.POOL ? 0.26 : k === K.BORE || k === K.ROOM ? 0.05 : k === K.SECRET || k === K.POCKET ? 0.14 : 0.1;
    return d + (this.n(x * 2.3 + 5, y * 2.3) - 0.5) * rough + (this.n(x * 6.1, y * 6.1 + 9) - 0.5) * rough * 0.5;
  }

  // relief of the uncut face
  face(x, y) {
    const n = this.n, out = this.outside(x, y);
    return FRONT + (n.fbm(x * 0.9 + 3, y * 1.4, 3) - 0.5) * 0.14 + smooth(out / 10) * (n.fbm(x * 0.12, y * 0.2 + 50, 3) - 0.3) * 3;
  }
  outside(x, y) { const a = Math.max(0, Math.abs(x) - this.W / 2), b = Math.max(0, -this.H / 2 - y); return Math.hypot(a, b * 1.3); }
  // depth of the surface at a point of the cut
  z(x, y, d = this.dist(x, y), f = this.face(x, y)) {
    if (d > 0.1) return f;
    const t = smooth((0.1 - d) / 0.2);
    return f - DEEP * t * (0.85 + 0.15 * smooth(-d / 0.4)) - (this.n(x * 3.1 + 70, y * 3.1) - 0.5) * 0.14 * t;
  }

  // What the ground is made of at each cell, with hollows and sky taking after their neighbours.
  strata() {
    const W = this.W, H = this.H, solid = q => q === CELL.SOFT || q === CELL.ROCK || q === CELL.HARD, out = new Uint8Array(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      let v = this.base[r * W + c];
      if (!solid(v)) {
        let f = -1;
        for (let d = 1; d < 8 && f < 0; d++) for (const [a, b] of [[0, d], [-d, 0], [d, 0], [0, -d]]) { const cc = c + a, rr = r + b; if (cc >= 0 && rr >= 0 && cc < W && rr < H && solid(this.base[rr * W + cc])) { f = this.base[rr * W + cc]; break; } }
        v = f === CELL.SOFT ? CELL.SOFT : CELL.ROCK;
      }
      out[r * W + c] = v;
    }
    return out;
  }
  // Weights of soil, hard rock, unprobed ground and damp over the cut, `per` samples a cell, bottom row first.
  weights(per) {
    const W = this.W, H = this.H, m = this.m, st = this.st ||= this.strata(), w = W * per, h = H * per, O = new Uint8Array(w * h * 4), n = this.n;
    const at = (c, r) => clamp(r, 0, H - 1) * W + clamp(c, 0, W - 1);
    const bil = (x, y, f) => { const u = x + W / 2 - 0.5, v = H / 2 - y - 0.5, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r; return lerp(lerp(f(at(c, r)), f(at(c + 1, r)), a), lerp(f(at(c, r + 1)), f(at(c + 1, r + 1)), a), b); };
    const soil = i => st[i] === CELL.SOFT ? 1 : 0, hid = i => m.seen[i] ? 0 : 1, damp = i => wet(this.kind[i]) ? 1 : 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = -W / 2 + (i + 0.5) / per, y = -H / 2 + (j + 0.5) / per, o = (j * w + i) * 4;
      const wx = x + (n(x * 1.3 + 31, y * 1.3) - 0.5) * 0.5, wy = y + (n(x * 1.1, y * 1.1 + 17) - 0.5) * 0.6;
      // hard rock lies in angular lenses
      const c0 = Math.floor(x + W / 2), r0 = Math.floor(H / 2 - y); let d = 1;
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 0 || r < 0 || c >= W || r >= H || st[r * W + c] !== CELL.HARD) continue;
        const px = x - (c - W / 2 + 0.5), py = y - (H / 2 - r - 0.5), sk = ((c * 31 + r * 17) % 7 - 3) * 0.06;
        let e = rbox(px + py * sk, py, 0.5, 0.44, 0.22);
        if (c < W - 1 && st[r * W + c + 1] === CELL.HARD) e = Math.min(e, rbox(px - 0.5, py, 0.5, 0.4, 0));
        if (r < H - 1 && st[(r + 1) * W + c] === CELL.HARD) e = Math.min(e, rbox(px, py + 0.5, 0.42, 0.5, 0));
        d = Math.min(d, e);
      }
      d += (n(x * 2.2 + 80, y * 3) - 0.5) * 0.3;
      O[o] = bil(wx, wy, soil) * 255; O[o + 1] = clamp(0.5 - d * 2.5, 0, 1) * 255; O[o + 2] = bil(wx, wy, hid) * 255; O[o + 3] = clamp(bil(x, y, damp) * 1.3, 0, 1) * 255;
    }
    return O;
  }

  // Where lamps hang: spread through the workings.
  lamps() {
    const out = [], W = this.W;
    for (let i = 0; i < this.kind.length; i++) {
      const k = this.kind[i]; if (!worked(k)) continue;
      const c = i % W, r = (i / W) | 0;
      if (k === K.ROOM) { if (this.k(c, r - 1) !== K.ROOM && this.k(c - 1, r) === K.ROOM && this.k(c + 1, r) === K.ROOM || (this.k(c, r - 1) !== K.ROOM && this.k(c - 1, r) !== K.ROOM && this.k(c + 1, r) !== K.ROOM)) out.push(i); continue; }
      if (this.k(c, r - 1) || this.open(c, r - 1)) continue;
      if (out.some(j => Math.abs(j % W - c) + Math.abs(((j / W) | 0) - r) < 3)) continue;
      if ((c * 7 + r * 3) % 3 === 0 || !out.some(j => this.kind[j] === k)) out.push(i);
    }
    return out;
  }

  // Light reaching each cell through the hollows. Returns rgb per cell.
  glow() {
    const W = this.W, N = W * this.H, G = new Float32Array(N * 3);
    const COL = { [K.DRIFT]: [1, 0.62, 0.3], [K.ROOM]: [1, 0.72, 0.32], [K.PLAN]: [1, 0.2, 0.1], [K.SECRET]: [0.55, 1, 0.7], [K.BORE]: [0.85, 0.9, 1], [K.POOL]: [0.1, 0.4, 1], [K.FLOOD]: [0.15, 0.5, 0.9], [K.GOLD]: [1, 0.5, 0.1], [K.POCKET]: [0.3, 0.8, 1] };
    const AMB = { [K.DRIFT]: 0.35, [K.ROOM]: 0.4, [K.PLAN]: 0.45, [K.SECRET]: 0.45, [K.BORE]: 0.6, [K.POOL]: 0.6, [K.FLOOD]: 0.5, [K.GOLD]: 3, [K.POCKET]: 0.9 };
    const src = [];
    for (const i of this.lamps()) src.push([i, COL[this.kind[i]], this.kind[i] === K.ROOM ? 0.6 : 1.0]);
    for (let i = 0; i < N; i++) {
      const k = this.kind[i]; if (!k) continue;
      for (let j = 0; j < 3; j++) G[i * 3 + j] += COL[k][j] * AMB[k];
      const c = i % W, r = (i / W) | 0;
      if (this.open(c, r - 1) || this.open(c - 1, r) || this.open(c + 1, r)) src.push([i, [0.7, 0.8, 1], 0.9]);
    }
    for (const [s, col, p] of src) {
      const seen = new Map([[s, 0]]), q = [s];
      while (q.length) {
        const i = q.shift(), st = seen.get(i), e = p / (1 + st * st * 0.9);
        for (let j = 0; j < 3; j++) G[i * 3 + j] += col[j] * e;
        if (st < 4) for (const n of this.m.nb(i)) if (this.kind[n] && !seen.has(n)) { seen.set(n, st + 1); q.push(n); }
      }
    }
    // bleed one cell into the rock so filtering at the walls stays lit
    const O = Float32Array.from(G);
    for (let i = 0; i < N; i++) if (!this.kind[i]) {
      let cnt = 0; const a = [0, 0, 0];
      for (const n of this.m.nb(i)) if (this.kind[n]) { cnt++; for (let j = 0; j < 3; j++) a[j] += G[n * 3 + j]; }
      if (cnt) for (let j = 0; j < 3; j++) O[i * 3 + j] = a[j] / cnt;
    }
    return O;
  }
}

// Sample positions along an axis: fine across [lo, hi], coarsening outward.
export function axis(lo, hi, step, reachLo, reachHi, grow = 1.25) {
  const a = [], n = Math.round((hi - lo) / step);
  for (let i = 0; i <= n; i++) a.push(lo + i * step);
  let s = step, v = lo; while (v > lo - reachLo) { s = Math.min(s * grow, 6); v -= s; a.unshift(v); }
  const off = a.length - n - 1;
  s = step; v = hi; while (v < hi + reachHi) { s = Math.min(s * grow, 6); v += s; a.push(v); }
  return { a, off, n };
}

// The cut face as a grid of vertices. Rows run upward and stop at the skyline.
export function faceGrid(S, per = 8) {
  const st = 1 / per, X = axis(-S.W / 2, S.W / 2, st, 70, 70), Y = axis(-S.H / 2, S.H / 2 + 1, st, 45, 14, 1.3);
  const nx = X.a.length, ny = Y.a.length, P = new Float32Array(nx * ny * 3), A = new Float32Array(nx * ny * 4), I = [];
  const top = X.a.map(x => S.ground(x));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const o = j * nx + i, x = X.a[i], y = Math.min(Y.a[j], top[i]);
    P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = S.face(x, y);
    A[o * 4] = top[i] - y; A[o * 4 + 1] = 0; A[o * 4 + 2] = S.outside(x, y); A[o * 4 + 3] = 2;
    if (i < nx - 1 && j < ny - 1 && (Y.a[j] < top[i] || Y.a[j] < top[i + 1])) I.push(o, o + 1, o + nx, o + 1, o + nx + 1, o + nx);
  }
  const F = new Float32Array(nx * ny); for (let o = 0; o < F.length; o++) F[o] = P[o * 3 + 2];
  return { P, A, I, F, nx, ny, X, Y, top, N: new Float32Array(nx * ny * 3) };
}
// Carve the hollows into the grid and refresh its normals.
export function carve(S, G) {
  const { P, A, N, F, nx, ny, X, Y } = G, W = S.W;
  let i0 = X.off, i1 = X.off + X.n; while (i0 > 0 && X.a[i0] > -W / 2 - 4) i0--; while (i1 < nx - 1 && X.a[i1] < W / 2 + 4) i1++;
  const j0 = Math.max(0, Y.off - 3);
  for (let j = j0; j < ny; j++) for (let i = i0; i <= i1; i++) {
    const o = j * nx + i, x = P[o * 3], y = P[o * 3 + 1], d = S.dist(x, y);
    P[o * 3 + 2] = d > 0.1 ? F[o] : S.z(x, y, d, F[o]); A[o * 4 + 1] = clamp((F[o] - P[o * 3 + 2]) / DEEP, 0, 1); A[o * 4 + 3] = d;
  }
  const all = !G.done; G.done = true;
  for (let j = all ? 0 : j0; j < ny; j++) for (let i = all ? 0 : i0; i < (all ? nx : i1 + 1); i++) {
    const o = (j * nx + i) * 3, l = (j * nx + Math.max(0, i - 1)) * 3, r = (j * nx + Math.min(nx - 1, i + 1)) * 3, b = (Math.max(0, j - 1) * nx + i) * 3, t = (Math.min(ny - 1, j + 1) * nx + i) * 3;
    const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[t] - P[b], by = P[t + 1] - P[b + 1], bz = P[t + 2] - P[b + 2];
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = Math.sqrt(x * x + y * y + z * z);
    if (L < 1e-9) { x = 0; y = 0; z = 1; } else { x /= L; y /= L; z /= L; }
    N[o] = x; N[o + 1] = y; N[o + 2] = z;
  }
  return G;
}
