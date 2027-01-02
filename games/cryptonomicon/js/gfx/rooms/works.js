// Furnishing of codebreaking huts, basements and laboratories.
import { M, F, P, G, PI, H, cloth, lathe, cylz, tube, cable, iron, black, fine, seg } from './kit.js';
import { walls, spans } from './fitout.js';
import { put, on, piece, some } from './set.js';
import { lay, sheet } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const F0 = { force: true };
const sign = (b, n, w, x, y, z, ry = 0) => A.screenbox(b, n, w, 0, x, y, z, ry, { mode: 'lit', k: 1, d: 0.03 });
const wallboard = (b, n, x, y, w, o = {}) => b.at(x, 0, 0.04, 0, () => A.board(b, n, { legs: false, w, cy: y, ...o }));
// Enamel pendant on a flex.
export function pendant(b, x, y, z, ceil, c = 0x2e4a3a) {
  b.rod(black(), [x, y + 0.2, z], [x, ceil, z], 0.008, { n: 4 });
  lathe(b, P(c, 0.35, 0.2), [[0.24, 0], [0.2, 0.06], [0.08, 0.16], [0.04, 0.24], [0, 0.25]], x, y, z, { n: seg(18, 8) });
  b.cyl(G(0xffe0b0, 1.6), 0.22, 0.01, x, y - 0.005, z, { n: 14 });
}
// Fluorescent batten.
export function batten(b, x, y, z, ceil, ry = 0, len = 1.5) {
  b.at(x, y, z, ry, () => {
    b.box(Fu.enamel(0xc8c8c0, 0.3), len, 0.07, 0.2, 0, 0, 0, nb);
    both(s => { cylz(b, G(0xf4f8ff, 1.8), 0.022, len - 0.1, 0, -0.02, s * 0.05, { ax: 'x', n: 6 }); if (ceil > y + 0.1) b.rod(iron(), [s * len * 0.4, 0.05, 0], [s * len * 0.4, ceil - y, 0], 0.008, { n: 4 }); });
  });
}
function clutter(S, b, w, d, y, kind) {
  const r = S.rr, n = Math.round(w / 0.6);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const x = (i - (n - 1) / 2) * (w / n) + r.range(-0.05, 0.05), z = s * d * 0.24, ry = (s > 0 ? 0 : PI) + r.range(-0.2, 0.2), q = (i + (s > 0 ? 2 : 0)) % 5;
    b.at(x, y, z, ry, () => {
      if (kind === 'cards') { if (q === 0 || q === 3) Mc.cardtray(b, 0.42); else if (q === 1) Mc.stack(b, r, 0, 0, 0, r.range(0.1, 0.3)); else if (q === 2) Mc.typewriter(S, b); else A.papers(b, r, false, { docs: ['cipher', 'printout'] }); }
      else if (kind === 'lab') { if (q === 0 && Fu.scans()) Fu.scan(b, 'r_scope', 0, 0, 0, 0, 1.2); else if (q === 2 && Fu.scans()) Fu.scan(b, 'r_meter', 0, 0, 0, 0, 1.2); else if (q === 3) Mc.cardtray(b, 0.4); else if (q === 4) lay(b, 'blueprint', 0.55, 0.4, 0, 0.004, 0); else { A.papers(b, r, false); if (fine()) for (let k = 0; k < 3; k++) b.cyl(G(0xff9030, 1.2), 0.02, 0.08, 0.2 + k * 0.05, 0, -0.1, { n: 6 }); } }
      else if (q === 0) Mc.typex(b); else if (q === 1) Mc.trays(b, r, 0, 0, 0); else if (q === 2) Mc.typewriter(S, b); else if (q === 3) { A.papers(b, r, false, { docs: ['cipher'] }); Mc.headphones(b, 0.05, 0.03, 0.05); } else { A.openbook(b, r); Fu.mug(b, 0.28, 0, 0.05); }
    });
  }
  if (fine()) Fu.mug(b, r.range(-w / 3, w / 3), y, 0, 0xb8b4a8);
}
function island(S, x, z, ry, w, kind, chairs = 2) {
  const d = 1.1;
  piece(S, x, z, ry, [w, 0.8, d], b => {
    Mc.trestle(b, w, d); clutter(S, b, w - 0.1, d, 0.79, kind);
    if (fine()) { b.box(M.oak, w - 0.4, 0.03, 0.22, 0, 1.12, 0, nb); both(s => b.box(M.oak, 0.03, 0.33, 0.2, s * (w / 2 - 0.3), 0.79, 0, nb)); for (let i = 0; i < 4; i++) { const px = -w / 2 + 0.5 + i * (w - 1) / 3; if (kind === 'cards') Mc.cardtray(b, 0.36, px, 1.15, 0); else if (i % 2) b.at(px, 1.15, 0, 0, () => A.books(b, S.rr, false, 3)); else Mc.stack(b, S.rr, px, 1.15, 0, 0.1, H); } }
  }, F0);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < chairs; i++) for (const side of [-1, 1]) {
    const lx = (i - (chairs - 1) / 2) * (w / chairs) + S.rr.range(-0.15, 0.15), lz = side * (d / 2 + 0.35 + S.rr() * 0.15);
    S.put('chair40', x + lx * c + lz * s, z - lx * s + lz * c, ry + (side > 0 ? PI : 0) + S.rr.range(-0.4, 0.4));
  }
  pendant(S.b, x, 2.6, z, S.ceil);
  S.lamp(x, 2.0, z, 0xffd8a0, 6, 7);
}
// Things left on the desks the layout already placed.
function deskExtras(S, kind) {
  const r = S.rr;
  for (const it of S.b.items.slice()) {
    if (it.name !== 'desk40') continue;
    S.b.at(it.x, 0.79, it.z, it.ry, b => {
      if (kind === 'cards') Mc.cardtray(b, 0.3, -0.62, 0, -0.27); else Mc.stack(b, r, -0.68, 0, -0.25, r.range(0.06, 0.16), 0.2);
      if (fine()) { Fu.mug(b, 0.72, 0, 0.28); if (r() < 0.6) b.at(0.3, 0, -0.3, 0.3, () => Fu.phone(S, b)); }
    });
    // pinned above the desk
    S.b.at(it.x, 0, it.z, it.ry, b => {
      if (S.windows.some(w => Math.hypot(w.x - it.x, w.z - it.z) < 1.6)) return;
      const z = -0.69;
      if (r() < 0.5) A.pinned(b, 'cork', 0, 1.75, z, 0, 1.1, { off: 0.02 });
      else for (let i = 0; i < 5; i++) A.pinned(b, r.pick(['cipher', 'doc', 'cipher', 'news']), -0.6 + i * 0.3, 1.7 + r.range(-0.15, 0.15), z, 0, 0.24, { off: 0.015 + i * 0.002, tilt: r.range(-0.08, 0.08) });
    });
  }
}

// ------------------------------------------------------------------ huts
export function hut(S) {
  const b = S.b, r = S.rr, k = S.v.kind, h = S.ceil;
  if (k === 'pages') return garage(S);
  const hypo = k === 'hypo' || k === 'bureau';
  deskExtras(S, hypo ? 'cards' : 'cipher');
  if (!hypo) {
    // roof trusses
    const t = Mc.timber();
    for (let z = -8; z <= 8; z += 4) {
      b.box(t, 10, 0.2, 0.14, 0, h - 0.42, z);
      both(s => { b.box(t, 0.14, h, 0.16, s * 4.93, 0, z, nb); b.rod(t, [s * 4.9, h - 1.1, z], [s * 4.1, h - 0.4, z], 0.06, { n: 4 }); b.rod(t, [s * 2.5, h - 0.3, z], [s * 1.5, h, z], 0.05, { n: 4 }); });
    }
    for (const x of [-2.5, 2.5]) b.box(t, 0.14, 0.2, 20, x, h - 0.2, 0);
    if (fine()) for (let i = 0; i < 3; i++) for (let z = -8; z < 8; z += 4) cable(b, [3.2 + i * 0.06, h - 0.45, z], [3.2 + i * 0.06, h - 0.45, z + 4], 0.12 + i * 0.04, 0.012);
    walls(S, (b, W) => {
      for (const o of W.holes) { // blackout blinds, half drawn
        const drop = o.h * r.range(0.25, 0.6);
        cylz(b, M.oak, 0.04, o.w + 0.2, o.x, o.y + o.h + 0.2, 0.08, { ax: 'x', n: 8 });
        b.box(cloth(0x2a2c28, 0.04), o.w + 0.1, drop + 0.2, 0.015, o.x, o.y + o.h - drop, 0.1, nb);
        b.box(M.oak, o.w + 0.12, 0.03, 0.03, o.x, o.y + o.h - drop, 0.1, nb);
      }
      if (W.k === 'n') {
        sign(b, 'g_hut', 1.6, 0, 2.65, 0.05); A.wallclock(b, -2.2, 2.65, 0.01, 0, 0.22); A.wallclock(b, 2.2, 2.65, 0.01, 0, 0.22);
        wallboard(b, S.place === 'hut6' ? 'med' : 'europe', 3.7, 1.75, 1.9, { h: 1.3 });
        A.pinned(b, 'p_quiet', -3.6, 1.8, 0, 0, 0.6);
        for (const x of [-1.4, 1.4]) for (let i = 0; i < 3; i++) b.rod(black(), [x - 0.5 + i * 0.5, 2.0, 0.3], [x - 0.5 + i * 0.5, h - 0.4, 0.1], 0.02);
      }
      if (W.k === 's') {
        sign(b, 'g_secret', 1.3, 0, 2.7, 0.05);
        b.box(M.oak, 2.4, 0.12, 0.03, 2.6, 1.8, 0.015, nb); [0x6a6048, 0x2a3040, 0x4a3a2a, 0x5a5a50].forEach((c, i) => Mc.coat(b, 1.7 + i * 0.6, 1.85, 0.02, c));
        A.pinned(b, 'p_mask', -2.2, 1.8, 0, 0, 0.6); A.pinned(b, 'cork', -3.5, 1.7, 0, 0, 1.2, { off: 0.02 });
      }
    });
    island(S, -0.9, -3.2, H, 2.6, 'cipher'); island(S, 0.9, 2.6, H, 2.6, 'cipher');
    piece(S, 4.4, -3.0, -H, [1, 1, 1], b => Mc.stove(b, h), F0); S.lamp(3.8, 0.8, -3, 0xff8030, 4, 5, { flicker: 0.15 });
    piece(S, -4.7, 2.0, H, [1.8, 1.2, 0.45], b => Mc.shelving(b, r, { h: 1.2, rows: 3, kind: ['files', 'books', 'boxes'] }), F0);
    piece(S, 4.7, 2.0, -H, [1.8, 1.2, 0.45], b => Mc.shelving(b, r, { h: 1.2, rows: 3, kind: ['paper', 'files'] }), F0);
    on(S, 'r_radio', 4.7, 1.21, 2.0, -H, 1.1); on(S, 'r_gasmask', 4.4, 0.9, 9.85, PI, 0.9); on(S, 'r_thermos', -4.7, 1.21, 2.3, 0, 1.1);
    piece(S, -4.5, -3.0, H, [0.6, 1.1, 0.7], b => Mc.teleprinter(b, r), F0);
    piece(S, -4.5, 7.2, H, [0.6, 1.1, 0.7], b => Mc.teleprinter(b, r), F0);
    piece(S, -3.9, -9.7, 0, [1.6, 2.2, 0.45], b => Mc.shelving(b, r, { w: 1.6, kind: ['boxes', 'files', 'books'], back: true }), F0);
    put(S, 'r_cupboard', 3.4, 9.6, PI, 1, F0) && on(S, 'r_kettle', 3.2, 1.18, 9.6, 0.5, 1.2);
    S.lamp(0, 2.4, -7.6, 0xffd8a0, 8, 8);
    for (const [x, z] of [[-4.5, -6.8], [4.5, 6.2], [-4.5, 8.8]]) { Mc.archive(b, r, x, 0, z, 0.2, 0.45, 0.35, 0.5); Mc.archive(b, r, x, 0.35, z, -0.1, 0.4, 0.3, 0.45); }
  } else {
    // basement services: beams, ducts and pipes
    const conc = S.scheme.ceil, duct = M.steel;
    for (let z = -8; z <= 8; z += 4) { b.box(conc, 10, 0.4, 0.4, 0, h - 0.4, z); both(s => b.box(conc, 0.3, h, 0.5, s * 4.9, 0, z)); }
    b.box(duct, 0.8, 0.4, 20, -2.6, h - 0.85, 0);
    if (fine()) for (let z = -9; z < 10; z += 1.5) b.box(duct, 0.86, 0.46, 0.04, -2.6, h - 0.88, z, { bevel: 0, k: 0.8 });
    for (let z = -6; z <= 6; z += 6) lay(b, 'vent', 0.6, 0.4, -2.6, h - 0.855, z);
    Mc.pipe(b, Fu.enamel(0x7a5048, 0.1), [2.4, h - 0.6, -10], [2.4, h - 0.6, 10], 0.07, 2.5);
    Mc.pipe(b, Fu.enamel(0x5a6a5a, 0.12), [2.7, h - 0.62, -10], [2.7, h - 0.62, 10], 0.1, 3);
    Mc.pipe(b, Mc.copper(), [3.0, h - 0.55, -10], [3.0, h - 0.55, 10], 0.03, 0);
    for (let z = -7; z <= 7; z += 3.5) for (const x of [-1, 1]) batten(b, x * 1.2, h - 0.6, z, h, H);
    walls(S, (b, W) => {
      if (W.k === 'n') {
        wallboard(b, 'pacific', 0, 2.3, 2.6, { h: 1.5 });
        for (const x of [-2.6, -1.9, 1.9, 2.6]) A.wallclock(b, x, 2.5, 0.01, 0, 0.2);
        A.pinned(b, 'p_ship', -4, 1.9, 0, 0, 0.7); sign(b, 'g_secret', 1.2, 4, 2.5, 0.05);
        for (const x of [-2.2, 0, 2.2]) b.rod(iron(), [x + 0.5, 1.3, 0.05], [x + 0.5, h, 0.05], 0.02);
      }
      if (W.k === 's') { sign(b, 'g_secret', 1.3, 0, 2.7, 0.05); wallboard(b, 'chalk2', -2.8, 1.7, 2.2); A.pinned(b, 'cork', 2.8, 1.7, 0, 0, 1.4, { off: 0.02 }); }
      if (W.k === 'e' || W.k === 'w') for (const [a, c] of spans(W.len, W.holes)) for (let x = a + 1; x < c - 1; x += 2.5) if (Math.abs(x - 2.2) > 1.8 && !W.busy(x, 0.8, 1.4, 2.6) && Math.abs(((x + 8) % 4 + 4) % 4) > 0.9 && Math.abs(((x + 8) % 4 + 4) % 4) < 3.1) {
        const q = r(); if (q < 0.4) wallboard(b, r.pick(['chalk', 'chalk3', 'topo', 'luzon']), x, 2.0, 1.5, { h: 1.0 }); else A.pinned(b, r.pick(['cork', 'p_quiet', 'p_ship', 'cork']), x, 2.0, 0, 0, 0.9, { off: 0.02 });
      }
    });
    island(S, -0.9, -3.2, H, 2.6, 'cards'); island(S, 0.9, 2.6, H, 2.6, 'cards');
    const m = k === 'hypo' ? Mc.navy() : Mc.grey();
    piece(S, -4.6, -2.2, H, [1.7, 1.2, 0.5], b => Mc.sorter(b, r, m), F0);
    piece(S, 4.6, 2.2, -H, [1.7, 1.2, 0.5], b => Mc.sorter(b, r, m), F0);
    piece(S, 4.7, -2.2, -H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { mat: Mc.grey(), kind: ['cards', 'boxes', 'paper'] }), F0);
    piece(S, -4.7, 2.2, H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { mat: Mc.grey(), kind: ['files', 'cards', 'boxes'] }), F0);
    piece(S, -4.5, 7, H, [0.6, 1.1, 0.7], b => Mc.teleprinter(b, r), F0);
    put(S, 'r_cardcat', 4.0, -9.4, 0, 0.9, F0);
    // the coffee urn beside Lawrence's desk
    if (put(S, 'r_cupboard', -3, 9.6, PI, 1, F0)) { on(S, 'r_kettle', -3.2, 1.18, 9.6, 0.4, 1.4); for (let i = 0; i < 4; i++) Fu.mug(b, -2.8 + (i % 2) * 0.12, 1.18, 9.5 + (i >> 1) * 0.14); }
    // cleaning is forbidden in this wing
    for (let i = 0; i < some(k === 'hypo' ? 14 : 6); i++) { const s = i % 2 ? 1 : -1, x = s * r.range(4.2, 4.7), z = r.range(-7, 8); if (S.free(x, z, 0.2)) Mc.stack(b, r, x, 0, z, r.range(0.2, 0.7), r() * 3); }
    if (k === 'hypo') for (let i = 0; i < some(16); i++) b.at(r.range(-3, 3), 0.006 + i * 0.0005, r.range(-8, 6), r() * 6, () => lay(b, r.pick(['cipher', 'printout', 'doc']), 0.21, 0.29));
    S.lamp(0, 2.4, -7.6, 0xffe0b0, 8, 8);
  }
}
// The garage where soaked codebooks dry on lines.
function garage(S) {
  const b = S.b, r = S.rr, t = Mc.timber();
  for (let i = 0; i < 4; i++) {
    const z = -7 + i * 3.5;
    both(s => b.rod(black(), [s * 4.5, 2.51, z], [s * 5, 2.7, z], 0.01));
    if (fine()) for (let x = -4; x <= 4; x += 0.45) b.box(M.oak, 0.015, 0.07, 0.02, x, 2.47, z + 0.01, nb);
    if (fine()) for (let x = -3.8; x <= 4; x += 0.9) if (r() < 0.6) A.pinned(b, r() < 0.7 ? 'codebook' : 'cipher', x, 2.85, z + 1.75, r.range(-0.3, 0.3), 0.28, { off: 0, k: r.range(0.6, 0.9) });
    if (fine()) b.rod(black(), [-5, 3.03, z + 1.75], [5, 3.03, z + 1.75], 0.006, { n: 3 });
  }
  walls(S, (b, W) => {
    // big braced doors
    const d = F('boards', { color: 0x7a6a58, alb: 0.14, grime: 0.1, age: 0.8 });
    both(s => { b.box(d, 1.9, 2.7, 0.06, s * 0.96, 0, 0.03); for (const y of [0.3, 1.3, 2.3]) b.box(t, 1.8, 0.14, 0.04, s * 0.96, y, 0.08, nb); b.rod(t, [s * 0.15, 0.4, 0.08], [s * 1.8, 1.35, 0.08], 0.05, { n: 4 }); b.rod(t, [s * 0.15, 1.4, 0.08], [s * 1.8, 2.35, 0.08], 0.05, { n: 4 }); });
    b.box(t, 4.2, 0.2, 0.14, 0, 2.7, 0.07); both(s => b.box(t, 0.16, 2.7, 0.14, s * 2.0, 0, 0.07));
    b.box(G(0xfff0d0, 1.5), 0.02, 2.6, 0.01, 0, 0.05, 0.065, nb);
    wallboard(b, 'pacific', -3.5, 1.8, 2.0, { h: 1.3 }); A.pinned(b, 'p_quiet', 3.4, 1.8, 0, 0, 0.6);
  }, 'n');
  for (let i = 0; i < 6; i++) b.at(3.2 + r.range(-0.3, 0.3), 0.795, -2 + i * 0.8, r.range(-0.3, 0.3), () => (i % 2 ? A.openbook(b, r) : A.books(b, r, false, 4)));
  piece(S, -1.2, -1.5, H, [2.4, 0.8, 1.0], b => { Mc.trestle(b); for (let i = 0; i < 8; i++) b.at(-0.9 + (i % 4) * 0.6, 0.795 + i * 0.001, i < 4 ? -0.22 : 0.22, r() * 3, () => lay(b, 'codebook', 0.28, 0.36, 0, 0, 0, { k: 0.8 })); }, F0);
  pendant(b, -1.2, 2.3, -1.5, S.ceil);
  piece(S, 3.8, -9.6, 0, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { kind: ['tins', 'boxes', 'books'] }), F0);
  put(S, 'r_ladder', -4.4, 6.5, H, 1.3, F0); put(S, 'r_bucket', -2.8, -5.4, 0, 1, { force: true, solid: false }); put(S, 'r_toolbox', 4.5, 4, 0.4, 1.2, { force: true, solid: false });
  b.raw('wbarrel', 4.4, 0, -6, 0, 1); S.post(4.4, -6, 0.4); b.raw('jerrycan', 4.5, 0, -5, 0.5, 1.2);
  for (let i = 0; i < 3; i++) b.raw('mcrate', -4.5, i === 2 ? 0.34 : 0, -8.6 + (i % 2) * 0.7, H, 1.3);
  S.solid(-4.5, -8.25, 0.6, 1.8, 0, true);
}

// ------------------------------------------------------------------ laboratories
export function lab(S) {
  const b = S.b, r = S.rr, k = S.v.kind, h = S.ceil, conc = S.scheme.ceil;
  for (let z = -5; z <= 5; z += 3.33) b.box(conc, 14, 0.4, 0.4, 0, h - 0.4, z);
  for (const x of [-3.5, 3.5]) b.box(conc, 0.4, 0.5, 14, x, h - 0.5, 0);
  // services overhead
  Mc.pipe(b, Fu.enamel(0x6a5a50, 0.1), [-7, 3.3, 3], [7, 3.3, 3], 0.1, 2.5); Mc.pipe(b, Mc.grey(), [-7, 3.3, 3.4], [7, 3.3, 3.4], 0.08, 3); Mc.pipe(b, Mc.copper(), [-7, 3.3, 3.75], [7, 3.3, 3.75], 0.04, 0);
  for (let x = -6; x <= 6; x += 3) { b.box(iron(), 0.05, 0.05, 1.1, x, 3.17, 3.4, nb); b.rod(iron(), [x, 3.2, 3.4], [x, h, 3.4], 0.012); }
  const tray = (x0, z0, x1, z1, y = 3.2) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    b.at((x0 + x1) / 2, y, (z0 + z1) / 2, ry, () => {
      both(s => b.box(M.steel, 0.03, 0.1, L, s * 0.25, 0, 0, nb));
      if (fine()) for (let z = -L / 2; z < L / 2; z += 0.4) b.box(M.steel, 0.5, 0.02, 0.03, 0, 0, z, nb);
      for (let i = 0; i < (fine() ? 6 : 2); i++) b.rod(P([0x151515, 0x5a1a14, 0x1a2a4a, 0x202020][i % 4], 0.6), [-0.18 + i * 0.07, 0.05, -L / 2], [-0.18 + i * 0.07, 0.05, L / 2], fine() ? 0.025 : 0.05, { n: 5 });
      for (let z = -L / 2 + 0.5; z < L / 2; z += 2.5) b.rod(iron(), [0, 0, z], [0, h - y, z], 0.012);
    });
  };
  walls(S, (b, W) => {
    for (let x = -5; x <= 5; x += 3.33) if (!W.busy(x, 0.3, 0, 3)) b.box(conc, 0.5, h, 0.25, x, 0, 0.12);
    b.rod(iron(), [-W.len / 2, 3.0, 0.3], [W.len / 2, 3.0, 0.3], 0.02);
  });
  if (k === 'x') {
    tray(-6, -6.4, 6, -6.4);
    for (let i = 0; i < 6; i++) { const x = -5 + i * 2; for (let j = 0; j < 3; j++) cable(b, [x - 0.3 + j * 0.3, 1.4, -6.8], [x - 0.2 + j * 0.3, 3.2, -6.4], 0.05, 0.02); if (i < 5) cable(b, [x + 0.6, 1.0, -6.5], [x + 1.4, 1.0, -6.5], 0.4, 0.02, P(0x5a1a14, 0.6)); }
    piece(S, -6.6, -4.5, H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    piece(S, -6.6, 2.6, H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    piece(S, -6.7, 4.6, H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { mat: Mc.olive(), kind: ['boxes', 'files'] }), F0);
    piece(S, 6.6, -4.2, -H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    piece(S, 6.6, 1.0, -H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    tray(-6.5, -6.4, -6.5, 3); tray(6.5, -6.4, 6.5, 1.5);
    // operator's console
    piece(S, -1.5, -2.2, 0, [2.6, 1.0, 1.0], b => {
      const m = Mc.olive(); b.box(m, 2.6, 0.8, 0.9, 0, 0, 0); b.box(m, 2.7, 0.05, 1.0, 0, 0.8, 0.03, { k: 1.2 });
      b.prism(m, [[-0.45, 0.85], [0.1, 0.85], [-0.15, 1.35], [-0.45, 1.35]], 2.5, 0, 0, 0, { ry: -H });
      for (let i = -1; i <= 1; i++) sheet(b, i ? 'm_radio' : 'm_comp', (u, v) => [i * 0.82 + (u - 0.5) * 0.74, 0.9 + v * 0.4, 0.085 - v * 0.2], 1, 1, { mode: 'led' });
      b.at(-0.6, 0.85, 0.3, 0.2, () => Fu.phone(S, b)); b.at(0.5, 0.85, 0.3, 0, () => A.papers(b, r, false)); Mc.headphones(b, 0.0, 0.85, 0.3);
    }, F0);
    S.put('chair40', -1.5, -1.1, PI + 0.3);
    walls(S, (b, W) => { sign(b, 'g_secret', 1.8, 0, 2.6, 0.3); A.wallclock(b, 2.2, 2.6, 0.3, 0, 0.25); A.wallclock(b, -2.2, 2.6, 0.3, 0, 0.25); }, 'n');
    b.at(0, 0, 6.95, PI, () => { Fu.door(S, b); });
    for (const x of [-3, 0, 3]) batten(b, x, 3.3, -4.5, h);
    S.lamp(-1.5, 2.2, -1.2, 0xffc890, 6, 7);
  } else if (k === 'base') {
    // the computer that replaces the abacus room
    piece(S, -4.2, -6.5, 0, [2.6, 3, 0.9], b => Mc.pipememory(b, r), F0);
    piece(S, 3.6, -6.6, 0, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0); piece(S, 4.9, -6.6, 0, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    tray(-4, -6.6, 5, -6.6, 3.4);
    S.lamp(-4, 2.2, -5, 0xffa060, 8, 8); S.lamp(4, 2, -5, 0xffa060, 6, 7);
    // slips travel between stations on wires
    if (fine()) for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) {
      const x = s * 4 + i * 1.2; b.rod(iron(), [x, 2.3, -5], [x, 2.3, 4], 0.005, { n: 3 });
      for (let j = 0; j < 3; j++) A.pinned(b, 'cipher', x, 2.2, r.range(-4.5, 3.5), H, 0.14, { off: 0 });
    }
    if (fine()) for (const z of [-5, 4]) { b.rod(iron(), [-6, 2.3, z], [6, 2.3, z], 0.02); for (const x of [-6, 6]) b.rod(iron(), [x, 2.3, z], [x, h, z], 0.015); }
    for (const it of S.b.items.slice()) if (it.name === 'longtable') b.at(it.x, 0.64, it.z, it.ry, () => { for (let i = -1; i <= 1; i++) { b.at(-0.3, 0, i * 1.2 - 0.45, 0.3, () => A.books(b, r, false, 3)); } });
    for (const x of [-4, 4]) for (const z of [-4.5, -0.5, 3.5]) pendant(b, x, 2.6, z, h);
    // drying ovens for the cards
    for (const z of [-2.5, 1.5]) piece(S, 6.6, z, -H, [1.0, 1.6, 0.6], b => { b.box(Mc.grey(), 1.0, 1.5, 0.6, 0, 0.1, 0); both(s => { b.box(Mc.grey(), 0.44, 1.2, 0.03, s * 0.24, 0.25, 0.31, { k: 1.2 }); Fu.pull(b, s * 0.1, 0.9, 0.33); }); Mc.dial(b, 0.08, 0.24, 1.25, 0.34); b.box(G(0xff6020, 2), 0.04, 0.04, 0.02, -0.24, 1.25, 0.33, nb); Mc.cardtray(b, 0.5, 0, 1.6, 0); }, F0);
    piece(S, -6.7, -2.5, H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { kind: ['cards', 'files', 'books'] }), F0);
    piece(S, -6.7, 1.5, H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { kind: ['paper', 'cards'] }), F0);
    S.lamp(-4, 2.3, 0, 0xffd8a0, 8, 9);
  } else {
    tray(-6.3, -6.4, 6, -6.4, 3.0); tray(-6.3, -6.4, -6.3, 2, 3.0);
    for (const x of [-1.4, 1.4]) for (let j = 0; j < 4; j++) cable(b, [x - 0.9 + j * 0.6, 2.2, -6.3], [x - 0.8 + j * 0.6, 3.0, -6.4], 0.08, 0.025);
    piece(S, 6.6, -4.0, -H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    piece(S, -6.6, 1.6, H, [1.2, 2.1, 0.6], b => Mc.valverack(b, r), F0);
    // workbench
    piece(S, 6.4, 3.2, -H, [2.8, 0.9, 0.9], b => {
      Mc.trestle(b, 2.8, 0.9, 0.9); b.box(M.oak, 2.8, 1.1, 0.03, 0, 1.1, -0.5);
      if (fine()) for (let i = 0; i < 12; i++) b.box(i % 3 ? M.steel : P(0x7a2a20, 0.5), 0.03 + (i % 3) * 0.02, r.range(0.15, 0.35), 0.03, -1.2 + i * 0.21, 1.5 + (i % 2) * 0.2, -0.47, nb);
      b.box(M.oak, 2.8, 0.03, 0.25, 0, 2.2, -0.4, nb); for (let i = 0; i < 6; i++) Mc.archive(b, r, -1.1 + i * 0.44, 2.23, -0.4, 0, 0.3, 0.2, 0.22);
      if (Fu.scans()) { Fu.scan(b, 'r_vice', -1.1, 0.9, 0.3, 0, 1); Fu.scan(b, 'r_scope', 0.2, 0.9, -0.2, 0, 1.3); Fu.scan(b, 'r_meter', 0.8, 0.9, -0.2, -0.3, 1.3); Fu.scan(b, 'r_torch', -0.5, 0.9, 0.1, 1, 1.2); }
      for (let i = 0; i < 4; i++) cylz(b, i % 2 ? Mc.copper() : M.steel, 0.04, 0.9, 0.3 + i * 0.1, 0.94, 0.15 + (i % 2) * 0.1, { ax: 'x', n: 8 });
    }, F0);
    put(S, 'r_press', -6.4, 3.6, H, 1.6, F0); put(S, 'r_cart', -6.2, 5.6, H, 1, F0); put(S, 'r_mstool', 5.5, 3.2, 0, 0.85, { force: true, solid: false });
    piece(S, -3.6, 6.7, PI, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { mat: Mc.grey(), kind: ['cards', 'boxes', 'books'] }), F0);
    put(S, 'r_util', 3.5, 6.75, PI, 1.2, F0);
    walls(S, (b, W) => wallboard(b, 'blueprint', 4.3, 1.9, 2.0, { h: 1.3 }), 'w');
    walls(S, (b, W) => { wallboard(b, 'chalk3', 5, 2.3, 1.6, { h: 0.9 }); wallboard(b, 'chalk2', -5, 2.3, 1.6, { h: 0.9 }); }, 'n');
    b.at(0.5, 0.72, 0.5, 0, () => { lay(b, 'blueprint', 0.9, 0.6, -0.6, 0.006, 0.1); if (Fu.scans()) { Fu.scan(b, 'r_meter', 0.6, 0, -0.3, 0.4, 1.2); Fu.scan(b, 'r_micro', 1.7, 0, -0.2, 0, 1.2); } for (let i = 0; i < 5; i++) b.cyl(G(0xff9030, 1.4), 0.025, 0.1, -1.7 + i * 0.08, 0.05, -0.35, { n: 6 }); b.box(Mc.grey(), 0.5, 0.05, 0.2, -1.54, 0, -0.35, nb); });
    for (const x of [-3, 3]) batten(b, x, 3.3, -3.5, h);
    if (fine()) for (let i = 0; i < 3; i++) tube(b, black(), [[-1 + i * 0.1, 0.02, -5.5], [-1.5 + i * 0.1, 0.02, -3], [-0.8 + i * 0.1, 0.02, -1.5], [-0.5 + i * 0.1, 0.02, -0.1]], 0.018, { n: 12 });
  }
}
