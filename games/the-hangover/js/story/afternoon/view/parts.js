// Rooms, furniture and outdoor dressing built on the kit. Furniture faces +Z with its origin on the floor.
import { THREE, PI, TAU, geo, arcPts, label, random, canvasTex } from './kit.js';

export const KIT = 'assets/afternoon/kit.glb';
const SANS = 'Arial, Helvetica, sans-serif';

// ---------------------------------------------------------------- architecture
// Walls of a room with openings. st: { wall, floor, ceil, base, crown, wainscot, wainscotH, trim, outer, t }
// Openings: room.doors plus st.windows: [{ side, at, w, y0, y1, ... }]
export function sides(r) {
  const [x0, z0, x1, z1] = r;
  // Each side in its own frame: u runs left to right seen from inside, +Z points into the room.
  return {
    n: { o: [(x0 + x1) / 2, z0], ry: 0, len: x1 - x0, u: a => a - (x0 + x1) / 2 },
    s: { o: [(x0 + x1) / 2, z1], ry: PI, len: x1 - x0, u: a => (x0 + x1) / 2 - a },
    w: { o: [x0, (z0 + z1) / 2], ry: PI / 2, len: z1 - z0, u: a => (z0 + z1) / 2 - a },
    e: { o: [x1, (z0 + z1) / 2], ry: -PI / 2, len: z1 - z0, u: a => a - (z0 + z1) / 2 },
  };
}
export function onWall(k, r, side, at, fn, inset = 0) { const s = sides(r)[side]; k.at(s.o[0], 0, s.o[1], s.ry, () => k.at(s.u(at), 0, inset, 0, fn)); }

export function shell(k, room, st) {
  const [x0, z0, x1, z1] = room.r, H = room.h || 3, t = st.t || 0.2, S = sides(room.r);
  if (st.floor) k.floor(st.floor, x0 - t, z0 - t, x1 + t, z1 + t, st.y || 0);
  if (st.ceil) k.box(st.ceil, (x0 + x1) / 2, H, (z0 + z1) / 2, x1 - x0 + 2 * t, 0.2, z1 - z0 + 2 * t, { b: 0 });
  for (const side of 'nsew') {
    if ((st.skip ?? room.skip ?? '').includes(side)) continue;
    const s = S[side], wall = st.walls?.[side] || st.wall;
    const holes = [...(room.doors || []), ...(st.extra || [])].filter(d => d.side === side).map(d => ({ ...d, y0: 0, y1: d.h ?? 2.2, w: d.w ?? 1.2, door: true }))
      .concat((st.windows || []).filter(d => d.side === side)).map(d => ({ ...d, c: s.u(d.at) })).sort((a, b) => a.c - b.c);
    k.at(s.o[0], 0, s.o[1], s.ry, () => {
      const L = s.len / 2, ext = side === 'n' || side === 's' ? t : 0;
      const piece = (a, b, y0, y1) => {
        if (b - a < 0.01 || y1 - y0 < 0.01) return;
        const c = (a + b) / 2, w = b - a;
        if (st.outer) { k.box(wall, c, y0, -t / 4, w, y1 - y0, t / 2, { b: 0 }); k.box(st.outer, c, y0, -t * 0.75, w, y1 - y0, t / 2, { b: 0 }); }
        else k.box(wall, c, y0, -t / 2, w, y1 - y0, t, { b: 0 });
        const ia = Math.max(a, -L), ib = Math.min(b, L), ic = (ia + ib) / 2, iw = ib - ia;
        if (iw < 0.02) return;
        if (y0 === 0) {
          if (st.wainscot) { const wh = Math.min(st.wainscotH || 1, y1); if (st.panels) k.panel(st.wainscot, ic, 0, 0, iw, wh, { cols: Math.max(1, Math.round(iw / 0.9)) }); else k.box(st.wainscot, ic, 0, 0.008, iw, wh, 0.016, { b: 0 }); if (wh === (st.wainscotH || 1)) k.trim(st.trim || st.wainscot, ic, wh - 0.03, 0, iw, 'rail', st.panels ? 0.06 : 0.035, 0.07); }
          if (st.base) k.trim(st.base, ic, 0, st.panels ? 0.03 : 0, iw, 'base', 0.025, st.baseH || 0.13);
        }
        if (y1 === H && st.crown) k.trim(st.crown, ic, H - (st.crownH || 0.14), 0, iw, 'crown', (st.crownH || 0.14) * 0.9, st.crownH || 0.14);
      };
      let a = -L - ext;
      for (const h of holes) {
        const l = h.c - h.w / 2, r = h.c + h.w / 2;
        piece(a, l, 0, H); piece(l, r, 0, h.y0); piece(l, r, h.y1, H); a = r;
        if (h.door) { if (st.casing !== false) casing(k, st.casing || st.trim || st.base || 'wood_light', h.c, h.w, h.y1, t); }
        else windowIn(k, h.c, h, t);
      }
      piece(a, L + ext, 0, H);
    });
  }
}
export function casing(k, mat, c, w, h, t = 0.2) {
  for (const s of [-1, 1]) k.box(mat, c + s * (w / 2 + 0.03), 0, 0.015, 0.09, h + 0.08, 0.04);
  k.box(mat, c, h - 0.01, 0.015, w + 0.15, 0.1, 0.045);
  for (const s of [-1, 1]) k.box(mat, c + s * (w / 2 - 0.005), 0, -t / 2, 0.02, h, t, { b: 0 });
  k.box(mat, c, h - 0.01, -t / 2, w, 0.02, t, { b: 0 });
}
export function windowIn(k, c, o, t = 0.2) {
  const { w, y0, y1 } = o, h = y1 - y0, fr = o.frame || k.m('plastic', { color: '#e8e4dc', rough: 0.5 }), z = -t / 2;
  for (const s of [-1, 1]) k.box(fr, c + s * (w / 2 - 0.03), y0, z, 0.06, h, 0.08);
  k.box(fr, c, y0, z, w, 0.06, 0.08); k.box(fr, c, y1 - 0.06, z, w, 0.06, 0.08);
  const n = o.panes ?? Math.max(1, Math.round(w / 0.9));
  for (let i = 1; i < n; i++) k.box(fr, c - w / 2 + w * i / n, y0, z, 0.04, h, 0.06);
  for (let i = 1; i < (o.rows || 1); i++) k.box(fr, c, y0 + h * i / o.rows, z, w, 0.04, 0.06);
  if (o.back) k.quad(o.back, c, y0, -t - 0.02, w, h); else if (o.glass !== false) k.quad('glass', c, y0, z, w, h);
  if (y0 > 0.1) k.box(fr, c, y0 - 0.04, 0.03, w + 0.16, 0.05, 0.12);
  if (o.blinds) { const bm = k.m('plastic', { color: o.blinds === true ? '#d8d8d0' : o.blinds }); const n2 = Math.floor(h * (o.drop ?? 0.8) / 0.06); for (let i = 0; i < n2; i++) k.box(bm, c, y1 - 0.1 - i * 0.06, 0.04, w - 0.04, 0.008, 0.05, { rx: 0.6, b: 0 }); k.box(bm, c, y1 - 0.08, 0.04, w, 0.06, 0.07); }
  if (o.drape) {
    const dm = k.m('curtain', { color: o.drape, double: true }), top = Math.min(o.top || y1 + 0.25, 9), dw = o.dw || Math.min(0.7, w * 0.3);
    for (const s of [-1, 1]) k.drape(dm, c + s * (w / 2 + dw * 0.15), top, 0.12, dw, top - 0.03, { amp: 0.05 });
    k.rod('brass', [c - w / 2 - dw, top + 0.02, 0.12], [c + w / 2 + dw, top + 0.02, 0.12], 0.015);
  }
  if (o.sheer) k.drape(k.m('linen', { color: '#f4eee0', double: true, opacity: 0.45 }), c, y1 + 0.15, 0.08, w + 0.1, y1 + 0.1, { amp: 0.03 });
}

// ---------------------------------------------------------------- wall dressing
const ART = [['#c86a3a', '#2a5a6a', '#e8c890'], ['#3a4a6a', '#c8a050', '#e0d8c8'], ['#6a8a5a', '#d8c8a0', '#8a4a3a'], ['#8a2a3a', '#1a1a2a', '#d8a848']];
export function art(k, i, w, h) {
  return k.sign('art' + (i % 8), 256, 256, (c, W, H) => {
    const p = ART[i % 4], r = random(i * 7 + 3); c.fillStyle = p[2]; c.fillRect(0, 0, W, H);
    if (i % 2) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, p[1]); g.addColorStop(0.6, p[2]); g.addColorStop(1, p[0]); c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (let l = 0; l < 3; l++) { c.fillStyle = l % 2 ? p[0] : p[1]; c.globalAlpha = 0.5 + l * 0.2; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += W / 8) c.lineTo(x, H * (0.5 + l * 0.15) + r.range(-20, 20) * W / 256); c.lineTo(W, H); c.fill(); } c.globalAlpha = 1; }
    else for (let j = 0; j < 9; j++) { c.fillStyle = p[j % 3]; c.globalAlpha = 0.75; if (j % 2) { c.beginPath(); c.arc(r() * W, r() * H, r.range(0.08, 0.3) * W, 0, 7); c.fill(); } else c.fillRect(r() * W * 0.8, r() * H * 0.8, r.range(0.1, 0.5) * W, r.range(0.1, 0.4) * H); }
  }, { px: 256, kind: 'plain' });
}
// Framed picture centred at (x, y) on a wall at z.
export function picture(k, x, y, z, w, h, i = 0, o = {}) {
  const fr = o.frame || 'wood_dark', t = o.t || 0.05;
  k.box(fr, x, y - h / 2, z + 0.015, w, h, 0.03);
  k.quad(o.mat || art(k, i), x, y - h / 2 + t, z + 0.033, w - 2 * t, h - 2 * t);
  if (!k.lo) k.frame(fr, x, y, z + 0.02, w + 0.02, h + 0.02, t, { prof: 'ogee', d: 0.03 });
}
export function sconce(k, x, y, z, power = 3, color = '#ffb870') { k.model('sconce', x, y, z); if (power) k.light([x, y + 0.15, z + 0.35], color, power, 6); }
export function lamp(k, x, y, z, power = 3, s = 1) { k.model('lamp', x, y, z, 0, s); if (power) k.light([x, y + 0.5 * s, z], '#ffb870', power, 7); }
export function downlight(k, x, y, z, power = 12, color = '#ffd8a8', o = {}) {
  k.cyl(k.glow(color, 3), x, y - 0.012, z, o.r || 0.08, 0.012); k.torus('chrome', x, y - 0.01, z, (o.r || 0.08) + 0.01, 0.012);
  if (power) k.light([x, y - 0.1, z], color, power, o.range || 8, { at: o.at || [x, 0, z], angle: o.angle || 0.9, pen: 0.8, shadow: o.shadow });
}
export function panelLight(k, x, y, z, power = 14, color = '#e8f4ff', ry = 0) {
  k.at(x, y, z, ry, () => { k.box('steel', 0, -0.03, 0, 1.25, 0.03, 0.65); k.box(k.glow(color, 2.2), 0, -0.04, 0, 1.15, 0.02, 0.55, { b: 0 }); });
  if (power) k.light([x, y - 0.3, z], color, power, 10);
}
export function rug(k, x, z, w, d, o = {}) { k.floor(k.m('rug', o.tint ? { tint: o.tint } : {}), x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.012, { fit: true }); }

// ---------------------------------------------------------------- furniture
const BOOKS = ['#7a2a24', '#2a4a6a', '#3a5a3a', '#b08a40', '#4a3a5a', '#c8b898', '#2a2a2e', '#8a5a3a'];
export function books(k, x, y, z, w, h = 0.26, d = 0.2, pal = BOOKS) {
  if (k.min) { k.box(k.vc('fabric', pal[1]), x, y, z, w, h * 0.9, d); return; }
  let a = x - w / 2;
  while (a < x + w / 2 - 0.05) {
    const bw = k.rand.range(0.025, 0.06), bh = h * k.rand.range(0.75, 1.05);
    if (k.rand() < 0.06) { a += 0.08; continue; }
    k.box(k.vc('leather', k.rand.pick(pal)), a + bw / 2, y, z + k.rand.range(-0.01, 0.01), bw - 0.003, bh, d, { b: 0 }); a += bw;
  }
}
export function bottles(k, x, y, z, w, n) {
  const C = ['#3a6a2a', '#8a4a14', '#c8d0d0', '#5a1418', '#b8862a', '#1a3a6a'];
  for (let i = 0; i < n; i++) { const bx = x - w / 2 + w * (i + 0.5) / n, h = k.rand.range(0.24, 0.34), r = k.rand.range(0.035, 0.045), m = k.vc('ceramic', k.rand.pick(C), { rough: 0.1 });
    k.lathe(m, bx, y, z + k.rand.range(-0.03, 0.03), [[0, 0], [r, 0], [r, h * 0.6], [r * 0.35, h * 0.78], [r * 0.35, h], [0, h]], 8); }
}
function cabinetFront(k, mat, knob, w, h, y, z, n, o = {}) {
  const cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5);
    k.box(mat, x, y + 0.01, z + 0.01, cw - 0.012, h - 0.02, 0.02, { b: 0.005 });
    if (!k.lo && h > 0.3) k.box(mat, x, y + 0.08, z + 0.022, cw - 0.14, h - 0.16, 0.01, { b: 0.004 });
    if (o.bar) k.box(knob, x, y + h / 2, z + 0.035, Math.min(0.16, cw * 0.4), 0.015, 0.02);
    else k.box(knob, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.06), o.low ? y + 0.06 : y + h - 0.18, z + 0.035, 0.015, 0.12, 0.02);
  }
}
const fit = (k, name, w, h, d, base, swap) => k.model(name, 0, 0, 0, 0, [w / base[0], h / base[1], d / base[2]], swap);

export const FURN = {
  sofa(k, w, h, d, o) {
    if (o.style === 'leather') return fit(k, 'chesterfield', w, h, d, [3.6, 0.88, 1.05], o.color ? { up: k.m('leather', o.color) } : {});
    fit(k, 'sofa', w, h, d, [2.8, 0.88, 0.95], { up: k.m('upholstery', o.color || '#a89880'), ...(o.pillow ? { pillow: k.m('fabric', o.pillow) } : {}) });
  },
  patiosofa(k, w, h, d) {
    const f = k.m('wood_dark', { color: '#4a3a2c' }), c = k.m('fabric', '#d8ccb4');
    k.box(f, 0, 0.08, 0, w, 0.2, d); k.box(f, 0, 0.08, -d / 2 + 0.06, w, 0.7, 0.12);
    for (const s of [-1, 1]) k.box(f, s * (w / 2 - 0.06), 0.08, 0, 0.12, 0.52, d);
    const n = Math.round(w / 0.9), cw = (w - 0.24) / n;
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.12 + cw * (i + 0.5); k.soft(c, x, 0.28, 0.06, cw - 0.02, 0.17, d - 0.16, 0.06); k.soft(c, x, 0.42, -d / 2 + 0.22, cw - 0.03, 0.45, 0.18, 0.07, { rx: -0.15 }); }
    k.soft(k.m('fabric', '#b0603a'), -w / 2 + 0.45, 0.45, -0.1, 0.4, 0.38, 0.14, 0.06, { ry: 0.4, rx: -0.2 });
  },
  armchair(k, w, h, d, o) {
    if (o.style === 'leather') return fit(k, 'clubchair', w, h, d, [1.05, 0.88, 1.0], o.color ? { up: k.m('leather', o.color) } : {});
    fit(k, 'armchair', w, h, d, [1.0, 0.88, 0.9], { up: k.m('upholstery', o.color || '#7d8f86') });
  },
  ctable(k, w, h, d, o) {
    if (o.style === 'dark') { k.box('wood_dark', 0, h - 0.06, 0, w, 0.06, d, { b: 0.02 }); k.box('marble_dark', 0, h, 0, w - 0.2, 0.01, d - 0.2, { b: 0 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('wood_dark', sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.1, h - 0.06, 0.1); k.box('wood_dark', 0, 0.1, 0, w - 0.2, 0.03, d - 0.2); return; }
    fit(k, 'ctable', w, h, d, [1.3, 0.42, 0.7], { wood: k.m('wood_light') });
  },
  sidetable(k, w, h, d, o) { k.model('sidetable', 0, 0, 0, 0, [w / 0.52, h / 0.6, w / 0.52]); if (o.lamp !== false) lamp(k, 0, h, 0, o.power ?? 3); },
  roundtable(k, w, h) { k.model('roundtable', 0, 0, 0, 0, [w / 1.42, h / 0.85, w / 1.42]); k.model('vase', 0, h, 0, 0, 1.3); blooms(k, 0, h + 0.6, 0, 0.35, 26); },
  plant(k, w, h) { const s = h / 1.6; k.model('pot', 0, 0, 0, 0, s); k.model('houseplant', 0, 0, 0, k.rand() * 6, s); },
  planter(k, w, h) { k.model('pot', 0, 0, 0, 0, 1.1); k.model('bush', 0, 0.4, 0, k.rand() * 6, 0.55); },
  urn(k, w, h) { k.model('urn', 0, 0, 0, 0, h / 1.4); k.model('bush', 0, h * 0.85, 0, k.rand() * 6, 0.7); },
  counter(k, w, h, d, o) {
    const st = o.style === 'station', body = st ? k.m('painted_metal', '#5a6a78') : k.m('wood_light'), top = st ? k.m('plastic', '#b8b4a8') : k.m('granite', { color: '#8a8078', seams: false });
    k.box(body, 0, 0.1, -0.02, w, h - 0.14, d - 0.04); k.box(k.m('plastic', '#2a2a2a'), 0, 0, -0.05, w, 0.1, d - 0.1, { b: 0 });
    k.box(top, 0, h - 0.04, 0.01, w + 0.02, 0.04, d + 0.03);
    const n = Math.max(1, Math.round(w / 0.55));
    if (st) { k.panel(body, 0, 0.15, d / 2 - 0.04, w - 0.1, h - 0.3, { cols: n, style: 'flat' }); return; }
    cabinetFront(k, body, 'brushed_metal', w, h - 0.32, 0.11, d / 2 - 0.04, n); cabinetFront(k, body, 'brushed_metal', w, 0.16, h - 0.21, d / 2 - 0.04, n, { bar: true });
    if (o.upper !== false) {
      k.box('tile_white', 0, h, -d / 2 + 0.01, w, 0.55, 0.02, { b: 0 });
      k.box(body, 0, 1.5, -d / 2 + 0.17, w, 0.75, 0.34); cabinetFront(k, body, 'brushed_metal', w, 0.75, 1.5, -d / 2 + 0.34, n, { low: true });
    }
  },
  island(k, w, h, d) {
    const body = k.m('wood_light'); k.box(body, 0, 0, -0.1, w - 0.1, h - 0.04, d - 0.25); k.box(k.m('granite', { color: '#8a8078', seams: false }), 0, h - 0.04, 0, w, 0.04, d);
    k.panel(body, 0, 0.1, d / 2 - 0.23, w - 0.2, h - 0.2, { cols: 3 });
  },
  fridge(k, w, h, d) {
    const m = k.m('brushed_metal', { color: '#c8c8c4' }); k.box(m, 0, 0, -0.03, w, h, d - 0.06, { b: 0.02 });
    k.box(m, 0, 0.05, d / 2 - 0.03, w - 0.01, 1.15, 0.06, { b: 0.015 }); k.box(m, 0, 1.22, d / 2 - 0.03, w - 0.01, h - 1.23, 0.06, { b: 0.015 });
    k.box('chrome', -w / 2 + 0.08, 0.8, d / 2 + 0.03, 0.025, 0.35, 0.03); k.box('chrome', -w / 2 + 0.08, 1.28, d / 2 + 0.03, 0.025, 0.25, 0.03);
    for (let i = 0; i < 12; i++) { const x = k.rand.range(-0.2, 0.32), y = k.rand.range(0.9, 1.7); k.box('paper', x, y, d / 2 + 0.003, 0.1, 0.13, 0.004, { rz: k.rand.range(-0.2, 0.2), b: 0 }); k.ball(k.vc('plastic', k.rand.pick(['#d83a3a', '#3a8ad8', '#e8c030', '#40a860'])), x, y + 0.12, d / 2 + 0.01, 0.015, 1, 6); }
  },
  shelf(k, w, h, d, o) {
    const b = o.style === 'binders', m = b ? k.m('painted_metal', '#4a5058') : k.m(o.wood || 'wood_light'), n = Math.round(h / 0.4);
    for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.02), 0, 0, 0.04, h, d);
    if (!b) k.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02, { b: 0 });
    for (let i = 0; i <= n; i++) {
      const y = 0.05 + (h - 0.09) * i / n; k.box(m, 0, y, 0, w, 0.035, d);
      if (i === n) continue;
      if (b) { for (let x = -w / 2 + 0.1; x < w / 2 - 0.1; x += k.min ? 0.6 : 0.075) if (k.rand() > 0.1) k.box(k.vc('plastic', k.rand.pick(['#e8e8e4', '#e8e8e4', '#2a4a8a', '#8a2a2a', '#222'])), x, y + 0.035, 0, k.min ? 0.5 : 0.065, 0.3, 0.28, { b: 0 }); }
      else if (i % 2) books(k, -w * 0.15, y + 0.035, 0, w * 0.55); else { k.model('vase', w * 0.25, y + 0.035, 0, 0, 0.6); books(k, -w * 0.2, y + 0.035, 0, w * 0.3, 0.22); }
    }
  },
  bookcase(k, w, h, d) {
    const m = 'wood_dark', bays = Math.max(1, Math.round(w / 1.1)), bw = w / bays, n = 7;
    k.box(m, 0, 0, -d / 2 + 0.02, w, h, 0.04, { b: 0 });
    for (let i = 0; i <= bays; i++) k.box(m, -w / 2 + i * bw, 0, 0, 0.07, h, d);
    k.box(m, 0, 0, 0, w, 0.8, d); cabinetFront(k, m, 'brass', w, 0.66, 0.1, d / 2, bays * 2);
    k.trim(m, 0, h - 0.1, d / 2 - 0.02, w + 0.1, 'crown', 0.1, 0.14); k.box(m, 0, h - 0.1, 0, w, 0.1, d);
    for (let j = 0; j < n - 2; j++) { const y = 0.8 + j * (h - 0.9) / (n - 2); k.box(m, 0, y, 0, w, 0.035, d); for (let i = 0; i < bays; i++) books(k, -w / 2 + bw * (i + 0.5), y + 0.035, 0.03, bw - 0.12, 0.3, 0.24); }
  },
  dresser(k, w, h, d, o) { const m = o.wood || k.m('plastic', { color: '#ece6da', rough: 0.5 }); k.box(m, 0, 0.08, 0, w, h - 0.08, d); for (let i = 0; i < 3; i++) cabinetFront(k, m, 'brass', w - 0.04, (h - 0.12) / 3, 0.1 + i * (h - 0.12) / 3, d / 2, 2, { bar: true }); for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.05), 0, 0, 0.06, 0.08, d - 0.06); },
  sideboard(k, w, h, d) { FURN.dresser(k, w, h, d, { wood: 'wood_dark' }); bottles(k, -w / 4, h, 0, 0.6, 5); lamp(k, w / 3, h, 0, 3); },
  crib(k) { k.model('crib'); },
  swing(k) { k.model('swing'); },
  lounger(k, w, h, d, o) { k.model('lounger', 0, 0, 0, 0, 1, o.color ? { up: k.m('fabric', o.color) } : {}); },
  bench(k, w, h, d, o) {
    const wood = o.style === 'wood' ? k.m('wood_light', { wear: 1.6, dirt: 1.5 }) : k.m('wood_light', '#9a7a58'), leg = k.m('painted_metal', '#3a3e44');
    for (let i = 0; i < 4; i++) k.box(wood, 0, h - 0.04, -d / 2 + 0.07 + i * (d - 0.1) / 3.4, w, 0.04, 0.11);
    for (let i = 0; i < 2; i++) k.box(wood, 0, h + 0.15 + i * 0.16, -d / 2 + 0.02, w, 0.11, 0.03);
    const n = Math.max(2, Math.round(w / 1.6) + 1);
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + (w - 0.4) * i / (n - 1); k.box(leg, x, 0, 0, 0.05, h - 0.04, d - 0.1); k.box(leg, x, h - 0.05, -d / 2, 0.05, 0.5, 0.03); }
  },
  cabinet(k, w, h, d) {
    const m = k.m('painted_metal', { color: '#7a8088', wear: 1.3 }), n = Math.max(1, Math.round(w / 0.5)), rows = Math.round(h / 0.35);
    k.box(m, 0, 0, 0, w, h, d);
    for (let i = 0; i < rows; i++) cabinetFront(k, m, 'chrome', w, h / rows, i * h / rows, d / 2, n, { bar: true });
  },
  cooler(k) { k.box(k.m('plastic', '#e0e0dc'), 0, 0, 0, 0.34, 1.0, 0.34, { b: 0.02 }); k.lathe(k.m('glass', { color: '#6aa8e0', opacity: 0.5 }), 0, 1.0, 0, [[0.04, 0], [0.14, 0.08], [0.14, 0.38], [0, 0.4]], 14); },
  table(k, w, h, d, o) {
    const top = o.style === 'station' ? k.m('wood_light', { color: '#8a7458', wear: 1.5 }) : 'wood_dark', leg = o.style === 'station' ? k.m('painted_metal', '#4a4e54') : 'wood_dark';
    k.box(top, 0, h - 0.04, 0, w, 0.04, d);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(leg, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.05, h - 0.04, 0.05);
  },
  desk(k, w, h, d) {
    FURN.table(k, w, h, d, { style: 'station' }); k.box(k.m('painted_metal', '#4a4e54'), 0, 0.35, d / 2 - 0.06, w - 0.2, 0.36, 0.02);
    for (const s of [-0.6, 0.6]) { k.model('chair', s, 0, -0.7, k.rand.range(-0.15, 0.15)); if (!k.min) { k.box(k.vc('paper', '#e8d8a0'), s, h, -0.05, 0.24, 0.012, 0.31, { ry: k.rand.range(-0.3, 0.3), b: 0 }); } }
  },
  chair(k, x, z, ry, color) { k.model('chair', x, 0, z, ry, 1, color ? { seat: k.m('plastic', color) } : {}); },
  lectern(k) { k.model('lectern'); },
  bigdesk(k, w, h, d) {
    k.box('wood_dark', 0, h - 0.06, 0, w, 0.06, d, { b: 0.02 }); k.box(k.m('leather', '#2a4a34'), 0, h, 0, w * 0.5, 0.005, d * 0.6, { b: 0 });
    for (const s of [-1, 1]) { k.box('wood_dark', s * (w / 2 - 0.35), 0, 0, 0.6, h - 0.06, d - 0.1); }
    k.box('wood_dark', 0, 0.15, d / 2 - 0.1, w - 0.2, h - 0.2, 0.05); k.panel('wood_dark', 0, 0.05, d / 2 - 0.06, w - 0.1, h - 0.14, { cols: 3 });
    // banker's lamp
    k.at(-w / 3, h, 0.15, 0, () => { k.cyl('brass', 0, 0, 0, 0.09, 0.03); k.cyl('brass', 0, 0, 0, 0.012, 0.36); k.add(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 12, 1, false, 0, PI), k.m('ceramic', { color: '#1a6a3a', glow: '#30c070', glowK: 0.5, double: true }), 0, 0.36, -0.05, 0, 0, PI / 2); k.light([0, 0.3, -0.1], '#ffc880', 4, 6); });
    k.box('paper', 0.1, h + 0.005, 0, 0.22, 0.01, 0.3, { ry: 0.2, b: 0 }); books(k, w / 3, h, 0.2, 0.25, 0.25);
  },
  globe(k) { k.lathe('wood_dark', 0, 0, 0, [[0.25, 0], [0.25, 0.04], [0.05, 0.1], [0.04, 0.6], [0, 0.6]], 12); k.ball(k.m('paper', '#b8a070'), 0, 0.88, 0, 0.28); k.torus('brass', 0, 0.88, 0, 0.32, 0.012, { rx: 0.3 }); k.torus('wood_dark', 0, 0.85, 0, 0.34, 0.025); },
  media(k, w, h, d) {
    k.box('lacquer', 0, 0.05, 0, w, h - 0.05, d); cabinetFront(k, k.m('wood_dark'), 'gold', w, h - 0.1, 0.08, d / 2, 5, { bar: true });
    k.box('lacquer', 0, 1.0, -d / 2 + 0.06, 3.3, 1.95, 0.1, { b: 0.02 });
  },
  trophies(k, w, h, d) {
    k.box('wood_dark', 0, 0, 0, w, 0.8, d); cabinetFront(k, 'wood_dark', 'gold', w, 0.7, 0.05, d / 2, 6);
    k.box(k.m('velvet', '#3a0e14'), 0, 0.8, -d / 2 + 0.03, w, h - 0.8, 0.06); k.box('wood_dark', 0, h, 0, w + 0.1, 0.12, d);
    for (let i = 0; i <= 4; i++) k.box('wood_dark', -w / 2 + i * w / 4, 0.8, 0, 0.06, h - 0.8, d);
    for (let j = 0; j < 3; j++) { const y = 0.8 + j * 0.6; if (j) k.box('glass', 0, y - 0.02, 0, w, 0.02, d - 0.05, { b: 0 }); for (let i = 0; i < 4; i++) { const x = -w / 2 + (i + 0.5) * w / 4; if ((i + j) % 3 === 1) k.model('belt', x, y + 0.3, -0.1, 0, 0.85); else { k.model('trophy', x - 0.25, y, 0, 0, 0.9 + ((i + j) % 2) * 0.2); k.model('trophy', x + 0.25, y, 0.05, 0.5, 0.7); } } }
    k.box(k.glow('#ffd090', 2), 0, h - 0.03, 0.1, w - 0.2, 0.02, 0.04, { b: 0 });
  },
  barcounter(k, w, h, d, o) {
    const wed = o.style === 'wedding', cas = o.style === 'casino', body = wed ? k.m('linen', '#f0ece4') : cas ? k.m('lacquer', '#2a0e10') : 'wood_dark';
    k.box(body, 0, 0, 0, w, h - 0.06, d - 0.1); k.box(wed ? 'marble' : 'marble_dark', 0, h - 0.06, 0.03, w + 0.1, 0.06, d + 0.1, { b: 0.02 });
    if (!wed) { k.panel(body, 0, 0.12, d / 2 - 0.06, w - 0.1, h - 0.3, { cols: Math.round(w / 0.8) }); k.rod('brass', [-w / 2, 0.2, d / 2 + 0.1], [w / 2, 0.2, d / 2 + 0.1], 0.025); }
    if (cas) k.box(k.glow('#ff9a40', 2.5), 0, h - 0.1, d / 2 - 0.04, w, 0.03, 0.03, { b: 0 });
    bottles(k, -w * 0.2, h, -d / 4, Math.min(1.6, w * 0.4), 9);
    for (let i = 0; i < 6; i++) k.cyl('glass', w * 0.15 + (i % 3) * 0.12, h, (i > 2 ? 0.1 : -0.02), 0.035, 0.12, { seg: 8 });
  },
};

// A cluster of flower heads.
export function blooms(k, x, y, z, r, n = 20, pal = ['#fbf8f0', '#f4e8e0', '#f8dede', '#fff4dc'], leaf = true) {
  if (leaf) k.ball(k.m('hedge', { color: '#3a5a2a', relief: false }), x, y, z, r * 0.8, 1, 8);
  const N = k.min ? 4 : k.lo ? Math.ceil(n / 2) : n;
  for (let i = 0; i < N; i++) {
    const u = 1 - 2 * (i + 0.5) / N, a = i * 2.4, s = Math.sqrt(1 - u * u);
    k.ball(k.vc('linen', pal[i % pal.length]), x + Math.cos(a) * s * r * 0.85, y + u * r * 0.8, z + Math.sin(a) * s * r * 0.85, r * (k.min ? 0.6 : 0.3), [1, 0.8, 1], 7);
  }
}

// ---------------------------------------------------------------- outdoors
const PAINTS = ['#8a1c1c', '#1c2c4a', '#c8c8c8', '#2a2a2c', '#e8e8e4', '#5a6a5a', '#a89878', '#3a5a7a', '#6a6a70'];
export function parked(k, w, h, d, o = {}) {
  const kind = { pickup: 'pickup', suv: 'suv', van: 'suv' }[o.car] || 'sedan', r = random((o.seed || 0) * 13 + 5);
  k.model('car_' + kind, 0, 0, 0, r.range(-0.04, 0.04), 1, { paint: k.vc('car_paint', o.color || (o.car === 'van' ? '#e8e8e4' : r.pick(PAINTS))) });
}
export const palm = (k, x, z, s = 1, y = 0) => k.model(k.rand() < 0.5 ? 'palm0' : 'palm1', x, y, z, k.rand() * TAU, s);
export const tree = (k, x, z, s = 1, y = 0) => k.model(k.rand() < 0.5 ? 'tree0' : 'tree1', x, y, z, k.rand() * TAU, s);
export const bush = (k, x, z, s = 1, y = 0) => k.model('bush', x, y, z, k.rand() * TAU, s);
export const rock = (k, x, z, s = 1, y = 0, swap) => k.model('rock' + k.rand.int(0, 2), x, y, z, k.rand() * TAU, s, swap);

export function chainlink(k) {
  return k.sign('chainlink', 1, 1, (c, W, H) => { c.strokeStyle = '#b8bcc0'; c.lineWidth = W / 40; for (let i = -4; i < 8; i++) { const o = i * W / 4; c.beginPath(); c.moveTo(o, 0); c.lineTo(o + W, H); c.moveTo(o + W, 0); c.lineTo(o, H); c.stroke(); } }, { alpha: true, cut: true, double: true, repeat: true, px: 128, metal: 0.6, rough: 0.5 });
}
export function fenceRun(k, x0, z0, x1, z1, h = 2.4, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), post = o.post || k.m('steel', { dirt: 1.5 });
  k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, ry, () => {
    const n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= n; i++) k.cyl(post, -L / 2 + L * i / n, 0, 0, 0.04, h + 0.1, { seg: 6 });
    k.rod(post, [-L / 2, h, 0], [L / 2, h, 0], 0.025);
    if (o.bars) { const m = Math.floor(L / (k.lo ? 0.4 : 0.16)); for (let i = 0; i < m; i++) k.box(post, -L / 2 + (i + 0.5) * L / m, 0.05, 0, 0.025, h, 0.025, { b: 0 }); k.box(post, 0, 0.15, 0, L, 0.05, 0.04, { b: 0 }); }
    else k.flat(() => k.quad(chainlink(k), 0, 0.03, 0, L, h - 0.03, { su: L / 0.5, sv: h / 0.5 }));
    if (o.wire) for (let i = 1; i <= 3; i++) k.rod(post, [-L / 2, h + i * 0.13, i * 0.08], [L / 2, h + i * 0.13, i * 0.08], 0.008, 3);
  });
}
export function railing(k, x0, z0, x1, z1, h = 1.05, mat = 'iron', y = 0) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  k.at((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
    k.box(mat, 0, h - 0.04, 0, L, 0.05, 0.06); k.box(mat, 0, 0.1, 0, L, 0.03, 0.03, { b: 0 });
    const n = Math.floor(L / (k.lo ? 0.3 : 0.13)); for (let i = 0; i <= n; i++) k.box(mat, -L / 2 + L * i / n, 0.1, 0, 0.018, h - 0.12, 0.018, { b: 0 });
  });
}
export function powerPole(k, h = 10) {
  const w = k.m('wood_dark', { color: '#6a5440', wear: 1.5 });
  k.cyl(w, 0, 0, 0, 0.17, h, { rt: 0.12, seg: 8 }); k.box(w, 0, h - 1, 0, 2.6, 0.12, 0.12); k.box(w, 0, h - 2, 0, 1.8, 0.1, 0.1);
  for (const x of [-1.2, -0.5, 0.5, 1.2]) k.cyl('ceramic', x, h - 0.88, 0, 0.04, 0.14, { seg: 6 });
}
export function wires(k, a, b, h = 10, sag = 0.8) {
  const m = k.m('rubber'); const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  k.flat(() => { for (const o of [-1.2, -0.5, 0.5, 1.2]) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([a[0] + dx * t + nx * o, h - 0.75 - Math.sin(t * PI) * sag, a[1] + dz * t + nz * o]); } k.tube(m, pts, 0.015, 3); } });
}
export function streetLamp(k, on, o = {}) {
  const m = k.m('painted_metal', '#5a5e62'), h = o.h || 8;
  k.cyl(m, 0, 0, 0, 0.12, h, { rt: 0.07, seg: 8 }); k.cyl('concrete', 0, 0, 0, 0.25, 0.5, { seg: 8 });
  k.tube(m, [[0, h - 0.3, 0], [0, h + 0.2, 0.8], [0, h + 0.2, 2.4]], 0.05);
  k.box(m, 0, h + 0.1, 2.6, 0.35, 0.15, 0.8, { b: 0.04 });
  k.box(on ? k.glow(o.color || '#ffb060', 6) : k.m('plastic', '#cccccc'), 0, h + 0.08, 2.6, 0.25, 0.03, 0.6, { b: 0 });
  if (on && o.power !== 0) k.light([0, h - 0.2, 2.6], o.color || '#ffa850', o.power || 60, o.range || 22, { at: [0, 0, 3], angle: 1.1, pen: 0.8 });
}

// Facade texture with windows for distant or background buildings.
export function facade(k, i, night, o = {}) {
  const tones = o.tones || ['#b8a890', '#8a94a0', '#c8b8a0', '#6a5a50', '#a08868'];
  return k.sign(`fac${i % 5}${night ? 'n' : 'd'}${o.key || ''}`, 1, 2, (c, W, H) => {
    const r = random(i * 31 + 1), base = tones[i % tones.length]; c.fillStyle = night ? '#15141a' : base; c.fillRect(0, 0, W, H);
    const cols = 8, rows = 16;
    for (let y = 0; y < rows; y++) { const lit = r(); for (let x = 0; x < cols; x++) {
      if (night) { const on = r() < 0.25 + lit * 0.4; c.fillStyle = on ? r.pick(o.lights || ['#ffd890', '#ffe8b0', '#ffc070', '#c8e0ff']) : '#1e1e28'; }
      else c.fillStyle = r() < 0.5 ? '#4a5868' : '#5a6878';
      c.fillRect((x + 0.15) * W / cols, (y + 0.25) * H / rows, W / cols * 0.7, H / rows * 0.5);
    } }
  }, { glow: night ? (o.glow || 1.6) : 0, repeat: true, px: 256, rough: 0.5 });
}
// A box wrapped in a facade texture; one repeat covers 24 x 48 m.
export function tower(k, mat, x, y, z, w, h, d, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const sx = Math.abs(n.getX(i)) > 0.5 ? d : w; if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, uv.getX(i) * sx / 24, uv.getY(i) * h / 48); }
  k.add(g, mat, x, y + h / 2, z, ry);
}
// The Strip on the horizon.
export function skyline(k, cx, cz, o = {}) {
  const r = random(o.seed || 8), n = o.n || 16, spread = o.spread || 500, s = o.s || 1, night = !!o.night;
  k.flat(() => {
    for (let i = 0; i < n; i++) {
      const x = cx + (i / n - 0.5) * spread + r.range(-10, 10), z = cz + r.range(-60, 60) * s, h = r.range(50, 150) * s, w = r.range(30, 70) * s;
      const mat = facade(k, i, night, { key: 'sky', tones: ['#c8b088', '#a8b0b8', '#d8c8b0', '#8a7060', '#b89a70'], glow: 2.2 });
      tower(k, mat, x, -2, z, w, h, 25 * s, r.range(-0.5, 0.5));
      if (night) k.box(k.neon(r.pick(['#ff4080', '#40c0ff', '#ffb040', '#b060ff']), 3), x, h - 4, z, w + 1, 2.5 * s, 26 * s, { b: 0 });
    }
    // a needle and a pyramid for a familiar horizon
    const m = night ? k.glow('#c8b8ff', 0.8) : k.m('concrete', '#c8c0b8'), px = cx + spread * 0.42;
    k.cyl(m, px, 0, cz, 7 * s, 230 * s, { rt: 4 * s, seg: 8 }); k.cyl(m, px, 200 * s, cz, 16 * s, 18 * s, { rt: 18 * s, seg: 12 }); k.cyl(m, px, 218 * s, cz, 2 * s, 60 * s, { rt: 0.5, seg: 6 });
    k.add(new THREE.ConeGeometry(90 * s, 100 * s, 4), night ? k.m('lacquer', { color: '#1a1a20', glow: '#302818', glowK: 0.5 }) : k.m('lacquer', '#2a2a30'), cx - spread * 0.4, 48 * s, cz + 40, 0.6);
  });
}

// Value noise for terrain.
export function noise2(seed = 1) {
  const r = random(seed), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
  const h = (x, y) => P[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 512];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  return (x, y, oct = 4) => { let s = 0, amp = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { s += n(x * f, y * f) * amp; t += amp; amp *= 0.5; f *= 2.03; } return s / t; };
}
// A ring of mountains around the origin.
export function mountains(k, mat, o = {}) {
  const r0 = o.r0 || 500, r1 = o.r1 || 1100, H = o.h || 160, N = k.lo ? 96 : 220, M = k.lo ? 8 : 16, nz = noise2(o.seed || 3), P = [], U = [], I = [];
  const cx = o.x || 0, cz = o.z || 0;
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const a = (i % N) / N * TAU, t = j / M, r = r0 + (r1 - r0) * t, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const env = Math.sin(Math.min(1, t * 1.3) * PI * 0.5) * (t > 0.8 ? 1 - (t - 0.8) * 2 : 1);
    const big = nz(x / 600 + 10, z / 600 + 10, 3), ridge = 1 - Math.abs(nz(x / 160, z / 160, 4) * 2 - 1);
    const mask = o.mask ? o.mask(a) : 1;
    const y = j === 0 ? -5 : H * env * mask * (0.25 + big * 1.1) * (0.55 + ridge * 0.6);
    P.push(cx + x, y, cz + z); U.push(x / (o.uv || 20), (z + y) / (o.uv || 20));
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  k.flat(() => k.add(geo(P, null, U, I), mat));
}
// Heightfield patch.
export function terrain(k, mat, x0, z0, x1, z1, n, fn, m = n) {
  const P = [], U = [], I = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / m; P.push(x, fn(x, z), z); U.push(x, -z); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  k.add(geo(P, null, U, I), mat);
}
export function ground(k, mat, size = 2000, y = 0, x = 0, z = 0) { k.flat(() => k.floor(mat, x - size / 2, z - size / 2, x + size / 2, z + size / 2, y)); }

// Storefront strip. Front faces +Z.
const SHOPS = [['LIQUOR', '#ff3a4a'], ['PAWN & GOLD', '#ffc030'], ['24H DONUTS', '#ff60c0'], ['CHECKS CASHED', '#40e080'], ['NAILS', '#c070ff'], ['TACO LOCO', '#ff8030'], ['LAUNDRY', '#40c0ff'], ['BAIL BONDS', '#ffe040'], ['SMOG CHECK', '#60ffa0'], ['VIDEO', '#ff5050']];
export function storefront(k, w, h, d, o = {}) {
  const r = random((o.seed || 1) * 17 + 3), night = !!o.night, wall = k.m('stucco', r.pick(['#d8c4a4', '#c8b8a8', '#d0b090', '#b8b0a0']));
  const trimM = k.m('stucco', r.pick(['#8a4a3a', '#3a6a6a', '#6a5a4a']));
  k.box(wall, 0, 0, -0.5, w, h, d - 1); k.box(wall, 0, 3.2, d / 2 - 0.5, w, h - 3.2, 1); k.box(trimM, 0, h, 0, w + 0.3, 0.3, d + 0.3, { b: 0 });
  k.box(trimM, 0, 3.0, d / 2 + 0.6, w, 0.25, 1.6, { b: 0.02 });
  const n = Math.max(1, Math.round(w / 7)), bw = w / n;
  for (let i = 0; i <= n; i++) k.box(wall, -w / 2 + i * bw, 0, d / 2 - 0.5, 0.6, 3.2, 1);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + bw * (i + 0.5), [name, col] = (o.shops || SHOPS)[(i + (o.seed || 0) * 3) % (o.shops || SHOPS).length];
    const lit = night ? k.sign('shopwin' + (i % 3), 2, 1, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff0d0'); g.addColorStop(1, '#a08060'); c.fillStyle = g; c.fillRect(0, 0, W, H); const q = random(i + 9); for (let s = 0; s < 4; s++) for (let b = 0; b < 14; b++) { c.fillStyle = `hsl(${q() * 360},50%,${30 + q() * 30}%)`; c.fillRect(b * W / 14, H * (0.35 + s * 0.16), W / 18, H * 0.12); } }, { glow: 0.9, px: 128 }) : k.m('lacquer', { color: '#26303a', rough: 0.08 });
    k.quad(lit, x, 0.3, d / 2 - 0.98, bw - 0.6, 2.7);
    k.box('brushed_metal', x, 0, d / 2 - 0.95, 0.06, 3, 0.06, { b: 0 }); k.box('brushed_metal', x, 2.3, d / 2 - 0.95, bw - 0.6, 0.06, 0.06, { b: 0 }); k.box(trimM, x, 0, d / 2 - 0.95, bw - 0.6, 0.35, 0.1, { b: 0 });
    if (o.signs !== false) k.quad(k.text(name, 5, 1, night ? { fg: col, bg: '#120c10', neon: true, glow: 2.5, font: SANS, weight: 900, px: 256 } : { fg: col, bg: '#f4f0e8', font: SANS, weight: 900, px: 256 }), x, 3.5, d / 2 + 0.02, Math.min(bw - 1, 5.5), 1.1);
    if (night && o.lights !== false && i % 2 === 0) k.light([x, 3.5, d / 2 + 2], col, 14, 14);
  }
}
export { SANS, label, arcPts, canvasTex };
