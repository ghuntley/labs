// The Goodwins' house: a sooty two-storey cottage, and the mansion it becomes.
// Both are drawn in a front's frame, x across, y up from the pavement, z toward the street.
import { THREE, seg, lin, outBack, outCubic, inOut, ratchet } from './lib/scene.js';
import * as A from './lib/arch.js';
import { rng } from '../../core/util.js';

import { fusebox } from './lib/works.js';

const { PI, H, TAU, SEC } = A;

// Measures shared with the layout.
export const HOUSE = { poor: { w: 10, d: 10, h: 7.4, sill: 0.36, door: -0.6 }, rich: { w: 18, d: 13, h: 15.2, sill: 0.72, land: 2.3, run: 1.3 } };

export function houseMats(S) {
  S.palette({
    hBrick: ['scan:pressed', { color: 0x6a4a3a, grime: 1.5 }], hStone: ['limestone', { color: 0x7c7668, clip: false, grime: 0.9 }],
    hTrim: ['scan:dressed', { color: 0x827a68, grime: 1.0 }],
    hDark: ['scan:dressed', { color: 0x5c574e, grime: 1.1 }], hRoof: ['roof', { color: 0x34383c, clip: false }],
  });
}

// ---------------------------------------------------------------- the cottage
// side: -1 left half, 1 right half, 0 whole. The split runs through x = 0.6.
const CUT = 0.7;
function cottage(m, P, side = 0) {
  const { w, d, h, sill, door } = HOUSE.poor, x0 = side > 0 ? CUT : -w / 2, x1 = side < 0 ? CUT : w / 2, cx = (x0 + x1) / 2, W = x1 - x0;
  const mine = x => x >= x0 && x < x1;
  const wins = [[-3.1, 1.3, 1.1, 1.7, 'dark', 1], [2.6, 1.3, 1.2, 1.7, 'shade', 1.1], [-2.6, 4.4, 1.0, 1.6, 'lace', 0.32], [-0.9, 4.4, 1.0, 1.6, 'lace', 0.26], [2.6, 4.4, 1.0, 1.6, 'dark', 1]].filter(q => mine(q[0]));
  const hasDoor = mine(door), dw = 1.15, dh = 2.75;
  const holes = wins.map(([x, y, ww, hh]) => [x, ww, y, y + hh]); if (hasDoor) holes.push([door, dw, sill, sill + dh]);
  m.use('hBrick'); A.pierced(m, x0, x1, -0.2, h, holes, 0.18);
  m.box(cx, -0.2, -d / 2 - 0.15, W, h + 0.2, d - 0.3, { skip: 'fb', bev: 0 });
  // plinth, string course, eaves
  m.use('hDark');
  if (hasDoor) { m.on((x0 + door - dw / 2) / 2, -0.2, door - dw / 2 - x0, 0.75, 0.05); m.on((x1 + door + dw / 2) / 2, -0.2, x1 - door - dw / 2, 0.75, 0.05); } else m.on(cx, -0.2, W, 0.75, 0.05);
  m.mould(SEC.band(0.7), x0, x1, 3.7, 0, { ret: 0 });
  m.m('timber', 0x3a3a30).mould(SEC.cornice(0.8), x0, x1, h - 0.5, 0, { ret: 0 });
  if (m.hi) for (let x = x0 + 0.4; x < x1 - 0.2; x += 0.9) A.corbel(m, x, h - 0.85, 0.12, 0.4, 0.3);
  m.use('hBrick').box(cx, h, -0.15, W, 0.5, 0.3, { bev: 0 }); m.use('hDark').box(cx, h + 0.5, -0.15, W, 0.1, 0.42, { bev: 0 });
  m.use('hRoof').flat(cx, h + 0.02, -d / 2, W, d);
  for (const [x, y, ww, hh, v, k] of wins) {
    A.window_(m, x, y, ww, hh, { depth: 0.16, tint: 0x8a8470, view: P(v), k, cols: 2, rows: 2, sash: true, trim: 'hDark', surround: false, head: 'key', sw: 0.02 });
    m.use('hDark').on(x, y + hh, ww + 0.3, 0.22, 0.04);
  }
  if (hasDoor) {
    m.use('hDark').box(door, -0.1, 0.3, 1.8, sill + 0.1, 0.6); A.steps(m, door, sill, 0.6, 1.8, 2, 0.3);
    for (const s of [-1, 1]) m.on(door + s * (dw / 2 + 0.1), sill, 0.2, dh, 0.06);
    m.on(door, sill + dh, dw + 0.6, 0.28, 0.1);
    m.m('timber', 0x2c3a30).box(door, sill + 2.2, -0.16, dw, 0.08, 0.08);
    const [mat, uv] = P('room'); m.use(mat).grey(0.9).card(door, sill + 2.5, -0.18, dw, 0.46, uv);
    // the hall behind
    m.m('matte', 0x4a3c2c).flat(door, sill + 0.005, -1.2, dw + 0.6, 2.2);
  }
  if (mine(-4.6)) { m.use('iron'); A.downpipe(m, -4.6, 0, h - 0.5); }
  // a lean-to porch roof over the door, shutters, a meter and its conduit
  if (hasDoor) {
    m.m('timber', 0x3a3a30); for (const s of [-1, 1]) A.corbel(m, door + s * 0.85, sill + dh + 0.05, 0.08, 0.5, 0.7);
    m.use('hRoof').box(door, sill + dh + 0.55, 0.4, 2.1, 0.08, 0.95, { rx: 0.2 });
    m.m('timber', 0x3a3a30).box(door, sill + dh + 0.42, 0.84, 2.1, 0.12, 0.05, { bev: 0 });
  }
  for (const [x, y, ww, hh] of wins) if (y > 4) { m.m('timber', 0x2e3a30); for (const s of [-1, 1]) { if (x - 0.9 < x0 && s < 0 || x + 0.9 > x1 && s > 0) continue; m.on(x + s * (ww / 2 + 0.24), y, 0.4, hh, 0.04); if (m.hi) for (let j = 0; j < 8; j++) m.on(x + s * (ww / 2 + 0.24), y + 0.1 + j * 0.19, 0.3, 0.04, 0.02, { z: 0.04, bev: 0 }); } }
  if (mine(4.3)) { if (!fusebox(m, 4.3, 1.57, 0x4a4c48)) m.m('paint', 0x4a4c48).on(4.3, 1.3, 0.4, 0.55, 0.18); m.use('iron').cyl(4.3, 1.85, 0.06, 0.02, 5, { open: true, fixed: 5 }); m.use('hBrick').box(4.4, h, -1.2, 1.2, 1.0, 0.3); }
  // a raised parapet over the middle
  if (mine(0)) { m.use('hBrick').ext([[-2.2, h + 0.5], [CUT, h + 0.5], [CUT, h + 1.3], [-1.2, h + 1.3], [-1.2, h + 0.9], [-2.2, h + 0.9]], 0.3, -0.3); }
  else if (side > 0) m.use('hBrick').ext([[CUT, h + 0.5], [2.2, h + 0.5], [2.2, h + 0.9], [1.2, h + 0.9], [1.2, h + 1.3], [CUT, h + 1.3]], 0.3, -0.3);
  if (!side) m.use('hBrick').ext([[CUT, h + 0.5], [2.2, h + 0.5], [2.2, h + 0.9], [1.2, h + 0.9], [1.2, h + 1.3], [CUT, h + 1.3]], 0.3, -0.3);
  if (mine(3.5)) { m.use('hBrick').box(3.5, h, -5, 0.9, 2.2, 1.4); m.use('hDark').box(3.5, h + 2.2, -5, 1.1, 0.15, 1.6); m.m('matte', 0x7a4a34); for (const z of [-5.35, -4.65]) m.cyl(3.5, h + 2.35, z, 0.14, 0.5, { top: 0.11, n: 8 }); }
  if (mine(-3.1)) { bicycle(m, -3.0, 0, 0.45); // milk bottles and a mat
    m.m('glaze', 0xd8d4c8); for (let i = 0; i < 2; i++) m.lathe(0.45 + i * 0.12 - 1.9, sill, 0.4, [[0.04, 0], [0.04, 0.16], [0.02, 0.22], [0.02, 0.25], [0, 0.25]], { fixed: 8 });
    m.m('matte', 0x4a3a28).box(door, sill, 0.3, 0.8, 0.02, 0.4, { bev: 0 });
  }
}
function bicycle(m, x, y, z) {
  if (m.bare) return;
  m.at(x, y, z, 0.08, () => {
    m.use('dark'); for (const s of [-0.52, 0.52]) m.hoop(s, 0.34, 0, 0.33, 0.018, { m: 4, n: 20 });
    m.m('paint', 0x3a1c18);
    const a = [-0.52, 0.34, 0], b = [0.52, 0.34, 0], c = [-0.05, 0.3, 0], s = [-0.2, 0.82, 0], f = [0.36, 0.84, 0];
    for (const [p, q] of [[a, c], [a, s], [c, s], [s, f], [c, f], [f, b], [f, [0.33, 1.0, 0]]]) m.rod(p, q, 0.016, { fixed: 5 });
    m.rod([0.33, 1.0, -0.25], [0.33, 1.0, 0.25], 0.012); m.use('dark').box(-0.22, 0.84, 0, 0.24, 0.05, 0.14, { bev: 0 });
  }, -0.12);
}
// The cottage's door leaf, hinged at its left edge.
function cottageLeaf(m) { A.door(m, 0.575, 0, 1.15, 2.2, { depth: 0, mat: 'timber', tint: 0x2c3a30, hero: true }); }

// ---------------------------------------------------------------- the mansion
const G0 = HOUSE.rich.sill, F1 = 5.6, F2 = 10.4, F3 = 14.6, BAY = 2.5, BAYZ = 0.2;
const COLS = [-7.0, -4.2, 4.2, 7.0];
const o_glow = P => P.glow || 'glow';
const lift0 = u => 4 * seg(u, 0.3, 0.6);

// One storey of the front. i: 0 ground, 1 first, 2 second. Drawn from y = 0 at the storey's foot.
function storey(m, P, i, lit) {
  const { w, d } = HOUSE.rich, hw = w / 2, hgt = [F1, F2 - F1, F3 - F2][i];
  const wy = [G0 + 0.55, 0.75, 0.7][i], wh = [3.2, 3.0, 2.5][i], ww = 1.45;
  const holes = COLS.map(x => [x, ww, wy, wy + wh]);
  const dw = 2.0, spring = G0 + 2.75;
  if (i === 0) holes.push([0, dw, G0, spring + dw / 2]);
  m.use(i ? 'hStone' : 'hTrim'); A.pierced(m, -hw, hw, i ? 0 : -0.3, hgt, holes, 0.3);
  if (i === 0) {
    A.spandrel(m, 0, spring, dw, spring + dw / 2, 0.3);
    A.rusticate(m, -hw, hw, G0, hgt - 0.5, holes.map(([x, q, a, b]) => [x, q + 0.1, a - 0.1, b + 0.1]), 0.5, { len: 1.4, gap: 0.015, bev: 0.018 });
    m.use('hDark'); for (const s of [-1, 1]) m.on(s * (hw + 1.6) / 2, -0.3, hw - 1.6, G0 + 0.3, 0.12);
    for (const s of [-1, 1]) m.mould(SEC.sill(1.4), s < 0 ? -hw : 1.6, s < 0 ? -1.6 : hw, G0 - 0.1, 0.1);
  } else {
    m.use('hStone');
    for (const s of [-1, 1]) { A.quoins(m, s * hw, 0.3, hgt - 0.4, s, { c: 0.5 }); A.pilaster(m, s * 5.6, 0.3, 0.55, hgt - 0.75, 0.1); }
  }
  m.use('hDark').box(0, i ? 0 : -0.3, -d / 2 - 0.2, w, hgt + (i ? 0 : 0.3), d - 0.4, { skip: 'f', bev: 0 });
  // side windows, plainer
  for (const s of [-1, 1]) m.at(s * hw, 0, -d / 2, s * H, () => {
    for (const x of [-3.5, 0, 3.5]) { const [mat, uv] = P(x === 0 && i === 1 ? lit[1] : 'dark'); m.use(mat).grey(0.5).card(x, wy + wh / 2, 0.02, ww, wh, uv); m.use('hStone').on(x, wy - 0.15, ww + 0.3, 0.15, 0.15).on(x, wy + wh, ww + 0.3, 0.2, 0.12); }
  });
  COLS.forEach((x, j) => {
    const v = lit[j];
    A.window_(m, x, wy, ww, wh, { depth: 0.26, tint: 0x2a2620, view: P(v), k: v === 'pale' ? (P.has ? 0.5 : 0.9) : [0.6, 0.55, 0.45][i] * (0.85 + ((j * 3 + i) % 4) * 0.07), cols: i ? 3 : 2, rows: i === 2 ? 4 : 6, fw: 0.08, sash: !i,
      trim: i ? 'hStone' : 'hTrim', head: ['key', j % 3 ? 'ped' : 'hood', 'hood'][i], sw: 0.16 });
    if (i === 1) { m.use('hStone'); m.on(x, wy - 0.75, ww + 0.2, 0.6, 0.08); m.on(x, wy - 0.62, ww - 0.2, 0.34, 0.12); }
    if (i === 0 && m.hi) { m.use('iron'); A.railing(m, [[x - ww / 2, wy, 0.05], [x + ww / 2, wy, 0.05]], 0.7, { gap: 0.12 }); }
  });
  m.use('hTrim');
  if (i < 2) { m.mould(SEC.band(1.6), -hw, hw, hgt - 0.4, 0, { ret: d }); A.dentils(m, -hw, hw, hgt - 0.56, 0.1); }
  else {
    m.mould(SEC.cornice(1.5), -hw, hw, hgt - 0.6, 0, { ret: d });
    if (m.hi) for (let x = -hw + 0.5; x < hw; x += 1.0) A.corbel(m, x, hgt - 1.0, 0.16, 0.5, 0.5);
  }
  if (i === 0) {
    // the doorway
    m.use('hTrim'); A.archRing(m, 0, spring, dw / 2, 0.32, 0.12, { n: 13 });
    for (const s of [-1, 1]) { m.on(s * (dw / 2 + 0.16), G0, 0.32, spring - G0, 0.1); m.on(s * (dw / 2 + 0.16), spring - 0.15, 0.42, 0.18, 0.16); }
    m.glow(0xe8f0e0, 2.2, o_glow(P)).shape(A.archPts(0, spring, dw, spring, 0, 16), -0.3);
    m.m('paint', 0x1c1a16).box(0, spring - 0.06, -0.28, dw, 0.12, 0.1);
    for (let j = 1; j < 6; j++) { const a = j / 6 * PI; m.beam([0, spring, -0.27], [Math.cos(a) * dw / 2, spring + Math.sin(a) * dw / 2, -0.27], 0.035, 0.04, { bev: 0 }); }
  }
}
function mansionLeaf(m, s) { A.door(m, -s * 0.5, 0, 1.0, 2.7, { depth: 0, mat: 'paint', tint: 0x1e1a16, left: s > 0, hero: true }); m.use('dark').box(-s * 0.5, 0, -0.07, 1, 2.7, 0.02, { bev: 0 }); }

// Steps, landing and the columns that carry the bay.
function porch(m) {
  const { sill, land, run } = HOUSE.rich;
  m.use('hDark').box(0, -0.3, land / 2, 5.6, sill + 0.3, land);
  A.steps(m, 0, sill, land, 3.2, 4, run / 4);
  for (const s of [-1, 1]) {
    m.use('hDark').box(s * 2.2, -0.3, land + run / 2, 1.2, sill + 0.3, run);
    m.use('hTrim').box(s * 2.0, sill, land + run - 0.35, 0.6, 0.75, 0.6).box(s * 2.0, sill + 0.75, land + run - 0.35, 0.72, 0.1, 0.72);
    A.urn(m, s * 2.0, sill + 0.85, land + run - 0.35, 1.3, true);
  }
}
function columns(m) {
  const { sill } = HOUSE.rich, top = F1 - 0.75;
  for (const s of [-1, 1]) {
    const x = s * 1.95, z = 1.55;
    m.use('hTrim').box(x, sill, z, 0.75, 0.7, 0.75).box(x, sill + 0.7, z, 0.85, 0.1, 0.85);
    A.column(m, x, sill + 0.8, z, 0.24, top - sill - 0.8, { ionic: true, n: 18, hero: true });
    m.at(x, 0, 0, 0, () => A.pilaster(m, 0, sill, 0.5, top - sill, 0.14));
  }
}
// The curved bay over the door, two storeys tall, drawn from its underside.
function bay(m, P, lit) {
  const arc = PI * 1.15, a0 = -arc / 2, hgt = F3 - F1 - 0.6, n = m.n(28, 12);
  const band = (y, prof) => m.lathe(0, y, 0, prof, { a0, arc, fixed: n });
  m.use('hStone');
  // entablature and soffit
  band(-0.75, [[0, 0], [BAY + 0.1, 0], [BAY + 0.15, 0.05], [BAY + 0.15, 0.3], [BAY + 0.22, 0.36], [BAY + 0.22, 0.6], [BAY + 0.4, 0.72], [BAY + 0.42, 0.86], [BAY + 0.3, 0.95], [BAY, 0.95]]);
  const mid = F2 - F1;
  band(mid - 0.3, [[BAY, 0], [BAY + 0.12, 0.06], [BAY + 0.14, 0.3], [BAY + 0.26, 0.4], [BAY + 0.26, 0.55], [BAY, 0.62]]);
  band(hgt - 0.4, [[BAY, 0], [BAY + 0.1, 0.1], [BAY + 0.14, 0.25], [BAY + 0.45, 0.35], [BAY + 0.5, 0.6], [BAY + 0.55, 0.7], [0, 0.72]]);
  // facets, each with a tall window
  const F = 5, span = PI * 0.92, step = span / F, cw = 2 * BAY * Math.sin(step / 2), apo = BAY * Math.cos(step / 2);
  [[0.2, mid - 0.3, 0.6, 2.9], [mid + 0.3, hgt - 0.4, 0.45, 2.4]].forEach(([y0, y1, wy, wh], i) => {
    for (let j = 0; j < F; j++) m.round(-span / 2 + (j + 0.5) * step, apo, y0, () => {
      const ww = cw - 0.42;
      m.use('hStone'); A.pierced(m, -cw / 2 - 0.01, cw / 2 + 0.01, 0, y1 - y0, [[0, ww, wy, wy + wh]], 0.2);
      A.window_(m, 0, wy, ww, wh, { depth: 0.18, tint: 0x2a2620, view: P(lit[(j + i) % lit.length]), k: i ? 0.4 : 0.6, cols: 2, rows: 5, trim: 'hStone', sw: 0.08, head: i ? 'key' : 'hood' });
      m.use('hStone').on(cw / 2, 0.1, 0.24, y1 - y0 - 0.2, 0.1);
      m.on(0, wy - 0.5, ww - 0.1, 0.3, 0.05);
    });
    m.use('hStone'); for (const s of [-1, 1]) m.lathe(0, y0, 0, [[BAY, 0], [BAY, y1 - y0]], { a0: s < 0 ? a0 : span / 2, arc: (arc - span) / 2, fixed: 3 });
    m.use('dark').lathe(0, y0, 0, [[BAY - 0.4, 0], [BAY - 0.4, y1 - y0]], { a0, arc, fixed: 10 });
  });
}
// The drum above the bay with its balustrade and little dome.
function cupola(m, P) {
  const n = m.n(24, 12), R = BAY - 0.35;
  m.use('hStone').lathe(0, 0, 0, [[BAY + 0.3, 0], [BAY + 0.3, 0.15], [BAY + 0.2, 0.2]], { fixed: n });
  const k = m.lo ? 14 : 26;
  for (let i = 0; i <= k; i++) { const a = -PI * 0.55 + i / k * PI * 1.1; m.cyl(Math.sin(a) * (BAY + 0.22), 0.15, Math.cos(a) * (BAY + 0.22), 0.06, 0.6, { fixed: 6, open: true }); }
  m.lathe(0, 0.75, 0, [[BAY + 0.1, 0], [BAY + 0.36, 0], [BAY + 0.36, 0.14], [BAY + 0.1, 0.14], [BAY + 0.1, 0]], { fixed: n });
  m.cyl(0, 0, 0, R, 2.6, { fixed: n, open: true });
  for (let j = -2; j <= 2; j++) m.round(j * 0.62, R - 0.02, 0.9, () => { const [mat, uv] = P('sheer'); m.use(mat).grey(0.35).card(0, 0.65, 0.06, 0.8, 1.3, uv); m.use('hStone').on(0, -0.1, 1.0, 0.1, 0.14).on(0, 1.3, 1.0, 0.12, 0.14); for (const s of [-1, 1]) m.on(s * 0.45, 0, 0.1, 1.3, 0.12); });
  m.use('hStone').lathe(0, 2.5, 0, [[R, 0], [R + 0.25, 0.15], [R + 0.3, 0.35], [R, 0.4]], { fixed: n });
  m.m('gilt', 0x4e7a68).lathe(0, 2.9, 0, [[R, 0], [R * 0.95, 0.6], [R * 0.75, 1.2], [R * 0.4, 1.65], [0.2, 1.8], [0.12, 2.2], [0.2, 2.35], [0.05, 2.6], [0, 3.4]], { fixed: n });
}
function roof(m, P) {
  const { w, d } = HOUSE.rich, hw = w / 2;
  m.use('hStone');
  for (const s of [-1, 1]) { const a = s < 0 ? -hw + 0.2 : 3.2, b = s < 0 ? -3.2 : hw - 0.2; A.balustrade(m, a, b, 0.4, -0.1, 0.95, { posts: [a, (a + b) / 2, b] }); for (const x of [a, (a + b) / 2, b]) A.urn(m, x, 1.47, -0.1, 1.2); }
  // mansard
  const y0 = 0.3, y1 = 3.8, i0 = 0.7, i1 = 2.2, X0 = hw - i0, X1 = hw - i1, za = -i0, zb = -i1, zc = -d + i0, zd = -d + i1;
  m.use('hRoof');
  m.quad([-X0, y0, za], [X0, y0, za], [X1, y1, zb], [-X1, y1, zb]); m.quad([X0, y0, zc], [-X0, y0, zc], [-X1, y1, zd], [X1, y1, zd]);
  m.quad([X0, y0, za], [X0, y0, zc], [X1, y1, zd], [X1, y1, zb]); m.quad([-X0, y0, zc], [-X0, y0, za], [-X1, y1, zb], [-X1, y1, zd]);
  m.flat(0, y1, -d / 2, X1 * 2, zb - zd);
  m.use('iron'); if (m.hi) for (let x = -X1; x <= X1; x += 0.5) m.cyl(x, y1, zb, 0.03, 0.6, { top: 0, fixed: 4 });
  m.box(0, y1 + 0.25, zb, X1 * 2, 0.04, 0.04, { bev: 0 });
  for (const x of COLS) m.at(x, 0.9, -1.0, 0, () => {
    m.use('hStone').box(0, 0, -0.8, 1.7, 2.0, 1.6, { skip: 'bk' });
    const on = Math.abs(x) < 5, [mat, uv] = P(on ? 'drape' : 'dark'); if (on) m.glow(0xc89050, 0.4); else m.use('dark'); m.shape(A.archPts(0, 1.3, 1.0, 1.3, 0, 8), 0.02);
    m.use(mat).grey(0.55).card(0, 0.75, 0.03, 1.0, 1.1, uv);
    m.use('hStone'); A.archRing(m, 0, 1.3, 0.5, 0.16, 0.1, { n: 7 });
    m.ext([[-1.0, 2.0], [1.0, 2.0], [0, 2.6]], 1.6, -1.55);
  });
  m.use('hDark'); for (const s of [-1, 1]) { m.box(s * 6.5, 2, -8, 1.2, 3.6, 2.2); m.use('hStone').box(s * 6.5, 5.6, -8, 1.5, 0.3, 2.5); m.use('hDark'); }
}
// Machinery bared while the house rebuilds itself.
function works(m) {
  // rams and racks that drive the storeys up
  for (const x of [-9.8, -6, 6, 9.8]) {
    m.use('iron').cyl(x, -16, -2.5, 0.7, 20, { n: 12 }).cyl(x, 3.6, -2.5, 0.85, 0.5, { n: 12 });
    m.m('gilt', 0x8a8a88).cyl(x, 4, -2.5, 0.4, 12, { n: 10 });
    m.use('iron').box(x, 15.5, -2.5, 1.4, 0.6, 1.4, { bev: 0 });
    if (m.hi) for (let y = -14; y < 3; y += 1.5) m.cyl(x, y, -2.5, 0.78, 0.15, { n: 12 });
    m.glow(0xff9a48, 1.4, 'hSeam').cyl(x, 3.3, -2.5, 0.73, 0.12, { n: 12, open: true });
  }
  m.use('iron');
  for (const x of [-3, 0, 3]) { m.box(x, -16, -6, 0.6, 32, 0.6, { bev: 0 }); if (m.hi) for (let y = -10; y < 16; y += 0.5) m.box(x, y, -5.6, 0.5, 0.22, 0.25, { bev: 0 }); }
  for (let y = -12; y < 16; y += 4) { m.box(0, y, -6, 7, 0.35, 0.35, { bev: 0 }); m.beam([-3, y, -6], [3, y + 4, -6], 0.2, 0.2, { bev: 0 }); }
}

// ---------------------------------------------------------------- assembly
// f: the front's frame. P(name) -> [mat, uv] for panes. `grow` names the thing whose value carries the change.
export function house(S, f, P, o = {}) {
  houseMats(S);
  const th = S.thing('grow'), live = !!o.live, rich = th.v > 0.5;
  const root = S.group([f.x, f.y, f.z], null, f.yaw); if (!live) root.userData.dynamic = false;
  // panes of the mansion get a material of their own so that they can come on in turn
  const src = S.get(P('sheer')[0]), groups = [];
  const pane = g => {
    if (!live) return P;
    const name = 'hPane' + g;
    if (!groups[g]) {
      const deep = !!S.info(P('sheer')[0]).deep;
      const m = deep ? S.def(name, S.printed(src.map, { lit: src.emissiveIntensity, rough: 0.12, color: 0x181818, deep: 1 }), { lib: true, deep: true, noShadow: true })
        : S.def(name, S.own(new THREE.MeshStandardMaterial({ map: src.map, color: 0x404040, roughness: 0.3, emissive: 0xffffff, emissiveMap: src.map, emissiveIntensity: src.emissiveIntensity, vertexColors: true })));
      groups[g] = { m, k: src.emissiveIntensity };
    }
    const q = n => [name, P(n)[1]]; q.glow = 'hFan'; return q;
  };
  const LITS = [['pale', 'pale', 'pale', 'dark'], ['dark', 'drape2', 'dark', 'sheer'], ['dark', 'dark', 'drape', 'dark']];
  const still = (fn, at = [0, 0, 0]) => S.m.at(f.x, f.y, f.z, f.yaw, () => S.m.at(at[0], at[1], at[2], 0, () => fn(S.m)));
  const piece = (fn, at = [0, 0, 0]) => (live ? S.part(fn, { parent: root, at }) : (still(fn, at), null));
  const { poor } = HOUSE; if (live) S.lamp('hFan', 0xffffff, 1);

  // doors
  const door = S.thing('fdoor'), leaves = [];
  const leaf = (fn, at, dir, show) => { const g = S.part(fn, { parent: root, at }); leaves.push({ g, dir, show }); return g; };

  let parts = null;
  if (!rich || live) {
    if (live) parts = { L: piece(m => cottage(m, P, -1)), R: piece(m => cottage(m, P, 1)) };
    else piece(m => cottage(m, P, 0));
    leaf(cottageLeaf, [poor.door - 0.575, poor.sill, -0.16], 1, 0);
    const hall = piece(m => { const [mat, uv] = P('hall'); m.use(mat).tint(0xffc890, 0.45).card(poor.door, poor.sill + 1.2, -0.29, 1.2, 2.4, uv); });
    if (parts) parts.hall = hall;
  }
  if (rich || live) {
    const st = [0, F1, F2].map((y, i) => piece(m => storey(m, pane(i), i, LITS[i]), [0, y, 0]));
    const pr = piece(porch), co = piece(columns), by = piece(m => bay(m, pane(3), ['sheer', 'drape', 'sheer', 'dark', 'drape2']), [0, F1, BAYZ]);
    const rf = piece(m => roof(m, pane(2)), [0, F3, 0]), cu = piece(m => cupola(m, pane(3)), [0, F3 - 0.3, BAYZ]);
    for (const s of [-1, 1]) leaf(m => mansionLeaf(m, s), [s * 1.0, G0, -0.3], -s, 1);
    const hall = piece(m => { const [mat, uv] = P('hall'); m.use(mat).grey(0.7).card(0, G0 + 1.4, -0.39, 2.0, 2.8, uv); });
    if (live) {
      S.lamp('hSeam', 0xffffff, 1);
      const wk = piece(works);
      const gears = [-7.9, -1.6, 1.6, 7.9].map((x, i) => S.part(m => { m.m('gilt', 0x8a6c3c); A.gear(m, 0, 0, 0, i % 3 ? 1.7 : 1.5, 0.35, { teeth: 18 }); }, { parent: root, at: [x, 1.5, -4.8] }));
      Object.assign(parts, { st, pr, co, by, rf, cu, hall2: hall, wk, gears });
    }
  }

  // light
  const W = (u, h, out) => f.p(u, h, out), fwd = (a, b, c) => { const p = f.p(0, 0, 0), q = f.p(a, b, c); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; };
  const poorL = [], richL = [];
  if (!rich || live) {
    poorL.push(S.through(W(2.6, 2.15, 0.05), fwd(0.15, -0.45, 1), { size: [1.2, 1.7], color: 0xffc070, intensity: 160, beam: 0.35, len: 6, slats: 2 }));
    poorL.push(S.light(...W(poor.door, 3.2, 1.0), { color: 0xffc080, intensity: 10, range: 7 }));
  }
  if (rich || live) {
    richL.push(S.light(...W(0, F1 - 2.0, 1.6), { target: W(0, 0, 2.6), angle: 1.1, penumbra: 0.7, color: 0xffd8a0, intensity: 16, range: 9, priority: 2, haze: 0.3 }));
    for (const s of [-1, 1]) richL.push(S.through(W(s * 4.2, G0 + 2.1, 0.05), fwd(s * 0.1, -0.4, 1), { size: [1.45, 3.2], color: 0xf0e8c8, intensity: s < 0 ? 60 : 110, beam: 0.12, len: 6, slats: 3, cast: false, shadow: s > 0, haze: 0.2 }));
    // a little light grazing the front from one side
    richL.push(S.light(...W(-16, 9, 7), { target: W(0, 6, 0), angle: 0.6, penumbra: 0.8, color: 0xa8b8b0, intensity: 160, range: 34, haze: 0, cast: false, min: 1 }));
    // the lantern under the bay
    const lan = piece(m => { m.use('iron').rod([0, F1 - 0.75, 1.3], [0, F1 - 1.1, 1.3], 0.015); A.lantern(m, 0, F1 - 1.75, 1.3, 0.7, { color: 0xffd8a0, k: 2 }); });
    if (parts) parts.lan = lan;
  }

  const apply = u => {
    const isRich = u > 0.5;
    for (const l of leaves) l.g.visible = !!l.show === isRich && (!live || u <= 0.02 || u >= 0.98);
    if (!parts) return;
    const { L, R: Rt, hall, st, pr, co, by, rf, cu, hall2, wk, gears, lan } = parts;
    const shake = (a, b) => (u > a && u < b ? Math.sin(u * 900) * 0.03 * S.shakeK : 0);
    // the cottage shudders, splits and is drawn under
    const split = ratchet(lin(u, 0.08, 0.3), 3), sink = inOut(lin(u, 0.2, 0.42));
    for (const [g, s] of [[L, -1], [Rt, 1]]) { g.visible = u < 0.43; g.position.set(s * split * 3.2 + shake(0, 0.4), -sink * 11, -split * 1.5); g.rotation.z = -s * split * 0.06; g.rotation.y = s * sink * 0.5; }
    hall.visible = u < 0.08;
    // works
    const wv = seg(u, 0.1, 0.25) * (1 - seg(u, 0.55, 0.7)); wk.visible = wv > 0.01; wk.position.y = -17 + wv * 13 + lift0(u);
    gears.forEach((g, i) => { g.visible = wv > 0.01; g.position.y = -3 + wv * (5 + (i % 3 ? 3 : 1)); g.rotation.z = u * 14 * (i % 2 ? 1 : -1); });
    // storeys telescope up out of the ground, the top one first
    const rise = [ratchet(lin(u, 0.42, 0.62), 3), ratchet(lin(u, 0.34, 0.56), 3), ratchet(lin(u, 0.28, 0.5), 3)];
    const lift = rise[0] * F1 + rise[1] * (F2 - F1) + rise[2] * (F3 - F2), total = F3;
    const wide = 0.7 + 0.3 * outCubic(lin(u, 0.3, 0.6));
    [0, F1, F2].forEach((y, i) => { const g = st[i]; g.visible = u > 0.26; g.position.y = y - total + lift - (u < 0.62 ? 0.2 * (1 - lift / total) : 0); g.scale.set(wide, 1, 1); g.position.x = shake(0.28, 0.62); });
    const top = lift - total;
    rf.visible = u > 0.3; rf.position.y = F3 + top; const rk = outBack(lin(u, 0.5, 0.7)); rf.scale.set(wide, Math.max(0.01, rk), 1);
    // the porch slides out, the columns rise, the bay screws itself into place
    const pk = outCubic(lin(u, 0.55, 0.7)); pr.visible = pk > 0; pr.position.set(0, -1.2 * (1 - pk), -3 * (1 - pk));
    const ck = ratchet(lin(u, 0.62, 0.78), 2); co.visible = ck > 0; co.position.y = -5 * (1 - ck);
    const bk = inOut(lin(u, 0.6, 0.82)); by.visible = bk > 0; by.position.set(0, F1 + (1 - bk) * 6, BAYZ - 4 * (1 - bk)); by.rotation.y = (1 - bk) * PI * 1.5; by.scale.setScalar(0.6 + 0.4 * bk);
    const qk = outBack(lin(u, 0.76, 0.92)); cu.visible = qk > 0; cu.position.y = F3 - 0.3 - 5 * (1 - qk); cu.rotation.y = (1 - qk) * -TAU * 0.5;
    hall2.visible = lan.visible = u > 0.85;
    [0.8, 0.85, 0.9, 0.88].forEach((a, i) => { const g = groups[i]; if (g) g.m.emissiveIntensity = g.k * seg(u, a, a + 0.08); });
    S.get('hFan').dim(seg(u, 0.8, 0.9));
    for (const l of poorL) l.k(1 - seg(u, 0.02, 0.12));
    for (const l of richL) l.k(seg(u, 0.82, 0.98));
    heat.k(seg(u, 0.08, 0.25) * (1 - seg(u, 0.6, 0.8))); sky.k(1 - seg(u, 0.85, 1));
  };
  const heat = live ? S.light(...W(0, 2, 4), { color: 0xffa860, intensity: 110, range: 30, dynamic: true, cast: false, priority: 3 }) : null;
  // cool light from above while it grows, so that its shape reads
  const sky = live ? S.light(...W(14, 22, 16), { target: W(0, 6, 0), angle: 0.5, penumbra: 0.7, color: 0xa8c0c8, intensity: 900, range: 50, dynamic: true, cast: false, haze: 0, priority: 3 }) : null;
  S.bind('grow', v => apply(v));
  if (door) S.on(() => { for (const l of leaves) l.g.rotation.y = l.dir * door.v * 1.5; });
  if (live) {
    const r = rng(4);
    for (const [a, kind, s] of [[0.05, 'grit', 3], [0.12, 'dust', 3], [0.25, 'riseDust', 2.5], [0.4, 'grit', 3], [0.6, 'dust', 2]])
      S.cross('grow', a, () => { for (const x of [-7, 7]) S.burst(kind, W(x + r.range(-2, 2), kind === 'grit' || kind === 'crumble' ? 7 : 0.3, 1.5), { scale: s }); });
  }
  return root;
}
