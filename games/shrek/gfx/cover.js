// Floors standing over a lava pit keep its glow off whatever stands on them.
// Builds a small top-down map: r how much glow reaches above the floor, g floor height, b coverage.

// `list` holds colliders as made by engine/world.js. Returns null when nothing covers the pit.
export function coverMap(list, y, box, o = {}) {
  const slabs = list.filter(c => !c.off && c.solid !== false && !c.src?.ghost && c.tag !== 'ceiling' && c.k !== 'cyl'
    && c.y1 > y + 1 && Math.min(c.hx, c.hz) >= 1.5 && !(c.src?.nocam && c.surface === 'wood') && (c.k === 'ramp' || c.y1 - c.y0 >= .4));
  if (!slabs.length) return null;
  let [x0, z0, x1, z1] = box;
  const reach = o.reach ?? 5;
  const W = x1 - x0, D = z1 - z0, cell = Math.max(.75, Math.max(W, D) / (o.max || 160));
  const nx = Math.max(2, Math.ceil(W / cell)), nz = Math.max(2, Math.ceil(D / cell)), N = nx * nz;
  const top = new Float32Array(N).fill(-1e9);
  let any = false, hi = y + 1;
  for (const c of slabs) {
    const i0 = Math.max(0, Math.floor((c.x - c.reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((c.x + c.reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((c.z - c.reach - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((c.z + c.reach - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + .5) * cell - c.x, dz = z0 + (j + .5) * cell - c.z;
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) > c.hx + cell * .3 || Math.abs(lz) > c.hz + cell * .3) continue;
      const t = c.k === 'ramp' ? c.y0 + (c.y1 - c.y0) * Math.min(1, Math.max(0, (lz + c.hz) / (2 * c.hz))) : c.y1;
      // the lowest deck is the one that shades the pit
      const k = j * nx + i; if (top[k] < -1e8 || t < top[k]) top[k] = t;
      if (t > hi) hi = t; any = true;
    }
  }
  if (!any) return null;
  const cov = Float32Array.from(top, t => (t < -1e8 ? 0 : 1));
  // walls standing along a floor shut the glow out of corridors
  const wall = new Uint8Array(N);
  for (const c of list) {
    if (c.off || c.solid === false || c.src?.ghost || c.k !== 'box' || c.y1 - c.y0 < 3 || Math.min(c.hx, c.hz) >= 1.5 || Math.max(c.hx, c.hz) < 2) continue;
    const i0 = Math.max(0, Math.floor((c.x - c.reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((c.x + c.reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((c.z - c.reach - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((c.z + c.reach - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + .5) * cell - c.x, dz = z0 + (j + .5) * cell - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) > c.hx + cell * .5 || Math.abs(lz) > c.hz + cell * .5) continue;
      const k = j * nx + i; if (!cov[k] || c.y1 > top[k] + 2.5) wall[k] = 1;
    }
  }
  // the wall's own footprint belongs to the floor beside it
  for (let pass = 0; pass < 3; pass++) {
    const add = [];
    for (let k = 0; k < N; k++) if (wall[k] && !cov[k]) for (const n of [k - 1, k + 1, k - nx, k + nx]) if (n >= 0 && n < N && cov[n]) { add.push([k, top[n]]); break; }
    for (const [k, t] of add) { cov[k] = 1; top[k] = t; }
  }
  // distance walked in from open pit, around walls
  const dist = new Float32Array(N).fill(1e9), queue = [];
  for (let k = 0; k < N; k++) if (!cov[k] && !wall[k]) { dist[k] = 0; queue.push(k); }
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % nx, d = dist[k] + cell; if (d > reach * 1.5) continue;
    for (const n of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (n >= 0 && n < N && !wall[n] && dist[n] > d) { dist[n] = d; queue.push(n); }
  }
  let open = Float32Array.from(dist, d => Math.max(0, 1 - d / reach));
  open = blur(open, nx, nz, 1);
  // spread floor heights outward so filtering at the rim stays sensible
  const h = Float32Array.from(top);
  let wsum = Float32Array.from(cov), hsum = Float32Array.from(h, (t, k) => (cov[k] ? t - y : 0));
  for (let pass = 0; pass < 2; pass++) { wsum = blur(wsum, nx, nz, 2); hsum = blur(hsum, nx, nz, 2); }
  const span = Math.max(8, hi - y + 2), data = new Uint8Array(N * 4);
  for (let k = 0; k < N; k++) {
    const t = cov[k] ? h[k] - y : wsum[k] > 1e-3 ? hsum[k] / wsum[k] : span;
    const e = Math.min(1, open[k]);
    data[k * 4] = Math.round(e * e * 255); data[k * 4 + 1] = Math.round(Math.min(1, t / span) * 255); data[k * 4 + 2] = cov[k] * 255; data[k * 4 + 3] = 255;
  }
  return { data, nx, nz, x0, z0, w: nx * cell, d: nz * cell, y, span, top };
}

function blur(src, nx, nz, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
  const cl = (v, m) => (v < 0 ? 0 : v >= m ? m - 1 : v);
  for (let j = 0; j < nz; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * nx + cl(i, nx)]; for (let i = 0; i < nx; i++) { tmp[j * nx + i] = s / n; s += src[j * nx + cl(i + r + 1, nx)] - src[j * nx + cl(i - r, nx)]; } }
  for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += tmp[cl(j, nz) * nx + i]; for (let j = 0; j < nz; j++) { out[j * nx + i] = s / n; s += tmp[cl(j + r + 1, nz) * nx + i] - tmp[cl(j - r, nz) * nx + i]; } }
  return out;
}
