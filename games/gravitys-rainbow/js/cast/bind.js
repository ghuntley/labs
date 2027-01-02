// Runtime binding of garment vertices to nearby body points, and expansion of hair cards.

/** Uniform grid over a point set for nearest-neighbour queries. */
export class Grid {
  constructor(P, cell = 0.04) {
    this.P = P; this.cell = cell; const n = P.length / 3;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n * 3; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
    this.o = [x0, y0, z0]; this.d = [x1 - x0, y1 - y0, z1 - z0].map(e => Math.floor(e / cell) + 1);
    const [nx, ny, nz] = this.d, cnt = new Int32Array(nx * ny * nz + 1), id = new Int32Array(n);
    for (let i = 0; i < n; i++) { id[i] = this.at(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); cnt[id[i] + 1]++; }
    for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
    this.start = cnt; this.items = new Int32Array(n); const fill = cnt.slice();
    for (let i = 0; i < n; i++) this.items[fill[id[i]]++] = i;
    this.bi = new Int32Array(8); this.bd = new Float32Array(8);
  }
  c(v, a) { const i = Math.floor((v - this.o[a]) / this.cell); return i < 0 ? 0 : i >= this.d[a] ? this.d[a] - 1 : i; }
  at(x, y, z) { return (this.c(z, 2) * this.d[1] + this.c(y, 1)) * this.d[0] + this.c(x, 0); }
  /** k nearest; results in this.bi / this.bd (distances). */
  knn(x, y, z, k) {
    const { bi, bd, P, items, start } = this, [nx, ny, nz] = this.d, cx = this.c(x, 0), cy = this.c(y, 1), cz = this.c(z, 2);
    let found = 0; bd.fill(1e9);
    // distance from the query to the grid box, so far queries still search enough rings
    const out = Math.max(0, this.o[0] - x, x - this.o[0] - nx * this.cell, this.o[1] - y, y - this.o[1] - ny * this.cell, this.o[2] - z, z - this.o[2] - nz * this.cell);
    for (let r = 0; r < 64; r++) {
      for (let k3 = cz - r; k3 <= cz + r; k3++) { if (k3 < 0 || k3 >= nz) continue;
        for (let j = cy - r; j <= cy + r; j++) { if (j < 0 || j >= ny) continue;
          const edge = Math.abs(k3 - cz) === r || Math.abs(j - cy) === r;
          for (let i = cx - r; i <= cx + r; i += edge || r === 0 ? 1 : 2 * r) { if (i < 0 || i >= nx) continue;
            const c = (k3 * ny + j) * nx + i;
            for (let q = start[c]; q < start[c + 1]; q++) {
              const v = items[q], dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
              if (d >= bd[k - 1]) continue;
              let m = k - 1; while (m > 0 && bd[m - 1] > d) { bd[m] = bd[m - 1]; bi[m] = bi[m - 1]; m--; }
              bd[m] = d; bi[m] = v; found++;
            } } } }
      const lim = r * this.cell + out;
      if (found >= k && bd[k - 1] <= lim * lim) break;
      if (r > nx + ny + nz) break;
    }
    for (let i = 0; i < k; i++) { if (bd[i] >= 1e9) { bi[i] = bi[0]; bd[i] = bd[0]; } bd[i] = Math.sqrt(bd[i]); }
    return this;
  }
}

/** Four-neighbour inverse-distance binding. */
export function bindTo(grid, P, soft = 0.01, spread = 0.5) {
  const n = P.length / 3, bi = new Uint16Array(n * 4), bw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const { bi: I, bd: D } = grid.knn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 4), s = soft + D[0] * spread;
    let t = 0; const w = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) { w[j] = 1 / ((D[j] + s) ** 2); t += w[j]; }
    let acc = 0; for (let j = 3; j >= 0; j--) { bi[i * 4 + j] = I[j]; const q = j ? Math.round((w[j] / t) * 255) : 255 - acc; bw[i * 4 + j] = Math.max(0, q); acc += q; }
  }
  return { bi, bw };
}

export function nearest(grid, P) {
  const n = P.length / 3, o = new Uint16Array(n);
  for (let i = 0; i < n; i++) o[i] = grid.knn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 1).bi[0];
  return o;
}

/** Expand packed hair cards into ribbons. Returns float arrays. */
export function expandHair(pk, r, tiles) {
  if (r.tiles) tiles = r.tiles;
  const V = pk.view, hdr = r.cards ? V(r.cards) : new Uint8Array(0), nc = hdr.length / 8;
  const cp = nc ? pk.f32(r.cp, r.hq) : null, cn = nc ? V(r.cn) : null, ct = r.ct ? V(r.ct) : null;
  const sh = r.sh, shP = sh ? pk.f32(sh.pos, r.hq) : new Float32Array(0), shT = sh ? V(sh.tri) : new Uint16Array(0);
  let nv = shP.length / 3, nt = shT.length;
  for (let c = 0; c < nc; c++) { const K = hdr[c * 8], C = hdr[c * 8 + 2]; nv += K * C; nt += (K - 1) * (C - 1) * 6; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), att = new Uint8Array(nv * 4);
  const idx = new Uint32Array(nt);
  let o = shP.length / 3, io = shT.length;
  if (sh) {
    pos.set(shP); uv.set(pk.f32(sh.uv, 1 / 65532)); for (let i = 1; i < o * 2; i += 2) uv[i] = 1 - uv[i]; att.set(V(sh.att)); idx.set(shT);
    const t = V(sh.tan); for (let i = 0; i < o; i++) for (let a = 0; a < 3; a++) { tan[i * 3 + a] = t[i * 8 + a] / 120; nor[i * 3 + a] = t[i * 8 + 3 + a] / 120; }
  }
  const spans = [], root = r.beard ? new Uint32Array(nv) : null; let p0 = 0;
  if (root) for (let i = 0; i < o; i++) root[i] = i;
  for (let c = 0; c < nc; c++) {
    const h = c * 8, K = hdr[h], T = tiles[hdr[h + 1]], C = hdr[h + 2], rnd = hdr[h + 4], bend = hdr[h + 5] / 255, a0 = hdr[h + 6] / 255, fade = hdr[h + 7] / 255;
    const start = io;
    for (let k = 0; k < K; k++) {
      const i = p0 + k, a = (p0 + Math.max(0, k - 1)) * 3, b = (p0 + Math.min(K - 1, k + 1)) * 3;
      let tx = cp[b] - cp[a], ty = cp[b + 1] - cp[a + 1], tz = cp[b + 2] - cp[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const nx = (cn[i * 4] - 64) / 60, ny = (cn[i * 4 + 1] - 64) / 60, nz = (cn[i * 4 + 2] - 64) / 60, w = cn[i * 4 + 3] * 0.0004;
      let sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx; l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const bx = sy * tz - sz * ty, by = sz * tx - sx * tz, bz = sx * ty - sy * tx;
      const s = k / (K - 1), al = a0 + (1 - a0) * s, alpha = 1 - fade * Math.max(0, 1 - s / 0.2);
      for (let j = 0; j < C; j++) {
        const u = j / (C - 1), q = u - 0.5, d = q * q * 4 * bend * w, v = o + k * C + j;
        pos[v * 3] = cp[i * 3] + sx * q * w - bx * d; pos[v * 3 + 1] = cp[i * 3 + 1] + sy * q * w - by * d; pos[v * 3 + 2] = cp[i * 3 + 2] + sz * q * w - bz * d;
        tan[v * 3] = tx; tan[v * 3 + 1] = ty; tan[v * 3 + 2] = tz; nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
        uv[v * 2] = T[0] + u * (T[2] - T[0]); uv[v * 2 + 1] = 1 - (T[3] - s * (T[3] - T[1])); // textures load top row first
        if (root) root[v] = o;
        att[v * 4] = al * 255; att[v * 4 + 1] = rnd; att[v * 4 + 2] = ct ? ct[i] : 0; att[v * 4 + 3] = alpha * 255;
      }
    }
    for (let k = 0; k < K - 1; k++) for (let j = 0; j < C - 1; j++) { const v = o + k * C + j; idx[io++] = v; idx[io++] = v + 1; idx[io++] = v + C + 1; idx[io++] = v; idx[io++] = v + C + 1; idx[io++] = v + C; }
    spans.push([start, io, ((c * 0.6180339887) % 1) + hdr[h + 3] * 0.12]);
    o += K * C; p0 += K;
  }
  // lower LODs keep a share of the cards, favouring inner layers
  const sorted = spans.map(s => s[2]).sort((a, b) => a - b);
  const lod = (keep, l) => {
    const lim = sorted[Math.floor(sorted.length * keep)] ?? 9, kept = spans.filter(s => s[2] < lim), S = sh?.lods ? V(sh.lods[l]) : shT;
    const out = new Uint32Array(S.length + kept.reduce((n, s) => n + s[1] - s[0], 0)); out.set(S); let q = S.length;
    for (const s of kept) { out.set(idx.subarray(s[0], s[1]), q); q += s[1] - s[0]; }
    return out;
  };
  return { n: nv, pos, nor, tan, uv, att, root, lods: [idx, lod(r.tiles ? 0.3 : 0.5, 0), lod(r.tiles ? 0 : 0.22, 1)] };
}
