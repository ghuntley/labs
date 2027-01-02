// Groomed hair is stored as locks: a centre line each, with its width, the lock of strands it shows and how much
// light reaches each point. Here the locks are spread into ribbons, and loose strands are drawn out around them.
// No three.js here, so that tests can run it.

const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Lock flags.
export const ROUND = 1, LOOSE = 2;

// g: decoded groom. tiles: [u0, v0, u1, v1] per tile. q: { share, strands, round }.
// Returns flat arrays. `lo` indices draw a thinner but whole head of hair.
export function spread(g, tiles, q = {}) {
  const share = q.share ?? 1, loose = q.strands ?? 1, round = q.round ?? true;
  const P = [], N = [], T = [], UV = [], D = [], S = [], I = [];
  let n = 0;
  const vert = (x, y, z, nx, ny, nz, tx, ty, tz, u, v, a, b, c, d, sw = 0) => {
    P.push(x, y, z); N.push(nx, ny, nz); T.push(tx, ty, tz); UV.push(u, v); D.push(a, b, c, d); S.push(sw); return n++;
  };
  const cap = g.cap;
  if (cap) {
    const [u0, v0, u1, v1] = tiles[g.solid];
    for (let i = 0; i < cap.pos.length / 3; i++) vert(cap.pos[i * 3], cap.pos[i * 3 + 1], cap.pos[i * 3 + 2], cap.nor[i * 3], cap.nor[i * 3 + 1], cap.nor[i * 3 + 2], cap.tan[i * 3], cap.tan[i * 3 + 1], cap.tan[i * 3 + 2],
      u0 + (u1 - u0) * cap.uv[i * 2], v0 + (v1 - v0) * cap.uv[i * 2 + 1], 0.3, cap.d[i * 2], 0.4, cap.d[i * 2 + 1]);
    for (const i of cap.idx) I.push(i);
  }
  // every lock of every layer, in the order they were stored: the first of them already cover the head
  const all = [];
  for (const L of g.layers) for (let i = 0; i < L.n; i++) all.push([L, i]);
  all.sort((a, b) => a[0].rank[a[1]] - b[0].rank[b[1]]);
  const count = Math.max(1, Math.round(all.length * share)), cut = Math.round(count * (g.lo ?? 0.4));
  const grow = share < 1 ? Math.min(1.5, 1 / Math.sqrt(share)) : 1;
  let lo = I.length;
  const c = g.centre;
  const tan = new Float32Array(3 * 64), out = new Float32Array(3 * 64), pts = new Float32Array(3 * 64);

  const frame = (K) => {
    for (let k = 0; k < K; k++) {
      const a = Math.max(0, k - 1) * 3, b = Math.min(K - 1, k + 1) * 3, o = k * 3;
      let x = pts[b] - pts[a], y = pts[b + 1] - pts[a + 1], z = pts[b + 2] - pts[a + 2], l = Math.hypot(x, y, z) || 1;
      tan[o] = x / l; tan[o + 1] = y / l; tan[o + 2] = z / l;
      x = pts[o] - c[0]; y = pts[o + 1] - c[1]; z = pts[o + 2] - c[2]; if (y < 0) y *= 0.15;
      l = Math.hypot(x, y, z) || 1; out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l;
    }
  };

  const ribbon = (L, i, seed, w, tile, cols, occ, tint, twist, fade) => {
    const K = L.K, [u0, v0, u1, v1] = tiles[tile], flip = hash(seed + 3) < 0.5, base = n;
    const a0 = (hash(seed + 1) - 0.5) * 2 * twist, a1 = (hash(seed + 2) - 0.5) * 2 * twist;
    let bx = 0, by = 0, bz = 0;
    for (let k = 0; k < K; k++) {
      const o = k * 3, s = k / (K - 1), tx = tan[o], ty = tan[o + 1], tz = tan[o + 2];
      const ox = out[o], oy = out[o + 1], oz = out[o + 2];
      let x = ty * oz - tz * oy, y = tz * ox - tx * oz, z = tx * oy - ty * ox, l = Math.hypot(x, y, z);
      if (l < 0.15 && k) { x = bx; y = by; z = bz; l = 1; }
      x /= l || 1; y /= l || 1; z /= l || 1;
      if (k && x * bx + y * by + z * bz < 0) { x = -x; y = -y; z = -z; }
      bx = x; by = y; bz = z;
      const fx = y * tz - z * ty, fy = z * tx - x * tz, fz = x * ty - y * tx;
      const ang = a0 + (a1 - a0) * s, ca = Math.cos(ang), sa = Math.sin(ang);
      const sx = x * ca + fx * sa, sy = y * ca + fy * sa, sz = z * ca + fz * sa;
      const hw = w * 0.5 * (L.root + (1 - L.root) * ss(0, 0.3, s)) * (1 + (L.taper - 1) * ss(0.4, 1, s));
      const along = L.along[0] + (L.along[1] - L.along[0]) * s, cov = L.cover * (1 - fade * (1 - ss(0, 0.3, s)));
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1) * 2 - 1, bend = (1 - u * u) * L.bend * hw * 2;
        let nx = ox + sx * u * 0.45, ny = oy + sy * u * 0.45, nz = oz + sz * u * 0.45; const nl = Math.hypot(nx, ny, nz) || 1;
        const uu = (flip ? -u : u) * 0.5 + 0.5;
        vert(pts[o] + sx * u * hw + fx * bend, pts[o + 1] + sy * u * hw + fy * bend, pts[o + 2] + sz * u * hw + fz * bend, nx / nl, ny / nl, nz / nl, tx, ty, tz,
          u0 + (u1 - u0) * uu, v1 - (v1 - v0) * s, along, occ[i * K + k], tint, cov);
      }
      if (k) for (let j = 0; j < cols - 1; j++) { const a = base + (k - 1) * cols + j, b = a + cols; I.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  };

  // A single strand, or a few together, that always turns its face to the eye.
  const strand = (L, i, seed, w, reach, occ, tint) => {
    const K = L.K, [u0, v0, u1, v1] = tiles[g.strand], base = n, um = (u0 + u1) / 2, du = (u1 - u0) * 0.45;
    const m = (i * K) * 3, src = L.pos;
    const r1 = hash(seed) - 0.5, r2 = hash(seed + 7) - 0.5, r3 = hash(seed + 13) - 0.5, ph = hash(seed + 5) * 6.28, len = 0.75 + 0.25 * hash(seed + 9);
    const M = Math.max(3, Math.round(K * len));
    for (let k = 0; k < M; k++) {
      const o = k * 3, s = k / (K - 1), e = reach * (0.25 + s * s * 1.2), wob = Math.sin(s * 9 + ph) * reach * 0.3 * s;
      pts[o] = src[m + o] + r1 * e + out[o] * (e * 0.3 + wob); pts[o + 1] = src[m + o + 1] + r2 * e + out[o + 1] * e * 0.3; pts[o + 2] = src[m + o + 2] + r3 * e + out[o + 2] * (e * 0.3 + wob);
    }
    frame(M);
    for (let k = 0; k < M; k++) {
      const o = k * 3, s = k / (M - 1), hw = w * (1 - 0.7 * s), along = L.along[0] + (L.along[1] - L.along[0]) * s * len;
      for (const u of [-1, 1]) vert(pts[o], pts[o + 1], pts[o + 2], out[o], out[o + 1], out[o + 2], tan[o], tan[o + 1], tan[o + 2], um + du * u, v1 - (v1 - v0) * s, along, Math.min(1, occ[i * K + k] + 0.15), tint, 0.9, u * hw);
    }
    for (let k = 1; k < M; k++) { const a = base + (k - 1) * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };

  for (let q_ = 0; q_ < count; q_++) {
    const [L, i] = all[q_], K = L.K, seed = q_ * 1.37 + 0.5, fl = L.flag[i];
    for (let k = 0; k < K * 3; k++) pts[k] = L.pos[i * K * 3 + k];
    frame(K);
    const w = L.width[i] * grow, tint = L.tint[i];
    ribbon(L, i, seed, w, L.tile[i], round && fl & ROUND ? 3 : 2, L.occ, tint, L.twist, L.fade);
    if (fl & LOOSE && loose > 0) for (let j = 0; j < Math.round(loose * (L.loose || 1)); j++) { for (let k = 0; k < K * 3; k++) pts[k] = L.pos[i * K * 3 + k]; frame(K); strand(L, i, seed + j * 17.3, 0.0007, w * 0.9, L.occ, tint); }
    if (q_ === cut - 1) lo = I.length;
  }
  return { n, pos: new Float32Array(P), nor: new Float32Array(N), tan: new Float32Array(T), uv: new Float32Array(UV), d: new Float32Array(D), s: new Float32Array(S), idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), lo };
}
