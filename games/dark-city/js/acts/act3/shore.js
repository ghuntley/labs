// Shell Beach as it was remembered: white cottages, a long pier, and a sea too blue to be true.
import * as THREE from '../../vendor/three.js';
import { smooth, damp } from '../../core/util.js';
import { PI, TAU, H, arc, circle, sag, spline, lerp, fbm, noise, lin } from './geo.js';
import { N, E, glow, col, wipe, wipeThing, block, unsolid, dressWith, stag, seg, text, age } from './kit.js';
import { holed, windowAt, leaf, railing, crate, barrel, globe } from './parts.js';
import { plantFinish, palm, tuft, shrub, tree } from './nature.js';
import { gull, shell, conch, starfish, lifebuoy, rope, net } from './sea.js';
import { T } from './tuning.js';
import { live } from './shots.js';

const LINE = -21, SEA = -0.3;   // waterline and sea level
const SAND = 0xd4b48a;
const WHITE = 'board#ece8dc', DECK = 'deck', PILE = 'timber#5e5040';
const HOUSES = [['home', -14, 24, 0xeeeae0, 0x5a7a94], ['h4', 4, 26, 0xe8d8a0, 0x8a4a3a], ['h30', 30, 24, 0xd8a898, 0x4a6a5a], ['h-34', -34, 25, 0xa8c8c8, 0x7a3a30]];
const PARASOLS = [[-8, -6, 0xc83a2a], [6, -10, 0x2a7ab8], [-22, -12, 0xe0a020], [28, -4, 0x3a9a6a], [-31, -3, 0x2a7ab8], [37, -12, 0xc83a2a], [-39, -14, 0x3a9a6a], [24, 5, 0xe0a020], [-18, 4, 0x3a9a6a]];
const ENGINE = [-25, 7.5, 1.9]; // where the fire engine stands
const RAILS = [[-60, -30], [-24, -19], [-9, -4], [24, 40], [44, 60]];

const edgeAt = x => LINE + 1.2 * Math.sin(x * 0.05) + 0.5 * Math.sin(x * 0.17 + 1);
// Height of the sand.
export function sandAt(x, z) {
  const d = edgeAt(x) - z; // metres out to sea
  if (d > -5) {
    const near = SEA - 0.06 * d;
    return d < 0 ? near * smooth((d + 5) / 2) : near - 0.0016 * d * d - Math.max(0, d - 30) * 0.1;
  }
  const back = smooth((z - 31) / 30), side = smooth((Math.abs(x) - 52) / 50) * smooth((z + 8) / 25);
  return (back * 5 + side * 3.5) * (0.65 + 0.5 * fbm(x * 0.03, z * 0.03, 2, 3)) + back * 1.5;
}
// Height of the pier deck, which climbs clear of the swell.
const deckAt = z => 0.4 + 1.0 * smooth((-20 - z) / 14);

export const def = { env: { ground: 0, center: [0, 0, 0], shadowRange: 40, wear: 0.25 } };

export function dress(k, o) {
  wipe(k);
  for (const n in k.things) wipeThing(k, n);
  if (o.fire) {
    k.vary({ lookOpts: { fog: 0.012, fogCol: [0.035, 0.014, 0.005], fogH: 0.04, skyHor: [0.03, 0.013, 0.006], skyGlow: [0.1, 0.035, 0.008], wet: 0.25, haze: 0.6, vol: 0.4, lampCast: 0, tame: 0, olive: 0.1, amb: [0.03, 0.03, 0.04], gnd: [0.03, 0.018, 0.01], sunCol: [0.5, 0.65, 1], sunI: 0.25, mid: [1.08, 1.0, 0.92], high: [1.08, 1.0, 0.9], shadow: [0.92, 0.98, 1.12], meter: 0.02, sat: 1.1, bloom: 0.2 } });
    k.emit('fire', -14, 1.0, 23, { size: 9, rate: 4 });
    k.emit('fire', -14, 3.6, 23.5, { size: 7, rate: 3 });
    k.emit('fire', -14, 1.5, 22, { size: [10, 1, 6], rate: 2 });
    k.emit('smoke', -14, 10, 27, { size: 8, color: 0x3a2a22 });
    unsolid(k, s => s.z === 9);
    k.emit('embersRise', -14, 5, 23, { size: 7, rate: 2 });
    unsolid(k, s => s.x === -4 && s.z === 8);
    block(k, ENGINE[0], 0, ENGINE[1], 2.3, 2.8, 6.5, { yaw: ENGINE[2] });
  } else {
    k.vary({ lookOpts: { sun: [46, 125], sunCol: [1, 0.95, 0.86], sunI: 3.8, env: 'day', envI: 0.9, sat: 1.25, con: 1.12, bloom: 0.1, fog: 0.0007, fogCol: [0.45, 0.65, 0.9], skyTint: [0.85, 1.0, 1.15], memory: 0.25, neglect: 0.1, meter: 0.24 } });
  }
  // a real bed under the sea, so that the surf breaks on it
  const w = k.world, floor = w.floor.bind(w);
  w.floor = (x, z, y, step) => { const f = floor(x, z, y, step); return w.under || z > LINE + 8 ? f : Math.min(f, sandAt(x, z)); };
  k.water('ocean', 0, SEA, -150, 1200, 400, { shore: { dir: [0, 1], at: 150 + LINE }, bed: true, surf: o.fire ? 0.5 : 0.9, agitation: o.fire ? 0.35 : 0.45, ...(o.fire ? {} : { color: 0x1a90b0 }) });
  if (!o.fire) {
    k.crowd(5, 23, -13, 43, 8, { kind: ['woman', 'man', 'woman2', 'girl'], still: 0.6 });
    k.crowd(3, 22, 12, 50, 15.5, { kind: ['woman3', 'man2', 'woman'], area: [22, 0.4, 12, 50, 2, 15.5], still: 0.2, seed: 5 });
  }

  const sp = k.things.spire; sp.scale = null; delete sp.scale0;
  const raft = k.things.raft; raft.pos[1] = raft.home[1] = SEA; raft.move = [0, 0.15, 11];
  for (let i = 0; i < 5; i++) { const s = k.things['shell' + i]; if (s) { s.move = null; s.turn = null; } }
  if (!o.fire) for (const [x, z] of PARASOLS) block(k, x, 0, z, 0.2, 2, 0.2, { cam: false });
  block(k, -27, 0, -16.5, 1.4, 3, 1.4, { cam: false }); // lifeguard's chair
  for (const s of [-1, 1]) block(k, -14 + s * 3.3, 0, 18.2, 4.4, 1, 0.1, { cam: false, see: true });
  for (const [a, b] of RAILS) block(k, (a + b) / 2, 0.4, 11.1, b - a, 1, 0.15, { cam: false, see: true });
  for (const [, x, z] of HOUSES) block(k, x, 0, z - 4, 8, 0.4, 2, { cam: false });

  k.shot('main', [-16, 3.4, 2], [10, 1.5, -22], { to: [-11, 2.6, -1], dur: 6, fov: 55, ap: 0 });
  k.shot('low', [-9, 0.6, -18.8], [-16, 0.9, -15], { to: [-8, 0.7, -18.8], at2: [-13, 0.9, -15.5], dur: 3, fov: 48 });
  k.shot('sea', [0, 12, 20], [0, 0, -40], { fov: 55, ap: 0 });
  k.shot('home', [-14, 1.5, 3], [-14, 3, 22], { to: [-14, 1.6, 8], dur: 4, fov: 50, ap: 0 });
  dressWith(k, D => draw(D, o), { mats: ['sand', 'woodPainted', 'floorboards', 'wood', 'roof', 'rock'] });
}

// ---------------------------------------------------------------- seaside things
function parasol(g, x, y, z, c, r = 1.5, h = 2.3, tilt = 0.12, f = 'canvas') {
  const both = f !== 'canvas';
  g.at(x, y, z, { rz: tilt, ry: x }, () => {
    g.m('timber#c8b090'); g.rod([0, -0.2, 0], [0, h + 0.65, 0], 0.025);
    const n = 10, nu = g.lo ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, R = u => r * (1 - 0.07 * Math.sin(u * PI));
      g.m(i % 2 ? f + '#f0ece0' : col(f, c));
      g.surf(nu, 3, (u, v) => { const a = lerp(a0, a1, u), rr = R(u) * v; return [Math.cos(a) * rr, h + 0.5 - 0.55 * v ** 1.3, Math.sin(a) * rr]; }, { out: [0, 1, 0], both });
      if (!g.min) g.surf(nu, 1, (u, v) => { const a = lerp(a0, a1, u), rr = R(u); return [Math.cos(a) * rr, h - 0.05 - v * (0.06 + 0.1 * Math.sin(u * PI)), Math.sin(a) * rr]; }, { out: p => [p[0], 0, p[2]], both });
    }
  });
}
function towel(g, x, z, yaw, c) {
  g.at(x, 0.02, z, yaw, () => { for (let i = 0; i < 6; i++) { g.m(i % 2 ? 'canvas#f0ece0' : col('canvas', c)); g.floor(-0.45, -0.9 + i * 0.3, 0.45, -0.6 + i * 0.3, 0); } });
}
function deckchair(g, x, y, z, yaw, c) {
  g.at(x, y, z, yaw, () => {
    g.m('timber#b08a58');
    for (const s of [-0.3, 0.3]) { g.beam([s, 0, 0.4], [s, 0.95, -0.45], 0.035, 0.035, { bev: 0 }); g.beam([s, 0, -0.5], [s, 0.42, 0.35], 0.035, 0.035, { bev: 0 }); }
    g.beam([-0.3, 0.93, -0.43], [0.3, 0.93, -0.43], 0.03, 0.03); g.beam([-0.3, 0.42, 0.35], [0.3, 0.42, 0.35], 0.03, 0.03);
    for (let i = 0; i < 5; i++) { g.m(i % 2 ? 'canvas#f0ece0' : col('canvas', c)); g.surf(1, 6, (u, v) => [(i + u) / 5 * 0.56 - 0.28, lerp(0.42, 0.93, v) - 0.22 * Math.sin(v * PI), lerp(0.35, -0.43, v)], { out: [0, 1, 0] }); }
    g.shade(0, 0, 0, 0.6, 0.9, 0.3, 0.3);
  });
}
function picket(g, x0, x1, z, m = WHITE, broken = 0) {
  g.m(m);
  for (const y of [0.3, 0.7]) g.box(x0, y, z - 0.05, x1, y + 0.07, z - 0.02, { bev: 0 });
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 2.2))) g.cb(x, 0, z - 0.06, 0.1, 1.05, 0.1, { bev: 0 });
  if (g.min) { g.box(x0, 0.1, z - 0.02, x1, 0.9, z, { bev: 0 }); return; }
  for (let x = x0; x < x1 - 0.05; x += g.lo ? 0.24 : 0.15) { if (broken && g.r() < broken) continue; const t = broken ? g.r.range(0.5, 0.9) : 0.9; g.ext([[x, 0.05], [x + 0.09, 0.05], [x + 0.09, t], [x + 0.045, t + 0.08], [x, t]], z - 0.02, z); }
}
function bunting(g, a, b, drop = 0.6) {
  if (g.min) return;
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.55), P = sag(a, b, drop, n);
  g.m('paint#e0e0d8'); g.tube(P, 0.008, { seg: 3 });
  const C = [0xd83a2a, 0xf0c030, 0x2a7ac8, 0xf4f0e4, 0x3aa070];
  for (let i = 0; i < n; i++) { const p = P[i], q = P[i + 1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.4, (p[2] + q[2]) / 2]; g.m(col('canvas', C[i % 5])); g.quad(p, q, m, [m[0] + 0.001, m[1], m[2]]); }
}
function pennant(g, x, y, z, L, h, c, point = true) {
  g.m(col('canvas', c)); g.surf(6, 1, (u, v) => [x + u * L, y - (point ? h * 0.5 * u + v * h * (1 - u * 0.95) : v * h) - u * 0.08, z + Math.sin(u * 7) * 0.08 * L * u]);
}
// An open hull, bow toward +Z.
function hull(g, L, Wd, D, m) {
  const half = u => Wd / 2 * (u < 0.5 ? 0.75 + 0.25 * Math.sin(u * PI) : Math.cos((u - 0.5) * PI) ** 0.8) + 0.01;
  const sheer = u => D + D * 0.35 * (u - 0.4) ** 2 * 2.5;
  const P = (u, v) => { const a = lerp(-H, H, v), keel = D * 0.6 * Math.max(0, u - 0.6) / 0.4; return [Math.sin(a) * half(u), lerp(keel, sheer(u), 1 - Math.cos(a) ** 0.8), (u - 0.5) * L]; };
  g.m(m);
  g.surf(g.n(10, 6), g.n(10, 5), (v, u) => P(u, v), { both: true, out: p => [p[0], p[1] - D, 0] });
  g.poly(Array.from({ length: 9 }, (_, i) => P(0, i / 8).slice(0, 2)), -L / 2, { back: true }); g.poly(Array.from({ length: 9 }, (_, i) => P(0, i / 8).slice(0, 2)), -L / 2 + 0.01);
  return { half, sheer };
}
function rowboat(g, x, y, z, yaw, c) {
  g.at(x, y, z, { ry: yaw, rz: 0.1 }, () => {
    const { half, sheer } = hull(g, 3.6, 1.4, 0.55, col('board', c));
    g.m(WHITE); for (const s of [-1, 1]) g.tube(Array.from({ length: 9 }, (_, i) => [s * half(i / 8), sheer(i / 8), (i / 8 - 0.5) * 3.6]), 0.03, { seg: 4 });
    g.m('timber#a08058'); for (const q of [-1, 0, 0.8]) g.cb(0, 0.36, q, half(q / 3.6 + 0.5) * 1.9, 0.04, 0.25, { bev: 0 }); g.rod([0.3, 0.45, -1.2], [0.35, 0.5, 1.2], 0.025);
  });
  g.shade(x, y, z, 1.6, 1.6, 0.3, 0.8);
}
function sailboat(g, L = 8) {
  const D = L * 0.14, { half } = hull(g, L, L * 0.3, D, 'paint#f4f0e8');
  g.m('paint#8a6a48'); g.surf(2, 8, (u, v) => [(u * 2 - 1) * half(v), D * 0.95, (v - 0.5) * L], { out: [0, 1, 0] });
  g.m('paint#2a5a8a'); g.cb(0, D * 0.9, 0, L * 0.14, L * 0.07, L * 0.28);
  g.m('paint#8a6a48'); g.rod([0, D, L * 0.1], [0, L * 1.25, L * 0.1], 0.08); g.rod([0, L * 0.28, L * 0.1], [0, L * 0.28, -L * 0.38], 0.05);
  g.m('paint#f8f4e8');
  g.surf(3, 5, (u, v) => [Math.sin(u * PI) * L * 0.04 * (1 - v), L * 0.3 + v * L * 0.92, L * 0.08 - u * L * 0.45 * (1 - v * 0.98)], { both: true, out: [1, 0, 0] });
  g.surf(2, 4, (u, v) => [L * 0.03 * Math.sin(u * PI) * (1 - v), L * 0.2 + v * L * 0.85, lerp(lerp(L * 0.48, L * 0.16, u), L * 0.13, v)], { both: true, out: [1, 0, 0] });
}

// ---------------------------------------------------------------- cottages
// Lapped boards over a wall with holes.
function clad(g, wall, x0, x1, y0, y1, holes = []) {
  g.m(wall); holed(g, x0, x1, y0, y1, holes);
  if (!g.hi) return;
  for (let y = y0; y < y1 - 0.05; y += 0.2) {
    let a = x0; const top = Math.min(y1, y + 0.2);
    const cut = holes.filter(q => q[2] < top - 0.01 && q[3] > y + 0.01).sort((p, q) => p[0] - q[0]);
    for (const q of [...cut, [x1, 0]]) { const b = q[0] - q[1] / 2; if (b > a + 0.01) g.quad([a, y, 0.025], [b, y, 0.025], [b, top, 0.002], [a, top, 0.002], { k: [0.82, 0.82, 1, 1], uv: [[a, y], [b, y], [b, top], [a, top]] }); a = q[0] + q[1] / 2; }
  }
}
// A pitched roof whose ridge runs along Z.
function gable(g, hw, y0, ridge, z0, z1, roof, wall, over = 0.4) {
  const a = Math.atan2(ridge - y0, hw), L = Math.hypot(hw, ridge - y0) + over, cx = Math.cos(a) * L / 2, cy = ridge - Math.sin(a) * L / 2;
  if (wall) { g.m(wall); g.poly([[-hw, y0], [hw, y0], [0, ridge]], z1); g.poly([[-hw, y0], [hw, y0], [0, ridge]], z0, { back: true }); }
  for (const s of [-1, 1]) g.at(s * cx, cy, (z0 + z1) / 2, { rz: -s * a }, () => {
    g.m(roof); g.cc(0, 0.07, 0, L, 0.12, z1 - z0 + over * 1.6, { bev: 0 });
    if (!g.min) { g.m(WHITE); for (const e of [-1, 1]) g.cc(0, -0.06, e * ((z1 - z0) / 2 + over * 0.8), L, 0.2, 0.05, { bev: 0 }); }
  });
  g.m(roof); g.beam([0, ridge + 0.12, z0 - over * 0.8], [0, ridge + 0.12, z1 + over * 0.8], 0.22, 0.1, { bev: 0 });
}
function sash(g, x, y, wall, trim, w = 1.2, h = 1.4, lit) {
  windowAt(g, x, y, w, h, { wall, frame: WHITE, stone: WHITE, lh: 0.14, depth: 0.1, panes: [2, 3], lit, k: 0.8, blind: lit ? 0 : 0.3, blindC: 'canvas#e8e0c8' });
  g.m(trim); for (const s of [-1, 1]) { const c = x + s * (w / 2 + 0.3); g.box(c - 0.24, y, 0.02, c + 0.24, y + h, 0.06, { bev: 0 }); if (g.hi) for (let i = 1; i < 9; i++) g.box(c - 0.18, y + i * h / 9, 0.06, c + 0.18, y + i * h / 9 + 0.05, 0.075, { bev: 0, skip: 'b' }); }
}
function doorway(g, x, y, trim) {
  leaf(g, x - 0.55, y, 1.1, 2.2, { z: -0.08, m: trim });
  g.m(WHITE); g.box(x - 0.67, y, -0.1, x - 0.55, y + 2.32, 0.06, { bev: 0 }); g.box(x + 0.55, y, -0.1, x + 0.67, y + 2.32, 0.06, { bev: 0 }); g.box(x - 0.72, y + 2.2, -0.1, x + 0.72, y + 2.36, 0.08, { bev: 0 });
}
// Veranda across the front, from z out by dep.
function veranda(g, hw, z, dep, roof, gap = 1) {
  g.m(DECK); g.box(-hw, 0, z, hw, 0.4, z + dep, { skip: 'd', bev: 0 }); g.box(-gap + 0.1, 0, z + dep, gap - 0.1, 0.2, z + dep + 0.35, { bev: 0 });
  g.m(WHITE); g.box(-hw - 0.02, 0.22, z + dep, hw + 0.02, 0.39, z + dep + 0.03, { bev: 0 });
  const zf = z + dep - 0.1, top = 2.9;
  for (const x of [-hw + 0.1, -gap, gap, hw - 0.1]) {
    g.cb(x, 0.4, zf, 0.13, top - 0.4, 0.13, { bev: 0 }); g.cb(x, 0.4, zf, 0.2, 0.3, 0.2, { bev: 0 }); g.cb(x, top - 0.15, zf, 0.2, 0.15, 0.2, { bev: 0 });
    if (g.hi) for (const s of [-1, 1]) if (Math.abs(x + s * 0.4) < hw) g.beam([x, top - 0.45, zf], [x + s * 0.45, top, zf], 0.05, 0.06, { bev: 0 });
  }
  for (const s of [-1, 1]) railing(g, [[s * gap, 0.4, zf], [s * (hw - 0.1), 0.4, zf], [s * (hw - 0.1), 0.4, z]], { h: 0.85, gap: 0.14, t: 0.035, top: 0.08 });
  g.box(-hw - 0.1, top, zf - 0.08, hw + 0.1, top + 0.2, zf + 0.08, { bev: 0 });
  g.m(roof); g.beam([-hw - 0.25, top + 0.32, z + dep / 2 + 0.1], [hw + 0.25, top + 0.32, z + dep / 2 + 0.1], dep + 0.6, 0.1, { up: [0, 1, 0.14], bev: 0 });
  g.m(WHITE); g.box(-hw - 0.25, top + 0.05, z + dep + 0.38, hw + 0.25, top + 0.2, z + dep + 0.42, { bev: 0 });
}

// A clapboard cottage, 8 x 6, its porch toward -Z.
function cottage(g, c, trim, o = {}) {
  const wall = col('board', c), tr = col('board', trim), roof = col('shingle', o.roof || 0x6a5a54);
  g.at(0, 0, 0, PI, () => {
    const w = 4, d = 3, h = 3.4, ridge = 5.6;
    g.m('timber#7a6a58'); g.cb(0, -0.5, 0, w * 2 - 0.1, 0.9, d * 2 - 0.1, { skip: 'd', bev: 0 });
    g.at(0, 0, d, () => { clad(g, wall, -w, w, 0.4, h, [[0, 1.1, 0.4, 2.6], [-2.5, 1.2, 1.3, 2.7], [2.5, 1.2, 1.3, 2.7]]); sash(g, -2.5, 1.3, wall, tr, 1.2, 1.4, o.lit); sash(g, 2.5, 1.3, wall, tr); doorway(g, 0, 0.4, tr); });
    g.at(0, 0, -d, PI, () => { g.m(wall); g.wall(-w, 0.4, w, h); });
    for (const s of [-1, 1]) g.at(s * w, 0, 0, s * H, () => { clad(g, wall, -d, d, 0.4, h, [[0, 1.2, 1.3, 2.7]]); sash(g, 0, 1.3, wall, tr); });
    g.m(WHITE); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * w, 0.4, sz * d, 0.18, h - 0.4, 0.18, { bev: 0 });
    g.at(0, 0, 0, H, () => gable(g, d, h, ridge, -w, w, roof, wall));
    // dormer
    g.at(-1.8, 0, 0, () => { g.m(wall); g.box(-0.8, 3.8, 0.5, 0.8, 5.1, 2.0, { bev: 0 }); g.at(0, 0, 2.0, () => windowAt(g, 0, 4.15, 0.9, 0.8, { flush: true, frame: WHITE, stone: WHITE, lh: 0.1 })); gable(g, 0.8, 5.1, 5.8, -0.5, 2.0, roof, wall, 0.15); });
    g.m('brick'); g.cb(2.4, 3, -1.2, 0.7, ridge - 2.2, 0.7); g.cb(2.4, ridge + 0.8, -1.2, 0.85, 0.15, 0.85);
    veranda(g, w, d, 2, roof);
    g.shade(0, 0, 1, w * 2, d * 2 + 2, 0.4, 1);
  });
}

// The family house: a tall gable between two low wings.
function homestead(g, c, trim) {
  const wall = col('board', c), tr = col('board', trim), roof = 'shingle#6a6a5a';
  g.at(0, 0, 0, PI, () => {
    const w = 5, d = 3, cw = 2.1, h = 3.4, eave = 4.3, ridge = 7.6;
    g.m('timber#7a6a58'); g.cb(0, -0.5, 0, w * 2 - 0.1, 0.9, d * 2 - 0.1, { skip: 'd', bev: 0 });
    g.at(0, 0, d, () => {
      clad(g, wall, -cw, cw, 0.4, eave, [[0, 1.1, 0.4, 2.6]]); doorway(g, 0, 0.4, tr);
      for (const s of [-1, 1]) { clad(g, wall, Math.min(s * cw, s * w), Math.max(s * cw, s * w), 0.4, h, [[s * 3.55, 1.2, 1.3, 2.7]]); sash(g, s * 3.55, 1.3, wall, tr); }
      // the gable and its round window
      g.m(wall); g.poly([[-cw, eave], [cw, eave], [0, ridge]], 0);
      if (g.hi) for (let y = eave; y < ridge - 0.3; y += 0.2) { const a = cw * (1 - (y - eave) / (ridge - eave)), b = cw * (1 - (y + 0.2 - eave) / (ridge - eave)); g.quad([-a, y, 0.025], [a, y, 0.025], [b, y + 0.2, 0.002], [-a, y + 0.2, 0.002], { k: [0.82, 0.82, 1, 1] }); }
      g.m('window'); g.poly(circle(0.5, 24, 0, eave + 0.9), 0.04);
      g.m(tr); g.at(0, eave + 0.9, 0.05, { rx: H }, () => g.ring(0, 0, 0, 0.54, 0.08, { seg: 24 }));
      g.m(WHITE); g.cb(0, eave + 0.4, 0.05, 0.05, 1, 0.04); g.cb(0, eave + 0.88, 0.05, 1, 0.05, 0.04);
      g.cb(0, ridge, 0.75, 0.1, 0.9, 0.1); g.cb(0, ridge - 0.7, 0.75, 0.1, 0.7, 0.1); g.ball(0, ridge + 0.95, 0.75, 0.1);
    });
    g.at(0, 0, -d, PI, () => { g.m(wall); g.wall(-w, 0.4, w, h); g.wall(-cw, h, cw, eave); });
    for (const s of [-1, 1]) {
      g.at(s * w, 0, 0, s * H, () => { clad(g, wall, -d, d, 0.4, h, [[0, 1.2, 1.3, 2.7]]); sash(g, 0, 1.3, wall, tr); });
      g.at(s * cw, 0, 0, s * H, () => { g.m(wall); g.wall(-d, h, d, eave); });
    }
    g.m(WHITE); for (const sx of [-w, -cw, cw, w]) for (const sz of [-1, 1]) g.cb(sx, 0.4, sz * d, 0.18, (Math.abs(sx) < 3 ? eave : h) - 0.4, 0.18, { bev: 0 });
    gable(g, cw, eave, ridge, -d, d, roof, wall, 0.45);
    g.at(0, 0, 0, H, () => gable(g, d, h, 5.3, -w, w, roof, wall));
    g.m('brick'); g.cb(3.4, 3, -1.2, 0.7, 3.6, 0.7); g.cb(3.4, 6.6, -1.2, 0.85, 0.15, 0.85);
    veranda(g, w, d, 2, roof);
    gable(g, 1.3, 3.15, 4.3, d + 0.6, d + 2.3, roof, wall, 0.2);
    // flower boxes
    for (const s of [-1, 1]) { g.m(tr); g.cb(s * 3.55, 1.0, d + 0.15, 1.4, 0.2, 0.25, { bev: 0 }); if (!g.min) for (let i = 0; i < 7; i++) { g.m(i % 2 ? 'paint#d83a4a' : 'paint#f0c040'); g.ball(s * 3.55 - 0.6 + i * 0.2, 1.25, d + 0.15, 0.08, { seg: 6 }); } }
    g.shade(0, 0, 1, w * 2, d * 2 + 2, 0.4, 1);
  });
}

// What the fire leaves standing: a blackened frame round a furnace.
function ruin(g) {
  const r = g.r, C = 'timber#1a120e', w = 5, d = 3, cw = 2.1, h = 3.4, eave = 4.3, ridge = 7.6;
  g.at(0, 0, 0, PI, () => {
    g.m('timber#2a201a'); g.cb(0, -0.5, 0, w * 2, 0.9, d * 2, { bev: 0 }); g.box(-w, 0, d, w, 0.4, d + 2, { bev: 0 });
    // the heart of the fire
    g.m('furnace');
    const sheet = (x, z, yaw, hw, hh, o) => g.at(x, 0.4, z, yaw, () => g.surf(6, 6, (u, v) => [(u * 2 - 1) * hw * (1 - v * 0.35), v * hh, 0], { uv: [o, 0, o + hw * 2, hh] }));
    sheet(0, -d + 0.4, 0, w, 6.5, 0); sheet(0, 0, 0.2, 4, 9, 13); sheet(-0.5, 1.6, -0.3, 3.5, 6, 27);
    for (const s of [-1, 1]) sheet(s * 2.5, 0, s * 1.2, 3, 6.5, 40 + s * 7);
    g.m(glow(0xff5a10, 1.6)); g.floor(-w + 0.2, -d + 0.2, w - 0.2, d - 0.2, 0.42);
    g.m(C);
    const studs = (hw, top, keep = 0.85) => {
      for (let x = -hw; x <= hw + 0.01; x += 0.55) { if (r() > keep + 0.1) continue; const t = r() < keep ? top : r.range(1.2, top); g.beam([x, 0.4, 0], [x + (t < top ? r.range(-0.15, 0.15) : 0), t, 0], 0.1, 0.12, { bev: 0 }); }
      g.box(-hw, top - 0.12, -0.08, hw, top + 0.05, 0.08, { bev: 0 }); g.box(-hw, 1.3, -0.07, hw, 1.42, 0.07, { bev: 0 }); g.box(-hw, 2.6, -0.07, hw, 2.72, 0.07, { bev: 0 });
    };
    const scraps = (hw, n) => { for (let i = 0; i < n; i++) { const y = r.range(0.4, h - 0.3), x = (r() < 0.5 ? -hw : hw - 2.2) + r.range(0, 1), L = Math.min(hw - x, r.range(0.8, 2.2)); g.m(r() < 0.25 ? 'board#5a5048' : 'board#241e1a'); g.box(x, y, 0.06, x + L, y + 0.19, 0.09, { bev: 0 }); } g.m(C); };
    for (const [x, z, yaw, hw] of [[0, d, 0, w], [0, -d, PI, w], [w, 0, H, d], [-w, 0, -H, d]]) g.at(x, 0, z, yaw, () => { studs(hw, h); scraps(hw, g.lo ? 10 : 24); });
    // the tall gable, still recognisable
    for (const z of [d, 1, -1, -d]) for (const s of [-1, 1]) { g.beam([s * cw, h, z], [s * cw, eave, z], 0.14, 0.14, { bev: 0 }); const k = z === 1 && s > 0 ? 0.6 : 1; g.beam([s * cw, eave, z], [s * cw * (1 - k), lerp(eave, ridge, k), z], 0.12, 0.18, { bev: 0 }); }
    g.beam([0, ridge, -d], [0, ridge, d + 0.3], 0.14, 0.2, { bev: 0 });
    for (const s of [-1, 1]) g.beam([s * cw, eave, -d], [s * cw, eave, d], 0.12, 0.14, { bev: 0 });
    for (const x of [-1.2, -0.6, 0.6, 1.2]) g.beam([x, h, d], [x, ridge - Math.abs(x) / cw * (ridge - eave), d], 0.1, 0.1, { bev: 0 });
    g.at(0, eave + 0.9, d, { rx: H }, () => g.ring(0, 0, 0, 0.54, 0.08, { seg: 16 }));
    for (let x = -w; x <= w + 0.01; x += 0.8) if (Math.abs(x) > cw) for (const s of [-1, 1]) { if (r() < 0.2) continue; const k = r() < 0.3 ? r.range(0.4, 0.8) : 1; g.beam([x, h, s * d], [x, lerp(h, 5.3, k), s * d * (1 - k)], 0.1, 0.16, { bev: 0 }); }
    g.m('board#201a16'); g.at(-3.8, 4.35, -1.5, { rx: -Math.atan2(1.9, 3) }, () => g.cc(0, 0.12, 0, 2.6, 0.08, 3.4, { bev: 0 }));
    g.m('brick*0.5'); g.cb(3.4, 0, -1.2, 0.7, 6.6, 0.7);
    g.m(C); for (const x of [-w + 0.1, -1, 1, w - 0.1]) g.beam([x, 0.4, d + 1.9], [x + r.range(-0.2, 0.2), r.range(2.2, 2.9), d + 1.9], 0.13, 0.13, { bev: 0 });
    g.beam([-w, 2.9, d + 1.9], [-1, 2.6, d + 1.9], 0.12, 0.18, { bev: 0 }); g.beam([1, 2.4, d + 1.9], [w, 0.5, d + 2.4], 0.12, 0.18, { bev: 0 });
    railing(g, [[-1, 0.4, d + 1.9], [-w + 0.1, 0.4, d + 1.9]], { h: 0.85, gap: 0.3, t: 0.035 });
    for (let i = 0; i < 16; i++) { const a = r() * TAU; g.at(Math.cos(a) * 6.2, 0.05, Math.sin(a) * 5.2, { ry: r() * 3, rz: r() * 0.3 }, () => g.cc(0, 0, 0, r.range(0.8, 2), 0.06, 0.18, { bev: 0 })); }
  });
}

// ---------------------------------------------------------------- the whole shore
function draw(D, o) {
  const { g, r } = D, night = !!o.fire;
  D.def('dune', 'sand', { grime: 0, wear: 0, scale: 0.9, bump: night ? 0.12 : 0.3, pom: false }, SAND);
  D.def('deck', 'floorboards', { color: 0xa08868, grime: 0.5 });
  D.def('board', 'woodPainted', { grime: 0.25, wear: 0.5, clip: false }, 0xc8c0b0);
  D.def('canvas', 'fabric', { side: 'double', trans: 0.5, grime: 0.1 }, 0xc8c0b0);
  D.def('timber', 'wood', { grime: 0.5 }, 0x8a7050);
  D.def('shingle', 'roof', { grime: 0.3 }, 0x6a5a54);
  D.def('paint', 'painted', { seam: false, grime: 0.2, wear: 0.4 }, 0x8a8a88);
  D.P.sub({ cloth: 'canvas', bone: 'paint', iron: 'paint#2a2a2a', brass: 'paint#b08a40', enamel: 'paint', matte: 'paint', ...(D.lo ? { shingle: 'paint#6a5a54', boulder: 'paint#7a7268', brick: 'paint#8a4a3a' } : {}) });
  D.partSubs = { canvas: 'paint#c8c0b0', bone: 'paint', timber: 'paint#8a7050', board: 'paint#c8c0b0' };
  plantFinish(D, { sway: 1.2 });
  // the sea sounds its depth from the sand alone, ignoring decks and roofs
  D.fx.setGround?.((x, z, y) => (z < LINE + 8 || y > 40 ? sandAt(x, z) : D.game.world.floor(x, z, y ?? 1e4)));
  if (night) furnace(D);

  sand(D, g, night);
  boards(D, g, night);
  if (!night) welcome(D, g);

  // ---- cottages
  HOUSES.forEach(([id, x, z, c, t]) => {
    if (id !== 'home') { g.at(x, 0, z, () => g.with({ tone: night ? 0.45 : 1 }, () => cottage(g, c, t, { lit: night && id === 'h4' ? 0xffb060 : null }))); if (!night) { shrub(g, x - 4.8, 0, z - 3.5, 1.1); shrub(g, x + 4.9, 0, z - 2, 1); } return; }
    g.at(x, 0, z, () => (night ? ruin(g) : homestead(g, c, t)));
    const m = night ? 'board#2e2620' : WHITE, br = night ? 0.35 : 0;
    picket(g, x - 5.5, x - 1.1, 18.2, m, br); picket(g, x + 1.1, x + 5.5, 18.2, m, br);
    for (const s of [-1, 1]) g.at(x + s * 5.5, 0, 18.2, -H, () => picket(g, 0, 2.6, 0, m, br));
    if (!night) {
      // an arch over the gate
      g.m(WHITE); for (const s of [-1, 1]) g.cb(x + s * 1.1, 0, 18.15, 0.14, 2.1, 0.14);
      g.ext([...arc(x, 2.1, 1.2, 0, PI, 12, 0.7), ...arc(x, 2.1, 1.05, PI, 0, 12, 0.58)], 18.08, 18.22);
      g.at(x + 1.05, 0, 18.15, -1.2, () => picket(g, -1.0, 0, 0));
      g.m('paint#b8b0a0'); for (let i = 0; i < 3; i++) g.cyl(x + (i % 2) * 0.1, 0, 17.4 + i * 0.5, 0.32, 0.03, { seg: 8 });
      deckchair(g, x - 3.3, 0.4, z - 4, PI + 0.3, 0x3a6a9a); deckchair(g, x + 3.2, 0.4, z - 4, PI - 0.4, 0xc84a3a);
      shrub(g, x - 3.2, 0, 18.6, 0.9); shrub(g, x + 3.2, 0, 18.6, 0.9); shrub(g, x - 6.3, 0, 22, 1.3); shrub(g, x + 6.3, 0, 23, 1.2);
      D.prop('plant', x + 1.6, 0.4, z - 3.4, 0, { lv: 2 });
    }
  });
  // more roofs over the dunes
  const far = D.lo ? 6 : 11;
  for (let i = 0; i < far; i++) {
    const x = -110 + i * 220 / far + r.range(-4, 4), z = 46 + r() * 16;
    g.at(x, sandAt(x, z) - 0.3, z, PI + r.range(-0.3, 0.3), () => {
      const wall = col('board', r.pick([0xe8e0d0, 0xc8d8e0, 0xe8c8b0, 0xd8e0c0]));
      g.m(wall); g.cb(0, -3, 0, 8, 6.4, 6, { bev: 0 });
      g.at(0, 0, 0, i % 2 ? H : 0, () => gable(g, i % 2 ? 3 : 4, 3.4, 5.8, i % 2 ? -4 : -3, i % 2 ? 4 : 3, 'shingle#6a5a54', wall));
      g.m(night && i % 3 === 0 ? glow(0xffb060, 0.8) : 'window'); for (const q of [-2.2, 2.2]) g.rect(q, 2, 3.02, 1.2, 1.3);
      g.m(WHITE); g.cb(0, 0, 4, 8, 0.4, 2, { bev: 0 }); g.cb(0, 2.9, 4, 8.2, 0.15, 2.2, { bev: 0 });
    });
  }

  // ---- palms and dune grass
  [[-44, 19.5], [-27, 21], [13, 21], [39, 19.5], [50, 23], [-54, 25], [-24, 34], [17, 35], [-4, 36]].forEach(([x, z], i) => { if (night && (x === -27 || x === -24)) return; palm(g, x, sandAt(x, z) - 0.1, z, 6.5 + (i % 3) * 1.2, { dir: -H + (i % 2 ? 0.7 : -0.7), leaf: night ? '#2a3a24' : '#6a8a48' }); });
  if (!D.min) {
    const clear = (x, z) => !HOUSES.some(([, hx, hz]) => Math.abs(x - hx) < 6.5 && Math.abs(z - hz + 1.5) < 6);
    for (let i = 0; i < (D.lo ? 90 : 300); i++) { const x = r.range(-80, 80), z = r() < 0.5 ? r.range(17.4, 22) : r.range(28, 62); if (clear(x, z)) tuft(g, x, sandAt(x, z), z, r.range(0.5, 1.1), r.pick(['#9aa060', '#b0a868', '#88a058'])); }
    for (let i = 0; i < (D.lo ? 30 : 100); i++) { const x = (r() < 0.5 ? -1 : 1) * r.range(47, 95), z = r.range(-4, 30); tuft(g, x, sandAt(x, z), z, r.range(0.6, 1.2), '#a0a060'); }
    for (let i = 0; i < (D.lo ? 6 : 12); i++) { const x = -120 + i * (D.lo ? 45 : 22) + r() * 8, z = r.range(68, 100); tree(g, x, sandAt(x, z) - 0.3, z, r.range(9, 13), { leaf: '#5a7a40' }); }
    for (let i = 0; i < 8; i++) { const x = -100 + i * 28 + r() * 10, z = r.range(38, 44); palm(g, x, sandAt(x, z) - 0.2, z, r.range(8, 11), { leaf: '#6a8a48' }); }
  }

  // ---- on the sand
  if (!night) {
    PARASOLS.forEach(([x, z, c], i) => {
      if (D.min && i > 3) return;
      parasol(g, x, 0, z, c);
      towel(g, x + 1.2, z + 0.4, 0.2 + i, [0x2a7ab8, 0xe0a020, 0xc83a2a][i % 3]);
      if (i % 2) deckchair(g, x - 1.2, 0, z + 0.2, PI + 0.15 * (i - 4), c); else towel(g, x - 1.1, z - 0.3, -0.4, 0x3a9a6a);
      if (i % 3 === 0) { g.m('timber#b08a58'); g.cb(x + 0.4, 0, z + 1.6, 0.5, 0.3, 0.35); g.m('paint#c83a2a'); g.cb(x + 0.4, 0.3, z + 1.6, 0.52, 0.03, 0.37, { bev: 0 }); }
      if (i % 4 === 1) { g.m('paint#e8d8a0'); g.cyl(x + 1.2, 0.03, z + 0.4, 0.25, 0.01, { seg: 12 }); g.cyl(x + 1.2, 0.03, z + 0.4, 0.11, 0.1, { seg: 10 }); }
    });
    if (!D.min) for (let i = 0; i < (D.lo ? 20 : 70); i++) { const x = r.range(-40, 40), z = edgeAt(x) + r.range(2.5, 8); if (i % 6 === 0) g.at(x, sandAt(x, z) + 0.02, z, { rx: -H }, () => starfish(g, 0, 0, 0, 0.13, 0xd07040, 'paint')); else shell(g, x, sandAt(x, z), z, r.range(0.05, 0.1), r.pick([0xf0e0d0, 0xe8c0a8, 0xd8d0c0]), 'paint'); }
    // a windbreak and a striped bathing tent
    g.at(-36, 0, 5, 0.3, () => { for (let i = 0; i < 8; i++) { const a = (i - 4) * 0.3, b = a + 0.3; g.m(i % 2 ? 'canvas#f0ece0' : 'canvas#2a8a8a'); g.quad([Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2], [Math.sin(b) * 2.2, 0, Math.cos(b) * 2.2], [Math.sin(b) * 2.2, 1.3, Math.cos(b) * 2.2], [Math.sin(a) * 2.2, 1.3, Math.cos(a) * 2.2]); if (i % 2 === 0) { g.m('timber#a08058'); g.rod([Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2], [Math.sin(a) * 2.2, 1.45, Math.cos(a) * 2.2], 0.02); } } });
    for (const [x, z, c] of [[42, 6, 0x2a6ab8], [-42, -2, 0xc83a2a]]) g.at(x, 0, z, () => { for (let i = 0; i < 12; i++) { g.m(i % 2 ? 'canvas#f0ece0' : col('canvas', c)); g.lathe([[1.4, 0], [1.2, 1.8], [0.05, 3.0]], 0, 0, 0, { seg: 2, a0: i / 12 * TAU, a1: (i + 1) / 12 * TAU }); } pennant(g, 0, 3.5, 0, 0.6, 0.3, c); g.m('timber'); g.rod([0, 2.9, 0], [0, 3.5, 0], 0.02); });
  }
  // lifeguard's chair
  g.at(-27, 0, -16.5, N, () => {
    g.m(WHITE); const L = t => lerp(0.8, 0.45, t);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam([sx * 0.8, -0.3, sz * 0.8], [sx * 0.45, 2, sz * 0.45], 0.09, 0.09, { bev: 0 });
    g.cb(0, 2, 0, 1.1, 0.08, 1.1); g.cb(0, 2.4, -0.2, 0.9, 0.06, 0.5); g.cb(0, 2.4, -0.45, 0.9, 0.6, 0.05);
    for (const s of [-0.42, 0.42]) { g.cb(s, 2.05, 0, 0.05, 0.4, 0.05); g.cb(s, 2.65, -0.2, 0.06, 0.04, 0.5); }
    for (let i = 1; i < 6; i++) { const t = i / 6; g.beam([-L(t), t * 2, L(t)], [L(t), t * 2, L(t)], 0.05, 0.05, { bev: 0 }); }
    for (const s of [-1, 1]) { g.beam([s * 0.75, 0.3, -0.75], [s * 0.5, 1.7, 0.5], 0.04, 0.06, { bev: 0 }); }
    g.rod([0.45, 2, -0.45], [0.45, 4.2, -0.45], 0.025);
    g.m('board#c83a2a'); g.cb(0, 1.4, -0.62, 1.0, 0.35, 0.04);
    pennant(g, 0.45, 4.2, -0.45, 0.9, 0.55, 0xd83a2a, false);
  });
  rowboat(g, -33, -0.05, -8, 0.6, 0x3a7a9a); rowboat(g, 33, -0.05, 1, -0.4, 0xc8a040);
  // a groyne running into the surf
  g.m(PILE); for (let i = 0; i < 26; i++) { const z = -13 - i * 0.8, top = Math.max(sandAt(-47, z), SEA) + 1.0 + (i % 3) * 0.15; g.cyl(-47 + Math.sin(i * 3) * 0.06, -6, z, 0.22, 6 + top, { seg: 7, caps: 't' }); }

  headland(D, g, night);
  toys(D);
  if (night) blaze(D, g); else life(D);
}

function sand(D, g, night) {
  // rows crowd toward the waterline
  const axis = (a, b, n, lo, hi, m) => { const out = []; for (let i = m; i > 0; i--) out.push(a - (a - lo) * (i / m) ** 2); for (let i = 0; i <= n; i++) out.push(lerp(a, b, i / n)); for (let i = 1; i <= m; i++) out.push(b + (hi - b) * (i / m) ** 2); return out; };
  const xs = axis(-60, 60, g.n(60, 20), -700, 700, g.n(14, 6)), zs = [...axis(-60, -12, g.n(32, 12), -400, -12, g.n(8, 4)).slice(0, -1), ...axis(-12, 70, g.n(28, 10), -12, 500, g.n(10, 5))];
  const G = zs.map(z => xs.map(x => [x, sandAt(x, z), z]));
  const dry = lin(SAND), wet = lin(0x8a7050), grass = lin(0x8a8a50), soot = lin(0x2a2420), base = dry;
  g.m('dune');
  const b = g.b, s0 = b.k;
  g.grid(G, { out: [0, 1, 0], uv: (i, j, p) => [p[0], p[2]] });
  for (let i = s0; i < b.k; i++) {
    const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2];
    const wk = smooth((SEA + 0.26 - y) / 0.14), gk = smooth((y - 0.6) / 3) * 0.8 + smooth((z - 18) / 14) * 0.25, n = 0.94 + 0.1 * fbm(x * 0.07, z * 0.07, 5, 2);
    const sk = night ? smooth(1 - Math.hypot(x + 14, z - 23) / 13) : 0;
    for (let c = 0; c < 3; c++) b.c[i * 3 + c] = lerp(lerp(lerp(dry[c], grass[c], Math.min(1, gk)), wet[c], wk), soot[c], sk) / base[c] * n;
  }
  if (!night && D.hi) for (let i = 0; i < 8; i++) D.decal('footprints', [D.r.range(-20, 14), 0.004, D.r.range(-12, 8)], [0, 1, 0], 1.6, { opacity: 0.35, rot: D.r() * 6 });
}

function boards(D, g, night) {
  // boardwalk
  g.m(DECK); g.box(-60, 0.28, 11, 60, 0.4, 17, { bev: 0, world: true, skip: 'd' });
  g.m('timber#5e5040'); g.box(-59.9, -0.1, 11.08, 59.9, 0.28, 16.92, { bev: 0, skip: 'td' });
  g.m(WHITE); g.box(-60, 0.24, 10.97, 16, 0.39, 11.0, { bev: 0 }); g.box(20, 0.24, 10.97, 60, 0.39, 11.0, { bev: 0 });
  // pier
  const zs = [11, -20, -22, -24, -26, -28, -30, -32, -34, -51];
  for (let i = 0; i < zs.length - 1; i++) {
    const a = zs[i], b = zs[i + 1], ya = deckAt(a), yb = deckAt(b);
    g.m(DECK); g.quad([16, ya, a], [20, ya, a], [20, yb, b], [16, yb, b], { uv: [[16, -a], [20, -a], [20, -b], [16, -b]] });
    g.m(PILE); g.ceil(16, b, 20, a, Math.min(ya, yb) - 0.12);
    for (const s of [-1, 1]) g.beam([18 + s * 1.95, ya - 0.2, a], [18 + s * 1.95, yb - 0.2, b], 0.12, 0.4, { bev: 0 });
  }
  g.m(PILE);
  for (let z = -50; z < 10; z += 4) {
    const y = deckAt(z);
    for (const s of [-1, 1]) g.cyl(18 + s * 2.12, z < -15 ? -8 : -0.5, z, 0.17, (z < -15 ? 8 : 0.5) + y + 0.25, { seg: 8, caps: 't' });
    g.box(15.8, y - 0.6, z - 0.1, 20.2, y - 0.4, z + 0.1, { bev: 0 });
    if (z < -22 && !g.min) { g.beam([16, -1.5, z], [20, y - 0.5, z], 0.06, 0.16, { bev: 0 }); g.beam([20, -1.5, z], [16, y - 0.5, z], 0.06, 0.16, { bev: 0 }); }
  }
  g.m(WHITE);
  const rail = (pts, yAt = () => 0.4) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.5));
      for (let i = k ? 1 : 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); g.cb(x, yAt(z), z, 0.11, 1.05, 0.11, { bev: 0 }); }
      g.beam([a[0], yAt(a[1]) + 1.05, a[1]], [b[0], yAt(b[1]) + 1.05, b[1]], 0.16, 0.05, { bev: 0 });
      for (const y of [0.4, 0.72]) g.beam([a[0], yAt(a[1]) + y, a[1]], [b[0], yAt(b[1]) + y, b[1]], 0.04, 0.1, { bev: 0 });
    }
  };
  const run = x => [2, -10, ...zs.slice(1)].map(z => [x, z]);
  rail(run(16.08), deckAt); rail(run(19.92), deckAt);
  for (const [a, b] of RAILS) rail([[a, 11.1], [b, 11.1]]);
  // lamps and bunting along the pier
  for (let z = -46; z < 8; z += 12) for (const s of [-1, 1]) {
    const x = 18 + s * 2.12, y = deckAt(z);
    g.m(WHITE); g.cyl(x, y, z, 0.06, 3.2, { seg: 6, r2: 0.04 }); g.cyl(x, y + 3.1, z, 0.1, 0.12, { seg: 8 });
    if (night) globe(g, x, y + 3.4, z, 0.18, 0xffd090, 2); else { g.m('paint#f4f0e0'); g.ball(x, y + 3.4, z, 0.18, { seg: 10 }); }
    if (!night && s > 0 && z < 0) bunting(g, [20.1, y + 3, z], [15.9, deckAt(z + 12) + 3, z + 12], 0.6);
  }
  g.at(20.0, deckAt(-30) + 0.7, -30, E, () => lifebuoy(g, 0, 0, 0.08, 0.3));
  g.at(16.0, deckAt(-40) + 0.7, -40, -E, () => lifebuoy(g, 0, 0, 0.08, 0.3));
  rope(g, 19.3, deckAt(-44), -44); crate(g, 16.7, deckAt(-48), -48, 0.7, 0.5, 0.5, 0.3, 'timber#a08058');
  if (!D.lo) net(g, [20.1, deckAt(-36) + 1, -35], [20.1, deckAt(-38) + 1, -38], 1.6, { out: [0.2, 0, 0] });
  // a bandstand at the pier head
  g.at(18, deckAt(-56), -56, () => {
    g.m(DECK); g.cb(0, -0.15, 0, 11, 0.15, 10, { bev: 0 }); g.m(PILE); for (const a of [-5.3, 0, 5.3]) for (const b of [-4.8, 0, 4.8]) g.cyl(a, -12, b, 0.2, 12, { seg: 6, caps: '' });
    g.m(WHITE); rail([[-2, 4.95], [-5.45, 4.95], [-5.45, -4.95], [5.45, -4.95], [5.45, 4.95], [2, 4.95]], () => 0);
    g.cyl(0, 0, 0, 3.8, 0.4, { seg: 8 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.cyl(Math.cos(a) * 3.5, 0.4, -Math.sin(a) * 3.5, 0.11, 3.2, { seg: 6 }); }
    g.cyl(0, 3.6, 0, 4.3, 0.35, { seg: 8 });
    for (let i = 0; i < 8; i++) { g.m(i % 2 ? WHITE : 'board#c84a3a'); g.lathe([[4.6, 3.95], [2.2, 5.0], [0.5, 6.6]], 0, 0, 0, { seg: 5, a0: i / 8 * TAU, a1: (i + 1) / 8 * TAU }); }
    g.m(WHITE); g.lathe([[0.6, 6.4], [0.6, 7.2], [0.8, 7.25], [0, 8.2]], 0, 0, 0, { seg: 8 }); g.rod([0, 8, 0], [0, 10.5, 0], 0.04);
    if (night) globe(g, 0, 3.3, 0, 0.3, 0xffd090, 2);
    pennant(g, 0, 10.5, 0, 2, 1, 0xd83a2a);
  });
  for (const x of night ? [30, 42] : [-40, -27, 30, 42]) D.prop('bench', x, 0.4, 16.4, N, { lv: 1 });
  // lamp standards along the walk, strung with flags
  const posts = night ? [-52, -34, 8, 26, 46] : [-52, -34, -22, -7, 8, 26, 46];
  posts.forEach((x, i) => {
    g.m(WHITE); g.cyl(x, 0.4, 16.8, 0.07, 3.6, { seg: 6, r2: 0.05 });
    if (night) globe(g, x, 4.2, 16.8, 0.2, 0xffd090, 1.5); else { g.m('paint#f4f0e0'); g.ball(x, 4.2, 16.8, 0.2, { seg: 10 }); if (i && x !== -7 && !D.lo) bunting(g, [posts[i - 1], 3.8, 16.8], [x, 3.8, 16.8], 0.7); }
  });
  D.prop('trash', 13, 0.4, 16.4, 0, { lv: 2 });
}

// The welcome sign.
function welcome(D, g) {
  g.at(1, 0, 9, N, () => {
    g.m(WHITE); for (const s of [-3, 3]) { g.cb(s, 0, 0, 0.22, 4.7, 0.22); g.ball(s, 4.82, 0, 0.15); g.cb(s, 0, 0, 0.34, 0.5, 0.34); }
    const it = D.paint('welcome', 1024, 280, (x, w, h) => {
      const sky = x.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#f8f0d8'); sky.addColorStop(1, '#f0dcb0'); x.fillStyle = sky; x.fillRect(0, 0, w, h);
      x.fillStyle = '#3a8ab8'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 40; i++) x.lineTo(w * i / 40, h * 0.88 + Math.sin(i * 1.2) * h * 0.025); x.lineTo(w, h); x.fill();
      x.strokeStyle = '#1e5a8a'; x.lineWidth = h * 0.05; x.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h * 0.92);
      text(x, 'WELCOME TO', w / 2, h * 0.27, w * 0.5, h * 0.2, { font: 'serif', fg: '#1e5a8a', track: 0.15 });
      text(x, 'SHELL BEACH', w / 2, h * 0.6, w * 0.74, h * 0.38, { font: 'serif', fg: '#c02a1e', shadow: '#e8a830' });
      for (const s of [0.075, 0.925]) { // scallops
        x.save(); x.translate(w * s, h * 0.62); x.fillStyle = '#e8903a'; x.strokeStyle = '#a85a1a'; x.lineWidth = h * 0.012;
        x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, h * 0.2, PI * 1.1, PI * 1.9); x.closePath(); x.fill(); x.stroke();
        for (let i = 1; i < 7; i++) { const a = PI * (1.1 + 0.8 * i / 7); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * h * 0.2, Math.sin(a) * h * 0.2); x.stroke(); }
        x.restore();
      }
      age(x, w, h, 0.25);
    });
    g.m(WHITE); g.cb(0, 2.75, 0, 6.6, 1.85, 0.12);
    g.ext([...arc(0, 4.6, 1.4, 0, PI, 12, 0.5)], -0.05, 0.05);
    g.m('paint#e8a030'); g.ext(arc(0, 4.62, 0.9, 0, PI, 12, 0.36), -0.07, 0.07);
    g.art(it, 0, 3.67, 0.065, 6.4, 1.7); g.at(0, 0, -0.065, PI, () => g.art(it, 0, 3.67, 0, 6.4, 1.7));
  });
}

function headland(D, g, night) {
  const r = g.r;
  const hill = (cx, cz, R, Hh, seed) => {
    const f = (x, z) => { const a = Math.atan2(z - cz, x - cx), d = Math.hypot(x - cx, z - cz) / (R * (1 + 0.15 * noise(Math.cos(a) * 1.5, Math.sin(a) * 1.5, seed))); return d >= 1 ? -10 : Hh * Math.min(1, smooth(1 - d) * 1.5) * (0.85 + 0.25 * fbm(x * 0.04, z * 0.04, seed, 3)) - 6 * smooth((d - 0.8) / 0.2) - 0.5; };
    const n = g.n(40, 16);
    g.m('boulder#8a7e6c'); g.surf(n, n, (u, v) => { const x = cx + (u * 2 - 1) * R * 1.15, z = cz + (v * 2 - 1) * R * 1.15; return [x, f(x, z), z]; }, { out: [0, 1, 0], uv: (i, j, p) => [p[0] * 0.3 + p[1] * 0.2, p[2] * 0.3 + p[1] * 0.2] });
    const b = g.b; // green on the tops
    const rock = lin(0x8a7e6c), green = lin(0x6a7048), cnt = (n + 1) * (n + 1);
    for (let i = b.k - cnt; i < b.k; i++) { const k = 0.8 * smooth((b.n[i * 3 + 1] - 0.75) / 0.2) * smooth((b.p[i * 3 + 1] - 3) / 4); for (let c = 0; c < 3; c++) b.c[i * 3 + c] *= lerp(1, green[c] / rock[c], k); }
    return f;
  };
  const f = hill(-115, -75, 55, 16, 3); hill(-170, -5, 75, 24, 7); hill(200, -70, 80, 28, 11); hill(250, 30, 95, 32, 5);
  for (let i = 0; i < (D.lo ? 6 : 14); i++) { const a = r.range(-0.8, 1.4), d = r.range(48, 60); g.m('boulder#7a7268'); g.blob(-115 + Math.cos(a) * d, -0.5, -75 + Math.sin(a) * d, r.range(5, 12), r.range(3, 7), r.range(5, 10), { seg: 8, wob: 0.3, flat: true }); }
  g.at(-105, f(-105, -78) - 1, -78, () => {
    for (let i = 0; i < 5; i++) { g.m(i % 2 ? 'paint#b8322a' : 'paint#f0ece4'); g.cyl(0, i * 4, 0, 3.2 - i * 0.25, 4, { r2: 3.2 - (i + 1) * 0.25, seg: 16, caps: '' }); }
    g.m('paint#2a2a2a'); g.cyl(0, 20, 0, 2.8, 0.4, { seg: 16 });
    if (!g.min) railing(g, arc(0, 0, 2.7, 0, TAU, 12).map(([a, b]) => [a, 20.4, b]), { gap: 1, t: 0.06 });
    g.m(night ? glow(0xffe8a0, 6) : 'window'); g.cyl(0, 20.4, 0, 1.6, 2.6, { seg: 12 });
    if (night) g.halo(0, 21.7, 0, 14, 0xffe8a0, 0.4, 3);
    g.m('paint#b8322a'); g.lathe([[2, 23], [1.2, 24.5], [0.2, 25.3], [0, 26.5]], 0, 0, 0, { seg: 12 });
    g.m('paint#f0ece4'); g.cb(6, -2, 2, 6, 5.5, 5, { bev: 0 }); g.m('paint#b8322a'); g.extX([[-0.8, 3.5], [4.8, 3.5], [2, 5.5]], 2.7, 9.3);
  });
}

// Gulls overhead, a kite, and sails on the horizon.
function life(D) {
  const n = D.min ? 0 : D.lo ? 5 : 10;
  if (n) {
    const birds = D.many(n, g => gull(g, 1.4, 0.3), D.root, { shadow: false });
    const B = Array.from({ length: n }, (_, i) => ({ cx: D.r.range(-30, 30), cz: D.r.range(-40, 0), R: D.r.range(10, 25), y: D.r.range(9, 20), ph: D.r() * 6, dir: i % 2 ? 1 : -1 }));
    D.tick((dt, t) => {
      B.forEach((q, i) => { const a = q.ph + q.dir * t * T.gullMps / q.R, flap = Math.sin(t * 0.7 + q.ph) > 0.3 ? Math.sin(t * 9 + q.ph) * 1.3 : 0.8; birds.set(i, q.cx + Math.cos(a) * q.R, q.y + Math.sin(t * 0.5 + q.ph), q.cz + Math.sin(a) * q.R, Math.atan2(-Math.sin(a) * q.dir, Math.cos(a) * q.dir), 0, 0.35 * q.dir, [1, flap, 1]); });
      birds.done();
    });
  }
  const boats = [[-30, -120, 1.4, 10], [70, -170, 1.8, 12], [10, -250, 1.3, 14]].slice(0, D.lo ? 2 : 3).map(([x, z, yaw, L]) => ({ o: D.part(g => sailboat(g, L), D.root, { at: [x, SEA - 0.4, z], yaw, shadow: false }), x }));
  const kite = D.min ? null : D.part(g => {
    g.m('paint#e04030'); g.poly([[0, 1], [0.7, 0.2], [0, 0.2]], 0); g.poly([[0, 1], [0.7, 0.2], [0, 0.2]], 0, { back: true });
    g.m('paint#f0c030'); for (const back of [false, true]) { g.poly([[0, 1], [-0.7, 0.2], [0, 0.2]], 0, { back }); g.poly([[-0.7, 0.2], [0.7, 0.2], [0, -1.1]], 0, { back }); }
    for (let i = 0; i < 6; i++) { g.m(i % 2 ? 'paint#e04030' : 'paint#2a7ac8'); g.cc(Math.sin(i) * 0.15, -1.4 - i * 0.45, 0, 0.25, 0.1, 0.02, { bev: 0 }); }
  }, D.root, { at: [34, 16, -6], shadow: false });
  if (kite) { D.g.m('paint#e8e8e0'); D.g.tube([[30, 0, 2], [32, 8, -2], [34, 15.5, -6]], 0.012, { seg: 3 }); }
  D.tick((dt, t) => {
    boats.forEach((q, i) => { q.o.position.x = q.x + ((t * T.sailMps + 100) % 200) - 100; q.o.rotation.z = 0.08 + Math.sin(t + i) * 0.03; });
    if (kite) { kite.position.set(34 + Math.sin(t * 0.4) * 0.3, 16 + Math.sin(t * 0.63) * 0.2, -6); kite.rotation.set(-0.5, 2.6, Math.sin(t * 1.1) * 0.2); }
  });
}

// ---------------------------------------------------------------- the fire
function furnace(D) {
  D.custom('furnace', {
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec2 p = vU * vec2(1.3, 0.8) - vec2(0.0, uTime * 2.2);
        float f = n(p) * 0.55 + n(p * 2.3 + 7.0) * 0.3 + n(p * 5.1 + 3.0) * 0.15;
        float k = f * 1.5 - vU.y * 0.13 + 0.25;
        if (k < 0.35) discard;
        vec3 c = mix(vec3(0.8, 0.12, 0.01), vec3(1.0, 0.5, 0.08), smoothstep(0.35, 0.8, k)); c = mix(c, vec3(1.0, 0.85, 0.5), smoothstep(0.8, 1.3, k));
        gl_FragColor = vec4(c * ${D.min ? '1.0' : '2.4'} * (0.6 + k * 0.6), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A fireman seen against the flames.
function fireman(D, x, y, z, yaw, i) {
  D.jobs.push(Promise.resolve(D.ctx.cast.create('schreber_fire', { seed: i + 1, shadows: D.hi })).then(f => {
    if (!f) return;
    f.root.position.set(x, y, z); f.root.rotation.y = yaw; f.root.scale.setScalar(1.04 + i * 0.03); D.root.add(f.root);
    const s = { speed: 0, pose: i === 2 ? 'tunePush' : 'aimRifle', tremble: 0.3, rate: 0.8 + i * 0.2 };
    f.update(0.5 + i, s); D.tick(dt => f.update(dt, s)); D.end(() => f.dispose());
  }).catch(e => console.warn('act3 fireman', e.message)));
}

function blaze(D, g) {
  D.light([-14, 4.5, 17.5], { color: 0xff7020, intensity: 160, range: 32, flicker: 'fire', cast: false, priority: 3, haze: 0.5 });
  D.light([-14, 10, 22], { color: 0xff8030, intensity: 140, range: 30, flicker: 'fire', cast: false, haze: 0.5 });
  if (D.hi) D.light([-14, 6, 19], { target: [-6, 0, 9], color: 0xff7a28, intensity: 220, range: 30, angle: 0.7, penumbra: 0.6, shadow: true, flicker: 'fire', cast: false, haze: 0.3 });
  g.halo(-14, 5, 22, 20, 0xff7020, 0.35, 6); g.halo(-14, 14, 26, 45, 0xff5010, 0.15, 0);
  D.casters = ['timber', 'board'];
  // the engine's beacon
  D.jobs.push(Promise.resolve(D.ctx.vehicle?.('truck', { color: 0xa01810, lights: 1, dynamic: true })).then(m => {
    if (!m) return; m.position.set(ENGINE[0], 0, ENGINE[1]); m.rotation.y = ENGINE[2]; D.root.add(m);
    D.tick(dt => m.userData.update?.(dt, { speed: 0, lights: 1 })); D.end(() => m.userData.dispose?.());
  }).catch(e => console.warn('act3 engine', e.message)));
  // men at the hoses
  const crew = [[-17.5, 0.4, 15.2, 0.6], [-16.6, 0.4, 14.6, 0.5], [-11.5, 0, 17.8, -0.5]];
  if (!D.min) crew.forEach(([x, y, z, yaw], i) => { if (i !== 1 || D.hi) fireman(D, x, y, z, yaw, i); });
  g.m('paint#8a7040'); g.rod([-17.3, 1.6, 15.5], [-16.95, 1.9, 16.0], 0.045, { r2: 0.025 }); g.rod([-11.6, 1.2, 18.0], [-11.9, 1.5, 18.5], 0.045, { r2: 0.025 });
  g.m('canvas#8a7a60');
  g.tube(spline([[-22.5, 0.8, 8.6], [-21.5, 0.06, 9.6], [-20.5, 0.1, 10.8], [-20.3, 0.46, 11.3], [-19.5, 0.46, 13], [-17.2, 0.5, 14], [-17.2, 1.6, 15.4]], 6), 0.05, { seg: 6 });
  g.tube(spline([[-22.3, 0.7, 8.2], [-21, 0.06, 10], [-20.8, 0.1, 10.9], [-20.8, 0.46, 11.4], [-21, 0.46, 14], [-20.5, 0.46, 16.8], [-20.3, 0.06, 17.4], [-15, 0.06, 17.5], [-12.2, 0.1, 17.5], [-11.6, 1.2, 18.0]], 6), 0.05, { seg: 6 });
  if (D.hi) {
    D.emit('pour', [-17.0, 1.85, 15.9], { dir: [0.5, 0.6, 0.65], speed: 9, size: 0.25, rate: 1.5, color: 0xffc890 });
    D.emit('pour', [-11.9, 1.45, 18.5], { dir: [-0.4, 0.7, 0.6], speed: 8, size: 0.25, rate: 1.5, color: 0xffc890 });
    D.emit('ash', [-10, 4, 14], { size: 14, rate: 0.6 });
    D.emit('fire', -11, 0.4, 20.2, { size: 1.6, light: false });
  }
  D.decal('soot', [-14, 0.41, 15.5], [0, 1, 0], 5, { opacity: 0.7 });
  D.faces({ k: 0.8, color: 0xffb070, rimColor: 0xff8030, rim: 1.3 });
}

// ---------------------------------------------------------------- what a gifted child plays with
function toys(D) {
  // ice-cream cart
  D.on('cart', g => {
    g.m('paint#f4f0e4'); g.cb(0, 0.35, 0, 1.6, 0.75, 0.9, { bev: 0.04 });
    g.m('paint#d85a7a'); g.cb(0, 0.48, 0, 1.62, 0.1, 0.92, { bev: 0 }); g.cb(0, 0.97, 0, 1.62, 0.06, 0.92, { bev: 0 });
    const it = D.label('ICE CREAM', 1.2, 0.3, { fg: '#c83a5a', bg: '#f4f0e4', font: 'serif', age: 0 });
    g.art(it, 0, 0.78, 0.456, 1.2, 0.3); g.at(0, 0, -0.456, PI, () => g.art(it, 0, 0.78, 0, 1.2, 0.3));
    g.m('paint#b8bcc0'); g.cb(0, 1.1, 0, 1.66, 0.04, 0.96); for (const x of [-0.3, 0.4]) { g.cyl(x, 1.14, 0, 0.24, 0.05, { seg: 14 }); g.ball(x, 1.2, 0, 0.04, { seg: 6 }); }
    g.rod([0.8, 1.0, -0.35], [1.15, 1.05, -0.35], 0.02); g.rod([0.8, 1.0, 0.35], [1.15, 1.05, 0.35], 0.02); g.rod([1.15, 1.05, -0.35], [1.15, 1.05, 0.35], 0.025);
    g.rod([-0.6, 0, 0], [-0.6, 0.4, 0], 0.03);
    for (const s of [-1, 1]) g.at(0.3, 0.32, s * 0.5, { rx: H }, () => { g.m('paint#2a2a2a'); g.ring(0, 0, 0, 0.3, 0.03, { seg: 18 }); g.m('paint#b8bcc0'); for (let i = 0; i < 6; i++) g.at(0, 0, 0, i / 6 * PI, () => g.cc(0, 0, 0, 0.6, 0.012, 0.012, { bev: 0 })); });
    for (let i = 0; i < 4; i++) { const x = -0.7 + (i % 2) * 0.11, z = 0.32 - (i >> 1) * 0.11; g.m('paint#c89858'); g.cyl(x, 1.14, z, 0.005, 0.12, { r2: 0.04, seg: 8 }); g.m(col('paint', [0xf0a0b0, 0xf8f0d8, 0x8a5a3a, 0xa0d8b0][i])); g.ball(x, 1.28, z, 0.045, { seg: 8 }); }
    g.at(0, 1.1, 0, () => parasol(g, 0, 0, 0, 0xe86a8a, 1.25, 1.25, 0, 'paint'));
  });
  D.g.shade(10, 0.4, 13, 1.6, 0.9, 0.35, 0.3);
  // ball, pail, sandcastle, toy boat
  D.on('toy0', g => { for (let i = 0; i < 6; i++) { g.m(col('paint', [0xe04030, 0xf4f0e4, 0x2a7ac8, 0xf4f0e4, 0xf0c030, 0xf4f0e4][i])); g.lathe(arc(0, 0, 0.3, -H, H, 8).map(([a, b]) => [Math.max(0, a), b]), 0, 0.3, 0, { seg: 5, a0: i / 6 * TAU, a1: (i + 1) / 6 * TAU, crease: 1.3 }); } });
  D.on('toy1', g => { g.m('paint#3070c0'); g.lathe([[0, 0], [0.16, 0], [0.22, 0.4], [0.23, 0.42], [0.21, 0.42], [0.15, 0.03], [0, 0.03]], 0, 0, 0, { seg: 16 }); g.m('paint#f0c030'); g.cyl(0, 0.25, 0, 0.203, 0.06, { r2: 0.212, seg: 16, caps: '' }); g.tube(arc(0, 0.4, 0.22, 0, PI, 10).map(([a, b]) => [a, b, 0]), 0.01, { seg: 4 }); g.m('paint#e04030'); g.rod([0.05, 0.1, 0], [0.2, 0.7, 0.05], 0.015); });
  D.on('toy2', g => castle(g, 1));
  D.on('toy3', g => { hull(g, 0.9, 0.4, 0.25, 'paint#40a070'); g.m('paint#c8a070'); g.cb(0, 0.15, -0.05, 0.3, 0.04, 0.6, { bev: 0 }); g.m('paint#f4f0e4'); g.cb(0, 0.18, -0.05, 0.2, 0.17, 0.3); g.m('paint#e04030'); g.cyl(0, 0.35, -0.05, 0.04, 0.15, { seg: 8 }); });

  // the tower of sand winds upward out of the beach
  const sp = D.th('spire');
  if (sp.show) {
    const tiers = 7, parts = [], nu = D.g.n(40, 16);
    for (let i = 0; i < tiers; i++) parts.push(D.on('spire', g => {
      const R = 1.7 - i * 0.2;
      g.m('dune*0.9');
      g.surf(nu, 6, (u, v) => { const a = u * TAU, rr = R * (1 - v * 0.15) * (1 + 0.08 * Math.sin(a * 5 + v * 3)); return [Math.cos(a) * rr, v * 1.15, Math.sin(a) * rr]; }, { out: p => [p[0], 0, p[2]], closed: true, k: (a, b) => 0.85 + 0.15 * Math.sin(b / nu * TAU * 5 + a / 2) });
      g.cyl(0, 1.08, 0, R * 0.95, 0.14, { seg: 20 });
      for (let j = 0; j < 10; j++) { const a = j / 10 * TAU; g.at(Math.cos(a) * R * 0.88, 1.2, Math.sin(a) * R * 0.88, -a, () => g.cb(0, 0, 0, 0.14, 0.2, 0.25, { bev: 0 })); }
      for (let j = 0; j < 4; j++) g.at(0, 0.5, 0, j * H + i, () => { g.m('dune*0.8'); g.ext([[-0.2, -0.25], [0.2, -0.25], ...arc(0, 0.15, 0.2, 0, PI, 6)], R * 0.7, R * 1.0); g.m('dune*0.3'); g.poly([[-0.11, -0.2], [0.11, -0.2], ...arc(0, 0.15, 0.11, 0, PI, 6)], R * 1.0 + 0.005); });
      if (i === tiers - 1) { g.m('dune*0.9'); g.cyl(0, 1.2, 0, R * 0.8, 1.6, { r2: 0.02, seg: 14 }); g.m('paint#e04030'); g.rod([0, 2.6, 0], [0, 3.4, 0], 0.02); g.ext([[0, 3.4], [0.5, 3.25], [0, 3.1]], -0.01, 0.01); }
    }));
    D.on('spire', g => { g.m('dune*0.95'); g.lathe([[2.8, -0.05], [2.1, 0.25], [1.2, 0.42], [0, 0.5]], 0, 0, 0, { seg: 20 }); });
    const N_ = D.lo ? 30 : 90, grains = D.many(N_, g => { g.m('dune'); g.ball(0, 0, 0, 0.05, { seg: 4 }); }, D.inner('spire'), { shadow: false });
    let last = -1, e = 0, puff = 0;
    D.tick((dt, t) => {
      const v = sp.v; e = damp(e, last >= 0 && Math.abs(v - last) > 1e-4 ? 1 : 0, 5, dt);
      if (v !== last) parts.forEach((p, i) => { const k = stag(v, i, tiers, 0.7); p.visible = k > 0.01; p.position.y = i * 1.1 - (1 - k) * 1.6; p.rotation.y = (1 - k) * 3 + i; p.scale.setScalar(0.3 + 0.7 * k); });
      last = v; grains.group.visible = e > 0.03;
      if (grains.group.visible) {
        for (let i = 0; i < N_; i++) { const u = (i * 0.618 + t * 0.4) % 1, a = u * 12 + i, R = 2.4 - u * 1.6; grains.set(i, Math.cos(a) * R, u * (1 + v * 8), Math.sin(a) * R, 0, 0, 0, e * (0.6 + (i % 3) * 0.4)); }
        grains.done();
        if ((puff -= dt) < 0) { puff = T.dustEverySec * 1.5; D.burst('dust', [sp.pos[0] + Math.cos(t * 5) * 2, 0.2, sp.pos[2] + Math.sin(t * 5) * 2], { scale: 0.8, color: 0xd8b888 }); }
      }
    });
  }
  // raft
  const raft = D.th('raft');
  if (raft.show) {
    const body = D.on('raft', g => {
      g.m('paint#8a6a48'); for (let i = 0; i < 7; i++) g.rod([-1.35 + i * 0.45, 0.1, -1.5 + (i % 2) * 0.1], [-1.35 + i * 0.45, 0.1, 1.5 - (i % 3) * 0.08], 0.22, { seg: 8 });
      g.m('paint#6a5038'); for (const z of [-1, 1]) g.cb(0, 0.3, z, 3.2, 0.08, 0.2);
      g.rod([0, 0.3, 0], [0, 3.4, 0], 0.06); g.rod([-1, 3.1, 0.05], [1, 3.1, 0.05], 0.04);
      for (let i = 0; i < 5; i++) { g.m(i % 2 ? 'paint#c84a3a' : 'paint#f0e8d8'); g.surf(2, 5, (u, v) => { const x = (i + u) / 5; return [x * 1.9 - 0.95, 3.05 - v * 2, 0.08 + Math.sin(x * PI) * Math.sin(v * PI * 0.9) * 0.35]; }, { both: true, out: [0, 0, 1] }); }
      barrel(g, 0.9, 0.3, -0.6, 0.25, 0.6, 'paint#7a5a3a');
    });
    D.tick((dt, t) => { const f = 1 - seg(raft.v, 0.7, 1); body.position.y = Math.sin(t * 1.4) * 0.08 * f; body.rotation.z = Math.sin(t * 1.1) * 0.04 * f; body.rotation.x = Math.cos(t * 0.9) * 0.03 * f; });
  }
  // shells that gather into a turning ring
  let spin = 0;
  if (D.th('shell0')) D.tick(dt => { spin += dt * T.shellRadPerSec * live.motion; });
  for (let i = 0; i < 5; i++) {
    const th = D.th('shell' + i); if (!th) continue;
    const c = [0xf0c0a0, 0xf0e8d8, 0xd89070, 0xe8b8c0, 0xc8b8e0][i];
    const p = D.on('shell' + i, g => {
      if (i % 2) conch(g, 0, -0.15, 0, 0.28, c, 'paint');
      else g.at(0, 0, 0, { rx: 0.4 }, () => { shell(g, 0, 0, 0, 0.5, c, 'paint'); g.at(0, 0.04, 0, { s: [1, -0.3, 1] }, () => shell(g, 0, 0, 0, 0.5, 0xf4e4dc, 'paint')); });
    });
    D.tick(() => {
      const k = stag(th.v, i, 5, 0.4), a = i / 5 * TAU + spin, tx = -12 + Math.cos(a) * 1.3 - th.pos[0], tz = -8 + Math.sin(a) * 1.3 - th.pos[2], ty = 2.6 + Math.sin(a * 2) * 0.3;
      p.position.set(tx * k, ty * k + Math.sin(k * PI) * 0.8, tz * k); p.rotation.set(k * 0.8, spin * 2 * k + i, 0);
    });
  }
}
function castle(g, s) {
  g.at(0, 0, 0, { s }, () => {
    g.m('dune*0.85'); g.lathe([[0.8, 0], [0.6, 0.15], [0, 0.2]], 0, 0, 0, { seg: 14 });
    g.cb(0, 0.1, 0, 0.8, 0.4, 0.8); g.cyl(0, 0.4, 0, 0.25, 0.6, { r2: 0.2, seg: 12 }); g.cyl(0, 1.0, 0, 0.26, 0.4, { r2: 0.01, seg: 12 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.cyl(sx * 0.4, 0.1, sz * 0.4, 0.16, 0.6, { r2: 0.13, seg: 10 }); g.cyl(sx * 0.4, 0.7, sz * 0.4, 0.17, 0.25, { r2: 0.01, seg: 10 }); }
    g.m('dune*0.4'); g.poly([[-0.1, 0.15], [0.1, 0.15], ...arc(0, 0.3, 0.1, 0, PI, 5)], 0.405);
    g.m('paint#e04030'); g.rod([0, 1.35, 0], [0, 1.7, 0], 0.01); g.ext([[0, 1.7], [0.2, 1.63], [0, 1.56]], -0.005, 0.005);
  });
}
