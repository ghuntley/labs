// Light traced through a coarse voxel copy of a set while it loads. Every place
// is generated, so its bounce light, sky visibility and lamplight are worked out
// on the spot and kept in a grid of probes as first-order spherical harmonics.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A grid of cells over the box from `min` to `max`. */
export function voxels(min, max, cell) {
  const n = [0, 1, 2].map(i => Math.max(2, Math.ceil((max[i] - min[i]) / cell - 1e-6))), N = n[0] * n[1] * n[2];
  return { min: [...min], cell, nx: n[0], ny: n[1], nz: n[2], N, area: new Float32Array(N), alb: new Float32Array(N * 3), nor: new Float32Array(N * 3), solid: new Uint8Array(N) };
}
export const cellOf = (G, x, y, z) => {
  const i = Math.floor((x - G.min[0]) / G.cell), j = Math.floor((y - G.min[1]) / G.cell), k = Math.floor((z - G.min[2]) / G.cell);
  return i < 0 || j < 0 || k < 0 || i >= G.nx || j >= G.ny || k >= G.nz ? -1 : (k * G.ny + j) * G.nx + i;
};

/**
 * Adds triangles to the grid. `pos` holds xyz, `idx` indices or null. `col` is one rgb
 * for all or a per-vertex array with `stride` floats, scaled by `tint`. `m` is an optional
 * column-major 4x4 transform. `weight` thins out foliage.
 */
export function addMesh(G, pos, idx, { tint = [1, 1, 1], col = null, stride = 3, m = null, weight = 1, most = 400, thru = 0 } = {}) {
  const { nx, ny, nz, cell, area, alb, nor } = G, inv = 1 / cell, ox = G.min[0], oy = G.min[1], oz = G.min[2];
  const X1 = ox + nx * cell, Y1 = oy + ny * cell, Z1 = oz + nz * cell, count = idx ? idx.length : pos.length / 3, P = new Float64Array(9);
  for (let t = 0; t + 2 < count; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    for (let q = 0; q < 3; q++) {
      const v = (q === 0 ? a : q === 1 ? b : c) * 3, x = pos[v], y = pos[v + 1], z = pos[v + 2];
      if (m) { P[q * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[q * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[q * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
      else { P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; }
    }
    if ((P[0] < ox && P[3] < ox && P[6] < ox) || (P[0] > X1 && P[3] > X1 && P[6] > X1) || (P[2] < oz && P[5] < oz && P[8] < oz) || (P[2] > Z1 && P[5] > Z1 && P[8] > Z1) || (P[1] < oy && P[4] < oy && P[7] < oy) || (P[1] > Y1 && P[4] > Y1 && P[7] > Y1)) continue;
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[6] - P[0], vy = P[7] - P[1], vz = P[8] - P[2];
    let cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx; const l = Math.sqrt(cx * cx + cy * cy + cz * cz); if (l < 1e-7) continue;
    cx /= l; cy /= l; cz /= l;
    const A = l * 0.5 * weight, r = tint[0] * (col ? col[a * stride] : 1), g = tint[1] * (col ? col[a * stride + 1] : 1), bl = tint[2] * (col ? col[a * stride + 2] : 1);
    const e = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2));
    const s = Math.min(most, Math.max(1, Math.ceil(e * inv * 1.5))), w = A / ((s * (s + 1)) / 2);
    for (let i = 0; i < s; i++) for (let j = 0; j < s - i; j++) {
      const fu = (i + 0.33) / s, fv = (j + 0.33) / s;
      // step just behind the face, so that a floor fills the cells under it
      const gi = Math.floor((P[0] + ux * fu + vx * fv - cx * cell * 0.25 - ox) * inv), gj = Math.floor((P[1] + uy * fu + vy * fv - cy * cell * 0.25 - oy) * inv), gk = Math.floor((P[2] + uz * fu + vz * fv - cz * cell * 0.25 - oz) * inv);
      if (gi < 0 || gj < 0 || gk < 0 || gi >= nx || gj >= ny || gk >= nz) continue;
      const o = (gk * ny + gj) * nx + gi, o3 = o * 3;
      area[o] += w; if (thru) G.thru[o] += thru * w; alb[o3] += r * w; alb[o3 + 1] += g * w; alb[o3 + 2] += bl * w; nor[o3] += cx * w; nor[o3 + 1] += cy * w; nor[o3 + 2] += cz * w;
    }
  }
}

/** Fills a box of cells outright. */
export function fillBox(G, lo, hi, alb, n = [0, 0, 0]) {
  const { nx, ny, nz, cell, min } = G, at = (v, i, N) => clamp(Math.floor((v - min[i]) / cell), 0, N - 1);
  for (let k = at(lo[2], 2, nz); k <= at(hi[2], 2, nz); k++) for (let j = at(lo[1], 1, ny); j <= at(hi[1], 1, ny); j++) for (let i = at(lo[0], 0, nx); i <= at(hi[0], 0, nx); i++) {
    const o = (k * ny + j) * nx + i; G.area[o] = cell * cell * 4; G.alb.set([alb[0] * G.area[o], alb[1] * G.area[o], alb[2] * G.area[o]], o * 3); G.nor.set([n[0] * G.area[o], n[1] * G.area[o], n[2] * G.area[o]], o * 3);
  }
}

/** Settles which cells block light. Returns the list of cells with an open face. */
export function settle(G, fill = 0.45) {
  const { nx, ny, nz, cell, area, alb, nor, solid } = G, need = cell * cell * fill;
  for (let o = 0; o < G.N; o++) {
    const A = area[o]; if (A < need) { solid[o] = 0; if (G.thru) G.thru[o] = 0; continue; }
    if (G.thru) G.thru[o] /= A;
    solid[o] = 1; const o3 = o * 3;
    for (let c = 0; c < 3; c++) alb[o3 + c] = clamp(alb[o3 + c] / A, 0.02, 0.85);
    const l = Math.hypot(nor[o3], nor[o3 + 1], nor[o3 + 2]);
    // cells whose faces point every way are treated as having no one side
    if (l > A * 0.3) { nor[o3] /= l; nor[o3 + 1] /= l; nor[o3 + 2] /= l; } else nor[o3] = nor[o3 + 1] = nor[o3 + 2] = 0;
  }
  const open = [], S = [1, -1, nx, -nx, nx * ny, -nx * ny];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = (k * ny + j) * nx + i; if (!solid[o]) continue;
    const ok = [i < nx - 1, i > 0, j < ny - 1, j > 0, k < nz - 1, k > 0]; let fx = 0, fy = 0, fz = 0, any = false;
    for (let s = 0; s < 6; s++) if (ok[s] && !solid[o + S[s]]) { any = true; const d = s & 1 ? -1 : 1; if (s < 2) fx += d; else if (s < 4) fy += d; else fz += d; }
    if (!any) continue;
    const o3 = o * 3;
    if (nor[o3] === 0 && nor[o3 + 1] === 0 && nor[o3 + 2] === 0) { const l = Math.hypot(fx, fy, fz); if (l > 0) { nor[o3] = fx / l; nor[o3 + 1] = fy / l; nor[o3 + 2] = fz / l; } }
    open.push(o);
  }
  G.open = Int32Array.from(open); return G;
}

/** Walks a ray through the grid from (x, y, z) in cell units. Returns the first solid cell, or -1. */
export function march(G, x, y, z, dx, dy, dz, max = 1e9) {
  const { nx, ny, nz, solid } = G;
  let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
  const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
  const ti = Math.abs(1 / (dx || 1e-12)), tj = Math.abs(1 / (dy || 1e-12)), tk = Math.abs(1 / (dz || 1e-12));
  let mi = (dx > 0 ? i + 1 - x : x - i) * ti, mj = (dy > 0 ? j + 1 - y : y - j) * tj, mk = (dz > 0 ? k + 1 - z : z - k) * tk;
  const nxy = nx * ny; let o = k * nxy + j * nx + i;
  for (;;) {
    if (mi < mj && mi < mk) { if (mi > max) return -1; i += si; if (i < 0 || i >= nx) return -1; o += si; mi += ti; }
    else if (mj < mk) { if (mj > max) return -1; j += sj; if (j < 0 || j >= ny) return -1; o += sj * nx; mj += tj; }
    else { if (mk > max) return -1; k += sk; if (k < 0 || k >= nz) return -1; o += sk * nxy; mk += tk; }
    if (solid[o]) return o;
  }
}

/**
 * How much sunlight reaches (x, y, z) through the openings of a room.
 * `S` is { axis: 0 (x) or 2 (z), at, dir: [x,y,z] toward the sun, holes: [[along, y, halfW, halfH], ...], leak }.
 */
export function through(S, x, y, z) {
  if (!S) return 1;
  const d = S.dir, p = S.axis === 0 ? x : z, t = (S.at - p) / d[S.axis];
  if (t < -0.5) return 1;
  const a = S.axis === 0 ? z + d[2] * t : x + d[0] * t, h = y + d[1] * t; let v = 0;
  for (const [c, cy, hw, hh] of S.holes) if (Math.abs(a - c) < hw && Math.abs(h - cy) < hh) { v = 1; break; }
  return S.leak + (1 - S.leak) * v;
}

/** Evenly spread directions over the sphere. */
export function sphere(n) {
  const D = new Float32Array(n * 3), g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y); D[i * 3] = Math.cos(g * i) * r; D[i * 3 + 1] = y; D[i * 3 + 2] = Math.sin(g * i) * r; }
  return D;
}
const falloff = (d, cut) => { const w = clamp(1 - (d / cut) ** 4, 0, 1); return (w * w) / Math.max(d ** 1.6, 0.5); };

/**
 * Traces light through a settled grid.
 * o.sun { dir, c } irradiance of the sun; o.mask for `through`.
 * o.lamps [{ x, y, z, c, d }] point lights, c = colour * intensity.
 * o.sky (dx, dy, dz, out) radiance arriving from outside the grid.
 * o.glow (o, x, y, z) => rgb radiance a cell gives off, or null.
 * o.probes [nx, ny, nz], o.lo, o.hi corners of the probe grid; o.rays; o.bounces; o.direct share of lamplight kept in the probes.
 * Returns { n, lo, hi, sh } with 12 floats a probe: for r, g, b the mean irradiance and its slope along x, y, z.
 */
export function trace(G, o) {
  const { nx, ny, cell, min, alb, nor, open } = G, inv = 1 / cell, R = o.rays || 48, D = sphere(R), [px, py, pz] = o.probes, NP = px * py * pz;
  const lo = o.lo || min, hi = o.hi || [min[0] + nx * cell, min[1] + ny * cell, min[2] + G.nz * cell];
  const E = new Float32Array(G.N * 3), Lr = new Float32Array(G.N * 3), glow = o.glow ? new Float32Array(G.N * 3) : null;
  const lamps = o.lamps || [], sun = o.sun, tmp = [0, 0, 0];
  const centre = (c, out) => { const i = c % nx, j = ((c / nx) | 0) % ny, k = (c / (nx * ny)) | 0; out[0] = i + 0.5; out[1] = j + 0.5; out[2] = k + 0.5; return out; };
  const C = [0, 0, 0];
  // direct light on every open cell
  for (const c of open) {
    centre(c, C); const c3 = c * 3, nX = nor[c3], nY = nor[c3 + 1], nZ = nor[c3 + 2], flat = nX === 0 && nY === 0 && nZ === 0;
    const wx = min[0] + C[0] * cell, wy = min[1] + C[1] * cell, wz = min[2] + C[2] * cell;
    if (glow) { const g = o.glow(wx, wy, wz); if (g) { glow[c3] = g[0]; glow[c3 + 1] = g[1]; glow[c3 + 2] = g[2]; } }
    const sx = C[0] + nX * 0.75, sy = C[1] + nY * 0.75, sz = C[2] + nZ * 0.75;
    if (sun) {
      const d = sun.dir, nl = flat ? 0.3 : nX * d[0] + nY * d[1] + nZ * d[2];
      if (nl > 0) {
        const m = through(o.mask, wx + nX * cell, wy + nY * cell, wz + nZ * cell);
        if (m > 0) {
          // through an opening, only what stands inside the wall can block the sun
          const far = o.mask ? Math.max(0, (o.mask.at - [wx, wy, wz][o.mask.axis]) / d[o.mask.axis] * inv - 1.5) : o.reach || 1e9;
          const v = march(G, sx, sy, sz, d[0], d[1], d[2], far) < 0 ? m : o.mask ? o.mask.leak : 0; for (let q = 0; q < 3; q++) E[c3 + q] += sun.c[q] * nl * v; }
      }
    }
    for (const l of lamps) {
      let dx = l.x - wx, dy = l.y - wy, dz = l.z - wz; const dist = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dist > l.d || dist < 1e-3) continue;
      dx /= dist; dy /= dist; dz /= dist; const nl = flat ? 0.4 : nX * dx + nY * dy + nZ * dz; if (nl <= 0) continue;
      if (march(G, sx, sy, sz, dx, dy, dz, Math.max(0, dist * inv - 1.5)) >= 0) continue;
      const f = falloff(dist, l.d) * nl; for (let q = 0; q < 3; q++) E[c3 + q] += l.c[q] * f;
    }
  }
  // where each probe stands, moved out of anything solid
  const at = new Float32Array(NP * 3), live = new Uint8Array(NP), step = [(hi[0] - lo[0]) / px, (hi[1] - lo[1]) / py, (hi[2] - lo[2]) / pz];
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
    const p = (k * py + j) * px + i; let x = (lo[0] + (i + 0.5) * step[0] - min[0]) * inv, y = (lo[1] + (j + 0.5) * step[1] - min[1]) * inv, z = (lo[2] + (k + 0.5) * step[2] - min[2]) * inv;
    const free = (a, b, c) => { const I = Math.floor(a), J = Math.floor(b), K = Math.floor(c); return I >= 0 && J >= 0 && K >= 0 && I < nx && J < ny && K < G.nz && !G.solid[(K * ny + J) * nx + I]; };
    let ok = free(x, y, z);
    for (let r = 1; r <= 3 && !ok; r++) for (const [a, b, c] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) if (free(x + a * r, y + b * r, z + c * r)) { x += a * r; y += b * r; z += c * r; ok = true; break; }
    at[p * 3] = x; at[p * 3 + 1] = y; at[p * 3 + 2] = z; live[p] = ok ? 1 : 0;
  }
  // each probe turns the same set of rays a little differently, and neighbours are blended afterwards
  const ROT = 8, sets = [];
  for (let s = 0; s < ROT; s++) { const a = (s * 2.399963) % 6.2832, ca = Math.cos(a), sa = Math.sin(a), T = new Float32Array(R * 3); for (let r = 0; r < R; r++) { T[r * 3] = D[r * 3] * ca - D[r * 3 + 2] * sa; T[r * 3 + 1] = D[r * 3 + 1]; T[r * 3 + 2] = D[r * 3] * sa + D[r * 3 + 2] * ca; } sets.push(T); }
  const setOf = p => ((p * 2654435761) >>> 7) % ROT;
  const hits = o.hits || new Int32Array(NP * R).fill(-1), reach = o.reach || 1e9;
  if (!o.hits) for (let p = 0; p < NP; p++) { if (!live[p]) continue; const T = sets[setOf(p)]; for (let r = 0; r < R; r++) hits[p * R + r] = march(G, at[p * 3], at[p * 3 + 1], at[p * 3 + 2], T[r * 3], T[r * 3 + 1], T[r * 3 + 2], reach); }
  const skyOf = sets.map(T => { const S = new Float32Array(R * 3); for (let r = 0; r < R; r++) { tmp[0] = tmp[1] = tmp[2] = 0; o.sky?.(T[r * 3], T[r * 3 + 1], T[r * 3 + 2], tmp); S.set(tmp, r * 3); } return S; });
  // lamplight arriving straight at each probe
  const direct = new Float32Array(NP * 12);
  if (o.direct) for (let p = 0; p < NP; p++) {
    if (!live[p]) continue; const x = at[p * 3], y = at[p * 3 + 1], z = at[p * 3 + 2], wx = min[0] + x * cell, wy = min[1] + y * cell, wz = min[2] + z * cell;
    for (const l of lamps) {
      let dx = l.x - wx, dy = l.y - wy, dz = l.z - wz; const dist = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dist > l.d || dist < 1e-3) continue;
      dx /= dist; dy /= dist; dz /= dist; if (march(G, x, y, z, dx, dy, dz, Math.max(0, dist * inv - 1.5)) >= 0) continue;
      const f = falloff(Math.max(dist, 1.5), l.d) * (l.direct ?? o.direct);
      for (let q = 0; q < 3; q++) { const e = l.c[q] * f, b = p * 12 + q * 4; direct[b] += e * 0.25; direct[b + 1] += e * 0.5 * dx; direct[b + 2] += e * 0.5 * dy; direct[b + 3] += e * 0.5 * dz; }
    }
  }
  let sh = new Float32Array(NP * 12); const vis = new Float32Array(NP);
  const out = { n: [px, py, pz], lo: [...lo], hi: [...hi], sh, vis, hits, live };
  const gather = () => {
    sh = new Float32Array(NP * 12); const k0 = Math.PI / R, k1 = (2 * Math.PI) / R;
    for (let p = 0; p < NP; p++) {
      if (!live[p]) continue; const s = setOf(p), T = sets[s], S = skyOf[s], acc = new Float64Array(12); let seen = 0;
      for (let r = 0; r < R; r++) {
        const h = hits[p * R + r]; let src, b;
        if (h < 0) { src = S; b = r * 3; seen++; } else { src = Lr; b = h * 3; }
        const dx = T[r * 3], dy = T[r * 3 + 1], dz = T[r * 3 + 2];
        for (let q = 0; q < 3; q++) { const v = src[b + q]; if (v === 0) continue; const a = q * 4; acc[a] += v; acc[a + 1] += v * dx; acc[a + 2] += v * dy; acc[a + 3] += v * dz; }
      }
      for (let q = 0; q < 12; q++) sh[p * 12 + q] = acc[q] * (q & 3 ? k1 : k0);
      vis[p] = seen / R;
    }
    out.sh = sh; spread(out, live);
  };
  const bounces = o.bounces ?? 2, gain = o.gain ?? 1, e3 = [0, 0, 0];
  for (let b = 0; b < bounces; b++) {
    for (const c of open) {
      const c3 = c * 3; e3[0] = e3[1] = e3[2] = 0;
      if (b > 0) { centre(c, C); sample(out, min[0] + (C[0] + nor[c3]) * cell, min[1] + (C[1] + nor[c3 + 1]) * cell, min[2] + (C[2] + nor[c3 + 2]) * cell, nor[c3], nor[c3 + 1], nor[c3 + 2], e3); }
      const thru = G.thru ? G.thru[c] : 0;
      for (let q = 0; q < 3; q++) Lr[c3 + q] = (alb[c3 + q] * (E[c3 + q] * gain + e3[q])) / Math.PI + (glow ? glow[c3 + q] : 0) + (thru ? thru * o.thru[q] : 0);
    }
    gather();
  }
  if (o.direct) { for (let i = 0; i < direct.length; i++) out.sh[i] += direct[i]; spread(out, live, 0.3); }
  return out;
}

/** Fills probes buried in solid matter from their neighbours and softens the noise of few rays. */
function spread(P, live, k = 0.5) {
  const [nx, ny, nz] = P.n, sh = P.sh, ok = Uint8Array.from(live), S = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const each = fn => { for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) fn((z * ny + y) * nx + x, x, y, z); };
  const near = (x, y, z, fn) => { for (const [a, b, c] of S) { const i = x + a, j = y + b, l = z + c; if (i >= 0 && j >= 0 && l >= 0 && i < nx && j < ny && l < nz) fn((l * ny + j) * nx + i); } };
  for (let pass = 0; pass < 6; pass++) {
    const got = [];
    each((p, x, y, z) => { if (ok[p]) return; let n = 0; sh.fill(0, p * 12, p * 12 + 12); P.vis[p] = 0; near(x, y, z, q => { if (!ok[q]) return; n++; for (let c = 0; c < 12; c++) sh[p * 12 + c] += sh[q * 12 + c]; P.vis[p] += P.vis[q]; }); if (n) { for (let c = 0; c < 12; c++) sh[p * 12 + c] /= n; P.vis[p] /= n; got.push(p); } });
    if (!got.length) break; for (const p of got) ok[p] = 1;
  }
  const res = new Float32Array(sh.length), acc = new Float64Array(12);
  each((p, x, y, z) => { acc.fill(0); let n = 0; near(x, y, z, q => { n++; for (let c = 0; c < 12; c++) acc[c] += sh[q * 12 + c]; }); for (let c = 0; c < 12; c++) res[p * 12 + c] = n ? sh[p * 12 + c] * (1 - k) + (acc[c] / n) * k : sh[p * 12 + c]; });
  P.sh = res;
}

/** Irradiance at a point on a surface facing (nx, ny, nz). */
export function sample(P, x, y, z, nx, ny, nz, out = [0, 0, 0]) {
  const [X, Y, Z] = P.n, f = (v, i, N) => clamp(((v - P.lo[i]) / (P.hi[i] - P.lo[i])) * N - 0.5, 0, N - 1);
  const fx = f(x, 0, X), fy = f(y, 1, Y), fz = f(z, 2, Z), i0 = Math.floor(fx), j0 = Math.floor(fy), k0 = Math.floor(fz), i1 = Math.min(X - 1, i0 + 1), j1 = Math.min(Y - 1, j0 + 1), k1 = Math.min(Z - 1, k0 + 1);
  const u = fx - i0, v = fy - j0, w = fz - k0; out[0] = out[1] = out[2] = 0;
  for (let c = 0; c < 8; c++) {
    const wt = (c & 1 ? u : 1 - u) * (c & 2 ? v : 1 - v) * (c & 4 ? w : 1 - w); if (wt <= 0) continue;
    const b = (((c & 4 ? k1 : k0) * Y + (c & 2 ? j1 : j0)) * X + (c & 1 ? i1 : i0)) * 12, s = P.sh;
    for (let q = 0; q < 3; q++) { const a = b + q * 4; out[q] += wt * Math.max(0, s[a] + s[a + 1] * nx + s[a + 2] * ny + s[a + 3] * nz); }
  }
  return out;
}

/** Mean brightness of the probes between heights y0 and y1. */
export function meanOf(P, y0 = -1e9, y1 = 1e9) {
  const [X, Y, Z] = P.n; let s = 0, n = 0;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) {
    const y = P.lo[1] + ((j + 0.5) / Y) * (P.hi[1] - P.lo[1]); if (y < y0 || y > y1) continue;
    for (let i = 0; i < X; i++) { const b = ((k * Y + j) * X + i) * 12; s += 0.2126 * P.sh[b] + 0.7152 * P.sh[b + 4] + 0.0722 * P.sh[b + 8]; n++; }
  }
  return n ? s / n : 0;
}

/**
 * Brings a traced field toward a chosen brightness while keeping its shape: scales it,
 * eases the contrast between its brightest and darkest probes and adds a floor of fill.
 */
export function level(P, { target, contrast = 0.6, floor = [0, 0, 0], sat = 1, y0 = 0, y1 = 4, most = 20 }) {
  const m = meanOf(P, y0, y1), g = m > 1e-6 ? Math.min(most, target / m) : 0, s = P.sh;
  for (let b = 0; b < s.length; b += 12) {
    const l = (0.2126 * s[b] + 0.7152 * s[b + 4] + 0.0722 * s[b + 8]) * g, k = l > 1e-6 ? g * (l / target) ** (contrast - 1) : 0, avg = (s[b] + s[b + 4] + s[b + 8]) / 3;
    for (let q = 0; q < 3; q++) {
      const a = b + q * 4, c = s[a], tinted = c > 1e-9 ? (avg + (c - avg) * sat) / c : 0;
      for (let i = 0; i < 4; i++) s[a + i] *= k * tinted;
      s[a] += floor[q];
    }
  }
  return P;
}

/** The harmonics a probe would gather with nothing around it, from `sky(dx, dy, dz, out)`. */
export function openField(sky, R = 64) {
  const D = sphere(R), sh = new Float32Array(12), c = [0, 0, 0];
  for (let r = 0; r < R; r++) {
    c[0] = c[1] = c[2] = 0; sky(D[r * 3], D[r * 3 + 1], D[r * 3 + 2], c);
    for (let q = 0; q < 3; q++) { sh[q * 4] += c[q]; for (let i = 0; i < 3; i++) sh[q * 4 + 1 + i] += c[q] * D[r * 3 + i]; }
  }
  for (let q = 0; q < 12; q++) sh[q] *= ((q & 3 ? 2 : 1) * Math.PI) / R;
  return sh;
}
export const evalField = (sh, nx, ny, nz) => [0, 4, 8].map(a => Math.max(0, sh[a] + sh[a + 1] * nx + sh[a + 2] * ny + sh[a + 3] * nz));

/**
 * How much of the sky each column of a grid sees from just above its ground, 0..1.
 * `floor(x, z)` gives the ground height. Returns { n: [nx, nz], v }.
 */
export function skyOver(G, floor, R = 24, reach = 16) {
  const { nx, ny, nz, cell, min } = G, D = sphere(R * 2), v = new Float32Array(nx * nz); let tot = 0;
  for (let r = 0; r < R; r++) tot += D[r * 3 + 1];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = min[0] + (i + 0.5) * cell, z = min[2] + (k + 0.5) * cell; let y = (floor(x, z) - min[1]) / cell + 0.6;
    let j = Math.floor(y); const at = jj => (k * ny + jj) * nx + i;
    for (let s = 0; s < 2 && j < ny - 1 && G.solid[at(j)]; s++) { j++; y = j + 0.5; }
    if (j >= ny || G.solid[at(j)]) { v[k * nx + i] = 0.15; continue; }
    let seen = 0; const a = ((i * 7 + k * 13) % 16) * 0.3927, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0; r < R; r++) {
      const dx = D[r * 3] * ca - D[r * 3 + 2] * sa, dz = D[r * 3] * sa + D[r * 3 + 2] * ca, dy = D[r * 3 + 1];
      const h = march(G, i + 0.5, y, k + 0.5, dx, dy, dz, reach);
      seen += dy * (h < 0 ? 1 : G.thru ? G.thru[h] : 0);
    }
    v[k * nx + i] = seen / tot;
  }
  const o = new Float32Array(v.length);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { let s = 0, w = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const I = i + a, K = k + b; if (I < 0 || K < 0 || I >= nx || K >= nz) continue; const q = a || b ? 1 : 2; s += v[K * nx + I] * q; w += q; } o[k * nx + i] = s / w; }
  return { n: [nx, nz], v: o };
}
