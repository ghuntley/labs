// The old stone cellblock near Intramuros, and the interview and visiting rooms.
import { M, F, P, G, PI, H, cloth, lathe, ring, tube, cable, soft, curtain, frame, spandrel, iron, black, fine, seg } from './kit.js';
import { walls } from './fitout.js';
import { niche, archHead } from './arch.js';
import { put, on, piece, some } from './set.js';
import { pic, lay } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';
import { batten } from './works.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const F0 = { force: true }, loose = { force: true, solid: false };
const sign = (b, n, w, x, y, z, ry = 0, o = {}) => A.screenbox(b, n, w, 0, x, y, z, ry, { mode: 'lit', k: 1, d: 0.04, ...o });
const bars = () => F('plating', { alb: 0.07, desat: 0.5, grime: 0.1, macro: 0.2, age: 0.8 });
const glass = () => P(0x1c2428, 0.06, 0.9);

function steelDoor(b, x, m) {
  b.box(m, 1.1, 2.2, 0.08, x, 0, 0.06); both(s => b.box(m, 0.1, 2.3, 0.14, x + s * 0.6, 0, 0.07, { k: 0.8 })); b.box(m, 1.3, 0.1, 0.14, x, 2.2, 0.07, { k: 0.8 });
  b.box(glass(), 0.3, 0.4, 0.02, x, 1.45, 0.105, nb); for (let i = -1; i <= 1; i++) b.box(iron(), 0.015, 0.4, 0.03, x + i * 0.08, 1.45, 0.11, nb);
  b.box(M.steel, 0.16, 0.04, 0.08, x - 0.4, 1.05, 0.14, nb); b.box(m, 0.9, 0.25, 0.01, x, 0.05, 0.105, { k: 0.7, bevel: 0 });
}
// Grille of round bars along x.
function grille(b, m, w, h, x, y, z, step = 0.14, gap = null) {
  const n = Math.round(w / (fine() ? step : step * 1.6));
  for (let i = 0; i <= n; i++) { const px = x - w / 2 + i * w / n; if (gap && Math.abs(px - x - gap[0]) < gap[1] / 2) { b.cyl(m, 0.018, h - 2.2, px, y + 2.2, z, { n: 5, open: true }); continue; } b.cyl(m, 0.018, h, px, y, z, { n: fine() > 1 ? 6 : 4, open: true }); }
  for (const v of [0.08, 1.1, 2.2, h - 0.06]) if (v < h) {
    if (gap && v < 2.2) { const a = -w / 2, c = gap[0] - gap[1] / 2, d = gap[0] + gap[1] / 2; b.box(m, c - a, 0.06, 0.05, x + (a + c) / 2, y + v, z, nb); b.box(m, w / 2 - d, 0.06, 0.05, x + (d + w / 2) / 2, y + v, z, nb); }
    else b.box(m, w, 0.06, 0.05, x, y + v, z, nb);
  }
  if (gap) both(s => b.box(m, 0.06, 2.2, 0.07, x + gap[0] + s * gap[1] / 2, y, z, nb));
}
function toilet(b) {
  const m = P(0x9a9c98, 0.35, 0.8);
  lathe(b, m, [[0.13, 0], [0.12, 0.2], [0.2, 0.38], [0.2, 0.42], [0.16, 0.42], [0.08, 0.3], [0, 0.3]], 0, 0, 0.3, { n: seg(14, 8) });
  b.box(m, 0.45, 1.0, 0.18, 0, 0, 0.09); b.box(m, 0.45, 0.12, 0.4, 0, 0.85, 0.3); b.box(black(), 0.3, 0.01, 0.25, 0, 0.965, 0.32, nb);
  tube(b, m, [[0, 1.0, 0.12], [0, 1.12, 0.14], [0, 1.1, 0.25]], 0.015, { n: 5 });
}

export function jail(S) {
  const k = S.v.kind;
  if (k === 'room' || k === 'visit') return interview(S, k === 'visit');
  const b = S.b, r = S.rr, h = S.ceil, m = bars(), stone = S.shellOf.wall, dark = F('ashlar', { alb: 0.13, desat: 0.6, grime: 0.2, macro: 0.2, age: 0.9 });
  const late = S.place === 'late';
  // transverse arches over the corridor
  for (let z = -10; z <= 10; z += 4) {
    if (Math.abs(z) < 10) { spandrel(b, dark, 7.4, 1.0, 1.25, 0.5, -2.3, h - 1.25, z); b.box(dark, 0.5, h - 1.25, 0.6, -5.8, 0, z); b.box(dark, 0.6, 0.2, 0.7, -5.78, h - 1.35, z); b.box(dark, 0.6, 0.4, 0.7, -5.78, 0, z); }
    b.box(dark, 0.5, h, 0.5, 2.5, 0, z);
  }
  for (let i = 0; i < 5; i++) {
    const z = -8 + i * 4, open = i === 2;
    b.box(stone, 3.5, h, 0.3, 4.3, 0, z - 2);
    b.at(2.5, 0, z, -H, () => {
      grille(b, m, 3.5, 2.9, 0, 0, 0, 0.14, open ? [0, 1.1] : null);
      if (open) b.at(-0.55, 0, 0, -1.9, () => grille(b, m, 1.1, 2.15, 0.55, 0, 0));
      b.box(m, 0.14, 0.24, 0.1, 0.62, 1.0, 0, nb); b.box(m, 3.6, 0.1, 0.14, 0, 2.3, 0.06, nb);
      b.box(P(0xb8b0a0, 0.6), 0.4, 0.2, 0.03, 0, 3.02, 0.27, nb); pic(b, 'tally', 0.18, 0.18, 0, 3.03, 0.29);
      // upper tier
      grille(b, m, 3.5, h - 3.3, 0, 3.3, -1.0, 0.2);
    });
    // inside the cell
    b.at(5.98, 0, z + 1.3, -H, () => toilet(b));
    A.pinned(b, 'tally', 5.99, 1.7, z - 0.6 + r(), -H, 0.6, { k: 0.7 });
    if (i % 2) for (let j = 0; j < 3; j++) A.pinned(b, r.pick(['news', 'letter', 'doc']), 4 + j * 0.4, 1.6 + r.range(-0.2, 0.2), z - 1.84, 0, 0.25, { tilt: r.range(-0.1, 0.1), k: 0.8 });
    if (fine()) { cable(b, [2.8, 2.4, z - 1.8], [5.8, 2.4, z + 0.5], 0.2, 0.006); for (let j = 0; j < 3; j++) b.at(3.6 + j * 0.7, 0, z - 1.2 + j * 0.55, -0.65, () => curtain(b, cloth(r.pick([0xb0a898, 0x8a6a50, 0x607080, 0xa08040]), 0.18), 0.45, 0.6, 0, 1.68, 0, { amp: 0.02, folds: 3, two: true })); }
    on(S, 'r_bucket', 3.2, 0, z + 1.4, i, 0.8);
    if (i === 1 || i === 3) { b.box(Mc.timber(), 0.6, 0.04, 0.6, 3.3, 0.6, z + 0.6); b.box(Mc.timber(), 0.08, 0.6, 0.08, 3.3, 0, z + 0.6, nb); b.at(3.3, 0.645, z + 0.6, 0.3, () => A.cards(b, r, 6)); }
    Mc.bulbCage(b, 4.2, 2.98, z, 0xffd8a0, 1);
  }
  // catwalk
  b.box(dark, 4.8, 0.3, 20, 3.75, 3.0, 0); b.box(Mc.plating(), 1.1, 0.03, 20, 1.95, 3.3, 0, nb);
  for (let z = -9.5; z <= 9.5; z += 1) b.box(m, 0.04, 1.0, 0.04, 1.42, 3.3, z, nb);
  for (const y of [3.8, 4.3]) b.rod(m, [1.42, y, -10], [1.42, y, 10], 0.025, { n: 6 });
  for (let z = -8; z <= 8; z += 2) b.rod(m, [2.5, 2.4, z], [1.5, 3.0, z], 0.04, { n: 4 });
  // stair to the catwalk at the far end
  for (let i = 0; i < 14; i++) b.box(Mc.plating(), 1.0, 0.05, 0.28, 0.9, 3.1 - i * 0.22, -9.6 + i * 0.26, nb);
  for (const x of [0.4, 1.4]) { b.rod(m, [x, 3.2, -9.8], [x, 0, -6.0], 0.05, { n: 4 }); b.rod(m, [x, 4.2, -9.8], [x, 1.0, -6.0], 0.025); for (let i = 0; i < 4; i++) b.rod(m, [x, 3.2 - i * 1.0, -9.8 + i * 1.19], [x, 4.2 - i * 1.0, -9.8 + i * 1.19], 0.02); }
  S.solid(0.9, -8, 1.1, 4);
  // gates
  for (const e of [-1, 1]) b.at(-2.6, 0, e * 9.98, e < 0 ? 0 : PI, () => {
    niche(b, P(0x060606, 1), dark, 0, 0, 2.6, 3.6, 'round', { t: 0.45 });
    grille(b, m, 2.6, 2.4, 0, 0, 0.15); for (let i = -5; i <= 5; i++) { const x = i * 0.22, top = 2.3 + Math.sqrt(1.69 - x * x); b.cyl(m, 0.018, top - 2.4, x, 2.4, 0.15, { n: 4, open: true }); }
    b.box(G(0xffc080, 0.12), 0.8, 1.6, 0.02, 0.3, 0.2, 0.06, nb);
    if (e < 0) sign(b, 'g_exit', 0.7, 0, 4.35, 0.15, 0, { mode: 'glow', k: 0.6 });
    for (const s of [-1, 1]) { b.rod(m, [s * 2.2, 3, 0], [s * 2.2, 3, 0.4], 0.02); Mc.bulbCage(b, s * 2.2, 3, 0.4, 0xffc080, 1.4); }
  });
  walls(S, (b, W) => {
    for (const o of W.holes) { archHead(b, stone, o, 'round', dark); b.box(dark, o.w + 0.5, 0.15, 0.2, o.x, o.y - 0.15, 0.1); }
    Mc.pipe(b, Mc.plating(), [-10, 3.0, 0.5], [10, 3.0, 0.5], 0.06, 4);
    A.pinned(b, 'tally', -3.2, 1.5, 0, 0, 0.5, { k: 0.7 }); A.pinned(b, 'tally', 6.8, 1.3, 0, 0, 0.7, { k: 0.7 });
    const n = late ? 16 : 6; for (let i = 0; i < n; i++) A.pinned(b, r.pick(['printout', 'doc', 'letter', 'cipher']), -2.8 + (i % 6) * 0.3 + r.range(-0.05, 0.05), 1.3 + ((i / 6) | 0) * 0.38 + r.range(-0.05, 0.05), 0, 0, 0.22, { off: 0.015 + i * 0.001, tilt: r.range(-0.1, 0.1) });
  }, 'w');
  // the chained, bottom-heavy cabinet Randy works at
  piece(S, -5.5, -3, H, [1.5, 0.9, 0.7], b => {
    const c = Fu.enamel(0x5a6458, 0.12);
    b.box(c, 1.5, 0.5, 0.7, 0, 0, 0); b.box(c, 1.2, 0.36, 0.55, 0, 0.5, -0.05, { k: 1.1 }); b.box(Mc.timber(), 1.5, 0.05, 0.75, 0, 0.86, 0);
    both(s => { b.box(c, 0.6, 0.36, 0.02, s * 0.36, 0.07, 0.355, { k: 1.2 }); Fu.pull(b, s * 0.36, 0.3, 0.37, 0.12, iron()); });
    pic(b, 'vent', 0.5, 0.25, 0, 0.55, 0.23, { sub: [0, 0.25, 1, 0.75], k: 0.7 });
    if (fine()) for (let i = 0; i < 12; i++) ring(b, iron(), 0.03, 0.008, 0.78 + Math.sin(i * 0.3) * 0.03, 0.7 - i * 0.055, 0.2 - i * 0.05, { n: 8, m: 3, ry: i % 2 ? H : 0 });
    cable(b, [-0.2, 0.92, -0.2], [-0.6, 0.4, -0.48], 0.1, 0.008); b.box(P(0xb0a898, 0.6), 0.1, 0.14, 0.03, -0.6, 0.33, -0.49, nb);
    b.raw('laptop', -0.15, 0.91, 0.05, 0, 0.65); b.at(0.45, 0.912, 0.1, 0.2, () => A.cards(b, r, 6));
    if (late) for (let i = 0; i < 5; i++) b.cyl(i ? M.steel : P(0xc8a040, 0.25, 1), 0.06, 0.004, 0.5 + i * 0.03, 0.912 + i * 0.005, -0.22, { n: 14 });
  }, F0);
  put(S, 'r_mstool', -4.7, -3, 0, 0.75, { force: true });
  // guard's post and odds and ends
  piece(S, -5.4, 7.6, H, [1.6, 0.8, 0.8], b => { Mc.trestle(b, 1.6, 0.8, 0.79, Mc.timber()); b.at(-0.3, 0.79, 0, 0.2, () => A.openbook(b, r)); b.at(0.4, 0.79, -0.1, -0.3, () => Fu.phone(S, b)); Fu.mug(b, 0.1, 0.79, 0.2); }, F0);
  b.at(-5.99, 0, 7.6, H, () => { pic(b, 'keyrack', 1.0, 0.5, 0, 1.4, 0.03); frame(b, M.walnut, 1.0, 0.5, 0.05, 0.05, 0, 1.65, 0); A.wallclock(b, 0, 2.5, 0.01, 0, 0.22); });
  b.raw('bench', -5.5, 0, -7.5, H, 1.3); S.solid(-5.5, -7.5, 0.6, 1.5, 0, true);
  put(S, 'r_bucket', -5.5, 0.4, 0, 1, loose); for (const z of [-4, 4]) on(S, 'r_cagelamp', 2.2, 2.3, z, -H, 1.3); on(S, 'r_ext', -5.8, 0.8, 5.2, H, 1.1);
  // drain
  for (let z = -9; z < 10; z += 1) lay(b, 'perf', 0.3, 1, 1.9, 0.006, z + 0.5, { sub: [0.3, 0, 0.6, 1], k: 0.4 });
  for (let i = 0; i < some(late ? 14 : 5); i++) b.at(r.range(-5, -3), 0.006 + i * 0.0005, r.range(-4.5, 3.5), r() * 6, () => lay(b, r.pick(['printout', 'doc']), 0.21, 0.29, 0, 0, 0, { k: 0.8 }));
  S.lamp(3.6, 2.4, 0, 0xffc890, 5, 6); S.lamp(3.6, 2.4, -8, 0xffc890, 4, 6);
}

function interview(S, visit) {
  const b = S.b, r = S.rr, h = S.ceil, m = Fu.enamel(0x6a7a70, 0.14), c = Fu.enamel(0x8a8e88, 0.2);
  walls(S, (b, W) => {
    b.rod(c, [-W.len / 2, 2.9, 0.04], [W.len / 2, 2.9, 0.04], 0.02);
    if (W.k === 's') { steelDoor(b, -3.5, m); sign(b, 'g_exit', 0.6, -3.5, 2.6, 0.06, 0, { mode: 'glow', k: 0.6 }); b.rod(c, [-2.5, 1.4, 0.04], [-2.5, 2.9, 0.04], 0.02); b.box(c, 0.12, 0.16, 0.06, -2.5, 1.3, 0.03, nb); }
    if (W.k === 'w') { A.wallclock(b, -2, 2.4, 0.01, 0, 0.22); pic(b, 'vent', 0.7, 0.45, 1.5, 2.3, 0.02); }
    if (W.k === 'e') { pic(b, 'vent', 0.7, 0.45, -2.5, 2.3, 0.02); }
  });
  on(S, 'r_cam', 4.6, 2.75, 4.1, PI + 0.7, 1.3);
  for (const [x, z] of [[0, 0], [-3, 2]]) batten(b, x, h - 0.08, z, h);
  if (visit) {
    b.box(F('block', { color: 0x80908a, alb: 0.18, grime: 0.1, age: 0.6 }), 10, 0.9, 0.8, 0, 0, -2);
    b.box(M.steel, 10, 0.05, 0.95, 0, 0.9, -1.95);
    b.box(S.shellOf.wall, 10, h - 2.2, 0.3, 0, 2.2, -2.2);
    for (let x = -4; x <= 4; x += 2) { b.box(c, 0.06, 1.25, 0.8, x, 0.95, -2); b.box(m, 0.14, 1.25, 0.2, x, 0.95, -2.25, nb); }
    for (let x = -3; x <= 3; x += 2) {
      // mesh over a dim view of the far side
      b.box(P(0x2a302c, 0.9), 1.9, 1.25, 0.02, x, 0.95, -2.4, nb);
      b.box(G(0xc8d8c8, 0.25), 1.2, 0.08, 0.02, x, 1.95, -2.38, nb);
      b.box(P(0x141816, 0.9), 0.5, 0.6, 0.02, x + r.range(-0.4, 0.4), 0.95, -2.38, nb);
      if (fine()) for (let i = -9; i <= 9; i++) b.box(iron(), 0.008, 1.25, 0.008, x + i * 0.1, 0.95, -2.3, nb);
      for (let j = 1; j < 12; j += fine() ? 1 : 3) b.box(iron(), 1.9, 0.008, 0.008, x, 0.95 + j * 0.105, -2.3, nb);
      b.box(m, 1.9, 0.08, 0.16, x, 0.95, -2.25, nb); b.box(m, 1.9, 0.08, 0.16, x, 2.12, -2.25, nb);
      b.box(black(), 0.08, 0.26, 0.1, x - 0.9, 1.3, -2.0, nb); soft(b, black(), 0.06, 0.22, 0.06, x - 0.84, 1.32, -2.0, { r: 0.02, n: 2 });
      cable(b, [x - 0.84, 1.32, -2.0], [x - 0.9, 1.3, -2.05], 0.3, 0.008);
    }
    sign(b, 'g_visit', 2.0, 0, 2.65, -2.0);
    b.raw('bench', -4.6, 0, 2, H, 1.2); S.solid(-4.6, 2, 0.6, 1.4, 0, true);
    A.pinned(b, 'cork', 4.99, 1.7, 1.2, -H, 1.3, { off: 0.02 });
    on(S, 'r_ext', 4.8, 0.7, 3, -H, 1);
  } else {
    // steel table bolted down
    piece(S, 0, -0.5, 0, [1.6, 0.8, 0.9], b => {
      b.box(M.steel, 1.6, 0.05, 0.9, 0, 0.75, 0); b.box(c, 0.3, 0.75, 0.3, 0, 0, 0); b.box(c, 0.7, 0.03, 0.6, 0, 0, 0, nb);
      ring(b, M.steel, 0.06, 0.012, 0.4, 0.8, 0.25, { arc: PI, n: 10, m: 4 });
      b.at(-0.2, 0.8, 0, 0.2, () => A.papers(b, r, true)); Fu.mug(b, 0.5, 0.8, -0.2); b.cyl(P(0x5a6068, 0.2, 0.3), 0.07, 0.025, -0.6, 0.8, 0.2, { n: 10 });
    }, F0);
    b.at(0, 0, -4.5, 0, () => { b.box(glass(), 4, 1.4, 0.04, 0, 1.0, 0.02, nb); frame(b, m, 4, 1.4, 0.1, 0.1, 0, 1.7, 0, { prof: [[0, 0.6], [0.2, 1], [1, 1], [1, 0]] }); b.box(m, 0.06, 1.4, 0.08, 0, 1.0, 0.04, nb); b.box(c, 0.3, 0.2, 0.06, 2.6, 1.5, 0.03); pic(b, 'perf', 0.2, 0.14, 2.6, 1.53, 0.065); });
    S.put('filecab', 4.5, -4.1); S.put('filecab', 3.95, -4.1);
    b.at(4.99, 0, -1, -H, () => A.board(b, 'cork', { legs: false, w: 1.5, h: 1.0, cy: 1.8 }));
    b.at(-4.99, 0, -2.5, H, () => { b.box(c, 0.2, 0.3, 0.1, 0, 1.3, 0.05); soft(b, black(), 0.06, 0.22, 0.06, 0, 1.34, 0.13, { r: 0.02, n: 2 }); });
    b.raw('bench', -4.6, 0, 0.5, H, 1.2); S.solid(-4.6, 0.5, 0.6, 1.4, 0, true);
    for (let i = 0; i < 4; i++) A.pinned(b, i % 2 ? 'doc' : 'news', -3.8 + i * 0.35, 1.7 + (i % 2) * 0.1, -4.49, 0, 0.26);
    lay(b, 'perf', 0.3, 0.3, 2, 0.006, 1.5, { k: 0.6 });
  }
}
