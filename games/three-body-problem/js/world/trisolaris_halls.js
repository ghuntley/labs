// The great halls inside the pyramids, and the observatories on their summits.
import { clothOf } from './trisolaris_cloth.js';
import * as THREE from '../gfx/three.js';
import { geos, M, artMat, artGeo, disc, occupy } from './trisolaris_kit.js';
import { band, bandRing, lancetPts } from './trisolaris_build.js';
import { Shafts } from '../gfx/shafts.js';
import { floorMark } from '../gfx/marks.js';
import { rng } from '../util.js';

const PI = Math.PI;

// A hanging banner with folds and a swallow tail. (x,y,z) is the middle of its top edge.
export function banner(g, ...a) { g.hang(...a); }
export const cloth = S => clothOf(S);

// Volumes of lit air. list: [[corner, edgeA, edgeB, travel, colour, gain, bars]]
export function beamsOfLight(S, list) {
  if (S.dry || !S.R.q.look) return;
  S.after(() => { const V = new Shafts(); for (const l of list) V.add(...l); const m = V.build(S.R.q.look >= 3 ? 10 : 5); if (m) S.group.add(m); });
}

// Square pier of stacked drums with plinth, carved collar and stepped capital.
function pier(G, x, z, h, r, c, { q = 1, deco = 1 } = {}) {
  const st = G(M.ashlar), fr = G(M.frieze), gl = G(M.glyphs);
  st.color(c, 0.9); st.box(x, 0, z, r * 2.7, 0.5, r * 2.7, { ch: 0.08 }); st.box(x, 0.5, z, r * 2.4, 0.4, r * 2.4, { tx: 0.12, ch: 0.06 });
  const top = h - 2.2, n = Math.max(3, Math.round((top - 0.9) / 1.3)), dh = (top - 0.9) / n;
  for (let i = 0; i < n; i++) {
    const y = 0.9 + i * dh, w0 = r * 2 * (1 - 0.12 * i / n), w1 = r * 2 * (1 - 0.12 * (i + 1) / n);
    st.color(c, 0.92 + ((i * 7 + x * 3 + z) % 5 + 5) % 5 * 0.03);
    st.box(x, y, z, w0, dh, w0, { tx: (w0 - w1) / 2, ch: r * 0.28, skip: 'bt', sh: [0.82, 0.82, 1, 1] });
    if (q > 0.6) st.box(x, y + dh - 0.04, z, w1 + 0.03, 0.05, w1 + 0.03, { ch: r * 0.28, skip: 'bt', sh: 0.6 });
  }
  if (deco) { gl.color(c, 1.0); for (let s = 0; s < 4; s++) gl.at(x, 0, z, s * PI / 2, () => gl.at(0, 2.2, r * 0.985, 0, () => gl.quad([-r * 0.55, 0, 0.02], [r * 0.55, 0, 0.02], [r * 0.55, 3.6, 0.02], [-r * 0.55, 3.6, 0.02]), 1, -Math.atan(r * 0.12 / (top - 0.9)))); }
  const wt = r * 1.76;
  fr.color(c, 1.15); st.color(c); st.box(x, top, z, wt + 0.1, 0.7, wt + 0.1, { skip: 't' }); bandRing(fr, x, top, z, wt / 2 + 0.05, 0.7, 0);
  st.color(c, 1.05); st.box(x, top + 0.7, z, wt + 0.1, 0.8, wt + 0.1, { tx: -0.45, skip: 't', sh: [0.7, 0.7, 1, 1] }); st.box(x, top + 1.5, z, wt + 1.1, 0.7, wt + 1.1, { skip: 't' });
}

// Lacquered column with gilded bands and a bracket set.
function lacquerColumn(G, x, z, h, r, q) {
  const st = G(M.ashlar), lq = G('gloss'), au = G('metal'), wd = G('satin');
  st.color(0x8a8680); st.lathe([[r * 1.5, 0], [r * 1.5, 0.3], [r * 1.3, 0.4], [r * 1.35, 0.6], [r * 1.05, 0.8]], q > 0.6 ? 20 : 10, { x, z });
  lq.color(0x4a1210); lq.lathe([[r, 0.8, 0.7], [r, 3], [r * 0.92, h - 2.6, 0.8]], q > 0.6 ? 20 : 10, { x, z });
  au.color(0xb08a40); for (const y of [1.0, 3.2, h - 3.4, h - 2.8]) au.lathe([[r * 1.0, y - 0.08], [r * 1.05, y - 0.04], [r * 1.05, y + 0.04], [r * 0.9, y + 0.08]], 16, { x, z });
  if (q > 0.6) { // a gilt dragon climbing the shaft
    const path = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * PI * 5 + x; path.push([x + Math.sin(a) * r * 1.0, 3.6 + t * (h - 7.6), z + Math.cos(a) * r * 1.0]); }
    au.color(0x9a7434).tube(path, t => 0.03 + 0.09 * Math.sin(Math.min(1, t * 1.1) * PI * 0.95) + 0.02, 6);
  }
  // dougong: tiers of crossed arms
  for (let i = 0; i < 4; i++) {
    const y = h - 2.6 + i * 0.42, L = r * 2 + 0.5 + i * 0.7; wd.color(i % 2 ? 0x1e3a3a : 0x4a1210);
    wd.box(x, y, z, L, 0.26, 0.4, { skip: '' }); wd.box(x, y, z, 0.4, 0.26, L, { skip: '' });
    wd.color(0x8a6a2a); for (const s of [-1, 1]) { wd.box(x + s * (L / 2 - 0.2), y + 0.26, z, 0.4, 0.16, 0.5, { skip: '' }); wd.box(x, y + 0.26, z + s * (L / 2 - 0.2), 0.5, 0.16, 0.4, { skip: '' }); }
  }
  wd.color(0x2a0e0c); wd.box(x, h - 0.92, z, r * 2 + 3, 0.92, 1.2, { skip: 't' });
}

// Stepped dais filling the footprint x -6..6, z0..z0+8 with its top at 0.6.
function dais(S, G, z0, c, trim) {
  const k = S.k;
  k.box(M.ashlar, c, 0, 0, z0 + 4, 12, 0.6, 8, { top: M.slabs });
  for (let i = 0; i < 4; i++) k.box(M.slabs, c, 0, 0, z0 + 8 + (3.5 - i) * 0.375, 8, 0.15 * (i + 1), 0.375, { deck: true });
  if (S.dry) return;
  const fr = G(M.frieze).color(trim), st = G(M.ashlar).color(c, 1.1);
  for (const s of [-1, 1]) {
    band(fr, s > 0 ? 4 : -6, s > 0 ? 6 : -4, 0.08, 0.46, z0 + 8.01, 0);
    st.box(s * 4.3, 0, z0 + 8.8, 0.6, 0.75, 1.6, { ch: 0.05 }); st.box(s * 4.3, 0.75, z0 + 9.3, 0.7, 0.25, 0.7, { tx: 0.15 });
    // balustrade round the upper tier
    for (let i = 0; i < 6; i++) st.box(s * 5.8, 0.6, z0 + 0.6 + i * 1.44, 0.22, 0.9, 0.22, { ch: 0.03 });
    st.box(s * 5.8, 1.35, z0 + 4.2, 0.16, 0.12, 7.4, { skip: '' }); st.box(s * 5.8, 0.85, z0 + 4.2, 0.1, 0.3, 7.4, { skip: '' });
  }
  // a second, smaller stage under the throne itself
  st.color(c, 0.8); st.box(0, 0.6, z0 + 2.6, 6.4, 0.12, 4.6, { ch: 0.1 });
}

// The hall inside a pyramid. kind 'zhou': a cave of cyclopean stone. kind 'qin': black lacquer and gold.
export function greatHall(S, kind) {
  const w = 24, d = 36, qin = kind === 'qin', h = qin ? 15 : 16, c = qin ? 0x77736e : 0x9a8a76;
  S.setMood('ember', qin ? { fog: 0.009, exp: 2.0, sun: '#d0d4e8', sunK: 1.1, top: '#1c2028', hor: '#3a383c', amb: 1.0, env: 2.2, sat: 0.95, tint: [[0.9, 0.98, 1.1], [1.06, 1, 0.92]], rim: [0.4, 0.36, 0.34] }
    : { fog: 0.011, exp: 1.85, sun: '#c8c8d8', sunK: 0.9, top: '#181a20', hor: '#302e30', amb: 0.9, sat: 0.85, tint: [[0.9, 0.97, 1.1], [1.06, 1, 0.93]], rim: [0.45, 0.34, 0.26] });
  S.style('ancient', 0.6);
  const r = S.room(w, d, h, { wall: M.ashlar, wc: c, floor: qin ? M.checker : M.slabs, fc: qin ? 0x6e6c70 : 0x8e867c, ceil: M.ashlar, cc: 0x4a4640, trim: null, t: 1 });
  const zs = [-12, -6, 0, 6, 12];
  for (const z of zs) for (const s of [-1, 1]) S.solid(s * 7, z, 1.6, 1.6);
  S.solid(0, -d / 2 + 4.5, 12, 9);
  S.mark('throne', 0, -d / 2 + 6.2, 0, { fy: 0.6 });
  S.L.amb = 'hall'; S.L.camDist = 1.2; S.over.fieldH = 12;
  const G = S.dry ? null : geos(S);
  dais(S, G, -18, c, qin ? 0xa89878 : 0xb0a088);
  // light: cool from above to set against the fires, warm on the throne
  S.light(0, 7, -10, 0xffc088, 16, 1.2, { p: qin ? 130 : 80 });
  S.light(-3, 9, 2, 0x90a4cc, 18, 0.9, { p: qin ? 110 : 80, quiet: true });
  S.light(3, 9, 12, 0x90a4cc, 16, 0.8, { p: qin ? 80 : 55, quiet: true });
  if (S.dry) return r;
  const q = S.k.lo ? 0.5 : 1, R = rng(qin ? 5 : 3), st = G(M.ashlar), fr = G(M.frieze), gl = G(M.glyphs), dk = G('matte');
  const cl = cloth(S);
  for (const z of zs) for (const s of [-1, 1]) {
    if (qin) lacquerColumn(G, s * 7, z, h, 0.7, q); else pier(G, s * 7, z, h - 5, 0.8, c, { q });
    occupy(S, s * 7, 0, z, 2, 3, 2);
  }
  if (!qin) {
    // corbelled vault: each course oversails the one below until a single slab closes the roof
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const y = h - 3.6 + i * 0.52, inn = 11 - i * 1.3, dep = 18 - i * 1.4;
      for (const s of [-1, 1]) {
        let z = -18; while (z < 18) { const L = Math.min(18 - z, R.range(2.5, 5)); st.color(c, R.range(0.6, 0.85)); const x0 = inn + R.range(-0.08, 0.08); st.box(s * (x0 + 12.2) / 2, y, z + L / 2, 12.2 - x0 + 0.01, 0.52, L - 0.03, { skip: 't' + (s > 0 ? 'r' : 'l'), sh: 0.9 }); z += L; }
        if (i > 1) { st.color(c, 0.7); st.box(0, y, s * (dep + 18.2) / 2, inn * 2, 0.52, 18.2 - dep, { skip: 't' + (s > 0 ? 'f' : 'k') }); }
      }
    }
    // lintels tying piers to the walls and to each other
    for (const z of zs) for (const s of [-1, 1]) { st.color(c, 0.85); st.box(s * 9.2, h - 5, z, 6.4, 1.4, 1.8, { skip: 't' }); }
    for (const s of [-1, 1]) { st.color(c, 0.9); st.box(s * 7, h - 5, 0, 1.7, 1.4, 36, { skip: 'tfk' }); fr.color(c); fr.at(s * 7, h - 4.8, 0, -s * PI / 2, () => band(fr, -18, 18, 0, 1, 0.86, 1)); }
    // the square well over the middle of the floor, shut by a slab
    st.color(c, 0.8); for (const s of [-1, 1]) { st.box(s * 1.9, h - 0.5, 2, 0.8, 0.5, 4.6, { skip: 't' }); st.box(0, h - 0.5, 2 + s * 1.9, 3, 0.5, 0.8, { skip: 't' }); }
    // cyclopean blocks standing proud of the lower walls
    for (const s of [-1, 1]) for (let row = 0; row < 5; row++) { let z = -18; while (z < 17.9) { const L = Math.min(18 - z, R.range(1.8, 3.6)), t = R.range(0.05, 0.3); st.color(c, R.range(0.75, 1.05)); st.at(s * 12, row * 1.5, z + L / 2, -s * PI / 2, () => st.box(0, 0.02, t / 2 - 0.1, L - 0.05, 1.46, t + 0.2, { skip: 'kb', ch: 0.06 })); z += L; } }
    for (const s of [-1, 1]) { fr.color(c, 1.05); fr.at(s * 12, 7.5, 0, -s * PI / 2, () => band(fr, -18, 18, 0, 1.5, 0.2, 2)); st.color(c); st.box(s * 11.85, 7.4, 0, 0.3, 1.7, 36, { skip: '' }); st.box(s * 11.75, 9.1, 0, 0.5, 0.3, 36, { skip: '' }); }
    // niches of glyphs between the piers
    for (const z of [-15, -9, -3, 3, 9, 15]) for (const s of [-1, 1]) {
      gl.color(c, 0.95); gl.at(s * 11.68, 2.4, z, -s * PI / 2, () => gl.quad([-1.4, 0, 0], [1.4, 0, 0], [1.4, 4, 0], [-1.4, 4, 0]));
      st.color(c, 1.1); st.at(s * 11.7, 0, z, -s * PI / 2, () => { for (const e of [-1, 1]) st.box(e * 1.6, 2.2, 0.1, 0.4, 4.4, 0.5); st.box(0, 6.4, 0.15, 4, 0.6, 0.6, { skip: '' }); st.box(0, 2.1, 0.15, 3.8, 0.3, 0.6, { skip: '' }); });
    }
  } else {
    const wd = G('satin'), au = G('metal'), lq = G('gloss');
    // coffered ceiling of black, cinnabar and gold
    for (const z of zs) { wd.color(0x3a0e0c); wd.box(0, h - 1.1, z, 24, 1.1, 0.9, { skip: 't' }); au.color(0x9a7434); au.box(0, h - 0.75, z, 24, 0.12, 0.94, { skip: 'tb' }); }
    for (const x of [-7, -2.4, 2.4, 7]) { wd.color(0x1c2e30); wd.box(x, h - 0.8, 0, 0.7, 0.8, 36, { skip: 't' }); }
    if (q > 0.6) for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) { const x = -5.8 + i * 2.32, z = -16.5 + j * 3; wd.color((i + j) % 2 ? 0x23383a : 0x4a1612); wd.box(x * 0.95, h - 0.12, z, 1.7, 0.12, 2.2, { skip: 't' }); au.color(0x8a6a30); au.lathe([[0.01, -0.3], [0.3, -0.22], [0.5, -0.12]], 8, { x: x * 0.95, y: h, z }); }
    // wainscot of black lacquer panels under a gilded frieze
    for (const s of [-1, 1]) {
      for (let i = 0; i < 12; i++) { const z = -16.5 + i * 3; lq.color(0x141012); lq.box(s * 11.9, 0, z, 0.2, 4.2, 2.9, { skip: 'b' }); au.color(0x8a6a30); au.at(s * 11.79, 0, z, -s * PI / 2, () => { for (const [x, y, ww, hh] of [[0, 0.6, 2.3, 0.05], [0, 3.7, 2.3, 0.05], [-1.15, 0.6, 0.05, 3.15], [1.15, 0.6, 0.05, 3.15]]) au.box(x, y, 0, ww, hh, 0.03, { skip: 'k' }); }); }
      fr.color(0xb89858); fr.at(s * 12, 4.4, 0, -s * PI / 2, () => band(fr, -18, 18, 0, 1.5, 0.12, 1)); fr.at(s * 12, 11.6, 0, -s * PI / 2, () => band(fr, -18, 18, 0, 1.2, 0.12, 0));
      st.color(0x55524e); st.box(s * 11.9, 4.2, 0, 0.22, 1.9, 36, { skip: '' }); st.box(s * 11.8, 6.1, 0, 0.4, 0.25, 36, { skip: '' }); st.box(s * 11.9, 11.5, 0, 0.22, 1.4, 36, { skip: '' });
      for (const z of [-15, -9, -3, 3, 9, 15]) { gl.color(0x8a8478); gl.at(s * 11.95, 6.8, z, -s * PI / 2, () => gl.quad([-2, 0, 0], [2, 0, 0], [2, 4.4, 0], [-2, 4.4, 0])); }
      for (const z of [-6, 0, 6]) for (const x of [4.3, 9.6]) { banner(cl, s * x, h - 1.2, z, 1.7, 6.2, 0, x > 7 ? 1 : 0); au.color(0x9a7434).beam([s * x - 1.1, h - 1.15, z], [s * x + 1.1, h - 1.15, z], 0.05); }
    }
    // processional way inlaid with a darker stone and edged in bronze
    const sl = G(M.slabs).color(0x4a4446); sl.quad([-1.8, 0.012, 18], [1.8, 0.012, 18], [1.8, 0.012, -8.5], [-1.8, 0.012, -8.5], [0, 0, 1.8, 0, 1.8, 13, 0, 13]);
    for (const s of [-1, 1]) au.color(0x8a6a30).box(s * 1.9, 0, 4.75, 0.14, 0.025, 26.5);
    // the great screen behind the throne: black lacquer, a gold sun and mountains
    lq.color(0x100c0c); lq.box(0, 0.6, -17.7, 13, 10.5, 0.5);
    for (let i = -3; i <= 3; i++) { const hh = 10.5 - Math.abs(i) * 0.9; lq.color(i % 2 ? 0x1a1010 : 0x3a0c0a); lq.box(i * 1.8, 0.6, -17.4, 1.7, hh, 0.2); au.color(0xa07a34); au.box(i * 1.8 + 0.9, 0.6, -17.3, 0.08, hh, 0.1); au.box(i * 1.8, 0.6 + hh, -17.35, 1.9, 0.14, 0.3, { skip: '' }); }
    G(0.45).color(0xc89038).at(0, 7.6, -17.28, 0, () => { const sun = G(0.45); sun.lathe([[1.5, 0], [1.2, 0.18], [0.01, 0.25]], 32); for (let i = 0; i < 24; i++) sun.at(0, 0, 0, i / 24 * PI * 2, () => sun.box(0, 0, 2.2, 0.12, 0.06, i % 2 ? 0.5 : 0.9)); }, 1, PI / 2);
    for (let i = 0; i < 9; i++) { const x = -5.6 + i * 1.4, hh = 1.5 + R() * 2.2; au.color(0x7a5a28).prism([[x - 1.3, 1.2], [x + 1.3, 1.2], [x + 0.2, 1.2 + hh], [x - 0.3, 1.2 + hh * 0.8]], -17.3, -17.22 + (i % 2) * 0.03); }
  }
  // the way in: a deep, low passage
  const zf = 18;
  dk.color(0x030303).quad([2.4, 0, zf - 0.03], [-2.4, 0, zf - 0.03], [-2.0, 5.5, zf - 0.03], [2.0, 5.5, zf - 0.03]);
  st.color(c, 1.05); st.at(0, 0, zf, PI, () => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) st.box(s * (3.1 - i * 0.08), i * 1.4, 0.5, 1.5, 1.38, 1.2, { ch: 0.06 }); st.box(0, 5.6, 0.6, 8.4, 1.5, 1.4, { skip: '', ch: 0.08 }); st.box(0, 7.1, 0.4, 6, 0.8, 1, { tx: 1 }); });
  fr.color(c, 1.1); fr.at(0, 5.8, zf, PI, () => band(fr, -4, 4, 0, 1.1, 1.31, qin ? 0 : 1));
  for (let i = 0; i < 10; i++) floorMark(S.k, R.pick(['soot', 'dirt', 'crack2']), R.range(-10, 10), 0.004, R.range(-8, 16), R.range(2, 4), undefined, R() * 6, 0.5);
  G.done();
  return r;
}

// ---------------------------------------------------------------- the Gothic hall
function pointed(span, rise, n = 10) { // half of a pointed arch from (0,0) to (span, rise)
  const R = (span * span + rise * rise) / (2 * span), a1 = Math.acos(1 - span / R), P = [];
  for (let i = 0; i <= n; i++) { const a = i / n * a1; P.push([R - Math.cos(a) * R, Math.sin(a) * R]); }
  return P;
}
export function gothicHall(S) {
  const w = 18, d = 40, h = 22, c = 0xa39c90;
  S.setMood('ember', { fog: 0.01, sun: '#b8c4f0', sunK: 1.0, exp: 2.0, top: '#141824', hor: '#2a2a34', sat: 0.95, amb: 0.8, tint: [[0.9, 0.97, 1.12], [1.06, 1, 0.93]], rim: [0.35, 0.36, 0.5] }); S.style('ancient', 0.5);
  S.room(w, d, h, { wall: M.ashlar, wc: c, floor: M.checker, fc: 0x8e8a84, ceil: M.ashlar, cc: 0x3a3a40, trim: null, t: 1 });
  const zs = [-15, -9, -3, 3, 9, 15], X = 5.5, spring = 9.5;
  for (const z of zs) for (const s of [-1, 1]) S.solid(s * X, z, 1.6, 1.6);
  S.k.box(M.ashlar, c, 0, 0, -16, 10, 0.6, 8, { top: M.checker }); S.stairs(M.slabs, c, 0, -10.5, -12, 8, 0, 0.6, { walk: false }); S.solid(0, -15.5, 10, 9);
  if (S.dry) return;
  const q = S.k.lo ? 0.5 : 1, n = q > 0.6 ? 10 : 6, G = geos(S), st = G(M.ashlar), au = G('metal'), dk = G('matte');
  const glass = artGeo(S, () => artMat('glass', { glow: 1.25 })), cl = cloth(S), lights = [];
  const rib = (pts, r = 0.16) => st.tube(pts, r, q > 0.6 ? 6 : 4);
  const arc = (ax, az, bx, bz, y, rise, r) => { const L = Math.hypot(bx - ax, bz - az), P = pointed(L / 2, rise, n), at = (t, hh) => [ax + (bx - ax) * t / L, y + hh, az + (bz - az) * t / L]; rib([...P.map(p => at(p[0], p[1])), ...P.slice(0, -1).reverse().map(p => at(L - p[0], p[1]))], r); };
  const rise = 8.5;
  zs.forEach((z, i) => {
    for (const s of [-1, 1]) {
      const x = s * X; st.color(c);
      st.lathe([[1.05, 0], [1.05, 0.5], [0.9, 0.65], [0.9, 0.9], [0.7, 1.1]], 8, { x, z, flat: true, a0: PI / 8, a1: PI / 8 + PI * 2 });
      st.lathe([[0.55, 1, 0.85], [0.55, spring - 0.6]], 12, { x, z });
      for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2, rr = k % 2 ? 0.13 : 0.2; if (q < 0.6 && k % 2) continue; st.color(c, k % 2 ? 0.85 : 1.08); st.lathe([[rr * 1.4, 1.0], [rr, 1.25], [rr, spring - 0.6]], 8, { x: x + Math.sin(a) * 0.58, z: z + Math.cos(a) * 0.58 }); }
      st.color(c, 1.1); st.lathe([[0.7, spring - 0.8], [0.78, spring - 0.7], [0.74, spring - 0.6], [1.0, spring - 0.15], [1.05, spring - 0.1], [1.05, spring + 0.1], [0.6, spring + 0.15]], 12, { x, z });
      // vaulting shaft climbing on to the upper springing
      st.lathe([[0.2, spring], [0.2, spring + 3], [0.32, spring + 3.3], [0.3, spring + 3.4]], 8, { x: x - s * 0.6, z });
      occupy(S, x, 0, z, 1.8, 3, 1.8);
      // wall respond
      st.color(c, 0.95); st.lathe([[0.4, 0], [0.3, 0.8], [0.3, spring], [0.45, spring + 0.3]], 8, { x: s * 8.95, z });
      arc(x, z, s * 9, z, spring, 4.5, 0.18);
    }
    st.color(c, 1.12); arc(-X + 0.6, z, X - 0.6, z, spring + 3.3, rise - 3.3 + 1.5, 0.22);
    if (i === zs.length - 1) return;
    const z2 = zs[i + 1], zm = z + 3, top = spring + rise + 1.5;
    arc(-X + 0.6, z, X - 0.6, z2, spring + 3.3, rise - 1.8, 0.13); arc(X - 0.6, z, -X + 0.6, z2, spring + 3.3, rise - 1.8, 0.13);
    au.color(0xb08a40).lathe([[0.01, -0.35], [0.3, -0.25], [0.4, 0], [0.01, 0.1]], 10, { y: top - 0.05, z: zm });
    // webs of the vault
    const web = G('concrete').color(0x6a6c78), P = pointed(X - 0.6, rise - 1.8, n), y0 = spring + 3.3;
    const hAt = t => { const f = Math.min(1, Math.max(0, t)) * n, k = Math.min(n - 1, Math.floor(f)); return P[k][1] + (P[k + 1][1] - P[k][1]) * (f - k); };
    const tAt = u => { const xx = u * (X - 0.6); for (let k = 0; k < n; k++) if (P[k + 1][0] >= xx) return (k + (xx - P[k][0]) / (P[k + 1][0] - P[k][0])) / n; return 1; };
    web.grid(n * 2, n, (u, v, o) => { const a = 1 - Math.abs(u * 2 - 1), b = 1 - Math.abs(v * 2 - 1); o[0] = (u * 2 - 1) * (X - 0.6); o[2] = z + v * 6; o[1] = y0 + 0.12 + Math.max(hAt(tAt(a)), hAt(tAt(b))); o[3] = 0.6 + 0.4 * Math.max(a, b); o[4] = u * 4; o[5] = v * 2; });
    for (const s of [-1, 1]) {
      const x = s * X; st.color(c, 1.05);
      // nave arcade with a wall above it
      for (const o of [-0.25, 0, 0.25]) arc(x + o, z + 0.5, x + o, z2 - 0.5, spring, 4.6 + (o ? 0 : -0.2), o ? 0.14 : 0.2);
      const A = pointed(2.5, 4.6, n);
      st.at(x, 0, zm, s * PI / 2, () => {
        const out = [[-3, spring], ...A.map(p => [p[0] - 2.5 - 0.0, spring + p[1] + 0.1]), ...A.slice(0, -1).reverse().map(p => [2.5 - p[0], spring + p[1] + 0.1]), [3, spring], [3, h], [-3, h]];
        st.color(c, 0.92); st.prism(out, -0.3, 0.3, { back: true });
        // blind triforium
        dk.color(0x15141a); for (let k = -1; k <= 1; k++) for (const f of [1, -1]) dk.at(0, 0, 0, f > 0 ? 0 : PI, () => dk.prism(lancetPts(k * 1.5, spring + 5.6, 0.9, 2.6, 4), 0.3, 0.32));
        st.color(c, 1.1); st.box(0, spring + 5.3, 0, 6, 0.25, 0.9, { skip: '' });
      });
      arc(x, z, s * 9, z2, spring, 4.5, 0.1); arc(s * 9, z, x, z2, spring, 4.5, 0.1);
      // aisle window: twin lancets and an oculus in a deep stone frame
      const v = (i + (s > 0 ? 1 : 0)) % 2, W = 2.8, H = 8, y = 3.2;
      const put = (g, f) => g.at(s * 8.98, y, zm, -s * PI / 2, f);
      put(glass, () => { const pts = lancetPts(0, 0, W, H, 8), b = glass.count; glass.color(0xffffff); const cI = glass.v(0, H * 0.45, 0.04, 0, 0, 1, v * 0.25 + 0.125, 0.55); for (const p of pts) glass.v(p[0], p[1], 0.04, 0, 0, 1, v * 0.25 + (p[0] / W + 0.5) * 0.25, 1 - p[1] / H); for (let k = 0; k < pts.length; k++) glass.tri(cI, b + 1 + k, b + 1 + (k + 1) % pts.length); });
      put(st, () => {
        st.color(c, 1.1);
        for (const [e, r, zz] of [[0.12, 0.16, 0.15], [0.42, 0.14, 0.3]]) st.tube(lancetPts(0, -e * 0.5, W + e * 2, H + e * 1.6, 8).slice(1).concat([lancetPts(0, -e * 0.5, W + e * 2, H + e * 1.6, 8)[0]]).map(p => [p[0], p[1], zz]), r, 6);
        st.box(0, 0, 0.1, 0.14, H - 1.6, 0.16); for (const e of [-1, 1]) st.tube(lancetPts(e * W / 4, H - 3.6, W / 2, 2.2, 5).slice(2).map(p => [p[0], p[1], 0.1]), 0.06, 5);
        st.at(0, H - 1.25, 0.1, 0, () => st.tube(Array.from({ length: 17 }, (_, k) => [Math.cos(k / 16 * PI * 2) * 0.5, Math.sin(k / 16 * PI * 2) * 0.5, 0]), 0.07, 5));
        st.box(0, -0.45, 0.25, W + 1.4, 0.3, 0.6, { skip: '' });
      });
      dk.color(0x24222a); put(dk, () => { for (let k = -2; k <= 2; k++) dk.prism(lancetPts(k * 1.05, -2.6, 0.7, 1.7, 3), 0, 0.02); });
      const col = v ? 0xffa080 : 0x90a4e8;
      if (i % 2 === (s > 0 ? 1 : 0) || i === 1) lights.push([[s * 8.8, y + 1, zm - 1.2], [0, 0, 2.4], [0, 6, 0], [-s * 9, -(y + 7), 2.5], col, 0.028, 3]);
    }
  });
  // ridge rib and the closing bays
  st.color(c, 1.1); rib([[0, spring + rise + 1.5, -15], [0, spring + rise + 1.5, 15]], 0.14);
  for (const e of [-1, 1]) { const web = G('concrete').color(0x55565e); const P = pointed(X - 0.6, rise - 1.8, n); const full = [...P.map(p => [p[0] - (X - 0.6), p[1]]), ...P.slice(0, -1).reverse().map(p => [(X - 0.6) - p[0], p[1]])];
    web.grid(full.length - 1, 1, (u, v, o, k) => { o[0] = full[k][0]; o[1] = spring + 3.4 + full[k][1]; o[2] = e * 15 + (e > 0 ? v : 1 - v) * 5 * e; o[4] = u * 4; o[5] = v * 2; });
    for (const s of [-1, 1]) { st.color(c, 0.9); st.box(s * X, spring + 3, e * 17.5, 0.8, h - spring - 3, 5, { skip: 't' }); arc(s * X, e * 15.5, s * X, e * 20, spring - 1, 4.2, 0.25); } }
  // west front of the apse: rose window over a row of lancets
  const ry = 13.2, rr = 4.3;
  glass.color(0xffffff); disc(glass, 0, ry, -19.94, rr, [0.5, 0, 1, 1]);
  st.color(c, 1.12); st.at(0, ry, -19.9, 0, () => {
    const ring = (R, t, z = 0.15) => st.tube(Array.from({ length: 49 }, (_, k) => [Math.cos(k / 48 * PI * 2) * R, Math.sin(k / 48 * PI * 2) * R, z]), t, 6);
    ring(rr + 0.1, 0.25, 0.2); ring(rr + 0.55, 0.18, 0.35); ring(rr * 0.59, 0.08, 0.1); ring(rr * 0.24, 0.08, 0.1);
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; st.beam([Math.cos(a) * rr * 0.24, Math.sin(a) * rr * 0.24, 0.1], [Math.cos(a) * rr, Math.sin(a) * rr, 0.1], 0.06, 5); }
  });
  lights.push([[-3, ry - 3, -19.6], [6, 0, 0], [0, 6, 0], [1.5, -(ry + 3), 13], 0xffa080, 0.035, 4]);
  for (const s of [-1, 1]) { banner(cl, s * 4.3, 9.5, -19.7, 1.5, 6, 0, s > 0 ? 1 : 3); for (const z of [-6, 6]) banner(cl, s * (X - 0.75), 8.6, z + 3, 1.3, 4.2, -s * PI / 2, z > 0 ? 3 : 1); }
  // portal
  st.at(0, 0, 20, PI, () => { for (let k = 0; k < 4; k++) { st.color(c, 1.1 - k * 0.06); const p = lancetPts(0, 0, 5 + k * 0.7, 8.5 + k * 0.5, 8); st.tube([...p.slice(1), p[0]].map(v => [v[0], v[1], 0.15 + k * 0.22]), 0.2, 6); } });
  dk.color(0x040404); dk.at(0, 0, 19.97, PI, () => dk.prism(lancetPts(0, 0, 5, 8.5, 8), 0, 0.02));
  G.done(); beamsOfLight(S, lights);
}

// ---------------------------------------------------------------- summit platforms
// Paving, kerb, parapet and inlay for a platform of half width `half`.
export function platform(S, half, { c = 0x9a8c78, inlay = true, gaps = [] } = {}) {
  if (S.dry) return;
  const G = geos(S), st = G(M.ashlar), fr = G(M.frieze), au = G('metal'), R = rng(half * 3);
  for (let f = 0; f < 4; f++) for (const g of [st, fr]) g.at(0, 0, 0, f * PI / 2, () => {
    if (g === fr) { fr.color(c, 1.1); band(fr, -half, half, -0.95, 0.8, half + 0.02, 0); return; }
    st.color(c, 1.05); st.box(0, -0.15, half + 0.1, half * 2 + 0.6, 0.3, 0.5, { skip: '' });
    st.color(c, 0.9); st.box(0, -1.5, half + 0.05, half * 2 + 0.4, 0.5, 0.5, { skip: '', tz: -0.1 });
  });
  // a balustrade of carved panels between capped posts, open in the middle of each side
  for (let f = 0; f < 4; f++) st.at(0, 0, 0, f * PI / 2, () => fr.at(0, 0, 0, f * PI / 2, () => {
    const n = Math.floor(half * 2 / 1.8), w = half * 2 / n, z = half - 0.08, hi = !S.k.lo;
    const open = i => { const x = -half + (i + 0.5) * w; return i < 0 || i >= n || Math.abs(x) < 2.2 || gaps.some(q => q[0] === f && Math.abs(x - q[1]) < 1.8); };
    for (let i = 0; i <= n; i++) {
      const x0 = -half + i * w;
      if (!open(i) || !open(i - 1)) {
        st.color(c, 1.02); st.box(x0, 0.15, z, 0.36, 0.78, 0.36, { ch: 0.03 }); st.box(x0, 0.93, z, 0.44, 0.07, 0.44, { skip: '' });
        st.lathe([[0.16, 1.0], [0.17, 1.06], [0.1, 1.12], [0.12, 1.2], [0.01, 1.32]], hi ? 10 : 6, { x: x0, z });
      }
      if (open(i)) continue;
      const x = x0 + w / 2, pw = w - 0.36;
      st.color(c, R.range(0.88, 1.05)); st.box(x, 0.15, z, pw, 0.12, 0.3); st.box(x, 0.27, z, pw, 0.42, 0.16);
      st.color(c, 1.08); st.box(x, 0.69, z, pw, 0.1, 0.28, { skip: '' }); st.box(x, 0.79, z, pw, 0.05, 0.28, { tz: 0.08, tx: 0 });
      if (hi) { fr.color(c, 1.15); band(fr, x - pw / 2, x + pw / 2, 0.3, 0.36, z + 0.085, i % 2 ? 2 : 0); fr.at(x, 0, z, PI, () => band(fr, -pw / 2, pw / 2, 0.3, 0.36, 0.085, i % 2 ? 2 : 0)); }
    }
  }));
  for (let i = 0; i < 14; i++) floorMark(S.k, R.pick(['dirt', 'crack2', 'soot', 'chips']), R.range(-half + 1, half - 1), 0.014, R.range(-half + 1, half - 1), R.range(1.5, 3.5), undefined, R() * 6, 0.45);
  if (inlay) {
    au.color(0x5a4a34);
    const ring = (r, w) => au.grid(64, 1, (u, v, o) => { const a = u * PI * 2, rr = r + v * w; o[0] = Math.sin(a) * rr; o[1] = 0.012; o[2] = Math.cos(a) * rr; }, { flip: true });
    ring(half * 0.62, 0.1); ring(half * 0.62 + 0.5, 0.04);
    for (let i = 0; i < 48; i++) au.at(0, 0, 0, i / 48 * PI * 2, () => { const L = i % 4 ? 0.25 : 0.5, r0 = half * 0.62 + 0.12; au.quad([-0.025, 0.012, r0 + L], [0.025, 0.012, r0 + L], [0.025, 0.012, r0], [-0.025, 0.012, r0]); });
    const sl = G(M.slabs).color(c, 0.62); for (let f = 0; f < 4; f++) sl.at(0, 0, 0, f * PI / 2, () => sl.quad([-half + 0.6, 0.008, half - 0.6], [half - 0.6, 0.008, half - 0.6], [half - 1.4, 0.008, half - 1.4], [-half + 1.4, 0.008, half - 1.4]));
  }
  G.done();
}
// A squat obelisk with a gilt point.
export function obelisk(G, x, z, h, c, w = 1) {
  const st = G(M.ashlar), gl = G(M.glyphs);
  st.color(c, 0.95); st.box(x, 0, z, w * 1.3, 0.4, w * 1.3, { ch: 0.06 }); st.box(x, 0.4, z, w * 1.1, 0.25, w * 1.1, { tx: 0.08 });
  st.color(c, 1.05); st.box(x, 0.65, z, w * 0.85, h - 1.3, w * 0.85, { tx: w * 0.14, ch: 0.04 });
  gl.color(c, 1.15); const lean = Math.atan(w * 0.14 / (h - 1.3));
  for (let f = 0; f < 4; f++) gl.at(x, 0, z, f * PI / 2, () => gl.at(0, 0.9, w * 0.425 - Math.tan(lean) * 0.25, 0, () => gl.quad([-w * 0.22, 0, 0.012], [w * 0.22, 0, 0.012], [w * 0.17, h - 1.9, 0.012], [-w * 0.17, h - 1.9, 0.012]), 1, -lean));
  G('metal').color(0xb08a40).box(x, h - 0.65, z, w * 0.57, 0.65, w * 0.57, { tx: w * 0.28 });
}
