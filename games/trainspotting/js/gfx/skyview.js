// How much of the sky each part of an outdoor set can see. Buildings and trees are laid into a height map seen from above,
// and the horizon is traced out from every cell. Streets between tall fronts, the feet of walls and the ground under trees
// then take less of the sky's light, which gives an overcast day its soft, broad shading.
import * as THREE from './three.js';

const DIRS = 12, STEPS = [1, 2, 3.2, 5, 7.5, 11, 16, 24, 34];
export const HIGH = 7; // metres above the ground at which the second layer is measured

// meshes: [{ pos, idx }]. ground(x, z). trees: [[x, z, radius, height, density]]. most: cells allowed.
// Returns { tex, box: [x0, z0, 1/w, 1/h], at(x, z) }.
export function skyView(meshes, ground, bounds, trees = [], most = 24000) {
  const pad = 28, x0 = bounds[0] - pad, z0 = bounds[1] - pad, W = bounds[2] - bounds[0] + pad * 2, D = bounds[3] - bounds[1] + pad * 2;
  const cell = Math.max(0.6, Math.sqrt(W * D / most)), nx = Math.ceil(W / cell), nz = Math.ceil(D / cell), N = nx * nz;
  const G0 = new Float32Array(N), top = new Float32Array(N), cover = new Float32Array(N), leaf = new Float32Array(N), leafTop = new Float32Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; G0[o] = top[o] = ground(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell); }
  const inv = 1 / cell;
  for (const { pos: P, idx: I } of meshes) for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, area = 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (area < 0.05) continue;
    const wx = ux - vx, wy = uy - vy, wz = uz - vz;
    const len = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz));
    const n = Math.min(160, Math.max(1, Math.ceil(len * inv * 1.2))), w = area / ((n + 1) * (n + 2) / 2) * inv * inv;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const s = i / n, r = j / n, ci = Math.floor((ax + ux * s + vx * r - x0) * inv), cj = Math.floor((az + uz * s + vz * r - z0) * inv);
      if (ci < 0 || cj < 0 || ci >= nx || cj >= nz) continue;
      const o = cj * nx + ci, y = ay + uy * s + vy * r; if (y < G0[o] + 0.35) continue;
      cover[o] += w; if (y > top[o]) top[o] = y;
    }
  }
  // posts, railings and wires hide little sky
  for (let o = 0; o < N; o++) { const k = Math.min(1, Math.max(0, (cover[o] - 0.1) / 0.5)); top[o] = G0[o] + (top[o] - G0[o]) * k; }
  for (const [x, z, r, h, k] of trees) {
    const i0 = Math.max(0, Math.floor((x - r - x0) * inv)), i1 = Math.min(nx - 1, Math.floor((x + r - x0) * inv)), j0 = Math.max(0, Math.floor((z - r - z0) * inv)), j1 = Math.min(nz - 1, Math.floor((z + r - z0) * inv));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (j + 0.5) * cell - z) / r; if (d >= 1) continue;
      const o = j * nx + i, f = k * (1 - d * d); leaf[o] = 1 - (1 - leaf[o]) * (1 - f); leafTop[o] = Math.max(leafTop[o], G0[o] + h * (1 - 0.4 * d * d));
    }
  }
  const M = DIRS * STEPS.length, OI = new Int32Array(M), OJ = new Int32Array(M), IR = new Float32Array(M);
  for (let d = 0, k = 0; d < DIRS; d++) for (const s of STEPS) {
    const a = (d + 0.5) / DIRS * Math.PI * 2, m = Math.max(s, cell * (1 + s * 0.15));
    OI[k] = Math.round(Math.cos(a) * m * inv); OJ[k] = Math.round(Math.sin(a) * m * inv); IR[k++] = 1 / (Math.hypot(OI[k - 1], OJ[k - 1]) * cell);
  }
  const lo = new Float32Array(N), hi = new Float32Array(N), known = new Uint8Array(N), leafy = trees.length > 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const o = j * nx + i; if (top[o] - G0[o] > 2.5) continue;
    known[o] = 1;
    const y0 = G0[o] + 0.3, y1 = G0[o] + HIGH; let s0 = 0, s1 = 0;
    for (let d = 0, k = 0; d < DIRS; d++) {
      let m0 = 0, m1 = 0, l0 = 0;
      for (let s = 0; s < STEPS.length; s++, k++) {
        const ii = i + OI[k], jj = j + OJ[k]; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) { k += STEPS.length - s; break; }
        const q = jj * nx + ii, ir = IR[k], t0 = (top[q] - y0) * ir;
        if (t0 > m0) { m0 = t0; const t1 = (top[q] - y1) * ir; if (t1 > m1) m1 = t1; }
        if (leafy && leaf[q] > 0.05) { const u = (leafTop[q] - y0) * ir; if (u > 0) { const v = leaf[q] * u * u / (1 + u * u); if (v > l0) l0 = v; } }
      }
      // the share of the sky above the horizon, leaning toward the low sky that walls take first
      s0 += (1 - l0) * (1 - m0 / Math.sqrt(1 + m0 * m0)); s1 += (1 - l0 * 0.6) * (1 - m1 / Math.sqrt(1 + m1 * m1));
    }
    const over = leaf[o] * 0.35;
    lo[o] = s0 / DIRS * (1 - over); hi[o] = s1 / DIRS * (1 - over * 0.4);
  }
  // cells inside buildings borrow from the open ground beside them, so that filtering does not darken walls
  let edge = [];
  for (let o = 0; o < N; o++) if (!known[o]) edge.push(o);
  for (let pass = 0; pass < 6 && edge.length; pass++) {
    const rest = [], got = [];
    for (const o of edge) {
      const i = o % nx; let a = 0, b = 0, n = 0;
      for (const q of [i > 0 ? o - 1 : -1, i < nx - 1 ? o + 1 : -1, o - nx, o + nx]) if (q >= 0 && q < N && known[q]) { a += lo[q]; b += hi[q]; n++; }
      if (n) { lo[o] = a / n; hi[o] = b / n; got.push(o); } else rest.push(o);
    }
    for (const o of got) known[o] = 1;
    edge = rest;
  }
  for (const o of edge) lo[o] = hi[o] = 0.5;
  for (const F of [lo, hi]) for (let pass = 0; pass < 2; pass++) {
    const C = F.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i; F[o] = (C[o] * 4 + C[o - 1] + C[o + 1] + C[o - nx] + C[o + nx]) / 8; }
  }
  // measured against what is usual inside the bounds, so that the frame as a whole keeps its level
  const seen = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; if (x > bounds[0] && x < bounds[2] && z > bounds[1] && z < bounds[3] && top[j * nx + i] - G0[j * nx + i] < 2.5) seen.push(lo[j * nx + i]); }
  seen.sort((a, b) => a - b); const usual = seen.length ? Math.max(0.3, seen[Math.floor(seen.length * 0.6)]) : 1;
  const data = new Uint16Array(N * 4), H = THREE.DataUtils.toHalfFloat;
  for (let o = 0; o < N; o++) { data[o * 4] = H(lo[o]); data[o * 4 + 1] = H(hi[o]); data[o * 4 + 2] = H(G0[o]); data[o * 4 + 3] = H(top[o]); }
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, box: [x0, z0, 1 / (nx * cell), 1 / (nz * cell)], lo, hi, nx, nz, usual,
    at(x, z) { const i = Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cell))), j = Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / cell))); return lo[j * nx + i]; } };
}

// Multiplier for the light at world point P. uSkyK: strength, the visibility usual here.
export const SKYVIEW = `
uniform sampler2D tSkyV; uniform vec4 uSkyB, uSkyK;
float skyShade(vec3 P){
  vec2 uv = (P.xz - uSkyB.xy) * uSkyB.zw;
  vec2 e = smoothstep(0.0, 0.05, uv) * (1.0 - smoothstep(0.95, 1.0, uv));
  vec4 s = texture2D(tSkyV, uv);
  float h = P.y - s.b;
  float v = mix(s.r, s.g, clamp(h / ${HIGH}.0, 0.0, 1.0)); v = mix(v, 1.0, clamp((h - ${HIGH}.0) / 14.0, 0.0, 1.0));
  if (P.y > s.a - 0.6 && s.a - s.b > 2.5) v = max(v, 0.95); // roofs see the whole sky
  v = mix(1.0, v, e.x * e.y);
  return mix(1.0, clamp(pow((v + 0.1) / (uSkyK.y + 0.1), 1.3), 0.4, 1.25), uSkyK.x);
}`;
