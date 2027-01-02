// Background crowds. crowd/ draws textured, skinned people; the low-poly instanced figures here
// serve the lowest tier and stand in when assets cannot load.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './runtime/tuning.js';
import { rng } from './runtime/face.js';
import { createPeople, canCrowd } from './crowd/index.js';

export const MOODS = ['idle', 'walk', 'cheer', 'gasp', 'dance', 'panic', 'applaud', 'bow'];
const MOOD_ALIAS = { clap: 'applaud', applause: 'applaud', run: 'panic', flee: 'panic', fear: 'panic', shock: 'gasp', surprise: 'gasp', celebrate: 'cheer', wave: 'cheer', party: 'dance', stand: 'idle', work: 'idle' };

// joints
const HIPS = 0, CHEST = 1, HEAD = 2, ARM_L = 3, ARM_R = 4, FORE_L = 5, FORE_R = 6, LEG_L = 7, LEG_R = 8, SHIN_L = 9, SHIN_R = 10, SKIRT = 11;
// colour slots
const SKIN = 0, HAIR = 1, MAIN = 2, SECOND = 3, TRIM = 4, LEGS = 5, SHOE = 6, FIXED = 7, FACE = 8;

// ------------------------------------------------------------------ geometry
class Build {
  constructor(q) { this.q = q; this.p = []; this.n = []; this.c = []; this.j = []; this.i = []; this.tag = 0; }
  // rows: [[x,y,z, rx,rz, slot, joint, shade?], ...] top to bottom or bottom to top. col: fixed colour.
  tube(rows, seg, o = {}) {
    seg = Math.max(3, Math.round(seg * this.q));
    const base = this.p.length / 3, R = rows.length, fixed = o.col ? new THREE.Color(o.col) : null;
    const down = rows[R - 1][1] < rows[0][1];
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, open = o.a0 !== undefined, S = open ? seg + 1 : seg;
    for (let r = 0; r < R; r++) {
      const [x, y, z, rx, rz, slot, joint, shade = 1] = rows[r];
      const A = rows[Math.max(0, r - 1)], B = rows[Math.min(R - 1, r + 1)];
      const dy = (B[1] - A[1]) || 1e-4, dr = ((B[3] + B[4]) - (A[3] + A[4])) / 2;
      for (let s = 0; s < S; s++) {
        const a = a0 + (a1 - a0) * (s / seg) + (o.twist || 0), sx = Math.sin(a), sz = Math.cos(a);
        let px = x + sx * rx, py = y, pz = z + sz * rz;
        if (o.warp) [px, py, pz] = o.warp(px, py, pz, a, r);
        this.p.push(px, py, pz);
        let nx = sx * rz, ny = -dr / dy * (rx + rz) / 2, nz = sz * rx;
        if (rx < 0.004) { nx = 0; ny = (r === 0) === down ? 1 : -1; nz = 0; }
        const l = Math.hypot(nx, ny, nz) || 1; this.n.push(nx / l, ny / l, nz / l);
        const sl = o.slot ? o.slot(slot, a, r) : slot;
        if (sl === FIXED && fixed) this.c.push(fixed.r * shade, fixed.g * shade, fixed.b * shade); else this.c.push(shade, shade, shade);
        this.j.push(joint, sl, this.tag, o.mat ?? 0);
      }
    }
    for (let r = 0; r < R - 1; r++) for (let s = 0; s < seg; s++) {
      const a = base + r * S + s, b = base + r * S + (s + 1) % S, c = b + S, d = a + S;
      if (down) this.i.push(a, d, c, a, c, b); else this.i.push(a, b, c, a, c, d);
    }
    return this;
  }
  ball(x, y, z, rx, ry, rz, slot, joint, seg = 6, rings = 4, o = {}) {
    rings = Math.max(2, Math.round(rings * (this.q < 1 ? 0.75 : 1))); const rows = [];
    for (let r = 0; r <= rings; r++) { const t = (o.t0 ?? 0) + ((o.t1 ?? 1) - (o.t0 ?? 0)) * r / rings, a = t * Math.PI, k = Math.max(0.001, Math.sin(a)); rows.push([x, y + Math.cos(a) * ry, z, rx * k, rz * k, slot, joint, o.shade ?? 1]); }
    return this.tube(rows, seg, o);
  }
  both(fn) { fn(1, 0); fn(-1, 1); return this; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aJ', new THREE.Float32BufferAttribute(this.j, 4));
    g.setIndex(this.i); return g;
  }
}

// Proportions in metres for a 1.75 m adult; other builds are scaled by the instance matrix.
const ADULT = { hip: 0.95, chest: 1.12, neck: 1.47, sh: [0.19, 1.40], elbow: 1.13, wrist: 0.88, legx: 0.095, knee: 0.52, head: [1.61, 0.105, 0.135, 0.12] };
const SMALL = { hip: 0.72, chest: 0.92, neck: 1.28, sh: [0.2, 1.22], elbow: 0.98, wrist: 0.76, legx: 0.1, knee: 0.4, head: [1.47, 0.16, 0.19, 0.175] };

function head(b, P, o = {}) {
  const [y, rx, ry, rz] = P.head, n = 8;
  b.tube([[0, y + ry, 0, 0.001, 0.001, FACE, HEAD], [0, y + ry * 0.72, 0, rx * 0.74, rz * 0.76, FACE, HEAD], [0, y + ry * 0.2, 0.005, rx, rz, FACE, HEAD],
    [0, y - ry * 0.4, 0.015, rx * 0.9, rz * 0.9, FACE, HEAD], [0, y - ry * 0.85, 0.03, rx * 0.55, rz * 0.6, FACE, HEAD, 0.9], [0, y - ry, 0.03, 0.001, 0.001, FACE, HEAD, 0.8]], n, { mat: 1 });
  b.tube([[0, y - ry * 0.6, 0, rx * 0.5, rx * 0.5, SKIN, HEAD, 0.7], [0, P.neck - 0.04, 0, rx * 0.55, rx * 0.55, SKIN, CHEST, 0.8]], 5, { mat: 1 });
  // nose
  if (b.q >= 1 && !o.noNose) b.tube([[0, y + 0.01, rz * 0.92, 0.012, 0.01, SKIN, HEAD], [0, y - ry * 0.3, rz * 1.02, rx * 0.2, rz * 0.2, SKIN, HEAD], [0, y - ry * 0.38, rz * 0.95, 0.001, 0.001, SKIN, HEAD, 0.8]], 4, { mat: 1 });
}
function hairCap(b, P, len = 0.5, grow = 1.12) {
  const [y, rx, ry, rz] = P.head;
  b.ball(0, y + ry * 0.12, -rz * 0.12, rx * grow, ry * 1.02, rz * grow, HAIR, HEAD, 8, 3, { t1: len, warp: (x, yy, z, a) => [x, yy + Math.max(0, Math.cos(a)) * ry * 0.35 * (1 - (yy - y) / ry * 0.8), z] });
}
function arms(b, P, sleeve, cuff, r = 0.05, o = {}) {
  const [sx, sy] = P.sh, x = sx + 0.02;
  b.both((s, i) => {
    const A = ARM_L + i, F = FORE_L + i, X = s * x;
    b.tube([[X - s * 0.02, sy + r * 1.1, 0, 0.001, 0.001, o.puff ? o.puffSlot ?? sleeve : sleeve, A], [X, sy + r * 0.3, 0, r * (o.puff || 1.1), r * (o.puff || 1.1), o.puff ? o.puffSlot ?? sleeve : sleeve, A],
      [X, (sy + P.elbow) / 2, 0, r, r, sleeve, A], [X, P.elbow, 0, r * 0.85, r * 0.85, sleeve, F]], 5, { mat: o.mat });
    b.tube([[X, P.elbow + 0.02, 0, r * 0.88, r * 0.88, o.fore ?? sleeve, F], [X, P.wrist + 0.03, 0, r * (o.bell || 0.72), r * (o.bell || 0.72), o.fore ?? sleeve, F], [X, P.wrist, 0, r * (o.bell || 0.7), r * (o.bell || 0.7), cuff, F]], 5, { mat: o.mat });
    b.tube([[X, P.wrist + 0.01, 0, r * 0.55, r * 0.7, o.hand ?? SKIN, F], [X, P.wrist - 0.07, 0.005, r * 0.6, r * 0.95, o.hand ?? SKIN, F], [X, P.wrist - 0.14, 0.01, 0.001, 0.001, o.hand ?? SKIN, F]], 4, { mat: o.hand ? o.mat : 1 });
  });
}
function legs(b, P, r = 0.075, o = {}) {
  b.both((s, i) => {
    const L = LEG_L + i, S = SHIN_L + i, X = s * P.legx;
    b.tube([[X, P.hip + 0.05, 0, r * 1.05, r * 1.1, LEGS, L, 0.8], [X, (P.hip + P.knee) / 2, 0, r * (o.puff || 0.95), r * (o.puff || 1), LEGS, L], [X, P.knee, 0, r * 0.72, r * 0.75, LEGS, S]], 5, { mat: o.mat });
    b.tube([[X, P.knee + 0.02, 0, r * 0.72, r * 0.75, o.hose ?? LEGS, S], [X, P.knee * 0.62, -0.005, r * 0.72, r * 0.75, o.boot ? SHOE : o.hose ?? LEGS, S], [X, 0.08, 0, r * 0.5, r * 0.55, SHOE, S]], 5, { mat: o.mat });
    b.tube([[X, 0.11, 0.0, r * 0.55, r * 0.6, SHOE, S], [X, 0.05, 0.05, r * 0.72, r * 1.6, SHOE, S], [X, 0, 0.06, r * 0.72, r * 1.65, SHOE, S, 0.6]], 5, { mat: o.mat });
  });
}
function torso(b, P, w, o = {}) {
  // w: [shoulder, chest, waist, hip] half widths
  const [s, c, wa, h] = w, d = o.d || 0.68, top = P.sh[1], sl = o.slot ?? MAIN, mat = o.mat;
  const rows = [[0, P.neck + 0.01, 0, 0.07, 0.065, o.collar ?? sl, CHEST], [0, top + 0.05, 0, s * 0.85, c * d * 0.7, o.yoke ?? sl, CHEST], [0, top - 0.02, 0, s, c * d * 0.9, sl, CHEST],
    [0, top - 0.14, 0.01 + (o.bust || 0), c, c * d + (o.bust || 0), sl, CHEST], [0, P.chest, o.belly ? o.belly * 0.5 : 0, wa, wa * d + (o.belly || 0), sl, CHEST],
    [0, P.chest - 0.05, o.belly ? o.belly * 0.5 : 0, wa * 1.02, wa * d * 1.03 + (o.belly || 0), o.belt ?? sl, HIPS], [0, P.hip, 0, h, h * d, o.low ?? sl, HIPS]];
  if (!o.skirt) rows.push([0, P.hip - (o.hem ?? 0.1), 0, h * (o.flare || 0.9), h * d * (o.flare || 0.9), o.hemSlot ?? o.low ?? sl, HIPS, 0.85], [0, P.hip - (o.hem ?? 0.1) + 0.02, 0, 0.001, 0.001, o.low ?? sl, HIPS, 0.5]);
  b.tube(rows, 8, { mat, slot: o.front ? (q, a, r) => (Math.abs(Math.sin(a)) < 0.1 && Math.cos(a) > 0 && r > 1 && r < 5 ? o.front : q) : null });
}
function skirt(b, P, r0, r1, y1 = 0.03, o = {}) {
  const y0 = P.chest - 0.04, rows = [], n = b.q < 1 ? 3 : 4;
  for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * Math.pow(t, o.bell || 0.8); rows.push([0, y0 + (y1 - y0) * t, 0, r, r * (0.75 + 0.2 * t), i === n ? o.hem ?? MAIN : MAIN, i === 0 ? HIPS : SKIRT, 0.85 + 0.15 * t]); }
  if (o.hem !== undefined) { const L = rows[n], M = rows[n - 1]; rows.splice(n, 0, [0, L[1] + 0.08, 0, L[3] * 0.8 + M[3] * 0.2, L[4] * 0.8 + M[4] * 0.2, MAIN, SKIRT]); }
  b.tube(rows, 10, { slot: o.front ? (q, a) => (Math.abs(Math.sin(a)) < 0.1 && Math.cos(a) > 0 ? o.front : q) : null });
  if (y1 > 0.1) b.both((s, i) => b.tube([[s * P.legx, y1 + 0.15, 0, 0.045, 0.045, LEGS, SHIN_L + i], [s * P.legx, 0.06, 0, 0.035, 0.04, SHOE, SHIN_L + i], [s * P.legx, 0, 0.05, 0.05, 0.11, SHOE, SHIN_L + i]], 4));
}
const opt = (b, tag, fn) => { b.tag = tag; fn(); b.tag = 0; };

// Each kind: shapes [{ P, build(b), tags: [[choices]], share }] and palettes.
const SHAPES = {
  man(b, P) {
    head(b, P); torso(b, P, [0.19, 0.175, 0.15, 0.165], { collar: SECOND, belt: SHOE, hem: 0.16, flare: 1.12, front: SECOND }); arms(b, P, SECOND, MAIN, 0.05, { puff: 1.35, puffSlot: MAIN }); legs(b, P, 0.078, { boot: true });
    hairCap(b, P, 0.55);
    opt(b, 1, () => b.tube([[0, 1.82, -0.01, 0.001, 0.001, MAIN, HEAD], [0.02, 1.79, -0.01, 0.15, 0.15, MAIN, HEAD], [0, 1.70, -0.01, 0.125, 0.135, TRIM, HEAD]], 7));
    opt(b, 2, () => b.tube([[0, 1.86, -0.01, 0.001, 0.001, SECOND, HEAD], [0, 1.84, -0.01, 0.1, 0.11, SECOND, HEAD], [0, 1.71, -0.01, 0.115, 0.13, TRIM, HEAD], [0, 1.70, -0.01, 0.2, 0.21, SECOND, HEAD], [0, 1.69, -0.01, 0.11, 0.12, SECOND, HEAD, 0.5]], 8));
  },
  woman(b, P) {
    head(b, P); torso(b, P, [0.16, 0.15, 0.115, 0.16], { collar: SKIN, bust: 0.025, skirt: true, belt: TRIM, front: SECOND }); arms(b, P, SECOND, MAIN, 0.04, { puff: 1.6, puffSlot: MAIN });
    skirt(b, P, 0.13, 0.36, 0.06, { front: SECOND, hem: TRIM }); hairCap(b, P, 0.62);
    opt(b, 1, () => b.ball(0, 1.70, -0.12, 0.07, 0.07, 0.07, HAIR, HEAD, 6, 3));
    opt(b, 2, () => b.tube([[0, 1.66, -0.07, 0.11, 0.07, HAIR, HEAD], [0, 1.48, -0.1, 0.12, 0.06, HAIR, HEAD], [0, 1.32, -0.12, 0.08, 0.03, HAIR, CHEST, 0.8]], 6));
    opt(b, 3, () => b.tube([[0, 1.79, -0.03, 0.001, 0.001, SECOND, HEAD], [0, 1.76, -0.03, 0.12, 0.13, SECOND, HEAD], [0, 1.66, -0.05, 0.135, 0.13, SECOND, HEAD], [0, 1.56, -0.08, 0.1, 0.08, SECOND, HEAD, 0.8]], 7));
  },
  gent(b, P) {
    head(b, P); torso(b, P, [0.2, 0.18, 0.145, 0.16], { collar: TRIM, yoke: TRIM, belt: TRIM, hem: 0.22, flare: 1.2, hemSlot: TRIM, front: SECOND }); arms(b, P, MAIN, TRIM, 0.052, { puff: 1.5, puffSlot: SECOND, bell: 0.95 }); legs(b, P, 0.078, { puff: 1.25, hose: SECOND, boot: true });
    hairCap(b, P, 0.6);
    opt(b, 1, () => b.tube([[0, 1.80, 0, 0.001, 0.001, MAIN, HEAD], [0, 1.78, 0, 0.17, 0.17, MAIN, HEAD], [0, 1.70, 0, 0.125, 0.135, TRIM, HEAD]], 8));
    opt(b, 1, () => b.tube([[0.08, 1.98, -0.12, 0.001, 0.001, FIXED, HEAD], [0.1, 1.88, -0.06, 0.02, 0.05, FIXED, HEAD], [0.11, 1.74, 0.02, 0.01, 0.015, FIXED, HEAD]], 4, { col: '#e8e0d0' }));
    opt(b, 2, () => b.tube([[0, 1.50, -0.08, 0.2, 0.06, SECOND, CHEST], [0, 1.1, -0.16, 0.27, 0.06, SECOND, HIPS], [0, 0.45, -0.24, 0.32, 0.05, SECOND, HIPS, 0.8]], 6));
  },
  lady(b, P) {
    head(b, P); torso(b, P, [0.165, 0.15, 0.11, 0.17], { collar: SKIN, yoke: SKIN, bust: 0.03, skirt: true, belt: TRIM, front: SECOND }); arms(b, P, MAIN, TRIM, 0.04, { puff: 1.9, puffSlot: SECOND, bell: 1.3 });
    skirt(b, P, 0.13, 0.5, 0.02, { bell: 0.6, front: SECOND, hem: TRIM }); hairCap(b, P, 0.6);
    opt(b, 1, () => b.ball(0, 1.78, -0.04, 0.1, 0.11, 0.1, HAIR, HEAD, 6, 4));
    opt(b, 2, () => b.tube([[0, 2.15, -0.25, 0.001, 0.001, MAIN, HEAD], [0, 1.9, -0.12, 0.07, 0.07, MAIN, HEAD], [0, 1.70, -0.03, 0.12, 0.13, TRIM, HEAD]], 7));
    opt(b, 3, () => b.tube([[0, 1.66, -0.07, 0.12, 0.08, HAIR, HEAD], [0, 1.45, -0.11, 0.15, 0.07, HAIR, HEAD], [0, 1.2, -0.13, 0.1, 0.03, HAIR, CHEST, 0.8]], 6));
  },
  hazmat(b, P) {
    const W = { col: '#d4d0c4' }, B = { col: '#2c4a8a' };
    b.tube([[0, 1.74, 0, 0.001, 0.001, FIXED, HEAD], [0, 1.71, 0, 0.17, 0.17, FIXED, HEAD], [0, 1.62, 0, 0.23, 0.23, FIXED, HEAD], [0, 1.36, 0, 0.24, 0.24, FIXED, HEAD], [0, 1.24, 0.01, 0.29, 0.25, FIXED, CHEST],
      [0, 1.05, 0.02, 0.31, 0.27, FIXED, CHEST], [0, 0.85, 0.02, 0.33, 0.28, FIXED, HIPS], [0, 0.62, 0.01, 0.34, 0.28, FIXED, HIPS, 0.9], [0, 0.64, 0, 0.001, 0.001, FIXED, HIPS, 0.5]], 8, W);
    b.tube([[0, 1.60, 0.02, 0.245, 0.235, FIXED, HEAD], [0, 1.44, 0.02, 0.255, 0.245, FIXED, HEAD]], 4, { col: '#58b040', a0: -0.85, a1: 0.85, mat: 3 });
    b.tube([[0, 1.63, 0.015, 0.24, 0.232, FIXED, HEAD], [0, 1.41, 0.015, 0.252, 0.242, FIXED, HEAD]], 4, { col: '#4a4c48', a0: -1.0, a1: 1.0 });
    b.tube([[0, 1.2, 0.27, 0.001, 0.001, FIXED, CHEST], [0, 1.14, 0.285, 0.07, 0.02, FIXED, CHEST], [0, 1.08, 0.29, 0.001, 0.001, FIXED, CHEST]], 3, { col: '#2a2a28', twist: Math.PI });
    const [sx, sy] = P.sh;
    b.both((s, i) => {
      const X = s * (sx + 0.08), A = ARM_L + i, F = FORE_L + i;
      b.tube([[X - s * 0.05, sy + 0.04, 0, 0.07, 0.08, FIXED, A], [X, P.elbow, 0, 0.075, 0.075, FIXED, F]], 5, B);
      b.tube([[X, P.elbow + 0.02, 0, 0.075, 0.075, FIXED, F], [X, P.wrist, 0, 0.07, 0.07, FIXED, F], [X, P.wrist - 0.08, 0, 0.08, 0.09, FIXED, F], [X, P.wrist - 0.15, 0, 0.001, 0.001, FIXED, F]], 5, B);
      const L = s * 0.13;
      b.tube([[L, 0.7, 0, 0.1, 0.1, FIXED, LEG_L + i, 0.8], [L, P.knee, 0, 0.09, 0.09, FIXED, SHIN_L + i]], 5, W);
      b.tube([[L, P.knee + 0.03, 0, 0.1, 0.1, FIXED, SHIN_L + i], [L, 0.12, 0, 0.1, 0.1, FIXED, SHIN_L + i], [L, 0.06, 0.06, 0.11, 0.17, FIXED, SHIN_L + i], [L, 0, 0.06, 0.11, 0.17, FIXED, SHIN_L + i, 0.6]], 5, B);
    });
  },
  elf(b, P) {
    head(b, P); torso(b, P, [0.2, 0.19, 0.17, 0.19], { collar: TRIM, belt: SHOE, hem: 0.2, flare: 1.15, front: SECOND }); arms(b, P, MAIN, TRIM, 0.06); legs(b, P, 0.09, { boot: true });
    hairCap(b, P, 0.5);
    b.tube([[0, 1.86, -0.06, 0.001, 0.001, MAIN, HEAD], [0, 1.72, -0.02, 0.12, 0.13, MAIN, HEAD], [0, 1.58, -0.01, 0.185, 0.2, TRIM, HEAD]], 7);
    b.both(s => b.tube([[s * 0.27, 1.58, -0.03, 0.001, 0.001, SKIN, HEAD], [s * 0.2, 1.5, -0.01, 0.03, 0.02, SKIN, HEAD], [s * 0.15, 1.44, 0, 0.03, 0.03, SKIN, HEAD]], 4, { mat: 1 }));
  },
  peasant(b, P) {
    head(b, P); torso(b, P, [0.2, 0.19, 0.17, 0.175], { collar: SECOND, belt: SHOE, hem: 0.2, flare: 1.15, belly: 0.03 }); arms(b, P, SECOND, SECOND, 0.055, { fore: SKIN }); legs(b, P, 0.082, { boot: true });
    hairCap(b, P, 0.6, 1.18);
    opt(b, 1, () => b.tube([[0, 1.80, -0.02, 0.001, 0.001, MAIN, HEAD], [0, 1.74, -0.02, 0.13, 0.14, MAIN, HEAD], [0, 1.58, -0.04, 0.14, 0.14, MAIN, HEAD], [0, 1.42, -0.01, 0.25, 0.18, MAIN, CHEST]], 7, { a0: 0.7, a1: Math.PI * 2 - 0.7 }));
    opt(b, 2, () => b.tube([[0, 1.56, 0.07, 0.09, 0.07, HAIR, HEAD], [0, 1.46, 0.08, 0.07, 0.06, HAIR, HEAD], [0, 1.40, 0.09, 0.001, 0.001, HAIR, HEAD]], 6));
    // pitchfork in the right hand
    const X = -(P.sh[0] + 0.02), W = { col: '#6a4a2a' };
    b.tube([[X, 1.9, 0.04, 0.018, 0.018, FIXED, FORE_R], [X, 0.3, 0.04, 0.018, 0.018, FIXED, FORE_R]], 3, W);
    for (const d of [-0.07, 0, 0.07]) b.tube([[X + d, 2.15, 0.04, 0.001, 0.001, FIXED, FORE_R], [X + d, 1.95, 0.04, 0.012, 0.012, FIXED, FORE_R], [X, 1.88, 0.04, 0.012, 0.012, FIXED, FORE_R]], 3, { col: '#8a8c90', mat: 2 });
  },
  knight(b, P) {
    const M = { mat: 2 };
    b.tube([[0, 1.80, 0, 0.001, 0.001, MAIN, HEAD], [0, 1.76, 0, 0.1, 0.11, MAIN, HEAD], [0, 1.66, 0, 0.135, 0.15, MAIN, HEAD], [0, 1.60, 0.01, 0.135, 0.16, MAIN, HEAD], [0, 1.58, 0.01, 0.13, 0.16, SHOE, HEAD, 0.3], [0, 1.56, 0.015, 0.135, 0.165, MAIN, HEAD], [0, 1.47, 0.01, 0.12, 0.14, MAIN, HEAD, 0.8]], 8, M);
    torso(b, P, [0.21, 0.2, 0.16, 0.18], { collar: MAIN, belt: SHOE, hem: 0.2, flare: 1.2, low: SECOND, mat: 2 }); arms(b, P, MAIN, MAIN, 0.06, { puff: 1.6, hand: MAIN, mat: 2 }); legs(b, P, 0.085, M);
    opt(b, 1, () => b.tube([[0, 1.92, -0.08, 0.001, 0.001, TRIM, HEAD], [0, 1.86, -0.04, 0.03, 0.1, TRIM, HEAD], [0, 1.78, 0, 0.02, 0.05, TRIM, HEAD]], 5));
    const X = -(P.sh[0] + 0.02);
    b.tube([[X, 2.5, 0.04, 0.001, 0.001, FIXED, FORE_R], [X, 2.3, 0.04, 0.04, 0.015, FIXED, FORE_R], [X, 2.25, 0.04, 0.015, 0.015, FIXED, FORE_R]], 4, { col: '#b0b4bc', mat: 2 });
    b.tube([[X, 2.26, 0.04, 0.018, 0.018, FIXED, FORE_R], [X, 0.1, 0.04, 0.018, 0.018, FIXED, FORE_R]], 3, { col: '#5a3c24' });
  },
  patron(b, P) {
    head(b, P); torso(b, P, [0.22, 0.21, 0.2, 0.19], { collar: SECOND, belt: TRIM, hem: 0.18, flare: 1.1, belly: 0.06, front: SECOND }); arms(b, P, SECOND, MAIN, 0.06, { bell: 1.2 }); legs(b, P, 0.088, { boot: true });
    hairCap(b, P, 0.6, 1.15);
    opt(b, 1, () => b.tube([[0, 1.84, 0, 0.001, 0.001, SHOE, HEAD], [0, 1.8, 0, 0.12, 0.12, SHOE, HEAD], [0, 1.72, 0, 0.24, 0.22, SHOE, HEAD], [0, 1.70, 0, 0.12, 0.12, SHOE, HEAD]], 6));
    opt(b, 2, () => b.tube([[0, 2.1, -0.1, 0.001, 0.001, SHOE, HEAD], [0, 1.72, -0.01, 0.12, 0.12, SHOE, HEAD], [0, 1.70, 0, 0.28, 0.28, SHOE, HEAD], [0, 1.69, 0, 0.1, 0.1, SHOE, HEAD]], 8));
    opt(b, 3, () => b.tube([[0, 1.56, 0.07, 0.1, 0.07, HAIR, HEAD], [0, 1.44, 0.09, 0.08, 0.06, HAIR, HEAD], [0, 1.36, 0.1, 0.001, 0.001, HAIR, HEAD]], 6));
    const X = P.sh[0] + 0.02; b.tube([[X, P.wrist - 0.0, 0.08, 0.05, 0.05, FIXED, FORE_L], [X, P.wrist - 0.16, 0.08, 0.055, 0.055, FIXED, FORE_L]], 5, { col: '#8a6a40' });
  },
};

const SKINS = ['#e0b090', '#d09a78', '#c08868', '#a87050', '#8a5a3c', '#6a4430', '#d8a888', '#c49070'];
const HAIRS = ['#2a1c14', '#4a2e1c', '#6a4426', '#8a5a30', '#b08a50', '#8a3c1c', '#1e1814', '#9a948c'];
const KINDS = {
  town: { shapes: [['man', ADULT, 1, [[0, 0, 1, 2]]], ['woman', ADULT, 0.95, [[1, 2, 3]]]], h: 1,
    main: ['#7a3a4a', '#3e5a7a', '#5a7a48', '#a0703a', '#6a4a7a', '#8a4a30', '#3a6a68', '#b0a080'], second: ['#d8ccb0', '#c8b898', '#b8a8c0', '#d0b0a0', '#a8b8a0'], trim: ['#b08a40', '#7a2a2a', '#e0d8c8'], legs: ['#5a4a3a', '#4a4a58', '#6a5a40', '#3e4a3a'] },
  gala: { shapes: [['gent', ADULT, 1, [[0, 1, 2, 0]]], ['lady', ADULT, 0.95, [[1, 2, 3, 1]]]], h: 1,
    main: ['#8a1e2e', '#2a3e7a', '#2e6a4a', '#6a2e7a', '#b08a30', '#1e6a78', '#a04a6a', '#c8c0b0', '#3a2a4a'], second: ['#d8c8a0', '#e0d8d0', '#c8a0b0', '#90a8c8', '#d0b060'], trim: ['#c8a048', '#d8b860', '#c0c0c8'], legs: ['#d8ccb0', '#3a3040', '#5a2a30', '#2e3a58'] },
  elves: { shapes: [['hazmat', SMALL, 0.72, []]], h: 0.72, work: 1, main: ['#d4d0c4'], second: ['#2c4a8a'], trim: ['#2c4a8a'], legs: ['#d4d0c4'] },
  workers: { shapes: [['elf', SMALL, 0.72, []]], h: 0.72, work: 1, main: ['#4a5a78', '#56607a', '#46586a'], second: ['#6a5040', '#5a4a40'], trim: ['#7a3a48', '#6a4a60'], legs: ['#4a3e48', '#3e3a44'] },
  mob: { shapes: [['peasant', ADULT, 1, [[0, 1, 2], [0, 2]]]], h: 1, hold: 1, main: ['#6a5a3a', '#5a4a32', '#6a6a40', '#7a5a3a', '#4e4a3a'], second: ['#a89878', '#8a7a60', '#b0a080'], trim: ['#5a4030'], legs: ['#4a3e30', '#5a5040', '#3e3a30'] },
  guards: { shapes: [['knight', ADULT, 1.08, [[0, 0, 1]]]], h: 1.08, hold: 1, still: 1, main: ['#a8acb4', '#9a9ea8'], second: ['#7a2a2a', '#6a3a2a'], trim: ['#a02020', '#c8a040'], legs: ['#989ca4'] },
  tavern: { shapes: [['patron', ADULT, 1.02, [[0, 1, 2, 3]]]], h: 1, main: ['#5a2a24', '#3a3a2e', '#4a3a4a', '#2e3a3a', '#6a4a2a'], second: ['#a89a80', '#8a8070', '#7a6a5a'], trim: ['#a08040', '#3a2a20'], legs: ['#3a3028', '#4a3a30'] },
};
export const CROWD_KINDS = Object.keys(KINDS);

// ------------------------------------------------------------------ shader
const VPARS = /* glsl */`
attribute vec4 aJ; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
uniform vec4 uMood;   // from, to, blend, time
uniform vec4 uRig0;   // hip, chest, neck, knee
uniform vec4 uRig1;   // shoulder x, shoulder y, elbow, leg x
uniform vec4 uRig2;   // head y, head r, hold, work
uniform vec4 uMove;   // carry speed, arm scale
uniform vec3 uPal[40];
varying vec4 vCr; varying vec3 vCrP;
mat3 crX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 crY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 crZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
struct CrPose { vec4 body; vec4 head; vec4 armL; vec4 armR; vec4 leg; }; // body: lean, twist, roll, lift | head: pitch, yaw, roll, mouth | arm: fwd, out, elbow, inward | leg: L, R, kneeL, kneeR
CrPose crPose(float m, float t, float sd) {
  CrPose p; float ph = sd * 6.283, v = fract(sd * 7.31), w = fract(sd * 13.7);
  float br = sin(t * 1.7 + ph);
  p.body = vec4(0.02 * br, 0., 0.015 * sin(t * 0.7 + ph), 0.);
  p.head = vec4(0., 0.35 * sin(t * 0.4 + ph * 3.) * sin(t * 0.23 + ph), 0., 0.);
  p.armL = vec4(0.05, 0.10, 0.2, 0.); p.armR = vec4(0.05, 0.10, 0.2, 0.); p.leg = vec4(0.);
  if (m < 0.5) {
    if (uRig2.w > 0.5) { float s = sin(t * 4. + ph); p.body.x = 0.18 + 0.05 * s; p.head.x = 0.25; p.armL = vec4(0.7 + 0.25 * s, 0.1, 0.9, 0.2); p.armR = vec4(0.7 - 0.25 * s, 0.1, 0.9, 0.2); }
    else if (v < 0.25) { p.armL = vec4(0.35, 0.05, 1.3, 0.6); p.armR = vec4(0.35, 0.05, 1.3, 0.6); }
    else if (v < 0.4) { p.armR = vec4(0.5 + 0.2 * sin(t * 2. + ph), 0.2, 1.2 + 0.3 * sin(t * 3. + ph), 0.2); p.head.w = 0.3 * step(0.3, sin(t * 9. + ph)); }
    else if (v < 0.5) { p.armL = vec4(-0.1, 0.6, 0.3, 1.6); p.armR = p.armL; }
  } else if (m < 1.5 || (m > 4.5 && m < 5.5)) {
    bool run = m > 4.; float f = run ? 11. : 6.2, a = run ? 0.75 : 0.42, s = sin(t * f * (0.9 + 0.2 * v) + ph);
    p.leg = vec4(s * a, -s * a, max(0., -cos(t * f * (0.9 + 0.2 * v) + ph)) * a * 1.6 + 0.1, max(0., cos(t * f * (0.9 + 0.2 * v) + ph)) * a * 1.6 + 0.1);
    p.body = vec4(run ? 0.25 : 0.05, s * 0.12, 0., abs(cos(t * f * (0.9 + 0.2 * v) + ph)) * (run ? 0.07 : 0.03));
    if (run) { float q = sin(t * 13. + ph); p.armL = vec4(0.3 + 0.3 * q, 2.3 + 0.3 * q, 0.5, 0.); p.armR = vec4(0.3 - 0.3 * q, 2.3 - 0.3 * q, 0.5, 0.); p.head = vec4(-0.25, 0.5 * sin(t * 3. + ph), 0., 1.); }
    else { p.armL = vec4(-s * 0.4, 0.1, 0.3, 0.); p.armR = vec4(s * 0.4, 0.1, 0.3, 0.); }
  } else if (m < 2.5) {
    float f = 7. + 2.5 * v, s = sin(t * f + ph), j = max(0., s);
    p.body = vec4(-0.06, 0.1 * sin(t * 2. + ph), 0.05 * s, j * (w < 0.6 ? 0.12 : 0.03));
    p.head = vec4(-0.2, 0., 0.08 * s, 0.6 + 0.4 * s);
    if (w < 0.45) { p.armL = vec4(0.2, 2.5 + 0.2 * s, 0.3 + 0.3 * j, 0.); p.armR = vec4(0.2, 2.5 - 0.2 * s, 0.4, 0.); }
    else if (w < 0.75) { p.armR = vec4(0.3 + 0.3 * j, 2.4, 0.2 + 1.0 * (1. - j), 0.); p.armL = vec4(0.3, 0.3, 1.4, 0.3); }
    else { p.armR = vec4(0.2, 2.2 + 0.35 * sin(t * 9. + ph), 0.5, 0.3 * sin(t * 9. + ph)); p.armL = vec4(0.2, 2.2 - 0.35 * sin(t * 9. + ph), 0.5, 0.); }
    p.leg = vec4(0.1 * (1. - j), 0.1 * (1. - j), 0.25 * (1. - j), 0.25 * (1. - j));
  } else if (m < 3.5) {
    float s = sin(t * 18. + ph) * 0.01;
    p.body = vec4(-0.14 - 0.06 * v + s, 0., 0., 0.); p.head = vec4(-0.12, 0.15 * sin(t * 0.8 + ph), 0., 1.);
    if (w < 0.5) { p.armL = vec4(0.75, 0.35, 2.25, 0.25); p.armR = p.armL; }
    else if (w < 0.8) { p.armR = vec4(0.8, 0.15, 2.3, 0.55); p.armL = vec4(0.2, 0.35, 0.6, 0.); }
    else { p.armL = vec4(0.5, 0.7, 1.5, 0.); p.armR = p.armL; }
  } else if (m < 4.5) {
    float f = 7.5, s = sin(t * f * 0.5 + ph * 0.3), b = abs(sin(t * f + ph * 0.3));
    p.body = vec4(0.08 * b, 0.45 * s, 0.12 * s, 0.06 * b - 0.04);
    p.head = vec4(0.1 * b, -0.3 * s, -0.1 * s, 0.5);
    if (w < 0.4) { p.armL = vec4(0.3, 1.6 + 0.9 * s, 0.6, 0.); p.armR = vec4(0.3, 1.6 - 0.9 * s, 0.6, 0.); }
    else if (w < 0.7) { p.armL = vec4(0.6 + 0.5 * s, 0.4, 1.5, 0.3); p.armR = vec4(0.6 - 0.5 * s, 0.4, 1.5, 0.3); }
    else { p.armL = vec4(0.4, 2.4, 0.5 + 0.4 * b, 0.4 * s); p.armR = vec4(0.4, 2.4, 0.5 + 0.4 * b, -0.4 * s); }
    p.leg = vec4(max(s, 0.) * 0.5 + 0.15, max(-s, 0.) * 0.5 + 0.15, max(s, 0.) * 0.8 + 0.25, max(-s, 0.) * 0.8 + 0.25);
  } else if (m < 6.5) {
    float c = abs(sin(t * (8. + 3. * v) + ph));
    p.armL = vec4(0.75, 0.12 + 0.12 * c, 1.25, 0.75 - 0.4 * c); p.armR = p.armL;
    p.head = vec4(0.06 * sin(t * 3. + ph), 0., 0., 0.3); p.body.x = 0.04;
  } else {
    float s = 0.75 + 0.1 * v + 0.03 * br;
    p.body = vec4(s, 0., 0., 0.); p.head = vec4(0.3, 0., 0., 0.);
    p.armR = vec4(0.5, 0.2, 1.6, 1.0); p.armL = vec4(-0.3, 0.5, 0.3, 0.);
  }
  if (uRig2.z > 0.5) { p.armR = vec4(0.25 + (m > 1.5 && m < 2.5 ? 0.6 + 0.3 * sin(t * 8. + ph) : 0.), 0.12, 1.2, 0.); if (m > 1.5 && m < 2.5) p.armR.z = 0.6; }
  return p;
}
CrPose crMix(CrPose a, CrPose b, float k) { CrPose p; p.body = mix(a.body, b.body, k); p.head = mix(a.head, b.head, k); p.armL = mix(a.armL, b.armL, k); p.armR = mix(a.armR, b.armR, k); p.leg = mix(a.leg, b.leg, k); return p; }

vec3 crP, crN; float crMouth;
void crAnimate() {
  float sd = iA.x, t = uMood.w; int j = int(aJ.x + 0.5);
  float k = clamp(uMood.z * 1.6 - fract(sd * 3.17) * 0.6, 0., 1.); k = k * k * (3. - 2. * k);
  CrPose p = crPose(uMood.y, t, sd);
  if (k < 1.) p = crMix(crPose(uMood.x, t, sd), p, k);
  if (uMove.x > 0.01) { float s = sin(t * 10. + sd * 6.283), c = cos(t * 10. + sd * 6.283); p.leg = mix(p.leg, vec4(s * 0.6, -s * 0.6, max(-c, 0.) + 0.1, max(c, 0.) + 0.1), uMove.x); p.body.x += 0.15 * uMove.x; }
  crMouth = p.head.w;
  vec3 P = position, N = normal;
  // build variety
  P.xz *= vec2(iA.y, mix(1., iA.y, 0.8));
  vec3 hip = vec3(0., uRig0.x, 0.), ch = vec3(0., uRig0.y, 0.), nk = vec3(0., uRig0.z, 0.);
  mat3 Rc = crY(p.body.y) * crX(p.body.x) * crZ(p.body.z);
  mat3 R = mat3(1.);
  if (j >= 7 && j <= 10) {
    float s = (j == 7 || j == 9) ? 1. : -1.; float sw = s > 0. ? p.leg.x : p.leg.y, kn = s > 0. ? p.leg.z : p.leg.w;
    vec3 h = vec3(s * uRig1.w, uRig0.x, 0.), kp = vec3(s * uRig1.w, uRig0.w, 0.);
    if (j >= 9) { mat3 K = crX(kn); P = kp + K * (P - kp); N = K * N; }
    mat3 L = crX(-sw); P = h + L * (P - h); N = L * N;
    P.y += p.body.w * (j >= 9 ? 0.8 : 1.);
  } else if (j == 11) {
    float d = clamp((uRig0.y - P.y) / uRig0.y, 0., 1.);
    float sw = (p.leg.x - p.leg.y) * 0.5;
    P.z += sw * d * 0.25 * sign(P.x + 1e-4) + abs(sw) * d * 0.08;
    P.xz *= 1. + d * (0.04 * sin(t * 3. + sd * 9. + atan(P.x, P.z) * 3.) + max(p.body.w, 0.) * 0.8);
    P.x += p.body.z * d * -0.6; P = crY(p.body.y * 0.5 * d) * P;
    P.y = max(P.y + p.body.w * (1. - d * 0.5), 0.01);
  } else {
    if (j == 2) { mat3 H = crY(p.head.y) * crX(p.head.x) * crZ(p.head.z); P = nk + H * (P - nk); N = H * N; }
    else if (j >= 3) {
      float s = (j == 3 || j == 5) ? 1. : -1.; vec4 a = s > 0. ? p.armL : p.armR;
      vec3 sh = vec3(s * uRig1.x * iA.y, uRig1.y, 0.), el = vec3(s * (uRig1.x + 0.02) * iA.y, uRig1.z, 0.);
      if (j >= 5) {
        mat3 E = crY(-s * a.w) * crX(-a.z);
        if (uRig2.z > 0.5 && s < 0. && aJ.y > 6.5 && aJ.y < 7.5) { vec3 hd = el + vec3(0., -0.3, 0.04); vec3 q = P - hd; P = el + E * (hd - el) + crX(a.x * 0.6) * q; }
        else { P = el + E * (P - el); N = E * N; }
      }
      mat3 S = crX(-a.x) * crZ(s * a.y); P = sh + S * (P - sh); N = S * N;
    }
    if (j >= 1) { P = ch + Rc * (P - ch); N = Rc * N; }
    P.y += p.body.w;
  }
  crP = P; crN = N;
  // optional pieces this member does not wear
  int tag = int(aJ.z + 0.5);
  if (tag > 0 && ((int(iA.z + 0.5) >> (tag - 1)) & 1) == 0) crP = vec3(0.);
}
`;
const VCOL = /* glsl */`
crAnimate();
{
  int sl = int(aJ.y + 0.5); vec3 c = color;
  if (sl == 0 || sl == 8) c *= uPal[int(iB.x)]; else if (sl == 1) c *= uPal[8 + int(iB.y)]; else if (sl == 2) c *= uPal[16 + int(iB.z)];
  else if (sl == 3) c *= uPal[26 + int(iB.w)]; else if (sl == 4) c *= uPal[31 + int(iC.x)]; else if (sl == 5) c *= uPal[34 + int(iC.y)]; else if (sl == 6) c *= uPal[38 + int(iC.z)];
  vCr = vec4(c, aJ.w + (sl == 8 ? 10. : 0.)); vCrP = (position - vec3(0., uRig2.x, 0.)) / uRig2.y;
  vCr.w = floor(vCr.w + 0.5) + clamp(crMouth, 0., 1.) * 0.45;
}
`;
const FPARS = /* glsl */`varying vec4 vCr; varying vec3 vCrP;`;
const FCOL = /* glsl */`
diffuseColor.rgb = vCr.rgb;
float crK = floor(vCr.w + 0.02), crM = clamp((vCr.w - crK) / 0.45, 0., 1.);
if (crK > 9.5) {
  crK -= 10.;
  if (vCrP.z > 0.3) {
    vec2 f = vec2(abs(vCrP.x), vCrP.y);
    float e = length((f - vec2(0.36, 0.05)) / vec2(0.13, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.72, 0.68), smoothstep(1.25, 1.0, e) * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.025, 0.02), smoothstep(0.85, 0.6, e));
    float bw = smoothstep(0.06, 0.02, abs(f.y - 0.3 + (f.x - 0.36) * 0.2)) * step(abs(f.x - 0.36), 0.2);
    diffuseColor.rgb *= 1. - bw * 0.6;
    float mo = length((f - vec2(0., -0.62)) / vec2(0.26 - 0.08 * crM, 0.035 + 0.14 * crM));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.04, 0.035), smoothstep(1.1, 0.8, mo) * (0.6 + 0.4 * crM));
  }
}
`;
const FROUGH = 'roughnessFactor = crK > 2.5 ? 0.15 : crK > 1.5 ? 0.38 : crK > 0.5 ? 0.55 : 0.82;';
const FMETAL = 'metalnessFactor = crK > 1.5 && crK < 2.5 ? 0.85 : 0.0;';

function materials(R, U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.name = 'folk_crowd';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <color_vertex>', VCOL)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = crN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = crP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS).replace('#include <color_fragment>', FCOL)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FROUGH).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + FMETAL);
  };
  m.customProgramCacheKey = () => 'folkcrowd1';
  if (R?.shade && R.extend && R.uniforms?.s2Rim) {
    R.shade(m, { character: true, kind: 'character', rim: 0.6, fill: 0.5 });
    R.extend(m, { emit: 's2Sss = crK > 0.5 && crK < 1.5 ? 0.5 : 0.0; s2Sheen = crK < 0.5 ? 0.4 : 0.0;' });
  }
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <begin_vertex>', '#include <begin_vertex>\ncrAnimate(); transformed = crP;');
  };
  d.customProgramCacheKey = () => 'folkcrowd1d';
  return { m, d };
}

// ------------------------------------------------------------------ placement
export function moodIndex(name) { const i = MOODS.indexOf(MOOD_ALIAS[name] || name); return i < 0 ? 0 : i; }

function scatter(n, area, rand) {
  const [x0, z0, x1, z1] = area, w = Math.max(x1 - x0, 0.01), d = Math.max(z1 - z0, 0.01), out = [];
  // jittered grid keeps members apart while filling the whole area
  let cols = Math.max(1, Math.round(Math.sqrt(n * w / d))), rows = Math.ceil(n / cols);
  if (cols * (rows - 1) >= n && rows > 1) rows--;
  const cells = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (let i = 0; i < n; i++) { const [c, r] = cells[i]; out.push([x0 + (c + 0.2 + rand() * 0.6) / cols * w, z0 + (r + 0.2 + rand() * 0.6) / rows * d]); }
  return out;
}

export function createCrowds(R, common) {
  const level = R?.q?.level ?? 3, geos = new Map(), live = new Set();
  let serial = 0;
  const geoOf = (name, P, q) => { const k = name + q; if (!geos.has(k)) { const b = new Build(q); SHAPES[name](b, P); geos.set(k, b.geo()); } return geos.get(k); };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

  function create(n, o = {}) {
    n = Math.max(0, Math.min(2000, Math.floor(+n || 0)));
    const kind = KINDS[o.kind] ? o.kind : 'town', K = KINDS[kind];
    let area = Array.isArray(o.area) && o.area.length >= 4 && o.area.every(Number.isFinite) ? [Math.min(o.area[0], o.area[2]), Math.min(o.area[1], o.area[3]), Math.max(o.area[0], o.area[2]), Math.max(o.area[1], o.area[3])] : [-5, -5, 5, 5];
    const y0 = +o.y || 0, rand = rng((o.seed ?? ++serial * 7919) + Math.floor(area[0] * 31 + area[1] * 17 + n));
    const object = new THREE.Group(); object.name = 'crowd:' + kind;
    const pal = []; const fill = (list, cnt) => { for (let i = 0; i < cnt; i++) pal.push(new THREE.Color(list[i % list.length])); };
    fill(SKINS, 8); fill(HAIRS, 8); fill(K.main, 10); fill(K.second, 5); fill(K.trim, 3); fill(K.legs, 4); fill(kind === 'guards' ? ['#8a8e96', '#80848c'] : ['#3a2a20', '#2a2220'], 2);
    let mood = moodIndex(o.mood);
    const shared = { uMood: { value: new THREE.Vector4(mood, mood, 1, rand() * 20) }, uMove: { value: new THREE.Vector4() }, uPal: { value: pal } };
    const q = level === 0 || n > 200 ? 0.7 : 1;

    const members = [], groups = K.shapes.map(() => []);
    const spots = scatter(n, area, rand), alongX = area[2] - area[0] > area[3] - area[1];
    const faceYaw = (x, z, i) => {
      const f = o.face;
      if (typeof f === 'number' && Number.isFinite(f)) return f + (rand() - 0.5) * (K.still ? 0.05 : 0.5);
      if (f && (Array.isArray(f) || typeof f === 'object')) { const fx = f.x ?? f[0], fz = f.z ?? (f.length === 2 ? f[1] : f[2]); if (Number.isFinite(fx + fz)) return Math.atan2(fx - x, fz - z) + (rand() - 0.5) * 0.4; }
      if (mood === 1) return (alongX ? Math.PI / 2 : 0) + (i % 2 ? Math.PI : 0);
      return rand() * Math.PI * 2;
    };
    for (let i = 0; i < n; i++) {
      const g = i % K.shapes.length, [x, z] = spots[i], yaw = faceYaw(x, z, i);
      const M = { i, g, slot: groups[g].length, x, y: y0, z, yaw, hx: x, hz: z, hyaw: yaw, s: K.shapes[g][2] * (0.93 + rand() * 0.13), v: 0.8 + rand() * 0.4, dir: i % 2 ? 1 : -1, turn: 0, ph: rand() * 6.28, moved: false };
      members.push(M); groups[g].push(M);
    }
    const meshes = K.shapes.map(([name, P, , tags], g) => {
      const L = groups[g]; if (!L.length) return null;
      const src = geoOf(name, P, q), geo = new THREE.BufferGeometry();
      for (const a in src.attributes) geo.setAttribute(a, src.attributes[a]); geo.setIndex(src.index);
      const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4), C = new Float32Array(L.length * 4), pick = c => Math.floor(rand() * c);
      L.forEach((M, i) => {
        let mask = 0; for (const t of tags) { const c = t[pick(t.length)]; if (c) mask |= 1 << (c - 1); }
        const skin = pick(8), hair = skin === 4 || skin === 5 ? [0, 1, 6, 7][pick(4)] : pick(8);
        A.set([rand(), 0.9 + rand() * 0.25, mask, 0], i * 4); B.set([skin, hair, (i * 3 + pick(10)) % 10, pick(5)], i * 4); C.set([pick(3), pick(4), pick(2), 0], i * 4);
      });
      geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4));
      const wide = name === 'hazmat' ? 0.08 : 0;
      const U = { ...shared, uRig0: { value: new THREE.Vector4(P.hip, P.chest, P.neck, P.knee) }, uRig1: { value: new THREE.Vector4(P.sh[0] + wide, P.sh[1], P.elbow, wide ? 0.13 : P.legx) },
        uRig2: { value: new THREE.Vector4(P.head[0], P.head[1], K.hold || 0, K.work || 0) } };
      const { m, d } = materials(R, U);
      const mesh = new THREE.InstancedMesh(geo, m, L.length); mesh.name = 'crowd_' + name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = level >= TUNE.crowdShadowLevel; mesh.receiveShadow = true; mesh.customDepthMaterial = d; mesh.userData.gfx = 'crowd';
      object.add(mesh); return mesh;
    });

    const put = M => { _q.setFromAxisAngle(Y, M.yaw); meshes[M.g].setMatrixAt(M.slot, _m.compose(_p.set(M.x, M.y, M.z), _q, _s.setScalar(M.s))); };
    let dirty = true, bounds = true, dead = false, t = 0, last = null, carry = 0, fresh = true;
    const flush = () => {
      if (dirty) { for (const M of members) put(M); for (const m of meshes) if (m) m.instanceMatrix.needsUpdate = true; dirty = false; }
      if (bounds) {
        bounds = false; const box = new THREE.Box3();
        for (const M of members) box.expandByPoint(_p.set(M.x, M.y, M.z));
        if (!members.length) box.expandByPoint(_p.set(0, y0, 0));
        box.expandByPoint(_p.set(area[0], y0, area[1])); box.expandByPoint(_p.set(area[2], y0, area[3]));
        const s = box.getBoundingSphere(new THREE.Sphere()); s.radius += 3; for (const m of meshes) if (m) m.boundingSphere = s;
      }
    };
    flush();

    const crowd = {
      object, count: n, kind, total: n, loaded: true,
      at(i) { const M = members[i]; return M ? [M.x, M.y, M.z, M.yaw] : null; },
      look() {},
      get moodName() { return MOODS[mood]; },
      set(i, pos, yaw = 0) {
        const M = members[i]; if (!M || !pos) return;
        const x = pos.x ?? pos[0], y = pos.y ?? pos[1], z = pos.z ?? pos[2]; if (!Number.isFinite(x + y + z)) return;
        M.x = M.hx = x; M.y = y; M.z = M.hz = z; M.yaw = M.hyaw = +yaw || 0; M.placed = true;
        if (x < area[0] || x > area[2] || z < area[1] || z > area[3] || y !== y0) bounds = true;
        put(M); meshes[M.g].instanceMatrix.needsUpdate = true;
      },
      mood(name) {
        const k = moodIndex(name); if (k === mood) return;
        const u = shared.uMood.value;
        if (fresh) u.set(k, k, 1, u.w); else u.set(mood, k, 0, u.w);
        mood = k;
      },
      update(dt) {
        if (dead) return; dt = Math.max(0, Math.min(0.25, +dt || 0)); fresh = false; crowd.used = true; t += dt;
        const u = shared.uMood.value; u.w += dt; u.z = Math.min(1, u.z + dt / TUNE.crowdBlendSec);
        // a crowd carried along by its parent runs with it
        const par = object.parent; if (par && dt > 0) {
          const e = par.position; if (last) { const sp = Math.hypot(e.x - last.x, e.z - last.z) / dt; carry += ((sp > 0.8 && sp < 60 ? 1 : 0) - carry) * Math.min(1, dt * 5); } else last = new THREE.Vector3();
          last.copy(e); shared.uMove.value.x = carry < 0.02 ? 0 : carry;
        }
        const walk = mood === 1, run = mood === 5;
        if (walk || run) {
          const sp = (run ? TUNE.crowdRunMps : TUNE.crowdWalkMps) * Math.max(0.7, K.h);
          for (const M of members) {
            M.moved = true;
            if (run) {
              // dash about near home
              M.turn -= dt; if (M.turn <= 0) { M.turn = 0.6 + rand() * 1.2; const far = Math.hypot(M.x - M.hx, M.z - M.hz) > 3; M.goal = far ? Math.atan2(M.hx - M.x, M.hz - M.z) : M.yaw + (rand() - 0.5) * 3; }
              let da = ((M.goal - M.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; M.yaw += da * Math.min(1, dt * 6);
              M.x += Math.sin(M.yaw) * sp * M.v * dt; M.z += Math.cos(M.yaw) * sp * M.v * dt;
              if (M.x < area[0] - 1 || M.x > area[2] + 1 || M.z < area[1] - 1 || M.z > area[3] + 1) { M.goal = Math.atan2(M.hx - M.x, M.hz - M.z); M.turn = 0.8; }
            } else {
              // stroll up and down the long side of the area
              const lo = alongX ? area[0] : area[1], hi = alongX ? area[2] : area[3]; let c = (alongX ? M.x : M.z) + M.dir * sp * M.v * dt;
              if (c > hi) { c = hi; M.dir = -1; } else if (c < lo) { c = lo; M.dir = 1; }
              if (alongX) M.x = c; else M.z = c;
              const goal = (alongX ? Math.PI / 2 : 0) + (M.dir < 0 ? Math.PI : 0);
              const da = ((((goal - M.yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI; M.yaw += da * Math.min(1, dt * 5);
            }
          }
          dirty = true;
        } else if (mood === 4) {
          for (const M of members) { M.moved = true; M.yaw = M.hyaw + Math.sin(t * 0.9 + M.ph) * 0.7; }
          dirty = true;
        } else {
          for (const M of members) if (M.moved) {
            const da = ((((M.hyaw - M.yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI; M.yaw += da * Math.min(1, dt * 5); dirty = true;
            if (Math.abs(da) < 0.01) M.moved = false;
          }
        }
        flush();
      },
      dispose() {
        if (dead) return; dead = true; live.delete(crowd); object.removeFromParent();
        for (const m of meshes) if (m) {
          for (const a of ['position', 'normal', 'color', 'aJ']) m.geometry.deleteAttribute(a);
          m.geometry.setIndex(null); m.geometry.dispose(); m.dispose(); m.material.dispose(); m.customDepthMaterial.dispose();
        }
      },
    };
    live.add(crowd);
    return crowd;
  }
  const people = createPeople(R, { moodName: n => MOODS[moodIndex(n)], fallback: create, common });
  return {
    create(n, o = {}) { return !o.simple && canCrowd(R, KINDS[o.kind] ? o.kind : 'town') ? people.create(n, o) : create(n, o); },
    ready: () => people.ready(),
    preload: kinds => (canCrowd(R, 'town') ? people.preload(kinds) : Promise.resolve()),
    draw: f => people.draw(f),
    stats: () => people.stats(),
    // Callers that drop a crowd without disposing it are cleaned up here; stashed stages keep their parents.
    trim() { for (const c of [...live]) if (!c.object.parent && c.used) c.dispose(); people.trim(); },
    get size() { return live.size + people.size; },
  };
}
