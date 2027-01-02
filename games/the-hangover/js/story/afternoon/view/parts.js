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
export function blooms(k, x, y, z, r, n = 20, pal = ['#ffffff']) {
  const mat = k.roses(pal[0]), N = k.min ? 5 : k.lo ? 8 : Math.max(8, Math.min(18, n));
  k.ball(k.m('linen', { color: '#8a8a70', wear: 0, dirt: 0 }), x, y, z, r * 0.65, 1, 8);
  for (let i = 0; i < N; i++) {
    const u = 1 - 1.7 * (i + 0.5) / N, a = i * 2.4, s = Math.sqrt(1 - u * u), q = r * 1.1;
    k.at(x + Math.sin(a) * s * r * 0.8, y + u * r * 0.8, z + Math.cos(a) * s * r * 0.8, a, () => k.quad(mat, 0, -q / 2, 0, q, q), 1, -Math.asin(u));
  }
}
// Leafy cards scattered over a box, to break up clipped hedges.
export function leafy(k, x, y, z, w, h, d, n, size = 1) {
  if (k.min) return; const leaf = k.m('foliage');
  for (let i = 0; i < (k.lo ? n / 2 : n); i++) {
    const s = size * k.rand.range(0.7, 1.3);
    k.quad(leaf, x + k.rand.range(-w / 2, w / 2), y + k.rand.range(0, h) - s / 2, z + k.rand.range(-d / 2, d / 2), s, s, { ry: k.rand() * TAU, rx: k.rand.range(-0.6, 0.3) });
  }
}

// ---------------------------------------------------------------- outdoors
const PAINTS = ['#8a1c1c', '#1c2c4a', '#c8c8c8', '#2a2a2c', '#e8e8e4', '#5a6a5a', '#a89878', '#3a5a7a', '#6a6a70'];
export function parked(k, w, h, d, o = {}) {
  const kind = { pickup: 'pickup', suv: 'suv', van: 'suv' }[o.car] || 'sedan', r = random((o.seed || 0) * 13 + 5);
  k.model(o.cheap ? 'car_lo' : 'car_' + kind, 0, 0, 0, r.range(-0.04, 0.04), 1, { paint: k.vc('car_paint', o.color || (o.car === 'van' ? '#e8e8e4' : r.pick(PAINTS))) });
}
export const palm = (k, x, z, s = 1, y = 0) => k.model(k.rand() < 0.5 ? 'palm0' : 'palm1', x, y, z, k.rand() * TAU, s);
export const tree = (k, x, z, s = 1, y = 0) => k.model(k.rand() < 0.5 ? 'tree0' : 'tree1', x, y, z, k.rand() * TAU, s);
export const bush = (k, x, z, s = 1, y = 0) => k.model('bush', x, y, z, k.rand() * TAU, s);
export const cypress = (k, x, z, s = 1, y = 0) => k.model('cypress', x, y, z, k.rand() * TAU, s);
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
export function railing(k, x0, z0, x1, z1, h = 1.05, mat = 'iron', y = 0, gap = k.lo ? 0.3 : 0.13) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  k.at((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
    k.box(mat, 0, h - 0.04, 0, L, 0.05, 0.06); k.box(mat, 0, 0.1, 0, L, 0.03, 0.03, { b: 0 });
    const n = Math.floor(L / gap); for (let i = 0; i <= n; i++) k.box(mat, -L / 2 + L * i / n, 0.1, 0, 0.018, h - 0.12, 0.018, { b: 0 });
  });
}
export function powerPole(k, h = 10) {
  const w = k.m('wood_dark', { color: '#6a5440', wear: 1.5 });
  k.cyl(w, 0, 0, 0, 0.17, h, { rt: 0.12, seg: 8 }); k.box(w, 0, h - 1, 0, 2.6, 0.12, 0.12); k.box(w, 0, h - 2, 0, 1.8, 0.1, 0.1);
  for (const x of [-1.2, -0.5, 0.5, 1.2]) k.cyl('ceramic', x, h - 0.88, 0, 0.04, 0.14, { seg: 6 });
}
export function wires(k, a, b, h = 10, sag = 0.8, n = 3) {
  const m = k.m('plastic', { color: '#3a3a3a', rough: 0.9 }), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  k.flat(() => { for (const o of [-1.2, 1.2, 0.5, -0.5].slice(0, k.lo ? 2 : n)) {
    const at = t => [a[0] + dx * t + nx * o, h - 0.75 - 4 * t * (1 - t) * sag, a[1] + dz * t + nz * o];
    for (let i = 0; i < 6; i++) k.rod(m, at(i / 6), at((i + 1) / 6), 0.02, 4);
  } });
}
export function streetLamp(k, on, o = {}) {
  const m = k.m('painted_metal', '#5a5e62'), h = o.h || 8;
  k.cyl(m, 0, 0, 0, 0.12, h, { rt: 0.07, seg: 8 }); k.cyl('concrete', 0, 0, 0, 0.25, 0.5, { seg: 8 });
  k.tube(m, [[0, h - 0.3, 0], [0, h + 0.2, 0.8], [0, h + 0.2, 2.4]], 0.05);
  k.box(m, 0, h + 0.1, 2.6, 0.35, 0.15, 0.8, { b: 0.04 });
  k.box(on ? k.glow(o.color || '#ffb060', 6) : k.m('plastic', '#cccccc'), 0, h + 0.08, 2.6, 0.25, 0.03, 0.6, { b: 0 });
  if (on && o.power !== 0) k.light([0, h - 0.2, 2.6], o.color || '#ffa850', o.power || 60, o.range || 22, { at: [0, 0, 3], angle: o.angle ?? 1.1, pen: 0.8 });
}

// Facade texture with windows for distant or background buildings.
export function facade(k, i, night, o = {}) {
  const tones = o.tones || ['#b8a890', '#8a94a0', '#c8b8a0', '#6a5a50', '#a08868'];
  return k.sign(`fac${i % 5}${night ? 'n' : 'd'}${o.key || ''}`, 1, 2, (c, W, H) => {
    const r = random(i * 31 + 1), base = tones[i % tones.length]; c.fillStyle = night ? '#15141a' : base; c.fillRect(0, 0, W, H);
    const cols = 8, rows = 16;
    for (let y = 0; y < rows; y++) { const lit = r(); for (let x = 0; x < cols; x++) {
      if (night) { const on = r() < (o.lit ?? 0.25) + lit * 0.3; c.fillStyle = on ? r.pick(o.lights || ['#ffd890', '#ffe8b0', '#ffc070', '#c8e0ff']) : '#1e1e28'; }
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
// Facades for the horizon: four styles side by side in one texture, tinted per building.
// Each strip covers 48 x 96 m. The bottom-left corner is plain wall for roofs and trim.
function skyFacades(k, night) {
  const key = 'skyfac' + (night ? 'n' : 'd'); if (k.mats.has(key)) return k.mats.get(key);
  const px = k.min ? 256 : k.lo ? 512 : 1024;
  const t = canvasTex(key + px, px, px / 2, (c, W, H) => {
    const r = random(21), sw = W / 4;
    const lit = ['#ffd890', '#ffe8b8', '#ffc070', '#fff2d8', '#c8dcff'];
    for (let i = 0; i < 4; i++) {
      c.save(); c.translate(i * sw, 0); c.beginPath(); c.rect(0, 0, sw, H); c.clip();
      c.fillStyle = night ? ['#1c1a22', '#14161e', '#221c1c', '#181a20'][i] : ['#ffffff', '#c8d4e0', '#f4f0ea', '#e8e8e8'][i]; c.fillRect(0, 0, sw, H);
      const rows = [32, 36, 28, 32][i], cols = [16, 20, 12, 14][i], cw = sw / cols, rh = H / rows;
      for (let y = 0; y < rows; y++) {
        const floor = r();
        for (let x = 0; x < cols; x++) {
          if (night) { const on = r() < 0.22 + floor * 0.35; c.fillStyle = on ? r.pick(lit) : '#262632'; c.globalAlpha = on ? r.range(0.55, 1) : 1; }
          else { const v = r.range(0.85, 1.15); c.fillStyle = i === 1 ? `rgb(${100 * v},${120 * v},${145 * v})` : `rgb(${60 * v},${72 * v},${88 * v})`; }
          const [mx, my, fw, fh] = [[0.18, 0.22, 0.64, 0.56], [0.04, 0.06, 0.92, 0.84], [0.25, 0.15, 0.5, 0.7], [0, 0.3, 1, 0.45]][i];
          c.fillRect((x + mx) * cw, (y + my) * rh, cw * fw, rh * fh);
        }
        c.globalAlpha = 1;
        if (!night && i === 3) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, (y + 0.75) * rh, sw, rh * 0.08); }
      }
      if (i === 1 && !night) { const g = c.createLinearGradient(0, 0, sw, H); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,50,70,.25)'); c.fillStyle = g; c.fillRect(0, 0, sw, H); }
      if (i === 2) { c.fillStyle = night ? '#2a2224' : '#ffffff'; for (let x = 0; x <= cols; x += 2) c.fillRect(x * cw - cw * 0.15, 0, cw * 0.3, H); }
      c.restore();
    }
    c.fillStyle = night ? '#201e26' : '#f2f2f2'; c.fillRect(0, H - 6, 6, 6);
  });
  const p = { map: t, roughness: 0.55, vertexColors: true };
  if (night) Object.assign(p, { emissive: new THREE.Color(0xffffff), emissiveMap: t, emissiveIntensity: 2.0, color: new THREE.Color(0.3, 0.3, 0.3) });
  const m = k.custom(p, false); k.mats.set(key, m); return m;
}
// A prism over an outline of [x, z] points, wrapped in one facade style.
function prism(k, mat, pts, y, h, style, s = 1, top = 1) {
  const P = [], N = [], U = [], I = [], u0 = style / 4 + 0.004, uw = 0.242, TW = 48 * s, TH = 96 * s;
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / pts.length; cz += p[1] / pts.length; }
  const T = pts.map(p => [cx + (p[0] - cx) * top, cz + (p[1] - cz) * top]);
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length, a = pts[i], b = pts[j], A = T[i], B = T[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; const flip = nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[1] + b[1]) / 2 - cz) < 0; if (flip) { nx = -nx; nz = -nz; }
    const segs = Math.max(1, Math.ceil(L / TW)), rows = Math.max(1, Math.ceil(h / TH));
    for (let q = 0; q < segs; q++) for (let w = 0; w < rows; w++) {
      const t0 = q / segs, t1 = (q + 1) / segs, v0 = w / rows, v1 = (w + 1) / rows;
      const at = (t, v) => { const bx = a[0] + (b[0] - a[0]) * t, bz = a[1] + (b[1] - a[1]) * t, tx = A[0] + (B[0] - A[0]) * t, tz = A[1] + (B[1] - A[1]) * t; return [bx + (tx - bx) * v, y + h * v, bz + (tz - bz) * v]; };
      const fu = L / segs / TW, fv = h / rows / TH, o = ((run / TW) % 1) * (1 - fu), n = P.length / 3;
      P.push(...at(t0, v0), ...at(t1, v0), ...at(t1, v1), ...at(t0, v1)); for (let e = 0; e < 4; e++) N.push(nx, 0, nz);
      U.push(u0 + o * uw, 0.02, u0 + (o + fu) * uw, 0.02, u0 + (o + fu) * uw, 0.02 + fv * 0.97, u0 + o * uw, 0.02 + fv * 0.97);
      if (flip) I.push(n, n + 1, n + 2, n, n + 2, n + 3); else I.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
    run += L;
  }
  const n = P.length / 3; P.push(cx, y + h, cz); N.push(0, 1, 0); U.push(0.002, 0.004);
  for (const p of T) { P.push(p[0], y + h, p[1]); N.push(0, 1, 0); U.push(0.002, 0.004); }
  for (let i = 0; i < T.length; i++) {
    const a = T[i], b = T[(i + 1) % T.length], cr = (a[0] - cx) * (b[1] - cz) - (a[1] - cz) * (b[0] - cx), ia = n + 1 + i, ib = n + 1 + (i + 1) % T.length;
    if (cr < 0) I.push(n, ia, ib); else I.push(n, ib, ia);
  }
  k.add(geo(P, N, U, I), mat);
}
const rectPts = (x, z, w, d, ry = 0) => { const c = Math.cos(ry), s = Math.sin(ry); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w / 2) * c + (j * d / 2) * s, z - (i * w / 2) * s + (j * d / 2) * c]); };
const roundPts = (x, z, r, n = 12, rz = r) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, z + Math.sin(i / n * TAU) * rz]);
const bendPts = (x, z, w, d, bend, n = 6) => { const A = [], B = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, o = (1 - t * t) * bend; A.push([x + t * w / 2, z + o - d / 2]); B.unshift([x + t * w / 2, z + o + d / 2]); } return [...A, ...B]; };

// The Strip on the horizon: resort towers in clusters, a few landmarks, and low sprawl in front.
export function skyline(k, cx, cz, o = {}) {
  const r = random(o.seed || 8), n = Math.round((o.n || 16) * (k.min ? 0.8 : k.lo ? 1.1 : 1.6)), spread = o.spread || 500, s = o.s || 1, night = !!o.night;
  const F = skyFacades(k, night), col = c => { const q = new THREE.Color(c); return { vc: true, mat: F, c: [q.r, q.g, q.b] }; };
  const TONES = night ? ['#ffffff', '#ffd8a0', '#c8d8ff', '#ffc8e0', '#fff0d0'] : ['#e0d4bc', '#d0b890', '#c09048', '#a8b4c0', '#a08c78', '#e4e0d8', '#5a6878', '#b08060', '#88a4b0', '#4a4c54'];
  const NEON = ['#ff4080', '#40c0ff', '#ffb040', '#b060ff', '#40ffb0', '#ff6040'].map(c => k.neon(c, 3));
  const trim = c => (night ? k.glow(c, 0.5) : k.vc('concrete', c, { relief: false }));
  const solid = c => (night ? k.m('concrete', { color: '#2a2830', glow: c, glowK: 0.25 }) : k.vc('concrete', c, { relief: false }));
  // Which way the viewer is.
  const toward = o.face ?? (Math.abs(cz) > 100 ? -Math.sign(cz) : 1);
  k.flat(() => {
    for (let i = 0; i < n; i++) {
      const u = (i + r.range(0.1, 0.9)) / n - 0.5, x = cx + u * spread, z = cz + r.range(-70, 70) * s;
      const swell = 0.5 + 0.5 * Math.exp(-((u * 2.2) ** 2)) + 0.2 * Math.sin(u * 11 + (o.seed || 8));
      const h = r.range(70, 140) * s * swell, w = r.range(32, 68) * s, d = r.range(20, 30) * s, ry = r.range(-0.45, 0.45);
      const style = r.int(0, 3), tone = r.pick(TONES), m = col(tone), form = r.int(0, 5), y = -2;
      const cap = (pts, yy, hh, tp = 1) => prism(k, m, pts, yy, hh, style, s, tp);
      if (form === 0) { // stepped slab
        cap(rectPts(x, z, w, d, ry), y, h * 0.8); cap(rectPts(x, z, w * 0.7, d * 0.85, ry), y + h * 0.8, h * 0.2);
      } else if (form === 1) { // curved front
        cap(bendPts(x, z, w * 1.3, d * 0.8, d * 1.2 * toward, k.lo ? 4 : 7), y, h);
      } else if (form === 2) { // three wings
        for (let a = 0; a < 3; a++) { const t = ry + a * TAU / 3; cap(rectPts(x + Math.cos(t) * w * 0.25, z - Math.sin(t) * w * 0.25, w * 0.55, d * 0.7, t), y, h); }
        cap(roundPts(x, z, d * 0.6, 8), y + h, 10 * s);
      } else if (form === 3) { // round tower
        cap(roundPts(x, z, w * 0.35, k.lo ? 8 : 14), y, h); cap(roundPts(x, z, w * 0.25, 10), y + h, 12 * s, 0.7);
      } else if (form === 4) { // twins
        for (const e of [-1, 1]) cap(rectPts(x + e * w * 0.3, z, w * 0.42, d, ry * 0.5), y, h * (e > 0 ? 1 : 0.85));
      } else { // tapering glass
        prism(k, m, rectPts(x, z, w * 0.8, d * 1.2, ry), y, h * 1.1, 1, s, 0.8);
      }
      // crown, rooftop plant and podium
      if (form === 0 || form === 1 || form === 4) {
        const cw = form === 4 ? w * 0.42 : form === 0 ? w * 0.7 : w * 1.3, ox = form === 4 ? w * 0.3 : 0, oz = form === 1 ? d * 0.6 * toward : 0, cr = form === 0 ? ry : form === 4 ? ry * 0.5 : 0;
        if (form !== 1) {
          k.box(night ? NEON[i % 6] : trim(r.pick(['#f0e8d8', '#8a4a3a', '#4a6a7a', '#c8a050'])), x + ox, y + h - 5 * s, z + oz, cw + 1.5, 5 * s, d * (form === 0 ? 0.85 : 1) + 1.5, { ry: cr, b: 0 });
          if (!k.min) k.box(solid('#b8b0a4'), x + ox, y + h, z, cw * 0.4, 8 * s, d * 0.5, { ry: cr, b: 0 });
        } else if (night) k.box(NEON[i % 6], x, y + h - 3 * s, z + oz, cw * 0.8, 3 * s, d, { b: 0 });
      } else if (night) k.cyl(NEON[i % 6], x, y + h * (form === 5 ? 1.1 : 1) - 3 * s, z, (form === 3 ? w * 0.35 : form === 5 ? w * 0.3 : d * 0.62) + 1, 3 * s, { seg: 10 });
      if (!k.min && r() < 0.3) k.cyl(solid('#8a8a8a'), x, y + h, z, 1.2 * s, 25 * s, { rt: 0.4, seg: 4 });
      if (!k.lo || i % 2) prism(k, col(r.pick(TONES)), rectPts(x, z + toward * 10 * s, w * 1.5, d * 2.4, ry * 0.3), y, r.range(14, 28) * s, 3, s);
    }
    // landmarks: a needle, a pyramid, a lattice tower, a bell tower, a wheel
    const stone = solid('#d8d0c4'), px = cx + spread * 0.44;
    k.cyl(night ? k.glow('#c8b8ff', 0.7) : stone, px, 0, cz, 9 * s, 230 * s, { rt: 5 * s, seg: 8 });
    for (let a = 0; a < 3; a++) { const t = a * TAU / 3; k.beam(stone, [px + Math.cos(t) * 22 * s, 0, cz + Math.sin(t) * 22 * s], [px + Math.cos(t) * 5 * s, 120 * s, cz + Math.sin(t) * 5 * s], 6 * s); }
    k.cyl(stone, px, 195 * s, cz, 8 * s, 12 * s, { rt: 20 * s, seg: 12 }); k.cyl(night ? NEON[1] : solid('#3a4450'), px, 207 * s, cz, 20 * s, 10 * s, { seg: 12 });
    k.cyl(stone, px, 217 * s, cz, 20 * s, 8 * s, { rt: 12 * s, seg: 12 }); k.cyl(stone, px, 225 * s, cz, 2.5 * s, 60 * s, { rt: 0.5, seg: 6 });
    const qx = cx - spread * 0.4;
    k.add(new THREE.ConeGeometry(80 * s, 90 * s, 4), night ? k.m('lacquer', { color: '#1a1a20', glow: '#403018', glowK: 0.6 }) : k.m('concrete', { color: '#4a4c54', relief: false, rough: 0.2, metal: 0.5 }), qx, 43 * s, cz + 40 * toward, 0.6);
    k.add(new THREE.ConeGeometry(16 * s, 18 * s, 4), night ? k.glow('#fff0c0', 4) : k.m('concrete', { color: '#e8e0c8', relief: false }), qx, 79.5 * s, cz + 40 * toward, 0.6);
    if (!k.min) {
      const ex = cx + spread * 0.12, ez = cz + toward * 90 * s, iron = night ? k.glow('#ffc060', 1.6) : solid('#7a6a58');
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.beam(iron, [ex + a * 26 * s, 0, ez + b * 26 * s], [ex + a * 10 * s, 60 * s, ez + b * 10 * s], 6 * s); k.beam(iron, [ex + a * 10 * s, 60 * s, ez + b * 10 * s], [ex + a * 3 * s, 130 * s, ez + b * 3 * s], 4 * s); }
      k.box(iron, ex, 30 * s, ez, 42 * s, 5 * s, 42 * s, { b: 0 }); k.box(iron, ex, 60 * s, ez, 26 * s, 5 * s, 26 * s, { b: 0 }); k.box(iron, ex, 128 * s, ez, 10 * s, 10 * s, 10 * s, { b: 0 }); k.cyl(iron, ex, 138 * s, ez, 2 * s, 25 * s, { rt: 0.5, seg: 4 });
      const bx = cx - spread * 0.15, bz = cz + toward * 95 * s;
      k.box(solid('#b86a48'), bx, 0, bz, 16 * s, 95 * s, 16 * s, { b: 0 }); k.box(stone, bx, 95 * s, bz, 18 * s, 18 * s, 18 * s, { b: 0 });
      k.add(new THREE.ConeGeometry(12 * s, 28 * s, 4), solid('#5a8a78'), bx, 127 * s, bz, PI / 4);
      const wx = cx + spread * 0.28, wz = cz - toward * 20, R = 70 * s, wy = 85 * s, wm = night ? NEON[3] : solid('#e8e8ec');
      k.add(new THREE.TorusGeometry(R, 2.2 * s, 4, 32), wm, wx, wy, wz);
      for (let a = 0; a < 12; a++) { const t = a / 12 * TAU; k.beam(wm, [wx, wy, wz], [wx + Math.cos(t) * R, wy + Math.sin(t) * R, wz], 1.2 * s); if (a % 2 === 0) k.box(wm, wx + Math.cos(t) * R, wy + Math.sin(t) * R - 4 * s, wz, 8 * s, 8 * s, 8 * s, { b: 0 }); }
      for (const e of [-1, 1]) k.beam(wm, [wx + e * 30 * s, 0, wz], [wx, wy, wz], 4 * s);
      // a castle with turrets
      const kx = cx - spread * 0.28, kz = cz + toward * 80 * s;
      prism(k, col(night ? '#fff0d0' : '#f0ece4'), rectPts(kx, kz, 90 * s, 30 * s), -2, 80 * s, 2, s);
      for (let a = 0; a < 5; a++) { const tx = kx + (a - 2) * 20 * s, th = (a % 2 ? 95 : 80) * s; k.cyl(stone, tx, 0, kz + toward * 16 * s, 7 * s, th, { seg: 8 }); k.cyl(night ? NEON[a % 2 ? 0 : 1] : solid(['#c83a30', '#3a5ac8', '#d8a830'][a % 3]), tx, th, kz + toward * 16 * s, 9 * s, 20 * s, { rt: 0.5, seg: 8 }); }
    }
    // sprawl in front and beyond the ends
    const low = Math.round(n * (k.min ? 1 : k.lo ? 2 : 4)), LOW = night ? TONES : ['#b8a890', '#a89880', '#c0b4a0', '#988878', '#b0a090'];
    for (let i = 0; i < low; i++) {
      const x = cx + r.range(-0.85, 0.85) * spread, z = cz + toward * r.range(60, o.depth ?? 220) * s, w = r.range(16, 44) * s, h = r.range(6, 16) * s * (r() < 0.1 ? 2 : 1);
      prism(k, col(r.pick(LOW)), rectPts(x, z, w, r.range(15, 40) * s, r.range(-0.2, 0.2)), -2, h, r.int(0, 3), s);
    }
  });
}

// Value noise for terrain.
export function noise2(seed = 1) {
  const r = random(seed), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
  const h = (x, y) => P[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 512];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  return (x, y, oct = 4) => { let s = 0, amp = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { s += n(x * f, y * f) * amp; t += amp; amp *= 0.5; f *= 2.03; } return s / t; };
}
// A ring of mountains around the origin. Give a vertex-coloured material (k.vc) to get shaded gullies and pale skirts.
export function mountains(k, mat, o = {}) {
  const r0 = o.r0 || 500, r1 = o.r1 || 1100, H = o.h || 160, N = k.lo ? 128 : o.n || 320, M = k.lo ? 10 : o.m || 22, nz = noise2(o.seed || 3), P = [], U = [], I = [], C = [];
  const cx = o.x || 0, cz = o.z || 0, sc = (o.scale || 1) * (r0 / 600);
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const a = (i % N) / N * TAU, t = j / M, r = r0 + (r1 - r0) * t, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const env = Math.pow(Math.sin(Math.min(1, t / 0.75) * PI * 0.5), 1.6) * (t > 0.75 ? 1 - (t - 0.75) * 2.4 : 1);
    const big = nz(x / (420 * sc) + 10, z / (420 * sc) + 10, 3);
    let ridge = 0, amp = 0.55, f = 1 / (150 * sc);
    for (let q = 0; q < 4; q++) { const v = 1 - Math.abs(nz(x * f + q * 7, z * f, 1) * 2 - 1); ridge += v * v * amp; amp *= 0.5; f *= 2.1; }
    const mask = o.mask ? o.mask(a) : 1, mass = Math.max(0, (big - 0.3) * 2.2);
    const y = j === 0 ? -4 : H * env * mask * (0.15 + mass) * (0.45 + ridge * 0.9);
    P.push(cx + x, y, cz + z); U.push(x / (o.uv || 20), (z + y) / (o.uv || 20));
    const c = 0.62 + 0.5 * Math.min(1, ridge) + (1 - Math.min(1, t * 3)) * 0.35; C.push(c, c * 0.98, c * 0.97);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = geo(P, null, U, I); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  k.flat(() => k.add(g, mat));
}
// Heightfield patch. tint(x, z, y) -> [r, g, b] multiplies a vertex-coloured material.
export function terrain(k, mat, x0, z0, x1, z1, n, fn, m = n, tint) {
  const P = [], U = [], I = [], C = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / m, y = fn(x, z); P.push(x, y, z); U.push(x, -z); if (tint) C.push(...tint(x, z, y)); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = geo(P, null, U, I); if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  k.add(g, mat);
}
export function ground(k, mat, size = 2000, y = 0, x = 0, z = 0) { k.flat(() => k.floor(mat, x - size / 2, z - size / 2, x + size / 2, z + size / 2, y)); }

// Storefront strip. Front faces +Z.
export const SHOPS = [['LIQUOR', '#ff3a4a'], ['PAWN & GOLD', '#ffc030'], ['24H DONUTS', '#ff60c0'], ['CHECKS CASHED', '#40e080'], ['NAILS', '#c070ff'], ['TACO LOCO', '#ff8030'], ['LAUNDRY', '#40c0ff'], ['BAIL BONDS', '#ffe040'], ['SMOG CHECK', '#60ffa0'], ['VIDEO', '#ff5050'], ['MOTEL', '#ff4060'], ['COCKTAILS', '#40d0ff'], ['WEDDINGS', '#ff90d0'], ['PIZZA', '#ffb040'], ['TATTOO', '#a0ff40'], ['CASINO', '#ffd060']];
export function shopSigns(k, night) {
  return k.atlas('shops' + (night ? 'n' : 'd'), 2, 8, 256, 64, (c, W, H, i) => {
    const [name, col] = SHOPS[i];
    c.fillStyle = night ? '#0c0a10' : i % 3 ? '#f4f0e8' : '#2a3440'; c.fillRect(0, 0, W, H);
    if (night) { c.strokeStyle = col; c.lineWidth = H * 0.05; c.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H * 0.84); }
    label(c, name, W / 2, H * 0.54, H * 0.62, night || i % 3 === 0 ? col : ['#b01818', '#1a4a8a', '#1a6a3a'][i % 3], { font: SANS, weight: 900, max: W * 0.88, glow: night ? col : null });
  }, night ? { glow: 2.4 } : { px: 1024 });
}
export function storefront(k, w, h, d, o = {}) {
  const r = random((o.seed || 1) * 17 + 3), night = !!o.night, cheap = o.cheap;
  const wall = k.vc('stucco', r.pick(['#d8c4a4', '#c8b8a8', '#d0b090', '#b8b0a0']), { relief: false }), trimM = k.vc('stucco', r.pick(['#8a4a3a', '#3a6a6a', '#6a5a4a']), { relief: false });
  const signs = shopSigns(k, night);
  const lit = night ? k.sign('shopwin', 2, 1, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff0d0'); g.addColorStop(1, '#806048'); c.fillStyle = g; c.fillRect(0, 0, W, H); const q = random(9); for (let s = 0; s < 4; s++) for (let b = 0; b < 14; b++) { c.fillStyle = `hsl(${q() * 360},50%,${25 + q() * 30}%)`; c.fillRect(b * W / 14, H * (0.35 + s * 0.16), W / 18, H * 0.12); } c.fillStyle = '#222'; c.fillRect(W * 0.48, 0, W * 0.04, H); c.fillRect(0, H * 0.25, W, H * 0.03); }, { glow: 0.8, px: 128 }) : k.m('lacquer', { color: '#26303a', rough: 0.08 });
  k.box(wall, 0, 0, -0.5, w, h, d - 1, { b: 0 }); k.box(wall, 0, 3.2, d / 2 - 0.5, w, h - 3.2, 1, { b: 0 }); k.box(trimM, 0, h, 0, w + 0.3, 0.3, d + 0.3, { b: 0 });
  k.box(trimM, 0, 3.0, d / 2 + 0.6, w, 0.25, 1.6, { b: 0 });
  const n = Math.max(1, Math.round(w / 7)), bw = w / n;
  for (let i = 0; i <= n; i++) k.box(wall, -w / 2 + i * bw, 0, d / 2 - 0.5, 0.6, 3.2, 1, { b: 0 });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + bw * (i + 0.5), id = o.shops ? o.shops[i % o.shops.length] : (i + (o.seed || 0) * 5) % 16, col = SHOPS[id][1];
    k.quad(lit, x, 0.3, d / 2 - 0.98, bw - 0.6, 2.9);
    if (!cheap) { k.box('brushed_metal', x, 0, d / 2 - 0.95, 0.06, 3, 0.06, { b: 0 }); k.box('brushed_metal', x, 2.3, d / 2 - 0.95, bw - 0.6, 0.06, 0.06, { b: 0 }); }
    k.box(trimM, x, 0, d / 2 - 0.95, bw - 0.6, 0.35, 0.1, { b: 0 });
    k.quad(signs.mat, x, 3.45, d / 2 + 0.03, Math.min(bw - 1, 5.2), Math.min(1.3, h - 3.55), { cell: signs.cell(id) });
    if (night && o.lights !== false && i % (o.every || 2) === 0) k.light([x, 3.5, d / 2 + 2], col, o.power || 14, 14);
  }
}
// A tall roadside sign.
export function pylon(k, h, ids, night, o = {}) {
  const signs = shopSigns(k, night), post = k.m('painted_metal', '#4a4e54');
  for (const s of [-1, 1]) k.cyl(post, s * 1.1, 0, 0, 0.15, h, { seg: 8 });
  ids.forEach((id, i) => {
    const y = h - 1.4 - i * 1.5; k.box(post, 0, y - 0.1, 0, 5.4, 1.5, 0.5, { b: 0 });
    for (const f of [1, -1]) k.quad(signs.mat, 0, y, f * 0.27, 5.2, 1.3, { cell: signs.cell(id), ry: f > 0 ? 0 : PI });
  });
  if (night) { const c = k.neon(['#ff4060', '#40c0ff', '#ffc040'][ids[0] % 3], 4); k.box(c, 0, h, 0, 5.6, 0.1, 0.6, { b: 0 }); if (o.light !== false) k.light([0, h - 2, 2], SHOPS[ids[0]][1], 20, 16); }
}
// A suburban house facing +Z.
export function house(k, w, d, o = {}) {
  const r = random((o.seed || 1) * 7 + 1), h = o.h || (r() < 0.5 ? 3.4 : 6.2), wall = k.vc('stucco', r.pick(['#d8c8b0', '#c8b098', '#e0d4c0', '#b8a898']), { relief: false });
  k.box(wall, 0, 0, 0, w, h, d, { b: 0 });
  const e = 0.5, rh = Math.min(3, d * 0.28), hw = w / 2 + e, hd = d / 2 + e, r0 = Math.max(0.3, hw - hd);
  for (const s of [1, -1]) {
    k.grid('roof_tile', 1, 1, (u, v) => [s * (u * 2 - 1) * (hw + (r0 - hw) * v), h + rh * v, s * hd * (1 - v)], { su: w, sv: hd });
    k.grid('roof_tile', 1, 1, (u, v) => [s * (hw + (r0 - hw) * v), h + rh * v, -s * (u * 2 - 1) * hd * (1 - v)], { su: d, sv: hd });
  }
  const off = k.m('lacquer', { color: '#26303a', rough: 0.08 }), on = k.glow('#ffb868', 1.1), n = Math.floor(w / 3.5);
  for (let f = 0; f < (h > 5 ? 2 : 1); f++) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n);
    if (f === 0 && i === (n >> 1)) { k.quad(k.vc('wood_dark', '#806050'), x, 0, d / 2 + 0.03, 1.2, 2.3, { m: true }); continue; }
    k.quad(o.night && r() < 0.55 ? on : off, x, 0.9 + f * 3, d / 2 + 0.03, 1.5, 1.5);
  }
  if (o.garage) k.quad(k.vc('stucco', '#e8e4dc', { relief: false }), w / 2 - 2.5, 0, d / 2 + 0.05, 4, 2.4, { m: true });
}
export { SANS, label, arcPts, canvasTex };

// A soft-edged band lying on the ground (dirt tracks, worn paths, verges). pts: [[x, z], ...]
export function band(k, pts, w, color = '#8a7458', o = {}) {
  const mat = k.sign('band' + color, 1, 4, (c, W, H) => {
    const r = random(4); c.fillStyle = color; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 1500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.1)'; c.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
    if (o.ruts !== false) for (const u of [0.36, 0.64]) { c.fillStyle = 'rgba(40,25,10,.25)'; c.fillRect(W * u - W * 0.04, 0, W * 0.08, H); }
    const im = c.getImageData(0, 0, W, H), nz = noise2(2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = Math.min(x, W - 1 - x) / (W * 0.3), t = y / H * TAU, n = nz(x / W * 6 + Math.cos(t) * 2, Math.sin(t) * 2 + 5, 3);
      im.data[(y * W + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, (e + (n - 0.5) * 1.2) * 1.5));
    }
    c.putImageData(im, 0, 0);
  }, { alpha: true, repeat: true, px: 512, rough: 1 });
  mat.opacity = o.opacity ?? 0.8; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2;
  const P = [], U = [], I = [], N = []; let d = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L * w / 2, nz = dx / L * w / 2;
    if (i) d += Math.hypot(p[0] - a[0], p[1] - a[1]);
    const y = o.y ?? 0.02; P.push(p[0] - nx, y, p[1] - nz, p[0] + nx, y, p[1] + nz); N.push(0, 1, 0, 0, 1, 0); U.push(0, d / (w * 4), 1, d / (w * 4));
    if (i) { const q = i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
  });
  k.flat(() => k.add(geo(P, N, U, I), mat));
}

// A sunken swimming pool. The caller lays the deck around it.
export function poolBasin(k, x0, z0, x1, z1, o = {}) {
  const D = o.depth || 1.6, tile = k.m('tile_pool', o.glow ? { glow: '#40c0e0', glowK: o.glow } : {}), cope = o.cope || k.m('limestone', { color: '#e0d6c4' });
  k.floor(tile, x0, z0, x1, z1, -D);
  const S = sides([x0, z0, x1, z1]);
  for (const s of Object.values(S)) k.at(s.o[0], 0, s.o[1], s.ry, () => { k.quad(tile, 0, -D, 0, s.len, D, { m: true }); k.box(cope, 0, -0.05, -0.2, s.len + 0.8, 0.1, 0.45, { b: 0.01 }); });
  for (let i = 0; i < 3; i++) k.box(tile, x0 + 1.2, -D, z1 - 0.2 - i * 0.4, 2.4, D - 0.35 - i * 0.35, 0.4, { b: 0 });
  k.flat(() => k.floor(o.water || 'pool_water', x0, z0, x1, z1, -0.15));
}
// A deck around a rectangular hole.
export function deckAround(k, mat, [X0, Z0, X1, Z1], [x0, z0, x1, z1], y = 0) {
  k.flat(() => { k.floor(mat, X0, Z0, X1, z0, y); k.floor(mat, X0, z1, X1, Z1, y); k.floor(mat, X0, z0, x0, z1, y); k.floor(mat, x1, z0, X1, z1, y); });
}
export function parasol(k, x, z, color = '#e8dcc0') {
  k.cyl('concrete', x, 0, z, 0.25, 0.08); k.cyl('wood_light', x, 0, z, 0.025, 2.5);
  k.lathe(k.m('fabric', { color, double: true, scatter: 0.6, trans: 0.6 }), x, 2.0, z, [[1.5, 0], [1.5, 0.12], [0.8, 0.35], [0, 0.6]], 8);
}
