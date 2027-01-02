// Rosharan building: thick stormward backs, sheltered fronts, and the varied fronts of each city.
import { col, tint, mixc, lerp, clamp, ss, gn } from './out-kit.js';
import { pane, banner, awning, lampGlass, pennant, jar, crate, keg, sacks, ruinWall } from './out-props.js';

const TAU = Math.PI * 2;
const G = (nu, nv, f) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv)));

export const STYLES = {
  alethi: { wall: ['#c8b8a0', '#b09878', '#c8a888', '#a0a0a0', '#c4b4a4', '#b8a0a0'], mat: ['plaster', 'ashlar', 'stone', 'plaster'], trim: '#d0c4b0', roof: ['#8a7060', '#6a7078', '#7a6458'], wood: ['#6a5040', '#4a5a6a', '#5a4a3a'], cloth: ['#2c4478', '#7a2e28', '#8a6a30', '#3a5a48'], tops: ['slope', 'flat', 'dome', 'step', 'slope'], floors: [2, 4] },
  kholinar: { wall: ['#cbbb9f', '#c0a078', '#b8b4b0', '#a89888', '#c8b098', '#a8a8b0'], mat: ['ashlar', 'plaster', 'stone', 'plaster'], trim: '#d8ccb4', roof: ['#5a6a88', '#8a6a50', '#6a6a70'], wood: ['#3e4c66', '#6a5040', '#7a3a30'], cloth: ['#2c4478', '#2c4478', '#a08040', '#7a2e28'], tops: ['dome', 'slope', 'spire', 'step', 'flat'], floors: [2, 4] },
  kharbranth: { wall: ['#c89a78', '#b88a70', '#d0b090', '#a88070', '#c0a0a0', '#b8a080'], mat: ['plaster', 'plaster', 'stone'], trim: '#d8c8b0', roof: ['#9a5a48', '#7a4a50', '#8a6a58'], wood: ['#5a3a50', '#3a5a5a', '#6a4a38'], cloth: ['#6a2a50', '#a0602a', '#2e5a6a', '#8a3a3a'], tops: ['slope', 'dome', 'step', 'bell'], floors: [3, 5] },
  thaylen: { wall: ['#c8c4b8', '#b0b0a8', '#c0b8a4', '#a8b0b0'], mat: ['ashlar', 'stone', 'plaster'], trim: '#d8d4c8', roof: ['#4a6a68', '#5a6470', '#6a5a50'], wood: ['#2e5a50', '#5a4a3a', '#34506a'], cloth: ['#1f5a4a', '#8a5a2a', '#34506a'], tops: ['gable', 'slope', 'dome', 'gable'], floors: [2, 4] },
  azir: { wall: ['#c8a070', '#b88a60', '#d0b080', '#a87858'], mat: ['plaster', 'ashlar', 'plaster'], trim: '#d8b888', roof: ['#b07840', '#8a5a30', '#c09050'], wood: ['#6a3a20', '#7a5a2a'], cloth: ['#a06a20', '#8a2a20', '#5a3a6a', '#2a6a6a'], tops: ['dome', 'dome', 'onion', 'step'], floors: [2, 4], bronze: true },
  village: { wall: ['#b8a890', '#a89880', '#c0b098', '#a09080'], mat: ['plaster', 'stone', 'crem'], trim: '#a89c88', roof: ['#8a7860', '#7a6a58'], wood: ['#6a5440', '#5a6048', '#6a4a40'], cloth: ['#7a5a3a', '#5a6a4a', '#8a4a3a'], tops: ['slope'], floors: [1, 2] },
};

/** Outline of an arched opening, anticlockwise from bottom left. */
export function archPts(w, h, kind = 'round', n = 6) {
  const r = w / 2, pts = [[-r, 0], [r, 0]];
  if (kind === 'flat') return [...pts, [r, h], [-r, h]];
  const rise = kind === 'point' ? r * 1.3 : kind === 'seg' ? r * 0.4 : r, s = h - rise;
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * Math.PI; let x = Math.cos(a) * r, y = Math.sin(a) * rise; if (kind === 'point') { const u = 1 - Math.abs(t * 2 - 1); x = (t < 0.5 ? 1 : -1) * r * (1 - u) ** 0.8 * (1 - u * 0.2); y = rise * Math.sin(u * 1.5708) ** 1.2; } pts.push([x, s + y]); }
  return pts;
}
/** Fills an outline on the plane z. */
export function fill(g, key, pts, x, y, z, c, h = 1, always = 0) {
  const b = g.buf(key), C = col(c), o = b.n; let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; } cx /= pts.length; cy /= pts.length;
  const raw = key === 'pane';
  g.v(b, x + cx, y + cy, z, 0, 0, 1, C, raw ? 1 : 0.5, raw ? always : cx, raw ? 0.8 : -cy);
  for (const p of pts) g.v(b, x + p[0], y + p[1], z, 0, 0, 1, C, raw ? 1 : 0.5, raw ? always : p[0], raw ? clamp(1 - (p[1] / h) * 0.8, 0, 1) : -p[1]);
  for (let i = 0; i < pts.length; i++) b.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % pts.length));
}
/** A moulded surround standing out from the wall around an outline. */
export function surround(g, key, pts, x, y, z, t, d, c) {
  let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; } cx /= pts.length; cy /= pts.length;
  const out = pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; let nx = (p[1] - a[1]) + (b[1] - p[1]), ny = -(p[0] - a[0]) - (b[0] - p[0]); const l = Math.hypot(nx, ny) || 1; return [p[0] + (nx / l) * t, p[1] + (ny / l) * t]; });
  for (let i = 1; i < pts.length; i++) {
    const j = (i + 1) % pts.length, A = pts[i], B = pts[j], C = out[j], D = out[i], P = (p, zz) => [x + p[0], y + p[1], zz];
    g.quad(key, P(A, z + d), P(D, z + d), P(C, z + d), P(B, z + d), c);
    g.quad(key, P(A, z), P(A, z + d), P(B, z + d), P(B, z), c, 0.6, 0.6);
    g.quad(key, P(D, z + d), P(D, z), P(C, z), P(C, z + d), c, 0.85);
  }
}
const LIT = ['#e09848', '#d88838', '#e8b060', '#c87838', '#90b8e0'];

/** One window on the front plane z = 0. */
export function window_(g, R, x, y, w, h, S, o) {
  const kind = o.arch || 'round', lit = R() < (o.lit ?? 0.45), c = lit ? (R() < 0.08 ? LIT[4] : LIT[R.int(0, 3)]) : null;
  if (o.lod) { pane(g, x, y, 0.04, w, h, c); return; }
  const pts = archPts(w, h, kind, kind === 'point' ? 6 : 6);
  fill(g, c ? 'pane' : 'glass', pts, x, y, 0.03, c || '#1c2024', h);
  surround(g, 'ashlar', pts, x, y, 0, 0.14, 0.16, S.trim);
  g.box('ashlar', w + 0.5, 0.12, 0.34, x, y - 0.12, 0.14, S.trim, { bev: 0 });
  const bar = kind === 'flat' ? h : h - w * 0.3;
  g.box('wood', 0.06, bar, 0.05, x, y, 0.06, o.wood, { bev: 0, skip: 'kbt' }); g.box('wood', w, 0.05, 0.05, x, y + h * 0.55, 0.06, o.wood, { bev: 0, skip: 'klr' });
  if (o.shutters) for (const s of [-1, 1]) { if (o.shut && !lit) g.box('planks', w / 2, h * 0.85, 0.06, x + s * w / 4, y, 0.1, o.wood, { bev: 0, skip: 'k' }); else g.box('planks', w * 0.48, h * 0.85, 0.06, x + s * (w * 0.75 + 0.16), y, 0.05, o.wood, { bev: 0, skip: 'k' }); }
  if (o.boxes && R() < 0.5) { g.box('wood', w, 0.22, 0.3, x, y - 0.36, 0.3, '#6a5440', { bev: 0 }); for (let i = 0; i < 4; i++) g.ball('leafy', 0.16, x - w * 0.36 + i * w * 0.24, y - 0.08, 0.3, R.pick(['#4a6a30', '#5a7a38', '#a04a50', '#c09040']), [1, 0.8, 1], 5); }
}
export function door(g, R, x, w, h, S, o) {
  const pts = archPts(w, h, o.arch === 'flat' ? 'seg' : o.arch || 'round');
  if (o.lod) { pane(g, x, 0, 0.04, w, h, null); return; }
  fill(g, 'planks', pts, x, 0.15, 0.04, o.wood, h);
  surround(g, 'ashlar', pts, x, 0.15, 0, 0.25, 0.28, S.trim);
  g.box('ashlar', w + 0.9, 0.18, 0.8, x, -0.02, 0.4, tint(S.trim, 0.85), { bev: 0.02 });
  g.box('iron', 0.05, h * 0.9, 0.04, x, 0.15, 0.07, '#ffffff', { bev: 0 }); for (const y of [0.6, 1.7]) g.box('iron', w * 0.9, 0.07, 0.04, x, y, 0.07, '#ffffff', { bev: 0 });
  if (o.hood) { g.box('ashlar', w + 1.2, 0.2, 1.0, x, h + 0.55, 0.5, S.trim, { bev: 0.03 }); for (const s of [-1, 1]) g.beam('ashlar', [x + s * (w / 2 + 0.35), h - 0.2, 0.05], [x + s * (w / 2 + 0.35), h + 0.55, 0.8], 0.18, 0.18, S.trim); }
}

export function dome(g, key, x, y, z, r, c, { h = 1, seg = 16, onion = false, ribs = 0, drum = 0, drumC = '#c8b8a0', finial = true } = {}) {
  if (drum) { g.lathe('ashlar', [[r * 1.02, 0], [r * 1.02, drum], [r * 1.1, drum + r * 0.06], [r * 1.1, drum + r * 0.14], [r, drum + r * 0.14]], x, y, z, drumC, seg); y += drum + r * 0.14; }
  const prof = [], n = seg > 12 ? 8 : 5;
  for (let i = 0; i <= n; i++) { const t = i / n; prof.push(onion ? [r * (t < 0.3 ? 0.9 + Math.sin((t / 0.3) * 1.57) * 0.25 : 1.15 * Math.max(0, Math.cos(((t - 0.3) / 0.7) * 1.5708)) ** 1.6), t * r * 1.7 * h] : [r * Math.cos(t * 1.5708), r * h * Math.sin(t * 1.5708)]); }
  g.lathe(key, prof, x, y, z, c, seg, { smooth: true });
  for (let i = 0; i < ribs; i++) { const a = (i / ribs) * TAU; g.tube(key === 'gold' ? 'gold' : 'ashlar', prof.slice(0, -1).map(([q, yy]) => [x + Math.cos(a) * q * 1.01, y + yy, z + Math.sin(a) * q * 1.01]), r * 0.035, key === 'gold' ? '#ffffff' : drumC, 4); }
  const top = y + prof[n][1];
  if (finial) g.lathe('gold', [[r * 0.08, -r * 0.05], [r * 0.05, r * 0.15], [r * 0.1, r * 0.25], [r * 0.03, r * 0.35], [0, r * 0.8]], x, top, z, '#e0c090', 6);
  return top;
}

/** Storm-backed body: sheer front at z = 0, back sweeping down to the ground at z = -d. */
function wedge(g, key, w, d, h, c, { n = 6, drop = 0.75, top = 0.35 } = {}) {
  const prof = [[0, -0.5], [0, h], [-d * top, h]];
  for (let i = 1; i <= n; i++) { const t = i / n, a = t * 1.5708; prof.push([-d * top - d * (1 - top) * Math.sin(a), h - h * drop * (1 - Math.cos(a))]); }
  prof.push([-d, -0.5]);
  // roof sweep and sides
  const P = prof.slice(1).map(([z, y]) => [[-w / 2, y, z], [w / 2, y, z]]);
  g.grid(key, P, c, { uv: (i, j, p) => [p[0], p[2] - p[1] * 0.5] });
  g.quad(key, [-w / 2, -0.5, 0], [w / 2, -0.5, 0], [w / 2, h, 0], [-w / 2, h, 0], c, 0.7, 1);
  for (const s of [-1, 1]) { const b = g.buf(key), C = col(c), o = b.n; g.v(b, s * w / 2, h * 0.3, -d * 0.4, s, 0, 0, C, 0.9, d * 0.4, -h * 0.3); for (const [z, y] of prof) g.v(b, s * w / 2, y, z, s, 0, 0, C, y < 0 ? 0.7 : 1, -z, -y);
    for (let i = 0; i < prof.length; i++) { const a = o + 1 + i, e = o + 1 + ((i + 1) % prof.length); s < 0 ? b.idx.push(o, a, e) : b.idx.push(o, e, a); } }
}

/**
 * A town house with its front on z = 0 facing +z, `w` wide and `d` deep.
 * o: floors, lod (0 full, 1 plain, 2 distant), top, shop.
 */
export function house(g, R, S, { w = 8, d = 9, floors, lod = 0, top, shop = 0.3, fh = 3.3, lit = 0.45, sides = true } = {}) {
  floors = floors || R.int(...S.floors); top = top || R.pick(S.tops);
  const h = floors * fh + 0.6, mat = R.pick(S.mat), wc = col(R.pick(S.wall)), wallC = mat === 'plaster' ? tint(wc, 1.35) : mat === 'crem' ? tint(wc, 1.3) : mat === 'stone' ? tint(wc, 1.5) : tint(wc, 1.05), rc = R.pick(S.roof), wood = R.pick(S.wood), cloth = R.pick(S.cloth);
  const arch = R.pick(S === STYLES.azir ? ['point', 'point', 'round'] : S === STYLES.thaylen ? ['seg', 'round', 'flat'] : ['round', 'round', 'seg', 'point', 'flat']);
  const o = { arch, wood, lod, lit, shutters: R() < 0.5, shut: R() < 0.4, boxes: R() < 0.35, hood: R() < 0.5 };
  const pitchW = R.range(2.1, 3.2), wk = R.range(0.4, 0.58), hk = R.range(0.48, 0.62), paired = R() < 0.25;
  const trim = tint(S.trim, R.range(0.85, 1.05)), ground = !lod && R() < 0.4;
  // body
  if (top === 'slope') wedge(g, mat, w, d, h, wallC, { n: lod ? 3 : 6, drop: R.range(0.45, 0.8), top: R.range(0.3, 0.55) });
  else { g.box(mat, w, h + 0.5, d, 0, -0.5, -d / 2, wallC, { bev: 0, skip: sides ? 'b' : 'bklr' }); }
  if (lod > 1) {
    for (let f = 0; f < floors; f++) for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 2.6) if (R() < 0.7) pane(g, x, f * fh + 1.2, 0.05, 1, 1.5, R() < lit ? LIT[R.int(0, 3)] : null);
  } else {
    // plinth, string courses, cornice, corner piers
    g.box('stone', w + 0.1, 0.9, 0.3, 0, -0.3, 0.05, tint(wc, 1.0), { bev: 0, skip: 'kb' });
    for (let f = 1; f < floors; f++) g.box('ashlar', w + 0.16, 0.22, 0.3, 0, f * fh + 0.25, 0.08, trim, { bev: 0, skip: 'k' });
    g.box('ashlar', w + 0.3, 0.3, 0.5, 0, h - 0.35, 0.15, trim, { bev: 0, skip: 'k' }); g.box('ashlar', w + 0.5, 0.25, 0.8, 0, h - 0.05, 0.25, trim, { bev: lod ? 0 : 0.04, skip: 'k' });
    if (!lod) { for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) g.box('ashlar', 0.22, 0.25, 0.3, x, h - 0.6, 0.15, tint(trim, 0.9), { bev: 0, skip: 'kt' }); }
    if (R() < 0.7) for (const s of [-1, 1]) { if (!lod && R() < 0.6) for (let y = 0.6, i = 0; y < h - 0.8; y += 0.55, i++) g.box('ashlar', i % 2 ? 0.45 : 0.75, 0.5, 0.14, s * (w / 2 - (i % 2 ? 0.22 : 0.37)), y, 0.05, tint(trim, 0.92 + (i % 3) * 0.04), { bev: 0, skip: 'k' }); else g.box('ashlar', 0.5, h - 0.9, 0.2, s * (w / 2 - 0.25), 0.6, 0.06, trim, { bev: 0, skip: 'k' }); }
    const nb = Math.max(1, Math.floor((w - 1) / pitchW)), bw = (w - 1) / nb, bx = i => -w / 2 + 0.5 + (i + 0.5) * bw, ww = Math.min(1.4, bw * wk), wh = fh * hk;
    if (ground) g.box('stone', w, fh + 0.3, 0.02, 0, 0, 0.0, tint(wc, 1.3), { bev: 0, skip: 'kbt' });
    const di = R.int(0, nb - 1), isShop = R() < shop, balc = floors > 1 && R() < 0.45 ? 1 : -1, oriel = floors > 2 && nb > 2 && R() < 0.3;
    for (let i = 0; i < nb; i++) {
      if (i === di) door(g, R, bx(i), Math.min(1.6, bw * 0.7), 2.6, S, o);
      else if (isShop) { // open shopfront under an awning
        const sw = bw * 0.8; fill(g, R() < 0.6 ? 'pane' : 'glass', archPts(sw, 2.3, 'seg', 4), bx(i), 0.7, 0.03, R() < 0.5 ? '#a86830' : '#8a5a30', 2.3);
        if (!lod) { g.box('wood', sw + 0.2, 0.1, 0.6, bx(i), 0.85, 0.3, wood, { bev: 0 }); surround(g, 'ashlar', archPts(sw, 2.3, 'seg', 4), bx(i), 0.7, 0, 0.12, 0.15, S.trim); for (let k = 0; k < 4; k++) g.ball('leafy', 0.13, bx(i) - sw / 3 + (k * sw) / 4.5, 1.05, 0.35, R.pick(['#a04a30', '#c09030', '#70803a', '#7a4a60']), [1, 0.9, 1], 5); }
      } else window_(g, R, bx(i), 1.1, ww, wh, S, o);
    }
    if (isShop) { const y = fh + 0.15; awning(g, [-w / 2 + 0.4, y, 0.1], [w / 2 - 0.4, y, 0.1], [w / 2 - 0.4, y - 0.7, 1.9], [-w / 2 + 0.4, y - 0.7, 1.9], cloth, { stripe: '#b8ac90', n: lod ? 4 : 8, drop: 0.08, ph: R() }); if (!lod) for (const s of [-1, 1]) g.rod('iron', [s * (w / 2 - 0.45), y - 1.6, 0.05], [s * (w / 2 - 0.45), y - 0.7, 1.85], 0.025, '#ffffff', 3); }
    for (let f = 1; f < floors; f++) {
      const y = f * fh + 0.95;
      for (let i = 0; i < nb; i++) {
        if (oriel && f === 1 && i === nb >> 1) { g.box(mat, bw * 0.95, fh * (floors - 1) - 0.6, 1.1, bx(i), f * fh + 0.4, 0.55, wallC, { bev: 0, skip: 'k' }); g.box('ashlar', bw + 0.2, 0.3, 1.3, bx(i), f * fh + 0.15, 0.6, trim, { bev: 0 }); g.prism('ashlar', [[-bw * 0.45, 0], [0, -0.9], [bw * 0.45, 0]].map(([a, b]) => [a + bx(i), b + f * fh + 0.15]), 0, 0.9, trim, { open: true });
          g.in(0, 0, 1.1, 0, g => { for (let k = f; k < floors; k++) window_(g, R, bx(i), k * fh + 0.95, ww, wh * 0.9, S, { ...o, shutters: false, boxes: false }); }); g.box('roof', bw + 0.3, 0.3, 1.4, bx(i), floors * fh - 0.2, 0.65, rc, { bev: 0 }); continue; }
        if (paired && !lod) for (const s of [-1, 1]) window_(g, R, bx(i) + s * ww * 0.36, y, ww * 0.55, wh, S, { ...o, shutters: false, boxes: false }); else window_(g, R, bx(i), y, ww, wh, S, o);
      }
      if (f === balc && !oriel) {
        const bwid = Math.min(w - 1.2, bw * Math.min(nb, 2) + 0.4), by = f * fh + 0.45;
        g.box('ashlar', bwid, 0.2, 1.2, 0, by, 0.6, trim, { bev: lod ? 0 : 0.03 });
        if (lod) g.box('ashlar', bwid, 0.9, 0.1, 0, by + 0.2, 1.15, trim, { bev: 0 });
        else { const stoneRail = R() < 0.5, rm = stoneRail ? 'ashlar' : 'iron', rcl = stoneRail ? trim : '#ffffff';
          g.box(rm, bwid, 0.1, 0.14, 0, by + 1.1, 1.13, rcl, { bev: 0 }); for (const s of [-1, 1]) g.box(rm, 0.14, 0.1, 1.1, s * (bwid / 2 - 0.07), by + 1.1, 0.6, rcl, { bev: 0 });
          for (let x = -bwid / 2 + 0.1; x <= bwid / 2; x += stoneRail ? 0.32 : 0.22) g.box(rm, stoneRail ? 0.12 : 0.035, 0.9, stoneRail ? 0.12 : 0.035, x, by + 0.2, 1.13, rcl, { bev: 0, skip: 'tb' });
          for (const s of [-1, 1]) for (let z = 0.3; z < 1.1; z += 0.3) g.box(rm, 0.06, 0.9, 0.06, s * (bwid / 2 - 0.07), by + 0.2, z, rcl, { bev: 0, skip: 'tb' });
          for (let k = 0; k < 4; k++) g.in(-bwid / 2 + 0.3 + (k * (bwid - 0.6)) / 3, by, 0, -Math.PI / 2, g => g.prism('ashlar', [[0, 0], [0, -0.7], [0.9, 0]], -0.12, 0.12, trim)); }
      }
    }
    if (!lod) {
      if (R() < 0.35 && floors > 1) { const x = bx(di === 0 ? nb - 1 : 0) + bw / 2 * (di === 0 ? -1 : 1); g.rod('iron', [x, h - 0.8, 0], [x, h - 0.8, 0.5], 0.03, '#ffffff', 3); banner(g, x, h - 0.85, 0.5, 0.9, Math.min(4, h - 4.5), cloth, { ph: R(), nu: 2, nv: 6 }); }
      if (R() < 0.5) { const x = bx(di) + 1.25; g.rod('iron', [x, 2.9, 0], [x, 2.9, 0.5], 0.025, '#ffffff', 3); lampGlass(g, x, 2.7, 0.5, R() < 0.3 ? '#a8d0ff' : '#ffb060', 1.2); }
      if (isShop && R() < 0.7) { const x = w / 2 - 0.6; g.rod('iron', [x, fh + 1.6, 0], [x, fh + 1.6, 1.3], 0.03, '#ffffff', 3); g.box('wood', 0.06, 0.6, 0.8, x, fh + 0.9, 0.85, cloth, { bev: 0 }); }
    }
    // side windows where the flank shows
    if (sides && top !== 'slope' && !lod) for (const s of [-1, 1]) g.in(s * w / 2, 0, -d / 2, s * Math.PI / 2, g => { for (let f = 1; f < floors; f++) for (let z = -d / 2 + 2; z < d / 2 - 1; z += 3) pane(g, z, f * fh + 1, 0.03, 1, 1.6, R() < lit ? LIT[R.int(0, 3)] : null); });
  }
  // crown
  const seg = lod > 1 ? 8 : lod ? 12 : 18, rk = S.bronze ? 'gold' : 'roof', rcol = S.bronze ? tint(rc, 1.6) : tint(rc, 1.5);
  if (top === 'flat' || top === 'step' || top === 'dome' || top === 'onion') {
    if (lod < 2) { g.box(mat, w, 0.8, 0.3, 0, h, -0.15, wallC, { bev: 0, skip: 'b' }); for (const s of [-1, 1]) g.box(mat, 0.3, 0.8, d, s * (w / 2 - 0.15), h, -d / 2, wallC, { bev: 0, skip: 'b' }); g.box(mat, w, 0.8, 0.3, 0, h, -d + 0.15, wallC, { bev: 0, skip: 'b' });
      if (!lod && top === 'flat') for (let x = -w / 2 + 0.4; x < w / 2; x += 1.3) g.box('ashlar', 0.7, 0.5, 0.4, x, h + 0.8, -0.15, trim, { bev: 0, skip: 'b' }); }
  }
  const r = Math.min(w, d) * 0.36;
  if (top === 'dome' || top === 'onion') dome(g, rk, 0, h, -d / 2, r, rcol, { seg, onion: top === 'onion', drum: r * 0.5, ribs: lod ? 0 : 8, drumC: trim, finial: lod < 2 });
  else if (top === 'step') { const w2 = w * 0.55, x2 = R.range(-1, 1) * (w - w2) * 0.4; g.box(mat, w2, fh, d * 0.5, x2, h, -d * 0.6, wallC, { bev: 0, skip: 'b' }); g.box('ashlar', w2 + 0.4, 0.3, d * 0.5 + 0.4, x2, h + fh, -d * 0.6, trim, { bev: 0 }); g.in(x2, 0, -d * 0.35, 0, g => { for (const s of [-1, 1]) window_(g, R, s * w2 * 0.22, h + 0.8, 0.9, 1.6, S, { ...o, lod: Math.max(lod, 1) * (lod ? 1 : 0), boxes: false }); }); if (R() < 0.5) dome(g, rk, x2, h + fh + 0.3, -d * 0.6, Math.min(w2, d * 0.5) * 0.4, rcol, { seg, finial: !lod });
    else if (!lod) { for (const s of [-1, 1]) g.cyl('wood', 0.06, 0.06, 2.4, s * (w / 2 - 0.6), h, -0.6, wood, 4); awning(g, [-w / 2 + 0.6, h + 2.6, -d * 0.33], [w / 2 - 0.6, h + 2.6, -d * 0.33], [w / 2 - 0.6, h + 2.3, -0.6], [-w / 2 + 0.6, h + 2.3, -0.6], cloth, { ph: R(), n: 4 }); } }
  else if (top === 'gable') { const rh = w * 0.38; g.prism(mat, [[-w / 2, h], [w / 2, h], [0, h + rh]], -d, 0, wallC); for (const s of [-1, 1]) { const A = [s * (w / 2 + 0.4), h - 0.25, 0.4], B = [s * (w / 2 + 0.4), h - 0.25, -d - 0.4], C = [0, h + rh + 0.15, -d - 0.4], D = [0, h + rh + 0.15, 0.4]; s > 0 ? g.quad('roof', A, B, C, D, rcol) : g.quad('roof', B, A, D, C, rcol); s > 0 ? g.quad('planks', B, A, D, C, '#504030') : g.quad('planks', A, B, C, D, '#504030'); } if (lod < 2) window_(g, R, 0, h + 0.4, 0.9, 1.3, S, { ...o, arch: 'round', shutters: false, boxes: false }); }
  else if (top === 'spire' || top === 'bell') { const x = (R() < 0.5 ? -1 : 1) * (w / 2 - 1.6), tr = 1.7, th = h + R.range(4, 8);
    if (top === 'spire') { g.lathe(mat, [[tr * 1.05, -0.5], [tr, th], [tr * 1.2, th + 0.3], [tr * 1.2, th + 0.8], [tr, th + 0.8]], x, 0, -1.2, wallC, seg); g.lathe(rk, [[tr * 1.15, th + 0.8], [tr * 0.6, th + 3], [0, th + 7]], x, 0, -1.2, rcol, seg); if (lod < 2) for (let y = h * 0.5; y < th - 1; y += 3.2) pane(g, x, y, -1.2 + tr + 0.03, 0.6, 1.5, R() < 0.6 ? LIT[0] : null); if (!lod) { g.cyl('gold', 0.04, 0.03, 2, x, th + 6.5, -1.2, '#ffffff', 4); pennant(g, x, th + 8.4, -1.2, 1.8, 0.5, cloth, R()); } }
    else { g.box(mat, 3, th - h, 3, x, h, -2, wallC, { bev: 0, skip: 'b' }); for (let k = 0; k < 4; k++) g.in(x, 0, -2, (k * Math.PI) / 2, g => fill(g, 'glass', archPts(1.3, 2.2), 0, th - 2.8, 1.52, '#15120f', 2.2)); g.box('ashlar', 3.5, 0.35, 3.5, x, th, -2, trim, { bev: 0 }); dome(g, rk, x, th + 0.35, -2, 1.5, rcol, { seg, h: 1.3, finial: lod < 2 }); } }
  else if (top === 'flat' && !lod) { if (R() < 0.5) { g.box('stone', 0.9, 2.2, 0.9, w * 0.25, h, -d * 0.7, tint(wc, 1.1), { bev: 0 }); g.box('ashlar', 1.1, 0.2, 1.1, w * 0.25, h + 2.2, -d * 0.7, trim, { bev: 0 }); } for (let i = 0; i < 3; i++) if (R() < 0.6) g.ball('leafy', R.range(0.5, 0.9), R.range(-w / 3, w / 3), h + 0.6, -R.range(1, d - 1), '#4a6030', [1, 0.8, 1], 6); }
  if (top === 'slope' && lod < 2) { g.box('stone', 0.8, 2.4, 0.8, -w * 0.25, h - 0.8, -d * 0.45, tint(wc, 1.1), { bev: 0, skip: 'b' }); }
  return h;
}

/** Village house: low, thick, its back hunched into the storm. Front at +z, centred. */
export function cottage(g, R, { w = 6.5, d = 6.5, h = 3.4, lod = 0, ruin = false, porch = true } = {}) {
  const S = STYLES.village, c = col(R.pick([[0.95, 1.05, 1.2], [0.85, 0.95, 1.1], [1.0, 1.05, 1.1], [0.8, 0.88, 1.0]])), wood = R.pick(S.wood), seed = R() * 20;
  if (ruin) { P_ruin(g, R, w, d, h); return; }
  // a rounded shell, like an upturned hull
  const nu = lod ? 8 : 14, nv = lod ? 5 : 10;
  const at = (u, v) => { const a = u * Math.PI, z = lerp(d / 2, -d / 2, v), k = v < 0.4 ? 1 : Math.max(0, Math.cos(((v - 0.4) / 0.6) * 1.5708)) ** 0.6; const ca = Math.cos(a), sa = Math.max(0, Math.sin(a)); const bump = 1 + gn(u * 4 + seed, v * 4) * 0.03;
    return [Math.sign(ca) * Math.abs(ca) ** 0.45 * (w / 2) * (0.55 + 0.45 * k) * bump, (sa ** 0.4) * h * (0.12 + 0.88 * k) * bump - 0.3, z]; };
  const P = G(nu, nv, (u, v) => at(1 - u, v));
  g.grid('crem', P, c, { ao: (i, j, p) => 0.6 + 0.4 * ss(0, 1.5, p[1]), c: (i, j, p) => mixc(c, [0.55, 0.75, 0.5], ss(h * 0.6, h, p[1]) * ss(0.1, 0.5, gn(p[0] * 0.7 + seed, p[2] * 0.7)) * 0.6) });
  g.in(0, 0, d / 2, 0, g => {
    const front = Array.from({ length: nu + 1 }, (_, i) => { const p = at(i / nu, 0); return [p[0] * 0.97, Math.max(-0.3, p[1] * 0.97)]; });
    fill(g, 'plaster', front, 0, 0, -0.25, tint(R.pick(S.wall), 1.2), h);
    // deep porch under the lip of the shell
    const inner = [0, -0.6].map(z => Array.from({ length: nu + 1 }, (_, i) => { const p = at(i / nu, 0); return [p[0] * 0.97, p[1] * 0.97, z]; }));
    g.grid('crem', [inner[1], inner[0]].map(r => r.slice().reverse()), tint(c, 0.8), { ao: () => 0.6 });
    g.tube('crem', Array.from({ length: nu + 1 }, (_, i) => at(i / nu, 0)), 0.22, tint(c, 0.9), lod ? 4 : 6);
    if (R() < 0.6 && porch) { const cw = w * 0.7; awning(g, [-cw / 2, h * 0.78, 0.1], [cw / 2, h * 0.78, 0.1], [cw / 2, h * 0.62, 1.8], [-cw / 2, h * 0.62, 1.8], R.pick(['#8a7a60', ...S.cloth]), { ph: R(), n: 4, drop: 0.1 }); for (const s of [-1, 1]) g.cyl('wood', 0.06, 0.05, h * 0.62, s * cw / 2, 0, 1.75, wood, 5); }
    g.in(0, 0, -0.25, 0, g => { const o = { arch: 'round', wood, lod, lit: 0.6, shutters: true, shut: R() < 0.3, boxes: R() < 0.5 }; door(g, R, -w * 0.14, 1.2, 2.1, S, o); window_(g, R, w * 0.2, 1.0, 0.9, 1.1, S, o); if (w > 7) window_(g, R, -w * 0.36, 1.0, 0.7, 1.0, S, o); });
  });
  if (!lod) for (const v of [0.3, 0.55]) g.tube('crem', Array.from({ length: nu + 1 }, (_, i) => at(i / nu, v)), 0.13, tint(c, 0.85), 5);
  { const e = Array.from({ length: nu + 1 }, (_, i) => at(i / nu, 1)); for (let i = 0; i < nu; i++) g.tri('crem', [0, -0.3, -d / 2], e[i + 1], e[i], c, 0.7); }
  g.lathe('stone', [[0.5, 0], [0.38, 1.6], [0.48, 1.7], [0.48, 1.9], [0.25, 1.9]], w * 0.18, h - 0.9, d * 0.05, '#b0a898', 8);
  if (!lod) { for (let i = 0; i < 3; i++) if (R() < 0.6) jar(g, w / 2 - 0.6 - i * 0.5, 0, d / 2 + 0.5 + R() * 0.3, R.range(0.8, 1.3), R.pick(['#9a6040', '#8a5a40', '#a07850'])); if (R() < 0.5) g.in(-w / 2 - 0.2, 0, 0, 0, g => { for (let i = 0; i < 9; i++) g.tube('bark', [[-(i % 3) * 0.3 - 0.1, 0.15 + Math.floor(i / 3) * 0.27, -0.8], [-(i % 3) * 0.3 - 0.1, 0.15 + Math.floor(i / 3) * 0.27, 0.8]], 0.14, '#b09880', 6, { cap: true }); }); }
}
function P_ruin(g, R, w, d, h) {
  g.in(0, 0, d / 2, 0, g => ruinWall(g, R, { len: w, h, d: 0.6, c: '#9a9084', arch: true, lod: 1 }));
  for (const s of [-1, 1]) g.in(s * w / 2, 0, 0, Math.PI / 2, g => ruinWall(g, R, { len: d, h: h * 0.8, d: 0.6, c: '#9a9084', lod: 1 }));
  for (let i = 0; i < 4; i++) g.beam('bark', [R.range(-w / 2, w / 2), 0, R.range(-d / 2, d / 2)], [R.range(-w / 2, w / 2), h * 0.7, -d / 2 + R()], 0.2, 0.2, '#3a302a');
}

/** Listener dwelling grown from crem over a frame of greatshell. */
export function shellHut(g, R, { r = 3, lod = 0 } = {}) {
  const c = R.pick(['#8a6a58', '#7a6458', '#94745a']), sh = R.pick(['#7a4a38', '#6a4a48', '#80603a', '#5e5048']), seg = lod ? 10 : 18, n = 5;
  g.lathe('crem', [[r * 1.05, -0.4], [r, r * 0.3], [r * 0.8, r * 0.7], [r * 0.4, r * 0.95], [0, r]], 0, 0, 0, tint(c, 1.3), seg, { smooth: true, sz: 1.15 });
  for (let k = 0; k < n; k++) { const z = lerp(r * 0.75, -r * 0.8, k / (n - 1)), q = r * Math.sqrt(Math.max(0.15, 1 - (z / (r * 1.2)) ** 2)) * 1.08;
    const P = G(lod ? 6 : 10, 2, (u, v) => { const a = lerp(0.25, Math.PI - 0.25, u), rr = q * (1.06 - v * 0.12) + Math.sin(u * 30) * 0.03; return [Math.cos(a) * rr, Math.sin(a) * rr * 0.98 - 0.1, z - v * r * 0.55 + 0.2]; });
    g.grid('hide', P, c, { c: (i, j) => tint(sh, j ? 0.7 : 1.15).lerp(col(c), 0.4), ao: (i, j) => 1 - j * 0.2, uv: () => [0.35, 0] }); }
  g.in(0, 0, r * 1.08, 0, g => { fill(g, R() < 0.5 ? 'pane' : 'glass', archPts(1.3, 2, 'round'), 0, 0, 0.12, '#b86a30', 2); g.tube('crem', archPts(1.5, 2.2, 'round').slice(1).concat([[-0.75, 0]]).map(([x, y]) => [x, y, 0]), 0.28, tint(c, 1.2), 6); });
}

/** Market stall with a striped canopy and heaped wares. Front at +z. */
export function stall(g, R, cloth = '#8a3a2a', { w = 3, lod = 0 } = {}) {
  const wood = '#8a7058';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl('wood', 0.05, 0.045, sz < 0 ? 2.8 : 2.3, sx * w / 2, 0, sz * 0.9, wood, 5);
  g.box('planks', w, 0.85, 0.9, 0, 0, 0.4, '#9a8068', { bev: 0 }); g.box('wood', w + 0.15, 0.06, 1.05, 0, 0.85, 0.4, wood, { bev: 0 });
  g.grid('canvas', G(6, 2, (u, v) => [(u - 0.5) * w, 0.85 - v * 0.6, 0.87 + Math.sin(u * 18) * 0.02]), tint(cloth, 0.8), { uv: (i, j) => [j * 0.2, 0.2] });
  awning(g, [-w / 2 - 0.2, 2.85, -1.1], [w / 2 + 0.2, 2.85, -1.1], [w / 2 + 0.2, 2.3, 1.4], [-w / 2 - 0.2, 2.3, 1.4], cloth, { stripe: '#c0b498', n: 8, drop: 0.1, ph: R() });
  g.grid('canvas', G(8, 1, (u, v) => [(u - 0.5) * (w + 0.4), 2.3 - v * (0.25 + (Math.round(u * 8) % 2) * 0.1), 1.4]), cloth, { uv: (i, j) => [j, 0.5], c: i => col(i % 2 ? '#c0b498' : cloth) });
  const kind = R.int(0, 3);
  if (kind === 0) for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.45 + i * ((w - 0.9) / 3), c = R.pick(['#a04028', '#c88a28', '#6a8030', '#6a3a58', '#b86a30']); g.box('wood', 0.6, 0.12, 0.6, x, 0.91, 0.4, '#7a6048', { bev: 0 }); for (let k = 0; k < (lod ? 3 : 8); k++) g.ball('leafy', 0.09, x + R.range(-0.2, 0.2), 1.08 + (k > 5 ? 0.1 : 0), 0.4 + R.range(-0.2, 0.2), c, [1, 1, 1], 5); }
  else if (kind === 1) for (let i = 0; i < 6; i++) { const c = R.pick(['#7a2a30', '#2a4a7a', '#b08a30', '#3a6a50', '#6a3a6a', '#c0b8a0']); g.in(-w / 2 + 0.35 + i * 0.46, 1.02, 0.4, 0, g => g.lathe('leafy', [[0, -0.4], [0.11, -0.4], [0.11, 0.4], [0, 0.4]], 0, 0, 0, c, 7), 1, Math.PI / 2); if (i % 2) g.grid('canvas', G(1, 3, (u, v) => [-w / 2 + 0.3 + i * 0.46 + u * 0.5, 2.6 - v * 1.5, -0.85]), c, { uv: (a, j) => [j / 3, i * 0.1] }); }
  else if (kind === 2) { for (let i = 0; i < 7; i++) jar(g, -w / 2 + 0.3 + i * 0.4, 0.91, 0.3 + (i % 2) * 0.3, R.range(0.5, 0.9), R.pick(['#a0603c', '#3a6a80', '#b08a50', '#5a7a50'])); for (let i = 0; i < 3; i++) jar(g, w / 2 + 0.4, 0, -0.5 + i * 0.6, 1.3, '#9a6040'); }
  else for (let i = 0; i < 5; i++) { const x = -w / 2 + 0.4 + (i * (w - 0.8)) / 4; g.lathe('wood', [[0.2, 0], [0.28, 0.15]], x, 0.91, 0.4, '#8a7050', 8); g.lathe('leafy', [[0.26, 0.12], [0.1, 0.3], [0, 0.34]], x, 0.91, 0.4, R.pick(['#b04020', '#c89a20', '#7a5a2a', '#8a8a30', '#a05a20']), 8); }
  if (!lod) { crate(g, R, -w / 2 - 0.5, 0, -0.3, 0.6, 0.3); if (R() < 0.5) keg(g, -w / 2 + 0.4, 0, -0.6, 0.9); else g.in(0.5, 0, -0.6, 0, g => sacks(g, R, 3)); lampGlass(g, w / 2 - 0.3, 2.0, 1.0, '#ffb060'); }
}
