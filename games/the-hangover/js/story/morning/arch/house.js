// Exteriors of houses and small buildings. Facades are drawn in the current frame, facing +Z.
import * as F from './furn.js';
import * as G from './green.js';
import { arch } from './kit.js';

const PI = Math.PI;

// A painted window seen from outside: glass, curtains, a hint of interior.
export function pane(k, i = 0, lit = k.night) {
  return k.atlas.cell(`pane${i % 4}${lit ? 'l' : ''}`, 96, 128, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, w * 0.4, h);
    if (lit) { g.addColorStop(0, '#ffd890'); g.addColorStop(1, '#c88040'); } else { g.addColorStop(0, '#8a9aa8'); g.addColorStop(0.45, '#3a444c'); g.addColorStop(1, '#20262a'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = lit ? 'rgba(120,60,20,.35)' : 'rgba(10,10,10,.3)'; c.fillRect(w * (0.2 + r() * 0.4), h * 0.6, w * 0.3, h * 0.4);
    if (i % 4 !== 3) { c.fillStyle = lit ? 'rgba(255,240,210,.7)' : 'rgba(225,220,205,.55)'; const cw = w * (0.14 + (i % 3) * 0.08); c.fillRect(0, 0, cw, h); c.fillRect(w - cw, 0, cw, h); }
    if (i % 4 === 3) { c.fillStyle = 'rgba(230,230,220,.5)'; for (let y = 0; y < h * 0.5; y += 6) c.fillRect(0, y, w, 3); }
  });
}

// Window with frame, glazing bars, sill and optional shutters.
export function window_(k, x, y, w = 1.1, h = 1.7, o = {}) {
  const fr = o.frame || k.c('#f2efe8'), i = o.i ?? Math.abs(Math.round(x * 3 + y));
  k.pic(pane(k, i, o.lit), w, h, x, y + h / 2, 0.02, 0, { glow: (o.lit ?? k.night) ? 1.25 : 0 });
  const t = 0.08;
  for (const s of [-1, 1]) k.box(fr, t, h + t, 0.1, x + s * (w / 2 + t / 2), y, 0.05, 0);
  k.box(fr, w + t * 2, t, 0.1, x, y + h, 0.05, 0); k.box(fr, w + t * 2 + 0.12, 0.07, 0.18, x, y - 0.07, 0.09, 0.01);
  if (!k.lite) {
    const nx = o.nx || Math.max(1, Math.round(w / 0.55)), ny = o.ny || Math.max(1, Math.round(h / 0.5));
    for (let a = 1; a < nx; a++) k.box(fr, 0.035, h, 0.04, x - w / 2 + w * a / nx, y, 0.04, 0);
    for (let b = 1; b < ny; b++) k.box(fr, w, 0.035, 0.04, x, y + h * b / ny, 0.04, 0);
    if (o.head) k.box(fr, w + 0.4, 0.14, 0.16, x, y + h + t, 0.08, 0.01);
  }
  if (o.shutter) for (const s of [-1, 1]) {
    const sx = x + s * (w / 2 + t + w * 0.24); k.box(o.shutter, w * 0.44, h, 0.04, sx, y, 0.03, 0.008);
    if (!k.lo) for (let b = 0.1; b < h - 0.1; b += 0.12) k.box(o.shutter, w * 0.34, 0.02, 0.05, sx, y + b, 0.06, { rx: 0.6, b: 0 });
  }
}

// Hipped or gabled roof over a w x d footprint centred at x, z.
export function roof(k, m, w, d, rise, x, y, z, o = {}) {
  const e = o.eave ?? 0.5, W = w / 2 + e, D = d / 2 + e, hip = o.gable ? 0 : Math.min(W, D), R = Math.max(0, W - hip);
  const sl = Math.hypot(D, rise);
  k.at(x, y, z, o.ry || 0, () => {
    const face = (pts, uv) => {
      const g = { p: new Float32Array(pts.flat()), n: new Float32Array(pts.length * 3), uv: new Float32Array(uv.flat()), i: new Uint32Array(pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) };
      const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); n = n.map(q => q / l);
      for (let i = 0; i < pts.length; i++) g.n.set(n, i * 3); k.put(m, g);
    };
    face([[-W, 0, D], [W, 0, D], [R, rise, 0], [-R, rise, 0]], [[-W, 0], [W, 0], [R, sl], [-R, sl]]);
    face([[W, 0, -D], [-W, 0, -D], [-R, rise, 0], [R, rise, 0]], [[-W, 0], [W, 0], [R, sl], [-R, sl]]);
    if (hip) { face([[W, 0, D], [W, 0, -D], [R, rise, 0]], [[-D, 0], [D, 0], [0, sl]]); face([[-W, 0, -D], [-W, 0, D], [-R, rise, 0]], [[-D, 0], [D, 0], [0, sl]]); }
    else for (const s of [-1, 1]) k.ext(o.wall || m, [[-d / 2, 0], [d / 2, 0], [0, rise * (d / 2) / D]], 0.2, s * (w / 2 - 0.1), 0, 0, { ry: PI / 2 });
    const tr = o.trim || k.c('#f2efe8');
    k.floor(tr, -W, -D, W, D, -0.01, true);
    for (const s of [-1, 1]) { k.box(tr, W * 2, 0.18, 0.06, 0, -0.16, s * D, 0); if (hip) k.box(tr, 0.06, 0.18, D * 2, s * W, -0.16, 0, 0); }
    if (!k.lo) k.box(o.ridge || m, R * 2 + 0.1, 0.12, 0.25, 0, rise - 0.06, 0, 0.03);
  });
}
export function chimney(k, m, x, y, z, h = 4) { k.box(m, 1.1, h, 0.8, x, y, z, 0); k.box(k.c('#d8d0c4', 'matte'), 1.3, 0.15, 1.0, x, y + h, z, 0.02); for (const s of [-0.25, 0.25]) k.cyl(k.c('#9a5a40', 'matte'), 0.12, 0.4, x + s, y + h + 0.15, z, { seg: 8 }); }

// The Garner house: a white colonial with dark shutters and ivy. Front faces +Z at z = d/2.
export function mansion(k, x, z, ry, o = {}) {
  const w = o.w || 30, d = o.d || 10, h = 7.4;
  const wall = k.m('stucco', '#ece8e0', { dirt: 0.6 }), trim = k.c('#f6f4ee'), shut = k.c('#2c3a34'), slate = k.m('roof_tile', '#5a5c60', { recolor: 1 });
  k.at(x, 0, z, ry, () => {
    const cw = 14, ww = (w - cw) / 2;
    k.box(wall, cw, h, d, 0, 0, 0, { b: 0, skip: 'b' }); roof(k, slate, cw, d, 3.2, 0, h, 0, { trim });
    k.box(trim, cw + 0.3, 0.35, d + 0.3, 0, h - 0.35, 0, 0.02); k.box(trim, cw + 0.1, 0.18, d + 0.1, 0, 3.7, 0, 0.01);
    k.box(k.m('brick', '#8a5a48'), cw + 0.08, 0.5, d + 0.08, 0, 0, 0, { b: 0, skip: 'b' });
    chimney(k, k.m('brick', '#8a5a48'), -5, h, -1.5, 4.6); chimney(k, k.m('brick', '#8a5a48'), 5, h, -1.5, 4.6);
    for (const s of [-1, 1]) {
      const cx = s * (cw / 2 + ww / 2); k.box(wall, ww, 6.4, d - 2, cx, 0, -1, { b: 0, skip: 'b' }); roof(k, slate, ww, d - 2, 2.4, cx, 6.4, -1, { trim });
      k.box(trim, ww + 0.2, 0.3, d - 1.8, cx, 6.1, -1, 0.02);
      k.at(cx, 0, d / 2 - 2, 0, () => {
        const n = Math.max(1, Math.floor(ww / 3.4));
        for (let i = 0; i < n; i++) {
          const px = (i - (n - 1) / 2) * (ww / n);
          if (o.garage && s > 0) { if (i === 0) for (const g of [-1, 1]) garageDoor(k, g * ww / 4.4, 3.0, 2.6, trim); }
          else window_(k, px, 0.9, 1.2, 2.0, { frame: trim, shutter: shut, head: true });
          window_(k, px, 4.0, 1.1, 1.6, { frame: trim, shutter: shut });
        }
        if (!(o.garage && s > 0)) G.ivy(k, s * ww * 0.3, 0, 4, 5.5);
      });
    }
    k.at(0, 0, d / 2, 0, () => {
      for (const px of [-5, -2.9, 2.9, 5]) { window_(k, px, o.french ? 0.1 : 0.9, 1.1, o.french ? 2.8 : 2.1, { frame: trim, shutter: Math.abs(px) > 4 ? shut : null, head: true, nx: 2 }); window_(k, px, 4.5, 1.1, 1.8, { frame: trim, shutter: Math.abs(px) > 4 ? shut : null }); }
      window_(k, 0, 4.6, 1.3, 1.7, { frame: trim, head: true });
      // entrance
      if (o.french) window_(k, 0, 0.05, 2.2, 2.9, { frame: trim, nx: 4, ny: 5, head: true });
      else {
        k.at(0, 0, 0.04, 0, () => { F.doorLeaf(k, 0.8, 2.6, -0.4, { m: k.m('wood_dark', '#2a3a30') }); F.doorLeaf(k, 0.8, 2.6, 0.4, { m: k.m('wood_dark', '#2a3a30'), left: true }); });
        k.frame(trim, 0, 0, 1.6, 2.6, { w: 0.16, d: 0.05 });
        k.ext(k.c('#3a444c', 'gloss'), arch(1.6, 0.8, 10).slice(2), 0.04, 0, 2.76, 0.03);
        for (const s of [-1, 1]) { k.cyl(trim, 0.16, 3.5, s * 1.5, 0, 1.0, { seg: 12 }); k.box(trim, 0.45, 0.2, 0.45, s * 1.5, 0, 1.0); k.box(trim, 0.45, 0.15, 0.45, s * 1.5, 3.4, 1.0); k.box(k.c('#222222', 'metal'), 0.2, 0.4, 0.2, s * 1.15, 1.9, 0.15); k.box(k.glow('#ffd8a0', 1.2), 0.14, 0.28, 0.22, s * 1.15, 1.96, 0.15, 0); }
        k.box(trim, 3.8, 0.35, 1.5, 0, 3.55, 0.7, 0.02); k.ext(trim, [[-2, 0], [2, 0], [0, 0.9]], 1.5, 0, 3.9, 0.7);
        k.box(k.m('limestone'), 4.2, 0.04, 1.8, 0, 0, 0.9, 0);
      }
      G.ivy(k, -6.3, 0, 3.5, 7); G.ivy(k, 6.2, 0, 3, 6); G.ivy(k, -1.9, 0, 1.2, 3.5, { n: 3 });
      // dormers
      if (!k.lite) for (const px of [-3.5, 0, 3.5]) k.at(px, h + 0.5, -1.6, 0, () => { k.box(wall, 1.6, 1.5, 2, 0, 0, -1, 0); window_(k, 0, 0.25, 0.8, 1.0, { frame: trim }); roof(k, slate, 2.2, 1.6, 0.7, 0, 1.5, -1, { ry: PI / 2, gable: true, wall, eave: 0.15 }); });
    });
  });
}
export function garageDoor(k, x, w, h, m) {
  k.box(m, w, h, 0.06, x, 0, 0.03, 0.01); k.frame(m, x, 0, w, h, { d: 0.05 });
  if (!k.lite) for (let i = 1; i < 5; i++) k.box(k.c('#b8b4ac'), w, 0.02, 0.02, x, h * i / 5, 0.065, 0);
  for (let i = 0; i < 4; i++) k.box(k.c('#3a444c', 'gloss'), w / 4 - 0.2, 0.3, 0.02, x - w / 2 + (i + 0.5) * w / 4, h - 0.42, 0.065, 0);
}

// A simple neighbouring house for backdrops.
export function cottage(k, x, z, ry, o = {}) {
  const r = k.rand, w = o.w || r.range(10, 15), d = o.d || 9, two = o.two ?? r() < 0.5, h = two ? 6 : 3.2;
  const wall = k.mt('stucco', o.color || r.pick(['#e8e0d0', '#d8c8b0', '#c8c8b8', '#e0d0c0', '#d0d4d0']), { relief: false, edges: false });
  const top = o.tile ?? r() < 0.5 ? k.m('roof_tile', null, { edges: false }) : k.m('roof_tile', '#6a6460', { recolor: 1, edges: false });
  k.at(x, o.y || 0, z, ry, () => {
    k.box(wall, w, h, d, 0, 0, 0, { b: 0, skip: 'b' }); roof(k, top, w, d, 2.2, 0, h, 0, { gable: r() < 0.4, wall });
    k.at(0, 0, d / 2, 0, () => { for (let f = 0; f < (two ? 2 : 1); f++) for (let i = -1; i <= 1; i++) { if (!f && !i) { k.box(k.c('#5a3a28'), 1, 2.1, 0.06, 0, 0, 0.03, 0); continue; } k.pic(pane(k, i + f + 4), 1.3, 1.4, i * w / 3.2, f * 3 + 1.7, 0.03, 0, { glow: k.night ? 1.25 : 0 }); k.box(k.c('#f2efe8'), 1.5, 0.08, 0.12, i * w / 3.2, f * 3 + 0.95, 0.05, 0); } });
  });
}

// What lies outside the windows of an interior: lawn, trees, a few houses.
export function outside(k, o = {}) {
  const y = o.y ?? -0.4, R = o.r || 60;
  k.in('noshadow', () => k.floor(k.m(o.ground || 'grass', o.color, { edges: false }), -200, -200, 200, 200, y));
  if (o.street !== undefined) { k.floor(k.m('asphalt'), -200, o.street - 5, 200, o.street + 5, y + 0.02); for (const s of [-1, 1]) k.floor(k.m('sidewalk'), -200, o.street + s * 6 - 1, 200, o.street + s * 6 + 1, y + 0.04); }
  const n = k.lo ? 10 : 18;
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 + k.rand() * 0.3, d = (o.near || 16) + k.rand() * R * 0.5, x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (o.street !== undefined && Math.abs(z - o.street) < 8) continue;
    if (o.skip?.(x, z)) continue;
    G.tree(k, o.kind || (i % 4 ? 'tree' : 'palm2'), x, z, k.rand.range(0.9, 1.5), { y });
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.4, d = R * 0.8; cottage(k, Math.sin(a) * d, Math.cos(a) * d, a + PI, { y }); }
}
