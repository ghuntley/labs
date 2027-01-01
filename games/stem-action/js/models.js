// Procedural cast. Every model faces +x.
import * as THREE from 'three';
import { Kit, rbox, box, cyl, sph, hemi, ico, cone, tor, oct, cap, lathe, kitMaterial, mesh } from './kit.js';

export const PAINTS = [
  { name: 'Comet', body: 0xfff4e0, trim: 0xff7a2f, glow: 0x35e0ff, stars: 0 },
  { name: 'Mint', body: 0xeafff6, trim: 0x18b890, glow: 0xb6ff5c, stars: 3 },
  { name: 'Cobalt', body: 0x3d6bff, trim: 0xffd23f, glow: 0x7ff6ff, stars: 6 },
  { name: 'Bubblegum', body: 0xff8fc0, trim: 0x6b3df0, glow: 0xfff07a, stars: 10 },
  { name: 'Midnight', body: 0x2b2f45, trim: 0x9d6bff, glow: 0xff4fd8, stars: 15 },
  { name: 'Solar', body: 0xffc928, trim: 0x23263a, glow: 0xff6a3d, stars: 21 },
  { name: 'Jade', body: 0x1f8f5f, trim: 0xf4e3b0, glow: 0x6dffc4, stars: 28 },
  { name: 'Aurora', body: 0xf6f0ff, trim: 0x00c2d1, glow: 0xff5ca8, stars: 36 },
];
export const SEAT_COLORS = [0x35e0ff, 0xffb02e, 0x8dff6a, 0xff6ad5];

const DARK = 0x262a3d, STEEL = 0x8d97ad, cache = new Map();
const once = (k, f) => { if (!cache.has(k)) { const kit = new Kit(); f(kit); cache.set(k, kit.build()); } return cache.get(k); };
const H = Math.PI / 2;

function roverBody(c) {
  return once('rover' + c.name, k => {
    k.add(rbox(1.5, 0.5, 1.15, 0.22, 3), c.body, { p: [0, 0.62, 0] });
    k.add(rbox(1.56, 0.16, 1.2, 0.07), c.trim, { p: [0, 0.5, 0] });
    k.add(rbox(0.5, 0.3, 0.9, 0.12), c.trim, { p: [0.62, 0.66, 0] });
    k.add(rbox(0.9, 0.2, 0.8, 0.08), DARK, { p: [-0.05, 0.36, 0] });
    for (const s of [-1, 1]) {
      // hover pods
      k.add(cap(0.2, 0.75), c.trim, { p: [-0.05, 0.42, s * 0.72], r: [0, 0, H] });
      k.add(cyl(0.13, 0.16, 0.1, 12), c.glow, { p: [0.25, 0.24, s * 0.72], glow: 3 });
      k.add(cyl(0.13, 0.16, 0.1, 12), c.glow, { p: [-0.35, 0.24, s * 0.72], glow: 3 });
      k.add(sph(0.09, 10, 8), 0xfff2c0, { p: [0.87, 0.68, s * 0.28], glow: 3 });
      k.add(cyl(0.11, 0.14, 0.25, 10), DARK, { p: [-0.82, 0.62, s * 0.3], r: [0, 0, H] });
      k.add(cyl(0.08, 0.08, 0.05, 10), c.glow, { p: [-0.95, 0.62, s * 0.3], r: [0, 0, H], glow: 4 });
      // fins
      k.add(rbox(0.4, 0.06, 0.3, 0.03), c.body, { p: [-0.55, 0.86, s * 0.55], r: [s * 0.5, 0, 0] });
    }
    // cadet helmet peeking out behind the turret
    k.add(sph(0.3, 16, 12), c.body, { p: [-0.38, 1.02, 0] });
    k.add(sph(0.24, 14, 10), 0x1b2340, { p: [-0.27, 1.04, 0], s: [1, 0.72, 1.05] });
    k.add(sph(0.07, 8, 6), c.glow, { p: [-0.06, 1.08, 0.09], glow: 2.5, s: [0.5, 1, 1] });
    k.add(sph(0.07, 8, 6), c.glow, { p: [-0.06, 1.08, -0.09], glow: 2.5, s: [0.5, 1, 1] });
    k.add(cyl(0.015, 0.015, 0.4, 5), DARK, { p: [-0.5, 1.42, 0.12] });
    k.add(sph(0.06, 8, 6), c.trim, { p: [-0.5, 1.64, 0.12], glow: 1.5 });
  });
}
function roverGun(c) {
  return once('gun' + c.name, k => {
    k.add(cyl(0.26, 0.32, 0.2, 16), DARK, { p: [0, 0, 0] });
    k.add(rbox(0.55, 0.3, 0.46, 0.1), c.body, { p: [0.05, 0.2, 0] });
    for (const s of [-1, 1]) {
      k.add(cyl(0.07, 0.09, 0.6, 10), STEEL, { p: [0.55, 0.2, s * 0.13], r: [0, 0, -H] });
      k.add(cyl(0.1, 0.1, 0.1, 10), c.trim, { p: [0.82, 0.2, s * 0.13], r: [0, 0, -H] });
      k.add(cyl(0.05, 0.05, 0.04, 8), c.glow, { p: [0.88, 0.2, s * 0.13], r: [0, 0, -H], glow: 4 });
    }
    k.add(oct(0.13), c.glow, { p: [0, 0.45, 0], glow: 2.5 });
  });
}

export function makeRover(paint = 0) {
  const c = PAINTS[paint % PAINTS.length];
  const mat = kitMaterial({ rough: 0.38, metal: 0.15, rim: 0.5 });
  const g = new THREE.Group(), tilt = new THREE.Group(), gun = new THREE.Group();
  tilt.add(mesh(roverBody(c), mat));
  const barrel = mesh(roverGun(c), mat); gun.add(barrel); gun.position.set(0.22, 0.92, 0);
  tilt.add(gun); const sc = new THREE.Group(); sc.scale.setScalar(1.3); sc.add(tilt); g.add(sc);
  g.userData = { tilt, gun, barrel, mat, c };
  return g;
}

export function makeDrone(color = 0x6dffc4) {
  const geo = once('drone' + color, k => {
    k.add(sph(0.3, 18, 14), 0xf7f8ff, { s: [1.05, 0.9, 1] });
    k.add(sph(0.25, 16, 12), 0x151a30, { p: [0.12, 0.01, 0], s: [1, 0.72, 1] });
    for (const s of [-1, 1]) {
      k.add(rbox(0.05, 0.12, 0.07, 0.02), color, { p: [0.365, 0.03, s * 0.09], glow: 4 });
      k.add(rbox(0.34, 0.05, 0.26, 0.02), color, { p: [-0.05, 0.02, s * 0.4], r: [s * -0.35, 0, 0], glow: 0.6 });
    }
    k.add(tor(0.2, 0.03, 6, 20), color, { p: [0, -0.3, 0], r: [H, 0, 0], glow: 3 });
    k.add(cone(0.07, 0.16, 8), 0xffc928, { p: [0, 0.33, 0] });
  });
  const mat = kitMaterial({ rough: 0.3, rim: 0.6 });
  const g = new THREE.Group(); const m = mesh(geo, mat); g.add(m); g.scale.setScalar(1.25);
  g.userData = { mat, m };
  return g;
}

// ---------------------------------------------------------------- foes
// `mat` colour marks the science property; shape marks it too.
export const MAT_COL = { 0: 0x596070, 1: 0xff3b4e, 2: 0x2f7bff, 3: 0xa9b4c6, 4: 0xffa63d, 5: 0x8fe3ff, 6: 0x2f6bff, 7: 0xa45cff, 8: 0x39ff88 };
const GLITCH = 0x35294f, GLITCH2 = 0x54407e, EYE = 0xff3df0;

function emblem(k, mat, y, s = 1) {
  const c = MAT_COL[mat];
  if (mat === 1) k.add(cone(0.2 * s, 0.36 * s, 4), c, { p: [0, y + 0.15 * s, 0], glow: 1.6 }); // N: spike up
  else if (mat === 2) k.add(tor(0.15 * s, 0.065 * s, 8, 18), c, { p: [0, y + 0.08 * s, 0], r: [H, 0, 0], glow: 1.8 }); // S: ring
  else if (mat === 3) k.add(box(0.26 * s, 0.2 * s, 0.26 * s), c, { p: [0, y + 0.08 * s, 0], r: [0, 0.6, 0] });
  else if (mat === 4) { k.add(cyl(0.05 * s, 0.05 * s, 0.3 * s, 6), 0xd9822b, { p: [0, y + 0.12 * s, 0] }); k.add(sph(0.11 * s, 10, 8), c, { p: [0, y + 0.3 * s, 0], glow: 3 }); }
  else if (mat === 5) for (let i = 0; i < 3; i++) k.add(cone(0.1 * s, 0.4 * s, 5), c, { p: [Math.cos(i * 2.1) * 0.12 * s, y + 0.15 * s, Math.sin(i * 2.1) * 0.12 * s], r: [Math.sin(i * 2.1) * 0.5, 0, -Math.cos(i * 2.1) * 0.5], glow: 0.8 });
  else if (mat === 6) k.add(lathe([[0, 0.42], [0.08, 0.26], [0.17, 0.12], [0.14, 0.02], [0, -0.02]].reverse().map(p => [p[0] * s, p[1] * s]), 12), 0x4fa8ff, { p: [0, y, 0], glow: 0.9 });
  else if (mat === 7) k.add(oct(0.17 * s), c, { p: [0, y + 0.2 * s, 0], s: [1, 1.5, 1], glow: 2 });
  else if (mat === 0) k.add(tor(0.16 * s, 0.08 * s, 8, 14), 0x23252e, { p: [0, y + 0.05 * s, 0], r: [H, 0, 0] });
}
const shellCol = mat => (mat === 0 ? 0x3a3d48 : mat === 6 ? 0x3f8cff : MAT_COL[mat]);

function eyes(k, x, y, sp, r = 0.08, col = EYE) {
  for (const s of [-1, 1]) k.add(sph(r, 10, 8), col, { p: [x, y, s * sp], glow: 4, s: [0.6, 1.2, 1] });
}

export function foeGeo(type, mat) {
  return once(`f${type}${mat}`, k => {
    const c = shellCol(mat);
    if (type === 'mite') {
      k.add(hemi(0.46, 16, 8), c, { p: [0, 0.32, 0], s: [1.1, 0.95, 1] });
      k.add(cyl(0.47, 0.36, 0.16, 16), GLITCH, { p: [0, 0.26, 0], s: [1.1, 1, 1] });
      k.add(sph(0.2, 12, 8), 0x120d20, { p: [0.36, 0.46, 0], s: [0.7, 0.8, 1.4] });
      eyes(k, 0.49, 0.48, 0.12, 0.07);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.add(cone(0.06, 0.4, 5), GLITCH, { p: [-0.25 + i * 0.25, 0.16, s * 0.42], r: [s * 2.5, 0, 0] });
      emblem(k, mat, 0.72, 0.9);
    } else if (type === 'spitter') {
      k.add(sph(0.5, 18, 14), GLITCH2, { p: [0, 1.0, 0] });
      k.add(hemi(0.56, 18, 8), c, { p: [0, 1.08, 0] });
      k.add(cyl(0.16, 0.22, 0.6, 12), DARK, { p: [0.55, 0.95, 0], r: [0, 0, -H] });
      k.add(tor(0.17, 0.05, 6, 14), c, { p: [0.85, 0.95, 0], r: [0, H, 0], glow: 1.5 });
      k.add(sph(0.1, 8, 6), EYE, { p: [0.86, 0.95, 0], glow: 4 });
      eyes(k, 0.42, 1.22, 0.24, 0.08);
      k.add(cone(0.3, 0.5, 10), GLITCH, { p: [0, 0.42, 0], r: [Math.PI, 0, 0] });
      for (const s of [-1, 1]) k.add(rbox(0.5, 0.08, 0.4, 0.03), c, { p: [-0.1, 1.0, s * 0.62], r: [s * 0.4, 0, 0] });
      emblem(k, mat, 1.6);
    } else if (type === 'charger') {
      k.add(rbox(1.5, 0.75, 1.15, 0.25, 3), GLITCH2, { p: [0, 0.75, 0] });
      k.add(rbox(1.0, 0.4, 1.25, 0.16), c, { p: [-0.15, 1.12, 0] });
      k.add(rbox(0.4, 0.7, 1.4, 0.14), c, { p: [0.75, 0.72, 0], r: [0, 0, -0.25] });
      for (const s of [-1, 1]) {
        k.add(cone(0.14, 0.7, 8), 0xf2ead8, { p: [1.15, 0.85, s * 0.45], r: [0, 0, -1.25] });
        for (const x of [-0.45, 0.4]) k.add(cyl(0.26, 0.26, 0.24, 12), DARK, { p: [x, 0.28, s * 0.6], r: [H, 0, 0] });
      }
      k.add(box(0.1, 0.14, 0.7), EYE, { p: [0.97, 0.98, 0], glow: 4 });
      emblem(k, mat, 1.32, 1.3);
    } else if (type === 'mortar') {
      k.add(cyl(0.7, 0.85, 0.5, 8), GLITCH2, { p: [0, 0.5, 0] });
      k.add(cyl(0.74, 0.74, 0.16, 8), c, { p: [0, 0.72, 0] });
      for (let i = 0; i < 4; i++) { const a = i * H + 0.78; k.add(rbox(0.5, 0.4, 0.36, 0.1), DARK, { p: [Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7], r: [0, -a, 0] }); }
      k.push(0, 0.85, 0, 0, 1, 0, -0.6);
      k.add(cyl(0.34, 0.4, 1.0, 14), c, { p: [0, 0.4, 0] });
      k.add(tor(0.34, 0.08, 8, 16), DARK, { p: [0, 0.9, 0], r: [H, 0, 0] });
      k.add(cyl(0.25, 0.25, 0.05, 12), EYE, { p: [0, 0.91, 0], glow: 3 });
      k.pop();
      eyes(k, 0.76, 0.5, 0.22, 0.09);
      k.push(-0.5, 0, 0); emblem(k, mat, 0.85, 1.1); k.pop();
    }
  });
}

// Cored foes: a chassis plus a separate floating core and shell.
export function guardGeo(type, wi) {
  return once(`g${type}${wi}`, k => {
    const acc = [0x7bd66b, 0xffb02e, 0x7fd4ff, 0xc08bff][wi], body = [0x3b3358, 0x3a3440, 0x34405e, 0x2e2850][wi];
    if (type === 'guard') {
      k.add(lathe([[0, 0.25], [0.5, 0.3], [0.85, 0.6], [0.95, 0.95], [0.8, 1.15], [0.55, 1.2], [0, 1.2]], 20), body, { top: 0x6a5a9a });
      k.add(tor(0.93, 0.08, 8, 28), acc, { p: [0, 0.95, 0], r: [H, 0, 0], glow: 0.5 });
      k.add(rbox(0.3, 0.36, 0.95, 0.12), 0x120d20, { p: [0.82, 0.78, 0] });
      eyes(k, 0.98, 0.8, 0.22, 0.1, 0xffd23f);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI; k.add(sph(0.24, 10, 8), DARK, { p: [Math.cos(a) * 0.7, 0.25, Math.sin(a) * 0.7] }); }
      for (let i = 0; i < 4; i++) { const a = i * H + H / 2; k.add(box(0.12, 0.7, 0.16), acc, { p: [Math.cos(a) * 0.62, 1.45, Math.sin(a) * 0.62], r: [0, -a, 0.25], order: 'YZX' }); }
    } else if (type === 'brute') {
      for (const s of [-1, 1]) {
        k.add(rbox(0.9, 0.5, 0.7, 0.15), DARK, { p: [0.1, 0.25, s * 0.65] });
        k.add(rbox(0.5, 0.8, 0.5, 0.12), body, { p: [0, 0.8, s * 0.6] });
        k.add(sph(0.55, 14, 10), acc, { p: [0, 2.0, s * 1.25] });
        k.add(rbox(0.6, 1.0, 0.6, 0.18), body, { p: [0.15, 1.35, s * 1.4] });
        k.add(rbox(0.8, 0.65, 0.75, 0.2), DARK, { p: [0.3, 0.8, s * 1.42] });
      }
      k.add(rbox(1.4, 1.3, 1.9, 0.35, 3), body, { p: [0, 1.75, 0], top: 0x6a5a9a });
      k.add(rbox(0.7, 0.5, 0.9, 0.15), DARK, { p: [0.45, 2.6, 0] });
      k.add(box(0.1, 0.13, 0.65), EYE, { p: [0.81, 2.62, 0], glow: 4 });
      k.add(tor(0.42, 0.09, 8, 20), acc, { p: [0.7, 1.7, 0], r: [0, H, 0], glow: 0.6 });
    } else if (type === 'vault') {
      k.add(cyl(1.0, 1.25, 0.5, 6), body, { p: [0, 0.25, 0] });
      k.add(cyl(0.6, 0.85, 0.9, 6), 0x4a4080, { p: [0, 0.95, 0] });
      k.add(cyl(0.95, 0.6, 0.3, 6), acc, { p: [0, 1.5, 0], glow: 0.3 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.add(cone(0.14, 0.9, 4), 0xe8d9ff, { p: [Math.cos(a) * 0.95, 0.9, Math.sin(a) * 0.95], glow: 0.4 }); }
    }
  });
}
export const CORE_Y = { guard: 1.85, brute: 3.55, vault: 2.4, boss: 6.2 };

export function coreGeo() { return once('core', k => { k.add(new THREE.IcosahedronGeometry(0.5, 0), 0xffffff, { glow: 1.6, flat: true }); }); }
export function coreRingGeo() { return once('coreRing', k => { k.add(tor(0.78, 0.045, 6, 32), 0xffffff, { glow: 2 }); }); }

export function shellGeo(sh, n = 6, R = 1.25) {
  return once(`sh${sh}/${n}`, k => {
    const c = MAT_COL[sh];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      k.push(Math.cos(a) * R, n > 6 ? (i % 2) * 0.9 - 0.3 : 0, Math.sin(a) * R, -a);
      if (sh === 1 || sh === 2) { // horseshoe-ish magnet plates
        k.add(rbox(0.22, 1.0, 0.8, 0.08), c, { glow: 0.35 });
        k.add(box(0.26, 0.2, 0.84), 0xf4f4f4, { p: [0, sh === 1 ? 0.5 : -0.5, 0] });
        if (sh === 1) k.add(cone(0.2, 0.4, 4), c, { p: [0, 0.8, 0], glow: 1 }); else k.add(tor(0.16, 0.06), c, { p: [0, 0.72, 0], r: [0, H, 0], glow: 1 });
      } else if (sh === 3) {
        k.add(rbox(0.25, 1.1, 0.95, 0.06), c);
        for (const y of [-0.35, 0.35]) for (const z of [-0.3, 0.3]) k.add(sph(0.07, 6, 4), DARK, { p: [0.14, y, z] });
      } else if (sh === 4) {
        for (let j = 0; j < 4; j++) k.add(tor(0.3, 0.07, 6, 14), 0xe08a3a, { p: [0, -0.45 + j * 0.3, 0], r: [H, 0, 0], glow: 0.5 });
        k.add(sph(0.16, 8, 6), 0xfff0a0, { p: [0, 0.85, 0], glow: 4 });
      } else if (sh === 5) {
        k.add(oct(0.6), c, { s: [0.45, 1.5, 0.9], glow: 0.45, flat: true, r: [0.2 * (i % 2 ? 1 : -1), 0, 0.15] });
        k.add(oct(0.35), 0xd8f6ff, { p: [0.1, -0.5, 0.45], s: [0.5, 1.4, 0.8], glow: 0.4, flat: true });
      } else if (sh === 6) {
        k.add(sph(0.5, 14, 10), 0x3f8cff, { s: [0.5, 1.1, 1], glow: 0.5, p: [0, (i % 2) * 0.3 - 0.15, 0] });
        k.add(sph(0.16, 8, 6), 0xbfe4ff, { p: [0.2, 0.75, 0.2], glow: 1 });
      } else if (sh === 7) {
        k.add(oct(0.62), 0x2a1650, { s: [0.4, 1.6, 1], flat: true, top: 0x8a4ae0, glow: 0.35 });
        k.add(oct(0.2), 0xe0b0ff, { p: [0.26, 0, 0], glow: 3, s: [1, 1.8, 1] });
      } else if (sh === 8) {
        for (let j = 0; j < 3; j++) for (let l = 0; l < 2; l++) if ((i + j + l) % 3) k.add(box(0.08, 0.26, 0.46), (i + j) % 2 ? c : 0x0f5132, { p: [0, -0.4 + j * 0.4, -0.28 + l * 0.56 + (j % 2) * 0.1], glow: (i + j) % 2 ? 0.7 : 0.1 });
      }
      k.pop();
    }
  });
}

// ---------------------------------------------------------------- bosses
export function bossModel(wi) {
  const mat = kitMaterial({ rough: 0.42, metal: 0.25, rim: 0.7, rimColor: [0xffc0a0, 0xffd090, 0xa0e0ff, 0xd0b0ff][wi] });
  const g = new THREE.Group(), body = new THREE.Group(), spin = new THREE.Group(), spin2 = new THREE.Group();
  g.add(body); body.add(spin, spin2);
  const part = (name, f, parent = body) => { const m = mesh(once(`b${wi}${name}`, f), mat); parent.add(m); return m; };
  if (wi === 0) { // Lodestone stag: a walking horseshoe magnet with antlers
    part('b', k => {
      k.add(rbox(3.6, 1.9, 2.3, 0.7, 3), 0xe9e2d0, { p: [0, 3.0, 0] });
      k.add(rbox(2.4, 0.5, 2.5, 0.2), 0xd8344a, { p: [-0.3, 3.5, 0] });
      k.add(rbox(1.2, 2.0, 1.2, 0.4), 0xe9e2d0, { p: [1.6, 4.0, 0], r: [0, 0, -0.5] });
      k.add(rbox(1.9, 1.1, 1.3, 0.4, 3), 0xf5efe0, { p: [2.5, 4.9, 0] });
      k.add(rbox(0.7, 0.7, 1.0, 0.25), DARK, { p: [3.4, 4.7, 0] });
      eyes(k, 3.0, 5.15, 0.62, 0.17, 0x40f0ff);
      for (const s of [-1, 1]) {
        const col = s < 0 ? MAT_COL[1] : MAT_COL[2];
        k.push(2.2, 5.3, s * 0.5, 0, 1, s * 0.6, 0.2);
        k.add(cyl(0.16, 0.22, 2.2, 8), col, { p: [0, 1.0, 0], glow: 0.3 });
        k.add(cyl(0.12, 0.16, 1.3, 8), col, { p: [0.5, 1.5, 0], r: [0, 0, -0.8], glow: 0.3 });
        k.add(cyl(0.12, 0.16, 1.2, 8), col, { p: [-0.45, 1.2, 0], r: [0, 0, 0.8], glow: 0.3 });
        k.add(box(0.36, 0.4, 0.36), 0xffffff, { p: [0, 2.2, 0] }); k.add(box(0.3, 0.34, 0.3), 0xffffff, { p: [0.98, 1.95, 0], r: [0, 0, -0.8] }); k.add(box(0.3, 0.34, 0.3), 0xffffff, { p: [-0.9, 1.62, 0], r: [0, 0, 0.8] });
        k.pop();
        for (const x of [-1.2, 1.1]) { k.add(cap(0.36, 1.5), 0x4a4460, { p: [x, 1.5, s * 0.8] }); k.add(cyl(0.45, 0.55, 0.6, 10), x > 0 ? MAT_COL[1] : MAT_COL[2], { p: [x, 0.3, s * 0.8] }); }
      }
      for (let i = 0; i < 5; i++) k.add(ico(0.5, 1), 0x6cc56a, { p: [-1.4 + i * 0.6, 4.0, Math.sin(i * 2) * 0.6], flat: true, jit: 0.2 });
    });
    spin.position.set(-0.4, 4.6, 0);
    part('s', k => { for (let i = 0; i < 6; i++) { const a = i * 1.047; k.add(oct(0.3), i % 2 ? MAT_COL[1] : MAT_COL[2], { p: [Math.cos(a) * 2.6, Math.sin(i * 3) * 0.4 - 1.4, Math.sin(a) * 2.6], glow: 1.5, s: [1, 1.6, 1] }); } }, spin);
  } else if (wi === 1) { // Ohmega dynamo
    part('b', k => {
      k.add(cyl(2.3, 2.8, 1.0, 12), 0x3a3440, { p: [0, 0.7, 0] });
      for (let i = 0; i < 6; i++) { const a = i * 1.047; k.add(rbox(1.4, 0.8, 1.0, 0.2), DARK, { p: [Math.cos(a) * 2.5, 0.4, Math.sin(a) * 2.5], r: [0, -a, 0] }); }
      k.add(cyl(1.5, 1.9, 2.6, 16), 0xc9772e, { p: [0, 2.4, 0], top: 0xf0a04a });
      for (let i = 0; i < 6; i++) k.add(tor(1.82 - i * 0.06, 0.13, 8, 28), 0xffc070, { p: [0, 1.5 + i * 0.36, 0], r: [H, 0, 0], glow: 0.25 });
      k.add(cyl(0.5, 0.9, 1.6, 12), STEEL, { p: [0, 4.4, 0] });
      k.add(tor(1.3, 0.42, 12, 32), 0xd7deea, { p: [0, 5.0, 0], r: [H, 0, 0] });
      k.add(rbox(0.6, 0.9, 1.8, 0.2), 0x15121c, { p: [1.85, 2.6, 0] });
      eyes(k, 2.18, 2.65, 0.45, 0.24, 0x40f0ff);
      for (const s of [-1, 1]) { k.add(cyl(0.3, 0.4, 2.4, 10), 0x3a3440, { p: [0, 3.4, s * 2.5], r: [s * 0.5, 0, 0] }); k.add(sph(0.5, 14, 10), 0x7ff6ff, { p: [0, 4.6, s * 3.1], glow: 3 }); }
    });
    spin.position.y = 2.6;
    part('s', k => { k.add(tor(3.3, 0.12, 6, 48), 0xffb02e, { r: [H, 0, 0], glow: 1.5 }); for (let i = 0; i < 8; i++) k.add(box(0.5, 0.7, 0.5), 0x3a3440, { p: [Math.cos(i * 0.785) * 3.3, 0, Math.sin(i * 0.785) * 3.3], r: [0, -i * 0.785, 0] }); }, spin);
  } else if (wi === 2) { // twin furnace golem, half frost half fire
    part('b', k => {
      for (const s of [-1, 1]) {
        const col = s < 0 ? 0x8fdcff : 0x4a3a44, gl = s < 0 ? 0.35 : 0;
        k.add(rbox(1.5, 1.8, 1.3, 0.3), col, { p: [0, 0.9, s * 1.0], glow: gl });
        k.add(rbox(2.6, 2.8, 1.9, 0.5, 3), col, { p: [0, 3.2, s * 0.92], glow: gl, top: s < 0 ? 0xe0f8ff : 0x7a4a44 });
        k.add(ico(1.15, 0), s < 0 ? 0xbfeeff : 0x3a2c34, { p: [0, 4.6, s * 2.3], flat: true, glow: gl, jit: 0.3 });
        k.add(rbox(1.3, 2.2, 1.2, 0.3), col, { p: [0.3, 3.0, s * 2.75], glow: gl });
        k.add(ico(0.95, 1), s < 0 ? 0xd8f6ff : 0xff6a2a, { p: [0.5, 1.6, s * 2.8], flat: true, glow: s < 0 ? 0.6 : 2.2 });
        for (let i = 0; i < 3; i++) k.add(cone(0.35, 1.6 + (i % 2), 5), s < 0 ? 0xd8f6ff : 0xff8a3a, { p: [-0.6 + i * 0.6, 5.9, s * (2.0 + i * 0.3)], r: [s * 0.35, 0, (i - 1) * -0.3], glow: s < 0 ? 0.6 : 2.5 });
        k.add(box(0.2, 0.3, 0.6), s < 0 ? 0x40f0ff : 0xffd040, { p: [1.02, 5.15, s * 0.42], glow: 5, r: [s * 0.3, 0, 0] });
      }
      k.add(rbox(1.7, 1.3, 1.9, 0.35), 0x2c3048, { p: [0.15, 5.1, 0] });
      for (let i = 0; i < 4; i++) k.add(box(0.1, 0.18, 1.2), 0xff7a2a, { p: [1.31, 2.5 + i * 0.45, 0.95], glow: 3 });
      k.add(oct(0.6), 0xffffff, { p: [1.35, 3.4, 0], glow: 2.5 });
    });
    spin.position.y = 3;
    part('s', k => { for (let i = 0; i < 8; i++) { const a = i * 0.785; k.add(oct(0.35), i % 2 ? 0x8fe3ff : 0xff7a2a, { p: [Math.cos(a) * 4, Math.sin(i * 2.3), Math.sin(a) * 4], glow: 2, flat: true }); } }, spin);
  } else { // eclipse engine: a black sun in gimbals
    part('b', k => {
      k.add(cyl(1.6, 2.4, 0.8, 8), 0x2e2850, { p: [0, 0.4, 0] });
      k.add(cyl(0.5, 1.0, 1.6, 8), 0xc9a24a, { p: [0, 1.5, 0] });
      k.add(sph(1.7, 32, 24), 0x0c0818, { p: [0, 4.0, 0] });
      k.add(tor(1.78, 0.09, 8, 48), 0xffd890, { p: [0, 4.0, 0], r: [0, H, 0], glow: 5 });
      k.add(sph(0.5, 16, 12), 0xffe9b0, { p: [1.5, 4.0, 0], glow: 5, s: [0.5, 1, 1] });
      k.add(sph(0.26, 12, 8), 0x0c0818, { p: [1.72, 4.0, 0], s: [0.4, 1.5, 0.7] });
      for (let i = 0; i < 4; i++) { const a = i * H + 0.78; k.add(cone(0.4, 2.6, 4), 0x4a3c88, { p: [Math.cos(a) * 2.1, 1.6, Math.sin(a) * 2.1], flat: true }); }
    });
    spin.position.y = 4; spin2.position.y = 4;
    part('s', k => { k.add(tor(2.5, 0.13, 8, 56), 0xe0b85a, { glow: 0.5 }); for (let i = 0; i < 12; i++) { const a = i * 0.5236; k.add(cone(0.16, 0.8, 4), 0xffd890, { p: [Math.cos(a) * 3.0, Math.sin(a) * 3.0, 0], r: [0, 0, a - H], glow: 2.5 }); } }, spin);
    part('t', k => { k.add(tor(3.5, 0.08, 6, 64), 0xc08bff, { r: [H, 0, 0], glow: 2 }); for (let i = 0; i < 3; i++) k.add(oct(0.4), 0xf0e0ff, { p: [Math.cos(i * 2.09) * 3.5, 0, Math.sin(i * 2.09) * 3.5], glow: 2, s: [1, 1.6, 1] }); }, spin2);
  }
  g.userData = { body, spin, spin2, mat };
  return g;
}

export function relayGeo(on) {
  return once('relay' + on, k => {
    const c = on ? 0x6dffc4 : 0xff3df0;
    k.add(cyl(0.9, 1.1, 0.4, 8), 0x39405a, { p: [0, 0.2, 0] });
    k.add(cyl(0.25, 0.4, 2.2, 8), 0xcfd6e6, { p: [0, 1.4, 0] });
    for (let i = 0; i < 3; i++) k.add(tor(0.55 - i * 0.1, 0.06, 6, 20), c, { p: [0, 1.0 + i * 0.55, 0], r: [H, 0, 0], glow: 2.5 });
    k.add(rbox(0.7, 0.5, 0.1, 0.04), 0x101828, { p: [0, 1.3, 0.42], r: [-0.4, 0, 0] });
    k.add(box(0.5, 0.06, 0.05), c, { p: [0, 1.36, 0.48], glow: 3 }); k.add(box(0.34, 0.06, 0.05), c, { p: [-0.08, 1.24, 0.53], glow: 3 });
  });
}
export function couplerGeo(on) {
  return once('coup' + on, k => {
    k.add(rbox(1.3, 0.5, 0.9, 0.12), on ? 0xe08a3a : 0xffc23d, { p: [0, 0.45, 0], glow: on ? 0.5 : 0.25 });
    for (const s of [-1, 1]) k.add(cyl(0.16, 0.16, 0.5, 10), 0xfff0c0, { p: [s * 0.85, 0.45, 0], r: [0, 0, H], glow: on ? 3 : 0.3 });
    for (let i = -1; i <= 1; i++) k.add(box(0.14, 0.54, 0.94), 0x2a2230, { p: [i * 0.36, 0.45, 0] });
  });
}
export function pickupGeo(kind) {
  return once('pk' + kind, k => {
    if (kind === 'heal') { k.add(rbox(0.7, 0.24, 0.24, 0.06), 0x5dffa0, { glow: 2 }); k.add(rbox(0.24, 0.7, 0.24, 0.06), 0x5dffa0, { glow: 2 }); }
    else k.add(oct(0.24), 0x6df0ff, { glow: 2.5, s: [1, 1.4, 1] });
  });
}
