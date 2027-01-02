// Plants built from painted cut-out cards: trees, palms, shrubs, ivy, flowers. Also cut-out fencing and lattice.
import * as THREE from '../../../../vendor/three.js';
import { random } from '../../../core/math.js';
import { canvas } from './art.js';
import { geo } from './kit.js';

const PI = Math.PI, TAU = PI * 2;
// 4 x 4 cells
const CELL = { leaf: 0, leaf2: 1, frond: 2, fan: 3, pine: 4, ivy: 5, bloom: 6, scrub: 7, grass: 8, mesh: 9, lattice: 10, far: 11, rose: 12, agave: 13, vine: 14, solid: 15 };
const rect = name => { const i = CELL[name], x = (i % 4) / 4, y = 1 - ((i >> 2) + 1) / 4, e = 0.004; return [x + e, y + e, x + 0.25 - e, y + 0.25 - e]; };

let sheet = null;
function paint() {
  if (sheet) return sheet;
  const S = 1024, C = 256, cv = canvas(S, S), c = cv.getContext('2d', { willReadFrequently: true }), r = random(99);
  const at = (name, f) => { const i = CELL[name]; c.save(); c.translate((i % 4) * C, (i >> 2) * C); c.beginPath(); c.rect(3, 3, C - 6, C - 6); c.clip(); f(); c.restore(); };
  const g = (v, hue = 0) => `rgb(${(v * 0.78 + hue) | 0},${v | 0},${(v * 0.5) | 0})`;
  const leaf = (x, y, a, l, w, col) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -w, l, 0); c.quadraticCurveTo(l * 0.45, w, 0, 0); c.fill(); c.restore(); };
  const cluster = (n, l, w, lobes) => {
    const L = Array.from({ length: lobes }, (_, i) => { const a = i / lobes * TAU + r(); const d = i ? 48 + r() * 22 : 0; return [128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 40 + r() * 22]; });
    c.strokeStyle = '#5a4a34'; c.lineWidth = 3; for (const [x, y] of L) { c.beginPath(); c.moveTo(128, 230); c.lineTo(x, y); c.stroke(); }
    for (let i = 0; i < n; i++) {
      const [x, y, R] = L[i % lobes], a = r() * TAU, d = Math.sqrt(r()) * R, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      leaf(px, py, a + (r() - 0.5) * 1.5, l * (0.7 + r() * 0.6), w * (0.7 + r() * 0.6), g(95 + (i / n) * 120 + r() * 40 - (py - 128) * 0.3, r() * 30));
    }
  };
  at('leaf', () => cluster(520, 17, 7, 7));
  at('leaf2', () => cluster(800, 11, 5, 9));
  at('frond', () => { // base at the bottom
    for (let i = 0; i < 46; i++) for (const s of [-1, 1]) {
      const t = i / 46, y = 250 - t * 240, w = Math.sin(Math.min(1, t * 1.1 + 0.08) * PI) * 105 + 8;
      c.strokeStyle = g(130 + r() * 90 + t * 20, 20); c.lineWidth = 5.5; c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + s * w * 0.6, y - 18, 128 + s * w, y - 40 - r() * 8); c.stroke();
    }
    c.fillStyle = '#b8b070'; c.beginPath(); c.moveTo(123, 256); c.lineTo(133, 256); c.lineTo(128, 4); c.fill();
  });
  at('fan', () => {
    c.fillStyle = '#a0a060'; c.fillRect(124, 150, 8, 106);
    for (let i = 0; i < 34; i++) { const a = -PI * 1.12 + i / 33 * PI * 1.24, l = 100 + r() * 22; c.save(); c.translate(128, 150); c.rotate(a); c.fillStyle = g(120 + (i % 2) * 50 + r() * 50, 10); c.beginPath(); c.moveTo(0, -3); c.lineTo(l * 0.7, -7); c.lineTo(l, 0); c.lineTo(l * 0.7, 7); c.lineTo(0, 3); c.fill(); c.restore(); }
  });
  at('pine', () => { for (let i = 0; i < 900; i++) { const y = 10 + r() * 236, w = 30 + 80 * Math.sin(y / 256 * PI), x = 128 + (r() - 0.5) * 2 * w; leaf(x, y, -PI / 2 + (x - 128) / 120 + (r() - 0.5) * 0.6, 16 + r() * 10, 5, g(90 + i / 900 * 120 + r() * 30)); } });
  at('ivy', () => { for (let i = 0; i < 420; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 105; const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; c.fillStyle = g(90 + i / 420 * 120 + r() * 30); c.beginPath(); for (let j = 0; j < 10; j++) { const t = j / 10 * TAU + a, q = j % 2 ? 6 : 12; c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } c.fill(); } });
  const flower = (x, y, R, col, mid) => { c.fillStyle = col; for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; c.beginPath(); c.arc(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.5, 0, 7); c.fill(); } c.fillStyle = mid; c.beginPath(); c.arc(x, y, R * 0.3, 0, 7); c.fill(); };
  at('bloom', () => { for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 100, v = 190 + r() * 65 | 0; flower(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 13 + r() * 8, `rgb(${v},${v},${v})`, '#c8b080'); } });
  at('rose', () => { cluster(260, 16, 8, 6); for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 95, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; for (let j = 0; j < 4; j++) { c.fillStyle = ['#f4ecec', '#e0d0d0', '#fff8f8', '#c8b0b0'][j]; c.beginPath(); c.arc(x + j, y + j, 15 - j * 3.5, 0, 7); c.fill(); } } });
  at('scrub', () => {
    const br = (x, y, a, l, d) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; c.strokeStyle = d < 2 ? '#7a6a54' : `rgb(${150 + r() * 60 | 0},${150 + r() * 50 | 0},${100 + r() * 30 | 0})`; c.lineWidth = 5 - d; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (d < 4) for (let i = 0; i < 3; i++) br(X, Y, a + (r() - 0.5) * 1.3, l * 0.75, d + 1); else for (let i = 0; i < 5; i++) leaf(X, Y, r() * TAU, 12, 5, `rgb(${150 + r() * 70 | 0},${155 + r() * 60 | 0},${105 + r() * 30 | 0})`); };
    for (let i = 0; i < 7; i++) br(128 + (r() - 0.5) * 30, 252, -PI / 2 + (i - 3) * 0.3, 48, 0);
  });
  at('grass', () => { for (let i = 0; i < 70; i++) { const x = 128 + (r() - 0.5) * 90, h = 90 + r() * 150, b = (x - 128) * 1.2 + (r() - 0.5) * 40; c.fillStyle = g(130 + r() * 110, 40); c.beginPath(); c.moveTo(x - 4, 256); c.quadraticCurveTo(x, 256 - h * 0.6, x + b, 256 - h); c.quadraticCurveTo(x + 4, 256 - h * 0.6, x + 4, 256); c.fill(); } });
  at('mesh', () => { c.strokeStyle = '#d0d0d0'; c.lineWidth = 4; for (let i = -256; i < 512; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 256, 256); c.moveTo(i, 256); c.lineTo(i + 256, 0); c.stroke(); } });
  at('lattice', () => { c.strokeStyle = '#ffffff'; c.lineWidth = 12; for (let i = -256; i < 512; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 256, 256); c.moveTo(i, 256); c.lineTo(i + 256, 0); c.stroke(); } });
  at('far', () => { // a whole distant tree
    c.fillStyle = '#6a5a48'; c.fillRect(120, 150, 16, 106);
    for (let i = 0; i < 700; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 100, x = 128 + Math.cos(a) * d * 1.1, y = 110 + Math.sin(a) * d * 0.9; c.fillStyle = g(90 + (200 - y) * 0.6 + r() * 50); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
  });
  at('agave', () => { for (let i = 0; i < 15; i++) { const a = -PI + 0.15 + i / 14 * (PI - 0.3), l = 150 + r() * 80; c.save(); c.translate(128, 250); c.rotate(a); c.fillStyle = `rgb(${120 + r() * 50 | 0},${160 + r() * 50 | 0},${140 + r() * 40 | 0})`; c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(l * 0.6, -12, l, 0); c.quadraticCurveTo(l * 0.6, 12, 0, 14); c.fill(); c.restore(); } });
  at('vine', () => { for (let s = 0; s < 9; s++) { let x = 20 + s * 27; const len = 120 + r() * 130; for (let y = 0; y < len; y += 9) { x += (r() - 0.5) * 8; leaf(x, y, r() * TAU, 15, 8, g(110 + r() * 120)); } } });
  at('solid', () => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); });
  // bleed colour into the clear texels so that mips keep no dark fringe
  const src = c.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  for (let i = 0; i < 16; i++) {
    const ox = (i % 4) * C, oy = (i >> 2) * C; let R = 0, G = 0, B = 0, n = 0;
    for (let y = 0; y < C; y += 4) for (let x = 0; x < C; x += 4) { const p = ((oy + y) * S + ox + x) * 4; if (src[p + 3] > 200) { R += src[p]; G += src[p + 1]; B += src[p + 2]; n++; } }
    n ||= 1;
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const p = ((oy + y) * S + ox + x) * 4, q = ((S - 1 - oy - y) * S + ox + x) * 4, a = src[p + 3] / 255;
      out[q] = src[p] * a + R / n * (1 - a); out[q + 1] = src[p + 1] * a + G / n * (1 - a); out[q + 2] = src[p + 2] * a + B / n * (1 - a); out[q + 3] = src[p + 3];
    }
  }
  sheet = new THREE.DataTexture(out, S, S); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true;
  return sheet;
}

const mats = {};
function material(k, kind = 'leaf') {
  const key = kind + k.d; if (mats[key]) return mats[key];
  const m = new THREE.MeshStandardMaterial({ map: paint(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: kind === 'leaf' ? 0.8 : 0.6, metalness: kind === 'wire' ? 0.6 : 0 });
  if (kind === 'leaf') m.onBeforeCompile = s => {
    // keep the outward canopy normal on both faces, and hold coverage at a distance
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + max(0.0, length(fwidth(vMapUv)) * 90.0);\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'green' + kind;
  m.userData.avg = new THREE.Color(0.1, 0.16, 0.05);
  k.R.treat(m, kind === 'leaf' ? { kind: 'foliage', scatter: 0.5, trans: 0.5, wear: 0, dirt: 0, imperfections: 0 } : { kind: 'none' });
  return (mats[key] = { mat: m, col: [1, 1, 1], uvs: 1, key: 'green_' + kind });
}
const col = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const tinted = (k, c, gain = 1.5) => { const [r, g, b] = col(c); return { ...material(k), col: [r * gain * 1.25, g * gain, b * gain * 1.6] }; };

// Collects cards into one geometry.
class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = []; }
  // card centred at o, spanning axes u and v (half extents); nrm(x,y,z) -> normal; shade 0..1
  card(cell, o, u, v, nrm, shade = 1, lo = shade) {
    const [a, b, c, d] = rect(cell), base = this.p.length / 3;
    [[-1, -1, a, b, lo], [1, -1, c, b, lo], [1, 1, c, d, shade], [-1, 1, a, d, shade]].forEach(([s, t, U, V, k]) => {
      const x = o[0] + u[0] * s + v[0] * t, y = o[1] + u[1] * s + v[1] * t, z = o[2] + u[2] * s + v[2] * t;
      this.p.push(x, y, z); this.n.push(...nrm(x, y, z)); this.uv.push(U, V); this.c.push(k, k, k);
    });
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  done() { return { p: new Float32Array(this.p), n: new Float32Array(this.n), uv: new Float32Array(this.uv), i: new Uint32Array(this.i), c: new Float32Array(this.c) }; }
}
const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

// A clump of cards filling an ellipsoid.
function clump(C, r, cell, ctr, rad, n, size, whole = ctr, wr = rad) {
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + r()) / n, q = Math.sqrt(1 - y * y), a = i * 2.4 + r(), d = 0.55 + r() * 0.4;
    const dir = [Math.cos(a) * q, y, Math.sin(a) * q], o = [ctr[0] + dir[0] * rad[0] * d, ctr[1] + dir[1] * rad[1] * d, ctr[2] + dir[2] * rad[2] * d];
    const f = norm(dir[0] + (r() - 0.5) * 1.3, dir[1] * 0.6 + (r() - 0.3) * 1.0, dir[2] + (r() - 0.5) * 1.3);
    let u = norm(...cross(f, [r() - 0.5, 1, r() - 0.5])), v = cross(u, f); const s = size * (0.75 + r() * 0.5);
    const sh = 0.55 + 0.45 * Math.min(1, Math.max(0, (o[1] - whole[1]) / wr[1] * 0.5 + 0.5)) * (0.7 + d * 0.4);
    C.card(cell, o, sc(u, s), sc(v, s), (x, yy, z) => norm((x - whole[0]) / wr[0] + dir[0] * 0.5, (yy - whole[1]) / wr[1] + 0.35 + dir[1] * 0.4, (z - whole[2]) / wr[2] + dir[2] * 0.5), sh);
  }
}
// Crossed upright cards standing on the ground.
function crossed(C, cell, w, h, n, r) {
  for (let i = 0; i < n; i++) { const a = i / n * PI + r() * 0.4, u = [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2]; C.card(cell, [0, h / 2, 0], u, [0, h / 2, 0], (x, y, z) => norm(x, h * 0.8, z), 1, 0.55); }
}
function frond(C, cell, o, a, L, W, up, droop, n = 5, sh = 1) {
  const [u0, v0, u1, v1] = rect(cell), D = [Math.sin(a), 0, Math.cos(a)], S = [Math.cos(a), 0, -Math.sin(a)], base = C.p.length / 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n, d = t * L, y = o[1] + (up * t - droop * t * t) * L, w = W * (0.6 + 0.4 * Math.sin(t * PI));
    for (const s of [-1, 0, 1]) {
      C.p.push(o[0] + D[0] * d + S[0] * s * w, y - Math.abs(s) * w * 0.35, o[2] + D[2] * d + S[2] * s * w);
      C.n.push(...norm(D[0] * 0.5 + S[0] * s * 0.5, 1, D[2] * 0.5 + S[2] * s * 0.5)); C.uv.push(u0 + (u1 - u0) * (s + 1) / 2, v0 + (v1 - v0) * t);
      const k = sh * (0.6 + 0.4 * t); C.c.push(k, k, k);
    }
    if (i) for (let j = 0; j < 2; j++) { const q = base + (i - 1) * 3 + j; C.i.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  }
}

// Each species: { wood: [g...], leaf: g, color }
const cache = new Map();
function species(name, v, lo) {
  const key = name + v + lo; if (cache.has(key)) return cache.get(key);
  const r = random(name.length * 131 + v * 17 + 5), C = new Cards(), wood = [], k = lo ? 0.55 : 1, big = lo ? 1.3 : 1; let color = '#5c7a34';
  const R = (a, b) => a + r() * (b - a);
  switch (name) {
    case 'tree': case 'oak': {
      const wide = name === 'oak' ? 1.35 : 1;
      wood.push(geo.tubeG([[0, -0.2, 0], [0.05, 1.2, 0], [R(-0.2, 0.2), 2.6, R(-0.2, 0.2)], [0, 4, 0]], 0.26 * wide, 8, false, 0.1));
      const ctr = [0, 5, 0], wr = [3 * wide, 2.3, 3 * wide];
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + r(), d = i ? R(1.3, 2.1) * wide : 0, e = [Math.sin(a) * d, i ? R(4.2, 5.4) : 6.1, Math.cos(a) * d];
        if (i) wood.push(geo.tubeG([[0, 2.4 + i * 0.12, 0], [e[0] * 0.5, e[1] - 0.9, e[2] * 0.5], e], 0.11, 5, false, 0.03));
        clump(C, r, i % 2 ? 'leaf' : 'leaf2', e, [1.5 * wide, 1.2, 1.5 * wide], Math.round(16 * k), 0.95 * big * (wide > 1 ? 1.2 : 1), ctr, wr);
      }
      break;
    }
    case 'bush': clump(C, r, 'leaf2', [0, 0.5, 0], [0.7, 0.5, 0.7], Math.round(22 * k), 0.42 * big); break;
    case 'rose': clump(C, r, 'rose', [0, 0.5, 0], [0.7, 0.5, 0.7], Math.round(22 * k), 0.42 * big); color = '#b8c8a0'; break;
    case 'ball': clump(C, r, 'leaf2', [0, 0, 0], [0.42, 0.42, 0.42], Math.round(26 * k), 0.24 * big); break;
    case 'cypress':
      wood.push(geo.tubeG([[0, 0, 0], [0, 1.5, 0]], 0.14, 6));
      for (let i = 0; i < 9; i++) { const t = i / 8, rad = 0.75 * Math.sin(Math.min(1, 0.25 + t) * PI) + 0.12; clump(C, r, 'pine', [0, 1.2 + t * 5.6, 0], [rad, 0.8, rad], Math.round(7 * k) + 1, (0.35 + rad * 0.6) * big, [0, 1.2 + t * 5.6 - 0.3, 0], [rad + 0.2, 1.5, rad + 0.2]); }
      color = '#3e5a30'; break;
    case 'palm': {
      const pts = Array.from({ length: 7 }, (_, i) => [0.3 * Math.sin(i / 6 * 2), i / 6 * 8, 0]); wood.push(geo.tubeG(pts, 0.36, 10, false, 0.28));
      const top = pts[6]; wood.push(geo.latheG([[0.28, -0.6], [0.5, -0.1], [0.45, 0.3], [0.1, 0.6]], 10)); shift(wood[1], top);
      const n = Math.round(24 * k) + 2;
      for (let i = 0; i < n; i++) { const t = i / n; frond(C, 'frond', [top[0], top[1] + 0.5 - t * 0.5, 0], i * 2.4, R(3.4, 4.4), 0.75, 1.5 - t * 1.3, 1.0 + t * 0.2, lo ? 3 : 5, 1 - t * 0.3); }
      color = '#6a7a38'; break;
    }
    case 'palm2': {
      const pts = Array.from({ length: 7 }, (_, i) => [0.5 * (i / 6) ** 2, i / 6 * 13, 0]); wood.push(geo.tubeG(pts, 0.24, 8, false, 0.15));
      const top = pts[6]; wood.push(geo.latheG([[0.16, -1.8], [0.42, -1.2], [0.5, -0.3], [0.3, 0.2], [0.05, 0.4]], 10)); shift(wood[1], top);
      const n = Math.round(22 * k) + 3;
      for (let i = 0; i < n; i++) {
        const t = i / n, a = i * 2.4, el = 1.2 - t * 1.9, D = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], S = [Math.cos(a), 0, -Math.sin(a)], L = 1.05;
        const tw = cross(S, D), V = norm(D[0] + tw[0] * 0.2, D[1] - 0.15, D[2] + tw[2] * 0.2);
        C.card('fan', [top[0] + D[0] * L, top[1] + 0.2 + D[1] * L, D[2] * L], sc(S, 1.0), sc(V, 1.1), () => norm(D[0], D[1] + 0.8, D[2]), 1 - t * 0.35, 0.6);
      }
      color = '#6a7c3c'; break;
    }
    case 'scrub': crossed(C, 'scrub', 1.3, 1.0, 3, r); color = '#a8a088'; break;
    case 'grass': crossed(C, 'grass', 0.7, 0.6, 2, r); color = '#8a8a50'; break;
    case 'agave': crossed(C, 'agave', 1.3, 0.9, 3, r); color = '#a0b0a0'; break;
    case 'far': wood.push(geo.tubeG([[0, 0, 0], [0, 4, 0]], 0.3, 4, false, 0.15)); for (let i = 0; i < 4; i++) { const a = i * 2.1; clump(C, r, 'leaf2', [Math.sin(a) * (i ? 1.6 : 0), i ? 4.6 : 5.8, Math.cos(a) * (i ? 1.6 : 0)], [1.6, 1.3, 1.6], 6, 1.7, [0, 5, 0], [3, 2.3, 3]); } break;
    case 'posy': clump(C, r, 'leaf2', [0, 0, 0], [0.85, 0.8, 0.85], Math.round(16 * k), 0.6 * big); color = '#4c6a30'; break;
    case 'posyb': clump(C, r, 'bloom', [0, 0.05, 0], [1.0, 0.95, 1.0], Math.round(22 * k), 0.5 * big); color = '#ffffff'; break;
    case 'fern': for (let i = 0; i < 12; i++) frond(C, 'frond', [0, 0.4, 0], i * 2.4, R(0.7, 1.0), 0.2, 1.6 - i / 12, 1.3, 4); break;
  }
  const o = { wood, leaf: C.done(), color }; cache.set(key, o); return o;
}
function shift(g, o) { for (let i = 0; i < g.p.length; i += 3) { g.p[i] += o[0]; g.p[i + 1] += o[1]; g.p[i + 2] += o[2]; } }

const hex = h => (h?.col ? '#' + new THREE.Color(h.col[0], h.col[1], h.col[2]).getHexString() : h?.mat?.color ? '#' + h.mat.color.getHexString() : null);

// Draw a plant in the current frame. kind: tree oak bush rose ball cypress palm palm2 scrub grass agave far fern
export function plant(k, kind, o = {}) {
  if (k.lite) return;
  const v = o.v ?? ((k._pv = ((k._pv || 0) + 1) % 3)), S = species(kind, v, k.lo);
  const bark = o.bark || (kind.startsWith('palm') ? k.m('palm_bark') : k.m('bark'));
  for (const g of S.wood) k.put(bark, g);
  k.put(tinted(k, o.color || S.color, /scrub|agave|rose/.test(kind) ? 1.0 : 1.5), S.leaf);
}
export const tree = (k, kind, x, z, s = 1, o = {}) => { if (k.lite) { if (/tree|oak|palm|cypress|far/.test(kind)) { k.cyl(k.c('#6a5a48', 'matte'), 0.2 * s, 4 * s, x, o.y || 0, z, { seg: 4 }); k.ball(k.c('#4c6a2a', 'matte'), 2.2 * s, x, (o.y || 0) + 5.5 * s, z, [1, 0.8, 1], 6); } return; } k.at(x, o.y || 0, z, o.ry ?? k.rand() * TAU, () => plant(k, kind, o), s); };
// Instanced repeat of a plant.
export const many = (k, kind, x, y, z, s = 1, o = {}) => { if (k.lite) return; const v = (k._mv = ((k._mv || 0) + 1) % (o.vars || 2)); k.rep(`g${kind}${v}${o.color || ''}`, () => plant(k, kind, { ...o, v }), x, y, z, k.rand() * TAU, s); };

// Let the kit's plant pieces come out as card foliage.
export function adopt(k) {
  if (k.lite) return;
  const sw = (kind, slot = 'leaf') => (k, slots) => plant(k, kind, { color: hex(slots[slot]) });
  k.swap = { tree: sw('tree'), bush: sw('bush'), cypress: sw('cypress'), palm: sw('palm'), palm2: sw('palm2'), scrub: sw('scrub', 'leaf2') };
  if (k.pieces.pomander) k.swap.pomander = (k, slots) => { for (const p of k.pieces.pomander) if (p.slot !== 'petal' && p.slot !== 'leaf2') k.put(slots[p.slot] ?? k.slot(p.slot, p.color), p.g); posy(k, 0, 2.08, 0, 0.36, [hex(slots.petal) || '#fbf6f0', '#f4c8d0']); };
  if (k.pieces.flowers) k.swap.flowers = (k, slots) => {
    const P = k.pieces.flowers, tint = s => hex(slots[s]) || P.find(p => p.slot === s)?.color || '#f0f0e8';
    for (const p of P) if (p.slot === 'ceramic') k.put(slots[p.slot] ?? k.slot(p.slot, p.color), p.g);
    posy(k, 0, 0.5, 0, 0.27, [tint('petal'), tint('petal2'), tint('petal')]);
  };
  if (k.pieces.topiary) k.swap.topiary = (k, slots) => { for (const p of k.pieces.topiary) if (p.slot !== 'leaf') k.put(slots[p.slot] ?? k.slot(p.slot, p.color), p.g); k.at(0, 1.55, 0, 0, () => plant(k, 'ball', { color: hex(slots.leaf) || '#4a6a2c' })); };
}

// A ragged patch of ivy or climbers on a wall in the current frame.
export function ivy(k, x, y, w, h, o = {}) {
  if (k.lite) return; const C = new Cards(), r = k.rand, n = Math.round(w * h * (o.n || 2.2) * 2.2 * (k.lo ? 0.6 : 1));
  for (let i = 0; i < n; i++) {
    const u = r() - 0.5, v = r() ** (o.climb || 1.5), edge = 0.5 * (1 - v * (o.taper ?? 0.7)) * (0.55 + 0.45 * Math.sin(v * 9 + x) ** 2 + 0.3 * Math.sin(v * 23 + x * 3)); if (Math.abs(u) > edge || r() < v * 0.5) continue;
    const a = r() * TAU, s = (o.size || 0.4) * (0.6 + r() * 0.7) * (1 - v * 0.4), ca = Math.cos(a) * s, sa = Math.sin(a) * s;
    C.card(o.cell || 'ivy', [x + u * w, y + v * h, (o.z ?? 0.06) + r() * 0.1], [ca, sa, (r() - 0.5) * 0.2], [-sa, ca, (r() - 0.5) * 0.2], (px, py) => norm((px - x) * 0.1, 0.4, 1), 0.7 + r() * 0.35);
  }
  k.put(tinted(k, o.color || '#4a6a2c'), C.done());
}
// Hanging vines from a line.
export function vines(k, x0, x1, y, z = 0.1, h = 1.5, color = '#4a6a2c') {
  if (k.lite) return; const C = new Cards();
  for (let x = x0; x < x1; x += h * 0.7) { const s = h * (0.7 + k.rand() * 0.5); C.card('vine', [x + s / 2, y - s / 2, z], [s / 2, 0, 0], [0, s / 2, 0], () => [0, 0.5, 0.86], 1, 0.8); }
  k.put(tinted(k, color), C.done());
}
// A rounded arrangement of leaves and blossom centred at (x, y, z).
export function posy(k, x, y, z, R = 0.3, colors = ['#fbf6f0', '#f4c8d0']) {
  if (k.lite) return k.ball(k.c(colors[0], 'matte'), R, x, y, z, null, 6);
  const v = (k._qv = ((k._qv || 0) + 1) % 3), a = v * 2.1;
  k.put(tinted(k, '#4c6a30'), species('posy', v, k.lo).leaf, x, y, z, a, R);
  const g = species('posyb', v, k.lo).leaf;
  colors.forEach((c, i) => {
    const key = `posy${v}${k.lo}${i}/${colors.length}`;
    if (!cache.has(key)) { const idx = []; for (let q = 0; q < g.i.length / 6; q++) if (q % colors.length === i) idx.push(...g.i.subarray(q * 6, q * 6 + 6)); cache.set(key, { ...g, i: new Uint32Array(idx) }); }
    k.put({ ...material(k), col: col(c) }, cache.get(key), x, y, z, a, R);
  });
}
// Blossoms scattered over a bed or a garland. pts: [[x,y,z],...] or an area.
export function blooms(k, pts, color = '#ffffff', size = 0.25, cell = 'bloom') {
  if (k.lite) return; const C = new Cards(), r = k.rand;
  for (const p of pts) { const a = r() * TAU, t = r() * 1.2, u = [Math.cos(a) * size, 0, Math.sin(a) * size], v = [-Math.sin(a) * size * Math.cos(t), size * Math.sin(t), Math.cos(a) * size * Math.cos(t)]; C.card(cell, p, u, v, () => norm(u[0], 1, u[2]), 0.85 + r() * 0.2); }
  const [R, G, B] = col(color); k.put({ ...material(k), col: [R, G, B] }, C.done());
}
export function bed(k, x0, z0, x1, z1, colors = ['#f4f0e8', '#e88aa0'], o = {}) {
  const y = o.y || 0, area = (x1 - x0) * (z1 - z0);
  k.floor(k.m('dirt', '#5a4636'), x0, z0, x1, z1, y + 0.02);
  if (k.lite) return;
  const n = Math.max(2, Math.round(area * (o.n || 1.6)));
  for (let i = 0; i < n; i++) k.at(k.rand.range(x0 + 0.2, x1 - 0.2), y, k.rand.range(z0 + 0.2, z1 - 0.2), k.rand() * 6, () => plant(k, 'bush', { color: o.leaf }), k.rand.range(0.4, 0.65) * (o.s || 1));
  for (const c of colors) blooms(k, Array.from({ length: Math.round(n * 2.5 / colors.length) + 1 }, () => [k.rand.range(x0 + 0.1, x1 - 0.1), y + k.rand.range(0.3, 0.6) * (o.s || 1), k.rand.range(z0 + 0.1, z1 - 0.1)]), c, 0.2);
}
// A garland of leaves and flowers along a path.
export function garland(k, pts, o = {}) {
  if (k.lite) return;
  const cur = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = Math.max(4, Math.round(cur.getLength() / (o.step || 0.12))), s = o.size || 0.16;
  const P = cur.getSpacedPoints(n).map(p => [p.x + (k.rand() - 0.5) * s, p.y + (k.rand() - 0.5) * s, p.z + (k.rand() - 0.5) * s]);
  const C = new Cards(); for (const p of P) { const a = k.rand() * TAU, q = s * 1.3; C.card('leaf2', p, [Math.cos(a) * q, 0.3 * q, Math.sin(a) * q], [0, q, 0.2 * q], () => norm(Math.cos(a), 0.8, Math.sin(a)), 0.9); }
  k.put(tinted(k, '#4a6a2c'), C.done());
  const cs = o.colors || ['#ffffff', '#f4c8d0']; cs.forEach((c, i) => blooms(k, P.filter((_, j) => j % cs.length === i), c, s));
}
// Leafy skin over a clipped hedge.
export function fuzz(k, L, h, w, color = '#4a6a2c') {
  if (k.lite) return; const C = new Cards(), r = k.rand, n = Math.round(L * (h * 2 + w) * (k.lo ? 1.2 : 2.6));
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * L, f = r() * (h * 2 + w), s = 0.28 + r() * 0.15, a = r() * TAU, ca = Math.cos(a) * s, sa = Math.sin(a) * s;
    if (f < w) C.card('leaf2', [x, h, f - w / 2], [ca, 0.05, sa], [-sa, -0.05, ca], () => [0, 1, 0], 1);
    else { const sg = f < w + h ? 1 : -1, y = (f - w) % h; C.card('leaf2', [x, Math.max(0.2, y), sg * w / 2], [ca, sa, 0.06], [-sa, ca, -0.06], () => norm(0, 0.5, sg), 0.6 + 0.4 * y / h); }
  }
  k.put(tinted(k, color), C.done());
}
// Tiled cut-out panel (chain link or lattice) in the current frame, facing +Z.
export function mesh(k, w, h, x, y, z, o = {}) {
  const cell = o.cell || 'mesh', t = o.tile || 1, nx = Math.max(1, Math.round(w / t)), ny = Math.max(1, Math.round(h / t)), tw = w / nx, th = h / ny;
  if (k.lite) return k.box(k.glass(o.color || '#888888', 0.3), w, h, 0.02, x, y, z, 0);
  const C = new Cards();
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) C.card(cell, [x - w / 2 + (i + 0.5) * tw, y + (j + 0.5) * th, z], [tw / 2, 0, 0], [0, th / 2, 0], () => [0, 0, 1]);
  k.put({ ...material(k, cell === 'mesh' ? 'wire' : 'cut'), col: col(o.color || (cell === 'mesh' ? '#b0b4b8' : '#f4f0e8')) }, C.done());
}
export function chainlink(k, x0, z0, x1, z1, h = 2) {
  const L = Math.hypot(x1 - x0, z1 - z0), m = k.c('#8a8e92', 'metal');
  k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
    mesh(k, L, h, L / 2, 0.05, 0, { tile: 1 });
    const n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) k.cyl(m, 0.035, h + 0.1, L * i / n, 0, 0, { seg: 6 });
    k.rod(m, [0, h + 0.05, 0], [L, h + 0.05, 0], 0.025, 5);
  });
}
