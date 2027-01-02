// The Shattered Plains: one tableland broken into plates with narrow chasms between them.
import { rng } from './util.js';

/** Keeps the part of a polygon on the near side of the line through (px, pz) with outward normal (nx, nz). */
function cut(poly, px, pz, nx, nz) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[0] - px) * nx + (a[1] - pz) * nz, db = (b[0] - px) * nx + (b[1] - pz) * nz;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const centroid = p => { let x = 0, z = 0, s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = a[0] * b[1] - b[0] * a[1]; s += c; x += (a[0] + b[0]) * c; z += (a[1] + b[1]) * c; } return s ? [x / (3 * s), z / (3 * s)] : p[0]; };

function cell(seeds, i, reach, inset) {
  const [x, z] = seeds[i]; let poly = [[x - reach, z - reach], [x + reach, z - reach], [x + reach, z + reach], [x - reach, z + reach]];
  for (let j = 0; j < seeds.length && poly.length; j++) {
    if (j === i) continue; const dx = seeds[j][0] - x, dz = seeds[j][1] - z, d = Math.hypot(dx, dz); if (d > reach * 2.9) continue;
    const nx = dx / d, nz = dz / d, m = d / 2 - inset(i, j); poly = cut(poly, x + nx * m, z + nz * m, nx, nz);
  }
  return poly;
}

/** Distance from the centre of a star-shaped outline to its edge, in direction `a`. */
export function edgeOf(cx, cz, poly) {
  return a => {
    const dx = Math.cos(a), dz = Math.sin(a); let best = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const ox = p[0] - cx, oz = p[1] - cz, t = (ox * ez - oz * ex) / den, u = (ox * dz - oz * dx) / den;
      if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
    }
    return best;
  };
}

/**
 * Breaks a disc of land into plates. `home` is the radius the plate at the origin must cover (0 for none).
 * Returns plates [{ x, z, r, d, poly: [[x, z]...], home }] with outlines running anticlockwise in (x, z),
 * and the chasms between neighbours [{ a, b, x, z, nx, nz, gap, len }].
 */
export function fracture(seed, { home = 0, size = 70, reach = 600, grow = 1.2, gap = 9 } = {}) {
  const R = rng(`fracture:${seed}`), seeds = [], pitch = d => size * (1 + (grow * d) / reach);
  if (home) {
    seeds.push([0, 0]);
    const n = 7, a0 = R() * 6.283;
    for (let i = 0; i < n; i++) { const a = a0 + ((i + R.range(-0.15, 0.15)) / n) * 6.283, d = 2 * (home + gap / 2 + R.range(2, 9)); seeds.push([Math.cos(a) * d, Math.sin(a) * d]); }
  }
  const ring = seeds.length, clear = home ? 2 * (home + gap / 2) + size * 0.75 : 0;
  // fill outward in loose rings
  for (let d = home ? clear : 0; d < reach + pitch(d); d += pitch(d) * 0.86) {
    const n = d < 1 ? 1 : Math.max(5, Math.round((6.283 * d) / pitch(d))), a0 = R() * 6.283;
    for (let i = 0; i < n; i++) {
      const s = pitch(d), a = a0 + ((i + R.range(-0.45, 0.45)) / n) * 6.283, r = Math.max(clear, d + R.range(-0.45, 0.45) * s);
      // some plates are broad, others splintered
      const u = R(); if (u < 0.16 && d > 1) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, put = (x, z, k) => { if (!seeds.some(q => Math.hypot(q[0] - x, q[1] - z) < s * k)) seeds.push([x, z]); };
      put(x, z, 0.5);
      if (u > 0.8 && d > 1) { const b = R() * 6.283, o = s * R.range(0.4, 0.55), qx = x + Math.cos(b) * o, qz = z + Math.sin(b) * o; if (Math.hypot(qx, qz) >= clear) put(qx, qz, 0.38); }
    }
  }
  const none = () => 0;
  // a little relaxation takes the edge off slivers
  const moved = seeds.map((s, i) => (i < ring ? s : centroid(cell(seeds, i, pitch(Math.hypot(...s)) * 3, none))));
  for (let i = ring; i < seeds.length; i++) seeds[i] = [seeds[i][0] * 0.75 + moved[i][0] * 0.25, seeds[i][1] * 0.75 + moved[i][1] * 0.25];

  const gaps = new Map();
  const gapOf = (i, j) => {
    const k = Math.min(i, j) * 4096 + Math.max(i, j); let g = gaps.get(k);
    if (g === undefined) { const d = Math.hypot(seeds[i][0], seeds[i][1]), w = k => ((Math.sin(k * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1; g = gap * (Math.min(i, j) === 0 && home ? 0.8 + w(k) * 0.5 : 0.55 + w(k) * 1.1) * (1 + d / reach); gaps.set(k, g); }
    return g;
  };
  const plates = [], index = new Map();
  for (let i = 0; i < seeds.length; i++) {
    const d = Math.hypot(...seeds[i]); if (d > reach) continue;
    const poly = cell(seeds, i, pitch(d) * 3 + home, (a, b) => gapOf(a, b) / 2);
    if (poly.length < 3 || area(poly) < 200) continue;
    const [x, z] = home && i === 0 ? [0, 0] : centroid(poly);
    index.set(i, plates.length); plates.push({ x, z, d, r: Math.sqrt(area(poly) / Math.PI), poly, home: !!home && i === 0, seed: i });
  }
  const chasms = [];
  for (const [k, g] of gaps) {
    const i = Math.floor(k / 4096), j = k % 4096; if (!index.has(i) || !index.has(j)) continue;
    const A = seeds[i], B = seeds[j], L = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = (B[0] - A[0]) / L, nz = (B[1] - A[1]) / L, mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
    const on = plates[index.get(i)].poly.filter(p => Math.abs((p[0] - mx) * nx + (p[1] - mz) * nz + g / 2) < 0.01);
    if (on.length < 2) continue;
    const len = Math.hypot(on[0][0] - on[1][0], on[0][1] - on[1][1]);
    chasms.push({ a: index.get(i), b: index.get(j), x: (on[0][0] + on[1][0]) / 2 + (nx * g) / 2, z: (on[0][1] + on[1][1]) / 2 + (nz * g) / 2, nx, nz, gap: g, len });
  }
  return { plates, chasms };
}

/** Rounds the corners of an outline and resamples it every `step` metres. */
export function weather(poly, step, round = 6) {
  const n = poly.length, soft = [];
  for (let i = 0; i < n; i++) {
    const p = poly[(i + n - 1) % n], c = poly[i], q = poly[(i + 1) % n];
    const l0 = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, l1 = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, r0 = Math.min(round, l0 * 0.4) / l0, r1 = Math.min(round, l1 * 0.4) / l1;
    const a = [c[0] + (p[0] - c[0]) * r0, c[1] + (p[1] - c[1]) * r0], b = [c[0] + (q[0] - c[0]) * r1, c[1] + (q[1] - c[1]) * r1];
    for (let k = 0; k <= 3; k++) { const t = k / 3, u = 1 - t; soft.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  }
  let total = 0; const acc = [0];
  for (let i = 0; i < soft.length; i++) { const a = soft[i], b = soft[(i + 1) % soft.length]; total += Math.hypot(b[0] - a[0], b[1] - a[1]); acc.push(total); }
  const m = Math.max(8, Math.round(total / step)), out = []; let s = 0;
  for (let i = 0; i < m; i++) {
    const t = (i / m) * total; while (acc[s + 1] < t) s++;
    const a = soft[s], b = soft[(s + 1) % soft.length], f = (t - acc[s]) / (acc[s + 1] - acc[s] || 1); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}
