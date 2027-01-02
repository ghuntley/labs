// Beards grown from each body's own face, so they fit and follow the jaw.
import * as THREE from 'three';
import { rng, hashStr, clamp, lerp, smoothstep } from '../../core/util.js';

// Upper and lower edge of the growth by azimuth (0 front, 1.57 ear), relative to the mouth. Mirrored in the body shader.
export const BEARD_GLSL = `
float beardTop(float az){ return az < 0.22 ? 0.02 - az * 0.036 : mix(0.012, 0.064, smoothstep(0.22, 1.2, az) * 0.8 + clamp((az - 0.22) / 0.98, 0.0, 1.0) * 0.2); }
float beardBot(float az){ return mix(-0.085, -0.025, smoothstep(0.3, 1.3, az)); }`;
const top = az => (az < 0.22 ? 0.02 - az * 0.036 : lerp(0.012, 0.064, smoothstep(0.22, 1.2, az) * 0.8 + clamp((az - 0.22) / 0.98, 0, 1) * 0.2));
const bot = az => lerp(-0.085, -0.025, smoothstep(0.3, 1.3, az));

let TEX = null;
/** Four clumps of strands side by side: brightness in rgb, coverage in alpha. */
export function strandTex() {
  if (TEX) return TEX;
  const W = 256, H = 256, d = new Uint8Array(W * H * 4), R = rng(11), acc = new Float32Array(W * H), lum = new Float32Array(W * H);
  for (let c = 0; c < 4; c++) for (let s = 0; s < 40; s++) {
    const x0 = R.range(5, 59), len = R.range(0.45, 1), l = R.range(0.45, 1), ph = R() * 6, fr = R.range(3, 8), w = R.range(1.0, 2.0), conv = R.range(0.4, 0.85);
    for (let y = 0; y < H * len; y++) {
      const u = y / (H * len), x = lerp(x0, 32, u * u * conv) + Math.sin(u * fr + ph) * 2.5 * u, r = w * (1 - u * 0.6);
      for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) {
        if (i < 1 || i > 62) continue;
        const a = clamp(r + 0.5 - Math.abs(i - x), 0, 1) * Math.min(1, (1 - u) * 5), o = y * W + c * 64 + i;
        if (a > 0.3 || a > acc[o]) lum[o] = l;
        acc[o] = Math.max(acc[o], a);
      }
    }
  }
  for (let i = 0; i < W * H; i++) { const v = (lum[i] || 0.75) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = acc[i] * 255; }
  TEX = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); TEX.generateMipmaps = true; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.magFilter = THREE.LinearFilter; TEX.needsUpdate = true;
  return TEX;
}

/** Outer surface of the lower face on an azimuth/height grid. */
function surface(b) {
  const k = b.eye[0] / 0.032, cz = b.eye[2] - 0.09 * k, my = b.mouth[1];
  const NA = 48, NY = 40, A0 = -1.5, Y0 = -0.1, da = 3 / NA, dy = 0.2 / NY;
  const rad = new Float32Array(NA * NY), src = new Int32Array(NA * NY).fill(-1);
  const P = b.P, part = b.g.attributes.aPart.array, I = b.g.index.array;
  for (let t = 0; t < b.cut; t += 3) {
    const ia = I[t], ib = I[t + 1], ic = I[t + 2]; if (part[ia * 3] !== 1) continue;
    const cy = (P[ia * 3 + 1] - my) / k; if (cy < -0.13 || cy > 0.13) continue;
    const L = Math.max(Math.hypot(P[ia * 3] - P[ib * 3], P[ia * 3 + 1] - P[ib * 3 + 1], P[ia * 3 + 2] - P[ib * 3 + 2]), Math.hypot(P[ia * 3] - P[ic * 3], P[ia * 3 + 1] - P[ic * 3 + 1], P[ia * 3 + 2] - P[ic * 3 + 2]));
    const n = clamp(Math.ceil(L / (0.003 * k)), 1, 12);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      const x = (P[ia * 3] * w + P[ib * 3] * u + P[ic * 3] * v) / k, y = ((P[ia * 3 + 1] * w + P[ib * 3 + 1] * u + P[ic * 3 + 1] * v) - my) / k, z = ((P[ia * 3 + 2] * w + P[ib * 3 + 2] * u + P[ic * 3 + 2] * v) - cz) / k;
      const ga = Math.floor((Math.atan2(x, z) - A0) / da), gy = Math.floor((y - Y0) / dy);
      if (ga < 0 || ga >= NA || gy < 0 || gy >= NY) continue;
      const r = Math.hypot(x, z), o = gy * NA + ga;
      if (r > rad[o]) { rad[o] = r; src[o] = w > u && w > v ? ia : u > v ? ib : ic; }
    }
  }
  const at = (a, y) => {
    const fa = clamp((a - A0) / da - 0.5, 0, NA - 1.001), fy = clamp((y - Y0) / dy - 0.5, 0, NY - 1.001), i = fa | 0, j = fy | 0, u = fa - i, v = fy - j;
    let s = 0, w = 0, best = -1, bw = -1;
    for (const [di, dj, q] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
      const o = (j + dj) * NA + i + di; if (!rad[o]) continue; s += rad[o] * q; w += q; if (q > bw) { bw = q; best = src[o]; }
    }
    return [w > 0.2 ? s / w : 0, best];
  };
  return { at, k, cz, my };
}

/** len: how far the beard hangs below the chin, in metres. */
export function beardGeometry(b, len) {
  const key = 'beard' + len; if (b.gear[key]) return b.gear[key];
  const { at, k, cz, my } = surface(b), R = rng(hashStr(b.name));
  const J0 = b.g.attributes.skinIndex.array, W0 = b.g.attributes.skinWeight.array, part = b.g.attributes.aPart.array;
  const P = [], N = [], UV = [], C = [], J = [], W = [], F = [], I = [];
  // the chest, so long beards lie over it
  const T = b.fit.t, chest = y => {
    const wy = my + y * k; let i = 0; while (i < T.length - 10 && T[i + 5] < wy) i += 5;
    if (wy > T[T.length - 5]) return -1;
    const f = clamp((wy - T[i]) / (T[i + 5] - T[i]), 0, 1); return (lerp(T[i + 2] + T[i + 4], T[i + 7] + T[i + 9], f) - cz) / k;
  };
  const card = (pts, src, width, shade, tilt, a) => {
    const base = P.length / 3, col = R.int(4), n = pts.length;
    const nx = Math.sin(a), nz = Math.cos(a);
    let tx = Math.cos(a), tz = -Math.sin(a);
    tx = tx * Math.cos(tilt) + nx * Math.sin(tilt); tz = tz * Math.cos(tilt) + nz * Math.sin(tilt);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let dx = q[0] - o[0], dy = q[1] - o[1], dz = q[2] - o[2]; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      // side vector across the strand
      let sx = tx, sy = 0, sz = tz; const dt = sx * dx + sy * dy + sz * dz; sx -= dx * dt; sy -= dy * dt; sz -= dz * dt;
      let sl = Math.hypot(sx, sy, sz); if (sl < 0.2) { sx = 0; sy = 1; sz = 0; const d2 = dy; sx -= dx * d2; sy -= dy * d2; sz -= dz * d2; sl = Math.hypot(sx, sy, sz) || 1; }
      const w = width * 0.5 * (i === 0 ? 0.6 : 1 - u * 0.35) / sl, c = shade * lerp(0.55, 1.1, Math.min(1, u * 1.6));
      const hang = clamp((-p[1] - 0.1) / 0.15, 0, 0.75);
      for (const s of [-1, 1]) {
        P.push((p[0] + sx * w * s) * k, my + (p[1] + sy * w * s) * k, cz + (p[2] + sz * w * s) * k);
        const l = Math.hypot(nx, 0.25, nz); N.push(nx / l, 0.25 / l, nz / l);
        UV.push((col + 0.5 + s * 0.48) / 4, 0.01 + u * 0.98); C.push(c, c, c);
        if (hang > 0) { const w0 = W0[src * 4], w1 = W0[src * 4 + 1], w2 = W0[src * 4 + 2], f = (1 - hang) / (w0 + w1 + w2 || 1); J.push(J0[src * 4], J0[src * 4 + 1], J0[src * 4 + 2], 3); W.push(w0 * f, w1 * f, w2 * f, hang); }
        else for (let m = 0; m < 4; m++) { J.push(J0[src * 4 + m]); W.push(W0[src * 4 + m]); }
        F.push(part[src * 3 + 2]);
      }
      if (i) { const v = base + i * 2; I.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    }
  };
  const pos = (a, y, r) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const count = Math.round(300 + len * 900);
  for (let i = 0; i < count; i++) {
    const a = R.range(-1.22, 1.22), az = Math.abs(a), t = top(az) - 0.004, lo = Math.max(bot(az) + 0.012, -0.062 + az * 0.03);
    const y = lerp(lo, t, Math.sqrt(R()) * 0.5 + R() * 0.5);
    const [r, src] = at(a, y); if (!r || src < 0) continue;
    const x = Math.sin(a) * r;
    if (Math.hypot(x / 0.03, (y + 0.002) / 0.013) < 1 || (az < 0.27 && y > -0.012)) continue;
    const depth = clamp((t - y) / 0.03, 0, 1), mid = Math.max(0, 1 - (az / 1.25) ** 1.6);
    const L = (0.01 + 0.01 * depth + len * (0.08 + 0.92 * mid) * (0.5 + 0.5 * depth)) * R.range(0.7, 1.2);
    const out = (0.003 + 0.006 * depth + len * 0.06 * mid) * R.range(0.5, 1.3), wob = R.range(-0.004, 0.004) * (1 + len * 8), ph = R() * 6;
    const seg = L > 0.08 ? 7 : 4, pts = [pos(a, y + 0.003, r - 0.002)];
    let rr = r;
    for (let s = 1; s <= seg; s++) {
      const u = s / seg, yy = y - L * u, [rs] = yy > -0.095 ? at(a, yy) : [0];
      rr = Math.max(rr, rs);
      const p = pos(a, yy, rr + out * Math.sin(Math.min(1, u * 2.2) * 1.5708));
      const pull = u * u * Math.min(0.7, len * 5);
      p[0] = p[0] * (1 - pull) + wob * Math.sin(u * 5 + ph) * u;
      p[2] += L * 0.12 * u;
      const ch = chest(yy); if (ch > 0) p[2] = Math.max(p[2], ch * Math.sqrt(Math.max(0.2, 1 - (p[0] / 0.2) ** 2)) + 0.03 + out);
      pts.push(p);
    }
    card(pts, src, R.range(0.008, 0.013) * (1 + len * 3), R.range(0.7, 1.2), R.range(-0.7, 0.7), a);
  }
  // moustache
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1, az = R.range(0.005, 0.21), y = R.range(0.012, 0.019) - az * 0.03;
    const [r, src] = at(s * az, y); if (!r || src < 0) continue;
    const L = R.range(0.007, 0.011) + az * az * 0.4 + len * 0.15 * smoothstep(0.12, 0.21, az), sweep = R.range(0.05, 0.09), pts = [pos(s * az, y + 0.002, r - 0.001)];
    let rr = r;
    for (let q = 1; q <= 4; q++) {
      const u = q / 4, aa = s * (az + sweep * u), yy = y - L * u, [rs] = at(aa, Math.max(yy, -0.02));
      rr = Math.max(rr * 0.995, rs); pts.push(pos(aa, yy, rr + 0.0035 * Math.sin(Math.min(1, u * 2) * 1.5708)));
    }
    card(pts, src, R.range(0.006, 0.009), R.range(0.8, 1.1), R.range(-0.4, 0.4), s * az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(F, 1));
  g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, my, cz), 0.6);
  return b.gear[key] = g;
}
