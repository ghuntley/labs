// Bakes, once per set, a top-down field of the light that bounces off the floor and of the
// occlusion where furniture, walls and trunks meet it.
import * as THREE from './three.js';
import { U } from './mats.js';
import { ALBEDO } from './albedo.js';

export function albedoOf(mat, col) {
  const a = ALBEDO[mat] || [1, 1, 1], c = col || { r: 0.5, g: 0.5, b: 0.5 };
  return [Math.min(0.9, a[0] * c.r), Math.min(0.9, a[1] * c.g), Math.min(0.9, a[2] * c.b)];
}

function blur(src, W, H, r, n = 1) {
  if (r < 1) return src;
  let a = src, b = new Float32Array(src.length); const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < H; j++) for (let c = 0; c < n; c++) {
      let s = 0; const at = i => a[(j * W + Math.min(W - 1, Math.max(0, i))) * n + c];
      for (let i = -r; i <= r; i++) s += at(i);
      for (let i = 0; i < W; i++) { b[(j * W + i) * n + c] = s * k; s += at(i + r + 1) - at(i - r); }
    }
    const o = new Float32Array(src.length);
    for (let i = 0; i < W; i++) for (let c = 0; c < n; c++) {
      let s = 0; const at = j => b[(Math.min(H - 1, Math.max(0, j)) * W + i) * n + c];
      for (let j = -r; j <= r; j++) s += at(j);
      for (let j = 0; j < H; j++) { o[(j * W + i) * n + c] = s * k; s += at(j + r + 1) - at(j - r); }
    }
    a = o;
  }
  return a;
}

// Calls f(index, signed distance) for texels within `pad` of an oriented rectangle.
function stamp(g, o, pad, f) {
  const R = Math.hypot(o.hw, o.hd) + pad, c = Math.cos(o.a || 0), s = Math.sin(o.a || 0);
  const i0 = Math.max(0, Math.floor((o.x - R - g.x0) / g.cell)), i1 = Math.min(g.W - 1, Math.ceil((o.x + R - g.x0) / g.cell));
  const j0 = Math.max(0, Math.floor((o.z - R - g.z0) / g.cell)), j1 = Math.min(g.H - 1, Math.ceil((o.z + R - g.z0) / g.cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const dx = g.x0 + (i + 0.5) * g.cell - o.x, dz = g.z0 + (j + 0.5) * g.cell - o.z;
    const qx = Math.abs(dx * c - dz * s) - o.hw, qz = Math.abs(dx * s + dz * c) - o.hd;
    const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
    if (d < pad) f(j * g.W + i, d);
  }
}

// scene: { bounds:[x0,z0,x1,z1], y, scale, floors:[{x,z,hw,hd,a,alb}], blocks:[{x,z,hw,hd,a,h,k}], lights, base, sun:[r,g,b], res }
export function bake(S) {
  const [x0, z0, x1, z1] = S.bounds, sc = S.scale || 1;
  const cell = Math.max(0.08 * sc, Math.max(x1 - x0, z1 - z0) / (S.res || 512));
  const W = Math.max(4, Math.ceil((x1 - x0) / cell)), H = Math.max(4, Math.ceil((z1 - z0) / cell)), g = { x0, z0, cell, W, H };
  const occ = new Float32Array(W * H);
  for (const o of S.blocks) {
    const reach = Math.min(1.1, 0.25 + o.h / sc * 0.35) * sc, k = o.k ?? 1;
    stamp(g, o, reach * 2, (i, d) => {
      const t = Math.max(d, 0), v = k * (0.55 * Math.exp(-t / (0.12 * sc)) + 0.45 * Math.exp(-t / (reach * 0.6)));
      occ[i] = 1 - (1 - occ[i]) * (1 - Math.min(0.95, v));
    });
  }
  const soft = blur(occ, W, H, Math.round(0.06 * sc / cell));

  // bounce at a quarter of the resolution
  const q = 4, w = Math.ceil(W / q), h = Math.ceil(H / q), G = { x0, z0, cell: cell * q, W: w, H: h };
  const alb = new Float32Array(w * h * 3), lit = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) alb.set(S.base, i * 3);
  for (const f of S.floors) stamp(G, f, 0, i => alb.set(f.alb, i * 3));
  for (const L of S.lights) {
    const R = L.r, ci = (L.x - x0) / G.cell, cj = (L.z - z0) / G.cell, rc = Math.ceil(R / G.cell), k = (L.k ?? 1) * Math.min(1, 6 / (Math.max(0, L.y - S.y) + 3));
    for (let j = Math.max(0, Math.floor(cj - rc)); j <= Math.min(h - 1, cj + rc); j++) for (let i = Math.max(0, Math.floor(ci - rc)); i <= Math.min(w - 1, ci + rc); i++) {
      const d = Math.hypot(i - ci, j - cj) * G.cell / R; if (d >= 1) continue;
      const f = (1 - d) * (1 - d) * k * 0.5, o = (j * w + i) * 3; lit[o] += L.c.r * f; lit[o + 1] += L.c.g * f; lit[o + 2] += L.c.b * f;
    }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const open = 1 - soft[Math.min(H - 1, j * q + 2) * W + Math.min(W - 1, i * q + 2)], o = (j * w + i) * 3;
    for (let c = 0; c < 3; c++) lit[o + c] = (lit[o + c] * (S.gain || 0) + S.sun[c] * open) * alb[o + c];
  }
  const spread = blur(lit, w, h, Math.max(1, Math.round(1.6 * sc / G.cell)), 3);
  let peak = 1e-4; for (const v of spread) peak = Math.max(peak, v);
  const px = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const fx = Math.min(w - 1, Math.max(0, (i + 0.5) / q - 0.5)), fz = Math.min(h - 1, Math.max(0, (j + 0.5) / q - 0.5)), a = fx | 0, b = fz | 0, a1 = Math.min(w - 1, a + 1), b1 = Math.min(h - 1, b + 1), u = fx - a, v = fz - b, o = (j * W + i) * 4;
    for (let c = 0; c < 3; c++) {
      const val = (spread[(b * w + a) * 3 + c] * (1 - u) + spread[(b * w + a1) * 3 + c] * u) * (1 - v) + (spread[(b1 * w + a) * 3 + c] * (1 - u) + spread[(b1 * w + a1) * 3 + c] * u) * v;
      px[o + c] = Math.sqrt(val / peak) * 255;
    }
    // fade out at the border
    const edge = Math.min(1, Math.min(i, j, W - 1 - i, H - 1 - j) / 4);
    px[o + 3] = 255 - Math.min(1, soft[j * W + i]) * edge * 255;
  }
  return { px, W, H, peak, rect: [x0, z0, 1 / (W * cell), 1 / (H * cell)] };
}

let tex = null; const none = U.tOcc.value;
export function applyBake(S, k = 1, ao = 1) {
  tex?.dispose(); tex = null; U.tOcc.value = none;
  if (!S) { U.uOccP.value.set(0, 0, 0, 1); return null; }
  const B = bake(S);
  tex = new THREE.DataTexture(B.px, B.W, B.H); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  U.tOcc.value = tex; U.uOcc.value.set(...B.rect); U.uOccP.value.set(B.peak * k, ao, S.y, S.scale || 1);
  return B;
}
