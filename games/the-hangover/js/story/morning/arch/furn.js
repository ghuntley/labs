// Furniture and fittings. Each takes the kit first; pieces face +Z before rotation.
import { arch } from './kit.js';
import { fuzz } from './green.js';
import { SERIF } from './art.js';

const PI = Math.PI;
// Footprints for the cheap stand-ins used on the lowest tier: [w, h, d, colour].
const LOW = {
  sofa: [3.3, 0.8, 1.05, '#a89c8c'], sofa2: [2.4, 0.8, 0.95, '#a89c8c'], armchair: [0.84, 0.8, 0.8, '#a89c8c'], wingchair: [0.8, 1.1, 0.8, '#5a3420'], dchair: [0.48, 0.9, 0.48, '#806850'],
  stool: [0.4, 0.78, 0.4, '#5a3420'], cchair: [0.44, 0.8, 0.44, '#403830'], wchair: [0.42, 0.9, 0.42, '#eeeeee'], ochair: [0.5, 1, 0.5, '#333333'], schair: [0.66, 0.75, 0.48, '#b48a5c'],
  lounger: [0.64, 0.4, 1.9, '#eeeeee'], bench: [1.5, 0.48, 0.5, '#a89c8c'], pew: [3, 0.9, 0.5, '#eeeeee'], ctable: [1.6, 0.45, 1.6, '#3e2618'], stable: [0.55, 0.6, 0.55, '#3e2618'],
  rtable: [1.2, 0.76, 1.2, '#dddddd'], banquet: [1.6, 0.76, 1.6, '#eeeeee'], nstand: [0.6, 0.6, 0.48, '#3e2618'], dresser: [2, 0.87, 0.5, '#3e2618'], console: [1.8, 0.85, 0.48, '#3e2618'],
  desk: [2, 0.79, 0.95, '#3e2618'], bed: [2.1, 0.62, 2.3, '#eeeeee'], bedframe: [2.1, 0.3, 2.3, '#3e2618'], headboard: [4.2, 3, 0.1, '#a89c8c'], piano: [1.5, 1, 2, '#111111'],
  tub: [1, 0.6, 2, '#eeeeee'], gurney: [1.9, 0.85, 0.7, '#6688aa'], hbed: [1, 0.72, 2.1, '#dddddd'], cart: [1.2, 1.6, 0.6, '#999999'], laundry: [1.1, 1, 0.7, '#8888aa'], crate: [1, 1, 1, '#b48a5c'],
  pump: [0.5, 2.2, 1, '#dddddd'], podium: [0.9, 1.1, 0.55, '#3e2618'], column: [1, 8, 1, '#e6e0d6'], emperor: [0.5, 2, 0.4, '#e6e0d6'], muse: [0.5, 2, 0.4, '#e6e0d6'],
  palm: [0.5, 8, 0.5, '#8a7864'], palm2: [0.35, 13, 0.35, '#8a7864'], tree: [3, 6, 3, '#4c6a2a'], cypress: [1.4, 7, 1.4, '#3c5a2a'], bush: [1.2, 0.9, 1.2, '#4c6a2a'], plant: [0.5, 1.6, 0.5, '#4c6a2a'],
  umbrella: [2.6, 0.2, 2.6, '#e8d040', 2.2], toilet: [0.4, 0.5, 0.6, '#eeeeee'], wheelchair: [0.6, 0.9, 0.7, '#333333'], topiary: [0.7, 1.9, 0.7, '#4c6a2a'], urn: [0.9, 1, 0.9, '#e6e0d6'],
};

// Place a kit piece, with a block stand-in when the kit is not loaded.
export function put(k, name, x, z, ry = 0, slots, s = 1, y = 0) {
  const L = LOW[name], sc = Array.isArray(s) ? s : [s, s, s];
  if (k.piece(name, x, y, z, ry, slots || {}, s)) { if (L && y === 0 && L[1] < 3 && !k.noAO) k.ao(x, z, L[0] * sc[0], L[2] * sc[2], 0.45, ry); return; }
  if (L) k.box(k.c(L[3], 'matte'), L[0] * sc[0], L[1] * sc[1], L[2] * sc[2], x, y + (L[4] || 0), z, { ry, b: 0 });
  if (name === 'palm' || name === 'palm2') k.ball(k.c('#4c6a2a', 'matte'), 2 * sc[0], x, y + L[1] * sc[1], z, [1, 0.4, 1], 6);
}
export const on = (k, name, x, y, z, ry = 0, slots, s = 1) => put(k, name, x, z, ry, slots, s, y);

// Framed picture on a wall (in a wall frame, facing +Z).
export function picture(k, cell, w, h, x, y, o = {}) {
  const f = o.frame || k.m('gold'), t = o.t || 0.05;
  k.box(f, w + t * 2, h + t * 2, 0.04, x, y - h / 2 - t, 0.02, 0.012);
  if (o.mat) k.quad(k.c('#f2eee6', 'matte'), w, h, x, y - h / 2, 0.042);
  const i = o.mat ? 0.82 : 1; k.pic(cell, w * i, h * i, x, y, 0.045, 0, { glow: o.glow });
}
export function mirror(k, w, h, x, y, o = {}) {
  k.box(o.frame || k.m('gold'), w + 0.1, h + 0.1, 0.04, x, y - h / 2 - 0.05, 0.02, 0.015);
  k.quad(k.m('mirror'), w, h, x, y - h / 2, 0.043);
}
export function tv(k, w, x, y, o = {}) {
  const h = w * 0.57; k.box(k.c('#111111', 'gloss'), w + 0.04, h + 0.04, 0.06, x, y - h / 2 - 0.02, 0.04, 0.01);
  if (o.on !== false) k.pic(k.atlas.screen(o.kind || 'tv'), w, h, x, y, 0.072, 0, { glow: 1 }); else k.quad(k.c('#0a0c10', 'gloss'), w, h, x, y - h / 2, 0.072);
}
export function sign(k, str, w, h, x, y, z = 0.02, o = {}) {
  const px = o.px || [512, Math.max(48, Math.round(512 * h / w / 8) * 8)];
  if (px[1] > 512) { px[0] = Math.round(px[0] * 512 / px[1]); px[1] = 512; }
  const cell = k.atlas.sign(str, { w: px[0], h: px[1], bg: o.bg, fg: o.fg, f: o.f, border: o.border, glow: o.neon ? o.fg : undefined, sub: o.sub, worn: o.worn, style: o.style, weight: o.weight, stroke: o.stroke });
  if (o.back !== false && o.bg !== null) k.box(o.back || k.c('#222222'), w + 0.04, h + 0.04, 0.05, x, y - h / 2 - 0.02, z - 0.03, 0.01);
  k.pic(cell, w, h, x, y, z, 0, { glow: o.lit });
}

// A closed door leaf set in a wall frame.
export function doorLeaf(k, w, h, x = 0, o = {}) {
  const m = o.m || k.m('wood_dark'), hd = o.handle || k.m('brass');
  k.box(m, w, h, 0.05, x, 0, 0, 0.008);
  if (o.panels !== false && !k.lite) for (const [y0, y1] of [[0.2, h * 0.42], [h * 0.5, h - 0.2]]) {
    const n = w > 0.8 ? 2 : 1;
    for (let i = 0; i < n; i++) { const pw = (w - 0.2) / n - 0.08, cx = x - w / 2 + 0.1 + (i + 0.5) * (w - 0.2) / n; for (const s of [1, -1]) k.box(o.inset || m, pw, y1 - y0, 0.015, cx, y0, s * 0.03, 0.006); }
  }
  const hx = x + (o.left ? -1 : 1) * (w / 2 - 0.08);
  for (const s of [1, -1]) { k.box(hd, 0.04, 0.16, 0.015, hx, 0.95, s * 0.032, 0.004); k.box(hd, 0.13, 0.022, 0.022, hx - (o.left ? -0.05 : 0.05), 1.03, s * 0.07, 0.006); k.box(hd, 0.02, 0.02, 0.05, hx, 1.03, s * 0.05, 0); }
}
// A fake door on a wall.
export function wallDoor(k, x, o = {}) {
  const w = o.w || 1, h = o.h || 2.2;
  k.at(x, 0, 0.03, 0, () => { k.frame(o.frame || k.m('wood_dark'), 0, 0, w, h, { d: 0.05, w: o.fw }); if (o.double) { doorLeaf(k, w / 2, h, -w / 4, o); doorLeaf(k, w / 2, h, w / 4, { ...o, left: true }); } else doorLeaf(k, w, h, 0, o); });
  if (o.num) sign(k, o.num, 0.22, 0.1, x + w / 2 + 0.3, 1.55, 0.03, { bg: '#2a2018', fg: '#e0c080', f: SERIF, px: [128, 64] });
}

// Shelving unit against a wall, filled with books, bottles or goods.
export function shelves(k, w, h, x = 0, o = {}) {
  const d = o.d || 0.35, m = o.m || k.m('wood_dark'), n = o.n || Math.round(h / 0.4), kind = o.kind || 'books', y0 = o.y0 || 0.08;
  k.box(o.backM || m, w, h, 0.02, x, 0, 0.01, 0);
  for (const s of [-1, 1]) k.box(m, 0.04, h, d, x + s * (w / 2 - 0.02), 0, d / 2, 0.006);
  const bays = Math.max(1, Math.round(w / 1.1));
  for (let i = 1; i < bays; i++) k.box(m, 0.03, h, d, x - w / 2 + w * i / bays, 0, d / 2, 0.005);
  const gap = (h - y0) / n;
  for (let j = 0; j <= n; j++) {
    const y = y0 + j * gap - (j === n ? 0.03 : 0); k.box(m, w, 0.03, d, x, y, d / 2, 0.005);
    if (j === n) continue;
    for (let i = 0; i < bays; i++) {
      const bw = w / bays - 0.06, cx = x - w / 2 + w * (i + 0.5) / bays;
      if (o.real && !k.lo && k.has('bottle')) {
        const cnt = Math.floor(bw / 0.13);
        for (let b = 0; b < cnt; b++) if (k.rand() < 0.85) k.piece(k.rand() < 0.6 ? 'bottle' : 'bottle2', cx - bw / 2 + 0.07 + b * 0.13, y + 0.03, d * 0.5 + k.rand.range(-0.04, 0.04), k.rand.range(-0.5, 0.5), { accent: k.c(k.rand.pick(BOTTLES), 'gloss') }, Math.min(1, (gap - 0.06) / 0.32));
      } else if (kind === 'books' && o.real3d && !k.lo) {
        let bx = cx - bw / 2; while (bx < cx + bw / 2 - 0.06) { const t = k.rand.range(0.025, 0.06), bh = Math.min(gap - 0.06, k.rand.range(0.2, 0.3)); if (k.rand() < 0.06) { bx += 0.12; continue; } k.box(k.c(k.rand.pick(BOOKS), 'matte'), t - 0.003, bh, 0.2, bx + t / 2, y + 0.03, d - 0.14, 0); bx += t; }
      } else k.pic(k.atlas.shelf(kind), bw, Math.min(gap - 0.05, bw / 3.2), cx, y + 0.03 + Math.min(gap - 0.05, bw / 3.2) / 2, d * 0.6, 0, { glow: o.lit });
    }
  }
}
export const BOTTLES = ['#2a4a1a', '#6a3a10', '#a8b8b0', '#3a1008', '#b07a20', '#182838', '#c8c0a0'];
export const BOOKS = ['#6a1e1a', '#1e3a2a', '#2a2a4a', '#8a6a3a', '#4a2a1a', '#a89878', '#3a3a3a', '#7a4a2a'];

// Kitchen or bar run of cabinets.
export function counter(k, w, x = 0, o = {}) {
  const h = o.h || 0.92, d = o.d || 0.62, body = o.body || k.m('wood_dark'), top = o.top || k.m('granite'), n = Math.max(1, Math.round(w / 0.6));
  k.box(k.c('#1a1a1a', 'matte'), w, 0.1, d - 0.08, x, 0, (d - 0.08) / 2, 0);
  k.box(body, w, h - 0.14, d - 0.03, x, 0.1, (d - 0.03) / 2, 0.005);
  k.box(top, w + 0.02, 0.04, d + 0.02, x, h - 0.04, d / 2, 0.01);
  if (!k.lite) for (let i = 0; i < n; i++) { const cw = w / n, cx = x - w / 2 + cw * (i + 0.5); k.box(o.door || body, cw - 0.015, h - 0.2, 0.02, cx, 0.13, d - 0.02, 0.006); k.box(o.handle || k.m('steel'), 0.015, 0.16, 0.025, cx + cw / 2 - 0.07, h - 0.3, d, 0.004); }
  if (o.upper) {
    k.box(body, w, 0.75, 0.35, x, 1.5, 0.175, 0.005);
    if (!k.lite) for (let i = 0; i < n; i++) { const cw = w / n; k.box(o.door || body, cw - 0.015, 0.72, 0.02, x - w / 2 + cw * (i + 0.5), 1.515, 0.36, 0.006); }
  }
}
export function rug(k, w, d, x, z, m, ry = 0, border) {
  k.at(x, 0, z, ry, () => { k.box(border || m, w, 0.012, d, 0, 0, 0, 0); if (border) k.box(m, w - 0.3, 0.016, d - 0.3, 0, 0, 0, 0); });
}
// Window dressing in a wall frame: curtains either side of an opening.
export function curtains(k, m, w, h, x = 0, o = {}) {
  const cw = o.cw || Math.min(0.9, w * 0.3), z = o.z ?? 0.12;
  k.rod(o.rod || k.m('brass'), [x - w / 2 - cw * 0.7, h + 0.05, z], [x + w / 2 + cw * 0.7, h + 0.05, z], 0.018);
  for (const s of [-1, 1]) k.drape(m, cw, h, x + s * (w / 2 + cw * 0.1), 0.02, z, { tie: o.tie, side: o.tie ? s : 0, amp: 0.045 });
  if (o.sheer) k.drape(o.sheer, w, h - 0.05, x, 0.03, z - 0.06, { amp: 0.025, folds: Math.round(w * 9) });
  if (o.valance) k.box(o.valance, w + cw * 1.4, 0.3, 0.08, x, h - 0.15, z + 0.06, 0.02);
}
export function blinds(k, w, h, x, y, o = {}) {
  const m = o.m || k.c('#d8dcd8'), n = k.lite ? 1 : Math.round(h / (o.vertical ? 0.1 : 0.06));
  if (k.lite) return k.quad(m, w, h, x, y, 0);
  if (o.vertical) for (let i = 0; i < n; i++) k.box(m, 0.09, h, 0.006, x - w / 2 + (i + 0.5) * w / n, y, 0, { ry: o.open ?? 0.9, b: 0 });
  else for (let i = 0; i < n; i++) k.box(m, w, 0.005, 0.05, x, y + i * h / n, 0, { rx: o.open ?? 0.6, b: 0 });
}
// Recessed downlight in a ceiling.
export function downlight(k, x, y, z, col = '#ffe2b8', kk = 3) { k.cyl(k.m('steel'), 0.09, 0.01, x, y - 0.012, z, { seg: 12 }); k.cyl(k.glow(col, kk), 0.065, 0.01, x, y - 0.016, z, { seg: 12 }); }
export function troffer(k, x, y, z, w = 1.2, d = 0.6, col = '#eef6ff', kk = 2.2) { k.box(k.c('#c8c8c8'), w + 0.06, 0.03, d + 0.06, x, y - 0.03, z, 0); k.box(k.glow(col, kk), w, 0.01, d, x, y - 0.036, z, 0); }
// Coffered ceiling.
export function coffers(k, m, x0, z0, x1, z1, y, nx, nz, o = {}) {
  const bw = o.bw || 0.3, dep = o.d || 0.25;
  k.in(o.layer ?? 'ceil', () => {
    k.floor(o.panel || m, x0, z0, x1, z1, y, true);
    for (let i = 0; i <= nx; i++) k.box(m, bw, dep, z1 - z0, x0 + (x1 - x0) * i / nx, y - dep, (z0 + z1) / 2, 0.02);
    for (let j = 0; j <= nz; j++) k.box(m, x1 - x0, dep, bw, (x0 + x1) / 2, y - dep, z0 + (z1 - z0) * j / nz, 0.02);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = x0 + (x1 - x0) * (i + 0.5) / nx, cz = z0 + (z1 - z0) * (j + 0.5) / nz, cw = (x1 - x0) / nx - bw, cd = (z1 - z0) / nz - bw;
      if (o.cove && !k.lite) { const g = k.glow(o.cove, o.k || 1.5); for (const s of [-1, 1]) { k.box(g, cw, 0.03, 0.04, cx, y - 0.06, cz + s * (cd / 2 - 0.03), 0); k.box(g, 0.04, 0.03, cd, cx + s * (cw / 2 - 0.03), y - 0.06, cz, 0); } }
      if (o.trim && !k.lo) for (const s of [-1, 1]) { k.box(o.trim, cw - 0.3, 0.02, 0.04, cx, y - 0.02, cz + s * (cd / 2 - 0.17), 0); k.box(o.trim, 0.04, 0.02, cd - 0.3, cx + s * (cw / 2 - 0.17), y - 0.02, cz, 0); }
      if (o.lights) downlight(k, cx, y, cz, o.lights);
    }
  });
}
export function sconce(k, x, y, o = {}) {
  if (!k.piece('sconce', x, y, 0, 0, { shade: k.glow(o.col || '#ffd9a8', o.k || 1.8) })) k.box(k.glow('#ffd9a8', 1.5), 0.15, 0.22, 0.1, x, y - 0.1, 0.08);
  k.atlas.halo(x, y + 0.1, 0.015, 1.3, 1.8, o.col || '#ffc890', 0.35, 0, 0);
}
export function lamp(k, x, y, z, o = {}) {
  const name = o.kind || 'lamp', lit = o.lit ?? true;
  if (!k.piece(name, x, y, z, 0, { shade: lit ? k.glow(o.col || '#ffdcb0', o.k || 1.3) : k.c(o.shade || '#e8e0d0', 'cloth') }, o.s || 1) && !k.lite) k.cyl(k.glow('#ffdcb0', 1.2), 0.18, 0.25, x, y + 0.36, z);
  if (o.power) k.light([x, y + (name === 'flamp' ? 1.5 : 0.55) * (o.s || 1), z], o.light || '#ffc890', o.power, o.range || 6, { pri: o.pri });
}

// Balustrade between two points.
export function balustrade(k, x0, z0, x1, z1, y = 0, o = {}) {
  const m = o.m || k.m('limestone'), L = Math.hypot(x1 - x0, z1 - z0), h = o.h || 1;
  k.at(x0, y, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
    k.box(m, L, 0.14, 0.3, L / 2, 0, 0, 0.02); k.box(m, L, 0.12, 0.32, L / 2, h - 0.12, 0, 0.02);
    const n = Math.floor(L / (o.gap || 0.3));
    if (k.lite || !k.has('baluster')) k.box(m, L, h - 0.26, 0.08, L / 2, 0.14, 0, 0);
    else for (let i = 0; i < n; i++) k.piece('baluster', (i + 0.5) * L / n, 0.14, 0, 0, { stone: m }, [1.1, (h - 0.26) / 0.7, 1.1]);
    const p = Math.max(1, Math.round(L / 4)); for (let i = 0; i <= p; i++) k.box(m, 0.36, h + 0.04, 0.36, L * i / p, 0, 0, 0.02);
  });
}
export function railing(k, x0, z0, x1, z1, o = {}) {
  const m = o.m || k.m('iron'), h = o.h || 1.05, y = o.y || 0, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / (o.gap || 1.5)));
  k.rod(m, [x0, y + h, z0], [x1, y + h, z1], 0.025);
  for (let r = 1; r <= (o.rails ?? 1); r++) k.rod(m, [x0, y + h * r / ((o.rails ?? 1) + 1), z0], [x1, y + h * r / ((o.rails ?? 1) + 1), z1], 0.012, 4);
  for (let i = 0; i <= n; i++) { const t = i / n; k.rod(m, [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], [x0 + (x1 - x0) * t, y + h, z0 + (z1 - z0) * t], 0.022); }
  if (o.pickets && !k.lo) { const c = Math.floor(L / 0.14); for (let i = 0; i < c; i++) { const t = (i + 0.5) / c; k.box(m, 0.015, h, 0.015, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0); } }
}
export function picketFence(k, x0, z0, x1, z1, o = {}) {
  const m = o.m || k.c('#f2f0ea'), L = Math.hypot(x1 - x0, z1 - z0), h = o.h || 0.9;
  k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
    for (const y of [0.25, h - 0.25]) k.box(m, L, 0.07, 0.03, L / 2, y, -0.02, 0);
    if (k.lite) return k.box(m, L, h, 0.03, L / 2, 0, 0, 0);
    const n = Math.floor(L / 0.16); for (let i = 0; i < n; i++) k.ext(m, [[-0.04, 0], [0.04, 0], [0.04, h - 0.06], [0, h], [-0.04, h - 0.06]], 0.02, (i + 0.5) * L / n, 0, 0, { key: 'picket' + h });
  });
}
export function hedge(k, x0, z0, x1, z1, h = 1.2, w = 1) {
  const L = Math.hypot(x1 - x0, z1 - z0), m = k.m('hedge');
  k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
    k.box(m, L, h, w, 0, 0, 0, { b: Math.min(0.12, h / 4, w / 4), seg: 2 });
    fuzz(k, L - 0.2, h, w);
  });
}
export function stairs(k, m, w, n, rise, run, x, y, z, ry = 0) { k.at(x, y, z, ry, () => { for (let i = 0; i < n; i++) k.box(m, w, rise * (i + 1), run, 0, 0, -(i + 0.5) * run, 0.01); }); }

// Arched opening surround on a facade.
export function archway(k, m, w, h, x, y = 0, o = {}) {
  const t = o.t || 0.3, outer = arch(w + t * 2, h + t, 12), inner = arch(w, h, 12).map(p => [p[0], p[1] + 0.001]);
  k.ext(m, outer, o.d || 0.3, x, y, 0, { holes: [inner], front: true, key: `arch${w},${h},${t},${o.d || 0.3}` });
  if (o.fill) k.ext(o.fill, arch(w, h, 12), 0.02, x, y, 0.01, { key: `archf${w},${h}` });
  if (o.key !== false) k.box(m, t * 0.9, t * 1.3, (o.d || 0.3) + 0.06, x, y + h - 0.05, (o.d || 0.3) / 2, 0.02);
}

// ---- small clutter
export function scatter(k, n, [x0, z0, x1, z1], fn, avoid) {
  const N = Math.round(n * (k.lite ? 0 : k.lo ? 0.5 : 1));
  for (let i = 0, tries = 0; i < N && tries < N * 6; tries++) { const x = k.rand.range(x0, x1), z = k.rand.range(z0, z1); if (avoid?.(x, z)) continue; fn(x, z, i++); }
}
export function bottle(k, x, y, z, lying, col) {
  const c = k.c(col || k.rand.pick(BOTTLES), 'gloss'), name = k.rand() < 0.7 ? 'bottle' : 'bottle2';
  if (!k.piece(name, x, y + (lying ? 0.042 : 0), z, k.rand() * 6.28, { accent: c }, 1, lying ? PI / 2 : 0) && !k.lite) k.cyl(c, 0.04, 0.3, x, y, z);
}
export function can(k, x, y, z, lying, col) { k.piece('can', x, y + (lying ? 0.033 : 0), z, k.rand() * 6.28, { accent: k.c(col || k.rand.pick(['#c02020', '#2050b0', '#c0c0c0', '#208040', '#d0a020']), 'metal') }, 1, lying ? PI / 2 : 0); }
export function cup(k, x, y, z, col = '#c82020', lying) { k.lathe(k.c(col, 'gloss'), [[0, 0], [0.03, 0], [0.045, 0.12], [0.042, 0.12], [0.028, 0.005], [0, 0.005]], x, y + (lying ? 0.04 : 0), z, { key: 'cup', seg: 10, ry: k.rand() * 6, rx: lying ? 1.45 : 0 }); }
export function papers(k, n, area, y = 0.005) { scatter(k, n, area, (x, z) => k.box(k.c(k.rand.pick(['#f4f0e8', '#e8e4d8', '#f0e0b0']), 'matte'), 0.21, 0.003, 0.29, x, y + k.rand() * 0.004, z, { ry: k.rand() * 6, b: 0 })); }
export function chips(k, x, y, z, n = 8) { for (let i = 0; i < n; i++) { const c = k.c(k.rand.pick(['#b02020', '#2040a0', '#208040', '#202020', '#e0e0e0']), 'gloss'), h = k.rand.int(1, 8); k.cyl(c, 0.02, h * 0.004, x + k.rand.range(-0.15, 0.15), y, z + k.rand.range(-0.15, 0.15), { seg: 10 }); } }
export function cards(k, x, y, z, n = 10, r = 0.3) { for (let i = 0; i < n; i++) k.box(k.c(i % 3 ? '#f8f8f4' : '#a02030', 'satin'), 0.063, 0.002, 0.088, x + k.rand.range(-r, r), y + i * 0.0006, z + k.rand.range(-r, r), { ry: k.rand() * 6, b: 0 }); }
export function pizzaBox(k, x, y, z, ry = 0, open) {
  k.at(x, y, z, ry, () => { const c = k.c('#c8a880', 'matte'); k.box(c, 0.42, 0.045, 0.42, 0, 0, 0, 0.004); if (open) { k.cyl(k.c('#d8a040', 'matte'), 0.18, 0.012, 0, 0.045, 0); for (let i = 0; i < 7; i++) k.cyl(k.c('#a02a18'), 0.025, 0.004, Math.sin(i) * 0.1 * (i % 2 + 0.4), 0.057, Math.cos(i * 1.7) * 0.1, { seg: 8 }); k.box(c, 0.42, 0.42, 0.01, 0, 0.04, -0.21, { rx: -0.25, b: 0 }); } else k.box(k.c('#b02a20'), 0.2, 0.002, 0.08, 0, 0.045, 0, 0); });
}
export function cardboard(k, x, y, z, w = 0.5, h = 0.4, d = 0.4, ry = 0) { k.at(x, y, z, ry, () => { k.box(k.m('cardboard'), w, h, d, 0, 0, 0, 0.008); k.box(k.c('#c8b088', 'gloss'), w + 0.004, 0.003, 0.06, 0, h, 0, 0); }); }
export function books(k, x, y, z, n = 3) { let yy = y; for (let i = 0; i < n; i++) { const t = k.rand.range(0.03, 0.05); k.box(k.c(k.rand.pick(BOOKS), 'matte'), 0.24, t, 0.17, x, yy, z, { ry: k.rand.range(-0.3, 0.3), b: 0.004 }); yy += t; } }
export function confetti(k, n, area, y = 0.006) { scatter(k, n, area, (x, z) => k.box(k.c(k.rand.pick(['#e83a5a', '#f0c030', '#30a0e0', '#50c070', '#f0f0f0'])), 0.025, 0.002, 0.025, x, y, z, { ry: k.rand() * 3, b: 0 })); }
export function stringLights(k, a, b, sag = 0.4, n = 16, col = '#ffd090') {
  const P = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
  if (k.lite) return; k.tube(k.c('#222222'), Array.from({ length: 9 }, (_, i) => P(i / 8 * n)), 0.006, { seg: 3 });
  for (let i = 1; i < n; i++) { const p = P(i); k.ball(k.glow(col, 3), 0.03, p[0], p[1] - 0.04, p[2], null, 6); }
}
export function clock(k, x, y) { k.cyl(k.c('#222222'), 0.18, 0.04, x, y, 0, { rx: PI / 2, seg: 20 }); k.cyl(k.c('#f4f4f0'), 0.16, 0.01, x, y, 0.035, { rx: PI / 2, seg: 20 }); k.box(k.c('#111111'), 0.012, 0.12, 0.005, x, y, 0.048, { rz: -1, b: 0 }); k.box(k.c('#111111'), 0.015, 0.08, 0.005, x, y, 0.048, { rz: 2, b: 0 }); }
export function monitor(k, x, y, z, ry = 0, kind = 'pc') { k.at(x, y, z, ry, () => { if (!k.piece('monitor', 0, 0, 0)) k.box(k.c('#111111'), 0.55, 0.34, 0.03, 0, 0.12, 0); k.pic(k.atlas.screen(kind), 0.52, 0.31, 0, 0.29, 0.018, 0, { glow: 1 }); }); }
export function vent(k, w, h, x, y, z = 0) { k.box(k.c('#202224', 'matte'), w, h, 0.02, x, y, z, 0); if (k.lite) return; const n = Math.floor(h / 0.07); for (let i = 0; i < n; i++) k.box(k.m('steel'), w, 0.01, 0.06, x, y + 0.03 + i * 0.07, z + 0.02, { rx: 0.6, b: 0 }); }

// ---- more fittings
// A plain table with four legs.
export function table(k, w, d, h, x, z, ry = 0, o = {}) {
  const top = o.top || k.m('wood_light'), leg = o.leg || top;
  k.at(x, 0, z, ry, () => {
    k.box(top, w, 0.04, d, 0, h - 0.04, 0, 0.01);
    if (o.cloth) { k.box(o.cloth, w + 0.04, o.drop || 0.3, d + 0.04, 0, h - (o.drop || 0.3) + 0.005, 0, 0.01); }
    else k.box(leg, w - 0.12, 0.08, d - 0.12, 0, h - 0.12, 0, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(leg, 0.05, h - 0.04, 0.05, a * (w / 2 - 0.07), 0, b * (d / 2 - 0.07), 0.005);
    if (!k.noAO) k.ao(0, 0, w, d, 0.35);
  });
}
// A real window in an opening of the current wall frame: glazing, and optionally curtains or blinds.
export function win(k, x, y, w, h, o = {}) {
  const fr = o.frame || k.c('#f0ece4');
  k.glazing(w, h, x, y, -0.1, { frame: fr, n: o.n || Math.max(1, Math.round(w / 1.1)), rows: o.rows || 1, t: o.t || 0.05, glass: o.glass });
  if (o.curtain) curtains(k, o.curtain, w, o.ch || y + h + 0.15, x, { z: 0.14, cw: o.cw, tie: o.tie, sheer: o.sheer, valance: o.valance });
  if (o.blinds) k.at(0, 0, -0.03, 0, () => blinds(k, w - 0.04, h * (o.drop || 1), x, y + h * (1 - (o.drop || 1)), { vertical: o.blinds === 'v', open: o.open, m: o.bm }));
}
// A bright fake window for rooms with nothing modelled outside.
export function fakeWin(k, x, y, w, h, o = {}) {
  k.box(o.frame || k.c('#f0ece4'), w + 0.12, h + 0.12, 0.03, x, y - 0.06, 0.015, 0);
  k.quad(k.glow(o.col || '#e8f0ff', o.k || 1.6), w, h, x, y, 0.032);
  k.glazing(w, h, x, y, 0.05, { frame: o.frame || k.c('#f0ece4'), glass: false, n: o.n || 2, rows: o.rows || 1 });
}
export function plate(k, x, y, z, food) {
  k.lathe(k.c('#f4f2ee', 'gloss'), [[0, 0], [0.08, 0], [0.13, 0.02], [0.125, 0.022], [0.08, 0.008], [0, 0.008]], x, y, z, { key: 'plate', seg: 14 });
  if (food) k.ball(k.c(food, 'matte'), 0.06, x, y + 0.02, z, [1, 0.4, 1], 8);
}
export function tumbler(k, x, y, z, col = '#f0a020') { k.cyl(k.c(col, 'gloss'), 0.03, 0.1, x, y, z, { r2: 0.037, seg: 10 }); }
export function mug(k, x, y, z, col = '#f4f0f0') { k.cyl(k.c(col, 'gloss'), 0.042, 0.1, x, y, z, { seg: 10 }); k.box(k.c(col, 'gloss'), 0.03, 0.06, 0.012, x + 0.055, y + 0.02, z, 0); }
export function candle(k, x, y, z, h = 0.15) { k.cyl(k.c('#f0e8d8', 'matte'), 0.03, h, x, y, z, { seg: 8 }); k.ball(k.glow('#ffb050', 4), 0.012, x, y + h + 0.02, z, [1, 1.8, 1], 6); }
// Filing cabinet against a wall.
export function files(k, x, n = 4, o = {}) {
  const m = o.m || k.m('painted_metal', '#8a8e90'), h = n * 0.34;
  k.box(m, 0.48, h, 0.6, x, 0, 0.3, 0.008);
  for (let i = 0; i < n; i++) { k.box(m, 0.44, 0.31, 0.02, x, i * 0.34 + 0.015, 0.605, 0.005); k.box(k.m('chrome'), 0.14, 0.02, 0.03, x, i * 0.34 + 0.2, 0.625, 0); k.box(k.c('#f0f0e8'), 0.08, 0.04, 0.005, x, i * 0.34 + 0.25, 0.617, 0); }
}
// Industrial steel racking filled with boxes.
export function rack(k, w, h, d, x, z, ry = 0, o = {}) {
  const m = o.m || k.c('#3a5a8a'), sh = o.shelf || k.c('#c86a20');
  k.at(x, 0, z, ry, () => {
    const bays = Math.max(1, Math.round(w / 1.5)), n = o.n || Math.max(2, Math.round(h / 0.6));
    for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) k.box(m, 0.06, h, 0.06, -w / 2 + w * i / bays, 0, s * d / 2, 0);
    for (let j = 0; j < n; j++) {
      const y = 0.12 + j * (h - 0.3) / n; k.box(sh, w, 0.06, d, 0, y, 0, 0.005);
      if (o.empty) continue;
      for (let bx = -w / 2 + 0.1; bx < w / 2 - 0.4;) {
        const bw = k.rand.range(0.35, 0.6), bh = Math.min((h - 0.3) / n - 0.1, k.rand.range(0.25, 0.45));
        if (k.rand() < 0.85) { if (o.fill) o.fill(bx + bw / 2, y + 0.06, bw, bh); else cardboard(k, bx + bw / 2, y + 0.06, k.rand.range(-0.05, 0.05), bw - 0.03, bh, d * 0.8, k.rand.range(-0.05, 0.05)); }
        bx += bw;
      }
    }
    k.ao(0, 0, w, d, 0.4);
  });
}
// Ceiling fan that turns.
export function fan(k, x, y, z, col = '#6a4a30') {
  if (k.lite) return;
  k.cyl(k.m('brass'), 0.02, 0.35, x, y - 0.35, z);
  const f = k.object(() => { k.cyl(k.m('brass'), 0.12, 0.12, 0, -0.06, 0); for (let i = 0; i < 5; i++) k.at(0, 0, 0, i * PI * 0.4, () => k.box(k.c(col), 0.14, 0.012, 0.6, 0, 0, 0.42, { rz: 0.15, b: 0 })); });
  f.position.set(...k.world(x, y - 0.38, z)); k.add(f); k.tick(dt => { f.rotation.y += dt * 3; });
}
// A rolling garment rack.
export function garments(k, w, x, z, ry, cols = ['#1c1c22', '#2a2e3a', '#3a3a3a', '#e8e8e8']) {
  k.at(x, 0, z, ry, () => {
    const m = k.m('chrome'); for (const s of [-1, 1]) { k.cyl(m, 0.015, 1.75, s * w / 2, 0.05, 0); k.box(m, 0.03, 0.03, 0.5, s * w / 2, 0.06, 0, 0); }
    k.rod(m, [-w / 2, 1.8, 0], [w / 2, 1.8, 0], 0.015);
    const n = Math.floor(w / 0.16); for (let i = 0; i < n; i++) { const c = k.c(cols[i % cols.length], 'cloth'); if (!k.piece('suit', -w / 2 + 0.12 + i * (w - 0.24) / (n - 1), 1.8, 0, PI / 2 + k.rand.range(-0.15, 0.15), { cloth: c })) k.box(c, 0.1, 0.8, 0.45, -w / 2 + 0.12 + i * 0.16, 0.9, 0, 0); }
  });
}
// Whiteboard or noticeboard content is passed as a cell.
export function board(k, cell, w, h, x, y, o = {}) {
  const fr = o.frame || k.m('brushed_metal');
  k.box(fr, w + 0.06, h + 0.06, 0.03, x, y - h / 2 - 0.03, 0.015, 0.005); k.pic(cell, w, h, x, y, 0.033, 0, { glow: o.glow });
  if (o.tray !== false) k.box(fr, w, 0.02, 0.08, x, y - h / 2 - 0.05, 0.05, 0);
}
export function extinguisher(k, x, y = 0.9) { k.cyl(k.c('#c01818', 'gloss'), 0.08, 0.45, x, y, 0.1, { seg: 10 }); k.box(k.c('#111111'), 0.04, 0.1, 0.12, x, y + 0.45, 0.1, 0); }
export function radiator(k, w, x) { for (let i = 0; i < w / 0.08; i++) k.box(k.c('#e0dcd4'), 0.05, 0.6, 0.1, x - w / 2 + i * 0.08, 0.15, 0.1, 0.01); }
// Hanging pendant or bare bulb.
export function pendant(k, x, y, z, o = {}) {
  const drop = o.drop || 0.6; k.cyl(k.c('#222222'), 0.006, drop, x, y - drop, z, { seg: 4 });
  k.lathe(o.m || k.m('brass'), [[0.2, 0], [0.16, 0.1], [0.05, 0.2], [0.02, 0.24]], x, y - drop - 0.22, z, { key: 'pend', seg: 14 });
  k.ball(k.glow(o.col || '#ffd8a0', 3), 0.05, x, y - drop - 0.2, z, null, 8);
  if (o.power) k.light([x, y - drop - 0.3, z], o.col || '#ffd8a0', o.power, o.range || 7);
}
export function stack(k, x, y, z, n, col, w = 0.3, d = 0.22, t = 0.03) { for (let i = 0; i < n; i++) k.box(k.c(Array.isArray(col) ? col[i % col.length] : col, 'matte'), w, t, d, x, y + i * t, z, { ry: k.rand.range(-0.1, 0.1), b: 0 }); }
