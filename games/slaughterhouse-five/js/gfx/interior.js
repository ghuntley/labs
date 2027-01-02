// Light inside rooms: a coarse occupancy grid of the furniture, soft shadows and
// occlusion baked from it, daylight through the windows and the view outside.
import { THREE, tex } from './assets.js';
import { G, pendingTex } from './materials.js';
import { model, xform } from './props.js';
import { MODELS } from '../../core/modelmeta.js';
import { clamp } from '../../core/util.js';

export const SIDE = { n: 1, s: 2, e: 3, w: 4, c: 5 };
export const INWARD = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };

export function roomBox(sh) { return { x0: sh.x - sh.w / 2, x1: sh.x + sh.w / 2, z0: sh.z - sh.d / 2, z1: sh.z + sh.d / 2, h: sh.h }; }

/** World-space bounds of a placed model. */
export function itemBox(it) {
  const b = MODELS[it.m].b, m = xform(it), v = new THREE.Vector3(), o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < 8; i++) {
    v.set(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]).applyMatrix4(m);
    o[0] = Math.min(o[0], v.x); o[1] = Math.min(o[1], v.y); o[2] = Math.min(o[2], v.z); o[3] = Math.max(o[3], v.x); o[4] = Math.max(o[4], v.y); o[5] = Math.max(o[5], v.z);
  }
  return o;
}

/** Which wall a thing hangs on or leans against, as a cut id. */
export function sideOf(R, b, reach = 0.3) {
  if (b[1] > R.h - 0.9 && b[4] > R.h - 0.35 && Math.min(b[0] - R.x0, R.x1 - b[3], b[2] - R.z0, R.z1 - b[5]) > 0.2) return SIDE.c;
  const gaps = [['n', b[2] - R.z0, b[5] - b[2]], ['s', R.z1 - b[5], b[5] - b[2]], ['w', b[0] - R.x0, b[3] - b[0]], ['e', R.x1 - b[3], b[3] - b[0]]];
  let best = 0, bg = reach;
  for (const [k, gap, depth] of gaps) {
    // only shallow things, or tall things that would hide the room, leave with their wall
    if (gap < bg && (depth < 0.45 || (b[4] > 1.5 && depth < 1.3))) { bg = gap; best = SIDE[k]; }
  }
  return best;
}

// ------------------------------------------------------------------ occupancy
export class Voxels {
  constructor(R, cell) {
    this.R = R; this.c = cell; this.inv = 1 / cell;
    this.nx = Math.ceil((R.x1 - R.x0) / cell); this.ny = Math.ceil(R.h / cell); this.nz = Math.ceil((R.z1 - R.z0) / cell);
    this.d = new Uint8Array(this.nx * this.ny * this.nz);
  }
  mark(x, y, z) {
    const i = ((x - this.R.x0) * this.inv) | 0, j = (y * this.inv) | 0, k = ((z - this.R.z0) * this.inv) | 0;
    if (x < this.R.x0 || z < this.R.z0 || y < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return;
    this.d[(j * this.nz + k) * this.nx + i] = 1;
  }
  at(x, y, z) {
    const fx = (x - this.R.x0) * this.inv, fy = y * this.inv, fz = (z - this.R.z0) * this.inv;
    if (fx < 0 || fy < 0 || fz < 0) return 0;
    const i = fx | 0, j = fy | 0, k = fz | 0;
    if (i >= this.nx || j >= this.ny || k >= this.nz) return 0;
    return this.d[(j * this.nz + k) * this.nx + i];
  }
  addItem(it) {
    const m = model(it.m); if (!m) return;
    const e = xform(it).elements, P = new Float32Array(m.pos.length), s = m.pos;
    for (let i = 0; i < s.length; i += 3) {
      const x = s[i], y = s[i + 1], z = s[i + 2];
      P[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const I = m.idx, st = this.c * 0.7;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const n = Math.min(40, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / st));
      if (n <= 1) { this.mark(P[a], P[a + 1], P[a + 2]); continue; }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const p = i / n, q = j / n; this.mark(P[a] + ux * p + vx * q, P[a + 1] + uy * p + vy * q, P[a + 2] + uz * p + vz * q); }
    }
  }
  addBox(b) {
    const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0), st = this.c * 0.7;
    for (let x = -b.w / 2; x <= b.w / 2 + 1e-3; x += Math.min(st, b.w)) for (let z = -b.d / 2; z <= b.d / 2 + 1e-3; z += Math.min(st, b.d)) for (let y = 0; y <= b.h + 1e-3; y += Math.min(st, b.h))
      this.mark(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c);
  }
  /** Fraction of light that gets from a point along a direction. */
  vis(x, y, z, dx, dy, dz, len, skip = 0.35) {
    const st = this.c * 0.9; let hit = 0;
    for (let t = 0; t < len - skip; t += st) if (this.at(x + dx * t, y + dy * t, z + dz * t)) { hit++; if (hit > 2) return 0; }
    return 1 - hit / 3;
  }
  clear(x, y, z, r) {
    for (let a = -r; a <= r; a += this.c) for (let b = -r; b <= r; b += this.c) for (let c = -r; c <= r; c += this.c) {
      const i = Math.floor((x + a - this.R.x0) * this.inv), j = Math.floor((y + b) * this.inv), k = Math.floor((z + c - this.R.z0) * this.inv);
      if (i >= 0 && j >= 0 && k >= 0 && i < this.nx && j < this.ny && k < this.nz) this.d[(j * this.nz + k) * this.nx + i] = 0;
    }
  }
}

const DIRS = (() => { const o = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(1 - y * y), a = i * 2.39996; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return o; })();

/** Weighted mean direction toward the lamps around a point. */
export function aimAt(L, x, y, z, amb, o, at = 0) {
  let ax = 0, ay = 0, az = 0, tot = amb;
  for (const l of L) {
    if (l.off || !(l.i > 0)) continue;
    let dx = l.x - x, dy = l.y - y, dz = l.z - z; const d2 = dx * dx + dy * dy + dz * dz, R2 = l.range * l.range; if (d2 > R2) continue;
    const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
    let f = (1 - d2 / R2) ** 2 * l.i / (d2 + 1.5) * (l.live ? (l.share ?? 0.45) : 1);
    if (l.nx !== undefined) { const e = -(dx * l.nx + dz * l.nz); if (e <= 0) continue; f *= Math.min(1, e * 1.6); }
    ax += dx * f; ay += dy * f; az += dz * f; tot += f;
  }
  const k = tot > 1e-5 ? 1 / tot : 0; o[at] = ax * k; o[at + 1] = ay * k; o[at + 2] = az * k;
}

/**
 * Returns bake(x,y,z,nx,ny,nz,out,prop). Room surfaces are traced directly;
 * furniture samples a lattice of probes.
 */
export function makeBake({ R, vox, lights, amb, bounce, q }) {
  const L = lights.filter(l => !l.off && l.i > 0);
  const off = vox ? vox.c * 1.3 : 0;
  const direct = (x, y, z, nx, ny, nz, o, k = 1) => {
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      let dx = l.x - x, dy = l.y - y, dz = l.z - z; const d2 = dx * dx + dy * dy + dz * dz, R2 = l.range * l.range; if (d2 > R2) continue;
      const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
      const nd = Math.max(0, (nx * dx + ny * dy + nz * dz) * 0.8 + 0.2); if (nd <= 0) continue;
      let f = (1 - d2 / R2) ** 2 * l.i / (d2 + 1.5) * nd * (l.live ? (l.share ?? 0.45) : 1) * k;
      if (l.nx !== undefined) { const e = -(dx * l.nx + dz * l.nz); if (e <= 0) continue; f *= Math.min(1, e * 1.6); }
      if (f < 0.002) continue;
      if (vox && !l.soft) f *= 0.25 + 0.75 * vox.vis(x + nx * off, y + ny * off, z + nz * off, dx, dy, dz, d);
      o[0] += l.c.r * f; o[1] += l.c.g * f; o[2] += l.c.b * f;
    }
  };
  const aoAt = (x, y, z, nx, ny, nz) => {
    if (!vox) return 1;
    let occ = 0, tot = 0; const ox = x + nx * off, oy = y + ny * off, oz = z + nz * off, len = 1.3;
    for (let i = 0; i < DIRS.length; i++) {
      const D = DIRS[i], w = D[0] * nx + D[1] * ny + D[2] * nz; if (w <= 0.15) continue;
      tot += w;
      for (let t = 0.1; t < len; t += vox.c) {
        const px = ox + D[0] * t, py = oy + D[1] * t, pz = oz + D[2] * t;
        if (py < 0 || py > R.h || px < R.x0 || px > R.x1 || pz < R.z0 || pz > R.z1) { occ += w * (1 - t / len) * 0.8; break; }
        if (vox.at(px, py, pz)) { occ += w * (1 - t / len); break; }
      }
    }
    return tot ? 1 - 0.85 * occ / tot : 1;
  };
  const full = (x, y, z, nx, ny, nz, o) => {
    const ao = aoAt(x, y, z, nx, ny, nz), up = 0.85 + 0.15 * ny;
    // bounce from the floor lights ceilings and walls; the sky-lit ambient falls from above
    const dn = 0.6 - 0.4 * ny;
    o[0] = (amb[0] * up + bounce[0] * dn) * ao; o[1] = (amb[1] * up + bounce[1] * dn) * ao; o[2] = (amb[2] * up + bounce[2] * dn) * ao;
    const a0 = o[0], a1 = o[1], a2 = o[2]; o[0] = o[1] = o[2] = 0;
    direct(x, y, z, nx, ny, nz, o);
    const k = 0.55 + 0.45 * ao;
    o[0] = a0 + o[0] * k; o[1] = a1 + o[1] * k; o[2] = a2 + o[2] * k;
  };
  if (!vox) return full;

  // probe lattice holding an ambient cube
  const area = (R.x1 - R.x0) * (R.z1 - R.z0), sp = Math.max(q.detail > 1 ? 0.6 : 0.9, Math.sqrt(area / (q.detail > 1 ? 500 : 220)));
  const gx = Math.max(2, Math.round((R.x1 - R.x0) / sp) + 1), gz = Math.max(2, Math.round((R.z1 - R.z0) / sp) + 1), gy = Math.max(3, Math.min(7, Math.round(R.h / sp) + 1));
  const sx = (R.x1 - R.x0 - 0.3) / (gx - 1), sy = (R.h - 0.3) / (gy - 1), sz = (R.z1 - R.z0 - 0.3) / (gz - 1);
  const P = new Float32Array(gx * gy * gz * 18), AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], tmp = [0, 0, 0];
  for (let j = 0; j < gy; j++) for (let k = 0; k < gz; k++) for (let i = 0; i < gx; i++) {
    const x = R.x0 + 0.15 + i * sx, y = 0.15 + j * sy, z = R.z0 + 0.15 + k * sz, base = ((j * gz + k) * gx + i) * 18;
    for (let a = 0; a < 6; a++) {
      const [nx, ny, nz] = AX[a], up = 0.85 + 0.15 * ny, dn = 0.6 - 0.4 * ny;
      tmp[0] = amb[0] * up + bounce[0] * dn; tmp[1] = amb[1] * up + bounce[1] * dn; tmp[2] = amb[2] * up + bounce[2] * dn;
      for (const l of L) {
        let dx = l.x - x, dy = l.y - y, dz = l.z - z; const d2 = dx * dx + dy * dy + dz * dz, R2 = l.range * l.range; if (d2 > R2) continue;
        const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
        const nd = Math.max(0, (nx * dx + ny * dy + nz * dz) * 0.8 + 0.2); if (nd <= 0) continue;
        let f = (1 - d2 / R2) ** 2 * l.i / (d2 + 1.5) * nd * (l.live ? (l.share ?? 0.45) : 1);
        if (l.nx !== undefined) { const e = -(dx * l.nx + dz * l.nz); if (e <= 0) continue; f *= Math.min(1, e * 1.6); }
        if (!l.soft && f > 0.004) f *= 0.35 + 0.65 * vox.vis(x, y, z, dx, dy, dz, d);
        tmp[0] += l.c.r * f; tmp[1] += l.c.g * f; tmp[2] += l.c.b * f;
      }
      P[base + a * 3] = tmp[0]; P[base + a * 3 + 1] = tmp[1]; P[base + a * 3 + 2] = tmp[2];
    }
  }
  const probe = (x, y, z, nx, ny, nz, o) => {
    const fx = clamp((x - R.x0 - 0.15) / sx, 0, gx - 1.001), fy = clamp((y - 0.15) / sy, 0, gy - 1.001), fz = clamp((z - R.z0 - 0.15) / sz, 0, gz - 1.001);
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k;
    const ax = nx > 0 ? 0 : 3, ay = ny > 0 ? 6 : 9, az = nz > 0 ? 12 : 15, wx = nx * nx, wy = ny * ny, wz = nz * nz, ws = 1 / Math.max(1e-4, wx + wy + wz);
    o[0] = o[1] = o[2] = 0;
    for (let c = 0; c < 8; c++) {
      const ci = c & 1, cj = (c >> 1) & 1, ck = c >> 2, wt = (ci ? u : 1 - u) * (cj ? v : 1 - v) * (ck ? w : 1 - w) * ws;
      const b = (((j + cj) * gz + k + ck) * gx + i + ci) * 18;
      for (let ch = 0; ch < 3; ch++) o[ch] += wt * (P[b + ax + ch] * wx + P[b + ay + ch] * wy + P[b + az + ch] * wz);
    }
  };
  const bake = (x, y, z, nx, ny, nz, o, prop) => {
    if (prop) { probe(x, y, z, nx, ny, nz, o); const g = 0.7 + 0.3 * clamp(y / 0.5, 0, 1); o[0] *= g; o[1] *= g; o[2] *= g; return; }
    full(x, y, z, nx, ny, nz, o);
  };
  bake.probe = probe;
  // the main direction of the light at each probe, its length telling how one-sided it is
  const A = new Float32Array(gx * gy * gz * 3), ambL = (amb[0] + amb[1] + amb[2] + bounce[0] + bounce[1] + bounce[2]) / 3;
  for (let j = 0; j < gy; j++) for (let k = 0; k < gz; k++) for (let i = 0; i < gx; i++) aimAt(L, R.x0 + 0.15 + i * sx, 0.15 + j * sy, R.z0 + 0.15 + k * sz, ambL, A, ((j * gz + k) * gx + i) * 3);
  bake.aim = (x, y, z, nx, ny, nz, o) => {
    const fx = clamp((x + nx * 0.2 - R.x0 - 0.15) / sx, 0, gx - 1.001), fy = clamp((y + ny * 0.2 - 0.15) / sy, 0, gy - 1.001), fz = clamp((z + nz * 0.2 - R.z0 - 0.15) / sz, 0, gz - 1.001);
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k; o[0] = o[1] = o[2] = 0;
    for (let c = 0; c < 8; c++) {
      const ci = c & 1, cj = (c >> 1) & 1, ck = c >> 2, wt = (ci ? u : 1 - u) * (cj ? v : 1 - v) * (ck ? w : 1 - w), b = (((j + cj) * gz + k + ck) * gx + i + ci) * 3;
      o[0] += A[b] * wt; o[1] += A[b + 1] * wt; o[2] += A[b + 2] * wt;
    }
  };
  /** The strongest direction of light at a point, for people. */
  bake.toward = (x, y, z, dir, colr) => {
    const c = [0, 0, 0], v = AX.map(a => { probe(x, y, z, a[0], a[1], a[2], c); return c.slice(); });
    const lum = c => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
    dir.set(lum(v[0]) - lum(v[1]), lum(v[2]) - lum(v[3]), lum(v[4]) - lum(v[5]));
    const len = dir.length(); if (len > 1e-5) dir.divideScalar(len); else dir.set(0, 1, 0);
    probe(x, y, z, dir.x, dir.y, dir.z, c); colr.setRGB(c[0], c[1], c[2]);
    probe(x, y, z, -dir.x, -dir.y, -dir.z, c); return c;
  };
  return bake;
}

/** Soft contact shade under and around everything standing on the floor. */
export function contactMap(R, vox) {
  const res = Math.max(0.08, Math.max(R.x1 - R.x0, R.z1 - R.z0) / 256), W = Math.ceil((R.x1 - R.x0) / res), H = Math.ceil((R.z1 - R.z0) / res);
  let a = new Float32Array(W * H); const top = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = R.x0 + (i + 0.5) * res, z = R.z0 + (j + 0.5) * res; let o = 0, t = 0;
    for (let y = vox.c * 0.5; y < 1.6; y += vox.c) if (vox.at(x, y, z)) { o = Math.max(o, 1 - y / 1.8); t = Math.max(t, y); }
    a[j * W + i] = o; top[j * W + i] = t;
  }
  const blur = (src, r) => {
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let k = -r; k <= r; k++) s += src[j * W + clamp(i + k, 0, W - 1)]; tmp[j * W + i] = s / (2 * r + 1); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[clamp(j + k, 0, H - 1) * W + i]; out[j * W + i] = s / (2 * r + 1); }
    return out;
  };
  const near = blur(blur(a, Math.max(1, Math.round(0.12 / res))), 1), wide = blur(blur(a, Math.round(0.4 / res)), Math.round(0.3 / res));
  const d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, x = (i + 0.5) * res, z = (j + 0.5) * res, e = Math.min(x, z, R.x1 - R.x0 - x, R.z1 - R.z0 - z);
    const v = clamp(1 - near[n] * 0.55 - wide[n] * 0.45, 0.25, 1) * (0.72 + 0.28 * clamp(e / 0.5, 0, 1));
    d[n * 4] = v * 255; d[n * 4 + 1] = 0.12 / 2 * 255; d[n * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  G.uOcc.value = t; G.uOccBox.value.set(R.x0, R.z0, 1 / (W * res), 1 / (H * res)); G.uOccK.value = 1; G.uOccY.value.set(0, 0);
  return t;
}

function blur2(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let j = 0; j < H; j++) { let s = 0; for (let k = -r; k <= r; k++) s += src[j * W + clamp(k, 0, W - 1)];
    for (let i = 0; i < W; i++) { tmp[j * W + i] = s / n; s += src[j * W + Math.min(W - 1, i + r + 1)] - src[j * W + Math.max(0, i - r)]; } }
  for (let i = 0; i < W; i++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[clamp(k, 0, H - 1) * W + i];
    for (let j = 0; j < H; j++) { out[j * W + i] = s / n; s += tmp[Math.min(H - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i]; } }
  return out;
}

/** The same soft shade where things stand on open ground. `H` gives the height of the ground. */
export function groundContact(set, H, box, res = 0.25) {
  const [x0, z0, x1, z1] = box; res = Math.max(res, Math.max(x1 - x0, z1 - z0) / 512);
  const W = Math.ceil((x1 - x0) / res), D = Math.ceil((z1 - z0) / res), a = new Float32Array(W * D);
  const put = (x, z, v) => { const i = ((x - x0) / res) | 0, j = ((z - z0) / res) | 0; if (x < x0 || z < z0 || i >= W || j >= D) return; const n = j * W + i; if (v > a[n]) a[n] = v; };
  let any = false;
  for (const it of set.items) {
    if (it.id || it.hidden || it.cast === false || it.x < x0 - 10 || it.x > x1 + 10 || it.z < z0 - 10 || it.z > z1 + 10) continue;
    const g = H(it.x, it.z); if (it.y - g > 1.5) continue;
    if (it.tree) { const r = 0.5 * (it.s || 1); for (let u = -r; u <= r; u += res * 0.7) for (let v = -r; v <= r; v += res * 0.7) if (u * u + v * v < r * r) put(it.x + u, it.z + v, 0.8); any = true; continue; }
    const m = model(it.m); if (!m) continue;
    const b = m.meta.b; if (b[4] - b[1] < 0.08) continue;
    const e = xform(it).elements, P = m.pos, I = m.idx, st = res * 0.7;
    const X = i => e[0] * P[i] + e[4] * P[i + 1] + e[8] * P[i + 2] + e[12], Y = i => e[1] * P[i] + e[5] * P[i + 1] + e[9] * P[i + 2] + e[13], Z = i => e[2] * P[i] + e[6] * P[i + 1] + e[10] * P[i + 2] + e[14];
    for (let t = 0; t < I.length; t += 3) {
      const p = I[t] * 3, q = I[t + 1] * 3, r = I[t + 2] * 3, y0 = Y(p) - g, y1 = Y(q) - g, y2 = Y(r) - g;
      if (Math.min(y0, y1, y2) > 1.6) continue;
      const ax = X(p), az = Z(p), ux = X(q) - ax, uz = Z(q) - az, vx = X(r) - ax, vz = Z(r) - az;
      const n = Math.min(60, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz)) / st)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const s = i / n, w = j / n, y = y0 + (y1 - y0) * s + (y2 - y0) * w; if (y > 1.6 || y < -1) continue;
        put(ax + ux * s + vx * w, az + uz * s + vz * w, 1 - Math.max(0, y) / 1.8);
      }
    }
    any = true;
  }
  for (const b of set.boxes) {
    const g = H(b.x, b.z); if (b.y - g > 1 || b.y + b.h - g < 0.25 || Math.max(b.w, b.d) > 300) continue;
    const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0);
    for (let u = -b.w / 2; u <= b.w / 2; u += res * 0.7) for (let v = -b.d / 2; v <= b.d / 2; v += res * 0.7) put(b.x + u * c + v * s, b.z - u * s + v * c, 1);
    any = true;
  }
  if (!any) return null;
  const near = blur2(a, W, D, 1), wide = blur2(blur2(a, W, D, Math.max(1, Math.round(0.8 / res))), W, D, Math.max(1, Math.round(0.6 / res)));
  // ground height on a coarser lattice
  const G8 = 8, gw = Math.ceil(W / G8) + 1, gd = Math.ceil(D / G8) + 1, hs = new Float32Array(gw * gd); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < gd; j++) for (let i = 0; i < gw; i++) { const h = H(x0 + i * G8 * res, z0 + j * G8 * res); hs[j * gw + i] = h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const span = Math.max(hi - lo, 0.01), d = new Uint8Array(W * D * 4);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, fx = (i + 0.5) / G8, fz = (j + 0.5) / G8, gi = Math.min(gw - 2, fx | 0), gj = Math.min(gd - 2, fz | 0), u = fx - gi, v = fz - gj, o = gj * gw + gi;
    const h = (hs[o] * (1 - u) + hs[o + 1] * u) * (1 - v) + (hs[o + gw] * (1 - u) + hs[o + gw + 1] * u) * v;
    const edge = clamp(Math.min(i, j, W - 1 - i, D - 1 - j) / 8, 0, 1);
    d[n * 4] = 255 * (1 - (1 - clamp(1 - near[n] * 0.5 - wide[n] * 0.6, 0.3, 1)) * edge); d[n * 4 + 1] = 0.5 / 2 * 255; d[n * 4 + 2] = 255 * (h - lo) / span; d[n * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, D); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  G.uOcc.value = t; G.uOccBox.value.set(x0, z0, 1 / (W * res), 1 / (D * res)); G.uOccK.value = 0.85; G.uOccY.value.set(lo, span);
  return t;
}

// ------------------------------------------------------------------ openings
/** Openings in the walls: [{ side, x, z, y0, y1, w, kind }]. */
export function openings(set) {
  const out = [];
  for (const it of set.items) {
    if (it.m !== 'windowframe' || !it.side) continue;
    const s = it.s ?? 1, sx = Array.isArray(s) ? s[0] : s, sy = Array.isArray(s) ? s[1] : s;
    out.push({ side: it.side, x: it.x, z: it.z, y0: it.y, y1: it.y + 1.8 * sy, w: 1.4 * sx, kind: 'window', it });
  }
  for (const h of set.holes || []) out.push(h);
  return out;
}

/** The wall the sun comes through and the direction toward the sun. */
export function sunThrough(holes, L, set) {
  const area = {};
  for (const h of holes) if (h.sun !== false) area[h.side] = (area[h.side] || 0) + h.w * (h.y1 - h.y0);
  const side = set.sunSide || Object.keys(area).sort((a, b) => area[b] - area[a])[0];
  if (!side) return null;
  const [nx, nz] = INWARD[side];
  // lean the light toward the middle of the room
  const mine = holes.filter(h => h.side === side), sh = set.shell;
  const mid = mine.reduce((s, h) => s + (nz ? h.x - sh.x : h.z - sh.z), 0) / mine.length;
  const lean = (mid > 0.3 ? 1 : -1) * (L.lean ?? 0.45), el = THREE.MathUtils.degToRad(set.sunEl ?? L.el ?? 32);
  const ox = -nx, oz = -nz; // outward
  const tx = nz ? lean : 0, tz = nx ? lean : 0;
  const hx = ox + tx, hz = oz + tz, hl = Math.hypot(hx, hz);
  return { side, dir: new THREE.Vector3(hx / hl * Math.cos(el), Math.sin(el), hz / hl * Math.cos(el)) };
}

/** Splits a wall into rectangles around its openings. along(h) gives the centre in wall coordinates. */
export function wallPieces(len, h, cuts) {
  const xs = [0, len]; for (const c of cuts) xs.push(clamp(c.a, 0, len), clamp(c.b, 0, len));
  xs.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 1e-3) continue;
    const m = (a + b) / 2, here = cuts.filter(c => c.a < m && c.b > m).sort((p, q) => p.y0 - q.y0);
    let y = 0;
    for (const c of here) { if (c.y0 > y + 1e-3) out.push([a, b, y, c.y0]); y = Math.max(y, c.y1); }
    if (y < h - 1e-3) out.push([a, b, y, h]);
  }
  return out;
}

// ------------------------------------------------------------------ the view outside
const VIEW_VS = `varying vec3 vW; varying vec2 vUv; varying vec3 vN; uniform float uCutMe;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = uCutMe > 0.5 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w; }`;
const VIEW_FS = `uniform sampler2D tV; uniform vec3 uTint, uC; uniform float uK, uShift, uScroll, uTime, uBlur, uHas, uLift, uBake; varying vec3 vW; varying vec2 vUv; varying vec3 vN;
void main(){
  // the panorama hangs on a cylinder some way off, which gives a little parallax
  vec3 d = normalize(vW - cameraPosition); vec3 p = vW + d * 30.0 - uC; vec3 r = normalize(p);
  vec3 n = -normalize(vN); vec3 t = vec3(-n.z, 0.0, n.x);
  float a = atan(dot(r, t), max(dot(r, n), -0.2)) + uShift + uScroll * uTime;
  float u = a / 3.14159 + 0.5; u = 1.0 - abs(1.0 - mod(u, 2.0));
  float el = asin(clamp(r.y, -1.0, 1.0)) + uLift;
  float v = clamp((el + 0.628) / 1.4137, 0.01, 0.99);
  vec3 c = uHas > 0.5 ? texture2D(tV, vec2(u, v), uBlur).rgb : vec3(0.6);
  c = c * c * 0.4 + c * 0.8;
  float edge = smoothstep(0.0, 0.12, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  gl_FragColor = vec4(c * uTint * uK * (0.8 + 0.2 * edge) * uBake, 1.0);
}`;

export function viewMaterial(name, { tint = '#ffffff', k = 1.6, centre, shift = 0, scroll = 0, blur = 0.5, lift = 0 }) {
  const m = new THREE.ShaderMaterial({ vertexShader: VIEW_VS, fragmentShader: VIEW_FS, uniforms: {
    tV: { value: null }, uTint: { value: new THREE.Color(tint) }, uC: { value: centre }, uK: { value: k }, uShift: { value: shift }, uScroll: { value: scroll }, uTime: G.uTime,
    uBlur: { value: blur }, uHas: { value: 0 }, uLift: { value: lift }, uCutMe: { value: 0 }, uBake: G.uBake } });
  if (name) pendingTex.push(tex('v_' + name, { repeat: false }).then(t => { m.uniforms.tV.value = t; m.uniforms.uHas.value = 1; }).catch(() => {}));
  return m;
}
