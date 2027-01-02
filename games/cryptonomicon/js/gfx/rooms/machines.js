// Wartime machinery: codebreaking equipment, laboratory racks and submarine fittings.
// Each builder works in its own frame: origin on the floor, front toward +z.
import { M, F, P, G, PI, H, cloth, hide, lathe, ball, ring, cylz, tube, cable, soft, grid, frame, brass, iron, chrome, black, cream, fine, seg } from './kit.js';
import { pic, lay, sheet, disc } from './art.js';
import { enamel, scans, scan, cover, pull } from './furniture.js';
import * as A from './pictures.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const four = f => { for (const x of [-1, 1]) for (const z of [-1, 1]) f(x, z); };
export const timber = () => F('timber', { alb: 0.11, grime: 0.06, macro: 0.12, age: 0.6 });
export const cratewood = () => F('cratewood', { alb: 0.15, grime: 0.06, macro: 0.12, age: 0.6 });
export const plating = () => F('plating', { alb: 0.12, grime: 0.08, macro: 0.12, age: 0.6 });
export const chipped = () => F('chipped', { alb: 0.16, grime: 0.08, macro: 0.12, age: 0.7 });
export const grey = () => enamel(0x8a9088, 0.17), olive = () => enamel(0x6a7050, 0.12), navy = () => enamel(0x707c88, 0.15), coal = () => enamel(0x3a3c3e, 0.05);
export const copper = () => P(0x7a5a44, 0.45, 0.8), bakelite = () => P(0x1a1614, 0.3), manila = () => P(0xb8a078, 0.9), paper = () => P(0xc4bca8, 0.95);
const red = () => P(0x7a1e18, 0.45, 0.2);

// ---- small parts
export function dial(b, r, x, y, z, rim = brass()) {
  cylz(b, rim, r * 1.15, r * 0.5, x, y, z, { n: seg(18, 10) }); disc(b, 'gauge', r, x, y, z + r * 0.25 + 0.003);
}
export function wheel(b, r, x, y, z, mat = red(), spokes = 5) {
  ring(b, mat, r, r * 0.09, x, y, z, { n: seg(20, 10), m: fine() > 1 ? 6 : 4 });
  for (let i = 0; i < spokes; i++) { const a = i / spokes * PI * 2; b.rod(mat, [x, y, z - r * 0.1], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], r * 0.06, { n: 4 }); }
  cylz(b, iron(), r * 0.22, r * 0.5, x, y, z - r * 0.15, { n: 8 });
}
// Straight pipe from a to c with bolted flanges.
export function pipe(b, mat, a, c, r, every = 3) {
  b.rod(mat, a, c, r, { n: seg(12, 6) });
  if (!fine() || !every) return;
  const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L = Math.hypot(...d), n = Math.floor(L / every);
  for (let i = 1; i <= n; i++) {
    const t = (i - 0.5) / n, e = 0.025 / L, at = k => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
    b.rod(mat, at(t - e), at(t + e), r * 1.45, { n: 10, k: 0.8 });
  }
}
export function bulbCage(b, x, y, z, c = 0xffc080, s = 1) {
  b.cyl(iron(), 0.07 * s, 0.05 * s, x, y, z, { n: 10 });
  ball(b, G(c, 3), 0.06 * s, x, y - 0.07 * s, z, { n: 10, sy: 1.3 });
  if (fine()) { ring(b, iron(), 0.085 * s, 0.007 * s, x, y - 0.08 * s, z, { flat: true, n: 12, m: 3 }); for (const a of [0, H]) ring(b, iron(), 0.085 * s, 0.006 * s, x, y - 0.07 * s, z, { n: 12, m: 3, ry: a }); }
}
// Stack of punched cards in a tray.
export function cardtray(b, len = 0.5, x = 0, y = 0, z = 0, ry = 0) {
  b.at(x, y, z, ry, () => {
    b.box(grey(), len + 0.02, 0.012, 0.2, 0, 0, 0, nb); both(s => b.box(grey(), len + 0.02, 0.05, 0.008, 0, 0, s * 0.1, nb));
    b.box(manila(), len, 0.085, 0.187, 0, 0.01, 0, nb);
    if (fine() > 1) for (let i = 0; i < 5; i++) b.box(P(i % 2 ? 0x8a3a30 : 0x3a5a80, 0.9), 0.004, 0.1, 0.187, (i - 2) * len / 5.5, 0.01, 0, nb);
  });
}
export function cards(S, b) { cardtray(b, 0.5); if (fine()) { lay(b, 'pages', 0.187, 0.083, 0.05, 0.004, 0.18, { color: 0xf0d8a8 }); } }
export function stack(b, r, x, y, z, h = 0.15, ry = 0) {
  b.at(x, y, z, ry, () => {
    const n = fine() ? Math.max(1, Math.round(h / 0.05)) : 1;
    for (let i = 0; i < n; i++) b.box(i % 3 === 1 ? manila() : paper(), 0.22, h / n, 0.3, r.range(-0.01, 0.01), i * h / n, r.range(-0.01, 0.01), { ry: r.range(-0.08, 0.08), bevel: 0, k: r.range(0.85, 1) });
    lay(b, r.pick(['cipher', 'doc', 'folder']), 0.21, 0.29, 0, h + 0.003, 0);
  });
}
export function archive(b, r, x, y, z, ry = 0, w = 0.32, h = 0.26, d = 0.38) {
  b.at(x, y, z, ry, () => {
    const k = r.range(0.75, 1.05); b.box(P(0x8a7050, 0.95), w, h, d, 0, 0, 0, { k, bevel: 0 });
    if (fine()) { b.box(P(0x7a6044, 0.95), w + 0.01, 0.05, d + 0.01, 0, h - 0.045, 0, { k, bevel: 0 }); b.box(paper(), w * 0.45, h * 0.3, 0.004, 0, h * 0.3, d / 2 + 0.002, nb); }
  });
}
export function crate(b, w, h, d, x = 0, y = 0, z = 0, ry = 0, o = {}) {
  const m = o.mat || cratewood(), t = o.edge || timber(), k = o.k ?? 1;
  b.at(x, y, z, ry, () => {
    b.box(m, w - 0.04, h - 0.04, d - 0.04, 0, 0.02, 0, { k });
    if (fine()) {
      four((sx, sz) => b.box(t, 0.07, h, 0.07, sx * (w / 2 - 0.035), 0, sz * (d / 2 - 0.035), { bevel: 0, k }));
      for (const yy of [0, h - 0.07]) { both(s => b.box(t, w, 0.07, 0.05, 0, yy, s * (d / 2 - 0.026), { bevel: 0, k })); both(s => b.box(t, 0.05, 0.07, d, s * (w / 2 - 0.026), yy, 0, { bevel: 0, k })); }
      if (o.label !== false) pic(b, 'stencil', Math.min(w * 0.5, h * 0.5), Math.min(w * 0.5, h * 0.5), 0, h * 0.3, d / 2 - 0.016, { k: 0.8 * k });
    }
  });
}
export function headphones(b, x, y, z) {
  ring(b, iron(), 0.08, 0.006, x, y + 0.02, z, { flat: true, arc: PI, n: 10, m: 3 });
  both(s => b.cyl(bakelite(), 0.035, 0.025, x + s * 0.08, y, z, { n: 10 }));
}
// In and out trays.
export function trays(b, r, x, y, z, ry = 0) {
  b.at(x, y, z, ry, () => {
    for (let i = 0; i < 3; i++) { b.box(M.oak, 0.26, 0.012, 0.34, 0, i * 0.08, 0, nb); b.box(paper(), 0.21, 0.02 + i * 0.008, 0.29, 0, i * 0.08 + 0.012, 0, nb); }
    lay(b, r.pick(['cipher', 'doc']), 0.21, 0.29, 0, 0.212, 0);
    four((a, c) => b.box(M.oak, 0.015, 0.2, 0.015, a * 0.125, 0, c * 0.16, nb));
  });
}

// ---- desk machines
export function typewriter(S, b) {
  const m = bakelite();
  b.prism(m, [[-0.16, 0], [0.17, 0], [0.17, 0.05], [0.02, 0.12], [-0.02, 0.2], [-0.16, 0.2]], 0.36, 0, 0, 0, { ry: -H });
  if (fine()) {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) b.cyl(cream(), 0.011, 0.02, (i - 4.5) * 0.03 + (j % 2) * 0.01, 0.06 + j * 0.018, 0.15 - j * 0.035, { n: 6 });
    b.box(cream(), 0.14, 0.012, 0.02, 0, 0.055, 0.185, nb);
  } else b.box(cream(), 0.3, 0.01, 0.13, 0, 0.09, 0.1, { rx: 0.45, bevel: 0 });
  cylz(b, black(), 0.025, 0.44, 0, 0.22, -0.09, { ax: 'x', n: 10 }); both(s => cylz(b, chrome(), 0.03, 0.03, s * 0.235, 0.22, -0.09, { ax: 'x', n: 8 }));
  sheet(b, 'cipher', (u, v) => [(u - 0.5) * 0.21, 0.22 + v * 0.2, -0.1 - v * v * 0.08], 1, 3);
}
// Heavy cipher machine with a tape feed, of the Typex kind.
export function typex(b, x = 0, y = 0, z = 0, ry = 0) {
  b.at(x, y, z, ry, () => {
    const m = coal();
    b.prism(m, [[-0.25, 0], [0.25, 0], [0.25, 0.08], [0.08, 0.15], [0.04, 0.3], [-0.25, 0.3]], 0.46, 0, 0, 0, { ry: -H });
    b.push(0, 0.118, 0.165, 0, 0.39); lay(b, 'keys', 0.36, 0.14, 0, 0.004, 0, { k: 0.5 }); b.pop();
    for (let i = 0; i < 5; i++) cylz(b, i % 2 ? brass() : chrome(), 0.06, 0.03, (i - 2) * 0.05, 0.3, -0.08, { ax: 'x', n: 12 });
    both(s => { cylz(b, paper(), 0.07, 0.02, s * 0.26, 0.2, -0.12, { ax: 'x', n: 14 }); cylz(b, m, 0.08, 0.01, s * 0.275, 0.2, -0.12, { ax: 'x', n: 14 }); });
    });
}
// Floor-standing teleprinter.
export function teleprinter(b, r) {
  const m = olive();
  b.box(m, 0.56, 0.7, 0.56, 0, 0, 0, { k: 0.9 }); b.box(black(), 0.5, 0.06, 0.58, 0, 0, 0, nb);
  pic(b, 'vent', 0.3, 0.3, 0, 0.25, 0.284, { k: 0.7 });
  soft(b, m, 0.62, 0.36, 0.5, 0, 0.7, -0.06, { r: 0.06 });
  b.prism(m, [[0.15, 0.7], [0.4, 0.7], [0.4, 0.76], [0.15, 0.84]], 0.5, 0, 0, 0, { ry: -H });
  b.push(0, 0.805, 0.28, 0, 0.31); lay(b, 'keys', 0.36, 0.16, 0, 0.004, 0, { k: 0.45 }); b.pop();
  b.box(P(0x101418, 0.1, 0.5), 0.4, 0.14, 0.01, 0, 0.88, 0.192, nb);
  sheet(b, 'cipher', (u, v) => [(u - 0.5) * 0.24, 1.05 + Math.sin(v * 2.2) * 0.2 - v * v * 0.5, -0.05 - v * 0.35], 1, 6);
  if (fine()) { b.box(paper(), 0.24, 0.08, 0.3, 0, 0, -0.5, nb); cable(b, [0.2, 0.1, -0.28], [0.5, 0.02, -0.6], 0.02); }
}

// ---- floor machines
// Punched-card tabulator: cabinet, plugboard, counters, card feed and printer.
export function tabulator(S, b) {
  const m = S.v.kind === 'hypo' ? navy() : grey(), r = S.rr;
  b.box(coal(), 1.4, 0.08, 0.62, 0, 0, 0, nb);
  b.box(m, 1.5, 0.78, 0.7, 0, 0.08, 0);
  b.box(m, 1.54, 0.04, 0.76, 0, 0.86, 0.01, { k: 1.15 });
  b.box(coal(), 0.78, 0.56, 0.02, 0.25, 0.2, 0.352, nb); pic(b, 'm_tab', 0.72, 0.36, 0.25, 0.24, 0.366, { sub: [0.06, 0.3, 0.94, 0.95] });
  frame(b, chrome(), 0.76, 0.54, 0.02, 0.02, 0.25, 0.48, 0.355, { prof: [[0, 1], [1, 1], [1, 0]] });
  b.box(m, 0.46, 0.62, 0.02, -0.45, 0.16, 0.358, { k: 1.1 }); pic(b, 'vent', 0.3, 0.3, -0.45, 0.3, 0.372, { k: 0.8 }); pull(b, -0.28, 0.62, 0.37, 0.08, chrome());
  // counter bank
  b.box(m, 0.9, 0.42, 0.36, -0.25, 0.9, -0.14);
  b.box(coal(), 0.8, 0.26, 0.02, -0.25, 1.0, 0.042, nb); pic(b, 'm_tab', 0.76, 0.12, -0.25, 1.12, 0.056, { sub: [0.05, 0.1, 0.95, 0.24] });
  if (fine()) for (let i = 0; i < 10; i++) b.box(i % 4 ? cream() : G(0xffa040, 2), 0.03, 0.03, 0.02, -0.58 + i * 0.073, 1.04, 0.06, nb);
  // printer and paper
  b.box(m, 0.5, 0.2, 0.5, 0.48, 0.9, -0.05, { k: 0.9 });
  cylz(b, black(), 0.05, 0.42, 0.48, 1.14, -0.1, { ax: 'x', n: 12 });
  sheet(b, 'printout', (u, v) => [0.48 + (u - 0.5) * 0.36, 1.19 - Math.max(0, v - 0.4) * 0.5, -0.1 + Math.min(v, 0.4) * 0.75 + Math.max(0, v - 0.4) * 0.35], 1, 6);
  // card hopper
  b.box(chrome(), 0.24, 0.03, 0.14, -0.5, 0.9, 0.22, nb); b.box(manila(), 0.187, r.range(0.08, 0.2), 0.083, -0.5, 0.93, 0.22, nb);
  if (fine()) { four((a, c) => b.box(chrome(), 0.012, 0.26, 0.012, -0.5 + a * 0.1, 0.9, 0.22 + c * 0.05, nb)); cardtray(b, 0.36, -0.05, 0.9, 0.22); }
  if (fine()) cable(b, [0.6, 0.1, -0.35], [0.9, 0.02, -0.5], 0.03, 0.02);
}
// Card sorter with a row of pockets.
export function sorter(b, r, m = grey()) {
  four((a, c) => b.box(coal(), 0.05, 0.6, 0.05, a * 0.8, 0, c * 0.2, nb));
  b.box(m, 1.7, 0.4, 0.5, 0, 0.6, 0); b.box(coal(), 1.6, 0.04, 0.4, 0, 0.25, 0, nb);
  const n = fine() ? 12 : 6, w = 1.3 / n;
  for (let i = 0; i < n; i++) { const x = -0.8 + (i + 0.5) * w; b.box(black(), w - 0.02, 0.26, 0.01, x, 0.67, 0.252, nb); b.box(manila(), w - 0.04, r.range(0.02, 0.18), 0.02, x, 0.68, 0.256, nb); }
  b.box(m, 0.36, 0.2, 0.44, 0.66, 1.0, 0, { k: 1.1 }); b.box(manila(), 0.187, 0.14, 0.083, 0.66, 1.2, 0, nb);
  b.box(chrome(), 1.3, 0.03, 0.12, -0.15, 1.0, 0, nb);
}
// Rack of valves and indicator lamps.
export function valverack(b, r, w = 1.2, h = 2.1) {
  const m = coal();
  b.box(m, w, h, 0.08, 0, 0, -0.26); both(s => b.box(m, 0.06, h, 0.6, s * (w / 2 - 0.03), 0, 0)); b.box(m, w, 0.06, 0.6, 0, h - 0.06, 0); b.box(m, w, 0.15, 0.6, 0, 0, 0);
  const rows = 6, rh = (h - 0.25) / rows, per = fine() > 1 ? 10 : fine() ? 7 : 4;
  for (let j = 0; j < rows; j++) {
    const y = 0.15 + j * rh;
    if (j === 3) { pic(b, 'm_comp', w - 0.12, rh, 0, y, 0.3, { mode: 'led' }); b.box(m, w - 0.12, rh, 0.1, 0, y, 0.245, nb); continue; }
    b.box(grey(), w - 0.12, 0.07, 0.5, 0, y, 0.03, nb);
    for (let i = 0; i < per; i++) {
      const x = (i - (per - 1) / 2) * (w - 0.2) / per, z = 0.12 - (i % 2) * 0.12;
      b.cyl(G(r() < 0.8 ? 0xff8a30 : 0xffb060, 1.6), 0.018, 0.07, x, y + 0.1, z, { n: 6 });
      if (fine()) { b.cyl(bakelite(), 0.03, 0.035, x, y + 0.07, z, { n: 6 }); if (fine() > 1) b.cyl(P(0x6a6a68, 0.3, 0.8), 0.022, 0.02, x, y + 0.17, z, { n: 6 }); }
      if (fine() && i % 2) b.box(G(r() < 0.5 ? 0xff5020 : 0x60ff80, 1.5), 0.02, 0.02, 0.01, x, y + 0.025, 0.285, nb);
    }
  }
}
// Waterhouse's memory: a rank of organ-like pipes with a loudspeaker at each foot.
export function pipememory(b, r, w = 2.4) {
  const wood = M.oak, n = fine() ? 16 : 10;
  b.box(wood, w + 0.2, 0.7, 0.8, 0, 0, 0); b.box(M.walnut, w + 0.3, 0.06, 0.9, 0, 0.7, 0);
  pic(b, 'm_comp', 1.0, 0.5, 0, 0.1, 0.405, { mode: 'led' });
  both(s => { b.box(wood, 0.08, 2.3, 0.1, s * (w / 2 + 0.06), 0.7, -0.2); pic(b, 'perf', 0.45, 0.45, s * 0.85, 0.12, 0.405, { k: 0.6 }); });
  for (const y of [1.6, 2.5]) b.box(wood, w + 0.2, 0.06, 0.08, 0, y, -0.2, nb);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = (t - 0.5) * (w - 0.15), z = i % 2 ? 0.12 : -0.06, h = 1.5 + 0.9 * Math.cos((t - 0.5) * PI) + (i % 2) * -0.3, R = (w / n) * 0.55;
    b.cyl(black(), R * 1.1, 0.12, x, 0.76, z, { r2: R * 0.5, n: 8 });
    b.cyl(i % 4 === 1 ? copper() : M.steel, R, h, x, 0.88, z, { n: seg(12, 6) });
    if (fine()) { b.cyl(brass(), R * 1.12, 0.05, x, 0.88 + h - 0.05, z, { n: 10 }); b.box(G(r() < 0.5 ? 0xff9030 : 0x402010, 1.8), 0.03, 0.03, 0.02, x, 0.72, 0.455, nb); }
  }
  if (fine()) for (let i = 0; i < 4; i++) cable(b, [-w / 2 + i * 0.1, 2.5, -0.25], [-w / 2 + 0.6 + i * 0.4, 0.8, -0.3], 0.3, 0.012, P([0x151515, 0x6a1a14, 0x1a3a5a, 0x8a7a30][i], 0.6));
}
// Project X: paired turntables in an equipment cabinet.
export function turntable(S, b) {
  const m = olive();
  b.box(m, 0.8, 0.82, 0.6, 0, 0.04, 0); b.box(black(), 0.74, 0.05, 0.54, 0, 0, 0, nb);
  pic(b, 'm_radio', 0.68, 0.44, 0, 0.3, 0.304, { mode: 'led' }); pic(b, 'vent', 0.5, 0.16, 0, 0.1, 0.304, { sub: [0, 0.3, 1, 0.7], k: 0.7 });
  b.box(coal(), 0.82, 0.04, 0.62, 0, 0.86, 0);
  b.cyl(chrome(), 0.24, 0.03, -0.08, 0.9, 0.02, { n: seg(28, 12) }); b.cyl(P(0x0c0c0c, 0.25), 0.23, 0.008, -0.08, 0.93, 0.02, { n: seg(28, 12) });
  b.cyl(P(0x8a2a20, 0.7), 0.07, 0.004, -0.08, 0.938, 0.02, { n: 12 });
  b.cyl(chrome(), 0.03, 0.07, 0.28, 0.9, -0.18, { n: 8 }); b.rod(chrome(), [0.28, 0.97, -0.18], [0.08, 0.96, 0.12], 0.01); b.box(chrome(), 0.04, 0.025, 0.06, 0.08, 0.945, 0.12, nb);
  if (fine()) for (let i = 0; i < 3; i++) b.cyl(bakelite(), 0.02, 0.03, 0.28, 0.9, 0.05 + i * 0.08, { n: 8 });
}
// Switchboard: slate panels with knife switches, meters and busbars.
export function switchbox(S, b, o, s) {
  const k = S.name === 'lab' ? 0.6 : 0.7; // the stand-in was oversized for these rooms
  b.push(0, 0, 0, 0, 0, 0, k);
  const slate = M.darkmarble, w = 2.8, h = 2.9;
  b.box(slate, w, h - 0.3, 0.08, 0, 0.3, 0);
  for (const x of [-w / 2, -w / 6, w / 6, w / 2]) { b.box(iron(), 0.06, h, 0.1, x, 0, 0, nb); b.box(iron(), 0.06, 0.06, 0.6, x, 0, 0, nb); }
  for (let i = -1; i <= 1; i++) {
    const x = i * w / 3;
    both(t => dial(b, 0.15, x + t * 0.2, 2.45, 0.07));
    for (let j = 0; j < 3; j++) for (const t of [-0.2, 0.2]) {
      const y = 0.9 + j * 0.42; b.box(cream(), 0.2, 0.3, 0.03, x + t, y, 0.055, nb);
      both(q => { b.box(copper(), 0.02, 0.26, 0.04, x + t + q * 0.05, y + 0.02, 0.09, { rx: (j + i) % 2 ? 0.5 : 0, bevel: 0 }); });
      b.box(bakelite(), 0.16, 0.04, 0.05, x + t, y + 0.24, 0.12, nb);
    }
    b.box(G(i ? 0x50ff70 : 0xff4020, 2), 0.05, 0.05, 0.03, x, 2.2, 0.05, nb);
  }
  for (let i = 0; i < 3; i++) b.box(copper(), w, 0.05, 0.02, 0, h + 0.05 + i * 0.1, -0.05, nb);
  b.pop();
  return [w * k, h * k, 0.6 * k];
}
// Shelving stocked with files, boxes or stores.
export function shelving(b, r, o = {}) {
  const w = o.w || 1.8, h = o.h || 2.2, d = o.d || 0.45, m = o.mat || M.oak, rows = o.rows || 5, kind = o.kind || 'files';
  four((a, c) => b.box(m, 0.05, h, 0.05, a * (w / 2 - 0.025), 0, c * (d / 2 - 0.025), nb));
  if (o.back) b.box(m, w, h, 0.02, 0, 0, -d / 2, { k: 0.6, bevel: 0 });
  const gap = (h - 0.1) / rows;
  for (let j = 0; j <= rows; j++) {
    const y = 0.08 + j * gap; b.box(m, w, 0.03, d, 0, y, 0, nb);
    if (j === rows) break;
    const t = y + 0.03, what = Array.isArray(kind) ? r.pick(kind) : kind;
    if (what === 'books') { A.shelfrow(b, r, w - 0.12, Math.min(0.3, gap - 0.08), d * 0.7, 0, t, d / 2 - 0.06, !!o.modern); continue; }
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.3) {
      const hh = Math.min(gap - 0.08, 0.3);
      if (what === 'files') { const n = fine() ? 0.07 : 0.3; for (let q = 0; q < 0.5 && x < w / 2 - 0.15; q += n, x += n) b.box(P(r.pick([0x8a7048, 0x5a6048, 0x6a3a2a, 0x3a4458, 0x9a8a68]), 0.9), n - 0.008, hh * r.range(0.85, 1), d * 0.7, x + n / 2, t, 0, nb); }
      else if (what === 'cards') { cardtray(b, 0.4, x + 0.21, t, 0); if (fine()) cardtray(b, 0.4, x + 0.21, t + 0.1, 0); x += 0.44; }
      else if (what === 'tins') { for (let q = 0; q < 3; q++, x += 0.12) b.cyl(P(r.pick([0x8a8c90, 0x7a6a40, 0x6a3028, 0x4a5a48]), 0.45, 0.6), 0.05, 0.13, x + 0.06, t, r.range(-0.05, 0.1), { n: 8 }); }
      else if (what === 'paper') { stack(b, r, x + 0.13, t, 0, r.range(0.08, hh * 0.9)); x += 0.27; }
      else { archive(b, r, x + 0.17, t, 0, 0, 0.32, Math.min(0.26, hh), d * 0.85); x += 0.35; }
      x += r() < 0.3 ? r.range(0.1, 0.3) : 0.02;
    }
  }
}
// Cast-iron stove with a flue to the ceiling.
export function stove(b, ceil) {
  b.box(M.stone, 1.0, 0.05, 1.0, 0, 0, 0);
  if (scans()) scan(b, 'r_stove', 0, 0.05, 0, 0, 1.1);
  else lathe(b, iron(), [[0.2, 0.05], [0.28, 0.3], [0.3, 0.6], [0.22, 0.9], [0.25, 1.0], [0, 1.0]]);
  b.box(G(0xff6a20, 2.5), 0.14, 0.06, 0.02, 0, 0.45, 0.33, nb);
  b.cyl(iron(), 0.07, ceil - 0.95, 0, 0.95, -0.1, { n: 10 });
  if (fine()) { b.cyl(iron(), 0.09, 0.05, 0, 2, -0.1, { n: 10 }); b.cyl(P(0x5a5e60, 0.5, 0.7), 0.16, 0.3, 0.65, 0, 0.1, { r2: 0.2, n: 10 }); b.cyl(black(), 0.18, 0.03, 0.65, 0.29, 0.1, { n: 10 }); }
}
// Trestle work table, long side along x.
export function trestle(b, w = 2.4, d = 1.0, h = 0.79, m = M.oak) {
  b.box(m, w, 0.05, d, 0, h - 0.05, 0, { rot: 1 });
  for (const s of [-1, 1]) { const x = s * (w / 2 - 0.3); b.box(m, 0.1, 0.07, d - 0.1, x, h - 0.12, 0, nb); b.box(m, 0.12, 0.07, d - 0.1, x, 0, 0, nb); both(t => b.box(m, 0.08, h - 0.15, 0.08, x, 0.05, t * d * 0.25, nb)); }
  b.box(m, w - 0.6, 0.08, 0.06, 0, 0.3, 0, nb);
}
export function coat(b, x, y, z, c) {
  const m = cloth(c, 0.1);
  soft(b, m, 0.42, 0.95, 0.14, x, y - 1.0, z + 0.1, { r: 0.06, n: 3 });
  if (fine()) { both(s => soft(b, m, 0.11, 0.6, 0.12, x + s * 0.23, y - 0.68, z + 0.12, { r: 0.05, n: 2, rz: s * 0.06 })); b.cyl(m, 0.13, 0.1, x, y - 0.02, z + 0.12, { r2: 0.1, n: 10 }); b.cyl(m, 0.17, 0.015, x, y - 0.02, z + 0.12, { n: 10 }); }
}
export function tripod(S, b) {
  for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod(M.oak, [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [Math.cos(a) * 0.04, 1.3, Math.sin(a) * 0.04], 0.018); }
  b.cyl(brass(), 0.07, 0.05, 0, 1.3, 0, { n: 10 });
  b.box(M.walnut, 0.24, 0.26, 0.2, 0, 1.35, -0.05); b.box(bakelite(), 0.18, 0.2, 0.14, 0, 1.38, 0.12); cylz(b, brass(), 0.05, 0.1, 0, 1.48, 0.24, { n: 12 });
  if (fine()) cover(b, cloth(0x202020, 0.04), 0.3, 0.4, 1.62, 0.3, 0, -0.2, { sides: [1, 1, 0, 1] });
}

// ---- submarine
export const hullGrey = S => S.v.kind === 'wreck' ? chipped() : enamel(0x9aa090, 0.18);
export function valve(S, b) {
  const m = hullGrey(S), r = S.rr;
  pipe(b, m, [0, 0, -0.08], [0, 2.6, -0.08], 0.07, 1.1);
  tube(b, m, [[0, 2.55, -0.08], [0, 2.8, -0.1], [0, 2.9, -0.3]], 0.07, { n: 6, m: 8 });
  ball(b, brass(), 0.12, 0, 1.3, -0.08, { n: 12, sy: 1.2 });
  cylz(b, brass(), 0.03, 0.25, 0, 1.3, 0.08, { n: 8 });
  wheel(b, 0.2, 0, 1.3, 0.2, r() < 0.6 ? red() : P(0x2a4a6a, 0.45, 0.2));
  if (fine()) { b.rod(copper(), [0, 1.9, -0.08], [0.12, 1.95, 0.02], 0.015); dial(b, 0.08, 0.12, 2.02, 0.03); }
}
// Manifold: a bank of valve wheels on a header.
export function manifold(S, b, w = 1.6) {
  const m = hullGrey(S), r = S.rr, n = fine() ? 6 : 4;
  pipe(b, m, [-w / 2, 0.5, 0], [w / 2, 0.5, 0], 0.09, 0); pipe(b, copper(), [-w / 2, 2.0, 0], [w / 2, 2.0, 0], 0.04, 0);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w / n, y = 1.0 + (i % 2) * 0.4;
    b.rod(i % 3 ? m : copper(), [x, 0.5, 0], [x, 2.0, 0], 0.035, { n: 8 });
    ball(b, brass(), 0.07, x, y, 0, { n: 8 }); cylz(b, brass(), 0.02, 0.16, x, y, 0.08, { n: 6 });
    wheel(b, 0.11, x, y, 0.17, P([0x7a1e18, 0x2a4a6a, 0x2e5a3a, 0x9a7a2a][i % 4], 0.45, 0.2), 4);
    if (fine()) { dial(b, 0.075, x, 1.75, 0.07); b.box(brass(), 0.1, 0.04, 0.01, x, y - 0.2, 0.05, nb); }
  }
}
export function periscope(S, b) {
  const m = hullGrey(S);
  b.cyl(plating(), 0.45, 0.25, 0, 0, 0, { n: seg(20, 10) }); b.cyl(m, 0.25, 0.5, 0, 0.25, 0, { n: seg(16, 8), r2: 0.18 });
  b.cyl(M.steel, 0.11, 3.0, 0, 0.6, 0, { n: seg(16, 8) });
  b.cyl(m, 0.2, 0.3, 0, 2.9, 0, { n: 14 }); b.cyl(brass(), 0.14, 0.08, 0, 2.3, 0, { n: 14 });
  soft(b, m, 0.36, 0.5, 0.34, 0, 1.3, 0.05, { r: 0.06 });
  cylz(b, black(), 0.06, 0.14, 0, 1.6, 0.27, { n: 12, r2: 0.08 }); cylz(b, G(0x80a0b0, 0.6), 0.04, 0.01, 0, 1.6, 0.345, { n: 10 });
  both(s => { b.rod(M.steel, [s * 0.15, 1.45, 0.08], [s * 0.45, 1.45, 0.12], 0.02); cylz(b, black(), 0.03, 0.16, s * 0.48, 1.45, 0.12, { ax: 'x', n: 8 }); b.rod(iron(), [s * 0.2, 0.6, -0.1], [s * 0.2, 3.3, -0.1], 0.015); });
  if (fine()) { ring(b, brass(), 0.3, 0.02, 0, 2.2, 0, { flat: true }); b.box(hide(0x3a2a20, 0.06), 0.3, 0.06, 0.2, 0, 0.95, -0.35); b.rod(iron(), [0, 0.95, -0.3], [0, 1.3, -0.1], 0.02); }
}
export function bunk(S, b) {
  const jail = S.name === 'jail', f = jail ? iron() : hullGrey(S), r = S.rr;
  const blanket = jail ? cloth(0x7a7060, 0.13) : S.v.kind === 'wreck' ? cloth(0x4a5048, 0.08) : r() < 0.5 ? F('plaid', { alb: 0.12, desat: 0.5, grime: 0.05 }) : cloth(0x5a6070, 0.12);
  four((a, c) => b.cyl(f, 0.025, 2.1, a * 0.35, 0, c * 0.95, { n: 6 }));
  for (const y of [0.45, 1.35]) {
    both(s => { b.box(f, 0.04, 0.06, 1.94, s * 0.35, y, 0, nb); b.box(f, 0.72, 0.06, 0.04, 0, y, s * 0.95, nb); });
    b.box(f, 0.68, 0.02, 1.88, 0, y + 0.02, 0, nb);
    soft(b, cloth(0xb8b0a0, S.v.kind === 'wreck' ? 0.1 : 0.24), 0.66, 0.12, 1.86, 0, y + 0.04, 0, { r: 0.04, n: 2 });
    cover(b, blanket, 0.68, 1.3, y + 0.17, 0.14, 0, 0.28, { amp: 0.015, ph: r() * 6 });
    soft(b, cloth(0xd8d0c0, S.v.kind === 'wreck' ? 0.12 : 0.32), 0.46, 0.1, 0.32, 0, y + 0.15, -0.7, { r: 0.04, n: 2, puff: 0.02 });
  }
  both(s => b.box(f, 0.72, 0.04, 0.04, 0, 2.06, s * 0.95, nb));
  if (fine()) for (let i = 0; i < 3; i++) b.box(f, 0.4, 0.03, 0.03, 0, 0.75 + i * 0.22, 0.97, nb);
}
export function hatch(S, b) {
  const m = hullGrey(S), y = 1.1;
  cylz(b, plating(), 0.85, 0.2, 0, y, 0, { n: seg(32, 14) });
  cylz(b, m, 0.66, 0.12, 0, y, 0.12, { n: seg(32, 14) });
  ball(b, m, 0.62, 0, y, 0.17, { sz: 0.15, n: seg(24, 12) });
  wheel(b, 0.3, 0, y, 0.36, brass(), 6);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.39; b.box(iron(), 0.08, 0.16, 0.08, Math.cos(a) * 0.7, y + Math.sin(a) * 0.7 - 0.08, 0.14, { rz: 0, bevel: 0 }); if (fine()) b.rod(M.steel, [Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, 0.28], [Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, 0.22], 0.015); }
  for (const d of [-0.35, 0.35]) { b.box(iron(), 0.4, 0.1, 0.1, -0.75, y + d, 0.16, nb); b.cyl(iron(), 0.05, 0.2, -0.95, y + d - 0.05, 0.16, { n: 8 }); }
}
export function gauges(S, b, o) {
  if (S.name !== 'sub') { A.panel(b, o.art || 'm_radio', 1.6, 1.1, 0.85, { mat: coal() }); if (fine()) for (let i = 0; i < 4; i++) b.rod(iron(), [-0.6 + i * 0.4, 1.95, -0.03], [-0.6 + i * 0.4, 3.8, -0.03], 0.02); return; }
  const m = hullGrey(S);
  b.box(m, 1.7, 1.2, 0.16, 0, 0.9, 0); pic(b, 'm_sub', 1.6, 1.1, 0, 0.95, 0.084, { mode: 'led' });
  dial(b, 0.28, -0.45, 1.63, 0.1);
  if (fine()) for (let i = 0; i < 4; i++) { b.rod(chrome(), [-0.6 + i * 0.4, 0.9, 0.05], [-0.6 + i * 0.4, 0.7, 0.25], 0.015); ball(b, i % 2 ? red() : black(), 0.04, -0.6 + i * 0.4, 0.7, 0.25, { n: 8 }); }
  for (let i = 0; i < 5; i++) b.rod(copper(), [-0.6 + i * 0.3, 2.1, -0.04], [-0.6 + i * 0.3, 2.5, -0.2], 0.015);
}
export function torpedo(b, x, y, z, s = 1) {
  b.push(x, y, z, 0, H, 0, [Math.min(1, s * 1.3), s, Math.min(1, s * 1.3)]);
  lathe(b, M.steel, [[0.05, -2.6], [0.12, -2.4], [0.26, -1.8], [0.265, 1.8]], 0, 0, 0, { n: seg(16, 8) });
  lathe(b, brass(), [[0.265, 1.8], [0.25, 2.1], [0.18, 2.35], [0.08, 2.48], [0, 2.5]], 0, 0, 0, { n: seg(16, 8) });
  b.box(M.steel, 0.6, 0.3, 0.02, 0, -2.6, 0, nb); b.box(M.steel, 0.02, 0.3, 0.6, 0, -2.6, 0, nb);
  b.pop();
}

export const computer = (S, b, o) => (o.pipes ? (pipememory(b, S.rr), [2.6, 3.2, 0.9]) : false);
export const MACHINES = { computer, cards, typewriter, tabulator, turntable, switchbox, tripod, valve, periscope, bunk, hatch, gauges };
