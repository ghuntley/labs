// Bounce light: a coarse irradiance volume solved on the CPU when a place loads.
// Occupancy comes from the place's collision solids (and optionally its meshes). Each probe gathers
// light reflected off the surfaces around it, plus how open it is to the sky or the room.

const DIRS = (() => { const d = [], n = 26; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; d.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return d; })();

export class Occupancy {
  constructor(lo, hi, cell) {
    this.lo = lo; this.cell = cell;
    this.n = [0, 1, 2].map(i => Math.max(1, Math.ceil((hi[i] - lo[i]) / cell)));
    this.a = new Uint8Array(this.n[0] * this.n[1] * this.n[2]);
  }
  idx(x, y, z) {
    const i = Math.floor((x - this.lo[0]) / this.cell), j = Math.floor((y - this.lo[1]) / this.cell), k = Math.floor((z - this.lo[2]) / this.cell);
    return i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2] ? -1 : (k * this.n[1] + j) * this.n[0] + i;
  }
  at(x, y, z) { const i = this.idx(x, y, z); return i < 0 ? 0 : this.a[i]; }
  mark(x, y, z, v = 1) { const i = this.idx(x, y, z); if (i >= 0) this.a[i] = v; }
  fill(x0, y0, z0, x1, y1, z1, test) {
    const c = this.cell, r = (v, a) => Math.max(0, Math.min(this.n[a] - 1, Math.floor((v - this.lo[a]) / c)));
    const i0 = r(x0, 0), i1 = r(x1, 0), j0 = r(y0, 1), j1 = r(y1, 1), k0 = r(z0, 2), k1 = r(z1, 2);
    if (x1 < this.lo[0] || y1 < this.lo[1] || z1 < this.lo[2]) return;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (test && !test(this.lo[0] + (i + 0.5) * c, this.lo[1] + (j + 0.5) * c, this.lo[2] + (k + 0.5) * c)) continue;
      this.a[(k * this.n[1] + j) * this.n[0] + i] = 1;
    }
  }
  solid(s) {
    const h = this.cell * 0.5;
    if (s.ghost || s.tag === 'fence') return;
    if (s.post) { const [x, y, z, r, ht] = s.post; if (r < 0.15) return; this.fill(x - r, y, z - r, x + r, y + ht, z + r, (px, py, pz) => Math.hypot(px - x, pz - z) <= r + h * 0.5); return; }
    const b = s.box || s.ramp; if (!b) return;
    const [x, y, z, sx, sy, sz] = b, t = s.turn || 0, c = Math.cos(t), sn = Math.sin(t);
    const cy = s.ramp ? y + sy / 2 : y;
    if (Math.max(sx, sy, sz) < 0.6 || (sx * sy * sz < 0.05 && Math.max(sx, sz) < 1.5)) return;
    const ex = Math.abs(c) * sx / 2 + Math.abs(sn) * sz / 2, ez = Math.abs(sn) * sx / 2 + Math.abs(c) * sz / 2;
    const hx = Math.max(sx / 2, h), hy = Math.max(sy / 2, h), hz = Math.max(sz / 2, h);
    this.fill(x - ex - h, cy - hy, z - ez - h, x + ex + h, cy + hy, z + ez + h, (px, py, pz) => {
      const dx = px - x, dz = pz - z; return Math.abs(dx * c - dz * sn) <= hx && Math.abs(dx * sn + dz * c) <= hz && Math.abs(py - cy) <= hy;
    });
  }
  // Distance to the first occupied cell along a ray, or -1.
  trace(x, y, z, d, max) {
    const st = this.cell * 0.8;
    for (let t = st; t < max; t += st) {
      const i = this.idx(x + d[0] * t, y + d[1] * t, z + d[2] * t);
      if (i < 0) return -1;
      if (this.a[i]) return t;
    }
    return -1;
  }
}

// o: { lo, hi, solids, floor, ceil, indoor, lamps: [{p, c, r, d, cos}], sun: {d, c}, albedo: [r,g,b], floorAlbedo, spacing, extra: [{p, c, r}], windows }
// Returns { n, lo, size, data (Float32 rgb + open), dir (Float32 xyz) }.
export function solve(o) {
  const size = [0, 1, 2].map(i => o.hi[i] - o.lo[i]);
  let sp = o.spacing || 1;
  const cap = o.cap || 6000;
  while ((size[0] / sp) * (size[1] / sp) * (size[2] / sp) > cap) sp *= 1.15;
  const n = size.map(s => Math.max(2, Math.round(s / sp))), step = size.map((s, i) => s / n[i]);
  const cell = Math.max(0.25, Math.min(0.5, sp / 2.5));
  let cs = cell; while ((size[0] / cs) * (size[1] / cs) * (size[2] / cs) > 400000) cs *= 1.25;
  const occ = o.occ || new Occupancy(o.lo, o.hi, cs);
  if (!o.occ) for (const s of o.solids || []) occ.solid(s);
  const floor = o.floor ?? 0, ceil = o.indoor ? o.ceil : Infinity;
  const reach = o.indoor ? 14 : 24;
  const alb = o.albedo || [0.5, 0.47, 0.42], falb = o.floorAlbedo || alb;
  const sun = o.sun && o.sun.c[0] + o.sun.c[1] + o.sun.c[2] > 0 ? o.sun : null;
  const lamps = o.lamps || [];
  const N = n[0] * n[1] * n[2], data = new Float32Array(N * 4), dir = new Float32Array(N * 3), valid = new Uint8Array(N);

  const hitDist = (x, y, z, d, max) => {
    let t = occ.trace(x, y, z, d, max), kind = 0;
    if (d[1] < -1e-3) { const tf = (floor - y) / d[1]; if (tf >= 0 && tf < max && (t < 0 || tf < t)) { t = tf; kind = 1; } }
    if (d[1] > 1e-3 && ceil < Infinity) { const tc = (ceil - y) / d[1]; if (tc >= 0 && tc < max && (t < 0 || tc < t)) { t = tc; kind = 2; } }
    return [t, kind];
  };
  const clear = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < cs) return true; return occ.trace(ax, ay, az, [dx / l, dy / l, dz / l], l - cs) < 0; };

  // Direct light arriving on a surface point, cached per occupancy cell.
  const lit = new Map();
  const direct = (x, y, z, nx, ny, nz) => {
    const key = occ.idx(x, y, z) * 8 + (nx > 0.5 ? 1 : nx < -0.5 ? 2 : ny > 0.5 ? 3 : ny < -0.5 ? 4 : nz > 0.5 ? 5 : 6);
    let e = lit.get(key); if (e) return e;
    e = [0, 0, 0];
    if (sun) {
      const nl = nx * sun.d[0] + ny * sun.d[1] + nz * sun.d[2];
      if (nl > 0) {
        let vis = 1;
        if (o.indoor) vis = o.sunVis ? o.sunVis(x, y, z) : 0;
        else if (occ.trace(x, y, z, sun.d, 40) >= 0) vis = 0;
        if (vis > 0) for (let i = 0; i < 3; i++) e[i] += sun.c[i] * nl * vis;
      }
    }
    for (const L of lamps) {
      const dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > L.r * L.r) continue;
      const d = Math.sqrt(d2) || 1e-3, nl = (nx * dx + ny * dy + nz * dz) / d; if (nl <= 0) continue;
      let w = Math.max(0, 1 - (d / L.r) ** 4); w = w * w / (d2 + 0.35);
      if (L.d) { const c = -(dx * L.d[0] + dy * L.d[1] + dz * L.d[2]) / d; if (c < L.cos) continue; w *= Math.min(1, (c - L.cos) / Math.max(1e-3, (L.cosIn - L.cos))); }
      if (w * nl < 0.002) continue;
      if (o.indoor && !clear(x, y, z, L.p[0], L.p[1], L.p[2])) continue;
      for (let i = 0; i < 3; i++) e[i] += L.c[i] * w * nl;
    }
    lit.set(key, e); return e;
  };

  const dirs = o.rays && o.rays < DIRS.length ? DIRS.filter((_, i) => i % 2 === 0) : DIRS;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const id = (k * n[1] + j) * n[0] + i;
    const x = o.lo[0] + (i + 0.5) * step[0], y = o.lo[1] + (j + 0.5) * step[1], z = o.lo[2] + (k + 0.5) * step[2];
    if (y < floor || y > ceil || occ.at(x, y, z)) continue;
    valid[id] = 1;
    let r = 0, g = 0, b = 0, vx = 0, vy = 0, vz = 0, open = 0, wsum = 0;
    for (const d of dirs) {
      const [t, kind] = hitDist(x, y, z, d, reach);
      const wUp = o.indoor ? 1 : Math.max(0, d[1] + 0.2);
      wsum += wUp;
      if (t < 0) { open += wUp; continue; }
      open += wUp * (o.indoor ? Math.min(1, 0.35 + t / 5) : Math.min(0.6, t / reach));
      const back = Math.max(0, t - cs);
      const hx = x + d[0] * back, hy = y + d[1] * back, hz = z + d[2] * back;
      let nx = 0, ny = 0, nz = 0;
      if (kind === 1) ny = 1; else if (kind === 2) ny = -1;
      else { const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]); if (ax >= ay && ax >= az) nx = -Math.sign(d[0]); else if (ay >= az) ny = -Math.sign(d[1]); else nz = -Math.sign(d[2]); }
      const e = direct(hx, hy, hz, nx, ny, nz), A = kind === 1 ? falb : alb;
      // irradiance gathered = mean incoming radiance * PI, and radiance = E * albedo / PI
      const er = e[0] * A[0], eg = e[1] * A[1], eb = e[2] * A[2];
      r += er; g += eg; b += eb; const l = er + eg + eb; vx += d[0] * l; vy += d[1] * l; vz += d[2] * l;
    }
    const inv = 1 / dirs.length; r *= inv; g *= inv; b *= inv;
    let tot = (r + g + b) * dirs.length;
    // further bounces indoors, approximated as an even share
    if (o.indoor) { const m = 1 / (1 - Math.min(o.multi ?? 0.45, (alb[0] + alb[1] + alb[2]) / 3)); r *= m; g *= m; b *= m; }
    for (const L of lamps) if (L.spill) { // lamps beyond the live budget still light their surroundings softly
      const dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z, d = Math.hypot(dx, dy, dz); if (d > L.r) continue;
      if (o.indoor && !clear(x, y, z, ...L.p)) continue;
      const w = (1 - (d / L.r) ** 2) ** 2 / Math.max(d * d, 1) * L.spill;
      r += L.c[0] * w; g += L.c[1] * w; b += L.c[2] * w; const l = (L.c[0] + L.c[1] + L.c[2]) * w * dirs.length; vx += dx / d * l; vy += dy / d * l; vz += dz / d * l; tot += l;
    }
    for (const E of o.extra || []) {
      const dx = E.p[0] - x, dy = E.p[1] - y, dz = E.p[2] - z, d = Math.hypot(dx, dy, dz); if (d > E.r) continue;
      const w = (1 - d / E.r) ** 2; r += E.c[0] * w; g += E.c[1] * w; b += E.c[2] * w;
      const l = (E.c[0] + E.c[1] + E.c[2]) * w * dirs.length; vx += dx / (d || 1) * l; vy += dy / (d || 1) * l; vz += dz / (d || 1) * l; tot += l;
    }
    data[id * 4] = r; data[id * 4 + 1] = g; data[id * 4 + 2] = b; data[id * 4 + 3] = wsum > 0 ? open / wsum : 1;
    if (tot > 1e-6) { dir[id * 3] = vx / tot; dir[id * 3 + 1] = vy / tot; dir[id * 3 + 2] = vz / tot; }
  }
  dilate(n, data, dir, valid);
  return { n, lo: o.lo, size, data, dir, occ };
}

// Spreads values into probes buried in walls so that filtering at surfaces stays clean.
function dilate(n, data, dir, valid) {
  const at = (i, j, k) => (k * n[1] + j) * n[0] + i;
  for (let pass = 0; pass < 4; pass++) {
    const next = [];
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
      const id = at(i, j, k); if (valid[id]) continue;
      const acc = [0, 0, 0, 0, 0, 0, 0]; let c = 0;
      for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const I = i + a, J = j + b, K = k + d; if (I < 0 || J < 0 || K < 0 || I >= n[0] || J >= n[1] || K >= n[2]) continue;
        const q = at(I, J, K); if (!valid[q]) continue; c++;
        for (let m = 0; m < 4; m++) acc[m] += data[q * 4 + m]; for (let m = 0; m < 3; m++) acc[4 + m] += dir[q * 3 + m];
      }
      if (c) next.push([id, acc.map(v => v / c)]);
    }
    if (!next.length) break;
    for (const [id, a] of next) { data.set(a.slice(0, 4), id * 4); dir.set(a.slice(4), id * 3); valid[id] = 1; }
  }
  for (let id = 0; id < valid.length; id++) if (!valid[id]) data[id * 4 + 3] = 0.6;
}

// Packs a solved volume into RGBA8 with two slabs stacked along Y.
export function pack(v, gain = 1, openFloor = 0.35) {
  const [nx, ny, nz] = v.n, out = new Uint8Array(nx * ny * 2 * nz * 4);
  let max = 1e-3; const vals = [];
  for (let i = 0; i < v.data.length; i += 4) vals.push(Math.max(v.data[i], v.data[i + 1], v.data[i + 2]) * gain);
  vals.sort((a, b) => a - b); max = Math.max(0.05, vals[Math.floor(vals.length * 0.995)] || 0);
  let mean = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = (k * ny + j) * nx + i, a = ((k * ny * 2 + j) * nx + i) * 4, b = ((k * ny * 2 + j + ny) * nx + i) * 4;
    for (let c = 0; c < 3; c++) { out[a + c] = Math.round(255 * Math.sqrt(Math.min(1, v.data[s * 4 + c] * gain / max))); out[b + c] = Math.round(255 * (v.dir[s * 3 + c] * 0.5 + 0.5)); }
    const open = openFloor + (1 - openFloor) * v.data[s * 4 + 3];
    out[a + 3] = Math.round(255 * open); out[b + 3] = 255;
    mean += (v.data[s * 4] + v.data[s * 4 + 1] + v.data[s * 4 + 2]) / 3 * gain;
  }
  return { bytes: out, range: max, mean: mean / (nx * ny * nz) };
}

export function sample(v, x, y, z) {
  const c = [x, y, z].map((p, i) => Math.max(0, Math.min(v.n[i] - 1, Math.floor((p - v.lo[i]) / v.size[i] * v.n[i]))));
  const s = (c[2] * v.n[1] + c[1]) * v.n[0] + c[0];
  return [v.data[s * 4], v.data[s * 4 + 1], v.data[s * 4 + 2], v.data[s * 4 + 3]];
}
