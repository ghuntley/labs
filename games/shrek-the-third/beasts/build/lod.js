// Levels of detail for packed models. Produces a reduced index list over the same vertices,
// so every LOD shares one vertex buffer, one skeleton and one surface table.
import { KIND } from './geo.js';

// Half-edge collapse driven by quadric error. Vertices are welded by position; open borders and
// material seams are held in place so garments and faces keep their outlines.
export function reduce(m, ratio, o = {}) { const g = reduceSteps(m, [ratio], o); for (;;) { const r = g.next(); if (r.done) return r.value[0]; } }

// Same, as a generator that yields now and then so the work can be spread over frames. Returns one index list per ratio.
export function* reduceSteps(m, ratios, o = {}) {
  const P = m.pos, I = m.index, S = m.surf, C = m.color, nv = P.length / 3, nt = I.length / 3;
  const targets = ratios.map(r => Math.max(o.min ?? 300, Math.floor(nt * r)));
  if (nt <= targets[0]) return ratios.map(() => I);
  const H = m.info?.extent || m.info?.height || 1.8, q = 20000 / H;

  // weld coincident vertices
  const weld = new Int32Array(nv), map = new Map(), rep = [];
  for (let i = 0; i < nv; i++) {
    const x = Math.round(P[i * 3] * q) + 32768, y = Math.round(P[i * 3 + 1] * q) + 32768, z = Math.round(P[i * 3 + 2] * q) + 32768;
    const k = (x * 65536 + y) * 65536 + z;
    let w = map.get(k); if (w === undefined) { w = rep.length; map.set(k, w); rep.push(i); } weld[i] = w;
  }
  yield;
  const W = rep.length, X = new Float64Array(W * 3);
  for (let w = 0; w < W; w++) { const i = rep[w] * 3; X[w * 3] = P[i]; X[w * 3 + 1] = P[i + 1]; X[w * 3 + 2] = P[i + 2]; }

  // faces: welded corners F and original corners O
  const F = new Int32Array(nt * 3), O = new Int32Array(nt * 3), alive = new Uint8Array(nt), vf = Array.from({ length: W }, () => []);
  const Q = new Float64Array(W * 10), lock = new Uint8Array(W);
  let live = 0;
  const addQ = (w, a, b, c, d, s) => { const k = w * 10; Q[k] += s * a * a; Q[k + 1] += s * a * b; Q[k + 2] += s * a * c; Q[k + 3] += s * a * d; Q[k + 4] += s * b * b; Q[k + 5] += s * b * c; Q[k + 6] += s * b * d; Q[k + 7] += s * c * c; Q[k + 8] += s * c * d; Q[k + 9] += s * d * d; };
  const edges = new Map();
  for (let f = 0; f < nt; f++) {
    const a = I[f * 3], b = I[f * 3 + 1], c = I[f * 3 + 2], A = weld[a], B = weld[b], Cc = weld[c];
    if (A === B || B === Cc || A === Cc) continue;
    F[f * 3] = A; F[f * 3 + 1] = B; F[f * 3 + 2] = Cc; O[f * 3] = a; O[f * 3 + 1] = b; O[f * 3 + 2] = c; alive[f] = 1; live++;
    vf[A].push(f); vf[B].push(f); vf[Cc].push(f);
    const ax = X[A * 3], ay = X[A * 3 + 1], az = X[A * 3 + 2];
    const ux = X[B * 3] - ax, uy = X[B * 3 + 1] - ay, uz = X[B * 3 + 2] - az, vx = X[Cc * 3] - ax, vy = X[Cc * 3 + 1] - ay, vz = X[Cc * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l > 0) { nx /= l; ny /= l; nz /= l; const d = -(nx * ax + ny * ay + nz * az), s = Math.sqrt(l) / H; addQ(A, nx, ny, nz, d, s); addQ(B, nx, ny, nz, d, s); addQ(Cc, nx, ny, nz, d, s); }
    const kind = S[a * 4 + 1];
    if (o.keepEyes && kind === KIND.eye) lock[A] = lock[B] = lock[Cc] = 1;
    for (let e = 0; e < 3; e++) { const i = F[f * 3 + e], j = F[f * 3 + (e + 1) % 3], k = i < j ? i * W + j : j * W + i; const prev = edges.get(k); edges.set(k, prev === undefined ? f * 3 + e : -1); }
  }
  yield;
  // border constraints
  for (const v of edges.values()) {
    if (v < 0) continue; const f = (v / 3) | 0, e = v % 3, A = F[f * 3 + e], B = F[f * 3 + (e + 1) % 3], Cc = F[f * 3 + (e + 2) % 3];
    const ex = X[B * 3] - X[A * 3], ey = X[B * 3 + 1] - X[A * 3 + 1], ez = X[B * 3 + 2] - X[A * 3 + 2], gx = X[Cc * 3] - X[A * 3], gy = X[Cc * 3 + 1] - X[A * 3 + 1], gz = X[Cc * 3 + 2] - X[A * 3 + 2];
    const nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx;
    let px = ey * nz - ez * ny, py = ez * nx - ex * nz, pz = ex * ny - ey * nx; const l = Math.hypot(px, py, pz); if (!l) continue; px /= l; py /= l; pz /= l;
    const d = -(px * X[A * 3] + py * X[A * 3 + 1] + pz * X[A * 3 + 2]), s = Math.hypot(ex, ey, ez) / H * 4; addQ(A, px, py, pz, d, s); addQ(B, px, py, pz, d, s);
  }

  const cost = (a, b) => { // collapse a into b
    if (lock[a]) return Infinity;
    const i = a * 10, j = b * 10, x = X[b * 3], y = X[b * 3 + 1], z = X[b * 3 + 2];
    const e = (Q[i] + Q[j]) * x * x + 2 * (Q[i + 1] + Q[j + 1]) * x * y + 2 * (Q[i + 2] + Q[j + 2]) * x * z + 2 * (Q[i + 3] + Q[j + 3]) * x + (Q[i + 4] + Q[j + 4]) * y * y + 2 * (Q[i + 5] + Q[j + 5]) * y * z + 2 * (Q[i + 6] + Q[j + 6]) * y + (Q[i + 7] + Q[j + 7]) * z * z + 2 * (Q[i + 8] + Q[j + 8]) * z + Q[i + 9] + Q[j + 9];
    const dx = x - X[a * 3], dy = y - X[a * 3 + 1], dz = z - X[a * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
    const ra = rep[a] * 4, rb = rep[b] * 4, dc = (Math.abs(C[ra] - C[rb]) + Math.abs(C[ra + 1] - C[rb + 1]) + Math.abs(C[ra + 2] - C[rb + 2])) / 765;
    return Math.max(0, e) * (1 + dc * 4) + l2 * (2e-4 + dc * 2e-3) * (S[ra] !== S[rb] ? 20 : 1);
  };

  // binary heap in flat arrays
  let hc = [], ha = [], hb = [], hs = [];
  const stamp = new Int32Array(W), dead = new Uint8Array(W);
  const push = (c, a, b) => { if (c === Infinity) return; let i = hc.length; const s = stamp[a] * 4096 + (stamp[b] & 4095); hc.push(c); ha.push(a); hb.push(b); hs.push(s);
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= c) break; hc[i] = hc[p]; ha[i] = ha[p]; hb[i] = hb[p]; hs[i] = hs[p]; i = p; } hc[i] = c; ha[i] = a; hb[i] = b; hs[i] = s; };
  const pop = () => { const c = hc.pop(), a = ha.pop(), b = hb.pop(), s = hs.pop(), n = hc.length; if (!n) return; let i = 0;
    for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && hc[k + 1] < hc[k]) k++; if (hc[k] >= c) break; hc[i] = hc[k]; ha[i] = ha[k]; hb[i] = hb[k]; hs[i] = hs[k]; i = k; } hc[i] = c; ha[i] = a; hb[i] = b; hs[i] = s; };
  const pair = (a, b) => { const c1 = cost(a, b), c2 = cost(b, a); if (c1 <= c2) push(c1, a, b); else push(c2, b, a); };
  let n = 0; for (const k of edges.keys()) { pair(Math.floor(k / W), k % W); if (++n % 4000 === 0) yield; }

  const ok = (a, b) => {
    const bx = X[b * 3], by = X[b * 3 + 1], bz = X[b * 3 + 2];
    for (const f of vf[a]) {
      if (!alive[f]) continue; const i0 = F[f * 3], i1 = F[f * 3 + 1], i2 = F[f * 3 + 2]; if (i0 === b || i1 === b || i2 === b) continue;
      const k = i0 === a ? 0 : i1 === a ? 1 : 2, u = F[f * 3 + (k + 1) % 3] * 3, v = F[f * 3 + (k + 2) % 3] * 3;
      const ex = X[v] - X[u], ey = X[v + 1] - X[u + 1], ez = X[v + 2] - X[u + 2];
      let gx = X[a * 3] - X[u], gy = X[a * 3 + 1] - X[u + 1], gz = X[a * 3 + 2] - X[u + 2];
      const n0x = ey * gz - ez * gy, n0y = ez * gx - ex * gz, n0z = ex * gy - ey * gx;
      gx = bx - X[u]; gy = by - X[u + 1]; gz = bz - X[u + 2];
      const n1x = ey * gz - ez * gy, n1y = ez * gx - ex * gz, n1z = ex * gy - ey * gx;
      const l = Math.sqrt((n0x * n0x + n0y * n0y + n0z * n0z) * (n1x * n1x + n1y * n1y + n1z * n1z));
      if (n0x * n1x + n0y * n1y + n0z * n1z < 0.25 * l) return false;
    }
    return true;
  };

  const res = [];
  for (const target of targets) {
    while (live > target && hc.length) {
      if (++n % 600 === 0) yield;
      const a = ha[0], b = hb[0], s = hs[0]; pop();
      if (dead[a] || dead[b] || s !== stamp[a] * 4096 + (stamp[b] & 4095)) continue;
      if (!ok(a, b)) continue;
      // replacement corner for each original vertex of a, taken from the faces that vanish
      const swap = new Map(); let any = -1;
      for (const f of vf[a]) { if (!alive[f]) continue; let ka = -1, kb = -1; for (let k = 0; k < 3; k++) { if (F[f * 3 + k] === a) ka = k; else if (F[f * 3 + k] === b) kb = k; }
        if (kb >= 0) { swap.set(O[f * 3 + ka], O[f * 3 + kb]); any = O[f * 3 + kb]; alive[f] = 0; live--; } }
      if (any < 0) continue;
      const list = vf[b].filter(f => alive[f]);
      for (const f of vf[a]) { if (!alive[f]) continue; for (let k = 0; k < 3; k++) if (F[f * 3 + k] === a) { const o0 = O[f * 3 + k]; let o1 = swap.get(o0);
          if (o1 === undefined) { o1 = any; if (S[o1 * 4] !== S[o0 * 4]) for (const g of list) for (let j = 0; j < 3; j++) if (F[g * 3 + j] === b && S[O[g * 3 + j] * 4] === S[o0 * 4]) { o1 = O[g * 3 + j]; break; } swap.set(o0, o1); }
          F[f * 3 + k] = b; O[f * 3 + k] = o1; }
        list.push(f); }
      vf[b] = list; vf[a] = null; dead[a] = 1; stamp[b]++; if (lock[a]) lock[b] = 1;
      for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
      const nb = new Set(); for (const f of list) for (let k = 0; k < 3; k++) if (F[f * 3 + k] !== b) nb.add(F[f * 3 + k]);
      for (const n of nb) pair(b, n);
    }
    const out = new I.constructor(live * 3); let j = 0;
    for (let f = 0; f < nt; f++) if (alive[f]) { out[j++] = O[f * 3]; out[j++] = O[f * 3 + 1]; out[j++] = O[f * 3 + 2]; }
    res.push(out);
  }
  return res;
}
