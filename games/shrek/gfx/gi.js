// Bounce light baked at load time into a coarse irradiance volume.
// Geometry is voxelised; each probe gathers sky visibility and one bounce of sun and lamp light.

// voxels: { n:[nx,ny,nz], min, size, occ: Float32Array (0..1), alb: Float32Array rgb }
export function makeGrid(min, max, n) {
  const N = n[0] * n[1] * n[2];
  return { n, min: [...min], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], occ: new Float32Array(N), alb: new Float32Array(N * 3), cnt: new Float32Array(N) };
}
export function splat(G, x, y, z, r, g, b, w = 1) {
  const i = Math.floor((x - G.min[0]) / G.size[0] * G.n[0]), j = Math.floor((y - G.min[1]) / G.size[1] * G.n[1]), k = Math.floor((z - G.min[2]) / G.size[2] * G.n[2]);
  if (i < 0 || j < 0 || k < 0 || i >= G.n[0] || j >= G.n[1] || k >= G.n[2]) return;
  const c = (k * G.n[1] + j) * G.n[0] + i;
  G.occ[c] = Math.min(1, G.occ[c] + w); G.alb[c * 3] += r; G.alb[c * 3 + 1] += g; G.alb[c * 3 + 2] += b; G.cnt[c]++;
}
export function splatTri(G, a, b, c, col, w = 1) {
  const cell = Math.min(G.size[0] / G.n[0], G.size[1] / G.n[1], G.size[2] / G.n[2]);
  const l = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
  const s = Math.min(48, Math.max(1, Math.ceil(l / (cell * .7))));
  for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
    const u = i / s, v = j / s, t = 1 - u - v;
    splat(G, a[0] * t + b[0] * u + c[0] * v, a[1] * t + b[1] * u + c[1] * v, a[2] * t + b[2] * u + c[2] * v, col[0], col[1], col[2], w);
  }
}

function dirs(n) {
  const o = [];
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  return o;
}

// light: { dir, sun:[r,g,b], sky:[r,g,b], lamps:[{pos, col, range}], probes:[{pos, col, r}] }
// Returns { A, B } byte volumes. Work can be split: call step(count) until it returns true.
export function baker(G, light, rays = 20) {
  const [nx, ny, nz] = G.n, N = nx * ny * nz, cs = [G.size[0] / nx, G.size[1] / ny, G.size[2] / nz];
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const inside = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz;
  const D = dirs(rays), maxT = Math.max(nx, nz);
  const march = (x, y, z, d, lim) => { // in cell units; returns [cell, transmittance]
    let T = 1;
    for (let t = 1; t < lim; t++) {
      const i = Math.floor(x + d[0] * t), j = Math.floor(y + d[1] * t), k = Math.floor(z + d[2] * t);
      if (!inside(i, j, k)) return [-1, T];
      const c = at(i, j, k), o = G.occ[c];
      if (o > .05) { T *= 1 - o; if (T < .25) return [c, 0]; }
    }
    return [-1, T];
  };
  // directions in cell space
  const cd = d => { const v = [d[0] / cs[0], d[1] / cs[1], d[2] / cs[2]], l = Math.hypot(...v); return v.map(q => q / l); };
  const CD = D.map(cd), SD = cd(light.dir);

  // radiance leaving each occupied cell
  const rad = new Float32Array(N * 3);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = at(i, j, k); if (G.occ[c] < .05 || !G.cnt[c]) continue;
    const ar = G.alb[c * 3] / G.cnt[c], ag = G.alb[c * 3 + 1] / G.cnt[c], ab = G.alb[c * 3 + 2] / G.cnt[c];
    const [, vis] = march(i + .5, j + 1.2, k + .5, SD, maxT);
    let r = light.sun[0] * vis * .5 + light.sky[0] * .3, g = light.sun[1] * vis * .5 + light.sky[1] * .3, b = light.sun[2] * vis * .5 + light.sky[2] * .3;
    const wx = G.min[0] + (i + .5) * cs[0], wy = G.min[1] + (j + .5) * cs[1], wz = G.min[2] + (k + .5) * cs[2];
    for (const L of light.lamps) {
      const d2 = (L.pos[0] - wx) ** 2 + (L.pos[1] - wy) ** 2 + (L.pos[2] - wz) ** 2; if (d2 > L.range * L.range) continue;
      const f = (1 - d2 / (L.range * L.range)) / (d2 + 1); r += L.col[0] * f; g += L.col[1] * f; b += L.col[2] * f;
    }
    rad[c * 3] = ar * r; rad[c * 3 + 1] = ag * g; rad[c * 3 + 2] = ab * b;
  }

  const out = new Float32Array(N * 8), done = new Uint8Array(N); let cur = 0;
  const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4);
  function cell(c) {
    const i = c % nx, j = ((c / nx) | 0) % ny, k = (c / (nx * ny)) | 0;
    if (G.occ[c] > .9) return;
    let r = 0, g = 0, b = 0, sky = 0, skyW = 0, dx = 0, dy = 0, dz = 0;
    for (let q = 0; q < rays; q++) {
      const d = D[q], [h, T] = march(i + .5, j + .5, k + .5, CD[q], 24);
      if (d[1] > -.1) { const w = .3 + Math.max(0, d[1]); skyW += w; sky += w * T; }
      if (h >= 0) { const hr = rad[h * 3], hg = rad[h * 3 + 1], hb = rad[h * 3 + 2], l = hr + hg + hb; r += hr; g += hg; b += hb; dx += d[0] * l; dy += d[1] * l; dz += d[2] * l; }
    }
    const s = 2 / rays; r *= s; g *= s; b *= s;
    const wx = G.min[0] + (i + .5) * cs[0], wy = G.min[1] + (j + .5) * cs[1], wz = G.min[2] + (k + .5) * cs[2];
    for (const P of light.probes || []) {
      const ex = P.pos[0] - wx, ey = P.pos[1] - wy, ez = P.pos[2] - wz, d = Math.hypot(ex, ey, ez); if (d > P.r) continue;
      const f = (1 - d / P.r) ** 2, l = (P.col[0] + P.col[1] + P.col[2]) * f / (d || 1);
      r += P.col[0] * f; g += P.col[1] * f; b += P.col[2] * f; dx += ex * l * rays; dy += ey * l * rays; dz += ez * l * rays;
    }
    const l = Math.hypot(dx, dy, dz) || 1, o = c * 8;
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = skyW ? sky / skyW : 1; out[o + 4] = dx / l; out[o + 5] = dy / l; out[o + 6] = dz / l; done[c] = 1;
  }
  function finish() {
    // fill solid cells from neighbours and soften
    const tmp = new Float32Array(N * 8);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? tmp : out, dst = pass ? out : tmp;
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = at(i, j, k); let w = 0; const acc = [0, 0, 0, 0, 0, 0, 0];
        const add = (q, f) => { if (!done[q] && !(pass && src[q * 8 + 7])) return; w += f; for (let m = 0; m < 7; m++) acc[m] += src[q * 8 + m] * f; };
        add(c, 2);
        if (i > 0) add(c - 1, 1); if (i < nx - 1) add(c + 1, 1); if (j > 0) add(c - nx, 1); if (j < ny - 1) add(c + nx, 1); if (k > 0) add(c - nx * ny, 1); if (k < nz - 1) add(c + nx * ny, 1);
        for (let m = 0; m < 7; m++) dst[c * 8 + m] = w ? acc[m] / w : (m === 3 ? .5 : 0);
        dst[c * 8 + 7] = w ? 1 : 0;
      }
    }
    const enc = v => Math.min(255, Math.sqrt(Math.max(0, v) / 4) * 255);
    for (let c = 0; c < N; c++) {
      const o = c * 8;
      A[c * 4] = enc(out[o]); A[c * 4 + 1] = enc(out[o + 1]); A[c * 4 + 2] = enc(out[o + 2]); A[c * 4 + 3] = Math.min(255, out[o + 3] * 255);
      B[c * 4] = (out[o + 4] * .5 + .5) * 255; B[c * 4 + 1] = (out[o + 5] * .5 + .5) * 255; B[c * 4 + 2] = (out[o + 6] * .5 + .5) * 255; B[c * 4 + 3] = 255;
    }
  }
  return { A, B, out, step(count = N) { const e = Math.min(N, cur + count); for (; cur < e; cur++) cell(cur); if (cur < N) return false; finish(); return true; } };
}

// Transmittance from world point p along unit direction d for up to `len` metres. The first cells are skipped.
export function through(G, p, d, len, skip = 1.2) {
  const [nx, ny, nz] = G.n, cs = [G.size[0] / nx, G.size[1] / ny, G.size[2] / nz], st = Math.min(...cs) * .7;
  let T = 1;
  for (let t = st * skip * 1.4; t < len; t += st) {
    const i = Math.floor((p[0] + d[0] * t - G.min[0]) / cs[0]), j = Math.floor((p[1] + d[1] * t - G.min[1]) / cs[1]), k = Math.floor((p[2] + d[2] * t - G.min[2]) / cs[2]);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break;
    const o = G.occ[(k * ny + j) * nx + i];
    if (o > .05) { T *= 1 - o * .7; if (T < .1) return 0; }
  }
  return T;
}
