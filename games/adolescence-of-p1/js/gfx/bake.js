// Work done once per set: which edges are outer corners, where things shade the floor they stand on,
// and where light bounces off lit surfaces.

const FAR = 1000;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SKIP = new Set(['glow', 'lamps', 'glass', 'water', 'add', 'cut', 'propCut', 'decal', 'sign', 'win']);

// A coarse hash of boxes in space.
class Hash {
  constructor(c = 2) { this.c = c; this.m = new Map(); this.big = []; }
  key(i, j, k) { return (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512); }
  add(o, lo, hi) {
    const c = this.c, a = lo.map(v => Math.floor((v - 0.1) / c)), b = hi.map(v => Math.floor((v + 0.1) / c));
    if ((b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > 400) { this.big.push(o); return; }
    for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) { const q = this.key(i, j, k); let l = this.m.get(q); if (!l) this.m.set(q, l = []); l.push(o); }
  }
  some(p, f) {
    const c = this.c, l = this.m.get(this.key(Math.floor(p[0] / c), Math.floor(p[1] / c), Math.floor(p[2] / c)));
    if (l) for (const o of l) if (f(o)) return true;
    for (const o of this.big) if (f(o)) return true;
    return false;
  }
}
const bounds = pts => [[0, 1, 2].map(k => Math.min(...pts.map(p => p[k]))), [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])))];

function prep(f) {
  f.la = len(f.a); f.lb = len(f.b); f.ua = f.a.map(v => v / f.la); f.ub = f.b.map(v => v / f.lb);
  const n = cross(f.ua, f.ub), l = len(n) || 1; f.n = n.map(v => v / l);
  const [i0, i1, j0, j1] = f.inset || [0, 0, 0, 0];
  // the full rectangle, before any chamfer
  f.O = [0, 1, 2].map(k => f.o[k] - f.ua[k] * i0 - f.ub[k] * j0); f.LA = f.la + i0 + i1; f.LB = f.lb + j0 + j1;
}
const covers = (f, p, tol, grow = 0) => {
  const d = [p[0] - f.O[0], p[1] - f.O[1], p[2] - f.O[2]];
  if (Math.abs(dot(d, f.n)) > tol) return false;
  const s = dot(d, f.ua), t = dot(d, f.ub); return s > -grow && s < f.LA + grow && t > -grow && t < f.LB + grow;
};
const holds = (S, p) => { const d = [p[0] - S.o[0], p[1] - S.o[1], p[2] - S.o[2]]; for (let i = 0; i < 3; i++) { const t = dot(d, S.ax[i]) / S.l2[i]; if (t <= 0 || t >= 1) return false; } return true; };

// An edge is an outer corner when another face turns away behind it and nothing carries on past it.
export function findEdges(faces, solids) {
  const H = new Hash(), G = new Hash();
  for (const f of faces) { prep(f); const P = (s, t) => [0, 1, 2].map(k => f.O[k] + f.ua[k] * s + f.ub[k] * t); H.add(f, ...bounds([P(0, 0), P(f.LA, 0), P(0, f.LB), P(f.LA, f.LB)])); }
  for (const S of solids) { S.l2 = S.ax.map(a => dot(a, a)); const pts = []; for (let i = 0; i < 8; i++) pts.push([0, 1, 2].map(k => S.o[k] + (i & 1 ? S.ax[0][k] : 0) + (i & 2 ? S.ax[1][k] : 0) + (i & 4 ? S.ax[2][k] : 0))); G.add(S, ...bounds(pts)); }
  for (const f of faces) {
    if (!f.buf) continue;
    const e = Math.min(0.02, Math.min(f.LA, f.LB) * 0.3);
    const open = (side) => {
      // side 0: -a, 1: +a, 2: -b, 3: +b
      const alongA = side < 2, sg = side & 1 ? 1 : -1, out = (alongA ? f.ua : f.ub).map(v => v * sg), run = alongA ? f.ub : f.ua, L = alongA ? f.LB : f.LA;
      const start = sg > 0 ? (alongA ? f.LA : f.LB) : 0, dir = alongA ? f.ua : f.ub;
      const n = Math.min(6, Math.max(1, Math.round(L / 1.5))); let yes = 0;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n * L, m = [0, 1, 2].map(k => f.O[k] + dir[k] * start + run[k] * t);
        const past = [0, 1, 2].map(k => m[k] + out[k] * e), under = [0, 1, 2].map(k => past[k] - f.n[k] * e), back = [0, 1, 2].map(k => m[k] - f.n[k] * e);
        if (G.some(under, S => S !== f.solid && holds(S, under))) return false;
        if (H.some(past, g => g !== f && dot(g.n, f.n) > 0.95 && covers(g, past, 0.012))) return false;
        if (H.some(back, g => g !== f && dot(g.n, out) > 0.5 && covers(g, back, 0.012, 0.005))) yes++;
        else if (f.solid && H.some(back, g => g !== f && g.solid && g.solid !== f.solid && dot(g.n, out) > 0.5 && covers(g, back, 0.03, 0.005))) yes++;
      }
      return yes === n;
    };
    const o = [open(0), open(1), open(2), open(3)];
    if (!o.some(Boolean)) continue;
    const [i0, i1, j0, j1] = f.inset || [0, 0, 0, 0], E = f.buf.e;
    for (let j = 0; j <= f.nb; j++) for (let i = 0; i <= f.na; i++) {
      const s = i / f.na * f.la, t = j / f.nb * f.lb, k = (f.base + j * (f.na + 1) + i) * 4;
      const a0 = o[0] ? s + i0 : FAR, a1 = o[1] ? f.la - s + i1 : FAR, b0 = o[2] ? t + j0 : FAR, b1 = o[3] ? f.lb - t + j1 : FAR;
      // v runs against b
      if (f.swap) { E[k] = b1; E[k + 1] = b0; E[k + 2] = a0; E[k + 3] = a1; } else { E[k] = a0; E[k + 1] = a1; E[k + 2] = b1; E[k + 3] = b0; }
    }
  }
}

function blur(src, w, h, r) {
  if (r < 1) return src.slice();
  let a = src.slice(), b = new Float32Array(src.length); const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}

// Shade on the floor (y = 0) seen from above. R: tight contact, G: broad occlusion, B: occupied.
export function contactMap(bufs, [x0, z0, x1, z1], cell = 0.08) {
  cell = Math.max(cell, Math.max(x1 - x0, z1 - z0) / 512);
  const w = Math.ceil((x1 - x0) / cell), h = Math.ceil((z1 - z0) / cell), near = new Float32Array(w * h), wide = new Float32Array(w * h), top = new Float32Array(w * h);
  const mark = (x, y, z) => {
    const i = ((x - x0) / cell) | 0, j = ((z - z0) / cell) | 0; if (x < x0 || z < z0 || i >= w || j >= h) return;
    const k = j * w + i; if (y > top[k]) top[k] = y;
    if (y < 0.3) near[k] = Math.max(near[k], 1 - y / 0.3 * 0.5);
    if (y < 1.6) wide[k] = Math.max(wide[k], 1 - y / 1.6 * 0.7);
  };
  for (const b of bufs.values()) {
    if (SKIP.has(b.key)) continue;
    const P = b.p, I = b.i;
    for (let t = 0; t < I.length; t += 3) {
      const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3;
      const ax = P[A], ay = P[A + 1], az = P[A + 2], bx = P[B], by = P[B + 1], bz = P[B + 2], cx = P[C], cy = P[C + 1], cz = P[C + 2];
      const lo = Math.min(ay, by, cy), hi = Math.max(ay, by, cy);
      if (hi < 0.06 || lo > 2.2) continue;
      if (Math.max(ax, bx, cx) < x0 || Math.min(ax, bx, cx) > x1 || Math.max(az, bz, cz) < z0 || Math.min(az, bz, cz) > z1) continue;
      const L = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz));
      if (L > 200) continue;
      const n = Math.min(300, Math.max(1, Math.ceil(L / (cell * 0.9))));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, y = ay + (by - ay) * u + (cy - ay) * v;
        if (y > 0.04 && y < 2.2) mark(ax + (bx - ax) * u + (cx - ax) * v, y, az + (bz - az) * u + (cz - az) * v);
      }
    }
  }
  // hollow shells read as solid once their rims close up
  const fill = (src) => {
    const out = src.slice(), R = Math.round(0.6 / cell);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x; if (src[k] > 0) continue;
      let v = 1, ok = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let f = 0; for (let s = 1; s <= R; s++) { const i = x + dx * s, j = y + dy * s; if (i < 0 || j < 0 || i >= w || j >= h) break; if (src[j * w + i] > 0) { f = src[j * w + i]; break; } }
        if (!f) { ok = false; break; } v = Math.min(v, f);
      }
      if (ok) out[k] = v;
    }
    return out;
  };
  const N = fill(near), Wd = fill(wide);
  const r1 = blur(N, w, h, Math.max(1, Math.round(0.12 / cell))), r2 = blur(Wd, w, h, Math.max(1, Math.round(0.55 / cell)));
  const data = new Uint8Array(w * h * 4);
  for (let k = 0; k < w * h; k++) { data[k * 4] = Math.min(255, r1[k] * 255 * 1.5); data[k * 4 + 1] = Math.min(255, r2[k] * 255 * 1.3); data[k * 4 + 2] = Wd[k] > 0 || top[k] > 0 ? 255 : 0; data[k * 4 + 3] = 255; }
  return { data, w, h, x0, z0, cell, top, at(x, z, c = 2) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= w || j >= h ? 0 : data[(j * w + i) * 4 + c] / 255; } };
}

// Average albedo of the textures that are not tinted.
const ALBEDO = { raised: 0.5, acoustic: 0.55, planks: 0.3, panels: 0.25, walnut: 0.15, oak: 0.4, wood: 0.15, brick: 0.3, ybrick: 0.4, lino: 0.4, paving: 0.4, leaves: 0.25, snow: 0.8, bark: 0.2 };

// One bounce: gather the light falling on coarse patches of surface and send some of it back out, tinted.
export function bounceLights(bufs, lamps, sun, gain = 1, detail = 2) {
  const C = detail > 1 ? 2.5 : 3.5, cells = new Map();
  for (const b of bufs.values()) {
    if (SKIP.has(b.key)) continue;
    const P = b.p, I = b.i, alb = b.gain > 1 ? 0.5 : ALBEDO[b.key] ?? (b.key === 'prop' ? 0.3 : 1), step = Math.max(1, Math.floor(I.length / 3 / 6000)) * 3;
    for (let t = 0; t < I.length; t += step) {
      const A = I[t] * 3, B = I[t + 1] * 3, D = I[t + 2] * 3;
      const u = [P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2]], v = [P[D] - P[A], P[D + 1] - P[A + 1], P[D + 2] - P[A + 2]], n = cross(u, v), l = len(n);
      if (l < 1e-5) continue;
      const area = Math.min(l / 2, 50) * (step / 3), x = (P[A] + P[B] + P[D]) / 3, y = (P[A + 1] + P[B + 1] + P[D + 1]) / 3, z = (P[A + 2] + P[B + 2] + P[D + 2]) / 3;
      if (Math.abs(x) > 60 || Math.abs(z) > 60) continue;
      const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l, side = Math.abs(ny) > 0.7 ? (ny > 0 ? 0 : 1) : Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 2 : 3) : (nz > 0 ? 4 : 5);
      const key = `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)},${side}`;
      let c = cells.get(key); if (!c) cells.set(key, c = { a: 0, p: [0, 0, 0], n: [0, 0, 0], c: [0, 0, 0] });
      c.a += area; c.p[0] += x * area; c.p[1] += y * area; c.p[2] += z * area; c.n[0] += nx * area; c.n[1] += ny * area; c.n[2] += nz * area;
      for (let k = 0; k < 3; k++) c.c[k] += Math.min(0.9, b.c[A + k] * alb) * area;
    }
  }
  const out = [];
  for (const c of cells.values()) {
    if (c.a < 0.5) continue;
    const p = c.p.map(v => v / c.a), nl = len(c.n) || 1, n = c.n.map(v => v / nl), L = [0, 0, 0];
    for (const l of lamps) {
      const d = [l.x - p[0], l.y - p[1], l.z - p[2]], d2 = dot(d, d), R2 = l.r * l.r; if (d2 > R2) continue;
      let w = 1 - d2 / R2; w *= w; const k = Math.max(0, dot(d, n) / Math.sqrt(d2 + 1e-3)) * l.i * w / (1 + d2 * (l.f ?? 0.35));
      for (let i = 0; i < 3; i++) L[i] += l.c[i] * k;
    }
    if (sun) { const k = Math.max(0, dot(sun.dir, n)); for (let i = 0; i < 3; i++) L[i] += sun.c[i] * k; }
    const k = gain * Math.min(c.a, C * C) / (C * C) * 1.6, col = L.map((v, i) => v * c.c[i] / c.a * k), e = col[0] + col[1] + col[2];
    if (e > 0.01) out.push({ x: p[0] + n[0] * 0.4, y: p[1] + n[1] * 0.4, z: p[2] + n[2] * 0.4, n, c: col, r: C * 2.4, e });
  }
  out.sort((a, b) => b.e - a.e);
  return out.slice(0, detail > 1 ? 48 : 20);
}
