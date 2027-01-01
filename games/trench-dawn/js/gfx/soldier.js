// Sculpted, skinned infantrymen and the procedural poses that move them.
// Models face -z. +x is the soldier's right.
import * as THREE from 'three';
import { Sculpt, surface, euler } from './sdf.js';
import { litMaterial } from './shade.js';
import { vnoise } from '../layout.js';
import { clamp, damp, lerp } from '../rng.js';

export const B = { hips: 0, spine: 1, chest: 2, head: 3, uaL: 4, faL: 5, haL: 6, uaR: 7, faR: 8, haR: 9, thL: 10, shL: 11, ftL: 12, thR: 13, shR: 14, ftR: 15, tail: 16 };
const J = [
  [0, 0.98, 0, -1], [0, 1.12, 0, 0], [0, 1.3, 0, 1], [0, 1.53, 0, 2],
  [-0.2, 1.44, 0, 2], [-0.27, 1.17, 0.01, 4], [-0.31, 0.93, -0.03, 5],
  [0.2, 1.44, 0, 2], [0.27, 1.17, 0.01, 7], [0.31, 0.93, -0.03, 8],
  [-0.1, 0.95, 0, 0], [-0.11, 0.52, -0.01, 10], [-0.11, 0.09, 0.02, 11],
  [0.1, 0.95, 0, 0], [0.11, 0.52, -0.01, 13], [0.11, 0.09, 0.02, 14],
  [0, 0.95, 0.05, 0],
];
const P = i => J[i].slice(0, 3);

const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

function sculptBody(kind, fine = false) {
  const s = new Sculpt();
  const foe = kind === 'foe', off = kind === 'officer';
  const coat = hex(foe ? 0x5d625c : off ? 0x665c42 : 0x5f5439);
  const dark = coat.map(v => v * 0.78);
  const web = hex(foe ? 0x2a2420 : off ? 0x33261c : 0x6f654c);
  const skin = hex(0x8e705e);
  const puttee = hex(foe ? 0x1e1c1a : off ? 0x4a2e1a : 0x5a5038);
  const boot = hex(0x1f1a15);
  const C = (bone, o = {}) => ({ bone, col: coat, mat: 0, ...o });

  // Torso
  s.ball([0, 1.0, 0], [0.165, 0.13, 0.12], C(B.hips, { k: 0.05 }));
  s.ball([0, 1.15, 0], [0.155, 0.16, 0.115], C(B.spine, { k: 0.06 }));
  s.ball([0, 1.32, -0.005], [0.175, 0.165, 0.125], C(B.chest, { k: 0.07 }));
  for (const sd of [-1, 1]) s.limb([sd * 0.05, 1.465, 0.01], [sd * 0.185, 1.425, 0.005], 0.06, 0.058, C(B.chest, { k: 0.06 }));
  // Collar
  s.cyl([0, 1.515, 0.005], 0.085, 0.075, 0.035, C(B.chest, { col: dark, k: 0.02 }));
  if (!foe && !off) {
    // Shoulder straps.
    for (const sd of [-1, 1]) s.limb([sd * 0.09, 1.515, 0.01], [sd * 0.19, 1.478, 0.01], 0.016, 0.016, C(B.chest, { col: dark, k: 0.01 }));
  }
  // Coat skirt: split influence between thighs and a tail bone.
  const hem = off ? 0.78 : kind === 'hurt' ? 0.8 : 0.56;
  for (const sd of [-1, 1]) {
    const th = sd < 0 ? B.thL : B.thR;
    s.limb([sd * 0.07, 0.98, -0.01], [sd * 0.12, hem + 0.06, -0.03], 0.125, hem > 0.7 ? 0.11 : 0.13, C(th, { k: 0.06 }));
  }
  s.limb([0, 1.0, 0.04], [0, hem + 0.1, 0.07], 0.115, hem > 0.7 ? 0.11 : 0.125, C(B.tail, { k: 0.07 }));
  s.trim((x, y, z) => hem - y + 0.02 * Math.sin(x * 30 + z * 20));

  // Legs
  for (const sd of [-1, 1]) {
    const th = sd < 0 ? B.thL : B.thR, sh = th + 1, ft = th + 2;
    s.limb(P(th), P(sh), 0.085, 0.062, C(th, { col: dark, k: 0.03 }));
    s.limb(P(sh), P(ft), foe || off ? 0.062 : 0.058, 0.045, { bone: sh, col: puttee, mat: foe || off ? 9 : 0, k: 0.02 });
    s.ball([sd * 0.11, 0.4, 0.025], [0.058, 0.09, 0.06], { bone: sh, col: puttee, mat: foe || off ? 9 : 0, k: 0.03 });
    s.limb([sd * 0.11, 0.05, 0.04], [sd * 0.115, 0.045, -0.14], 0.05, 0.045, { bone: ft, col: boot, mat: 9, k: 0.03 });
  }
  // Arms
  for (const sd of [-1, 1]) {
    const ua = sd < 0 ? B.uaL : B.uaR, fa = ua + 1, ha = ua + 2;
    s.limb(P(ua), P(fa), 0.058, 0.05, C(ua, { k: 0.04 }));
    s.limb(P(fa), [sd * 0.305, 0.96, -0.025], 0.05, 0.042, C(fa, { k: 0.025 }));
    s.limb([sd * 0.303, 0.985, -0.02], [sd * 0.306, 0.955, -0.026], 0.046, 0.046, C(fa, { col: dark, k: 0.005 }));
    s.ball([sd * 0.315, 0.895, -0.035], [0.024, 0.05, 0.04], { bone: ha, col: skin.map(v => v * 0.8), mat: 1, k: 0.015 });
    s.limb([sd * 0.305, 0.91, -0.06], [sd * 0.3, 0.87, -0.085], 0.016, 0.013, { bone: ha, col: skin, mat: 1, k: 0.01 });
  }
  // Neck and head
  if (fine) s.limb([0, 1.49, 0.012], [0, 1.54, 0.008], 0.046, 0.044, { bone: B.head, col: skin.map(v => v * 0.8), mat: 1, k: 0.02 });
  else {
  s.limb([0, 1.5, 0.01], [0, 1.58, 0], 0.052, 0.05, { bone: B.head, col: skin, mat: 1, k: 0.02 });
  const H = (o = {}) => ({ bone: B.head, col: skin, mat: 1, k: 0.02, ...o });
  s.ball([0, 1.668, 0.008], [0.076, 0.096, 0.094], H());
  s.ball([0, 1.612, -0.028], [0.058, 0.058, 0.064], H({ k: 0.035 }));
  s.ball([0, 1.578, -0.062], [0.026, 0.02, 0.024], H({ k: 0.02 })); // chin
  for (const sd of [-1, 1]) {
    s.ball([sd * 0.046, 1.648, -0.058], [0.022, 0.018, 0.026], H({ k: 0.02 })); // cheekbone
    s.limb([sd * 0.055, 1.63, 0.0], [sd * 0.03, 1.585, -0.05], 0.016, 0.016, H({ k: 0.02 })); // jaw
  }
  s.limb([0, 1.672, -0.084], [0, 1.642, -0.101], 0.008, 0.012, H({ k: 0.012 }));
  s.limb([-0.042, 1.688, -0.076], [0.042, 1.688, -0.076], 0.012, 0.012, H({ k: 0.018 }));
  const shade = skin.map(v => v * 0.42);
  for (const sd of [-1, 1]) {
    s.ball([sd * 0.077, 1.655, 0.012], [0.011, 0.026, 0.017], H({ k: 0.01 }));
    s.ball([sd * 0.031, 1.67, -0.094], [0.016, 0.011, 0.014], { op: 1, k: 0.01 }); // socket
    s.ball([sd * 0.031, 1.67, -0.082], [0.014, 0.006, 0.012], { op: 2, bone: B.head, col: shade, mat: 1 });
    s.ball([sd * 0.032, 1.69, -0.088], [0.02, 0.005, 0.012], { op: 2, bone: B.head, col: hex(0x3b2d24), mat: 1 });
  }
  s.ball([0, 1.606, -0.092], [0.02, 0.004, 0.02], { op: 2, bone: B.head, col: skin.map((v, i) => v * [0.6, 0.45, 0.45][i]), mat: 1 });
  if (kind === 'old' || off) s.ball([0, 1.619, -0.094], [0.026, 0.007, 0.014], H({ col: hex(0x3a2c22), mat: 0, k: 0.004, bias: 0.01 }));
  // Hair at the back
  s.ball([0, 1.69, 0.03], [0.083, 0.085, 0.085], H({ col: hex(0x2a2019), mat: 0, k: 0.005 }));
  }

  // Equipment
  const W = (bone, o = {}) => ({ bone, col: web, mat: foe || off ? 9 : 4, k: 0.008, bias: 0.012, ...o });
  s.cyl([0, 1.07, 0], 0.172, 0.168, 0.028, W(B.spine, { zs: 0.78 }));
  if (off) {
    // Lapels, pockets and the stain are painted by TUNIC in shade.js.
    for (const sd of [-1, 1]) s.limb([sd * 0.1, 1.512, 0.01], [sd * 0.19, 1.476, 0.01], 0.016, 0.016, C(B.chest, { col: dark, k: 0.01 }));
    if (!fine) s.cyl([0, 1.712, 0.005], 0.083, 0.082, 0.016, { bone: B.head, col: hex(0x8f8676), mat: 0, k: 0.004, zs: 1.17, bias: 0.02, m: euler(0.12, 0, 0.1) });
  } else {
    for (const sd of [-1, 1]) {
      s.limb([sd * 0.1, 1.08, -0.125], [sd * 0.11, 1.36, -0.125], 0.02, 0.02, W(B.chest));
      s.limb([sd * 0.11, 1.36, -0.125], [sd * 0.12, 1.5, -0.02], 0.02, 0.02, W(B.chest));
      s.limb([sd * 0.12, 1.5, -0.02], [sd * 0.1, 1.42, 0.12], 0.02, 0.02, W(B.chest));
      s.limb([sd * 0.1, 1.42, 0.12], [-sd * 0.08, 1.1, 0.125], 0.018, 0.018, W(B.spine));
      for (let i = 0; i < 2; i++) s.box([sd * (0.075 + i * 0.07), 1.1 + (i ? 0 : 0.005), -0.15 + i * 0.035], [0.032, 0.045, 0.03], 0.012, W(B.spine, { m: euler(0, -sd * i * 0.6, 0) }));
    }
    if (!foe) {
      // Haversack, respirator bag on the chest, water bottle, entrenching tool.
      s.box([0, 1.3, 0.175], [0.13, 0.13, 0.055], 0.035, W(B.chest, { col: hex(0x6f6548), k: 0.02 }));
      s.limb([-0.15, 1.46, 0.17], [0.15, 1.46, 0.17], 0.05, 0.05, W(B.chest, { col: hex(0x4b4636), mat: 0 }));
      s.box([-0.19, 0.98, 0.06], [0.03, 0.08, 0.06], 0.025, W(B.hips, { col: hex(0x4d4a3c) }));
      s.box([0.06, 0.95, 0.16], [0.08, 0.07, 0.025], 0.02, W(B.hips, { col: hex(0x6f6548) }));
    } else {
      s.cyl([0.17, 0.98, 0.08], 0.055, 0.055, 0.12, W(B.hips, { col: hex(0x4a4d48), mat: 2 }));
      s.box([-0.1, 1.0, 0.15], [0.1, 0.08, 0.04], 0.03, W(B.hips, { col: hex(0x55503f), mat: 4 }));
    }
  }
  return s;
}

// ---------- faces ----------
// A finer head for the men seen up close. Features are painted in the
// shader (see FACE in shade.js) so they stay crisp.
function sculptHead(kind) {
  const s = new Sculpt();
  const skin = hex(kind === 'officer' ? 0x867264 : 0x8a6e5e);
  const H = (o = {}) => ({ bone: B.head, col: skin, mat: 1, k: 0.02, ...o });
  const cut = (c, r, k = 0.012) => s.ball(c, r, { op: 1, k });
  s.limb([0, 1.49, 0.012], [0, 1.6, 0.0], 0.05, 0.048, H());
  s.ball([0, 1.672, 0.012], [0.073, 0.092, 0.092], H());
  s.ball([0, 1.625, -0.03], [0.056, 0.062, 0.06], H({ k: 0.03 }));
  s.ball([0, 1.578, -0.066], [0.022, 0.017, 0.02], H({ k: 0.02 })); // chin
  const gaunt = kind === 'officer' || kind === 'old' ? 1 : 0.6;
  for (const sd of [-1, 1]) {
    s.limb([sd * 0.056, 1.625, 0.005], [sd * 0.024, 1.582, -0.058], 0.014, 0.013, H({ k: 0.022 })); // jaw
    s.ball([sd * 0.047, 1.652, -0.06], [0.02, 0.014, 0.022], H({ k: 0.02 })); // cheekbone
    s.ball([sd * 0.075, 1.655, 0.012], [0.01, 0.027, 0.017], H({ k: 0.008 })); // ear
    cut([sd * 0.066, 1.622, -0.062], [0.012 * gaunt + 0.004, 0.018, 0.02], 0.02); // hollow cheek
  }
  s.limb([-0.04, 1.69, -0.078], [0.04, 1.69, -0.078], 0.011, 0.011, H({ k: 0.018 })); // brow
  for (const sd of [-1, 1]) {
    cut([sd * 0.031, 1.671, -0.093], [0.017, 0.011, 0.013], 0.012);
    s.ball([sd * 0.031, 1.67, -0.074], [0.012, 0.008, 0.009], H({ k: 0.004 })); // lid
  }
  s.limb([0, 1.678, -0.086], [0, 1.643, -0.104], 0.007, 0.011, H({ k: 0.012 }));
  for (const sd of [-1, 1]) s.ball([sd * 0.011, 1.64, -0.096], [0.008, 0.007, 0.009], H({ k: 0.006 }));
  s.limb([-0.016, 1.614, -0.089], [0.016, 1.614, -0.089], 0.006, 0.006, H({ k: 0.01 }));
  s.limb([-0.013, 1.604, -0.088], [0.013, 1.604, -0.088], 0.006, 0.006, H({ k: 0.01 }));
  // Cropped hair.
  const hair = hex(kind === 'old' ? 0x4a443c : kind === 'foe' ? 0x5a4a34 : 0x33271e);
  s.ball([0, 1.69, 0.02], [0.076, 0.08, 0.088], H({ k: 0.012 }));
  if (kind === 'officer') {
    // Field dressing wound round the brow.
    const wrap = hex(0x7d7464);
    s.cyl([0, 1.716, 0.012], 0.079, 0.077, 0.017, { bone: B.head, col: wrap, mat: 0, k: 0.004, zs: 1.2, bias: 0.02, round: 0.006, m: euler(0.16, 0, 0.12) });
  }
  return s;
}
function paintHead(kind) {
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  return (c, x, y, z, p) => {
    if (p.mat !== 1) {
      if (kind === 'officer' && c[0] > 0.15) { const d = Math.hypot(x - 0.05, y - 1.722, z + 0.07); const k = ss(0.03, 0.005, d + (vnoise(x * 120, y * 120) - 0.5) * 0.015) * 0.55; return [lerp(c[0], 0.12, k), lerp(c[1], 0.03, k), lerp(c[2], 0.02, k)]; }
      return c;
    }
    // Hair, painted so the hairline stays soft.
    const line = 1.735 - ss(-0.07, 0.06, z) * 0.12 + (vnoise(x * 200, z * 200) - 0.5) * 0.008;
    const hk = ss(line - 0.006, line + 0.012, y) * (Math.abs(x) > 0.07 && y < 1.685 && Math.abs(z - 0.012) < 0.02 ? 0 : 1);
    const hair = hex(kind === 'old' ? 0x4a443c : kind === 'foe' ? 0x5a4a34 : 0x3a2c22);
    const grime = vnoise(x * 60 + 3, y * 60 + z * 40) * 0.6 + vnoise(x * 150, y * 150 - z * 90) * 0.4;
    let k = 0.82 + 0.25 * grime;
    // Stubble and mud on the jaw.
    const jaw = ss(1.64, 1.6, y) * ss(0.0, -0.04, z) * (kind === 'own' ? 0.12 : 0.25);
    k *= 1 - jaw;
    // Hollows under the eyes and cheeks.
    const ax = Math.abs(x);
    k *= 1 - 0.3 * Math.exp(-((ax - 0.032) ** 2) / 0.0003 - ((y - 1.668) ** 2) / 0.00015) * (z < -0.05 ? 1 : 0);
    k *= 1 - 0.15 * Math.exp(-((ax - 0.05) ** 2) / 0.0003 - ((y - 1.625) ** 2) / 0.0003);
    const mud = ss(0.62, 0.75, grime) * (kind === 'officer' ? 0.25 : 0.5);
    const hh = hk;
    return [0, 1, 2].map(i => lerp(lerp(c[i] * k, [0.08, 0.06, 0.045][i], mud), hair[i], hh));
  };
}

function sculptHelmet(kind) {
  const s = new Sculpt();
  if (kind === 'foe') {
    const col = hex(0x4c524c);
    s.ball([0, 0.02, 0], [0.118, 0.115, 0.135], { col, mat: 2 });
    s.cyl([0, -0.035, 0.02], 0.15, 0.122, 0.05, { col, mat: 2, zs: 1.08, k: 0.03 });
    s.box([0, -0.09, -0.16], [0.2, 0.07, 0.09], 0.02, { op: 1, k: 0.02 });
    s.ball([0, -0.06, 0], [0.105, 0.12, 0.12], { op: 1, k: 0.01 });
    s.box([0, -0.2, 0], [0.3, 0.12, 0.3], 0, { op: 1, k: 0.005 });
  } else if (kind === 'cap') {
    const col = hex(0x6b6044);
    s.cyl([0, 0.03, 0], 0.098, 0.125, 0.035, { col, mat: 0, zs: 1.08, round: 0.015 });
    s.ball([0, -0.005, -0.11], [0.08, 0.012, 0.06], { col: hex(0x2a2018), mat: 9, k: 0.01, m: euler(-0.3, 0, 0) });
  } else {
    const col = hex(0x55523c);
    s.ball([0, 0.0, 0], [0.112, 0.085, 0.125], { col, mat: 2 });
    s.cyl([0, -0.005, 0], 0.175, 0.13, 0.012, { col, mat: 2, zs: 1.08, k: 0.02, round: 0.008 });
    s.ball([0, -0.06, 0], [0.1, 0.09, 0.11], { op: 1, k: 0.005 });
  }
  return s;
}

function sculptMask() {
  const s = new Sculpt();
  const col = hex(0x6d6650), o = { col, mat: 9, k: 0.02 };
  s.ball([0, 1.655, -0.02], [0.092, 0.112, 0.108], o);
  s.limb([0, 1.62, -0.1], [0, 1.59, -0.15], 0.035, 0.025, o);
  for (const sd of [-1, 1]) {
    s.ball([sd * 0.038, 1.672, -0.118], [0.026, 0.026, 0.014], { col: hex(0x15181a), mat: 2, k: 0.004, bias: 0.01 });
  }
  s.limb([0, 1.59, -0.15], [0, 1.5, -0.17], 0.018, 0.018, { col: hex(0x3a352a), mat: 9, k: 0.01 });
  s.limb([0, 1.5, -0.17], [0, 1.42, -0.16], 0.018, 0.018, { col: hex(0x3a352a), mat: 9, k: 0.01 });
  return s;
}

// ---------- merged rigid props ----------
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; }
  add(g, m, col, mat = 0, ao = 1) {
    const base = this.p.length / 3;
    const pa = g.attributes.position, na = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const c = typeof col === 'number' ? hex(col) : col;
    for (let k = 0; k < pa.count; k++) {
      v.fromBufferAttribute(pa, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      const cc = typeof c === 'function' ? c(v, k) : c;
      v.fromBufferAttribute(na, k).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(cc[0], cc[1], cc[2]);
      this.s.push(mat, typeof ao === 'function' ? ao(this.p[this.p.length - 3], this.p[this.p.length - 2], this.p[this.p.length - 1]) : ao);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < pa.count; k++) this.i.push(base + k);
    return this;
  }
  box(w, h, d, x, y, z, col, mat = 3, rx = 0, ry = 0, rz = 0, ao = 1) {
    return this.add(BOX, M(x, y, z, rx, ry, rz, w, h, d), col, mat, ao);
  }
  cyl(r0, r1, h, x, y, z, col, mat = 3, rx = 0, ry = 0, rz = 0, seg = 8) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), M(x, y, z, rx, ry, rz), col, mat);
  }
  rod(a, b, r0, r1, col, mat = 3, seg = 6) {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
    const m = new THREE.Matrix4().compose(A.add(Bv).multiplyScalar(0.5), q, ONE);
    return this.add(new THREE.CylinderGeometry(r1, r0, len, seg, 1), m, col, mat);
  }
  ball(r, x, y, z, col, mat = 0, sx = 1, sy = 1, sz = 1) {
    return this.add(SPH, M(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz), col, mat);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 10, 8);
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
export const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// Rifle along -z, origin at the trigger hand.
function rifleGeo(bayonet) {
  const g = new Geo(), wood = 0x4a3020, iron = 0x24262a;
  g.box(0.04, 0.11, 0.26, 0, -0.045, 0.2, wood, 3, 0.12);
  g.box(0.035, 0.05, 0.14, 0, -0.01, 0.04, wood, 3);
  g.box(0.045, 0.055, 0.62, 0, 0.0, -0.32, wood, 3);
  g.box(0.03, 0.07, 0.08, 0, -0.05, -0.1, iron, 2);
  g.cyl(0.016, 0.016, 0.2, 0, 0.035, -0.08, iron, 2, Math.PI / 2);
  g.cyl(0.011, 0.011, 0.3, 0, 0.02, -0.72, iron, 2, Math.PI / 2);
  g.rod([0.01, 0.04, -0.02], [0.06, 0.01, -0.02], 0.007, 0.007, iron, 2);
  g.ball(0.013, 0.06, 0.01, -0.02, iron, 2);
  if (bayonet) g.box(0.006, 0.025, 0.4, 0, -0.01, -1.05, 0x8a8c90, 2);
  return g.build();
}

const cache = {};
function assets(kind, detail) {
  const key = kind + detail;
  if (cache[key]) return cache[key];
  const cell = detail ? (kind === 'officer' ? 0.012 : 0.017) : 0.03;
  const body = surface(sculptBody(kind, detail), cell, {
    blend: 0.045,
    // Hanging folds in the skirt, creases at the elbows and waist.
    noise: (x, y, z) => y > 1.5 || y < 0.45 ? 0 : y < 1.0 && Math.abs(x) < 0.26 ? Math.sin(Math.atan2(x, z) * 9 + y * 4) * 0.006 * (1.05 - y) * 2 : (vnoise(x * 14 + z * 9, y * 22) - 0.5) * 0.007,
    paint: kind === 'hurt' ? (c, x, y, z) => {
      if (Math.abs(x) > 0.2) return c;
      const d = Math.hypot(x + 0.07, (y - (kind === 'hurt' ? 0.75 : 1.17)) * 0.8, (z + 0.1) * 0.7) + (vnoise(x * 30, y * 30) - 0.5) * 0.05;
      const k = Math.min(1, Math.max(0, (0.13 - d) / 0.07)) * 0.85;
      return k > 0 ? [c[0] + (0.07 - c[0]) * k, c[1] + (0.012 - c[1]) * k, c[2] + (0.01 - c[2]) * k] : c;
    } : null,
  });
  const head = detail ? surface(sculptHead(kind), kind === 'officer' ? 0.0045 : 0.006, { paint: paintHead(kind) }) : null;
  return cache[key] = { body, head };
}
function shared(detail) {
  const key = 'shared' + detail;
  if (cache[key]) return cache[key];
  const c = detail ? 0.011 : 0.02;
  return cache[key] = {
    brodie: surface(sculptHelmet('own'), c), stahl: surface(sculptHelmet('foe'), c), cap: surface(sculptHelmet('cap'), c),
    mask: surface(sculptMask(), c), rifle: rifleGeo(false), bayonet: rifleGeo(true),
  };
}

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

export class Soldier {
  constructor(U, kind = 'own', { detail = true, bayonet = false, scale = 1 } = {}) {
    this.kind = kind;
    const A = assets(kind, detail), S = shared(detail);
    this.mat = litMaterial(U, { defines: kind === 'officer' ? { CHARACTER: 1, TUNIC: 1 } : { CHARACTER: 1 } });
    this.propMat = litMaterial(U, { defines: { CHARACTER: 1 }, extra: new THREE.Vector4(-5, 0, 1, 0.5) });
    this.root = new THREE.Group();
    this.root.scale.setScalar(scale);
    this.bones = J.map(([x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; });
    J.forEach(([x, y, z, p], i) => {
      if (p < 0) return;
      this.bones[p].add(this.bones[i]);
      this.bones[i].position.set(x - J[p][0], y - J[p][1], z - J[p][2]);
    });
    this.mesh = new THREE.SkinnedMesh(A.body, this.mat);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.frustumCulled = false;
    this.body = new THREE.Group();
    this.body.add(this.mesh);
    this.root.add(this.body);
    const head = this.bones[B.head];
    if (A.head) {
      this.faceMat = litMaterial(U, { defines: kind === 'old' || kind === 'officer' ? { CHARACTER: 1, FACE: 1, TACHE: 1 } : { CHARACTER: 1, FACE: 1 }, extra: new THREE.Vector4(-5, 0, 1, 0.3) });
      this.faceMat.uniforms.uTint = this.mat.uniforms.uTint;
      this.face = new THREE.Mesh(A.head, this.faceMat); this.face.position.set(0, -1.53, 0); head.add(this.face);
    }
    this.helmet = new THREE.Mesh(kind === 'foe' ? S.stahl : kind === 'officer' ? S.cap : S.brodie, this.propMat);
    this.helmet.position.set(0, kind === 'foe' ? 0.19 : 0.215, 0.0);
    this.helmet.rotation.x = -0.08;
    if (kind === 'officer') this.helmet.visible = false;
    head.add(this.helmet);
    this.mask = new THREE.Mesh(S.mask, this.propMat);
    this.mask.position.set(0, -1.53, 0);
    this.mask.visible = false;
    head.add(this.mask);
    this.rifle = new THREE.Mesh(bayonet ? S.bayonet : S.rifle, this.propMat);
    this.rifle.rotation.order = 'YXZ';
    this.body.add(this.rifle);
    if (kind === 'officer') this.rifle.visible = false;
    this.rest = J.map(([x, y, z, p], i) => {
      const child = J.findIndex(j => j[3] === i);
      return child;
    });
    this.cur = null;
    this.phase = Math.random() * 6;
    this.seed = this.phase * 10;
  }

  // Two-bone IK in body space. `pole` hints where the middle joint bends.
  ik(i0, target, pole) {
    const b0 = this.bones[i0], b1 = this.bones[i0 + 1], b2 = this.bones[i0 + 2];
    const r1 = _c.set(J[i0 + 1][0] - J[i0][0], J[i0 + 1][1] - J[i0][1], J[i0 + 1][2] - J[i0][2]);
    const l1 = r1.length(); r1.normalize();
    const rest1 = r1.clone();
    const rest2 = new THREE.Vector3(J[i0 + 2][0] - J[i0 + 1][0], J[i0 + 2][1] - J[i0 + 1][1], J[i0 + 2][2] - J[i0 + 1][2]);
    const l2 = rest2.length(); rest2.normalize();
    // Parent transform relative to body.
    this.rel(b0.parent, _m);
    const start = b0.position.clone().applyMatrix4(_m);
    const pq = new THREE.Quaternion(); _m.decompose(_v, pq, _a);
    const dir = target.clone().sub(start);
    let d = dir.length();
    d = clamp(d, 0.05, (l1 + l2) * 0.999);
    dir.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const mid = start.clone().addScaledVector(dir, along).addScaledVector(bend, h);
    const end = start.clone().addScaledVector(dir, d);
    const u = mid.clone().sub(start).normalize(), w = end.clone().sub(mid).normalize();
    // Build frames so the twist follows the bend plane.
    const q0 = frame(rest1, this.restBend(i0), u, bend);
    const q1 = frame(rest2, this.restBend(i0), w, bend);
    b0.quaternion.copy(pq).invert().multiply(q0);
    b1.quaternion.copy(q0).invert().multiply(q1);
    return q1;
  }
  restBend(i0) { return i0 >= B.thL ? FWD : BACK; }
  rel(o, out) {
    out.identity();
    const chain = [];
    for (let n = o; n && n !== this.mesh; n = n.parent) chain.push(n);
    for (let i = chain.length - 1; i >= 0; i--) { chain[i].updateMatrix(); out.multiply(chain[i].matrix); }
    return out;
  }
}

const FWD = new THREE.Vector3(0, 0, -1), BACK = new THREE.Vector3(0, 0, 1);
function basis(dir, hint, out) {
  const y = dir.clone().negate();
  const z = hint.clone().addScaledVector(y, -hint.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.makeBasis(x, y, z);
}
function frame(restDir, restHint, dir, hint) {
  basis(restDir, restHint, _m2);
  const inv = _m2.clone().transpose();
  basis(dir, hint, _m2);
  return new THREE.Quaternion().setFromRotationMatrix(_m2.multiply(inv));
}

// ---------- poses ----------
// Everything is in body space (metres, facing -z). rot = [pitch, yaw, roll].
const BASE = {
  hip: [0, 0.96, 0], tilt: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0],
  hL: [-0.26, 0.95, -0.05], hR: [0.26, 0.95, -0.05],
  eL: [-0.6, -0.3, 0.6], eR: [0.6, -0.3, 0.6],
  fL: [-0.13, 0.09, 0], fR: [0.13, 0.09, 0.03],
  kL: [-0.15, 0, -1], kR: [0.15, 0, -1],
  rp: [0.2, 1.0, -0.15], rr: [1.2, 0, 0], grip: [1, 1], lift: [0, 0, 0], bodyRot: [0, 0, 0],
};
const KEYS = Object.keys(BASE);
const mk = o => { const r = {}; for (const k of KEYS) r[k] = (o[k] ?? BASE[k]).slice(); return r; };

// Rifle held across the body at port arms.
export const POSES = {
  stand: mk({ spine: [-0.08, 0, 0], rp: [0.14, 1.02, -0.2], rr: [0.75, 0.9, 0] }),
  wade: mk({ hip: [0, 0.92, 0], spine: [-0.22, 0, 0], head: [0.1, 0, 0], rp: [0.12, 1.12, -0.26], rr: [0.45, 1.2, 0] }),
  crouch: mk({ hip: [0, 0.55, 0.08], spine: [-0.55, 0, 0], head: [0.35, 0, 0], fL: [-0.15, 0.09, -0.22], fR: [0.15, 0.09, 0.2],
    rp: [0.16, 0.72, -0.25], rr: [0.9, 0.5, 0] }),
  cower: mk({ hip: [0, 0.42, 0.1], spine: [-0.95, 0, 0], head: [-0.3, 0, 0], fL: [-0.16, 0.09, -0.2], fR: [0.16, 0.09, -0.05],
    kL: [-0.3, 0.5, -1], kR: [0.3, 0.5, -1], hL: [-0.1, 0.78, -0.42], hR: [0.1, 0.78, -0.42], eL: [-0.5, -1, -0.3], eR: [0.5, -1, -0.3],
    grip: [0, 0], rp: [0.3, 0.5, -0.3], rr: [1.3, 0.2, 0] }),
  watch: mk({ hip: [0, 0.95, 0.02], spine: [-0.18, 0, 0], head: [0.12, 0, 0], fL: [-0.14, 0.09, -0.12], fR: [0.14, 0.09, 0.14],
    rp: [0.13, 1.36, -0.28], rr: [0.08, 0.05, 0], eR: [1, -0.6, 0.3], eL: [-0.4, -1, 0] }),
  aim: mk({ hip: [0, 0.95, 0.02], spine: [-0.16, -0.35, 0], head: [0.02, 0.35, -0.18], fL: [-0.14, 0.09, -0.15], fR: [0.16, 0.09, 0.16],
    rp: [0.1, 1.47, -0.3], rr: [0.0, 0, 0], eR: [1, -0.1, 0.3], eL: [-0.3, -1, 0] }),
  lowReady: mk({ hip: [0, 0.8, 0.05], spine: [-0.45, -0.2, 0], head: [0.4, 0.2, 0], fL: [-0.15, 0.09, -0.25], fR: [0.15, 0.09, 0.25],
    rp: [0.14, 1.05, -0.3], rr: [0.05, 0.1, 0], eR: [1, -0.5, 0.3], eL: [-0.4, -1, 0] }),
  kneel: mk({ hip: [0, 0.55, 0.05], spine: [-0.4, 0, 0], head: [-0.25, 0, 0], fL: [-0.14, 0.09, -0.3], fR: [0.14, 0.1, 0.42],
    kR: [0, -1, -0.6], kL: [-0.1, 0.6, -1], hL: [-0.12, 0.62, -0.5], hR: [0.1, 0.6, -0.52], grip: [0, 0], rp: [0.32, 0.62, 0.05], rr: [1.45, 0, 0.1] }),
  reach: mk({ spine: [-0.2, 0, 0], head: [-0.1, 0, 0], hL: [-0.05, 1.3, -0.5], grip: [0, 1], rp: [0.24, 0.95, -0.1], rr: [1.3, 0.1, 0] }),
  work: mk({ hip: [0, 0.85, 0.08], spine: [-0.6, 0, 0], head: [0.3, 0, 0], fL: [-0.16, 0.09, -0.15], fR: [0.16, 0.09, 0.2],
    hL: [-0.12, 0.85, -0.55], hR: [0.12, 0.85, -0.55], grip: [0, 0], rp: [0.05, 1.25, 0.3], rr: [1.1, 1.57, 0] }),
  slump: mk({ hip: [0, 0.5, 0.12], spine: [-0.5, 0, 0.05], head: [-0.6, 0, 0.1], fL: [-0.16, 0.09, -0.3], fR: [0.18, 0.09, -0.25],
    kL: [-0.3, 1, -0.6], kR: [0.3, 1, -0.6], hL: [-0.1, 0.72, -0.38], hR: [0.12, 0.7, -0.4], eL: [-1, 0, 0], eR: [1, 0, 0],
    grip: [0, 0], rp: [0.36, 0.06, -0.2], rr: [0, 0.2, 1.57] }),
  panic: mk({ hip: [0, 0.9, 0.05], spine: [0.05, 0, 0], head: [0.3, 0, 0], hL: [-0.14, 1.62, -0.08], hR: [0.14, 1.62, -0.08],
    eL: [-1, -0.3, -0.6], eR: [1, -0.3, -0.6], grip: [0, 0], rp: [0.3, 0.75, -0.2], rr: [1.5, 0, 0.3] }),
  thrust: mk({ hip: [0, 0.85, -0.1], spine: [-0.35, -0.4, 0], head: [0.3, 0.4, 0], fL: [-0.14, 0.09, -0.45], fR: [0.16, 0.09, 0.35],
    rp: [0.12, 1.15, -0.35], rr: [0.25, 0.1, 0], eR: [1, -0.5, 0.5] }),
  throw: mk({ spine: [0.15, -0.5, 0], head: [0.2, 0.5, 0], hR: [0.35, 1.75, 0.3], hL: [-0.2, 1.4, -0.45], grip: [0, 0],
    fL: [-0.14, 0.09, -0.3], fR: [0.16, 0.09, 0.3], rp: [-0.25, 1.0, 0.1], rr: [1.4, 0, 0] }),
  // Prone poses rotate the whole body forward about the hips.
  prone: mk({ hip: [0, 0.98, 0], bodyRot: [-1.45, 0, 0], lift: [0, -0.8, 0], spine: [0.12, 0, 0], head: [1.0, 0, 0],
    fL: [-0.2, 0.12, 0.02], fR: [0.22, 0.14, 0.05], kL: [-1, 0, -0.3], kR: [1, 0, -0.3],
    rp: [0.12, 1.5, -0.12], rr: [1.5, 0, 0], eL: [-1, 0, -0.5], eR: [1, 0, -0.5] }),
  crawl: mk({ hip: [0, 0.98, 0], bodyRot: [-1.4, 0, 0], lift: [0, -0.76, 0], spine: [0.1, 0, 0], head: [0.9, 0, 0],
    fL: [-0.25, 0.15, 0.0], fR: [0.3, 0.35, -0.05], kL: [-1, 0, -0.3], kR: [1, 0, -0.3],
    rp: [0.2, 1.72, -0.12], rr: [1.45, 1.3, 0], eL: [-1, -0.2, -0.4], eR: [1, -0.2, -0.4] }),
  // Wounded, sitting back against earth.
  propped: mk({ hip: [0, 0.14, 0], tilt: [0.5, 0, 0], spine: [-0.2, 0, 0.04], head: [-0.3, 0.2, 0.1],
    fL: [-0.14, 0.08, -0.86], fR: [0.17, 0.08, -0.66], kL: [-0.1, 1, -0.2], kR: [0.25, 1, -0.2],
    hL: [-0.06, 0.36, -0.1], hR: [0.3, 0.1, 0.12], eL: [-1, -0.4, 0.3], eR: [1, 0, 0.6], grip: [0, 0], rp: [0.45, 0.06, -0.2], rr: [0, 0.3, 1.57] }),
  lying: mk({ hip: [0, 0.98, 0], bodyRot: [1.5, 0, 0], lift: [0, -0.84, 0], spine: [0, 0, 0], head: [-0.2, 0.5, 0],
    fL: [-0.18, 0.1, 0], fR: [0.2, 0.25, 0], kR: [0.6, 0, -1], hL: [-0.4, 1.0, 0.05], hR: [0.05, 1.15, -0.16], eR: [1, -0.3, 0], eL: [-1, 0, 0.2],
    grip: [0, 0], rp: [0.6, 1.1, 0.08], rr: [1.57, 0, 1.57] }),
  fallen: mk({ hip: [0, 0.98, 0], bodyRot: [-1.52, 0, 0.2], lift: [0, -0.84, 0], spine: [0, 0.2, 0], head: [0.2, 1.2, 0],
    fL: [-0.2, 0.1, 0], fR: [0.25, 0.2, 0], kR: [1, 0, -0.2], hL: [-0.45, 1.75, -0.05], hR: [0.4, 1.05, -0.05], eL: [-1, 0, 0], eR: [1, 0, 0],
    grip: [0, 0], rp: [0.7, 1.5, -0.1], rr: [1.57, 0.4, 1.57] }),
  wave: mk({ hip: [0, 0.16, 0], tilt: [0.6, 0, 0], spine: [-0.2, 0, 0], head: [-0.3, 0, 0],
    fL: [-0.16, 0.1, -0.85], fR: [0.2, 0.1, -0.62], kL: [-0.2, 1, 0], kR: [0.3, 1, 0],
    hL: [-0.08, 0.42, -0.12], hR: [0.3, 1.05, -0.1], eL: [-1, -0.5, 0.2], eR: [1, -0.5, 0], grip: [0, 0], rp: [0.45, 0.06, -0.2], rr: [0, 0.3, 1.57] }),
  drag: mk({ hip: [0, 0.6, 0.1], spine: [-0.5, 0, 0], head: [0.4, 0, 0], fL: [-0.16, 0.09, -0.2], fR: [0.16, 0.09, 0.3],
    hL: [-0.15, 0.5, -0.5], hR: [0.15, 0.5, -0.5], grip: [0, 0], rp: [0.0, 1.0, 0.25], rr: [1.0, 1.57, 0] }),
};

const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const V = a => new THREE.Vector3(a[0], a[1], a[2]);

Soldier.prototype.pose = function (name, dt, k = 10, mod = null) {
  const tgt = typeof name === 'string' ? POSES[name] : name;
  if (!this.cur || dt <= 0 && !this.cur) this.cur = mk(tgt);
  const c = this.cur;
  const goal = mod ? mod(mk(tgt)) : tgt;
  const a = k === Infinity ? 1 : 1 - Math.exp(-k * dt);
  for (const key of KEYS) for (let i = 0; i < c[key].length; i++) c[key][i] += (goal[key][i] - c[key][i]) * a;
  this.apply(c);
};
export const clonePose = n => mk(POSES[n]);

Soldier.prototype.apply = function (c) {
  const b = this.bones;
  // Whole-body rotation about the hip centre.
  _e.set(c.bodyRot[0], c.bodyRot[1], c.bodyRot[2], 'YXZ');
  this.body.quaternion.setFromEuler(_e);
  const pivot = new THREE.Vector3(0, 0.98, 0);
  this.body.position.copy(pivot).sub(pivot.clone().applyQuaternion(this.body.quaternion)).add(V(c.lift));

  b[B.hips].position.set(c.hip[0], c.hip[1], c.hip[2]);
  b[B.hips].rotation.set(c.tilt[0], c.tilt[1], c.tilt[2], 'YXZ');
  b[B.spine].rotation.set(c.spine[0] * 0.5, c.spine[1] * 0.5, c.spine[2] * 0.5, 'YXZ');
  b[B.chest].rotation.set(c.spine[0] * 0.5, c.spine[1] * 0.5, c.spine[2] * 0.5, 'YXZ');
  b[B.head].rotation.set(c.head[0], c.head[1], c.head[2], 'YXZ');

  this.rifle.position.set(c.rp[0], c.rp[1], c.rp[2]);
  this.rifle.rotation.set(c.rr[0], c.rr[1], c.rr[2], 'YXZ');
  this.rifle.updateMatrix();
  const gR = new THREE.Vector3(0.0, -0.03, 0.03).applyMatrix4(this.rifle.matrix);
  const gL = new THREE.Vector3(-0.01, -0.04, -0.36).applyMatrix4(this.rifle.matrix);
  const tR = V(c.hR).lerp(gR, c.grip[1]), tL = V(c.hL).lerp(gL, c.grip[0]);
  this.ik(B.uaL, tL, V(c.eL));
  this.ik(B.uaR, tR, V(c.eR));
  const ql = this.ik(B.thL, V(c.fL), V(c.kL));
  const qr = this.ik(B.thR, V(c.fR), V(c.kR));
  // Keep feet roughly flat when upright.
  const flat = clamp(1 - Math.abs(c.bodyRot[0]) * 2 - Math.abs(c.tilt[0]));
  for (const [i, q] of [[B.ftL, ql], [B.ftR, qr]]) {
    _q.copy(q).invert();
    b[i].quaternion.identity().slerp(_q, flat);
  }
  // Coat tail trails between the legs.
  _q2.copy(b[B.thL].quaternion).slerp(b[B.thR].quaternion, 0.5);
  b[B.tail].quaternion.identity().slerp(_q2, 0.6 + 0.4 * clamp(c.tilt[0] * 2));
};

// Muzzle position in world space.
Soldier.prototype.muzzle = function (out = new THREE.Vector3()) {
  this.root.updateMatrixWorld(true);
  return out.set(0, 0.02, -0.9).applyMatrix4(this.rifle.matrixWorld);
};
