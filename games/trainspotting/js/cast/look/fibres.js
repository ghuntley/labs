// Hair drawn strand by strand for close views on desktop tiers. Children are grown round stored guide strands
// (assets/cast/look/<id>_s.bin) and round the cards of brows and moustache.

function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function readGuides(d, q) {
  const { n, K, o, step, v } = d, P = new Float32Array(n * K * 3), N = new Float32Array(n * 6);
  for (let a = 0; a < 3; a++) {
    let r = 0;
    for (let i = 0; i < n; i++) {
      r += v.root[a * n + i]; let x = r; P[i * K * 3 + a] = x / q + o[a];
      for (let k = 1; k < K; k++) { x += v.d[(a * (K - 1) + k - 1) * n + i] * step; P[(i * K + k) * 3 + a] = x / q + o[a]; }
    }
  }
  for (let i = 0; i < n * 6; i++) N[i] = v.nrm[i] / 127;
  return { n, K, P, N, dens: Float32Array.from(v.dens, x => x / 255), per: d.per, spread: d.spread, clump: d.clump, width: d.width, frizz: d.frizz };
}

// Grows strands. G: { n, K, P, N (root and tip per guide), dens, per, spread, clump, width, frizz, src?, kind? }.
// Returns centre lines doubled into ribbons; the vertex shader spreads them to face the lens.
export function grow(G, share = 1, seed = 7) {
  const R = rng(seed), { K } = G, count = [];
  let total = 0;
  for (let i = 0; i < G.n; i++) { const c = Math.floor(G.per * share * (0.25 + 0.75 * G.dens[i]) + R()); count.push(c); total += c; }
  const nv = total * K * 2, o = { n: nv, P: new Float32Array(nv * 3), N: new Int8Array(nv * 3), T: new Int8Array(nv * 3), F: new Uint8Array(nv * 4), I: new Uint32Array(total * (K - 1) * 6), width: G.width };
  if (G.src) { o.src = new Uint16Array(nv); o.kind = new Uint8Array(nv); }
  const C = new Float32Array(K * 3), g = () => (R() + R() + R() - 1.5) / 1.5;
  let v = 0, t = 0;
  for (let i = 0; i < G.n; i++) {
    const b = i * K * 3, q = i * 6, nx = G.N[q], ny = G.N[q + 1], nz = G.N[q + 2];
    // two directions across the root
    let ax = G.P[b + 3] - G.P[b], ay = G.P[b + 4] - G.P[b + 1], az = G.P[b + 5] - G.P[b + 2];
    let ux = ay * nz - az * ny, uy = az * nx - ax * nz, uz = ax * ny - ay * nx, l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
    const tone = R(), sp = G.spread;
    for (let c = 0; c < count[i]; c++) {
      const ang = R() * 6.283, rad = Math.sqrt(R()) * sp, ou = Math.cos(ang) * rad, ow = Math.sin(ang) * rad, lift = (R() - 0.6) * sp * 0.5;
      const len = 0.65 + 0.4 * R(), cl = G.clump * (0.6 + 0.6 * R()), ph = R() * 6.283, fz = G.frizz * (R() < 0.04 ? 5 : 1), rnd = R();
      const depth = Math.min(1, Math.max(0, 0.55 + lift / (sp * 0.5) * 0.4 + (R() - 0.5) * 0.3));
      for (let k = 0; k < K; k++) {
        const s = k / (K - 1), f = Math.min(K - 1, s * len * (K - 1)), k0 = Math.min(K - 2, f | 0), m = f - k0, e = b + k0 * 3;
        const keep = 1 - Math.min(0.95, cl * s * s), wob = Math.sin(ph + s * 7) * fz * s, up = lift * Math.min(1, s * 3);
        const U = ou * keep + wob, W = ow * keep;
        C[k * 3] = G.P[e] + (G.P[e + 3] - G.P[e]) * m + ux * U + wx * W + nx * up;
        C[k * 3 + 1] = G.P[e + 1] + (G.P[e + 4] - G.P[e + 1]) * m + uy * U + wy * W + ny * up;
        C[k * 3 + 2] = G.P[e + 2] + (G.P[e + 5] - G.P[e + 2]) * m + uz * U + wz * W + nz * up;
      }
      for (let k = 0; k < K; k++) {
        const s = k / (K - 1), p = k * 3, p0 = k ? p - 3 : p, p1 = k < K - 1 ? p + 3 : p;
        let tx = C[p1] - C[p0], ty = C[p1 + 1] - C[p0 + 1], tz = C[p1 + 2] - C[p0 + 2]; l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        for (let e = 0; e < 2; e++) {
          const j = v + k * 2 + e;
          o.P[j * 3] = C[p]; o.P[j * 3 + 1] = C[p + 1]; o.P[j * 3 + 2] = C[p + 2];
          o.T[j * 3] = tx * 127; o.T[j * 3 + 1] = ty * 127; o.T[j * 3 + 2] = tz * 127;
          for (let a = 0; a < 3; a++) o.N[j * 3 + a] = (G.N[q + a] + (G.N[q + 3 + a] - G.N[q + a]) * s) * 127;
          o.F[j * 4] = s * 255; o.F[j * 4 + 1] = depth * 255; o.F[j * 4 + 2] = (0.5 * tone + 0.5 * rnd) * 255; o.F[j * 4 + 3] = e * 255;
          if (G.src) { o.src[j] = G.src[i * K + k]; o.kind[j] = G.kind[i]; }
        }
        if (k < K - 1) { const j = v + k * 2; o.I[t++] = j; o.I[t++] = j + 1; o.I[t++] = j + 3; o.I[t++] = j; o.I[t++] = j + 3; o.I[t++] = j + 2; }
      }
      v += K * 2;
    }
  }
  return o;
}

// The centre lines of facial hair cards, as guides.
export function faceGuides(H, positions, opt = {}) {
  const { d, rig } = H, v = d.v, grp = (d.fuzz || [])[0]; if (!grp) return null;
  const [K, n] = grp, k = 'fuzz' + K, A = v[k + '.a'], N = new Float32Array(n * 6), kind = new Uint8Array(n);
  for (let i = 0; i < n * 6; i++) N[i] = v[k + '.n'][i] / 127;
  const dens = new Float32Array(n);
  for (let i = 0; i < n; i++) { kind[i] = A[i * 9 + 8]; dens[i] = kind[i] === 1 ? 0.3 : 0.7; }
  return { n, K, P: positions(v[k + '.p'], d.o, rig.q), N, dens, src: v[k + '.s'], kind, per: 8, spread: 0.0018, clump: 0.45, width: 0.0002, frizz: 0.0003, ...opt };
}
