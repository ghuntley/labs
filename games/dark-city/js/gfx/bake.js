// Bakes occlusion and bounced light for a set into a coarse volume.
// Static triangles are voxelised; each lamp throws light onto the voxels it reaches; that light
// then spreads through the open cells, held back by walls.

// Grid over bounds [x0,y0,z0,x1,y1,z1] with about `budget` cells.
export function makeGrid(b, budget, minCell = 0.2) {
  const sx = Math.max(0.5, b[3] - b[0]), sy = Math.max(0.5, b[4] - b[1]), sz = Math.max(0.5, b[5] - b[2]);
  let cell = Math.max(minCell, Math.cbrt(sx * sy * sz / budget));
  const dim = s => Math.max(2, Math.min(96, Math.ceil(s / cell)));
  while (Math.max(sx, sy, sz) / cell > 96) cell *= 1.1;
  const nx = dim(sx), ny = dim(sy), nz = dim(sz), N = nx * ny * nz;
  return { lo: [b[0], b[1], b[2]], cell, nx, ny, nz, N, occ: new Float32Array(N), alb: new Float32Array(N * 3) };
}

// Marks the cells a triangle touches.
export function voxelTri(g, ax, ay, az, bx, by, bz, cx, cy, cz, col, weight = 1) {
  const { lo, cell, nx, ny, nz } = g, inv = 1 / cell;
  const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
  if (x1 < lo[0] || y1 < lo[1] || z1 < lo[2] || x0 > lo[0] + nx * cell || y0 > lo[1] + ny * cell || z0 > lo[2] + nz * cell) return;
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  let nxw = uy * vz - uz * vy, nyw = uz * vx - ux * vz, nzw = ux * vy - uy * vx; const l = Math.hypot(nxw, nyw, nzw); if (l < 1e-10) return;
  nxw /= l; nyw /= l; nzw /= l;
  const area = l / 2, ext = Math.max(x1 - x0, y1 - y0, z1 - z0);
  const n = Math.min(400, Math.max(1, Math.ceil(ext * inv * 1.5)));
  const w = weight * area / ((n + 1) * (n + 2) / 2) * inv * inv;
  // step slightly behind the face so that the surface lands in the solid side
  const off = cell * 0.25;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const s = i / n, t = j / n;
    const px = ax + ux * s + vx * t - nxw * off, py = ay + uy * s + vy * t - nyw * off, pz = az + uz * s + vz * t - nzw * off;
    const ix = Math.floor((px - lo[0]) * inv), iy = Math.floor((py - lo[1]) * inv), iz = Math.floor((pz - lo[2]) * inv);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) continue;
    const k = (iz * ny + iy) * nx + ix;
    g.occ[k] += w; g.alb[k * 3] += col[0] * w; g.alb[k * 3 + 1] += col[1] * w; g.alb[k * 3 + 2] += col[2] * w;
  }
}

const DIRS = (() => { const d = []; const n = 26; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; d.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return d; })();

// lights: [{ p:[x,y,z], c:[r,g,b] (colour * intensity), range, dir, cos }]
// o: { interior, sun: { dir, c }, aoReach }
export function solve(g, lights, o = {}) {
  const { nx, ny, nz, N, cell, lo, occ, alb } = g;
  const solid = new Float32Array(N);
  for (let k = 0; k < N; k++) if (occ[k] > 0) { const w = occ[k]; alb[k * 3] /= w; alb[k * 3 + 1] /= w; alb[k * 3 + 2] /= w; solid[k] = Math.min(1, w * 1.6); }
  const idx = (x, y, z) => (z * ny + y) * nx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz;
  const E = new Float32Array(N * 3);

  // direct light gathered on surfaces, re-emitted into the neighbouring open cell
  const cast = (ox, oy, oz, dx, dy, dz, maxT, fn) => {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? x + 1 - ox : ox - x) * tdx, ty = (dy > 0 ? y + 1 - oy : oy - y) * tdy, tz = (dz > 0 ? z + 1 - oz : oz - z) * tdz;
    let t = 0, prev = inside(x, y, z) ? idx(x, y, z) : -1, tr = 1, first = true;
    while (t < maxT) {
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; } else if (ty < tz) { y += sy; t = ty; ty += tdy; } else { z += sz; t = tz; tz += tdz; }
      if (!inside(x, y, z)) { if (first && t < 4) continue; return fn(-1, prev, t, tr); }
      first = false;
      const k = idx(x, y, z), s = solid[k];
      if (s > 0.05 && t > 0.6) { const hit = Math.min(1, s * 1.2) * tr; fn(k, prev, t, hit); tr -= hit; if (tr < 0.1) return; }
      else prev = k;
    }
  };
  const RAYS = o.rays || 192, R = [];
  for (let i = 0; i < RAYS; i++) { const y = 1 - 2 * (i + 0.5) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.39996; R.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const vol = cell * cell * cell;
  const dims = [nx, ny, nz];
  // distance along a ray to where it enters the grid, or -1
  const entry = (o3, d) => {
    let t0 = 0, t1 = 1e9;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (o3[a] < 0 || o3[a] > dims[a]) return -1; continue; }
      let ta = (0.01 - o3[a]) / d[a], tb = (dims[a] - 0.01 - o3[a]) / d[a]; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return -1;
    }
    return t0;
  };
  for (const L of lights) {
    const ox = (L.p[0] - lo[0]) / cell, oy = (L.p[1] - lo[1]) / cell, oz = (L.p[2] - lo[2]) / cell;
    // flux per ray: intensity (candela) * solid angle
    let rays = R, flux = 4 * Math.PI / RAYS;
    if (L.dir && L.cos > 0) { // spend the rays inside the cone
      const n = Math.max(32, RAYS >> 1), d = L.dir, up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let ux = up[1] * d[2] - up[2] * d[1], uy = up[2] * d[0] - up[0] * d[2], uz = up[0] * d[1] - up[1] * d[0]; const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      const vx = d[1] * uz - d[2] * uy, vy = d[2] * ux - d[0] * uz, vz = d[0] * uy - d[1] * ux;
      rays = [];
      for (let i = 0; i < n; i++) {
        const c = 1 - (1 - L.cos) * (i + 0.5) / n, s = Math.sqrt(1 - c * c), a = i * 2.39996, x = Math.cos(a) * s, y = Math.sin(a) * s;
        rays.push([d[0] * c + ux * x + vx * y, d[1] * c + uy * x + vy * y, d[2] * c + uz * x + vz * y]);
      }
      flux = 2 * Math.PI * (1 - L.cos) / n;
    }
    const o3 = [ox, oy, oz], out = !inside(Math.floor(ox), Math.floor(oy), Math.floor(oz));
    for (const d of rays) {
      let m = 1;
      if (L.dir) { const c = d[0] * L.dir[0] + d[1] * L.dir[1] + d[2] * L.dir[2]; if (c < L.cos) continue; m = Math.min(1, (c - L.cos) / Math.max(1e-3, (1 - L.cos) * 0.5)) * (L.k ?? 1); }
      let skip = (L.skip || 0) / cell;
      if (out) { const e = entry(o3, d); if (e < 0) continue; skip = Math.max(skip, e); }
      if (skip * cell >= L.range) continue;
      cast(ox + d[0] * skip, oy + d[1] * skip, oz + d[2] * skip, d[0], d[1], d[2], L.range / cell - skip, (k, prev, t, w) => {
        if (k < 0 || prev < 0) return;
        const dist = (t + skip) * cell, win = Math.max(0, 1 - (dist / L.range) ** 4) ** 2;
        const f = flux * m * w * win / vol;
        for (let c = 0; c < 3; c++) E[prev * 3 + c] += L.c[c] * f * Math.min(0.8, alb[k * 3 + c] * 1.3 + 0.03);
      });
    }
  }
  if (o.sun && o.sun.c[0] + o.sun.c[1] + o.sun.c[2] > 0) {
    const d = o.sun.dir, step = Math.max(1, Math.floor(Math.max(nx, nz) / 32));
    // parallel rays entering through the faces of the grid that face the sun
    const shoot = (x, y, z) => cast(x, y, z, -d[0], -d[1], -d[2], 400, (k, prev, t, w) => {
      if (k < 0 || prev < 0) return; const f = w * step * step / cell;
      for (let c = 0; c < 3; c++) E[prev * 3 + c] += o.sun.c[c] * f * Math.min(0.8, alb[k * 3 + c] * 1.3 + 0.03) * 0.5;
    });
    if (d[1] > 0.05) for (let z = 0; z < nz; z += step) for (let x = 0; x < nx; x += step) shoot(x + 0.5, ny - 0.01, z + 0.5);
    if (Math.abs(d[0]) > 0.05) for (let z = 0; z < nz; z += step) for (let y = 0; y < ny; y += step) shoot(d[0] > 0 ? nx - 0.01 : 0.01, y + 0.5, z + 0.5);
    if (Math.abs(d[2]) > 0.05) for (let x = 0; x < nx; x += step) for (let y = 0; y < ny; y += step) shoot(x + 0.5, y + 0.5, d[2] > 0 ? nz - 0.01 : 0.01);
  }

  // Gather the lit patches into a few dozen secondary sources and collect their light in every open cell.
  const open = new Float32Array(N); for (let k = 0; k < N; k++) open[k] = 1 - Math.min(1, solid[k] * 1.3);
  const sxy = nx * ny;
  const nv = o.vpl || 48;
  let bs = Math.max(1, Math.round(Math.cbrt(N / (nv * 6))));
  let vpl;
  for (;;) {
    const bins = new Map();
    for (let z = 0, k = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) {
      const r = E[k * 3], gg = E[k * 3 + 1], b = E[k * 3 + 2], w = r + gg + b; if (w <= 0) continue;
      const id = ((z / bs | 0) * 128 + (y / bs | 0)) * 128 + (x / bs | 0);
      let v = bins.get(id); if (!v) bins.set(id, (v = [0, 0, 0, 0, 0, 0, 0]));
      v[0] += x * w; v[1] += y * w; v[2] += z * w; v[3] += r * vol; v[4] += gg * vol; v[5] += b * vol; v[6] += w;
    }
    vpl = [...bins.values()];
    if (vpl.length <= nv * 1.5 || bs > 64) break;
    bs++;
  }
  vpl.sort((a, b) => b[6] - a[6]);
  if (vpl.length > nv) { // fold the faint remainder into the kept ones
    const rest = vpl.splice(nv), kept = vpl.reduce((s, v) => s + v[6], 0), lost = rest.reduce((s, v) => s + v[6], 0), f = 1 + lost / kept;
    for (const v of vpl) { v[3] *= f; v[4] *= f; v[5] *= f; }
  }
  for (const v of vpl) { v[0] = v[0] / v[6] + 0.5; v[1] = v[1] / v[6] + 0.5; v[2] = v[2] / v[6] + 0.5; }
  const A = new Float32Array(N * 3), soft = Math.max(1.5, bs * 0.8) ** 2, c2 = cell * cell;
  const multi = o.interior ? 1.5 : 1.0, gain = (o.gain ?? 1) * multi / (4 * Math.PI) * 1.6;
  const st = N > 20000 ? 2 : 1;
  const vis = (x, y, z, v) => {
    const dx = v[0] - x, dy = v[1] - y, dz = v[2] - z, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 1.5);
    let tr = 1;
    for (let i = 1; i < n - 1; i++) { const t = i / n, q = solid[idx((x + dx * t) | 0, (y + dy * t) | 0, (z + dz * t) | 0)]; if (q > 0.3) { tr *= 1 - q * 0.9; if (tr < 0.05) return 0; } }
    return tr;
  };
  const done = new Uint8Array(N);
  for (let z = 0; z < nz; z += st) for (let y = 0; y < ny; y += st) for (let x = 0; x < nx; x += st) {
    // take the first open cell of this little block
    let k = -1, cx = x, cy = y, cz = z;
    for (let q = 0; q < st * st * st && k < 0; q++) { cx = x + (q & 1) * (st - 1); cy = y + ((q >> 1) & 1) * (st - 1); cz = z + ((q >> 2) & 1) * (st - 1); if (inside(cx, cy, cz) && open[idx(cx, cy, cz)] > 0.02) k = idx(cx, cy, cz); }
    if (k < 0) continue;
    let r = 0, gg = 0, b = 0;
    for (const v of vpl) {
      const dx = v[0] - cx - 0.5, dy = v[1] - cy - 0.5, dz = v[2] - cz - 0.5, d2 = dx * dx + dy * dy + dz * dz;
      const f = vis(cx + 0.5, cy + 0.5, cz + 0.5, v) / ((d2 + soft) * c2);
      r += v[3] * f; gg += v[4] * f; b += v[5] * f;
    }
    for (let q = 0; q < st * st * st; q++) {
      const X = x + (q & 1), Y = y + ((q >> 1) & 1), Z = z + ((q >> 2) & 1); if (!inside(X, Y, Z)) continue;
      const m = idx(X, Y, Z); if (open[m] <= 0.02) continue;
      A[m * 3] = r * gain; A[m * 3 + 1] = gg * gain; A[m * 3 + 2] = b * gain; done[m] = 1;
    }
  }
  // smooth
  const B = new Float32Array(N * 3);
  for (let it = 0; it < 2; it++) {
    for (let z = 0, k = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) {
      if (!done[k]) continue;
      let r = A[k * 3] * 2, gg = A[k * 3 + 1] * 2, b = A[k * 3 + 2] * 2, w = 2;
      for (let q = 0; q < 6; q++) {
        const n = q === 0 ? (x > 0 ? k - 1 : -1) : q === 1 ? (x < nx - 1 ? k + 1 : -1) : q === 2 ? (y > 0 ? k - nx : -1) : q === 3 ? (y < ny - 1 ? k + nx : -1) : q === 4 ? (z > 0 ? k - sxy : -1) : (z < nz - 1 ? k + sxy : -1);
        if (n < 0 || !done[n]) continue; r += A[n * 3]; gg += A[n * 3 + 1]; b += A[n * 3 + 2]; w++;
      }
      B[k * 3] = r / w; B[k * 3 + 1] = gg / w; B[k * 3 + 2] = b / w;
    }
    A.set(B);
  }

  // occlusion
  const ao = new Float32Array(N).fill(1), reach = Math.max(2, Math.round((o.aoReach || 1.5) / cell));
  for (let z = 0, k = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) {
    if (open[k] <= 0.02) { ao[k] = -1; continue; }
    let s = 0, ws = 0;
    for (let i = 0; i < DIRS.length; i++) {
      const d = DIRS[i], w = o.interior ? 1 : Math.max(0.15, d[1] + 0.4); ws += w; let tr = 1;
      for (let j = 1; j <= reach; j++) {
        const X = Math.round(x + d[0] * j), Y = Math.round(y + d[1] * j), Z = Math.round(z + d[2] * j);
        if (!inside(X, Y, Z)) { if (o.interior) s += tr * (1 - j / (reach + 1)); break; }
        const q = solid[idx(X, Y, Z)]; if (q > 0.05) { const h = Math.min(1, q) * tr; s += h * (1 - (j - 1) / reach); tr -= h; if (tr < 0.05) break; }
      }
    }
    ao[k] = s / ws;
  }
  // an open cell beside one flat wall sees about a third blocked; count only what exceeds that
  for (let k = 0; k < N; k++) if (ao[k] >= 0) ao[k] = Math.max(0.15, Math.min(1, 1 - Math.max(0, ao[k] - (o.interior ? 0.3 : 0.12)) * 1.8));

  // fill solid cells from their open neighbours so that filtering at surfaces stays clean
  let filled = new Uint8Array(N); for (let k = 0; k < N; k++) filled[k] = ao[k] >= 0 ? 1 : 0;
  for (let pass = 0; pass < 3; pass++) {
    const nf = filled.slice();
    for (let z = 0, k = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, k++) {
      if (filled[k]) continue; let n = 0, r = 0, gg = 0, b = 0, a = 0;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        if (!inside(x + dx, y + dy, z + dz)) continue; const m = idx(x + dx, y + dy, z + dz); if (!filled[m]) continue;
        n++; r += A[m * 3]; gg += A[m * 3 + 1]; b += A[m * 3 + 2]; a += ao[m];
      }
      if (n) { A[k * 3] = r / n; A[k * 3 + 1] = gg / n; A[k * 3 + 2] = b / n; ao[k] = a / n; nf[k] = 1; }
    }
    filled = nf;
  }
  for (let k = 0; k < N; k++) if (!filled[k]) ao[k] = 0.5;
  return { E: A, ao, solid };
}

export function encode(g, res) {
  let max = 1e-3; const lum = [];
  for (let k = 0; k < g.N; k++) { const m = Math.max(res.E[k * 3], res.E[k * 3 + 1], res.E[k * 3 + 2]); if (m > 1e-4) lum.push(m); }
  lum.sort((a, b) => a - b); if (lum.length) max = Math.max(0.05, lum[Math.floor(lum.length * 0.98)] * 1.2);
  const data = new Uint8Array(g.N * 4), avg = [0, 0, 0];
  for (let k = 0; k < g.N; k++) {
    for (let c = 0; c < 3; c++) { const v = res.E[k * 3 + c]; avg[c] += v; data[k * 4 + c] = Math.round(255 * Math.sqrt(Math.min(1, v / max))); }
    data[k * 4 + 3] = Math.round(255 * res.ao[k]);
  }
  return { data, max, avg: avg.map(v => v / g.N) };
}
