// Reusable scenery: ground that runs to the horizon, rooms, skylines, planets, waterfalls.
import * as THREE from 'three';
import { fbm2, noise2, noiseTex, archPts, waterMat } from './kit.js';
import { atmos, patch, look } from './atmos.js';
import { model } from './models.js';
import { painted } from './paint.js';
import { rng, TAU, clamp } from '../util.js';

export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
/** How far behind the stage a point lies, seen from the usual camera at +x,+z. */
export const depthOf = (x, z, yaw = PI / 4) => -(x * Math.sin(yaw) + z * Math.cos(yaw));
/** World position from (right, back) offsets in the usual view. */
export const view = (right, back, yaw = PI / 4, cx = 0, cz = 0) => [cx + right * Math.cos(yaw) - back * Math.sin(yaw), cz - right * Math.sin(yaw) - back * Math.cos(yaw)];

function mesh(P, C, I) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const grid = (rows, seg, I, wrap = true) => { const n = wrap ? seg : seg - 1; for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); } return I; };

/**
 * Open ground. The middle stays flat for the cast; beyond R it rolls away into hills and haze.
 * o: { flat, amp, seed, shape(x,z,y), col(x,z,y), far, hills, back (extra rise behind), island }
 */
export function land(k, key, R, o = {}) {
  const flat = o.flat ?? R * 0.45, amp = o.amp ?? 1.5, seed = o.seed || 0, far = o.island ? R : o.far || 150, rise = o.hills ?? 10, yaw = o.yaw ?? PI / 4;
  const edge = o.island ? a => R * (0.9 + 0.12 * noise2(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + 3)) : () => far;
  const h = (x, z) => {
    const d = Math.hypot(x, z); let y = (fbm2(x * 0.08 + seed, z * 0.08) - 0.5) * 2 * amp * sm(flat, flat + 6, d);
    if (!o.island && d > R * 0.8) {
      const out = sm(R * 0.8, far * 0.7, d), behind = 0.35 + 0.65 * sm(-0.3, 0.8, depthOf(x, z, yaw) / d);
      y += out * rise * behind * (0.3 + 1.4 * fbm2(x * 0.025 + seed * 3, z * 0.025 + 5));
    }
    if (o.shape) y = o.shape(x, z, y);
    return y;
  };
  const inner = o.rings || (k.detail ? 30 : 20), outer = o.island ? 0 : 16, seg = k.detail ? 96 : 64, P = [], C = [];
  const tint = o.col || (() => [1, 1, 1]);
  for (let i = 0; i <= inner + outer; i++) for (let j = 0; j < seg; j++) {
    const a = j / seg * TAU, r = i <= inner ? (o.island ? edge(a) : R) * (i / inner) : R + (far - R) * ((i - inner) / outer) ** 1.8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z);
    P.push(x, y, z); const c = tint(x, z, y), v = 0.86 + 0.28 * fbm2(x * 0.2, z * 0.2), hue = (fbm2(x * 0.07 + 9, z * 0.07) - 0.5) * (o.vary ?? 0.25);
    C.push(c[0] * v * (1 + hue), c[1] * v, c[2] * v * (1 - hue));
  }
  k.add(key, mesh(P, C, grid(inner + outer, seg, [])), { ao: false, planar: true, cast: false, shape: { kind: 'ground' } });
  if (o.island) {
    const depth = o.depth ?? R * 0.6, S = [], SC = [], L = 7;
    for (let l = 0; l <= L; l++) for (let j = 0; j < seg; j++) {
      const a = j / seg * TAU, t = l / L, r0 = edge(a), n = noise2(j * 0.7 + l * 3.1, seed + l);
      const r = l === 0 ? r0 : r0 * (1 - t ** 1.3 * 0.92) * (0.9 + 0.2 * n), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y0 = h(Math.cos(a) * r0, Math.sin(a) * r0);
      S.push(x, l === 0 ? y0 : Math.min(y0, 0) - 0.6 - t * depth + (n - 0.5) * 1.5 * t, z); const v = 1 - t * 0.6; SC.push(v, v, v);
    }
    k.add(o.under || 'rock:#8a8078', mesh(S, SC, grid(L, seg, [])), { ao: false, shape: { kind: 'shell', smooth: 2, iso: true, test: () => false } });
  }
  k.height = h; k.land = h; k.landKey = key; k.edge = edge; k.landR = R;
  return h;
}

/** Scatter models over the land. */
export function spread(k, names, n, o = {}) {
  const r = rng(o.seed || n * 7 + names.length), h = k.height || (() => 0);
  let placed = 0; if (!k.detail) n = Math.ceil(n * 0.5);
  for (let i = 0; i < n * 5 && placed < n; i++) {
    const a = r() * TAU, d = (o.r0 ?? 6) + Math.sqrt(r()) * ((o.r1 ?? 16) - (o.r0 ?? 6)), x = Math.cos(a) * d + (o.x || 0), z = Math.sin(a) * d + (o.z || 0);
    if (k.edge && Math.hypot(x, z) > k.edge(Math.atan2(z, x)) - 0.8) continue;
    if (o.back && x + z > (o.back === true ? 2 : o.back)) continue; // keep the near side clear
    if (o.clump && fbm2(x * 0.15 + 3, z * 0.15) < o.clump) continue;
    const y = h(x, z); if (o.ok && !o.ok(x, z, y)) continue;
    k.many(r.pick([].concat(names)), x, y - (o.sink ?? 0.05), z, r() * TAU, r.r(o.s0 ?? 0.8, o.s1 ?? 1.25), o.mat); placed++;
  }
}
/** Woodland filling the distance behind the stage. */
export function woods(k, names, n, o = {}) {
  const R = k.landR || 18, yaw = o.yaw ?? PI / 4;
  spread(k, names, n, { r0: o.r0 ?? R * 0.8, r1: o.r1 ?? R + 45, s0: o.s0 ?? 1, s1: o.s1 ?? 1.8, seed: o.seed || 77, sink: 0.3, mat: { shadow: false, ...(o.mat || {}) }, ok: (x, z, y) => depthOf(x, z, yaw) > (o.min ?? -4) && (!o.ok || o.ok(x, z, y)) });
}
/** Low growth that gives the ground texture. */
export function meadow(k, names, n, o = {}) { spread(k, names, n, { r0: 2.5, r1: 22, s0: 0.5, s1: 1.1, clump: 0.42, seed: 31, mat: { shadow: false }, ...o }); }

/** A weathered outcrop or mesa with strata. */
export function crag(k, key, x, y, z, r, h, o = {}) {
  const seg = o.seg || 28, L = o.rows || 14, P = [], C = [], I = [], seed = o.seed ?? x * 0.37 + z * 0.11, top = o.top ?? 0.55, sx = o.sx || 1, sz = o.sz || 1;
  for (let l = 0; l <= L; l++) for (let j = 0; j < seg; j++) {
    const a = j / seg * TAU, t = l / L, ca = Math.cos(a), sa = Math.sin(a);
    const n = fbm2(ca * 1.3 + seed, sa * 1.3 + t * 1.5), fine = noise2(ca * 5 + seed, sa * 5 + t * 6);
    const ledge = Math.floor(t * 5 + n) / 5, prof = 1 + (top - 1) * (t * 0.6 + ledge * 0.4) + 0.35 * (1 - sm(0, 0.25, t));
    const rr = r * prof * (0.7 + 0.6 * n) * (0.94 + 0.12 * fine) * (l === L ? 0.85 : 1);
    P.push(x + ca * rr * sx, y - 0.5 + t * (h + 0.5) + (l === L ? (n - 0.5) * r * 0.3 : 0), z + sa * rr * sz);
    const v = (0.7 + 0.3 * sm(0, 0.4, t)) * (0.85 + 0.3 * noise2(t * 9, seed)); C.push(v, v * 0.98, v * 0.96);
  }
  for (let l = 0; l < L; l++) for (let j = 0; j < seg; j++) { const a = l * seg + j, b = l * seg + (j + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
  const c = P.length / 3; P.push(x, y + h + r * 0.08, z); C.push(1.05, 1.05, 1.05);
  for (let j = 0; j < seg; j++) I.push(L * seg + j, c, L * seg + (j + 1) % seg);
  const g = mesh(P, C, I), uv = [];
  for (let i = 0; i < P.length / 3; i++) uv.push((i % seg) / seg * Math.max(1, Math.round(r * 1.3)), P[i * 3 + 1] / 5);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (k.detail && (k.q?.clutter ?? 1) > 0 && r < 8 && k.near(x, y, z, r)) {
    // fallen blocks about the foot and knobs along the brow break up the outline
    const R = rng(Math.abs(seed * 1000) | 0);
    for (let i = 0; i < 7; i++) {
      const a = R() * TAU, s = r * R.r(0.1, 0.22), brow = i > 5, d = brow ? r * top * 0.8 : r * R.r(1.15, 1.6);
      const b = new THREE.SphereGeometry(s, 9, 7), B = b.attributes.position;
      for (let v = 0; v < B.count; v++) { const f = 0.8 + 0.4 * noise2(B.getX(v) / s * 1.7 + i * 3, B.getZ(v) / s * 1.7 + B.getY(v) / s); B.setXYZ(v, B.getX(v) * f, B.getY(v) * f * 0.75, B.getZ(v) * f); }
      b.computeVertexNormals();
      k.add(key, b, { x: x + Math.cos(a) * d * sx, y: brow ? y + h - s * 0.3 : y + s * 0.1, z: z + Math.sin(a) * d * sz, ry: a, ao: false, loose: true, col: [0.85, 0.83, 0.8] });
    }
  }
  k.add(key, g, { ao: false, uv: 'keep', shape: { kind: 'shell', smooth: 2, iso: true, gain: 1.3, max: r * 0.12, test: (px, py, pz) => Math.hypot((px - x) / sx, (pz - z) / sz) < r * 0.8 } });
}

/** A long rock face along local x, facing +z. */
export function cliff(k, key, x, z, w, h, ry, seed, top, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 1.5), Math.ceil(h / 1.5)), P = g.attributes.position, y0 = top ?? h / 2 - 12, C = new Float32Array(P.count * 3), rough = o.rough ?? 1;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i), v = P.getY(i), n = fbm2(u * 0.1 + seed * 9, v * 0.07), strata = Math.sin(v * 0.9 + n * 6) * 0.25;
    P.setZ(i, ((n - 0.5) * 8 + (fbm2(u * 0.45, v * 0.45 + seed) - 0.5) * 2 + strata) * rough - 1.5);
    const s = 0.75 + 0.4 * noise2(v * 0.6 + n * 3, seed); C.set([s, s, s], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); k.add(key, g, { x, y: y0 - h / 2, z, ry, ao: false, uvs: 2, shape: { kind: 'sheet' } });
}

/**
 * A room seen from its open corner. Floor and far walls carry on past the frame,
 * so the place never looks like a box adrift in the dark.
 */
export function room(k, w, d, o = {}) {
  const H = o.h || 5, fl = o.floor || 'parquet', wl = o.wall || 'plaster', t = 0.4, ext = o.ext ?? 30, trim = o.trim || '#3a2a20:satin';
  k.box(fl, ext / 2, -0.5, ext / 2, w + ext, 0.5, d + ext, { ao: false });
  const holes = (len, n) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * (len / n), w: o.winW || 1.6, h: o.winH || 2.6, y: o.winY ?? 1.1, arch: o.arch }));
  const sides = [[0, -d / 2 - t / 2, w, 0, o.winN ?? 2, 1], [-w / 2 - t / 2, 0, d, PI / 2, o.winW_ ?? o.winN ?? 2, -1]];
  k.windows = [];
  for (const [x, z, len, ry, n, dir] of sides) {
    if (o.open && ((ry === 0 && o.open.includes('n')) || (ry && o.open.includes('w')))) continue;
    const hs = typeof n === 'number' ? holes(len - 1, n) : n;
    k.at(x, 0, z, ry, () => {
      k.wall(wl, 0, 0, len, H, t, 0, hs);
      k.box(wl, dir * (len / 2 + ext / 2), 0, 0, ext, H, t); k.box(wl, -dir * (len / 2 + t / 2), 0, 0, t, H, t);
      const mid = dir * ext / 2, L = len + ext;
      k.box(trim, mid, H - 0.3, t / 2 + 0.08, L, 0.3, 0.2, { ao: false }); k.box(trim, mid, H - 0.42, t / 2 + 0.04, L, 0.12, 0.1, { ao: false });
      k.box(trim, mid, 0, t / 2 + 0.03, L, 0.22, 0.08);
      if (k.detail && (k.q?.clutter ?? 1) > 0) {
        // mouldings in steps, and a run of dentils under the cornice
        k.bit(trim, mid, H - 0.5, t / 2 + 0.02, L, 0.08, 0.05); k.bit(trim, mid, 0.22, t / 2 + 0.02, L, 0.04, 0.05); k.bit(trim, mid, 0, t / 2 + 0.075, L, 0.06, 0.02);
        const gapD = H > 7 ? 0.5 : 0.32, u0 = Math.min(-len / 2, dir * (len / 2 + 12)), u1 = Math.max(len / 2, dir * (len / 2 + 12));
        for (let u = u0; u < u1; u += gapD) k.bit(trim, u, H - 0.42, t / 2 + 0.12, gapD * 0.5, 0.12, 0.08);
        if (o.wainscot && !/panel/.test(o.wainscot)) { // raised panels along the dado
          const wh = o.wainH || 1.0;
          for (let u = u0 + 0.6; u < u1 - 0.5; u += 1.2) {
            if (hs.some(q => Math.abs(q.x - u) < q.w / 2 + 0.6 && q.y < wh + 0.1)) continue;
            const z = t / 2 + 0.055, y0 = 0.36, ph = wh - 0.5;
            k.bit(o.wainscot, u, y0, z, 0.95, 0.05, 0.03); k.bit(o.wainscot, u, y0 + ph - 0.05, z, 0.95, 0.05, 0.03);
            for (const s of [-1, 1]) k.bit(o.wainscot, u + s * 0.45, y0, z, 0.05, ph, 0.03);
          }
        }
      }
      if (o.wainscot) { k.box(o.wainscot, mid, 0, t / 2 + 0.02, L, o.wainH || 1.0, 0.05); k.box(trim, mid, o.wainH || 1.0, t / 2 + 0.04, L, 0.07, 0.1); }
      for (const q of hs) {
        const pts = archPts(q.x, q.y, q.w, q.h, q.arch);
        if (o.glass !== false) k.wallShape(o.glass || 'glow:#c8d8e8:0.9', pts, 0, 0, -0.08, 0.03);
        if (o.mullion !== false && q.y > 0.1) {
          const f = o.frame || trim, bars = q.w > 1.8 ? 2 : 1, spring = q.arch ? q.h - (q.arch === 'point' ? q.w * 0.8 : q.w / 2) : q.h;
          for (let i = 1; i <= bars; i++) k.box(f, q.x - q.w / 2 + q.w * i / (bars + 1), q.y, -0.03, 0.06, q.h - (q.arch ? 0.1 : 0), 0.08);
          const rows = Math.max(1, Math.round(spring / 1.1)); for (let i = 1; i <= rows; i++) if (i < rows || q.arch) k.box(f, q.x, q.y + spring * i / rows - 0.03, -0.03, q.w, 0.06, 0.08);
          k.box(f, q.x, q.y - 0.1, 0.12, q.w + 0.4, 0.1, t + 0.25);
          for (const s of [-1, 1]) k.box(f, q.x + s * (q.w / 2 + 0.06), q.y, t / 2 + 0.02, 0.12, spring, 0.08);
          if (!q.arch) k.box(f, q.x, q.y + q.h, t / 2 + 0.02, q.w + 0.24, 0.12, 0.08);
        }
        if (o.drape && q.y > 0.1) for (const s of [-1, 1]) drape(k, o.drape, q.x + s * (q.w / 2 + 0.25), 0.05, t / 2 + 0.15, 0.7, q.y + q.h + 0.3);
        if (o.drape && q.y > 0.1) k.box(trim, q.x, q.y + q.h + 0.35, t / 2 + 0.15, q.w + 1.6, 0.06, 0.06);
        k.windows.push({ x: ry ? x : q.x, z: ry ? -q.x : z, y: q.y + q.h * 0.7, w: q.w, ry });
      }
      if (o.pilaster) for (let u = len / 2 + 2; u < len / 2 + ext; u += 5) k.box(o.pilaster, dir * u, 0, t / 2 + 0.15, 0.7, H, 0.3);
    });
  }
  if (o.ceil !== false) k.floor(o.ceil || '#2a2420', ext / 2, ext / 2, w + ext, d + ext, H, { rx: PI, cast: false });
  k.height = () => 0; k.room = { w, d, h: H };
}
/** Hanging cloth with folds. */
export function drape(k, key, x, y, z, w, h, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, 16, 4), P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w + 0.5, v = P.getY(i) / h + 0.5, f = Math.sin(u * (o.folds || 5) * TAU); P.setZ(i, f * (o.amp || 0.07)); P.setX(i, P.getX(i) * (o.tie ? 0.6 + 0.4 * Math.abs(v - 0.35) * 1.5 : 1)); const s = 0.7 + 0.3 * f; C.set([s, s, s], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
  return k.add(key.includes(':2') || !key.startsWith('#') ? key : key + ':2', g, { x, y: y + h / 2, z, ry: o.ry || 0, ao: false, shape: { kind: 'sheet' } });
}
/** A framed picture on a wall. */
export function picture(k, name, x, y, z, w, h, ry = 0, frame = '#8a6a3a:gold') {
  k.at(x, y, z, ry, () => { k.box(frame, 0, -0.08, 0, w + 0.16, h + 0.16, 0.06); k.pic(name, 0, 0, 0.04, w, h); });
}
/** A woven hanging. */
export function hanging(k, name, x, y, z, w, h, ry = 0, tint = '#ffffff') {
  k.at(x, y, z, ry, () => {
    const g = new THREE.PlaneGeometry(w, h, 16, 2).translate(0, h / 2, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 4) * 0.025);
    g.computeVertexNormals(); k.add(`pic:${name}:${tint}`, g, { z: 0.08, ao: false, shape: { kind: 'sheet' } });
    k.beam('#3a2a20:satin', [-w / 2 - 0.15, h + 0.03, 0.08], [w / 2 + 0.15, h + 0.03, 0.08], 0.04);
  });
}
/** A long carpet, running along z. */
export function runner(k, x, z, w, len, ry = 0, y = 0.015, tint = '#ffffff') {
  const g = new THREE.PlaneGeometry(w, len).rotateX(-PI / 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / (w * 4));
  (k.mats ||= []).push({ x, z, w, d: len, y, ry });
  k.add('pic:runner:' + tint, g, { x, y, z, ry, ao: false, shape: { kind: 'sheet' } });
}
/** Tiled painted floor. */
export function tiled(k, name, x, z, w, d, rep = 4, y = 0.01, tint = '#ffffff', round = false) {
  const g = (round ? new THREE.CircleGeometry(w, 64) : new THREE.PlaneGeometry(w, d)).rotateX(-PI / 2), uv = g.attributes.uv, P = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) / rep, P.getZ(i) / rep);
  k.add(`pic:${name}:${tint}`, g, { x, y, z, ao: false, shape: round ? { kind: 'flat', test: (px, _, pz) => px * px + pz * pz <= w * w } : { kind: 'flat' } });
}

/** Round platform. */
export function dais(k, key, r, o = {}) {
  k.cyl(key, 0, -0.6, 0, r, 0.6, { seg: 64 });
  k.cyl(o.under || '#2a2a30:satin', 0, -0.6 - (o.depth || 3), 0, o.r0 ?? r * 0.35, o.depth || 3, { r1: r * 0.98, seg: 48 });
  if (o.rim) k.torus(o.rim, 0, 0, 0, r, 0.06, { seg: 96 });
  k.height = () => 0;
}

/** Smooth curved wall around the far side of a round room. */
export function arcWall(k, key, r, h, o = {}) {
  const a0 = o.a0 ?? PI * 0.75, a1 = o.a1 ?? PI * 1.75, n = o.n || Math.ceil((a1 - a0) * r / 1.5), y0 = o.y || 0;
  const band = (kk, y, hh, rr, from = a0, to = a1, th = 0.4) => {
    // CylinderGeometry angles run from +z toward +x
    const seg = Math.max(2, Math.ceil((to - from) * rr / 0.8)), g = new THREE.CylinderGeometry(rr, rr, hh, seg, 1, true, PI / 2 - to, to - from);
    const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
    const N = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < N.count; i++) { N.setXYZ(i, -N.getX(i), 0, -N.getZ(i)); uv.setXY(i, uv.getX(i) * (to - from) * rr / 3.5, (uv.getY(i) * hh + y) / 3.5); }
    k.add(kk, g, { y: y + hh / 2, uv: 'keep', shape: { kind: 'arc', seam: true, r: rr, a0: from, a1: to, test: (px, _, pz) => { const d = Math.hypot(px, pz); if (d < rr - 0.02 || d > rr + 0.4) return false; let a = Math.atan2(pz, px); while (a < from) a += TAU; return a <= to; } } });
    if (th) k.add(kk, new THREE.RingGeometry(rr, rr + th, seg, 1, -to, to - from).rotateX(-PI / 2), { y: y + hh, ao: false, shape: { kind: 'flat', test: (px, _, pz) => { const d = Math.hypot(px, pz); return d >= rr && d <= rr + th; } } });
  };
  if (o.win) {
    const wy = y0 + (o.winY ?? h * 0.25), wh = o.winH ?? h * 0.5, bays = o.bays || Math.max(1, Math.round(n / 2)), step = (a1 - a0) / bays, gap = step * (o.gap ?? 0.6);
    band(key, y0, wy - y0, r); band(key, wy + wh, y0 + h - wy - wh, r);
    for (let i = 0; i <= bays; i++) { const c = a0 + i * step; band(key, wy, wh, r, Math.max(a0, c - (step - gap) / 2), Math.min(a1, c + (step - gap) / 2), 0); }
    if (o.glass !== false) band(o.glass || 'glow:#c8d8e8:0.8', wy, wh, r + 0.15, a0, a1, 0);
    if (o.sill) { band(o.sill, wy - 0.08, 0.08, r - 0.08, a0, a1, 0.3); band(o.sill, wy + wh, 0.08, r - 0.08, a0, a1, 0); }
  } else band(key, y0, h, r);
  if (o.trim) band(o.trim, y0 + h - 0.25, 0.25, r - 0.06, a0, a1, 0.1);
  if (o.skirt) band(o.skirt, y0, 0.25, r - 0.05, a0, a1, 0.1);
  return band;
}
/** The inside of a dome over a round room. */
export function vault(k, key, r, y, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, g = new THREE.SphereGeometry(r, 48, 14, PI - a1, a1 - a0, 0, PI / 2);
  const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  const N = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < N.count; i++) { N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); uv.setXY(i, uv.getX(i) * (a1 - a0) * r / 4, uv.getY(i) * r / 3); }
  k.add(key, g, { y, sy: o.sy || 1, uv: 'keep', ao: false, cast: false, shape: { kind: 'sheet', seam: true } });
}
/** A curved rib in the plane of angle a, from the floor up and over. */
export function rib(k, key, a, r, h, o = {}) {
  const pts = [], y0 = o.y || 0, span = o.span ?? PI / 2, sy = o.sy || 1, n = o.n || 10;
  for (let i = 0; i <= n; i++) { const t = i / n * span, rr = Math.cos(t) * r; pts.push(new THREE.Vector3(Math.cos(a) * rr, y0 + h + Math.sin(t) * r * sy, Math.sin(a) * rr)); }
  if (h > 0) pts.unshift(new THREE.Vector3(Math.cos(a) * r, y0, Math.sin(a) * r));
  k.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, o.w || 0.2, k.detail ? 10 : 6), { ao: false, cast: !!o.cast, shape: { kind: 'shell', max: (o.w || 0.2) * 0.25, test: () => false } });
}

export function skyline(k, names, n, o = {}) {
  const r = rng(o.seed || 5);
  for (let i = 0; i < n; i++) {
    const a = (o.a0 ?? PI * 0.75) + (o.span ?? PI) * (i + r()) / n, d = r.r(o.d0 ?? 24, o.d1 ?? 40);
    k.many(r.pick(names), Math.cos(a) * d, (o.y ?? -12) + r.r(-(o.jit ?? 0), o.jit ?? 0), Math.sin(a) * d, r() * TAU, r.r(o.s0 ?? 0.8, o.s1 ?? 1.6), { shadow: false });
  }
}

/** A whole city receding into the haze: blocks with lit windows on a street grid. */
export function city(k, o = {}) {
  const r = rng(o.seed || 11), y = o.y ?? -30, step = o.step || 16, R = o.r || 150, yaw = o.yaw ?? PI / 4, wall = o.wall || '#4a403c', P = [], U = [], C = [], I = [];
  const quad = (a, b, c, d, u0, v0, du, dv, s) => { const i = P.length / 3; P.push(...a, ...b, ...c, ...d); U.push(u0, v0, u0 + du, v0, u0 + du, v0 + dv, u0, v0 + dv); for (let j = 0; j < 4; j++) C.push(s, s, s); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
    const x = gx + r.r(-2, 2), z = gz + r.r(-2, 2), d = Math.hypot(x, z);
    if (d < (o.r0 ?? 20) || d > R || depthOf(x, z, yaw) < (o.min ?? -30) || (o.ok && !o.ok(x, z))) continue;
    if (o.models && r() < (o.share ?? 0.15)) { k.many(r.pick(o.models), x, y, z, r() * TAU, r.r(o.s0 ?? 1.2, o.s1 ?? 2), { shadow: false }); continue; }
    const w = r.r(step * 0.4, step * 0.75), dd = r.r(step * 0.4, step * 0.75), h = r.r(o.h0 ?? 10, o.h1 ?? 34) * (r() < 0.1 ? 1.6 : 1), v = r.r(0.7, 1.2);
    k.box(wall, x, y, z, w, h, dd, { ao: false, cast: false, col: [v, v, v], loose: true, bev: 0 });
    k.box(wall, x, y + h, z, w * 0.5, 2, dd * 0.5, { ao: false, cast: false, col: [v * 0.8, v * 0.8, v * 0.8], loose: true, bev: 0 });
    const X0 = x - w / 2 - 0.05, X1 = x + w / 2 + 0.05, Z0 = z - dd / 2 - 0.05, Z1 = z + dd / 2 + 0.05, Y0 = y, Y1 = y + h - 1, S = 24, u = r.i(8) / 8, q = r.i(8) / 8, s = r.r(0.5, 1.2);
    quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], u, q, w / S, h / S, s); quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], u, q, w / S, h / S, s);
    quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], q, u, dd / S, h / S, s); quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], q, u, dd / S, h / S, s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, patch(new THREE.MeshBasicMaterial({ map: painted('facade'), color: new THREE.Color(o.light || '#ffd0a0').multiplyScalar(o.glow ?? 1.2), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 'addfog', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n{ vec4 fg = atmosFog(vFogW); gl_FragColor.rgb *= 1.0 - fg.a; }\n#endif');
  }));
  own(k, m); m.renderOrder = 2;
  if (o.ground !== false) k.disc(o.ground || '#1c1816', 0, 0, R + 40, y, { ao: false, cast: false });
  return m;
}
function own(k, m) { m.userData.ownGeo = m.userData.ownMat = true; k?.root.add(m); return m; }

export function stringLights(k, a, b, n = 8, cols = ['#ffb060', '#ff7050', '#ffd890']) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.8;
    pts.push(new THREE.Vector3(x, y, z));
    if (i && i < n) k.many('paperlamp', x, y - 0.16, z, 0, 0.6, { tint: cols[i % cols.length], shadow: false });
  }
  k.add('#151515', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.012, 3), { ao: false, cast: false });
}

export function pool(k, x, z, w, d, o = {}) {
  const rim = o.rim || 'marble';
  k.box(o.bed || 'tiles:#3a7a8a', x, -1.2, z, w, 0.2, d);
  for (const s of [-1, 1]) { k.box(rim, x, -1.2, z + s * d / 2, w + 0.6, 1.35, 0.3); k.box(rim, x + s * w / 2, -1.2, z, 0.3, 1.35, d); }
  k.floor('water:' + (o.col || '#1a6a80'), x, z, w, d, -0.05);
}

export function sea(k, y, col = '#14485c', size = 400) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(Math.max(size, 400) / 2, 48).rotateX(-Math.PI / 2), waterMat(col, { opacity: 0.94 }));
  m.position.y = y; m.receiveShadow = true; m.userData.ownGeo = m.userData.ownMat = true; k.root.add(m); (k.waters ||= []).push({ x: 0, z: 0, y, r: 1e4 }); return m;
}

const NOISE3 = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }`;

/** A procedural planet. kind: 'earth' | 'fire' | 'gas' */
export function planet(r, kind = 'earth', sun = new THREE.Vector3(-1, 0.4, 0.6)) {
  const g = new THREE.Group();
  const K = { earth: 0, fire: 1, gas: 2 }[kind];
  const uSun = { value: sun.clone().normalize() };
  // A physically based globe: glossy seas, rough land and cloud, lit by a sun of its own through the standard BRDF.
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.9, fog: false }), 'planet' + r, sh => {
    Object.assign(sh.uniforms, { uSun, uK: { value: K } });
    sh.vertexShader = 'varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    sh.fragmentShader = `uniform vec3 uSun; uniform float uTime, uK; varying vec3 vP; ${NOISE3}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec3 p = normalize(vP); vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  float L = dot(normalize(vNormal), sunV); float lit = smoothstep(-0.15, 0.5, L);
  vec3 c, e = vec3(0.0), atm = vec3(0.3, 0.55, 1.0); float pr = 0.9, ph = 0.0;
  if (uK < 0.5) { vec3 q = p + 0.25 * vec3(fbm3(p * 3.0 + 4.0), fbm3(p * 3.0 + 9.0), 0.0); float h = fbm3(q * 2.4) + (fbm3(p * 14.0) - 0.5) * 0.12; float land = smoothstep(0.52, 0.535, h);
    float dry = smoothstep(0.4, 0.62, fbm3(p * 5.0 + 2.0) + (0.35 - abs(abs(p.y) - 0.35)) * 0.5);
    vec3 gr = mix(vec3(0.07, 0.12, 0.05), vec3(0.32, 0.25, 0.15), dry) * (0.7 + 0.6 * fbm3(p * 20.0));
    c = mix(vec3(0.015, 0.05, 0.14) + vec3(0.0, 0.06, 0.08) * smoothstep(0.46, 0.52, h), gr, land);
    c = mix(c, vec3(0.8), smoothstep(0.8, 0.88, abs(p.y) + (h - 0.5) * 0.3));
    float cl = smoothstep(0.5, 0.78, fbm3(q * 3.5 + vec3(uTime * 0.01, 0.0, 0.0)) + (fbm3(p * 12.0) - 0.5) * 0.2); c = mix(c, vec3(0.85), cl * 0.8);
    pr = mix(mix(0.45, 0.85, land), 0.95, cl * 0.8); ph = max(h - 0.52, 0.0) * land * (1.0 - cl);
    e = vec3(1.0, 0.6, 0.25) * land * step(0.72, n3(p * 40.0)) * (1.0 - lit) * 0.8; }
  else if (uK < 1.5) { float h = fbm3(p * 3.0); float band = 1.0 - smoothstep(0.25, 0.4, abs(p.y));
    float lon = atan(p.z, p.x); float front = lon - 0.6 + (h - 0.5) * 0.8;
    float det = 0.6 + 0.8 * fbm3(p * 16.0);
    vec3 veg = mix(vec3(0.16, 0.17, 0.06), vec3(0.36, 0.26, 0.08), smoothstep(-2.5, 0.0, front)) * det;
    vec3 burnt = mix(vec3(0.05, 0.04, 0.04), vec3(0.14, 0.18, 0.07), smoothstep(0.0, 2.5, front)) * det;
    c = mix(vec3(0.16, 0.14, 0.15) * (0.4 + h * 1.2) * det, front > 0.0 ? burnt : veg, band);
    c = mix(c, vec3(0.5, 0.45, 0.42), smoothstep(0.58, 0.8, fbm3(p * vec3(3.0, 6.0, 3.0) + 5.0)) * 0.5);
    e = vec3(4.0, 1.2, 0.2) * exp(-abs(front) * 22.0) * band * (0.6 + n3(p * 30.0 + uTime));
    c = mix(c, vec3(0.25, 0.22, 0.22), smoothstep(0.0, 0.3, front) * (1.0 - smoothstep(0.3, 1.2, front)) * band * fbm3(p * 5.0));
    pr = 0.85; ph = h * 0.6; atm = vec3(0.8, 0.5, 0.35); }
  else { float b = fbm3(vec3(p.x * 1.5, p.y * 8.0, p.z * 1.5) + fbm3(p * 3.0)); c = mix(vec3(0.5, 0.3, 0.2), vec3(0.9, 0.75, 0.55), b); c = mix(c, vec3(0.3, 0.35, 0.5), smoothstep(0.55, 0.7, fbm3(vec3(p.y * 12.0)))); atm = vec3(0.9, 0.7, 0.5); }
  diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pr;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q = -vViewPosition, dx = dFdx(q), dy = dFdy(q), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), hh = ph * ${(r * 0.12).toFixed(3)};
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`)
      .replace('#include <emissivemap_fragment>', `float f = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
  totalEmissiveRadiance = e + atm * f * (0.08 + lit) * 0.9;`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.slice(0, THREE.ShaderChunk.lights_fragment_begin.indexOf('#if ( NUM_POINT_LIGHTS')) + `
  directLight.direction = sunV; directLight.visible = true; directLight.color = vec3(1.0, 0.97, 0.92) * 5.5;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  reflectedLight.directDiffuse += c * lit * 0.6;
  vec3 irradiance = vec3(0.06), iblIrradiance = vec3(0.0), radiance = vec3(0.0), clearcoatRadiance = vec3(0.0);`)
      .replace('#include <lights_fragment_maps>', '');
  }, { plain: true });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), mat); m.userData.ownGeo = m.userData.ownMat = true; g.add(m);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSun, uC: { value: new THREE.Color(K === 1 ? '#ff9050' : K === 2 ? '#e0b080' : '#5090ff') } }, vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uSun, uC; varying vec3 vN, vV; void main(){ float d = -dot(normalize(vN), vV); float a = pow(clamp(d * 2.2, 0.0, 1.0), 2.5); gl_FragColor = vec4(uC * a * (0.2 + smoothstep(-0.4, 0.5, dot(normalize(vN), uSun))), 1.0); }' }));
  halo.userData.ownGeo = halo.userData.ownMat = true; g.add(halo);
  g.userData.spin = m; return g;
}

/** Falling water sheet: lit foam and spray, with coloured floodlight where asked. */
export function waterfall(w, h, col = '#bcd8e8', glow = 0) {
  const U = { tN: { value: noiseTex() }, uG: { value: glow }, uS: { value: new THREE.Vector2(w / 6, h / 12) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 8), patch(new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'falls', sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv;');
    sh.fragmentShader = 'uniform sampler2D tN; uniform float uTime, uG; uniform vec2 uS; varying vec2 vU;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `vec2 q = vU * uS; float fa = texture2D(tN, vec2(q.x * 1.5, q.y * 0.25 + uTime * 0.5)).r, fb = texture2D(tN, vec2(q.x * 3.0, q.y * 0.5 + uTime * 0.8)).g;
  float s = fa * 0.6 + fb * 0.5; float edge = smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x) * smoothstep(0.0, 0.25, vU.y);
  vec3 foam = diffuseColor.rgb * (0.5 + s);
  diffuseColor = vec4(min(foam, vec3(1.0)), clamp(edge * (0.45 + s * 0.6), 0.0, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.25, 0.8, smoothstep(0.4, 0.8, s));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3((fa - 0.5) * 0.8, (fb - 0.5) * 0.5 + 0.25, 0.0));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = foam * 0.75 + uG * (0.5 + 0.5 * sin(vec3(0.0, 2.0, 4.0) + vU.y * 6.0 + uTime * 0.5)) * s;')
      .replace('#include <opaque_fragment>', 'outgoingLight = totalEmissiveRadiance + min(totalDiffuse + totalSpecular, vec3(2.0)) * 0.5;\n#include <opaque_fragment>');
  }, { plain: true }));
  m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 3; return m;
}

/**
 * A shaft of light hanging from its origin down local -y. The view ray is marched
 * through the cone, gathering light from drifting dust, so it has real depth.
 */
export function shaft(w, h, col = '#ffe0b0', a = 0.12) {
  const steps = [0, 6, 12, 18][look.tier];
  const U = { uC: { value: new THREE.Color(col).multiplyScalar(a) }, uTime: atmos.uTime, tN: { value: noiseTex() }, uDim: { value: new THREE.Vector2(w, h) } };
  if (!steps) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w, h, 16, 1, true).translate(0, -h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
      vertexShader: 'varying vec3 vU; varying float vF; void main(){ vU = vec3(uv, 0.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; uniform float uTime; uniform sampler2D tN; varying vec3 vU; varying float vF; void main(){ float n = 0.6 + 0.8 * texture2D(tN, vec2(vU.x * 2.0 + uTime * 0.01, vU.y * 0.3)).r; gl_FragColor = vec4(uC * 0.5 * n * pow(vF, 2.0) * vU.y * vU.y * smoothstep(1.0, 0.8, vU.y), 1.0); }' }));
    m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 6; return m;
  }
  const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.55, w * 1.05, h, 12, 1, false).translate(0, -h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: U,
    vertexShader: `varying vec3 vP, vO; void main(){ vP = position; vO = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uC; uniform float uTime; uniform vec2 uDim; uniform sampler2D tN; varying vec3 vP, vO;
void main(){
  vec3 rd = normalize(vP - vO); float W = uDim.x, H = uDim.y;
  // leave the bounding cylinder
  float A = dot(rd.xz, rd.xz), B = dot(vP.xz, rd.xz), C = dot(vP.xz, vP.xz) - W * W * 1.1;
  float tEnd = A > 1e-6 ? (-B + sqrt(max(B * B - A * C, 0.0))) / A : H;
  if (abs(rd.y) > 1e-4) tEnd = min(tEnd, ((rd.y > 0.0 ? 0.0 : -H) - vP.y) / rd.y);
  tEnd = clamp(tEnd, 0.0, H);
  float dt = tEnd / ${steps}.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), acc = 0.0;
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = vP + rd * (float(i) + j) * dt;
    float t = clamp(-p.y / H, 0.0, 1.0), R = W * mix(0.5, 1.0, t);
    vec2 q = p.xz / R; float r = length(q);
    float body = 1.0 - smoothstep(0.35, 1.0, r);
    // streaks run the length of the beam; dust drifts across it
    float rays = textureLod(tN, q * 0.35 + 0.5 + uTime * 0.004, 0.0).g;
    float dust = textureLod(tN, vec2(q.x * 0.3 + q.y * 0.2 + uTime * 0.01, t * 0.6 - uTime * 0.015), 0.0).r;
    float fall = (1.0 - t * t) * (1.0 - t * 0.6) * smoothstep(0.0, 0.12, t);
    acc += body * fall * (0.5 + 1.6 * rays * rays) * (0.6 + 0.8 * dust);
  }
  gl_FragColor = vec4(uC * acc * dt / W * 1.5, 1.0);
}` }));
  m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 6; return m;
}
/** Light falling in through the windows of the last room built. */
export function beams(k, col = '#ffe8c0', a = 0.1, len = 9, tilt = 0.75) {
  for (const w of k.windows || []) { const s = shaft(w.w * 0.8, len, col, a); s.position.set(w.x, w.y, w.z); s.rotation.order = 'YXZ'; s.rotation.set(-tilt, w.ry, 0); k.root.add(s); }
}
/** A pool of light, or of shadow, lying on a surface. */
export function glowPool(k, x, y, z, w, d, col = '#ffb060', a = 0.3, o = {}) {
  const dark = o.dark, tex = o.tex ? painted(o.tex) : null;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: a }, tM: { value: tex || noiseTex() }, uT: { value: tex ? 1 : 0 }, uD: { value: dark ? 1 : 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uA, uT, uD; uniform sampler2D tM; varying vec2 vU; void main(){ float f = smoothstep(0.5, 0.0, length(vU - 0.5)); vec3 c = uT > 0.5 ? texture2D(tM, vU).rgb * uC : uC * f * f; gl_FragColor = uD > 0.5 ? vec4(0.0, 0.0, 0.0, f * uA) : vec4(c * uA, 1.0); }' }));
  m.position.set(x, y, z); m.rotation.y = o.ry || 0; if (o.upright) { m.rotation.order = 'YXZ'; m.rotation.x = PI / 2; }
  m.renderOrder = 3; return own(k, m);
}
/** A wall of fire or a glowing horizon. */
export function firefront(k, x, y, z, w, h, ry = 0, a = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tN: { value: noiseTex() }, uTime: atmos.uTime, uA: { value: a }, uS: { value: w / h } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime, uA, uS; varying vec2 vU;
void main(){ vec2 q = vec2(vU.x * uS * 0.25, vU.y * 0.4);
  float n = texture2D(tN, q + vec2(0.0, -uTime * 0.12)).r * 0.6 + texture2D(tN, q * 2.3 + vec2(0.3, -uTime * 0.2)).g * 0.4;
  float f = clamp((1.0 - vU.y) * 1.5 - (1.0 - n) * 1.3, 0.0, 1.0) * smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x) * smoothstep(0.0, 0.08, vU.y);
  vec3 c = mix(vec3(1.2, 0.15, 0.02), vec3(4.0, 1.8, 0.4), f * f) * f + vec3(0.5, 0.1, 0.02) * (1.0 - vU.y) * smoothstep(0.0, 0.2, vU.x) * smoothstep(1.0, 0.8, vU.x) * 0.5;
  gl_FragColor = vec4(c * uA, 1.0); }` }));
  m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; return own(k, m);
}
/** A holographic panel. */
export function holoPanel(k, x, y, z, w, h, ry = 0, col = '#60b0ff', a = 1, name = 'screen') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tM: { value: painted(name) }, uC: { value: new THREE.Color(col).multiplyScalar(a) }, uTime: atmos.uTime },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tM; uniform vec3 uC; uniform float uTime; varying vec2 vU; void main(){ vec3 c = texture2D(tM, vU).rgb; float l = 0.8 + 0.2 * sin(vU.y * 160.0 + uTime * 4.0); float s = smoothstep(0.06, 0.0, abs(fract(vU.y - uTime * 0.15) - 0.5)); gl_FragColor = vec4((c * 1.6 + 0.03 + s * 0.06) * uC * l * (0.93 + 0.07 * sin(uTime * 23.0)), 1.0); }' }));
  m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; return own(k, m);
}
/** Drifting banks of mist. */
export function mist(k, n, o = {}) {
  const r = rng(o.seed || 4), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tN: { value: noiseTex() }, uTime: atmos.uTime, uC: { value: new THREE.Color(o.col || '#c0c8d0') }, uA: { value: o.a ?? 0.25 } },
    vertexShader: 'varying vec2 vU; varying float vS; void main(){ vU = uv; vS = modelMatrix[3].x * 0.13 + modelMatrix[3].z * 0.07; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tN; uniform float uTime, uA; uniform vec3 uC; varying vec2 vU; varying float vS; void main(){ float n = texture2D(tN, vU * vec2(0.8, 0.4) + vec2(uTime * 0.01 + vS, vS)).r; float e = smoothstep(0.5, 0.1, length(vU - 0.5)); gl_FragColor = vec4(uC, e * smoothstep(0.2, 0.8, n) * uA); }' });
  const g = new THREE.PlaneGeometry(1, 1); k.own.push(() => { g.dispose(); mat.dispose(); });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(g, mat), [x, z] = view(r.r(-1, 1) * (o.w || 30), r.r(o.b0 ?? 10, o.b1 ?? 40), o.yaw ?? PI / 4);
    m.position.set(x, (o.y ?? 1) + r.r(0, 1.5), z); m.rotation.y = o.yaw ?? PI / 4; m.scale.set(r.r(14, 26), r.r(4, 7) * (o.tall || 1), 1); m.renderOrder = 4; k.root.add(m);
  }
}

/** A model drifting along a path or circling. */
export function drift(k, name, o = {}) {
  const m = model(name, o); m.scale.setScalar(o.s || 1); k.root.add(m);
  const R = o.r || 20, sp = o.sp || 0.05, ph = o.ph || 0;
  k.tick((dt, t) => {
    const a = ph + t * sp; m.position.set((o.x || 0) + Math.cos(a) * R, (o.y || 0) + Math.sin(t * 0.5 + ph) * (o.bob ?? 0.3), (o.z || 0) + Math.sin(a) * R);
    m.rotation.y = -a + (sp > 0 ? 0 : Math.PI); m.rotation.z = (o.bank || 0) * Math.sign(sp);
    const p = m.userData.parts; if (name === 'plane' && p[1]) p[1].rotation.z = t * 40;
    if (name === 'bird' && p[1]) { p[1].rotation.z = Math.sin(t * 12 + ph) * 0.7; p[2].rotation.z = -p[1].rotation.z; }
  });
  return m;
}
export function flock(k, n, o = {}) { for (let i = 0; i < n; i++) drift(k, 'bird', { r: (o.r || 10) + (i % 4), y: (o.y || 8) + (i % 3) * 0.7, sp: 0.25 + (i % 5) * 0.02, ph: i * 0.35, s: 1.6, tint: o.tint || '#e8e8e8', shadow: false, x: o.x, z: o.z }); }
