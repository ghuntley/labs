// Reduces a textured mesh by collapsing edges onto surviving vertices, cheapest first.
// Seams in the texture layout stay intact. Returns one index list per target (descending).
export function simplify(pos, idx, targets, { weight = null, uv = null, part = null, free = false, nor = null } = {}) {
  const nv = pos.length / 3;
  const weld = new Int32Array(nv), seen = new Map(), P = [];
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], k = `${Math.round(x * 5000)},${Math.round(y * 5000)},${Math.round(z * 5000)}`;
    let w = seen.get(k); if (w === undefined) { w = P.length / 3; seen.set(k, w); P.push(x, y, z); }
    weld[i] = w;
  }
  const np = P.length / 3, list = [];
  for (let i = 0; i < idx.length; i += 3) { const a = weld[idx[i]], b = weld[idx[i + 1]], c = weld[idx[i + 2]]; if (a !== b && b !== c && a !== c) list.push(idx[i], idx[i + 1], idx[i + 2]); }
  const T = Int32Array.from(list), nt = T.length / 3, alive = new Uint8Array(nt).fill(1), adj = Array.from({ length: np }, () => []);
  const W = new Float64Array(np).fill(1), G = new Int32Array(np);
  for (let i = 0; i < nv; i++) { if (weight) W[weld[i]] = Math.max(W[weld[i]], weight[i]); if (part) G[weld[i]] = part[i]; }
  const Q = new Float64Array(np * 10), QS = new Float64Array(np);
  const plane = (p, a, b, c, d, w) => { const o = p * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; QS[p] += w; };
  const err = (u, v) => {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], o = u * 10, q = v * 10, s = i => Q[o + i] + Q[q + i];
    return Math.max(0, s(0) * x * x + 2 * s(1) * x * y + 2 * s(2) * x * z + 2 * s(3) * x + s(4) * y * y + 2 * s(5) * y * z + 2 * s(6) * y + s(7) * z * z + 2 * s(8) * z + s(9)) / Math.sqrt(QS[u] + QS[v] + 1e-12);
  };
  const has = (t, p) => weld[T[t * 3]] === p || weld[T[t * 3 + 1]] === p || weld[T[t * 3 + 2]] === p;
  const corner = (t, p) => (weld[T[t * 3]] === p ? t * 3 : weld[T[t * 3 + 1]] === p ? t * 3 + 1 : t * 3 + 2);
  const edges = new Map(), ek = (a, b) => (a < b ? a * np + b : b * np + a);
  const N = new Float64Array(nt * 3);
  const normal = (ax, ay, az, b, c, out) => {
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1e-15;
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l; return l;
  };
  const n0 = [0, 0, 0], n1 = [0, 0, 0];
  for (let t = 0; t < nt; t++) {
    const a = weld[T[t * 3]], b = weld[T[t * 3 + 1]], c = weld[T[t * 3 + 2]];
    adj[a].push(t); adj[b].push(t); adj[c].push(t);
    const l = normal(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], b, c, n0); N.set(n0, t * 3);
    const d = -(n0[0] * P[a * 3] + n0[1] * P[a * 3 + 1] + n0[2] * P[a * 3 + 2]), w = l * 0.5;
    for (const p of [a, b, c]) plane(p, n0[0], n0[1], n0[2], d, w);
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = ek(i, j), e = edges.get(k); if (e) e.n++; else edges.set(k, { n: 1, i, j, t }); }
  }
  const rim = new Uint8Array(np), lock = new Uint8Array(np);
  for (const e of edges.values()) {
    if (e.n > 2) { lock[e.i] = lock[e.j] = 1; continue; }
    if (e.n !== 1) continue;
    const { i, j, t } = e; rim[i] = rim[j] = 1;
    const ex = P[j * 3] - P[i * 3], ey = P[j * 3 + 1] - P[i * 3 + 1], ez = P[j * 3 + 2] - P[i * 3 + 2], nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2];
    let a = ey * nz - ez * ny, b = ez * nx - ex * nz, c = ex * ny - ey * nx; const l = Math.hypot(a, b, c) || 1e-12; a /= l; b /= l; c /= l;
    const d = -(a * P[i * 3] + b * P[i * 3 + 1] + c * P[i * 3 + 2]), w = l * l * 4;
    plane(i, a, b, c, d, w); plane(j, a, b, c, d, w);
  }

  const H = [];
  const push = e => { let i = H.length; H.push(e); while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; };
  const pop = () => { const top = H[0], e = H.pop(); if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return top; };
  if (free) lock.fill(0);
  const stamp = new Int32Array(np), dead = new Uint8Array(np);
  const cost = (u, v) => {
    const len = (P[u * 3] - P[v * 3]) ** 2 + (P[u * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[u * 3 + 2] - P[v * 3 + 2]) ** 2;
    return (err(u, v) + len * Math.sqrt(len) * 0.02) * W[u] * (G[u] !== G[v] ? 6 : 1);
  };
  const offer = (u, v) => { if (!lock[u]) push([cost(u, v), u, v, stamp[u], stamp[v], 0]); if (!lock[v]) push([cost(v, u) * 1.0001, v, u, stamp[v], stamp[u], 0]); };
  for (const e of edges.values()) offer(e.i, e.j);

  const from = [], to = [];
  let count = nt, loose = free;
  const uvArea = (a, b, c) => (uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1]);

  // Checks a collapse and returns how far it drags the texture, in square metres; -1 when it may not happen.
  const check = (u, v) => {
    const A = adj[u] = adj[u].filter(t => alive[t]);
    from.length = to.length = 0; let gone = 0;
    for (const t of A) if (has(t, v)) {
      const a = T[corner(t, u)], b = T[corner(t, v)], k = from.indexOf(a);
      if (k >= 0 && to[k] !== b && !loose) return -1;
      if (k < 0) { from.push(a); to.push(b); } gone++;
    }
    if (!gone) return -1;
    if (!loose && (gone > 2 || (rim[u] && (!rim[v] || gone > 1)) || (gone === A.length && !rim[u]))) return -1;
    const ux = P[u * 3], uy = P[u * 3 + 1], uz = P[u * 3 + 2], vx = P[v * 3], vy = P[v * 3 + 1], vz = P[v * 3 + 2];
    let drag = 0, best = -Infinity;
    for (const t of A) {
      if (has(t, v)) continue;
      const c = corner(t, u), k = from.indexOf(T[c]); if (k < 0 && !loose) return -1;
      const o = t * 3, i = c - o, wb = T[o + (i + 1) % 3], wc = T[o + (i + 2) % 3], b = weld[wb], d = weld[wc];
      normal(ux, uy, uz, b, d, n0);
      const l = normal(vx, vy, vz, b, d, n1);
      if (l < 1e-9 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < (loose ? 0 : 0.4)) return -1;
      if (nor) {
        // never turn a face away from the way its corners are lit
        const q = to[Math.max(k, 0)] * 3, q1 = wb * 3, q2 = wc * 3;
        const mx = nor[q] + nor[q1] + nor[q2], my = nor[q + 1] + nor[q1 + 1] + nor[q2 + 1], mz = nor[q + 2] + nor[q1 + 2] + nor[q2 + 2];
        const ml = Math.hypot(mx, my, mz) || 1, facing = (n1[0] * mx + n1[1] * my + n1[2] * mz) / ml;
        if (facing < 0.25 && (facing < 0 || l > 2e-4)) return -1;
      } else if (n1[0] * N[o] + n1[1] * N[o + 1] + n1[2] * N[o + 2] < (loose ? -0.2 : 0.3)) return -1;
      if (!uv || k < 0) continue;
      const wa = T[c], wn = to[k], s0 = uvArea(wa, wb, wc), s1 = uvArea(wn, wb, wc);
      if (!loose && s0 * s1 < 0 && Math.abs(s0) > 1e-7 && Math.abs(s1) > 1e-7) return -1;
      // where u falls in the new triangle, and what the texture says there
      const ex = P[b * 3] - vx, ey = P[b * 3 + 1] - vy, ez = P[b * 3 + 2] - vz, fx = P[d * 3] - vx, fy = P[d * 3 + 1] - vy, fz = P[d * 3 + 2] - vz, gx = ux - vx, gy = uy - vy, gz = uz - vz;
      const ee = ex * ex + ey * ey + ez * ez, ef = ex * fx + ey * fy + ez * fz, ff = fx * fx + fy * fy + fz * fz, ge = gx * ex + gy * ey + gz * ez, gf = gx * fx + gy * fy + gz * fz;
      const det = ee * ff - ef * ef; if (det < 1e-16) continue;
      const s = (ff * ge - ef * gf) / det, r = (ee * gf - ef * ge) / det, inside = Math.min(s, r, 1 - s - r);
      if (inside > best) {
        best = inside;
        const du = uv[wn * 2] + s * (uv[wb * 2] - uv[wn * 2]) + r * (uv[wc * 2] - uv[wn * 2]) - uv[wa * 2];
        const dv = uv[wn * 2 + 1] + s * (uv[wb * 2 + 1] - uv[wn * 2 + 1]) + r * (uv[wc * 2 + 1] - uv[wn * 2 + 1]) - uv[wa * 2 + 1];
        const scale = Math.min(40, l / Math.max(Math.abs(s1), 1e-9)); // square metres per unit of texture
        drag = Math.min(0.01, (du * du + dv * dv) * scale);
      }
    }
    return drag;
  };
  const mark = new Int32Array(np); let tick = 0;
  const collapse = (u, v) => {
    const A = adj[u];
    // the two ends may share only the corners of the faces between them
    tick++; let shared = 0, gone = 0;
    for (const t of adj[v]) if (alive[t]) for (let i = 0; i < 3; i++) mark[weld[T[t * 3 + i]]] = tick;
    for (const t of A) { if (has(t, v)) gone++; for (let i = 0; i < 3; i++) { const p = weld[T[t * 3 + i]]; if (p !== u && p !== v && mark[p] === tick) { mark[p] = 0; shared++; } } }
    if (shared > gone && !loose) return false;
    for (const t of A) {
      if (has(t, v)) { alive[t] = 0; count--; continue; }
      const c = corner(t, u); T[c] = to[Math.max(0, from.indexOf(T[c]))]; adj[v].push(t);
    }
    for (let i = 0; i < 10; i++) Q[v * 10 + i] += Q[u * 10 + i];
    QS[v] += QS[u]; rim[v] |= rim[u]; dead[u] = 1; adj[u] = null; stamp[v]++;
    adj[v] = adj[v].filter(t => alive[t]); tick++;
    for (const t of adj[v]) for (let i = 0; i < 3; i++) { const p = weld[T[t * 3 + i]]; if (p !== v && mark[p] !== tick) { mark[p] = tick; offer(v, p); } }
    return true;
  };

  const run = goal => {
    while (count > goal && H.length) {
      const e = pop(), [c, u, v, su, sv, full] = e;
      if (dead[u] || dead[v] || su !== stamp[u] || sv !== stamp[v]) continue;
      const drag = check(u, v); if (drag < 0) continue;
      if (!full && drag > 0) { e[0] = c + drag * Math.sqrt(drag) * 2 * W[u]; e[5] = 1; if (H.length && e[0] > H[0][0]) { push(e); continue; } }
      collapse(u, v);
    }
  };
  return targets.map(goal => {
    run(goal);
    // when seams hold too much back, let them give
    if (count > goal * 1.25 && !loose) {
      loose = true; lock.fill(0); H.length = 0; const done = new Set();
      for (let t = 0; t < nt; t++) if (alive[t]) for (let i = 0; i < 3; i++) { const a = weld[T[t * 3 + i]], b = weld[T[t * 3 + (i + 1) % 3]], k = ek(a, b); if (!done.has(k)) { done.add(k); offer(a, b); } }
      run(goal);
    }
    const I = []; for (let t = 0; t < nt; t++) if (alive[t]) I.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
    return Uint16Array.from(I);
  });
}
