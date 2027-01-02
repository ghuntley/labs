// Furnishings built around pictures from the atlases.
import { pic, lay, sheet, disc, aspect } from './art.js';
import { M, P, PI, H, frame, lathe, ring, cylz, brass, iron, black, cream, paint, fine, seg, soft } from './kit.js';

export const SETS_OF = {
  classic: ['mill', 'delphi', 'pastoral', 'mountain', 'autumn', 'portico', 'gent', 'gent2', 'lady', 'gent3', 'lady2'],
  land: ['mill', 'delphi', 'pastoral', 'mountain', 'autumn', 'river'],
  sea: ['coast', 'honfleur', 'salerno', 'harbor', 'wreck'],
  portrait: ['gent', 'gent2', 'gent3', 'lady', 'lady2'],
  home: ['flowers', 'fruit', 'river', 'seine', 'lilies', 'autumn', 'harbor'],
  modern: ['lilies', 'seine', 'river', 'abstract', 'flowers', 'harbor'],
  tropic: ['tropic', 'palm', 'salerno', 'harbor', 'honfleur'],
  sacred: ['madonna', 'virgin', 'nativity', 'throne', 'adoration'],
  rugs: ['ushak', 'swan', 'prayer', 'tekke'],
  rugs90: ['kilim', 'kilim2', 'tekke', 'swan'],
  maps40: ['atlantic', 'europe', 'med', 'world'],
  mapsPac: ['pacific', 'luzon', 'topo', 'world'],
  maps90: ['asia', 'cables', 'topo', 'luzon'],
  docs40: ['doc', 'cipher', 'letter', 'cipher'],
  docs90: ['doc', 'printout', 'letter', 'printout'],
  screens: ['s_term', 's_gui', 's_sheet', 's_net', 's_amber'],
};
// Deals pictures from a list without repeats.
export function dealer(r) {
  const decks = {};
  return (k) => { const l = Array.isArray(k) ? k : SETS_OF[k], key = Array.isArray(k) ? k.join() : k; if (!decks[key]?.length) decks[key] = r.shuffle(l.slice()); return decks[key].pop(); };
}

// Framed picture on a wall, centred at (x, y, z) in the world. size: longest side.
export function framed(b, name, x, y, z, ry, size = 1.2, o = {}) {
  const a = aspect(name), w = o.w || (a >= 1 ? size : size * a), h = o.h || (a >= 1 ? size / a : size);
  const style = o.style || 'gilt', t = o.t ?? (style === 'gilt' ? Math.max(0.06, size * 0.08) : style === 'thin' ? 0.025 : 0.05);
  const mat = o.mat || (style === 'gilt' ? M.gilt : style === 'thin' ? P(0x1c1c1c, 0.4) : style === 'white' ? paint(0xffffff, 0.5) : M.walnut);
  const matte = o.matte ?? (style === 'thin' || style === 'white' ? size * 0.08 : 0);
  b.at(x, y, z, ry, () => {
    pic(b, name, w, h, 0, -h / 2, 0.02, { k: o.k, mode: o.mode });
    if (matte) frame(b, P(0xcfc8b8, 0.9), w, h, matte, 0.025, 0, 0, 0, { prof: [[0, 0.8], [0.05, 1], [1, 1]], cls: 0 });
    const prof = style === 'gilt' ? undefined : [[0, 0.5], [0.1, 1], [1, 1], [1, 0]];
    frame(b, mat, w + matte * 2, h + matte * 2, t, style === 'gilt' ? 0.07 : 0.04, 0, 0, 0, { prof });
    if (o.light && fine()) { b.rod(brass(), [0, h / 2 + t, 0.02], [0, h / 2 + t + 0.1, 0.18], 0.01); cylz(b, brass(), 0.03, w * 0.5, 0, h / 2 + t + 0.1, 0.2, { ax: 'x', n: 8 }); }
  });
  return [w, h];
}
// Unframed sheet pinned to a wall.
export function pinned(b, name, x, y, z, ry, w, o = {}) {
  const h = o.h || w / aspect(name);
  b.push(x, y, z, ry, 0, o.tilt || 0); pic(b, name, w, h, 0, -h / 2, o.off ?? 0.012, o); b.pop();
}
// Hanging scroll or tapestry with a rod.
export function hanging(b, name, x, y, z, ry, w, o = {}) {
  const h = o.h || w / aspect(name), n = fine() ? 10 : 1;
  b.at(x, y, z, ry, () => {
    sheet(b, name, (s, t) => [ (s - 0.5) * w, (t - 0.5) * h, 0.05 + (o.wave ?? 0.015) * Math.sin(s * w * 9) * (1.2 - t)], n, 2, { k: o.k });
    cylz(b, o.rod || M.ebony, o.r || 0.025, w + 0.16, 0, h / 2 + 0.02, 0.06, { ax: 'x', n: 8 });
    if (o.low !== false) cylz(b, o.rod || M.ebony, 0.02, w + 0.1, 0, -h / 2, 0.06, { ax: 'x', n: 8 });
  });
}
// Carpet on the floor, long side along z.
export function rug(S, name, x, z, ry, w, d, o = {}) {
  const b = S.b, y = o.y ?? 0.012;
  b.at(x, y, z, ry, () => {
    if (name === 'braid') { b.push(0, 0, 0, 0, -H); disc(b, name, w / 2, 0, 0, 0, { k: o.k ?? 0.8 }); b.pop(); return; }
    sheet(b, name, (s, t) => [(s - 0.5) * w, 0, (0.5 - t) * d], 1, 1, { k: o.k ?? 0.8, turn: o.turn });
    if (fine()) { // bound edge and fringe
      const e = P(0x3a2a22, 1);
      for (const s of [-1, 1]) { b.box(e, 0.01, y, d, s * w / 2, -y, 0, { bevel: 0 }); b.box(e, w, y, 0.01, 0, -y, s * d / 2, { bevel: 0 }); if (o.fringe !== false) b.box(P(0x6e6658, 1), w * 0.98, 0.004, 0.05, 0, -y + 0.002, s * (d / 2 + 0.035), { bevel: 0, cls: 4 }); }
    }
  });
  mark(S, 'rug', x, 0, z, ry, [w, 0.02, d]);
}
// Tells the dressing pass that something stands here.
export function mark(S, name, x, y, z, ry, size, s = 1) {
  const lo = { x: -size[0] / 2, y: 0, z: -size[2] / 2 }, hi = { x: size[0] / 2, y: size[1], z: size[2] / 2 };
  S.b.items.push({ name, x, y, z, ry, s, size, lo, hi, tilted: false });
}

// Board on legs or fixed to a wall.
export function board(b, name, o = {}) {
  const a = aspect(name), w = o.w || (a < 1 ? 1.5 : 2.3), h = o.h || Math.min(1.7, w / a), cy = o.cy || 1.55;
  const white = name === 'whiteboard', mat = white ? P(0x9a9ea2, 0.4, 0.8) : o.mat || M.walnut;
  b.box(white ? P(0x808488, 0.5, 0.5) : M.ebony, w, h, 0.04, 0, cy - h / 2, 0);
  pic(b, name, w, h, 0, cy - h / 2, 0.024);
  frame(b, mat, w, h, 0.06, 0.06, 0, cy, -0.02, { prof: [[0, 0.6], [0.2, 1], [1, 1], [1, 0]] });
  if (o.legs !== false) for (const s of [-1, 1]) { b.box(mat, 0.06, cy + h / 2, 0.06, s * (w / 2 + 0.09), 0, 0); b.box(mat, 0.07, 0.05, 0.6, s * (w / 2 + 0.09), 0, 0); }
  if (/chalk|white/.test(name)) { b.box(mat, w, 0.03, 0.1, 0, cy - h / 2 - 0.08, 0.05); if (fine()) for (let i = 0; i < 3; i++) b.box(i ? cream() : P(0x6a5040, 1), i ? 0.07 : 0.14, 0.02 + (i ? 0 : 0.02), 0.02 + (i ? 0 : 0.03), -0.6 + i * 0.5, cy - h / 2 - 0.05, 0.06); }
}

// Loose papers in a folder.
export function papers(b, r, modern, o = {}) {
  const docs = o.docs || (modern ? SETS_OF.docs90 : SETS_OF.docs40);
  b.box(P(0xb8b0a0, 0.95), 0.22, 0.015, 0.3, 0, 0, 0, { cls: 0, bevel: 0 });
  lay(b, modern ? 'printout' : 'folder', 0.24, 0.32, 0, 0.017, 0);
  const n = fine() ? 3 : 1;
  for (let i = 0; i < n; i++) b.at(r.range(-0.06, 0.06) + (i === 2 ? 0.2 : 0), i === 2 ? 0.004 : 0.02 + i * 0.004, r.range(-0.04, 0.04), r.range(-0.4, 0.4), () => lay(b, r.pick(docs), 0.21, 0.29));
  if (fine() > 1 && r() < 0.6) b.rod(P(0x1a1a30, 0.3), [-0.05, 0.035, 0.05], [0.08, 0.035, 0.1], 0.005, { n: 5 });
}
export function book(b, r, w = 0.17, h = 0.04, d = 0.24, modern = false, x = 0, y = 0, z = 0, ry = 0) {
  const c = P(r.pick(modern ? [0x8a3a30, 0x2e4a70, 0xb09040, 0x303034, 0x46705a, 0xc8c0b0] : [0x5a1c18, 0x243e2c, 0x262e4a, 0x5a3c22, 0x7a6440, 0x3a281e]), 0.6);
  b.at(x, y, z, ry, () => {
    b.box(c, w, h, d, 0, 0, 0, { cls: 0, bevel: 0 });
    if (fine()) { b.box(P(0xb8ae98, 0.95), w - 0.008, h - 0.008, d - 0.01, 0.006, 0.004, 0, { cls: 0, bevel: 0 }); }
  });
}
export function books(b, r, modern, n = r.int(2, 5)) { let y = 0; for (let i = 0; i < n; i++) { const h = r.range(0.025, 0.055); book(b, r, r.range(0.15, 0.22), h, r.range(0.21, 0.3), modern, r.range(-0.02, 0.02), y, 0, r.range(-0.3, 0.3)); y += h; } }
export function openbook(b, r, s = 1) {
  b.box(P(0x4a2018, 0.6), 0.44 * s, 0.01, 0.3 * s, 0, 0, 0, { cls: 0, bevel: 0 });
  sheet(b, 'openbook', (u, v) => [(u - 0.5) * 0.42 * s, 0.012 + 0.025 * s * Math.sin(Math.abs(u - 0.5) * 2 * 2.6), (0.5 - v) * 0.28 * s], fine() ? 8 : 2, 1);
}
export function cards(b, r, n = 7) {
  for (let i = 0; i < n; i++) b.at((i - n / 2) * 0.075, 0.003 + i * 0.001, r.range(-0.02, 0.02), r.range(-0.15, 0.15), () => lay(b, i % 3 ? 'card' : 'cardback', 0.063, 0.088));
  b.box(P(0xd0ccc0, 0.8), 0.063, 0.018, 0.088, n * 0.04 + 0.05, 0, 0.05, { cls: 0 }); lay(b, 'cardback', 0.063, 0.088, n * 0.04 + 0.05, 0.019, 0.05);
}

// A run of books on a shelf, facing +z.
export function shelfrow(b, r, w, h, d, x, y, z, modern = false) {
  const name = modern ? 'spines3' : r() < 0.5 ? 'spines' : 'spines2', full = h * aspect(name);
  const n = fine() > 1 ? Math.max(2, Math.round(w / 0.22)) : fine() ? 2 : 1;
  let u = r() * 0.3;
  for (let i = 0; i < n; i++) {
    const sw = w / n, du = Math.min(1, sw / full); if (u + du > 1) u = 0;
    const hh = h * (n > 2 ? r.range(0.82, 1) : 1), dz = n > 2 ? r.range(-0.03, 0.01) : 0, cx = x - w / 2 + (i + 0.5) * sw;
    pic(b, name, sw, hh, cx, y, z + dz, { sub: [u, 0.12, u + du, 1], k: modern ? 0.8 : 0.62 });
    if (fine()) b.box(P(0x3a3028, 0.95), sw - 0.004, 0.01, d, cx, y + hh - 0.012, z + dz - d / 2 - 0.002, { cls: 0, bevel: 0 });
    u += du;
  }
}
// Bookcase with plinth, cornice and cupboards below.
export function bookcase(b, r, o = {}) {
  const w = o.w || 1.6, h = o.h || 2.4, d = o.d || 0.38, mat = o.mat || (o.modern ? M.oak : M.walnut), base = o.modern ? 0.08 : 0.7;
  b.box(mat, w, h, 0.03, 0, 0, -d / 2 + 0.015, { k: 0.5 });
  for (const s of [-1, 1]) b.box(mat, 0.05, h, d, s * (w / 2 - 0.025), 0, 0);
  b.box(mat, w + 0.08, 0.08, d + 0.06, 0, h, 0.02); if (fine()) b.box(mat, w + 0.03, 0.05, d + 0.03, 0, h - 0.05, 0.01);
  b.box(mat, w, base, d, 0, 0, 0);
  if (!o.modern && fine()) for (const s of [-1, 1]) { frame(b, mat, w / 2 - 0.24, base - 0.3, 0.04, 0.02, s * w / 4, base / 2 + 0.02, d / 2); b.box(brass(), 0.02, 0.02, 0.03, s * 0.06, base * 0.6, d / 2 + 0.015); }
  const rows = Math.max(2, Math.round((h - base) / 0.36)), rh = (h - base - 0.04) / rows;
  for (let i = 0; i < rows; i++) {
    const y = base + i * rh; b.box(mat, w - 0.08, 0.03, d, 0, y, 0);
    const iw = w - 0.1, gap = r() < 0.25 ? r.range(0.2, 0.4) : 0, left = r() < 0.5;
    shelfrow(b, r, iw - gap, rh - 0.07, d * 0.65, (left ? 1 : -1) * gap / 2, y + 0.03, d / 2 - 0.05, o.modern);
    if (gap && fine()) b.at((left ? -1 : 1) * (iw / 2 - gap / 2), y + 0.03, 0.02, H, () => books(b, r, o.modern, 3));
  }
}

export function globe(b, r) {
  lathe(b, M.walnut, [[0.26, 0], [0.26, 0.04], [0.08, 0.1], [0.05, 0.3], [0.08, 0.4], [0.04, 0.5], [0.04, 0.72], [0.07, 0.74], [0, 0.76]]);
  b.push(0, 1.05, 0, r() * 6, 0, 0.4);
  const R = 0.28; sheet(b, 'globe', (s, t) => { const a = s * PI * 2, e = (t - 0.5) * PI * 0.999; return [Math.sin(a) * Math.cos(e) * R, Math.sin(e) * R, Math.cos(a) * Math.cos(e) * R]; }, seg(28, 12), seg(16, 8), { smooth: true });
  ring(b, brass(), 0.31, 0.012, 0, 0, 0, { n: seg(32, 12) }); b.pop();
  ring(b, M.walnut, 0.36, 0.03, 0, 1.05, 0, { flat: true });
}

// Desktop computer of the nineties.
export function crt(b, r, scr) {
  const c = P(0xb8b09a, 0.55), dk = P(0x8a8474, 0.6);
  soft(b, c, 0.44, 0.12, 0.42, 0, 0, 0, { r: 0.01, n: 2 }); b.box(black(), 0.15, 0.015, 0.01, 0.1, 0.07, 0.21);
  b.cyl(dk, 0.12, 0.03, 0, 0.12, 0, { n: 12 });
  soft(b, c, 0.4, 0.36, 0.16, 0, 0.15, 0.1, { r: 0.015, n: 3 });
  b.push(0, 0.33, 0.02, 0, -H); b.cyl(c, 0.2, 0.3, 0, 0, 0, { r2: 0.12, n: 4, ry: 0 }); b.pop();
  b.box(dk, 0.35, 0.28, 0.01, 0, 0.2, 0.178, { bevel: 0 });
  sheet(b, scr, (s, t) => [(s - 0.5) * 0.32, 0.215 + t * 0.25, 0.186 + 0.012 * Math.sin(s * PI) * Math.sin(t * PI)], fine() ? 4 : 1, fine() ? 4 : 1, { mode: 'glow', k: 0.8 });
  b.box(c, 0.44, 0.025, 0.16, 0, 0, 0.36); lay(b, 'keys', 0.42, 0.14, 0, 0.027, 0.36);
  if (fine()) { b.box(P(0x203050, 1), 0.2, 0.004, 0.18, 0.36, 0, 0.34, { cls: 4 }); soft(b, c, 0.06, 0.03, 0.1, 0.36, 0.004, 0.34, { r: 0.014 }); }
}
// Equipment rack.
export function servers(b, r, i = r.int(0, 3)) {
  const c = P(0x24272c, 0.45, 0.5);
  b.box(c, 0.7, 2.1, 0.98, 0, 0, -0.01);
  for (const s of [-1, 1]) b.box(P(0x3a3e44, 0.4, 0.6), 0.04, 2.1, 0.05, s * 0.33, 0, 0.5);
  b.box(c, 0.7, 0.06, 0.05, 0, 2.04, 0.5); b.box(c, 0.7, 0.08, 0.05, 0, 0, 0.5);
  pic(b, `rack${i % 4}`, 0.62, 1.96, 0, 0.08, 0.485, { mode: 'led', flip: r() < 0.5 });
}
// Lit sign or screen in a housing.
export function screenbox(b, name, w, h, x, y, z, ry = 0, o = {}) {
  h ||= w / aspect(name);
  b.at(x, y, z, ry, () => {
    b.box(o.mat || P(0x1a1a1c, 0.5, 0.3), w + 0.08, h + 0.08, o.d || 0.08, 0, -h / 2 - 0.04, -(o.d || 0.08) / 2);
    pic(b, name, w, h, 0, -h / 2, 0.004, { mode: o.mode ?? 'glow', k: o.k ?? 0.8 });
    if (o.two) { b.push(0, 0, -(o.d || 0.08) - 0.004, PI); pic(b, name, w, h, 0, -h / 2, 0, { mode: o.mode ?? 'glow', k: o.k ?? 0.8 }); b.pop(); }
    if (o.hang) for (const s of [-0.35, 0.35]) b.rod(iron(), [s * w, h / 2, -0.04], [s * w, h / 2 + o.hang, -0.04], 0.012, { n: 4 });
  });
}
export function wallclock(b, x, y, z, ry, r = 0.2) {
  b.at(x, y, z, ry, () => { cylz(b, P(0x2a2420, 0.4), r * 1.1, 0.06, 0, 0, 0.03, { n: 20 }); disc(b, 'clock', r, 0, 0, 0.064); });
}
// Instrument panel in a steel case.
export function panel(b, name, w = 1.6, h = 1.1, y = 0.85, o = {}) {
  b.box(o.mat || P(0x5a605a, 0.5, 0.4), w + 0.08, h + 0.08, 0.14, 0, y - 0.04, 0);
  pic(b, name, w, h, 0, y, 0.074, { mode: o.mode || 'led' });
}
