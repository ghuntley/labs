// Trees and plants grown from branching skeletons and clothed in photographed leaves.
// Each species is built at three levels of detail: 0 far or cheapest, 1 middle, 2 near.
import * as THREE from '../three.js';
import { CARDS } from '../cards.js';
import { rng, clamp } from '../../../core/util.js';
import { FAR, surface } from '../relief.js';
import { T as TUNE, FEEL } from '../../../core/tuning.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const aspect = c => CARDS[c][4] || 1;
const radial = (a, up) => V(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
const sideOf = d => { const s = UP.clone().cross(d); return s.lengthSq() < 1e-4 ? V(1, 0, 0) : s.normalize(); };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const pick = (lod, a, b, c) => [a, b, c][lod];

export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; this.r = []; this.rad = 0; }
  get count() { return this.p.length / 3; }
  v(p, n, u, w, c, s = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, w); this.c.push(c[0], c[1], c[2]); this.s.push(s); this.r.push(this.rad); return this.count - 1; }
  // A strip from `base` along `dir`, curving down by `bend`. `shade(p)` may return [normal, light].
  strip(card, base, dir, side, len, wid, { seg = 1, bend = 0, col = [1, 1, 1], shade = null, sway = 1, fold = 0, dark = 0.65, lift = 0.45, flip = false, hang = false, arch = 0, twist = 0 } = {}) {
    const [u0, v0, u1, v1] = CARDS[card], nrm = new THREE.Vector3().crossVectors(side, dir).normalize(), o = this.count, cols = fold ? 3 : 2;
    const c = base.clone(), d = dir.clone(); let sd = side.clone();
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      if (j) {
        if (arch) { d.y -= arch / seg; d.normalize(); sd = sideOf(d); if (twist) sd.applyAxisAngle(d, twist); c.addScaledVector(d, len / seg); nrm.crossVectors(sd, d).normalize(); }
        else { c.copy(base).addScaledVector(dir, len * t); c.y -= bend * len * t * t; }
      }
      for (let i = 0; i < cols; i++) {
        const f = i / (cols - 1), p = c.clone().addScaledVector(sd, (f - 0.5) * wid);
        if (fold) p.addScaledVector(nrm, -Math.abs(f - 0.5) * fold * wid);
        let n, k = dark + (1 - dark) * t;
        if (shade) { const q = shade(p); n = q[0].clone().lerp(nrm.y < 0 ? nrm.clone().negate() : nrm, 0.2).normalize(); k *= q[1]; }
        else n = (nrm.y < 0 ? nrm.clone().negate() : nrm.clone()).lerp(UP, lift).normalize();
        const fu = flip ? 1 - f : f, fv = hang ? 1 - t : t;
        this.v(p, n, u0 + (u1 - u0) * fu, v1 + (v0 - v1) * fv, mul(col, k), sway * t);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < cols - 1; i++) { const a = o + j * cols + i; this.i.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); }
  }
  // A limb along points. rad(t, angle) or r0..r1.
  tube(pts, r0, r1, sides = 6, col = [1, 1, 1], { shape = null, flat = 1, ao = null, cap = false } = {}) {
    const o = this.count; let len = 0, a = null;
    const rep = Math.max(1, Math.round(r0 * TAU / 2));
    for (let j = 0; j < pts.length; j++) {
      const t = j / (pts.length - 1), d = pts[Math.min(j + 1, pts.length - 1)].clone().sub(pts[Math.max(j - 1, 0)]).normalize();
      if (!a) { a = V(1, 0, 0); if (Math.abs(d.x) > 0.9) a.set(0, 0, 1); }
      a.addScaledVector(d, -a.dot(d)).normalize(); const b = d.clone().cross(a);
      if (j) len += pts[j].distanceTo(pts[j - 1]);
      const R = r0 + (r1 - r0) * t;
      for (let i = 0; i <= sides; i++) {
        const an = (i % sides) / sides * TAU, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
        const r = R * (shape ? shape(t, an, pts[j]) : 1);
        this.rad = !shape && (sides >= 6 || r0 >= 0.2) ? r : sides >= 8 ? R : 0;
        const k = ao ? ao(pts[j], t) : 0.62 + 0.38 * clamp(pts[j].y / 2.5, 0, 1);
        const q = n.clone().multiplyScalar(r); if (flat !== 1) q.addScaledVector(a, -q.dot(a) * (1 - flat));
        this.v(pts[j].clone().add(q), n, i / sides * rep, -len / 2, mul(col, k));
      }
    }
    this.rad = 0;
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < sides; i++) { const q = o + j * (sides + 1) + i; this.i.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1); }
    if (cap) { const e = pts[pts.length - 1], d = e.clone().sub(pts[pts.length - 2]).normalize(), m = this.v(e, d, 0.5, 0.5, mul(col, 0.8)), l = o + (pts.length - 1) * (sides + 1); for (let i = 0; i < sides; i++) this.i.push(l + i, l + i + 1, m); }
  }
  build(bark) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (bark) {
      const n = this.count, E = new Float32Array(n * 4).fill(FAR), S = new Float32Array(n * 4), D = FEEL.relief ? surface(bark).depth * 2 * TUNE.reliefScale : 0;
      for (let i = 0; i < n; i++) { const r = this.r[i]; S.set(r ? [Math.min(D, r * 0.16), 1 / r, Math.max(0, this.p[i * 3 + 1]), 0] : [0, 0, Math.max(0, this.p[i * 3 + 1]), 0], i * 4); }
      g.setAttribute('edge', new THREE.BufferAttribute(E, 4)); g.setAttribute('shell', new THREE.BufferAttribute(S, 4));
    } else g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// A wandering limb. Returns its points.
function limb(r, from, dir, len, seg, { pull = 0, wob = 0.15 } = {}) {
  const pts = [from.clone()], d = dir.clone();
  for (let i = 0; i < seg; i++) {
    d.x += r.range(-wob, wob); d.z += r.range(-wob, wob); d.y += pull + r.range(-wob, wob) * 0.6; d.normalize();
    pts.push(pts[i].clone().addScaledVector(d, len / seg));
  }
  return pts;
}
const along = (pts, t) => { const f = clamp(t, 0, 0.999) * (pts.length - 1), i = Math.floor(f); return pts[i].clone().lerp(pts[i + 1], f - i); };

// Light inside a crown: darker low and deep, normals bent outward from the crown and its clumps.
function crownShade(c, R, sq, clump, cr, floor = 0.42) {
  return p => {
    const g = V((p.x - c.x) / R, (p.y - c.y) / (R * sq), (p.z - c.z) / R), l = p.clone().sub(clump).divideScalar(cr);
    const out = clamp(g.length(), 0, 1.2), up = clamp(g.y * 0.5 + 0.5, 0, 1), lo = clamp(l.y * 0.5 + 0.5, 0, 1);
    const k = floor + (1.12 - floor) * clamp(0.15 + up * 0.45 + out * 0.35 + lo * 0.25 - 0.15, 0, 1);
    return [g.normalize().multiplyScalar(0.6).add(l.normalize().multiplyScalar(0.5)).add(V(0, 0.35, 0)).normalize(), k];
  };
}
// Sprays of leaves around a clump centre, growing outward.
function clump(L, r, at, cr, n, cards, size, col, c, R, sq = 0.7, o = {}) {
  const shade = crownShade(c, R, sq, at, cr, o.floor);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + r()) / n * 1.6, a = i * 2.39996 + r(), h = Math.sqrt(Math.max(0, 1 - y * y));
    const d = V(Math.cos(a) * h, y, Math.sin(a) * h);
    const card = cards[(r() * cards.length) | 0], s = size * r.range(0.8, 1.2), k = r.range(0.88, 1.1), hue = r.range(-0.08, 0.08);
    let base, dir, side;
    if (i % 3) { // lying on the shell of the clump, facing outward
      const face = d.clone().add(V(r.range(-0.5, 0.5), r.range(-0.3, 0.5), r.range(-0.5, 0.5))).normalize();
      dir = UP.clone().addScaledVector(face, -face.y); if (dir.lengthSq() < 0.05) dir = radial(a, 0); dir.normalize().applyAxisAngle(face, r.range(-1.3, 1.3));
      side = dir.clone().cross(face).normalize();
      base = at.clone().add(V(d.x * cr, d.y * cr * sq, d.z * cr).multiplyScalar(r.range(0.45, 0.85))).addScaledVector(dir, -s / 2);
    } else {
      base = at.clone().add(V(d.x * cr, d.y * cr * sq, d.z * cr).multiplyScalar(r.range(0.15, 0.5)));
      dir = V(d.x, d.y * 0.6 + (o.rise ?? 0.25), d.z).normalize();
      side = sideOf(dir).applyAxisAngle(dir, r.range(-1, 1) * (o.roll ?? 1.1));
    }
    L.strip(card, base, dir, side, s, s * aspect(card), { shade, col: [col[0] * k * (1 + hue), col[1] * k, col[2] * k * (1 - hue)], sway: o.sway ?? 0.6, dark: 0.8, flip: r() < 0.5, seg: o.seg || 1, bend: o.bend || 0 });
  }
}

// A broadleaved tree: trunk, limbs, branches and twigs, each ending in a clump of sprays.
function broadleaf(r, T, L, lod, P) {
  const h = r.range(...P.h), fork = h * P.fork, bark = P.bark || [1, 1, 1], lean = V(r.range(-1, 1), 0, r.range(-1, 1)).multiplyScalar(P.lean ?? 0.4);
  const segs = pick(lod, 3, 5, 8), trunk = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs, y = -0.4 + (fork + (h - fork) * 0.45 + 0.4) * t; trunk.push(V(lean.x * t * t + Math.sin(t * 5 + h) * (P.gnarl || 0.08), y, lean.z * t * t + Math.cos(t * 4 + h) * (P.gnarl || 0.08))); }
  const fins = P.fins || 5, ph = r() * 6;
  const shape = (t, an, p) => { const y = Math.max(0, p.y), f = Math.exp(-y / (P.flareH || 0.7)); return 1 + (P.flare ?? 0.5) * f * (0.35 + 0.65 * Math.max(0, Math.cos(an * fins + ph)) ** 2) + 0.05 * Math.sin(an * 3 + y * 1.3); };
  // extra rings low down so the flare has shape
  const low = lod ? [0.05, 0.3, 0.7, 1.2, 1.9].filter(y => y < trunk[1].y - 0.2 || lod > 1).slice(0, lod > 1 ? 5 : 3).map(y => along(trunk, (y + 0.4) / (trunk[segs].y + 0.4))) : [];
  const tp = [...trunk, ...low].sort((a, b) => a.y - b.y);
  T.tube(tp, P.r, P.r * 0.4, pick(lod, 5, 8, P.fins ? 20 : 12), bark, { shape: lod ? shape : null });
  const c = V(lean.x, fork + (h - fork) * 0.55, lean.z), R = P.R * r.range(0.9, 1.1), sq = P.sq || 0.7;
  const nL = pick(lod, 3, P.limbs - 1, P.limbs), clumps = [];
  for (let i = 0; i < nL; i++) {
    const a = i * 2.39996 + r.range(-0.4, 0.4), y = fork + (i / nL) * (h - fork) * 0.45;
    const from = along(trunk, (y + 0.4) / (trunk[segs].y + 0.4));
    const len = R * r.range(0.75, 1.0) * (1 - i / nL * 0.35);
    const pts = limb(r, from, radial(a, r.range(...(P.rise || [0.35, 0.75]))), len, pick(lod, 2, 3, 5), { pull: P.pull ?? 0.06, wob: P.wob ?? 0.16 });
    const lr = P.r * 0.5; T.tube(pts, lr, lr * 0.25, pick(lod, 3, 5, 7), bark);
    clumps.push([pts[pts.length - 1], 1]);
    const nB = pick(lod, 0, 2, P.branches || 3);
    for (let j = 0; j < nB; j++) {
      const t = 0.4 + j * 0.45 / nB, b0 = along(pts, t), ba = a + (j % 2 ? 1 : -1) * r.range(0.5, 1.1);
      const bp = limb(r, b0, radial(ba, r.range(0.2, 0.8)), len * r.range(0.4, 0.55), pick(lod, 1, 2, 3), { pull: 0.08, wob: 0.2 });
      T.tube(bp, lr * 0.45, lr * 0.12, pick(lod, 3, 3, 4), bark);
      clumps.push([bp[bp.length - 1], 0.85]);
      if (lod > 1 && P.twigs) { const tw = limb(r, along(bp, 0.5), radial(ba + r.range(-1.2, 1.2), r.range(0.3, 1)), len * 0.25, 2, { wob: 0.25 }); T.tube(tw, lr * 0.2, 0.015, 3, bark); clumps.push([tw[2], 0.6]); }
    }
    if (P.vines && lod && r() < P.vines) {
      const at = along(pts, r.range(0.5, 0.9)), vl = Math.min(at.y - 1.5, r.range(3, 8));
      L.strip('vine', at, V(0, -1, 0), sideOf(radial(a + 1, 0)), vl, vl * 0.4, { hang: true, sway: 0.5, dark: 1, seg: 2, col: [0.8, 0.85, 0.75] });
      if (lod > 1 && r() < 0.6) { // a liana down to the ground
        const g = V(at.x * 0.5 + r.range(-1, 1), -0.2, at.z * 0.5 + r.range(-1, 1)), m = at.clone().lerp(g, 0.5).add(V(r.range(-0.8, 0.8), -1, r.range(-0.8, 0.8)));
        T.tube(new THREE.QuadraticBezierCurve3(at, m, g).getPoints(6), 0.04, 0.05, 3, mul(bark, 0.7));
      }
    }
  }
  clumps.push([trunk[segs].clone().add(V(0, (h - fork) * 0.3, 0)), 1.3]);
  for (let i = 0; i < 3; i++) clumps.push([c.clone().add(V(Math.cos(i * 2.1) * R * 0.3, R * sq * (i - 1) * 0.3, Math.sin(i * 2.1) * R * 0.3)), 1.3]);
  const per = Math.max(3, Math.round(pick(lod, P.n * 0.14, P.n * 0.4, P.n * 0.85) / clumps.length)), grow = pick(lod, 1.9, 1.35, 1);
  for (const [at, k] of clumps) clump(L, r, at, P.cr * k * (lod < 2 ? 1.25 : 1), Math.round(per * k), P.cards, P.size * grow, P.col || [1, 1, 1], c, R * 1.15, sq, P.o);
  return { c, R, trunk, h, fork };
}

function rosette(L, r, card, n, len, { at = V(0, 0, 0), up = [0.5, 1.2], arch = 1.2, seg = 3, wid = 1, col = [1, 1, 1], sway = 0.5, fold = 0, dark = 0.5, spread = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.6, t = i / n, d = radial(a, up[0] + (up[1] - up[0]) * (t * 0.7 + r() * 0.3)), l = len * r.range(0.75, 1.15) * (1 - t * 0.2);
    const cd = Array.isArray(card) ? card[i % card.length] : card, k = r.range(0.85, 1.1);
    L.strip(cd, at.clone().add(V(Math.cos(a) * spread, 0, Math.sin(a) * spread)), d, sideOf(d), l, l * aspect(cd) * wid, { seg, arch: arch * (1.2 - t * 0.5), col: mul(col, k), sway, fold, dark, flip: r() < 0.5, lift: 0.55 });
  }
}
function tufts(L, r, card, n, h, { spread = 0.5, col = [1, 1, 1], lean = 0.25, seg = 1, sway = 0.7, wid = 1 } = {}) {
  const shade = () => [UP, 1];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI + r() * 0.5, o = r() * TAU, d = r() * spread, s = h * r.range(0.75, 1.2), cd = Array.isArray(card) ? card[i % card.length] : card;
    const side = radial(a, 0), dir = V(0, 1, 0).addScaledVector(sideOf(side), r.range(-lean, lean) * 2).normalize();
    L.strip(cd, V(Math.cos(o) * d, -0.04, Math.sin(o) * d), dir, side, s, s * aspect(cd) * wid, { shade, col: mul(col, r.range(0.85, 1.1)), sway, dark: 0.5, seg, flip: r() < 0.5 });
  }
}
function mat(L, r, card, n, size, { y = 0.04, col = [1, 1, 1], spread = 0.6, dome = 0 } = {}) {
  const shade = () => [UP, 1];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = radial(a, r.range(-0.05, 0.08)), s = size * r.range(0.7, 1.2), o = V(r.range(-spread, spread), y + i * 0.012, r.range(-spread, spread));
    L.strip(card, o.addScaledVector(d, -s / 2), d, sideOf(d), s, s, { shade, col: mul(col, r.range(0.8, 1.1)), sway: 0, dark: 1, seg: dome ? 2 : 1, bend: dome });
  }
}

const GREEN = [0.95, 1, 0.92];
export const SPECIES = {
  palm(r, T, L, lod) {
    const h = r.range(7, 11), lean = r.range(0.8, 2.8), n = pick(lod, 4, 7, 12), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(lean * (1 - (1 - t) ** 1.8), -0.3 + (h + 0.3) * t, Math.sin(t * 3) * 0.15)); }
    T.tube(pts, 0.24, 0.15, pick(lod, 5, 7, 10), [1.05, 1, 0.95], { shape: (t, an, p) => 1 + 0.6 * Math.exp(-Math.max(0, p.y) / 0.4) + (t > 0.97 ? 0.35 : 0) });
    const top = pts[n], nf = pick(lod, 9, 13, 18);
    for (let i = 0; i < nf; i++) {
      const t = i / nf, a = i * 2.39996, up = 1.25 - t * 1.35 + r.range(-0.1, 0.1), d = radial(a, up), len = r.range(3.6, 4.6) * (0.75 + 0.3 * Math.sin(t * 3));
      const old = t > 0.8;
      L.strip('frond', top, d, sideOf(d), len, len * 0.62, { seg: pick(lod, 3, 4, 6), arch: 1.3 + t * 0.5, fold: lod ? 0.55 : 0, twist: r.range(-0.5, 0.5), col: old ? [1.15, 0.95, 0.7] : [0.95 * r.range(0.9, 1.1), 1, 0.9], sway: 1.3, dark: 0.6, lift: 0.6 });
    }
    if (lod) {
      for (let i = 0; i < 3; i++) { const d = radial(r() * TAU, -1.1); L.strip('deadfrond', top.clone().add(V(0, -0.3, 0)), d, sideOf(d), 2.8, 1.1, { seg: 2, arch: 0.3, sway: 0.5 }); }
      if (lod > 1) for (let i = 0; i < 6; i++) { const a = i * 1.1, p = top.clone().add(V(Math.cos(a) * 0.3, -0.35 - (i % 2) * 0.18, Math.sin(a) * 0.3)); T.tube([p.clone().add(V(0, -0.13, 0)), p.clone().add(V(0, -0.06, 0)), p.clone().add(V(0, 0.06, 0)), p.clone().add(V(0, 0.13, 0))], 0.13, 0.13, 6, [0.9, 0.9, 0.5], { shape: t => 0.15 + Math.sin(t * Math.PI) * 0.9 }); }
    }
    return 'palm';
  },
  jungle(r, T, L, lod, v) {
    const bark = [1.25, 1.2, 1.1], cards = [['leaf', 'leaf2', 'leaf'], ['leaf2', 'leaf4', 'leaf2'], ['leaf', 'leaf3', 'leaf2']][v % 3];
    const B = broadleaf(r, T, L, lod, { h: [12, 18], fork: 0.42, r: 0.55, R: 7, sq: 0.75, limbs: 7, branches: 3, twigs: true, cr: 2.8, n: 300, size: 3.1, cards, col: GREEN, bark, flare: 2.6, flareH: 1.1, fins: 5, rise: [0.3, 1.0], pull: 0.0, vines: 0.6, lean: 0.8, o: { floor: 0.38 } });
    if (lod) {
      for (let i = 0; i < (lod > 1 ? 6 : 3); i++) { // roots running out over the ground
        const a = i * 1.05 + r() * 0.5, l = r.range(2.5, 4.5), pts = [0, 0.25, 0.5, 0.75, 1].map(t => V(Math.cos(a + t * 0.4) * (0.4 + l * t), 0.9 * (1 - t) ** 3 + 0.02 - t * 0.12, Math.sin(a + t * 0.4) * (0.4 + l * t)));
        T.tube(pts, 0.2, 0.04, lod > 1 ? 5 : 3, bark);
      }
      // epiphytes and creepers on the trunk
      for (let i = 0; i < (lod > 1 ? 5 : 2); i++) { const at = along(B.trunk, r.range(0.25, 0.7)), a = r() * TAU; rosette(L, r, i % 2 ? 'fern' : 'taro', lod > 1 ? 6 : 4, i % 2 ? 1.3 : 0.8, { at: at.add(V(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35)), seg: 2, up: [0.2, 1.1] }); }
      if (lod > 1 && v % 2 === 0) for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(); L.strip('ivy', V(Math.cos(a) * 0.62, 0.5 + i * 1.3, Math.sin(a) * 0.62), UP, sideOf(radial(a, 0)), 1.8, 1.3, { sway: 0.05, dark: 0.7, lift: 0.3 }); }
    }
    return 'bark';
  },
  broad(r, T, L, lod, v, cards = v % 2 ? ['leaf2', 'leaf2', 'leaf'] : ['leaf2'], col = GREEN) {
    broadleaf(r, T, L, lod, { h: [7.5, 10.5], fork: 0.3, r: 0.32, R: 4, sq: 0.85, limbs: 6, branches: 3, twigs: true, cr: 1.7, n: 240, size: 2.0, cards, col, flare: 0.6, flareH: 0.5, rise: [0.5, 1.0], wob: 0.2 });
    return 'bark';
  },
  autumn(r, T, L, lod, v) { return SPECIES.broad(r, T, L, lod, v, ['autumn'], [1, 0.95, 0.9]); },
  olive(r, T, L, lod) {
    broadleaf(r, T, L, lod, { h: [3.8, 5], fork: 0.3, r: 0.3, R: 2.4, sq: 0.65, limbs: 4, branches: 3, cr: 1.2, n: 130, size: 1.5, cards: ['olive'], bark: [1.3, 1.3, 1.25], flare: 0.7, flareH: 0.5, gnarl: 0.25, wob: 0.3, rise: [0.5, 1.0], lean: 0.5 });
    return 'bark';
  },
  under(r, T, L, lod, v) {
    broadleaf(r, T, L, lod, { h: [4.5, 8], fork: 0.4, r: 0.15, R: 2.8, sq: 0.75, limbs: 5, branches: 2, cr: 1.4, n: 90, size: 1.9, cards: [['leaf', 'leaf3'], ['leaf3', 'leaf'], ['leaf2', 'leaf4']][v % 3], col: GREEN, bark: [1.2, 1.2, 1.1], flare: 0.4, flareH: 0.4, rise: [0.3, 0.7], lean: 0.6, gnarl: 0.15 });
    return 'bark';
  },
  pine(r, T, L, lod, v, snow = 0) {
    const h = r.range(11, 16), scots = v % 3 === 2 && !snow;
    T.tube([V(0, -0.3, 0), V(0, 0.6, 0), V(0.05, h * 0.4, 0), V(0, h * 0.7, 0.05), V(0, h, 0)], 0.3, 0.04, pick(lod, 5, 7, 10), scots ? [1.3, 1.0, 0.85] : [1, 1, 1], { shape: lod ? (t, an, p) => 1 + 0.5 * Math.exp(-Math.max(0, p.y) / 0.5) : null });
    const tiers = pick(lod, 8, 12, 17), y0 = scots ? 0.5 : 0.18;
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers, y = h * (y0 + (0.97 - y0) * t), len = (scots ? 2.6 * Math.sin(Math.PI * (0.25 + t * 0.7)) : (1 - t) ** 0.9 * 3.1) + 0.6, n = Math.round(pick(lod, 5, 6, 7) * (t > 0.75 ? 0.7 : 1));
      const shade = p => { const o = V(p.x, 0, p.z), d = clamp(o.length() / len, 0, 1); return [o.normalize().multiplyScalar(0.8).add(V(0, 0.7, 0)).normalize(), 0.5 + 0.6 * d]; };
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + k * 0.7 + r() * 0.5, d = radial(a, (scots ? 0.35 : -0.1) + t * 0.35), l = len * r.range(0.8, 1.15);
        const col = snow ? [1.2, 1.4, 1.8] : [0.95, 1, 1];
        L.strip('bough', V(0, y, 0), d, sideOf(d).applyAxisAngle(d, r.range(-0.4, 0.4)), l, l * 0.95, { seg: lod ? 2 : 1, arch: scots ? -0.2 : 0.45, col: mul(col, r.range(0.85, 1.1)), shade, sway: 0.35, dark: 0.8, flip: r() < 0.5 });
        if (lod > 1 && t < 0.8) L.strip('bough', V(0, y - 0.1, 0), d, sideOf(d).applyAxisAngle(d, 1.2), l * 0.85, l * 0.6, { col: mul(col, 0.85), shade, sway: 0.35, dark: 0.8 });
        if (snow && i % 2 === 0) L.strip('bough', V(0, y + 0.14, 0), d, sideOf(d), l * 0.8, l * 0.6, { seg: 2, arch: 0.4, col: [5, 3.6, 7], shade: () => [UP, 1], sway: 0.35, dark: 0.8 });
      }
    }
    if (lod > 1) for (let i = 0; i < 8; i++) { const y = r.range(1.2, h * y0 + 0.5), d = radial(r() * TAU, r.range(-0.3, 0.2)); T.tube([V(0, y, 0), d.multiplyScalar(r.range(0.4, 1.2)).add(V(0, y, 0))], 0.04, 0.01, 3); }
    L.strip('bough', V(0, h - 1, 0), UP, V(1, 0, 0), 1.6, 0.9, { sway: 0.3 }); L.strip('bough', V(0, h - 1, 0), UP, V(0, 0, 1), 1.6, 0.9, { sway: 0.3 });
    return 'bark';
  },
  snowpine(r, T, L, lod, v) { return SPECIES.pine(r, T, L, lod, v, 1); },
  bush(r, T, L, lod, v) {
    const cards = [['leaf2'], ['leaf', 'leaf2'], ['leaf2', 'leaf4']][v % 3], c = V(0, 0.55, 0);
    const n = pick(lod, 1, 3, 4);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r(), at = n === 1 ? c : V(Math.cos(a) * 0.45, r.range(0.45, 0.85), Math.sin(a) * 0.45);
      if (lod > 1) T.tube([V(0, -0.1, 0), at], 0.04, 0.015, 3);
      clump(L, r, at, n === 1 ? 0.8 : 0.55, pick(lod, 12, 9, 10), cards, pick(lod, 1.15, 0.95, 0.85), [0.9, 1, 0.85], c, 1.2, 0.8, { floor: 0.4, rise: 0.4, sway: 0.4 });
    }
    return lod > 1 ? 'bark' : undefined;
  },
  banana(r, T, L, lod, v) {
    const stems = lod > 1 ? 2 + (v % 2) : 1;
    for (let s = 0; s < stems; s++) {
      const o = s ? V(Math.cos(s * 2.5) * 0.5, 0, Math.sin(s * 2.5) * 0.5) : V(0, 0, 0), h = s ? r.range(0.8, 1.5) : r.range(1.6, 2.3), top = o.clone().add(V(o.x * 0.3, h, o.z * 0.3));
      T.tube([o.clone().add(V(0, -0.2, 0)), o.clone().lerp(top, 0.5), top], 0.15 * (s ? 0.7 : 1), 0.09, pick(lod, 4, 6, 8), [1.1, 1.5, 0.8]);
      rosette(L, r, ['banana', 'banana2'], pick(lod, 6, 8, 9) - (s ? 3 : 0), s ? 1.7 : 2.4, { at: top.clone().add(V(0, -0.15, 0)), up: [0.55, 1.35], arch: 1.5, seg: pick(lod, 2, 3, 5), fold: lod > 1 ? 0.25 : 0, wid: 1.05, sway: 0.9, dark: 0.6 });
      if (lod > 1 && !s) { const d = radial(r() * TAU, -1.2); L.strip('banana2', top, d, sideOf(d), 1.4, 0.45, { seg: 2, arch: 0.2, col: [1.6, 0.9, 0.6], sway: 0.3 }); }
    }
    return 'bark';
  },
  treefern(r, T, L, lod) {
    const h = r.range(2, 3.5), top = V(0.2, h, 0); T.tube([V(0, -0.2, 0), V(0.15, h * 0.5, 0), top], 0.16, 0.12, pick(lod, 4, 5, 7), [0.7, 0.65, 0.6]);
    rosette(L, r, 'fern', pick(lod, 7, 10, 14), 2.3, { at: top, up: [0.15, 1.0], arch: 1.3, seg: pick(lod, 2, 3, 4), wid: 1.2, sway: 0.7 });
    return 'bark';
  },
  rattan(r, T, L, lod) { // a clumping understorey palm
    rosette(L, r, 'frond', pick(lod, 6, 9, 12), 2.6, { at: V(0, 0.1, 0), up: [0.7, 1.4], arch: 1.5, seg: pick(lod, 2, 3, 5), fold: lod > 1 ? 0.4 : 0, wid: 1.1, sway: 0.7, spread: 0.15 });
  },
  fern(r, T, L, lod) { rosette(L, r, 'fern', pick(lod, 6, 8, 11), 1.25, { up: [0.5, 1.25], arch: 1.5, seg: pick(lod, 2, 2, 3), wid: 1.15 }); },
  taro(r, T, L, lod, v) { rosette(L, r, v % 2 ? 'calathea' : 'taro', pick(lod, 5, 7, 9), v % 2 ? 0.9 : 1.3, { up: [0.7, 1.35], arch: 1.5, seg: pick(lod, 2, 3, 3), fold: lod > 1 ? 0.2 : 0, sway: 0.5 }); },
  grass(r, T, L, lod) { tufts(L, r, 'grass', 3, 0.5, { spread: 0.15, col: [0.95, 1, 0.9] }); },
  // wider patches for dense cover
  meadow(r, T, L, lod, v) { tufts(L, r, v % 2 ? ['grass', 'grass2'] : ['grass', 'grass', 'grass2'], pick(lod, 4, 6, 9), 0.5, { spread: 1.1, lean: 0.12, col: [0.8, 0.9, 0.75] }); },
  tallgrass(r, T, L, lod) { tufts(L, r, ['grass', 'grass2'], pick(lod, 3, 4, 5), 1.0, { spread: 0.6, wid: 0.7 }); },
  drygrass(r, T, L, lod) { tufts(L, r, 'drygrass', pick(lod, 3, 4, 6), 0.6, { spread: 0.8 }); },
  flowers(r, T, L, lod) { tufts(L, r, ['flowers', 'grass2'], 4, 0.5, { spread: 0.6 }); },
  reeds(r, T, L, lod) { tufts(L, r, 'reeds', pick(lod, 3, 4, 6), 1.7, { spread: 0.6, lean: 0.1, wid: 1.3 }); },
  weeds(r, T, L, lod) { rosette(L, r, ['fern', 'calathea'], pick(lod, 4, 5, 7), 0.6, { up: [0.3, 1.0], arch: 1.2, seg: 2, sway: 0.3 }); tufts(L, r, 'grass2', 2, 0.4, { spread: 0.3 }); },
  cover(r, T, L, lod) { // low spreading growth
    for (let i = 0; i < pick(lod, 3, 5, 7); i++) { const a = i * 2.4 + r(), d = radial(a, r.range(0.15, 0.5)), o = V(Math.cos(a) * 0.3 * (i % 3), 0, Math.sin(a) * 0.3 * (i % 3)); L.strip('cover', o, d, sideOf(d), 0.9, 0.9, { seg: 2, arch: 0.7, shade: () => [UP, 1], dark: 0.55, sway: 0.15, col: mul([1, 1, 1], r.range(0.8, 1.1)) }); }
    tufts(L, r, 'grass2', 2, 0.4, { spread: 0.6 });
  },
  litter(r, T, L) { mat(L, r, 'litter', 2, 1.3, { y: 0.06, col: [0.8, 0.8, 0.75] }); },
  thicket(r, T, L, lod) { // a bank of undergrowth
    const shade = p => [V(p.x * 0.15, 0.8 + p.y * 0.1, p.z * 0.15).normalize(), 0.55 + 0.5 * clamp(p.y / 3, 0, 1)];
    for (let i = 0; i < (lod ? 3 : 2); i++) { const a = i * (lod ? 1.047 : 1.571); L.strip('wall', V(0, -0.3, 0), UP, radial(a, 0), 3.2, 6.4, { shade, sway: 0.25, dark: 1, flip: i % 2 === 0 }); }
    if (lod) clump(L, r, V(0, 1.6, 0), 1.8, lod > 1 ? 14 : 8, ['leaf', 'leaf3', 'leaf2'], 2, GREEN, V(0, 1.2, 0), 3, 0.6, { floor: 0.45 });
  },
  far(r, T, L, lod, v, card, h = 16) {
    card ||= v % 2 ? 'tree_far2' : 'tree_far';
    const shade = p => [V(p.x / h * 1.5, (p.y - h * 0.45) / h * 2 + 0.3, p.z / h * 1.5).normalize(), 1];
    for (let i = 0; i < 3; i++) L.strip(card, V(0, -0.4, 0), UP, radial(i * 1.047, 0), h, h * aspect(card), { sway: 0, dark: 0.75, shade, flip: i === 1 });
  },
  farjungle(r, T, L, lod, v) { SPECIES.far(r, T, L, lod, v, v % 3 === 2 ? 'tree_far' : 'tree_far2', 16); },
  farpine(r, T, L, lod, v) { SPECIES.far(r, T, L, lod, v, 'pine_far', 16); },
  farpalm(r, T, L, lod, v) { SPECIES.far(r, T, L, lod, v, 'palm_far', 12); },
};
// Trees worth a cheaper stand-in at a distance.
export const BIG = new Set(['palm', 'jungle', 'broad', 'autumn', 'olive', 'under', 'pine', 'snowpine', 'banana', 'treefern', 'bush']);

const cache = new Map();
export function species(kind, v, lod) {
  const k = `${kind}${v}.${lod}`;
  if (!cache.has(k)) {
    const T = new Geo(), L = new Geo(), bark = SPECIES[kind](rng(v * 977 + kind.length * 31 + kind.charCodeAt(0) * 7), T, L, lod, v);
    cache.set(k, { trunk: T.count && bark ? T.build(bark) : null, leaf: L.build(), bark });
  }
  return cache.get(k);
}
