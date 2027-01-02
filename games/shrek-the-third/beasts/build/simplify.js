// Quadric edge-collapse simplification for dense sculpt meshes.
export function simplify(V, T, target, o = {}) {
  const nv = V.length / 3; let nt = T.length / 3; if (nt <= target) return { v: Array.from(V), t: Array.from(T) };
  const P = Float64Array.from(V), F = Int32Array.from(T), alive = new Uint8Array(nt).fill(1), Q = new Float64Array(nv * 10);
  const vf = Array.from({ length: nv }, () => []);
  for (let f = 0; f < nt; f++) {
    const a = F[f * 3], b = F[f * 3 + 1], c = F[f * 3 + 2]; vf[a].push(f); vf[b].push(f); vf[c].push(f);
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-20) continue; const ar = Math.sqrt(l); nx /= l; ny /= l; nz /= l;
    const d = -(nx * P[a * 3] + ny * P[a * 3 + 1] + nz * P[a * 3 + 2]);
    for (const i of [a, b, c]) { const q = i * 10; Q[q] += ar * nx * nx; Q[q + 1] += ar * nx * ny; Q[q + 2] += ar * nx * nz; Q[q + 3] += ar * nx * d; Q[q + 4] += ar * ny * ny; Q[q + 5] += ar * ny * nz; Q[q + 6] += ar * ny * d; Q[q + 7] += ar * nz * nz; Q[q + 8] += ar * nz * d; Q[q + 9] += ar * d * d; }
  }
  const keep = o.weight; // optional per-vertex importance multiplier
  const err = (a, b, x, y, z) => { const i = a * 10, j = b * 10; const q0 = Q[i] + Q[j], q1 = Q[i + 1] + Q[j + 1], q2 = Q[i + 2] + Q[j + 2], q3 = Q[i + 3] + Q[j + 3], q4 = Q[i + 4] + Q[j + 4], q5 = Q[i + 5] + Q[j + 5], q6 = Q[i + 6] + Q[j + 6], q7 = Q[i + 7] + Q[j + 7], q8 = Q[i + 8] + Q[j + 8], q9 = Q[i + 9] + Q[j + 9];
    return Math.max(0, q0 * x * x + 2 * q1 * x * y + 2 * q2 * x * z + 2 * q3 * x + q4 * y * y + 2 * q5 * y * z + 2 * q6 * y + q7 * z * z + 2 * q8 * z + q9); };
  // binary heap of [cost, a, b, stampA, stampB]
  const heap = [], stamp = new Int32Array(nv);
  const push = e => { let i = heap.length; heap.push(e); while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; const n = heap.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
  const best = (a, b) => { let bc = Infinity, bx = 0, by = 0, bz = 0;
    for (let k = 0; k < 3; k++) { const t = k * 0.5, x = P[a * 3] + (P[b * 3] - P[a * 3]) * t, y = P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * t, z = P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * t; const c = err(a, b, x, y, z); if (c < bc) { bc = c; bx = x; by = y; bz = z; } }
    const len = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    bc = bc + len * len * (o.reg ?? 1e-4) * (o.scale ?? 1); if (keep) bc *= Math.max(keep[a], keep[b]); if (o.maxLen && len > o.maxLen) bc *= 100;
    return [bc, bx, by, bz]; };
  const addE = (a, b) => { const r = best(a, b); push([r[0], a, b, stamp[a], stamp[b], r[1], r[2], r[3]]); };
  for (let f = 0; f < nt; f++) for (let k = 0; k < 3; k++) { const a = F[f * 3 + k], b = F[f * 3 + (k + 1) % 3]; if (a < b) addE(a, b); }
  const dead = new Uint8Array(nv); let live = nt;
  const N0 = new Float64Array(3), N1 = new Float64Array(3);
  const nrm = (o, a, b, c, v, x, y, z) => {
    const ax = a === v ? x : P[a * 3], ay = a === v ? y : P[a * 3 + 1], az = a === v ? z : P[a * 3 + 2];
    const ux = (b === v ? x : P[b * 3]) - ax, uy = (b === v ? y : P[b * 3 + 1]) - ay, uz = (b === v ? z : P[b * 3 + 2]) - az;
    const wx = (c === v ? x : P[c * 3]) - ax, wy = (c === v ? y : P[c * 3 + 1]) - ay, wz = (c === v ? z : P[c * 3 + 2]) - az;
    o[0] = uy * wz - uz * wy; o[1] = uz * wx - ux * wz; o[2] = ux * wy - uy * wx;
  };
  const flips = (v, w, x, y, z) => { for (const f of vf[v]) { if (!alive[f]) continue; const i0 = F[f * 3], i1 = F[f * 3 + 1], i2 = F[f * 3 + 2]; if (i0 === w || i1 === w || i2 === w) continue;
      nrm(N0, i0, i1, i2, -1, 0, 0, 0); nrm(N1, i0, i1, i2, v, x, y, z);
      const d = N0[0] * N1[0] + N0[1] * N1[1] + N0[2] * N1[2], l = Math.hypot(N0[0], N0[1], N0[2]) * Math.hypot(N1[0], N1[1], N1[2]); if (d < 0.3 * l) return true; } return false; };
  while (live > target && heap.length) {
    const [c, a, b, sa, sb, x, y, z] = pop(); if (dead[a] || dead[b] || sa !== stamp[a] || sb !== stamp[b]) continue;
    if (flips(a, b, x, y, z) || flips(b, a, x, y, z)) continue;
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z; for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    dead[b] = 1; stamp[a]++;
    const nf = []; for (const f of vf[a]) { if (!alive[f]) continue; if (F[f * 3] === b || F[f * 3 + 1] === b || F[f * 3 + 2] === b) { alive[f] = 0; live--; } else nf.push(f); }
    for (const f of vf[b]) { if (!alive[f]) continue; for (let k = 0; k < 3; k++) if (F[f * 3 + k] === b) F[f * 3 + k] = a; nf.push(f); }
    vf[a] = nf; vf[b] = null; if (keep) keep[a] = Math.max(keep[a], keep[b]);
    const nb = new Set(); for (const f of nf) for (let k = 0; k < 3; k++) if (F[f * 3 + k] !== a) nb.add(F[f * 3 + k]);
    for (const n of nb) addE(a, n);
  }
  const map = new Int32Array(nv).fill(-1), v = [], t = [];
  for (let f = 0; f < nt; f++) { if (!alive[f]) continue; for (let k = 0; k < 3; k++) { const i = F[f * 3 + k]; if (map[i] < 0) { map[i] = v.length / 3; v.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } t.push(map[i]); } }
  return { v, t };
}
