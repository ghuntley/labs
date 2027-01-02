// Trees, undergrowth and grass, generated per species and drawn instanced.
import * as THREE from './three.js';
import { tex, using, draws } from './assets.js';
import { G, patch, extend, surface, matQuality, DIRECT, LIGHTS_BEGIN } from './materials.js';
import { CAL } from './calflora.js';

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const CELL = { oak: 0, small: 1, beech: 2, fir: 3, twig: 4, fern: 5, grass: 6, flower: 7 };

// h trunk height, r radius, crown [y centre, radius, y scale], n cards, size of card
const SPECIES = {
  oak: { h: 4, r: 0.55, top: 14, crown: [9.5, 6.5, 0.75], n: 150, size: 3.6, cell: 'oak', bark: 'bark', limbs: 6, spread: 1.0, col: [0.16, 0.24, 0.06], aut: [0.42, 0.24, 0.06] },
  beech: { h: 7, r: 0.45, top: 20, crown: [14, 5.5, 1.15], n: 150, size: 3.8, cell: 'beech', bark: 'bark2', barkTint: [1.6, 1.7, 1.8], limbs: 7, spread: 0.6, col: [0.2, 0.3, 0.07], aut: [0.62, 0.25, 0.05] },
  ash: { h: 5, r: 0.3, top: 14, crown: [10, 4, 1.1], n: 90, size: 3.2, cell: 'small', bark: 'bark2', limbs: 6, spread: 0.6, col: [0.2, 0.28, 0.08], aut: [0.55, 0.42, 0.08] },
  chestnut: { h: 3.5, r: 0.5, top: 14, crown: [9, 5.5, 1.0], n: 150, size: 3.8, cell: 'beech', bark: 'bark', limbs: 6, spread: 0.8, col: [0.14, 0.22, 0.06], aut: [0.5, 0.22, 0.05] },
  birch: { h: 3.5, r: 0.16, top: 11, crown: [7.5, 2.6, 1.4], n: 80, size: 2.2, cell: 'small', bark: 'birch', limbs: 7, spread: 0.5, col: [0.25, 0.33, 0.09], aut: [0.7, 0.5, 0.08] },
  sycamore: { h: 4.5, r: 0.45, top: 15, crown: [10.5, 5.5, 0.95], n: 140, size: 3.8, cell: 'beech', bark: 'bark2', limbs: 6, spread: 0.8, col: [0.17, 0.26, 0.07], aut: [0.55, 0.36, 0.07] },
  willow: { h: 3, r: 0.45, top: 10, crown: [6.5, 5, 0.9], n: 130, size: 3.6, cell: 'small', bark: 'bark', limbs: 6, spread: 1, droop: 1, col: [0.25, 0.32, 0.12], aut: [0.5, 0.42, 0.12] },
  yew: { h: 1.5, r: 0.5, top: 9, crown: [5, 4, 1.0], n: 130, size: 3, cell: 'fir', bark: 'bark', limbs: 5, spread: 0.9, col: [0.06, 0.11, 0.05], ever: 1 },
  fir: { h: 2, r: 0.35, top: 18, cone: 3.6, n: 110, size: 3, cell: 'fir', bark: 'bark', col: [0.07, 0.13, 0.07], ever: 1 },
  blossom: { h: 1.8, r: 0.18, top: 6, crown: [4.2, 2.8, 0.8], n: 90, size: 2, cell: 'small', bark: 'bark', limbs: 5, spread: 0.9, col: [0.9, 0.62, 0.7], aut: [0.5, 0.2, 0.08], ever: 1 },
  rowan: { h: 2.2, r: 0.18, top: 7, crown: [5, 2.6, 1], n: 70, size: 2, cell: 'small', bark: 'bark2', limbs: 5, spread: 0.7, col: [0.2, 0.28, 0.08], aut: [0.65, 0.12, 0.04] },
  elder: { h: 1, r: 0.12, top: 4.5, crown: [3, 2.2, 0.8], n: 50, size: 1.8, cell: 'small', bark: 'bark', limbs: 5, spread: 1, col: [0.18, 0.26, 0.08], aut: [0.4, 0.3, 0.1] },
  hawthorn: { h: 1.2, r: 0.15, top: 5, crown: [3.2, 2.4, 0.85], n: 55, size: 1.9, cell: 'small', bark: 'bark', limbs: 5, spread: 1, col: [0.16, 0.24, 0.07], aut: [0.5, 0.15, 0.06] },
  dead: { h: 4, r: 0.35, top: 11, crown: [8, 4, 1], n: 60, size: 3.2, cell: 'twig', bark: 'bark', limbs: 6, spread: 0.8, col: [0.3, 0.27, 0.24], bare: 1 },
  bush: { crown: [0.8, 1.3, 0.75], n: 22, size: 1.5, cell: 'small', col: [0.14, 0.22, 0.06], aut: [0.4, 0.25, 0.07] },
  hedge: { crown: [0.9, 1.4, 0.8], n: 30, size: 1.5, cell: 'small', box: 1, col: [0.1, 0.17, 0.05], ever: 1 },
  bramble: { crown: [0.6, 1.4, 0.6], n: 18, size: 1.5, cell: 'oak', col: [0.12, 0.16, 0.06], aut: [0.3, 0.12, 0.07], keep: 1 },
  ivy: { crown: [2, 1.5, 1.6], n: 30, size: 1.4, cell: 'oak', flat: 1, col: [0.07, 0.13, 0.05], ever: 1 },
  fern: { cross: 5, size: 1.3, cell: 'fern', col: [0.16, 0.26, 0.07], aut: [0.45, 0.24, 0.08], keep: 1 },
  reeds: { cross: 4, size: 1.8, tall: 1.3, cell: 'grass', col: [0.3, 0.32, 0.14], aut: [0.45, 0.36, 0.16], keep: 1 },
  flowers: { cross: 4, size: 0.6, cell: 'flower', col: [0.9, 0.8, 0.3], ever: 1 },
  roses: { crown: [0.7, 0.9, 0.8], n: 16, size: 1.1, cell: 'flower', col: [0.9, 0.35, 0.4], ever: 1 },
  far: { far: 1, col: [0.1, 0.15, 0.05], aut: [0.3, 0.17, 0.06], trunk: 1 },
};

// The low, leafy masses of a set, as [x, z, radius, top], which a camera should keep out of.
export function thickets(trees = []) {
  const out = [];
  for (const [k, x, y, z, s] of trees) {
    const sp = SPECIES[k]; if (!sp || sp.flat || sp.far || k === 'flowers') continue;
    if (sp.build) { if (sp.mass) out.push([x, z, sp.mass[0] * s, y + sp.mass[1] * s]); continue; }
    if (sp.cross) out.push([x, z, sp.size * 0.45 * s, y + sp.size * (sp.tall || 0.8) * s]);
    else if (sp.crown && sp.crown[0] - sp.crown[1] * sp.crown[2] < 2) out.push([x, z, sp.crown[1] * s, y + (sp.crown[0] + sp.crown[1] * sp.crown[2]) * s]);
  }
  return out;
}

class GB {
  constructor(round) { this.p = []; this.n = []; this.u = []; this.c = []; this.b = []; this.i = []; this.e = round ? [] : null; }
  v(p, n, u, c, b, r) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); this.c.push(c[0], c[1], c[2]); this.b.push(b[0], b[1], b[2], b[3]); if (this.e) this.e.push(-Math.max(r, 0.01), 0, 0, 0); return this.p.length / 3 - 1; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('bake', new THREE.Float32BufferAttribute(this.b, 4)); if (this.e) g.setAttribute('edge', new THREE.Float32BufferAttribute(this.e, 4)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function limb(g, pts, r0, r1, seg, tint) {
  const base = g.p.length / 3; let L = 0; const t = V(), a = V(), b = V();
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    a.set(1, 0, 0); if (Math.abs(t.x) > 0.9) a.set(0, 0, 1); a.cross(t).normalize(); b.crossVectors(t, a);
    if (i) L += p.distanceTo(pts[i - 1]);
    const k = i / (pts.length - 1), r = r0 + (r1 - r0) * k;
    for (let j = 0; j <= seg; j++) {
      const an = j / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
      const rr = r * (i === 0 && p.y < 0.5 ? 1.5 + 0.25 * Math.sin(an * 5) : 1);
      g.v([p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr], [n.x, n.y, n.z], [j / seg * Math.max(1, Math.round(r0 * 4)), L / 1.6], tint, [0.55 + 0.45 * Math.min(1, p.y / 2), 0, 0, 0.5 + 0.5 * Math.min(1, r * 0.15 / 0.12)], r);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j, w = q + seg + 1; g.i.push(q, q + 1, w, q + 1, w + 1, w); }
}

function card(g, c, right, up, cell, nrm, col, ao, sway, ph) {
  const k = CELL[cell], u0 = (k % 4) / 4, v0 = 1 - (Math.floor(k / 4) + 1) / 2, e = 0.003;
  const base = g.p.length / 3;
  for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
    const p = c.clone().addScaledVector(right, x).addScaledVector(up, y);
    const n = nrm(p);
    g.v([p.x, p.y, p.z], [n.x, n.y, n.z], [u0 + e + (x + 0.5) * (0.25 - 2 * e), v0 + e + y * (0.5 - 2 * e)], col, [ao, sway * (0.4 + y * 0.6), ph, 0]);
  }
  g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

// A spray folded along its midrib, so that it keeps some body from every side. Each corner takes its own shade.
function spray(g, c, right, up, cell, nrm, col, shade, sway, ph, flip) {
  const k = CELL[cell], u0 = (k % 4) / 4, v0 = 1 - (Math.floor(k / 4) + 1) / 2, e = 0.003;
  const base = g.p.length / 3, lift = V().crossVectors(right, up).normalize().multiplyScalar(up.length() * 0.16);
  for (const y of [0, 1]) for (const x of [-0.5, 0, 0.5]) {
    const p = c.clone().addScaledVector(right, x).addScaledVector(up, y); if (!x) p.add(lift);
    const n = nrm(p), ao = shade(p), m = 0.55 + 0.45 * ao;
    g.v([p.x, p.y, p.z], [n.x, n.y, n.z], [u0 + e + ((flip ? -x : x) + 0.5) * (0.25 - 2 * e), v0 + e + y * (0.5 - 2 * e)], [col[0] * m, col[1] * m, col[2] * m], [ao, sway * (0.4 + y * 0.6), ph, 0]);
  }
  for (const i of [0, 1]) { const q = base + i; g.i.push(q, q + 1, q + 4, q, q + 4, q + 3); }
}

function treeGeo(sp, seed, bare, lod) {
  const R = rng(seed), wood = new GB(true), leaf = new GB(), tint = sp.barkTint || [1, 1, 1];
  const cell = bare ? 'twig' : sp.cell;
  const lc = () => { const k = 0.75 + R() * 0.5; return [k * (0.9 + R() * 0.2), k, k * (0.85 + R() * 0.3)]; };
  if (sp.far) { // a whole tree for the skyline: a trunk under a few overlapping masses
    if (bare) for (let i = 0; i < 5; i++) { const a = i * 1.26; limb(wood, [V(0, 5, 0), V(Math.cos(a) * 2.5, 8, Math.sin(a) * 2.5), V(Math.cos(a) * 4, 11.5, Math.sin(a) * 4)], 0.3, 0.08, 3, tint); }
    for (let i = 0; i < (bare ? 5 : 3); i++) {
      const a = i / (bare ? 5 : 3) * Math.PI + R() * 0.3, right = V(Math.cos(a), 0, Math.sin(a));
      for (const [o, y, s] of [[0, 5, 13], [-3.5, 3.5, 9], [3.5, 4, 9], [0.5, 9, 9]]) {
        const c = right.clone().multiplyScalar(o + (R() - 0.5) * 2).setY(y + (R() - 0.5) * 1.5);
        card(leaf, c, right.clone().multiplyScalar(s * 1.15), V(0, s, 0), bare ? 'twig' : 'small', p => V(p.x * 0.12, 0.6 + (p.y - 9) * 0.1, p.z * 0.12).normalize(), lc(), 0.55 + y / 25, 0, 0);
      }
    }
    limb(wood, [V(0, -1, 0), V(0, 8, 0)], 0.5, 0.3, 4, tint);
    return { wood, leaf };
  }
  if (sp.cross) {
    for (let i = 0; i < sp.cross; i++) {
      const a = i / sp.cross * Math.PI + R() * 0.4, s = sp.size * (0.8 + R() * 0.4);
      const right = V(Math.cos(a) * s, 0, Math.sin(a) * s), up = V((R() - 0.5) * s * 0.3, s * (sp.tall || 0.8), (R() - 0.5) * s * 0.3);
      card(leaf, V(0, -0.05, 0), right, up, cell, p => V(p.x * 0.5, 1, p.z * 0.5).normalize(), lc(), 0.7, 0.5, R());
    }
    return { wood, leaf };
  }
  const tips = [];
  if (sp.h) {
    const lean = V((R() - 0.5) * 0.8, 0, (R() - 0.5) * 0.8);
    const topY = sp.cone ? sp.top : sp.crown[0] + sp.crown[1] * 0.3;
    const trunk = []; for (let i = 0; i <= 6; i++) { const k = i / 6; trunk.push(V(lean.x * k * 2 + Math.sin(k * 5 + seed) * 0.12, -0.5 + (topY + 0.5) * k, lean.z * k * 2)); }
    limb(wood, trunk, sp.r, sp.r * 0.15, lod ? 5 : 12, tint);
    if (!lod && sp.r > 0.25) { // buttress roots and the odd burl break the line of the trunk
      const Q = rng(seed + 99);
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + Q() * 0.6, d = V(Math.cos(a), 0, Math.sin(a)), L = sp.r * (1.6 + Q());
        limb(wood, [d.clone().multiplyScalar(sp.r * 0.5).setY(sp.r * 1.6), d.clone().multiplyScalar(sp.r * 1.2).setY(sp.r * 0.4), d.clone().multiplyScalar(L + sp.r).setY(-0.15)], sp.r * 0.4, sp.r * 0.12, 5, tint); }
      const a = Q() * 6.28, y = 1.2 + Q() * (sp.h - 1.5), d = V(Math.cos(a), 0.5, Math.sin(a));
      limb(wood, [V(0, y, 0), d.clone().multiplyScalar(sp.r * 1.8).setY(y + 0.4)], sp.r * 0.3, sp.r * 0.15, 5, tint);
    }
    const at = y => trunk[0].clone().lerp(trunk[6], (y + 0.5) / (topY + 0.5));
    for (let i = 0; i < (sp.limbs || 0); i++) {
      const k = i / sp.limbs, y = sp.h + (topY - sp.h) * k * 0.8, a = i * 2.4 + R();
      const L = sp.crown[1] * (1.05 - k * 0.5) * (0.8 + R() * 0.3);
      const d = V(Math.cos(a) * sp.spread, 0.9 - sp.spread * 0.3 + k * 0.5, Math.sin(a) * sp.spread).normalize();
      const p0 = at(y), p1 = p0.clone().addScaledVector(d, L * 0.5), p2 = p1.clone().addScaledVector(d, L * 0.5).add(V(0, L * 0.25, 0));
      const r0 = sp.r * (0.55 - k * 0.3);
      limb(wood, [p0, p1, p2], r0, r0 * 0.2, lod ? 3 : 6, tint); tips.push(p2, p1);
      if (!lod) for (let j = 0; j < 3; j++) {
        const q = p0.clone().lerp(j ? p2 : p1, 0.6 + R() * 0.3), e = d.clone().add(V(R() - 0.5, R() * 0.6, R() - 0.5)).normalize();
        const q2 = q.clone().addScaledVector(e, L * 0.45); limb(wood, [q, q2], r0 * 0.45, 0.015, 4, tint); tips.push(q2);
      }
    }
  }
  if (!sp.h && !sp.box && !sp.flat && !bare && sp.cell !== 'flower') { // a shrub: canes arching out from the root, clothed in small sprays
    const [cy, cr, sy] = sp.crown, H = cy + cr * sy, ctr = V(0, H * 0.25, 0);
    const shade = q => { const o = Math.hypot(q.x / cr, (q.y - ctr.y) / (H * 0.8), q.z / cr); return 0.3 + 0.7 * Math.min(1, Math.max(0, (o - 0.35) * 1.3 + q.y / H * 0.35)); };
    const nrm = q => q.clone().sub(ctr).add(V(0, cr * 0.45, 0)).normalize();
    const canes = Math.round(sp.n * (lod ? 0.5 : 0.7)), per = lod ? 3 : 5, size = sp.size * (lod ? 0.66 : 0.48);
    for (let i = 0; i < canes; i++) {
      const a = i * 2.4 + R() * 0.6, lean = 0.15 + 1.15 * Math.sqrt((i + R()) / canes), L = (0.75 + R() * 0.35);
      const out = V(Math.cos(a), 0, Math.sin(a));
      const tip = out.clone().multiplyScalar(Math.sin(lean) * cr * L).setY(H * (1 - 0.55 * (lean / 1.3) ** 2) * L);
      const mid = out.clone().multiplyScalar(Math.sin(lean) * cr * L * 0.35).setY(tip.y * 0.75 + 0.1);
      const root = out.clone().multiplyScalar(0.08).setY(-0.05);
      const at = t => root.clone().lerp(mid, t).lerp(mid.clone().lerp(tip, t), t);
      if (!lod) limb(wood, [at(0), at(0.35), at(0.7), at(0.95)], 0.022, 0.006, 3, [0.7, 0.65, 0.6]);
      const k = 0.85 + R() * 0.3;
      for (let j = 0; j < per; j++) {
        const t = 1 - j / per * 0.78, p = at(t), d = at(Math.min(1, t + 0.05)).sub(at(t - 0.1)).normalize();
        const up = d.add(V((R() - 0.5) * 1.3, (R() - 0.3) * 0.8, (R() - 0.5) * 1.3)).normalize();
        const face = p.clone().sub(ctr).normalize().add(V((R() - 0.5) * 1.6, (R() - 0.2) * 1.2, (R() - 0.5) * 1.6));
        const right = V().crossVectors(up, face).normalize(), s = size * (0.8 + R() * 0.45);
        const c = p.clone().addScaledVector(up, -s * (j ? 0.4 : 0.65));
        spray(leaf, c, right.multiplyScalar(s), up.multiplyScalar(s), cell, nrm, lc().map(x => x * k), shade, 0.6, R(), R() < 0.5);
      }
    }
    return { wood, leaf };
  }
  const fine = lod ? 1 : sp.box ? 1.8 : sp.h && !bare && !sp.cone ? 1.35 : 1;
  const far = lod && sp.h;
  const n = Math.round(sp.n * fine * (far ? 0.35 : 1) * (bare ? 0.55 : 1)), size = sp.size / Math.sqrt(fine) * (far ? 1.6 : 1) * (bare ? 1.25 : 1) * (sp.box ? 1.15 : 1);
  // foliage gathers in masses at the ends of the limbs, which breaks up the outline
  const lobes = [];
  if (sp.h && sp.crown && !bare) for (let i = 0; i < 11; i++) {
    const [cy, cr, sy] = sp.crown, a = i * 2.4 + R() * 0.6, e = -0.45 + 1.9 * (i + R()) / 11, k = Math.sqrt(Math.max(0, 1 - Math.min(1, e * e)));
    lobes.push(V(Math.cos(a) * k * cr * 0.78, cy + e * cr * sy * 0.8, Math.sin(a) * k * cr * 0.78));
  }
  for (let i = 0; i < n; i++) {
    let p, nrm, ao, ctr;
    const s = size * (0.75 + R() * 0.5);
    if (sp.cone) {
      const k = R(), y = sp.h + (sp.top - sp.h) * k, rad = sp.cone * (1 - k) + 0.3, a = R() * 6.283;
      const out = V(Math.cos(a), -0.25, Math.sin(a)).normalize();
      const right = V(-Math.sin(a), (R() - 0.5) * 1.2, Math.cos(a)).normalize().multiplyScalar(s * (0.5 + (1 - k) * 0.6));
      p = V(0, y, 0); ctr = V(0, y - 1, 0);
      card(leaf, p, right, out.multiplyScalar(rad * 1.15 + 0.5), cell, q => q.clone().sub(ctr).setY(1.2).normalize(), lc(), 0.5 + 0.5 * k, 0.4, R());
      continue;
    }
    const [cy, cr, sy] = sp.crown; ctr = V(0, cy, 0);
    const d = V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); if (d.lengthSq() < 0.01) d.x = 1; d.normalize();
    const rr = sp.box ? (R() < 0.35 ? 0.5 : 0.9) : 0.55 + R() * 0.45;
    p = d.clone().multiplyScalar(cr * rr); if (sp.box) p.divideScalar(Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)));
    p.y *= sy; if (sp.flat) p.z *= 0.15; p.add(ctr);
    let lobe = null;
    if (lobes.length && R() < 0.75) { lobe = lobes[i % lobes.length]; p = lobe.clone().addScaledVector(d, cr * 0.36 * rr); }
    else if (bare && tips.length) p = tips[i % tips.length].clone().addScaledVector(d, 0.3);
    else if (tips.length && R() < 0.4) p.lerp(tips[(R() * tips.length) | 0], 0.6);
    if (!sp.h) p.y = Math.max(p.y, s * 0.3);
    const out = p.clone().sub(ctr), reach = Math.min(1, Math.hypot(out.x / cr, out.y / (cr * sy), out.z / cr));
    ao = lobe ? 0.22 + 0.78 * Math.min(1, Math.max(0, (out.y / (cr * sy) * 0.5 + 0.5) * 0.55 + (reach - 0.45) * 1.1 + d.y * 0.12)) : 0.25 + 0.75 * Math.min(1, Math.max(0, (d.y * 0.5 + 0.5) * 0.6 + (rr - 0.5)));
    nrm = lobe ? q => q.clone().sub(ctr).normalize().addScaledVector(q.clone().sub(lobe).normalize(), 0.7).add(V(0, 0.4, 0)).normalize()
      : q => q.clone().sub(ctr).add(V(0, cr * 0.35, 0)).normalize();
    let up = d.clone().add(V((R() - 0.5), sp.droop ? -1.6 : 0.5, (R() - 0.5))).normalize();
    if (bare) { up = out.clone().setY(0).normalize().multiplyScalar(0.8).add(V((R() - 0.5) * 0.8, 0.9 + R() * 0.5, (R() - 0.5) * 0.8)).normalize(); ao = 0.6 + 0.4 * R(); }
    const right = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(up).normalize();
    if (lobes.length && !lod) { // light falls across each spray as it does across the crown
      const o0 = out.clone().normalize();
      const shade = q => Math.min(1, Math.max(0.15, ao + q.clone().sub(p).dot(o0) / s * 0.5 + (q.y - p.y) / s * 0.3));
      spray(leaf, p.clone().addScaledVector(up, -s * 0.5), right.multiplyScalar(s), up.multiplyScalar(s * (sp.droop ? 1.5 : 1)), cell, nrm, lc().map(x => x * 1.25), shade, 1, R(), R() < 0.5);
      continue;
    }
    card(leaf, p.clone().addScaledVector(up, -s * (bare ? (sp.h ? 0.25 : 0.6) : 0.5)), right.multiplyScalar(s), up.multiplyScalar(s * (sp.droop ? 1.5 : 1)), cell, nrm, lc(), ao, 1, R());
  }
  return { wood, leaf };
}

const SWAY = `{ float ph = bake.z * 6.283; vec3 ip = vec3(0.0);
#ifdef USE_INSTANCING
ip = instanceMatrix[3].xyz;
#endif
float w = sin(uTime * 1.3 + ip.x * 0.21 + ip.z * 0.17) * 0.6 + sin(uTime * 3.1 + ph + position.y) * 0.25;
transformed.xz += uWind * w * bake.y * 0.12; transformed.y += sin(uTime * 4.0 + ph * 3.0) * bake.y * 0.03; }`;

export function leafMaterial(atlas = 'flora') {
  return using('leafmat' + atlas + matQuality.level, async () => {
    const simple = matQuality.level === 0;
    const [map, nor] = await Promise.all([tex(`tex/${atlas}.webp`, { max: atlas !== 'flora' && matQuality.level < 2 ? 1024 : 0 }), simple ? null : tex(`tex/${atlas}_n.webp`, { srgb: false, max: matQuality.level < 2 ? 512 : 0 })]);
    const m = simple ? new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map, normalMap: nor, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, alphaToCoverage: matQuality.level >= 3 });
    draws(m, map, nor);
    if (!simple) m.defines = { ...m.defines, SSS: '' };
    patch(m, { key: 'leaf', vert: SWAY, pre: 'gE = vec3(0.0);',
      light: `{ vec3 vd = normalize(vWPos - cameraPosition); float tr = pow(max(dot(vd, uSunDir), 0.0), 4.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (0.03 + tr * 0.12) * vBake.x; reflectedLight.directSpecular *= 0.35; reflectedLight.indirectSpecular *= 0.3;
        float fr = pow(1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse += uRimL * fr * diffuseColor.rgb * vBake.x; }` });
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { prev(s, r);
      // keep the crown normal on both faces, and hold coverage in the distance
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;');
      if (!simple) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec3 lf = texture2D(normalMap, vNormalMapUv).xyz; float roughnessFactor = mix(lf.b, 1.0, 0.45);')
        .replace('#include <normal_fragment_maps>', '{ vec2 mn = lf.xy * 2.0 - 1.0; normal = normalize(normal + (tbn[0] * mn.x + tbn[1] * mn.y) * 0.5); }')
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\ngSSS = vec3(0.35, 0.45, 0.2); gTrans = 0.5 * (1.0 - step(0.9, lf.b));')
        .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN());
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `diffuseColor.a *= 1.0 + clamp(length(vWPos - cameraPosition) / 60.0, 0.0, 1.5);
{ // cards seen edge on thin away, so that no spray shows as a sliver
  vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos))); float fc = abs(dot(fn, normalize(cameraPosition - vWPos)));
  diffuseColor.a *= mix(smoothstep(0.04, 0.3, fc), 1.0, max(vBake.w, smoothstep(25.0, 60.0, length(cameraPosition - vWPos)))); }
if (uClear > 0.0) { // thin out leaves that hang between the camera and the one it follows
  vec3 ax = uPlayer + vec3(0.0, 1.3, 0.0) - cameraPosition; float L = length(ax); ax /= max(L, 1e-3);
  vec3 q = vWPos - cameraPosition; float t = dot(q, ax), off = length(q - ax * t);
  float keep = max(smoothstep(0.5, 1.3, off), smoothstep(L - 1.2, L - 0.4, t));
  keep = min(keep, smoothstep(0.3, 0.9, length(q)));
  if (keep < 1.0 && keep <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
}
#include <alphatest_fragment>`); };
    return m;
  });
}
function leafDepth(map) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide });
  return m;
}

export function seasonColor(kind, season) {
  const sp = SPECIES[kind] || SPECIES.oak;
  if (sp.bare) return sp.col;
  if (sp.ever) return sp.col;
  if (season === 'autumn') return sp.aut || sp.col;
  if (season === 'winter') return sp.keep ? [0.24, 0.19, 0.12] : [0.26, 0.21, 0.18];
  if (season === 'spring') return sp.col.map((c, i) => c * [1.3, 1.35, 1][i]);
  return sp.col;
}
const isBare = (sp, season) => sp.bare || (season === 'winter' && !sp.ever && !sp.keep);

// Southern Californian planting carries its own colour in a second atlas.
for (const k in CAL) SPECIES[k] = { col: [1.25, 1.25, 1.25], ever: 1, ...CAL[k] };

const geoCache = new Map();
export async function buildTrees(view, d, opts = {}) {
  const list = d.trees || []; const season = opts.season || d.season || 'summer';
  const grp = new THREE.Group(); view.world.add(grp);
  const out = { grp, update() {} };
  if (!list.length) return out;
  const cal = list.some(t => CAL[t[0]]), old = list.some(t => !CAL[t[0]]);
  const lm = old ? await leafMaterial() : null, dm = lm && leafDepth(lm.map);
  const cm = cal ? await leafMaterial('calflora') : null, cdm = cm && leafDepth(cm.map);
  const b = d.bounds || [-50, -50, 50, 50];
  const buckets = new Map();
  list.forEach((t, i) => {
    const [kind, x, , z] = t; const sp = SPECIES[kind] || SPECIES.oak;
    if (!sp.h && !sp.trunk && (i * 0.618) % 1 > view.q.flora + (sp.shadow ? 0.5 : 0)) return;
    const outside = x < b[0] - 15 || x > b[2] + 15 || z < b[1] - 15 || z > b[3] + 15;
    let lod = (outside && sp.h) || (view.q.flora < 0.5 && (sp.h || sp.crown || sp.build)) ? 1 : 0;
    if (sp.tall && (x < b[0] - 90 || x > b[2] + 90 || z < b[1] - 90 || z > b[3] + 90)) lod = 2;
    const v = sp.h && !lod ? i % 3 : !sp.h && (sp.crown || sp.build) && !lod ? i % 2 : sp.build && sp.h && lod === 1 ? i % 2 : 0;
    const key = `${kind}|${v}|${lod}`;
    if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(t);
  });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), S = V(), C = new THREE.Color(), Y = V(0, 1, 0), R = rng(7);
  for (const [key, ts] of buckets) {
    const [kind, v, lod] = key.split('|'); const sp = SPECIES[kind] || SPECIES.oak; const bare = isBare(sp, season);
    const gk = key + bare;
    if (!geoCache.has(gk)) {
      let g; const seed = 11 + +v * 7 + kind.length;
      if (sp.build) { g = { wood: new GB(true), leaf: new GB() }; sp.build(g, rng(seed), +lod); } else g = treeGeo(sp, seed, bare, +lod);
      geoCache.set(gk, { wood: g.wood.i.length ? g.wood.geo() : null, leaf: g.leaf.geo() });
    }
    const g = geoCache.get(gk);
    const leaf = new THREE.InstancedMesh(g.leaf, sp.build ? cm : lm, ts.length); leaf.customDepthMaterial = sp.build ? cdm : dm;
    const wood = g.wood ? new THREE.InstancedMesh(g.wood, await surface(sp.bark || 'bark'), ts.length) : null;
    const base = seasonColor(kind, season).map(c => c * 0.78);
    ts.forEach((t, i) => {
      M.compose(P.set(t[1], t[2], t[3]), Q.setFromAxisAngle(Y, t[5]), S.set(t[4], t[4] * (0.9 + R() * 0.2), t[4]));
      leaf.setMatrixAt(i, M); wood?.setMatrixAt(i, M);
      const k = sp.build ? 0.9 + R() * 0.2 : 0.8 + R() * 0.4; let c = base;
      if (sp.build && Array.isArray(t[6])) c = t[6];
      if (season === 'autumn' && !sp.ever && !sp.bare && R() < 0.3) c = base.map((x, j) => x * 0.5 + sp.col[j] * 0.7);
      if (kind === 'flowers' || kind === 'roses') c = t[6] || [[0.9, 0.75, 0.15], [0.9, 0.9, 0.85], [0.8, 0.25, 0.3], [0.6, 0.4, 0.8]][i % 4];
      leaf.setColorAt(i, C.setRGB(c[0] * k, c[1] * k, c[2] * k));
    });
    for (const m of [leaf, wood]) if (m) { m.castShadow = !(+lod && sp.h) && !sp.trunk && (sp.h || sp.shadow || kind === 'hedge' || kind === 'bush') ? true : false; m.receiveShadow = true; m.computeBoundingSphere(); grp.add(m); }
  }
  return out;
}

// Grass blades in a patch that follows the camera.
export async function buildGrass(view, land, density, season, frost, ground) {
  if (!view.q.grass || !density) return null;
  const N = Math.round(10000 * view.q.grass * density), RAD = 16;
  const pos = [], idx = [], R0 = rng(9);
  for (let b = 0; b < 12; b++) {
    const a = R0() * 6.28, r = Math.sqrt(R0()) * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r, f = R0() * 6.28, h = 0.1 + R0() * R0() * 0.3 + 0.04, w = 0.008 + R0() * 0.007, bend = 0.3 + R0() * 0.5;
    const cx = Math.cos(f) * w, cz = Math.sin(f) * w, lx = -Math.sin(f) * h * bend, lz = Math.cos(f) * h * bend, o = pos.length / 3;
    pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x - cx * 0.7 + lx * 0.3, h * 0.55, z - cz * 0.7 + lz * 0.3, x + cx * 0.7 + lx * 0.3, h * 0.55, z + cz * 0.7 + lz * 0.3, x + lx, h, z + lz);
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }); m.defines = { ...m.defines, SSS: '' };
  const uC = { value: new THREE.Vector3() };
  patch(m, { key: 'grass', bake: false, uniforms: { uGC: uC }, vhead: 'uniform vec3 uGC;',
    vert: `vec3 ip = instanceMatrix[3].xyz; float dist = length(ip.xz - uGC.xz); float fade = 1.0 - smoothstep(${(RAD * 0.6).toFixed(1)}, ${RAD.toFixed(1)}, dist);
      transformed *= fade; float h = position.y;
      float w = sin(uTime * 1.7 + ip.x * 0.35 + ip.z * 0.27) + 0.5 * sin(uTime * 3.3 + ip.x * 1.3 + position.x * 9.0);
      vec3 wd = vec3(uWind.x, 0.0, uWind.y) * w * h * 0.25;
      vec2 away = ip.xz - uPlayer.xz; float pl = length(away); wd.xz += away / max(pl, 0.01) * (1.0 - smoothstep(0.2, 1.0, pl)) * h * 1.2;
      transformed += (wd * mat3(instanceMatrix)) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-4) * fade;
      vColor *= 0.55 + 0.7 * clamp(h * 3.5, 0.0, 1.0);`,
    light: 'reflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular *= 0.2;' });
  extend(m, s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\ngSSS = vec3(0.2, 0.25, 0.1); gTrans = 0.25;'); });
  const mesh = new THREE.InstancedMesh(geo, m, N); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.velocity = false; mesh.userData.ownMat = true;
  const base = ground;
  const R = rng(3), seeds = []; for (let i = 0; i < N; i++) seeds.push([R() * RAD * 2, R() * RAD * 2, R() * 6.28, 0.7 + R() * 0.8, R()]);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), S = V(), C = new THREE.Color(), Y = V(0, 1, 0), F = new THREE.Color(0.42, 0.46, 0.5);
  seeds.forEach((s, i) => { const k = 0.75 + s[4] * 0.5; C.setRGB(base[0] * k * (0.9 + s[4] * 0.35), base[1] * k, base[2] * k * 1.1); if (frost) C.lerp(F, Math.min(0.3, frost * (0.2 + s[4] * 0.9))); mesh.setColorAt(i, C); });
  let lx = 1e9, lz = 1e9;
  const place = (cx, cz) => {
    const T = RAD * 2;
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      const x = s[0] + Math.round((cx - s[0]) / T) * T, z = s[1] + Math.round((cz - s[1]) / T) * T;
      const k = land.grassAt(x, z) * s[3] * (0.8 + 0.35 * Math.sin(x * 0.7 + Math.sin(z * 0.5) * 2) * Math.sin(z * 0.6 + x * 0.3) + 0.1);
      M.compose(P.set(x, k > 0.05 ? land.h(x, z) - 0.02 : -999, z), Q.setFromAxisAngle(Y, s[2]), S.set(k > 0.05 ? 1.2 : 0, k * (land.grassH || 1), k > 0.05 ? 1.2 : 0)); mesh.setMatrixAt(i, M);
    }
    mesh.instanceMatrix.needsUpdate = true; lx = cx; lz = cz;
  };
  view.world.add(mesh);
  return { mesh, update() { const c = view.cam.position, f = view.cam.getWorldDirection(P); const cx = c.x + f.x * 8, cz = c.z + f.z * 8; uC.value.set(cx, 0, cz); if (Math.hypot(cx - lx, cz - lz) > 3) place(cx, cz); } };
}
