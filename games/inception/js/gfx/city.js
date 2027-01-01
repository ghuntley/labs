// Level one: Rainmarket. Limestone terraces over rain-soaked streets, and a
// far bank that folds up over the sky.
import { Chunks, Mesh, MAT, mixc, scalec, mat, profile, kit, NEUTRAL } from './kit.js';
import { rng } from '../util.js';
import { cityEnv } from './looks.js';
import { tree, shrub, impostor } from './nature.js';
import { vehicle, CAR_COLS, CAR_KINDS } from './vehicles.js';
export { cityEnv };

const STONE = ['#b4a68e', '#a89c88', '#bcae98', '#9e9484', '#ada08e', '#9a9186', '#b0a08a'];
const ZINC = '#66707a', IRON = '#1c1f23', FRAME = '#c9c5bb';
// fascia colours matching the sign cards
const SHOPS = ['#1c3028', '#50181c', '#143c2d', '#1a243c', '#3c281a', '#18181c', '#6e1e1c', '#282c32', '#243830', '#1e1e22'];
const warm = r => mixc('#ffb060', '#ffe0b0', r());
const CURB = -9.2, FRONT = -13.2;

// A wall panel pierced by openings, with reveals. holes: [[x0,y0,x1,y1], ...] in one row.
function pierced(m, x0, y0, x1, y1, z, holes, depth, lo = 1) {
  if (!holes.length) { m.rect(x0, y0, x1, y1, z, lo < 1 ? [lo, lo, 1, 1] : null); return; }
  const hy0 = holes[0][1], hy1 = holes[0][3];
  if (hy0 > y0) m.rect(x0, y0, x1, hy0, z, lo < 1 ? [lo, lo, 1, 1] : null);
  if (hy1 < y1) m.rect(x0, hy1, x1, y1, z);
  let x = x0;
  for (const [a, , b] of holes) {
    if (a > x) m.rect(x, hy0, a, hy1, z);
    const zb = z - depth, s = [1, 0.55, 0.55, 1], t = [0.55, 1, 1, 0.55];
    m.quad([a, hy0, z], [a, hy0, zb], [a, hy1, zb], [a, hy1, z], [1, 0, 0], s);
    m.quad([b, hy0, zb], [b, hy0, z], [b, hy1, z], [b, hy1, zb], [-1, 0, 0], t);
    m.quad([a, hy1, zb], [b, hy1, zb], [b, hy1, z], [a, hy1, z], [0, -1, 0], [0.5, 0.5, 0.8, 0.8]);
    m.quad([a, hy0, z], [b, hy0, z], [b, hy0, zb], [a, hy0, zb], [0, 1, 0]);
    x = b;
  }
  if (x < x1) m.rect(x, hy0, x1, hy1, z);
}

// French casement in a reveal
function casement(m, r, a, y0, b, y1, z, lit, det, frame = FRAME) {
  const seed = r.int(0, 190);
  if (lit) m.set(r() < 0.15 ? '#c8d8ff' : warm(r), MAT.pane, 0.7 + r() * 1.1, seed); else m.set('#808080', MAT.pane, 0, seed);
  m.paneF(a, y0, b, y1, z);
  if (!det) return;
  m.set(frame, MAT.matte);
  const c = (a + b) / 2, f = z + 0.03;
  m.rect(c - 0.035, y0, c + 0.035, y1, f);
  m.rect(a, y1 - 0.07, b, y1, f); m.rect(a, y0, b, y0 + 0.07, f);
  m.rect(a, y0, a + 0.06, y1, f); m.rect(b - 0.06, y0, b, y1, f);
  const n = det > 1 ? 3 : 2;
  for (let i = 1; i < n; i++) { const y = y0 + (y1 - y0) * i / n; m.rect(a, y - 0.02, b, y + 0.02, f); }
}

function awning(m, x0, x1, y, z, col, det) {
  const d = 1.5, drop = 0.65;
  m.set(col, MAT.cloth);
  m.quad([x0, y - drop, z + d], [x1, y - drop, z + d], [x1, y, z], [x0, y, z]);
  m.quad([x1, y - drop, z + d], [x0, y - drop, z + d], [x0, y, z], [x1, y, z], [0, -0.9, -0.4], [0.45, 0.45, 0.3, 0.3]);
  m.rect(x0, y - drop - 0.25, x1, y - drop, z + d);
  m.tri([x0, y - drop, z], [x0, y - drop, z + d], [x0, y, z], [-1, 0, 0]); m.tri([x1, y - drop, z + d], [x1, y - drop, z], [x1, y, z], [1, 0, 0]);
  if (det > 1) { m.set(IRON, MAT.iron); for (const x of [x0 + 0.05, x1 - 0.05]) m.beam([x, y - 1.3, z], [x, y - drop, z + d], 0.03); }
}

// Ground floor: stone piers with shopfronts or a carriage door between them.
function shops(m, K, r, x0, x1, y0, z, col, det, out, gh = 4.4) {
  const w = x1 - x0, n = Math.max(1, Math.round(w / 6.5)), sw = w / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * sw, b = a + sw, pier = 0.45, ia = a + pier, ib = b - pier, top = y0 + gh - 0.5;
    m.set(col, MAT.stone);
    m.rect(a, y0, ia, y0 + gh, z, [0.7, 0.7, 1, 1]); m.rect(ib, y0, b, y0 + gh, z, [0.7, 0.7, 1, 1]); m.rect(ia, top, ib, y0 + gh, z);
    const zb = z - 0.35;
    m.quad([ia, y0, z], [ia, y0, zb], [ia, top, zb], [ia, top, z], [1, 0, 0], [0.9, 0.6, 0.6, 0.9]);
    m.quad([ib, y0, zb], [ib, y0, z], [ib, top, z], [ib, top, zb], [-1, 0, 0], [0.6, 0.9, 0.9, 0.6]);
    m.quad([ia, top, zb], [ib, top, zb], [ib, top, z], [ia, top, z], [0, -1, 0], [0.5, 0.5, 0.7, 0.7]);
    if (det > 1) { m.set(scalec(col, 0.7), MAT.matte); for (let y = y0 + 0.6; y < top; y += 0.5) { m.rect(a, y, ia, y + 0.025, z + 0.005); m.rect(ib, y, b, y + 0.025, z + 0.005); } }
    m.set(scalec(col, 0.75), MAT.stone); m.box(a, y0, z, ia, y0 + 0.4, z + 0.05, 'bd'); m.box(ib, y0, z, b, y0 + 0.4, z + 0.05, 'bd');
    const kind = r(), iw = ib - ia;
    if (kind < 0.14 || iw < 2.5) { // carriage door
      const dc = r.pick(['#1f3a2c', '#3a1c18', '#1c2638', '#2a2a2a']);
      m.set(scalec(col, 0.85), MAT.ashlar); m.rect(ia, y0, ib, top, zb);
      const c = (ia + ib) / 2, dw = Math.min(1.3, iw / 2 - 0.2);
      m.set(dc, MAT.lacquer); m.box(c - dw, y0, zb, c + dw, y0 + 3.1, zb + 0.08, 'bd');
      m.set(scalec(dc, 1.35), MAT.lacquer);
      for (const s of [-1, 1]) for (const [p, q] of [[0.3, 1.3], [1.5, 2.8]]) m.bevel(c + s * dw / 2 - dw * 0.35, y0 + p, zb + 0.08, c + s * dw / 2 + dw * 0.35, y0 + q, zb + 0.12, 0.03, 'b');
      m.set('#c8a050', MAT.brass); m.box(c - 0.2, y0 + 1.3, zb + 0.1, c - 0.12, y0 + 1.42, zb + 0.18); m.box(c + 0.12, y0 + 1.3, zb + 0.1, c + 0.2, y0 + 1.42, zb + 0.18);
      m.set('#ffc080', MAT.pane, 0.8, r.int(0, 190)); m.paneF(c - dw, y0 + 3.2, c + dw, top - 0.1, zb + 0.02);
      continue;
    }
    const si = r.int(0, 9), sc = SHOPS[si];
    const fy = top - 0.85;
    m.set(sc, MAT.lacquer);
    m.box(ia, fy, zb, ib, top, z - 0.05, 'b');
    m.box(ia, y0, zb, ia + 0.3, fy, z - 0.1, 'bdt'); m.box(ib - 0.3, y0, zb, ib, fy, z - 0.1, 'bdt');
    m.set(scalec(sc, 1.3), MAT.lacquer); m.box(ia - 0.05, top - 0.08, zb, ib + 0.05, top + 0.04, z + 0.05, 'b');
    const sgnW = Math.min(iw - 0.6, 3.8), c = (ia + ib) / 2;
    K.card(m, 'sign' + si, c - sgnW / 2, fy + 0.08, c + sgnW / 2, fy + 0.08 + sgnW / 5.33 * 0.95, z - 0.04, { em: 0.25 });
    const ga = ia + 0.3, gb = ib - 0.3;
    if (kind < 0.3 && K.has) { // shuttered
      const k = Math.max(1, Math.round((gb - ga) / 1.6)), pw = (gb - ga) / k;
      for (let j = 0; j < k; j++) K.put(m, 'shutter', ga + (j + 0.5) * pw, y0, zb + 0.12, { sx: pw / 1.08, sy: (fy - y0) / 2.4, tint: [150, 150, 152] });
      continue;
    }
    const lit = r() < 0.85, lc = si === 2 ? '#d8ffe8' : si === 7 ? '#d8e4ff' : warm(r), em = lit ? 0.8 + r() * 0.7 : 0;
    m.set(sc, MAT.lacquer); m.box(ga, y0, zb, gb, y0 + 0.55, z - 0.15, 'bd');
    const panes = Math.max(2, Math.round((gb - ga) / 1.8)), pw = (gb - ga) / panes, door = r.int(0, panes - 1), seed = 200 + r.int(0, 50);
    for (let j = 0; j < panes; j++) {
      const pa = ga + j * pw, pb = pa + pw;
      m.set(lc, MAT.pane, em, seed); m.paneF(pa, y0 + 0.55, pb, fy, zb + 0.05);
      m.set(sc, MAT.lacquer); m.box(pa - 0.05, y0, zb, pa + 0.05, fy, z - 0.14, 'bdt');
      if (j === door) { m.box(pa, y0, z - 0.15, pb, y0 + 0.9, z - 0.12, 'bd'); m.set('#c8a050', MAT.brass); m.box(pb - 0.25, y0 + 0.95, z - 0.2, pb - 0.21, y0 + 1.5, z - 0.16); }
    }
    m.set(sc, MAT.lacquer); m.box(ga, fy - 0.6, zb, gb, fy - 0.53, z - 0.16, 'b');
    if (lit && out && i % 2 === 0) out.lights.push([c, y0 + 2.0, z + 2.2, 8, 1.5, 1.0, 0.55]);
    if (det && r() < 0.6) awning(m, ia + 0.1, ib - 0.1, fy + 0.02, z - 0.05, r.pick([sc, '#5a1c1c', '#1e3a2e', '#232c44', '#8a8478']), det);
  }
  m.set(scalec(col, 1.06), MAT.trim); m.bevel(x0, y0 + gh - 0.1, z - 0.1, x1, y0 + gh + 0.18, z + 0.22, 0.04, 'b');
}

// A Haussmann block with modelled reveals. Front face at z, extending back by d.
function block(m, K, r, x0, x1, y0, h, z, d, det, out, o = {}) {
  const col = o.col || mixc(r.pick(STONE), '#8c877e', r() * 0.35), w = x1 - x0, trim = scalec(col, 1.07);
  const gh = o.noshop ? 0 : 4.4, floors = Math.max(1, Math.round((h - gh) / 3.3)), fh = (h - gh) / floors, top = y0 + h;
  const bays = Math.max(1, Math.round(w / 3.1)), bw = w / bays, ww = Math.min(0.65, bw * 0.22);
  const frame = r() < 0.7 ? FRAME : '#7c8286', style = r.int(0, 2), litP = o.lit ?? 0.28;
  // core and flanks
  m.set(col, MAT.ashlar); m.box(x0, y0 - (o.sink || 0), z - d, x1, top, z - 0.4, 'fbd', 0.7);
  if (o.sink) m.rect(x0, y0 - o.sink, x1, y0, z);
  if (!o.noflank) {
    m.set(scalec(mixc(NEUTRAL, col, 0.3), 0.95), MAT.facade, 0, r.int(0, 255));
    m.walls(x0 - 0.02, y0 + gh, z - d, x1 + 0.02, top, z - 0.6, 3.15, 12.6, r.int(0, 3), 'fb', 0.8);
  }
  if (gh) shops(m, K, r, x0, x1, y0, z, col, det, out, gh);
  for (let f = 0; f < floors; f++) {
    const fy = y0 + gh + f * fh, balc = (f === 0 || (f === floors - 1 && floors > 2)) && det > 0;
    const wy0 = fy + (balc ? 0.3 : 0.5), wy1 = fy + fh - 0.5, holes = [];
    for (let i = 0; i < bays; i++) { const cx = x0 + (i + 0.5) * bw; holes.push([cx - ww, wy0, cx + ww, wy1]); }
    m.set(col, f === 0 && style === 1 ? MAT.stone : MAT.ashlar);
    pierced(m, x0, fy, x1, fy + fh, z, holes, 0.28);
    for (const [a, , b] of holes) {
      casement(m, r, a, wy0, b, wy1, z - 0.26, r() < litP, det, frame);
      if (!det) continue;
      m.set(trim, MAT.trim);
      m.box(a - 0.16, wy0, z, a, wy1, z + 0.06, 'bd'); m.box(b, wy0, z, b + 0.16, wy1, z + 0.06, 'bd');
      m.box(a - 0.16, wy1, z, b + 0.16, wy1 + 0.16, z + 0.06, 'b');
      if (f < 2 || style === 2) m.bevel(a - 0.3, wy1 + 0.2, z, b + 0.3, wy1 + 0.34, z + 0.22, 0.03, 'b');
      if (style === 1 && f === 1 && det > 1) m.prism([[a - 0.3, wy1 + 0.34], [b + 0.3, wy1 + 0.34], [(a + b) / 2, wy1 + 0.75]], z, z + 0.18, 'f');
      if (!balc) {
        m.box(a - 0.2, wy0 - 0.1, z, b + 0.2, wy0, z + 0.2, 'b');
        K.rail(m, 'rail', a - 0.05, z + 0.14, b + 0.05, z + 0.14, wy0, 0.85, 1.6);
      }
    }
    if (balc) {
      m.set(trim, MAT.trim); m.bevel(x0 + 0.1, fy + 0.08, z - 0.3, x1 - 0.1, wy0, z + 0.75, 0.04, 'b');
      K.rail(m, 'rail', x0 + 0.15, z + 0.7, x1 - 0.15, z + 0.7, wy0, 0.95);
      K.rail(m, 'rail', x0 + 0.15, z, x0 + 0.15, z + 0.7, wy0, 0.95, 1); K.rail(m, 'rail', x1 - 0.15, z + 0.7, x1 - 0.15, z, wy0, 0.95, 1);
      if (det > 1) { m.set(trim, MAT.trim); for (let i = 0; i <= bays; i++) { const cx = Math.min(x1 - 0.3, Math.max(x0 + 0.3, x0 + i * bw)); m.box(cx - 0.12, fy - 0.4, z, cx + 0.12, fy + 0.08, z + 0.3, 'bt'); m.box(cx - 0.12, fy - 0.12, z + 0.3, cx + 0.12, fy + 0.08, z + 0.6, 'bt'); } }
    } else { m.set(trim, MAT.trim); m.box(x0, fy - 0.08, z, x1, fy + 0.08, z + 0.1, 'b'); }
  }
  // downpipe
  if (det > 1) { m.set('#5c6268', MAT.metal); m.cyl(x0 + 0.12, y0, z + 0.1, 0.06, 0.06, h, 6, false); }
  // cornice
  m.set(trim, MAT.trim);
  m.box(x0 - 0.05, top - 0.25, z - d, x1 + 0.05, top, z + 0.25, 'bt');
  m.bevel(x0 - 0.15, top, z - d, x1 + 0.15, top + 0.3, z + 0.55, 0.05, 'b');
  if (det > 1) for (let x = x0 + 0.2; x < x1 - 0.2; x += 0.5) m.box(x, top - 0.14, z + 0.25, x + 0.18, top, z + 0.42, 'bt');
  if (o.flat) return;
  mansard(m, K, r, x0, x1, top + 0.3, z, d, bays, col, det, frame);
}
function mansard(m, K, r, x0, x1, y, z, d, bays, col, det, frame) {
  const rh = 3.4, ins = 1.2, zc = mixc(ZINC, '#454c55', r() * 0.7), bw = (x1 - x0) / bays;
  m.set(zc, MAT.roof);
  m.quad([x0, y, z + 0.1], [x1, y, z + 0.1], [x1 - 0.4, y + rh, z - ins], [x0 + 0.4, y + rh, z - ins]);
  m.quad([x0, y, z - d], [x0, y, z + 0.1], [x0 + 0.4, y + rh, z - ins], [x0 + 0.4, y + rh, z - d]);
  m.quad([x1, y, z + 0.1], [x1, y, z - d], [x1 - 0.4, y + rh, z - d], [x1 - 0.4, y + rh, z - ins]);
  m.quad([x0 + 0.4, y + rh, z - ins], [x1 - 0.4, y + rh, z - ins], [x1 - 0.4, y + rh + 1.0, z - d * 0.5], [x0 + 0.4, y + rh + 1.0, z - d * 0.5]);
  m.quad([x0 + 0.4, y + rh, z - d], [x0 + 0.4, y + rh, z - ins], [x0 + 0.4, y + rh + 1.0, z - d * 0.5], [x0 + 0.4, y + rh, z - d]);
  m.quad([x1 - 0.4, y + rh, z - ins], [x1 - 0.4, y + rh, z - d], [x1 - 0.4, y + rh, z - d], [x1 - 0.4, y + rh + 1.0, z - d * 0.5]);
  m.set(scalec(zc, 1.2), MAT.metal); m.box(x0 + 0.35, y + rh - 0.06, z - ins - 0.1, x1 - 0.35, y + rh + 0.08, z - ins + 0.08, 'b');
  if (det > 0) for (let i = 0; i < bays; i++) {
    const cx = x0 + (i + 0.5) * bw, zf = z - 0.15;
    m.set(zc, MAT.roof); m.box(cx - 0.7, y, z - 1.6, cx + 0.7, y + 2.2, zf, 'fbd');
    m.set(scalec(col, 0.95), MAT.trim); pierced(m, cx - 0.7, y, cx + 0.7, y + 2.2, zf, [[cx - 0.45, y + 0.4, cx + 0.45, y + 1.95]], 0.15);
    casement(m, r, cx - 0.45, y + 0.4, cx + 0.45, y + 1.95, zf - 0.14, r() < 0.25, det > 1 ? 1 : 0, frame);
    m.set(scalec(col, 1.02), MAT.trim);
    if (i % 2 || det < 2) m.prism([[cx - 0.85, y + 2.2], [cx + 0.85, y + 2.2], [cx, y + 2.8]], z - 1.6, zf + 0.1, 'f');
    else { m.at(cx, y + 2.2, zf + 0.1 - 0.85, 0, 1, 0, Math.PI / 2); m.cyl(0, -0.85, 0, 0.8, 0.8, 1.7, 10, true, false, 0.6); m.pop(); }
  }
  for (let i = 0; i < 1 + ((x1 - x0) > 12); i++) chimney(m, x0 + 1.5 + r() * Math.max(0.1, x1 - x0 - 5), y + rh - 1, z - 4 - r() * 2, 3.2, det);
}
function chimney(m, cx, y, z, h, det, w = 2.0) {
  m.set('#8e6a58', MAT.brick); m.box(cx, y, z - 0.4, cx + w, y + h, z + 0.4, 'd');
  m.set('#8a857c', MAT.concrete); m.box(cx - 0.08, y + h, z - 0.48, cx + w + 0.08, y + h + 0.15, z + 0.48);
  if (det > 0) { m.set('#9a5a40', MAT.plaster); for (let k = 0.3; k < w - 0.1; k += 0.45) m.cyl(cx + k, y + h + 0.15, z, 0.14, 0.11, 0.55, 6); }
}

// A mid-century office block: the downtown half of the dream.
function office(m, K, r, x0, x1, y0, h, z, d, det, out) {
  const gh = 4.6, col = r.pick(['#8e8a82', '#7d8084', '#9a9284']);
  m.set(col, MAT.concrete); m.box(x0, y0 - 8, z - d, x1, y0 + gh, z - 1.2, 'bd');
  const w = x1 - x0, n = Math.max(2, Math.round(w / 4)), bw = w / n;
  for (let i = 0; i <= n; i++) { const x = Math.min(x1 - 0.3, Math.max(x0 + 0.3, x0 + i * bw)); m.set(col, MAT.concrete); m.bevel(x - 0.3, y0, z - 1.2, x + 0.3, y0 + gh, z, 0.04, 'bdt'); }
  const seed = 200 + r.int(0, 50), lc = r() < 0.5 ? '#d6e2f0' : '#ffd8a8';
  for (let i = 0; i < n; i++) {
    const a = x0 + i * bw + 0.3, b = a + bw - 0.6;
    m.set(lc, MAT.pane, 0.7 + r() * 0.4, seed); m.paneF(a, y0 + 0.2, b, y0 + gh - 0.9, z - 1.15);
    m.set('#2a2d31', MAT.iron); m.box((a + b) / 2 - 0.04, y0, z - 1.15, (a + b) / 2 + 0.04, y0 + gh - 0.9, z - 1.05); m.box(a, y0 + 2.6, z - 1.15, b, y0 + 2.68, z - 1.05);
  }
  m.set(col, MAT.concrete); m.bevel(x0, y0 + gh - 0.9, z - 1.3, x1, y0 + gh, z + 0.6, 0.05, 'b');
  const si = r.pick([5, 7, 9]); K.card(m, 'sign' + si, (x0 + x1) / 2 - 2, y0 + gh - 0.82, (x0 + x1) / 2 + 2, y0 + gh - 0.07, z + 0.62, { em: 0.3 });
  if (out) out.lights.push([(x0 + x1) / 2, y0 + 2.5, z + 2, 9, 1.2, 1.1, 1.0]);
  // deep concrete fins over ribbon glazing
  const fl = 3.6, nf = Math.round((h - gh) / fl); h = gh + nf * fl;
  const nb = Math.round(w / 1.8), fw = w / nb, fin = r.pick([0.35, 0.5, 0.7]);
  m.set('#2c3036', MAT.matte); m.rect(x0, y0 + gh, x1, y0 + h, z - 0.7);
  m.set(scalec(NEUTRAL, 0.9), MAT.facD, 0, r.int(0, 255)); m.walls(x0, y0 + gh, z - d, x1, y0 + h, z - 0.7, 6.5, 26, r.int(0, 3), 'fb', 0.85);
  for (let fI = 0; fI < nf; fI++) {
    const fy = y0 + gh + fI * fl, floorLit = r() < 0.4;
    m.set(scalec(col, 0.8), MAT.concrete); m.box(x0, fy, z - 0.7, x1, fy + 0.9, z - 0.35, 'b');
    for (let i = 0; i < nb; i++) {
      const a = x0 + i * fw + fin / 2, b = a + fw - fin, lit = r() < (floorLit ? 0.6 : 0.08);
      m.set(lit ? (r() < 0.6 ? '#e4ecff' : '#ffd8a8') : '#808080', MAT.pane, lit ? 0.5 + r() * 0.6 : 0, r.int(0, 190)); m.paneF(a, fy + 0.9, b, fy + fl, z - 0.6);
    }
  }
  m.set(col, MAT.concrete);
  for (let i = 0; i <= nb; i++) { const x = Math.min(x1 - fin / 2, Math.max(x0 + fin / 2, x0 + i * fw)); m.box(x - fin / 2, y0 + gh, z - 0.7, x + fin / 2, y0 + h, z + 0.1, 'btd', 0.8); }
  m.set(col, MAT.concrete); m.box(x0 - 0.1, y0 + h, z - d, x1 + 0.1, y0 + h + 0.8, z + 0.15, 'b');
  m.box(x0 + w * 0.3, y0 + h, z - d * 0.7, x0 + w * 0.6, y0 + h + 3.5, z - d * 0.3, 'd');
}

// cheap four-sided block with a baked facade, for the distance
function farBlock(M, r, a, b, f, dd, h, tint, rich = true, y = 0) {
  const k = f - dd, t = y + h + 3.4, i = 1.3, two = r() < 0.45, cell = two ? 3 : 3.15;
  M.set(tint, two ? MAT.far : MAT.facade, 0, r.int(0, 255)); M.walls(a, y, k, b, y + h, f, cell, 12, r.int(0, 3), '', 0.6);
  if (rich) { M.set('#a89e8c', MAT.trim); M.box(a - 0.35, y + h - 0.5, k - 0.35, b + 0.35, y + h, f + 0.35, 't'); }
  M.set(scalec(tint, 0.9), MAT.facB, 0, r.int(0, 255));
  const Y = y + h, W = w => Math.max(1, Math.round(w / 2.85)) * 2.85, wx = W(b - a), wz = W(dd), v = 3.8;
  M.face([a, Y, f], [b, Y, f], [b - i, t, f - i], [a + i, t, f - i], 0, 0, wx, v); M.face([b, Y, k], [a, Y, k], [a + i, t, k + i], [b - i, t, k + i], 0, 0, wx, v);
  M.face([a, Y, k], [a, Y, f], [a + i, t, f - i], [a + i, t, k + i], 0, 0, wz, v); M.face([b, Y, f], [b, Y, k], [b - i, t, k + i], [b - i, t, f - i], 0, 0, wz, v);
  M.set(mixc(ZINC, '#3e454e', r()), MAT.roof); M.top(a + i, k + i, b - i, f - i, t);
  if (rich) { M.set('#7a5c50', MAT.brick); M.box(a + 2, t - 1, f - 5, a + 4.4, t + 1.8, f - 4, 'd'); M.box(b - 4, t - 1, k + 3, b - 3, t + 1.5, k + 6, 'd'); }
}
function farTower(M, r, x, z, w, d, h, y = 0) {
  const fm = r.pick([MAT.facC, MAT.facC, MAT.facD, MAT.tower]), cell = fm === MAT.facC ? 7.5 : 6.5;
  M.set(scalec(mixc(NEUTRAL, '#a8b4c4', r() * 0.6), r.range(0.7, 1.0)), fm, 0, r.int(0, 255));
  M.walls(x, y, z - d, x + w, y + h, z, cell, 30, r.int(0, 3), 'b', 0.6);
  M.set('#55585c', MAT.concrete); M.top(x, z - d, x + w, z, y + h); M.box(x + w * 0.25, y + h, z - d * 0.75, x + w * 0.75, y + h + h * 0.06, z - d * 0.25, 'db');
  if (r() < 0.4) { M.set('#333', MAT.iron); M.box(x + w / 2 - 0.5, y + h, z - d / 2 - 0.5, x + w / 2 + 0.5, y + h + h * 0.25, z - d / 2 + 0.5, 'd'); }
}

// One stretch of the folding city: irregular perimeter blocks around
// courtyards, set in a street grid with pavements, crossings, cars and trees.
// Daylight and its shadows are fixed in the tile's own frame (see FOLD.sun).
const FOLD_SUN = [-0.62, 0.62, -0.48];
function foldTile(r, K, len, D, k, det) {
  const M = new Mesh(16384);
  const SX = -FOLD_SUN[0] / FOLD_SUN[1], SZ = -FOLD_SUN[2] / FOLD_SUN[1];
  const shade = v => { M.bake = v ? () => v * 3.175 : null; };
  M.set('#2c2e32', MAT.street); M.top(0, -D, len, 0, 0);
  M.set('#2a2928', MAT.stone); M.box(0, -3, -D, len, 0, 0, 'tlr');
  const rich = det > 1;
  const tint = () => scalec(mixc(NEUTRAL, r.pick(['#e0c4a0', '#c8bcae', '#d8c8b0', '#b4b0aa', '#e4d0b4']), r() * 0.6), r.range(0.78, 1.15));
  // ground shadow of a box standing at height y0
  const cast = (a, b, f, kb, h, y = 0.3) => {
    const sx = h * SX, sz = h * SZ;
    shade(0.85); M.set('#2c2e32', MAT.street);
    M.quad([a, y, f], [a + sx, y, f + sz], [b + sx, y, f + sz], [b, y, f], [0, 1, 0]);
    M.quad([b, y, f], [b + sx, y, f + sz], [b + sx, y, kb + sz], [b, y, kb], [0, 1, 0]);
    shade(0);
  };
  const roofC = () => mixc(r.pick(['#6a7480', '#59626e', '#737a82', '#4e5660', '#6e6a66']), '#3c434c', r() * 0.5);
  const wing = (a, b, f, dd, h, t, fine, flat = false) => {
    const two = r() < 0.45, cell = two ? 3 : 3.15, kb = f - dd, i = 1.4, top = h + 3.6;
    M.set(t, two ? MAT.far : MAT.facade, 0, r.int(0, 255)); M.walls(a, 0, kb, b, h, f, cell, 12, r.int(0, 3), '', 0.35);
    if (fine) { M.set(scalec(t, 0.95), MAT.trim); M.box(a - 0.45, h - 0.6, kb - 0.45, b + 0.45, h, f + 0.45, 'tdr'); }
    if (flat) {
      M.set(scalec('#6a6864', r.range(0.7, 1.1)), MAT.street); M.top(a, kb, b, f, h);
      if (fine) { M.set('#55585c', MAT.roof2); M.box(a + 3, h, kb + 3, a + 7, h + 2.5, kb + 6, 'd'); M.set('#8a9098', MAT.clear); M.box(b - 7, h, f - 7, b - 3, h + 0.8, f - 3, 'd'); }
      return;
    }
    M.set(scalec(t, 0.85), MAT.facB, 0, r.int(0, 255));
    const W = w => Math.max(1, Math.round(w / 2.85)) * 2.85, wx = W(b - a), wz = W(dd), v = 3.8;
    M.face([a, h, f], [b, h, f], [b - i, top, f - i], [a + i, top, f - i], 0, 0, wx, v); M.face([b, h, kb], [a, h, kb], [a + i, top, kb + i], [b - i, top, kb + i], 0, 0, wx, v);
    M.face([a, h, kb], [a, h, f], [a + i, top, f - i], [a + i, top, kb + i], 0, 0, wz, v); M.face([b, h, f], [b, h, kb], [b - i, top, kb + i], [b - i, top, f - i], 0, 0, wz, v);
    const rc = roofC(); M.set(rc, MAT.roof2);
    const j = Math.max(0.1, Math.min(4.5, (b - a) / 2 - i - 0.2, dd / 2 - i - 0.2)), y2 = top + r.range(1.2, 2.4), A = a + i, B = b - i, F = f - i, Kb = kb + i;
    M.quad([A, top, F], [B, top, F], [B - j, y2, F - j], [A + j, y2, F - j]); M.quad([B, top, Kb], [A, top, Kb], [A + j, y2, Kb + j], [B - j, y2, Kb + j]);
    M.quad([A, top, Kb], [A, top, F], [A + j, y2, F - j], [A + j, y2, Kb + j]); M.quad([B, top, F], [B, top, Kb], [B - j, y2, Kb + j], [B - j, y2, F - j]);
    M.set(scalec(rc, 0.9), MAT.roof2); M.top(A + j, Kb + j, B - j, F - j, y2);
    if (fine) {
      // party-wall chimney stacks and roof lights
      M.set(r.pick(['#8a6a58', '#9a8c7a', '#7a6458']), MAT.brick);
      if (b - a > dd) { M.box(a + 0.2, h, kb + 3, a + 1.2, y2 + 1.8, f - 3, 'd'); if (r() < 0.6) M.box((a + b) / 2, top, kb + 2.5, (a + b) / 2 + 3.5, y2 + 1.2, kb + 3.4, 'd'); }
      else { M.box(a + 3, h, kb + 0.2, b - 3, y2 + 1.8, kb + 1.2, 'd'); }
      if (r() < 0.5) { M.set('#2a3038', MAT.clear); const cx = (a + b) / 2, cz = (f + kb) / 2; M.box(cx - 1.2, y2 - 0.5, cz - 1, cx + 1.2, y2 + 0.25, cz + 1, 'd'); }
    }
  };
  const CARS = ['#16181c', '#5e6064', '#4a1e1e', '#26324a', '#9a9a96', '#8a6a20', '#3a3c40'];
  const cars = (x0, z0, x1, z1, n) => { for (let q = 0; q < n; q++) { const u = (q + r() * 0.6) / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, along = Math.abs(x1 - x0) > Math.abs(z1 - z0); M.set(r.pick(CARS), MAT.paint); const hx = along ? 2.1 : 0.95, hz = along ? 0.95 : 2.1; M.box(x - hx, 0.4, z - hz, x + hx, 1.5, z + hz, 'dr'); } };
  const treeAt = (x, z, s = 1) => {
    s *= r.range(0.8, 1.25);
    shade(0.8); M.set('#26282a', MAT.street); M.cyl(x + 5 * s * SX, 0.32, z + 5 * s * SZ, 3.4 * s, 3.4 * s, 0.02, 6); shade(0);
    M.set(scalec(r.pick(['#3a4630', '#34402e', '#44503a']), r.range(0.8, 1.2)), MAT.lawn);
    M.ball(x, 6.5 * s, z, 3.6 * s, 3 * s, 3.6 * s, 6, 3);
    
  };
  const split = (s0, s1, fn, lo = 12, hi = 22) => { let s = s0; while (s < s1 - 1) { let e = s + r.range(lo, hi); if (e > s1 - lo * 0.8) e = s1; fn(s, e); s = e; } };
  const island = (a, b, f, kb, kind) => {
    const dd = f - kb, w = b - a;
    M.set('#6a665f', MAT.street); M.top(a - 3, kb - 3, b + 3, f + 3, 0.15);
    if (rich) {
      M.set('#8a8a84', MAT.matte);
      for (let q = 0; q < 6; q++) M.top(a + 1 + q * 1.3, f + 4, a + 1.65 + q * 1.3, f + 8, 0.36);
      for (let q = 0; q < 6; q++) M.top(a - 8, f - 1 - q * 1.3 - 0.65, a - 4, f - 1 - q * 1.3, 0.36);
      cars(a + 12, f + 4.6, b - 4, f + 4.6, Math.round(w / 14)); cars(a - 4.6, f - 12, a - 4.6, kb + 4, Math.round(dd / 14));
      cars(a + 6, f + 8.5, b - 6, f + 8.5, 2);
    }
    if (kind === 'park') {
      M.set('#3a4030', MAT.lawn); M.top(a, kb, b, f, 0.3);
      M.set('#56524a', MAT.street); M.cyl((a + b) / 2, 0.3, (f + kb) / 2, Math.min(w, dd) * 0.16, Math.min(w, dd) * 0.16, 0.08, 12);
      M.top(a, (f + kb) / 2 - 2, b, (f + kb) / 2 + 2, 0.36);
      M.set('#3a4a52', MAT.clear); M.cyl((a + b) / 2, 0.3, (f + kb) / 2, 4, 4, 0.4, 10);
      for (let q = 0; q < (rich ? 24 : 10); q++) { const x = r.range(a + 3, b - 3), z = r.range(kb + 3, f - 3); if (Math.hypot(x - (a + b) / 2, z - (f + kb) / 2) > Math.min(w, dd) * 0.18) treeAt(x, z, 1.25); }
      return;
    }
    if (kind === 'church') { // a long nave with a dome, standing in a square
      const cx = (a + b) / 2, cz = (f + kb) / 2, t = tint(), nw = Math.min(w, 60) * 0.42, nd = 9;
      M.set('#5c5852', MAT.street); M.top(a, kb, b, f, 0.2);
      cast(cx - nw, cx + nw, cz + nd, cz - nd, 22);
      M.set(t, MAT.facade, 0, 3); M.walls(cx - nw, 0, cz - nd, cx + nw, 22, cz + nd, 3.15, 12, 0, '', 0.4);
      M.set('#5a6a66', MAT.roof2); M.quad([cx - nw, 22, cz + nd], [cx + nw, 22, cz + nd], [cx + nw, 30, cz], [cx - nw, 30, cz]); M.quad([cx + nw, 22, cz - nd], [cx - nw, 22, cz - nd], [cx - nw, 30, cz], [cx + nw, 30, cz]);
      M.tri([cx - nw, 22, cz - nd], [cx - nw, 22, cz + nd], [cx - nw, 30, cz]); M.tri([cx + nw, 22, cz + nd], [cx + nw, 22, cz - nd], [cx + nw, 30, cz]);
      M.set(t, MAT.trim); M.cyl(cx, 24, cz, 9, 9, 12, 12, false); M.box(cx - nw, 0, cz - nd, cx - nw + 9, 40, cz - nd + 9, 'd');
      M.set('#5a6a66', MAT.roof2); M.lathe(cx, 36, cz, [[9.4, 0], [8.6, 5], [6, 9.5], [2.4, 12.5], [1.6, 16], [0, 19]], 12);
      M.cyl(cx - nw + 4.5, 40, cz - nd + 4.5, 5.5, 0, 16, 4, false, true);
      if (rich) for (let q = a + 4; q < b; q += 10) { treeAt(q, f - 3); treeAt(q, kb + 3); }
      return;
    }
    const h0 = 3.15 * r.int(5, 6), wd = Math.min(r.range(12, 15), Math.min(w, dd) / 2);
    cast(a, b, f, kb, h0);
    const H = () => h0 + 3.15 * r.pick([-1, 0, 0, 0, 0, 1]);
    if (Math.min(w, dd) < wd * 2 + 6) { // a solid sliver
      if (w > dd) split(a, b, (s, e) => wing(s, e, f, dd, H(), tint(), rich)); else split(kb, f, (s, e) => wing(a, b, e, e - s, H(), tint(), rich));
      return;
    }
    shade(0.6); M.set('#4a4640', MAT.street); M.top(a + wd, kb + wd, b - wd, f - wd, 0.34); shade(0);
    split(a, b, (s, e) => wing(s, e, f, wd, H(), tint(), rich));
    split(a, b, (s, e) => wing(s, e, kb + wd, wd, H(), tint(), rich));
    split(kb + wd, f - wd, (s, e) => wing(a, a + wd, e, e - s, H(), tint(), rich));
    split(kb + wd, f - wd, (s, e) => wing(b - wd, b, e, e - s, H(), tint(), rich));
    // infill: cross wings and low courtyard sheds
    if (det) {
      for (let mx = a + wd + r.range(7, 16); mx < b - wd - 14; mx += r.range(16, 30)) wing(mx, mx + r.range(8, 11), f - wd, dd - wd * 2, h0 - 3.15 * r.int(0, 2), tint(), false, r() < 0.2);
      if (dd - wd * 2 > 24) wing(a + wd, b - wd, (f + kb) / 2 + r.range(0, 10), 9, h0 - 6.3, tint(), false, r() < 0.3);
      if (rich) for (let q = 0; q < 3; q++) { const x = r.range(a + wd, b - wd - 8), z = r.range(kb + wd + 8, f - wd); wing(x, x + 7, z, 7, 4, tint(), false, true); }
    }
  };
  // a recursive split of the tile into unequal plots
  let n = 0;
  const plot = (a, b, f, kb, depth) => {
    const w = b - a, dd = f - kb;
    const big = Math.max(w, dd);
    if (big > 95 || (big > 62 && r() < 0.55)) {
      const g = depth < 2 ? 7 : 5, u = r.range(0.38, 0.62);
      if (w > dd) { const m = a + w * u; plot(a, m - g, f, kb, depth + 1); plot(m + g, b, f, kb, depth + 1); }
      else { const m = f - dd * u; plot(a, b, f, m + g, depth + 1); plot(a, b, m - g, kb, depth + 1); }
      return;
    }
    n++;
    const q = (k * 7 + n * 5) % 23;
    island(a, b, f, kb, q === 11 && Math.min(w, dd) > 40 ? 'park' : q === 17 && Math.min(w, dd) > 36 ? 'church' : '');
  };
  let zz = -6, row = 0;
  while (zz > -D + 50) {
    const dd = Math.min(r.range(70, 130), zz + D - 6), f = zz, kb = zz - dd;
    plot(8, len - 8, f, kb, 1);
    const av = row % 2 === 1 ? 26 : 16;
    if (rich && av > 20) for (let q = 6; q < len; q += 12) treeAt(q, kb - 6, 1);
    if (rich) { M.set('#6a6a66', MAT.matte); for (let q = 0; q < len; q += 8) M.top(q, kb - av / 2 - 0.2, q + 4, kb - av / 2 + 0.2, 0.36); }
    zz = kb - av; row++;
  }
  return M;
}

function lamp(m, K, x, y, z, out) {
  const s = 1.3;
  if (!K.put(m, 'lamp', x, y, z, { s, glow: 5 })) { m.set(IRON, MAT.iron); m.cyl(x, y, z, 0.1, 0.06, 4, 6); }
  const ly = y + 3.26 * s;
  m.set('#ffd9a0', MAT.glow, 3.5); m.cyl(x, ly - 0.3, z, 0.13, 0.2, 0.55, 6, false);
  out.lights.push([x, ly - 0.2, z + 1.0, 12, 2.6, 1.6, 0.8]);
  out.glows.push([x, ly, z + 0.3, 1.8, 1.0, 0.62, 0.3, 0.35]);
  out.cones.push([x, ly - 2.2, z, 2.6, 2.2, 1.0, 0.65, 0.35, 0.10]);
}
export function car(m, x, y, z, col, flip = 1, kind = 0, o = {}) {
  m.at(x, y, z, (flip > 0 ? 0 : Math.PI) + (o.ry || 0));
  vehicle(m, typeof kind === 'string' ? kind : kind ? 'van' : 'sedan', col, o);
  m.pop();
}
function park(m, r, x, y, z, det, out, kind) {
  const k = kind || (r() < 0.12 ? 'van' : r.pick(CAR_KINDS));
  car(m, x, y, z, k === 'van' ? r.pick(['#b8bab8', '#6c7078', '#2a3340']) : r.pick(CAR_COLS), r() < 0.5 ? 1 : -1, k, { det, lit: 0, taxi: k === 'sedan' && r() < 0.2 });
  out.blobs.push([x, y + 0.02, z, 3.0, 1.5, 0.7]);
}
function bollard(m, x, y, z) { m.set('#23272a', MAT.iron); m.lathe(x, y, z, [[0.09, 0], [0.07, 0.1], [0.06, 0.8], [0.09, 0.85], [0.08, 0.93], [0, 0.98]], 8); }
function trafficLight(m, x, y, z, out) {
  m.set('#2a2e30', MAT.iron); m.cyl(x, y, z, 0.08, 0.07, 5.2, 8); m.tube([[x, y + 5.0, z], [x, y + 5.4, z + 1], [x, y + 5.4, z + 4.5]], 0.06, 0.05, 6);
  for (const [ly, lz] of [[y + 4.5, z + 4.2], [y + 2.4, z + 0.2]]) {
    m.set('#1a1c1e', MAT.matte); m.bevel(x - 0.15, ly, lz - 0.17, x + 0.15, ly + 0.95, lz + 0.17, 0.03);
    m.set('#ff3020', MAT.glow, 3); m.box(x - 0.17, ly + 0.68, lz - 0.08, x + 0.17, ly + 0.84, lz + 0.08); m.box(x - 0.08, ly + 0.68, lz + 0.17, x + 0.08, ly + 0.84, lz + 0.19);
  }
  out.glows.push([x, y + 5.26, z + 4.5, 0.6, 1.5, 0.15, 0.08, 0.4]);
}
function kiosk(m, K, r, x, y, z, out) {
  m.set('#23392e', MAT.lacquer); m.cyl(x, y, z, 1.3, 1.3, 1.0, 8, true, true); m.cyl(x, y + 2.3, z, 1.3, 1.3, 0.4, 8, true, true);
  m.set('#ffd8a0', MAT.glass, 1.2, 3); m.cyl(x, y + 1.0, z, 1.2, 1.2, 1.3, 8, false, true);
  m.set('#23392e', MAT.lacquer); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; m.box(x + Math.cos(a) * 1.28 - 0.05, y + 1, z - Math.sin(a) * 1.28 - 0.05, x + Math.cos(a) * 1.28 + 0.05, y + 2.3, z - Math.sin(a) * 1.28 + 0.05); }
  m.lathe(x, y + 2.7, z, [[1.6, 0], [1.5, 0.15], [1.1, 0.5], [0.5, 0.9], [0.1, 1.1], [0.03, 1.6]], 12);
  K.card(m, 'poster' + r.int(0, 3), x - 0.35, y + 0.05, x + 0.35, y + 0.98, z + 1.31);
  out.glows.push([x, y + 1.7, z + 1.5, 2.2, 1, 0.7, 0.4, 0.2]);
}
function morris(m, K, r, x, y, z) {
  m.set('#23392e', MAT.lacquer); m.lathe(x, y, z, [[0.8, 0], [0.8, 0.15], [0.72, 0.25], [0.72, 0.6], [0.68, 0.65]], 14);
  m.lathe(x, y + 3.3, z, [[0.68, 0], [0.9, 0.1], [0.9, 0.25], [0.7, 0.35], [0.55, 0.7], [0.2, 0.95], [0.06, 1.0], [0.02, 1.5]], 14);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const c = K.cards['poster' + ((i / 3 | 0) + (x | 0)) % 4], q = (i % 3) / 3, a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    const P = (a, yy) => [x + Math.cos(a) * 0.68, yy, z - Math.sin(a) * 0.68];
    m.set([170, 170, 170], MAT.card, 0.12);
    const u0 = c[0] + (c[2] - c[0]) * q, u1 = c[0] + (c[2] - c[0]) * (q + 1 / 3), am = (a0 + a1) / 2;
    m.card(P(a0, y + 0.65), P(a1, y + 0.65), P(a1, y + 3.3), P(a0, y + 3.3), [u0, c[1], u1, c[3]], [Math.cos(am), 0, -Math.sin(am)]);
  }
}

export function buildCity(L, det, seed) {
  const r = rng(seed + 101), C = new Chunks(40), K = kit('city');
  const out = { chunks: C, lights: [], glows: [], dyn: [], env: cityEnv(), movers: [], blobs: [], cones: [], traffic: [], crowd: [], mist: [], steam: [] };
  const ground = profile(L);
  const X0 = L.bounds.x0, X1 = L.bounds.x1;
  const zoneAt = x => L.zones.find(z => x >= z.x0 && x < z.x1);
  const floors = L.boxes.filter(b => b.grp === undefined && b.one === undefined && b.y0 < -20 && b.m !== 'edge');
  const isStreet = b => b.m === 'ground' && (zoneAt((b.x0 + b.x1) / 2)?.k === 'street');
  const isDepot = b => zoneAt(b.x1 - 1)?.k === 'depot';

  // merge contiguous street runs for traffic
  const runs = [];
  for (const b of [...floors].sort((p, q) => p.x0 - q.x0)) {
    if (!isStreet(b)) continue;
    const last = runs[runs.length - 1];
    if (last && Math.abs(last[1] - b.x0) < 0.1 && last[2] === b.y1) last[1] = b.x1; else runs.push([b.x0, b.x1, b.y1]);
  }

  // cross streets at both ends of each run, where traffic turns in and out
  const cross = [];
  for (const run of runs) if (run[1] - run[0] > 24 && det) { cross.push([run[0] + 0.5, run[0] + 7.5, run[2]], [run[1] - 7.5, run[1] - 0.5, run[2]]); run[3] = true; }
  const inCross = x => cross.some(c => x > c[0] && x < c[1]);

  // ---- walkable ground
  for (const b of L.boxes) {
    if (b.grp !== undefined) continue;
    const m = C.at((b.x0 + b.x1) / 2);
    if (b.m === 'ground') {
      const street = isStreet(b), depot = isDepot(b), plaza = zoneAt((b.x0 + b.x1) / 2)?.k === 'plaza';
      const back = street ? CURB : depot ? -12 : -9;
      const cuts = [b.x0]; for (const c of cross) for (const q of [c[0], c[1]]) if (q > b.x0 && q < b.x1) cuts.push(q);
      for (let q = b.x0 + 20; q < b.x1; q += 20) cuts.push(q);
      cuts.push(b.x1); cuts.sort((p, q) => p - q);
      for (let ci = 0; ci < cuts.length - 1; ci++) {
        const x = cuts[ci], e = cuts[ci + 1], mm = C.at(x + 0.1), y = b.y1;
        if (e - x < 0.01) continue;
        if (street) {
          mm.set('#4a4c50', MAT.asphalt); mm.top(x, back, e, 18, y);
          // lane paint and a gutter
          mm.set('#8a8a84', MAT.marking); for (let q = Math.ceil(x / 6) * 6; q < e - 3; q += 6) mm.top(q, -3.05, q + 3, -2.92, y + 0.006);
          if (inCross((x + e) / 2)) continue;
          mm.set('#5a5a5c', MAT.cobble); mm.top(x, back, e, back + 0.5, y + 0.004);
          mm.set('#8a8884', MAT.concrete); mm.bevel(x, y, back - 0.25, e, y + 0.15, back, 0.03, 'dlrb');
          mm.set('#74726e', MAT.wet); mm.top(x, FRONT - 3, e, back - 0.25, y + 0.15);
        } else if (depot) {
          mm.set('#55565a', MAT.asphalt); mm.top(x, back, e, 18, y);
        } else {
          mm.set(plaza ? '#6a6864' : '#62605e', plaza ? MAT.wet : MAT.cobble); mm.top(x, back, e, 18, y);
          mm.set('#7c7a76', MAT.concrete); mm.top(x, 2.6, e, 2.95, y + 0.006); mm.top(x, -3.2, e, -2.9, y + 0.006);
        }
      }
      m.set('#6d685f', MAT.stone); m.box(b.x0, b.y0, back, b.x1, b.y1, 18, 'tfbd', 0.4);
      // coping where the ground ends at water
      for (const [ex, s] of [[b.x0, 1], [b.x1, -1]]) if (!floors.some(q => q !== b && Math.abs((s > 0 ? q.x1 : q.x0) - ex) < 0.1)) {
        m.set('#8a857c', MAT.concrete); m.bevel(Math.min(ex, ex + s * 0.5) - 0.05, b.y1 - 0.4, back, Math.max(ex, ex + s * 0.5) + 0.05, b.y1 + 0.01, 18, 0.04);
      }
    } else if (b.m === 'roof') {
      const col = r.pick(STONE), y = b.y1, zb = -9, zf = 3.6;
      m.set('#4c4e52', MAT.bitumen); m.top(b.x0, zb, b.x1, zf, y);
      m.set(scalec(NEUTRAL, 0.92), r() < 0.5 ? MAT.facade : MAT.far, 0, r.int(0, 255));
      const fh = 3.15, nf = Math.ceil((y + 8) / fh);
      // align floors from the top down
      const wall = (A, B, w) => { const W = Math.max(1, Math.round(w / 3.15)) * 3.15; m.face([A[0], y - 0.6 - nf * fh, A[1]], [B[0], y - 0.6 - nf * fh, B[1]], [B[0], y - 0.6, B[1]], [A[0], y - 0.6, A[1]], 0, -nf * fh, W, 0, null, [0.5, 0.5, 1, 1]); };
      wall([b.x0, zf], [b.x1, zf], b.x1 - b.x0); wall([b.x1, zf], [b.x1, zb], zf - zb); wall([b.x0, zb], [b.x0, zf], zf - zb);
      m.set(scalec(col, 1.05), MAT.trim); m.bevel(b.x0 - 0.25, y - 0.6, zb, b.x1 + 0.25, y, zf + 0.25, 0.05, 'bt');
      m.set('#5a6068', MAT.roof); m.top(b.x0 - 0.25, zf, b.x1 + 0.25, zf + 0.25, y); m.top(b.x0 - 0.25, zb, b.x0, zf, y); m.top(b.x1, zb, b.x1 + 0.25, zf, y);
      if (det && y > 5) { m.set(scalec(col, 0.95), MAT.trim); m.box(b.x0 - 0.5, y - 0.6 - fh - 0.1, zf, b.x1 + 0.5, y - 0.6 - fh + 0.1, zf + 0.6, 'b'); K.rail(m, 'rail', b.x0 - 0.4, zf + 0.55, b.x1 + 0.4, zf + 0.55, y - 0.6 - fh + 0.1, 0.95); }
      // back parapet and railing
      m.set(scalec(col, 0.9), MAT.ashlar); m.box(b.x0, y, zb, b.x1, y + 0.6, zb + 0.4, 'd');
      m.set('#5a6068', MAT.roof); m.box(b.x0 - 0.03, y + 0.6, zb - 0.05, b.x1 + 0.03, y + 0.68, zb + 0.45);
      if (det) K.rail(m, 'rail2', b.x0, zb + 0.2, b.x1, zb + 0.2, y + 0.68, 0.6);
      // rooftop clutter
      if (b.x1 - b.x0 > 8 && y > 3) {
        const w = b.x1 - b.x0;
        for (let i = 0; i < 2; i++) K.put(m, 'ac', b.x0 + 1.5 + r() * (w - 3), y, zb + 1.0 + r() * 1.5, { s: 1.3, ry: (r() - 0.5) * 0.6 });
        const vx = b.x0 + w * r.range(0.15, 0.4);
        m.set('#6a7078', MAT.metal); m.box(vx, y, -7.8, vx + 3, y + 0.5, -7.2); m.box(vx + 2.4, y, -7.8, vx + 3, y + 1.6, -7.2);
        m.cyl(vx - 1, y, -6.5, 0.15, 0.15, 1.4, 8); m.cyl(vx - 1, y + 1.4, -6.5, 0.3, 0.05, 0.2, 8, 2);
        if (det > 1) { const ax = b.x0 + w * 0.85; m.set('#30343a', MAT.iron); m.cyl(ax, y, -8, 0.03, 0.02, 4, 5); for (let k = 0; k < 4; k++) m.box(ax - 0.6 + k * 0.1, y + 3 + k * 0.25, -8.01, ax + 0.6 - k * 0.1, y + 3.02 + k * 0.25, -7.99); }
        // a mansard falling away behind
        m.set(scalec(NEUTRAL, 0.85), MAT.facB, 0, r.int(0, 255));
        m.face([b.x0, y - 4, zb - 1.5], [b.x1, y - 4, zb - 1.5], [b.x1, y, zb], [b.x0, y, zb], 0, 0, Math.round(w / 2.85) * 2.85, 3.8);
      }
    } else if (b.m === 'block') {
      const z = zoneAt(b.x0 + 1);
      if (z?.k === 'depot') warehouse(m, K, r, b, L, out, det);
      else { // passage under a terrace
        block(m, K, r, b.x0, b.x1, b.y0, 13.2, 3, 16, det, out, { noshop: true, col: '#b3a58c' });
        m.set('#8d8474', MAT.stone); m.bevel(b.x0 - 0.1, b.y0 - 0.5, -13, b.x1 + 0.1, b.y0, 3.15, 0.05);
        m.ao = 0.5; m.set('#7d766a', MAT.ashlar); m.grid(b.x0, z.y0, b.x1, b.y0, -4.5, 2.5); m.ao = 1;
        for (let x = b.x0 + 2.5; x < b.x1 - 1; x += 4.5) {
          m.set('#3a2a20', MAT.lacquer); m.box(x - 1.6, z.y0, -4.5, x + 1.6, z.y0 + 3.3, -4.35, 'bd');
          m.set(warm(r), MAT.pane, 0.6, 200 + (x | 0) % 50); m.paneF(x - 1.4, z.y0 + 0.5, x + 1.4, z.y0 + 3.0, -4.33);
          m.set('#3a2a20', MAT.lacquer); m.box(x - 0.04, z.y0 + 0.5, -4.35, x + 0.04, z.y0 + 3, -4.3);
          m.set('#ffcf8a', MAT.glow, 3.5); m.ball(x, b.y0 - 1.1, -1.5, 0.2, 0.25, 0.2, 10, 6);
          m.set(IRON, MAT.iron); m.cyl(x, b.y0 - 0.9, -1.5, 0.02, 0.02, 0.4, 4);
          out.lights.push([x, b.y0 - 2.0, 0.5, 8, 1.3, 0.85, 0.45]); out.glows.push([x, b.y0 - 1.1, -1.2, 1.4, 1, 0.6, 0.3, 0.3]);
        }
        m.set('#a89c86', MAT.stone); for (const x of [b.x0, b.x1 - 0.8]) m.bevel(x, z.y0, -4.5, x + 0.8, b.y0, -2.6, 0.05, 'dt');
      }
    } else if (b.m === 'crate') {
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      if (w > 1.5 && K.has) { // road barriers
        for (const z of [-0.75, 0, 0.75]) K.put(m, 'barrier', (b.x0 + b.x1) / 2, b.y0, z, { sx: w / 1.565, sy: h / 1.112, sz: 1.5, tint: [120, 122, 126] });
      } else { // stone planter
        m.set('#8c877e', MAT.concrete); m.bevel(b.x0, b.y0, -1.2, b.x1, b.y1 - 0.1, 1.0, 0.04, 'd');
        m.set('#a09a90', MAT.trim); m.bevel(b.x0 - 0.06, b.y1 - 0.12, -1.26, b.x1 + 0.06, b.y1, 1.06, 0.03);
        if (det) shrub(m, K, r, b.x0, b.x1, b.y1 - 0.05, -0.9, 0.6);
      }
      out.blobs.push([(b.x0 + b.x1) / 2, b.y0 + 0.02, 0, w * 0.8 + 0.4, 1.8, 0.5]);
    } else if (b.m === 'balcony') {
      m.set('#b0a48e', MAT.trim); m.bevel(b.x0, b.y0 - 0.1, -6.2, b.x1, b.y1, 1.3, 0.05);
      for (let x = b.x0 + 0.8; x < b.x1; x += 5.2) {
        m.set('#23282c', MAT.iron); m.lathe(x, 0, -1.6, [[0.2, 0], [0.2, 0.3], [0.12, 0.5], [0.1, b.y0 - 0.6], [0.2, b.y0 - 0.1]], 10);
        m.tube([[x, b.y0 - 1.6, -1.6], [x + 0.4, b.y0 - 0.7, -1.6], [x + 1.2, b.y0 - 0.15, -1.6]], 0.05, 0.05, 5); m.tube([[x, b.y0 - 1.6, -1.6], [x - 0.4, b.y0 - 0.7, -1.6], [x - 1.2, b.y0 - 0.15, -1.6]], 0.05, 0.05, 5);
      }
      K.rail(m, 'rail', b.x0, -1.6, b.x1, -1.6, b.y1, 1.0);
    } else if (b.m === 'edge' && b.x1 <= 0) {
      block(m, K, r, b.x0 - 16, b.x1, 0, 21, 4, 20, det, out);
      m.set('#6d685f', MAT.stone); m.box(b.x0 - 16, -10, -16, b.x1, 0, 4, 'tb');
    }
  }

  for (const [a, b, y] of cross) {
    const m = C.at(a);
    m.set('#4a4c50', MAT.asphalt); m.top(a, -80, b, CURB, y);
    m.set('#74726e', MAT.wet); m.box(a - 3, y, -80, a, y + 0.15, FRONT - 3, 'dl'); m.box(b, y, -80, b + 3, y + 0.15, FRONT - 3, 'dr');
    m.set('#74726e', MAT.wet); m.top(a - 3, FRONT - 3, a, FRONT + 0.5, y + 0.151); m.top(b, FRONT - 3, b + 3, FRONT + 0.5, y + 0.151);
    for (let q = FRONT - 14; q > -80; q -= 16) for (const s of [-1, 1]) {
      m.set(scalec(NEUTRAL, r.range(0.75, 0.95)), r() < 0.5 ? MAT.facade : MAT.far, 0, r.int(0, 255));
      const x0 = s < 0 ? a - 15 : b + 3; m.walls(x0, y, q - 16, x0 + 12, y + 3.15 * r.int(5, 7), q, 3.15, 12, r.int(0, 3), 'b', 0.5);
    }
    m.set(scalec(NEUTRAL, 0.8), MAT.tower, 0, 7); m.walls(a - 15, y, -90, b + 15, y + 40, -80, 6.5, 26, 0, 'b', 0.6);
    for (let q = 0; q < 4; q++) out.glows.push([q % 2 ? a - 0.5 : b + 0.5, y + 4.5, -22 - q * 12, 1.8, 1, 0.6, 0.3, 0.7]);
    out.glows.push([(a + b) / 2, y + 1, -60, 2, 1.2, 0.15, 0.1, 0.6]);
  }

  // ---- water in canals and the river
  for (const z of L.zones) {
    if (z.k !== 'canal' && z.k !== 'river' && z.k !== 'gap') continue;
    const m = C.at(z.x0);
    if (z.k === 'gap') {
      m.set('#44464a', MAT.asphalt); m.top(z.x0 - 1, -60, z.x1 + 1, 18, -0.5);
      for (let k = 0; k < 3; k++) park(m, r, (z.x0 + z.x1) / 2, -0.5, -14 - k * 9, 0, out);
      out.glows.push([(z.x0 + z.x1) / 2, 3, -20, 3, 1, 0.6, 0.3, 0.4]);
      continue;
    }
    const wy = z.k === 'river' ? -4 : z.y1 - 3.5;
    m.set('#1a262c', MAT.water); m.top(z.x0, -80, z.x1, 18, wy);
    if (z.k === 'canal') {
      m.set('#66615a', MAT.stone); m.box(z.x0 - 1, wy - 2, -70, z.x0, z.y1, -9, 'ld', 0.4); m.box(z.x1, wy - 2, -70, z.x1 + 1, z.y1, -9, 'rd', 0.4);
      m.set('#5c5a58', MAT.cobble); m.top(z.x0 - 30, -70, z.x0 - 1, -9, z.y1); m.top(z.x1 + 1, -70, z.x1 + 30, -9, z.y1);
      // terraces lining the canal, turned to face it
      for (const s of [-1, 1]) {
        const ex = s < 0 ? z.x0 - 7 : z.x1 + 7;
        m.at(ex, z.y1, -18, s < 0 ? Math.PI / 2 : -Math.PI / 2);
        for (let q = 0; q < 48; q += 16) {
          const a = s < 0 ? q : -q - 16;
          m.set(scalec(NEUTRAL, r.range(0.8, 1)), r() < 0.5 ? MAT.facade : MAT.far, 0, r.int(0, 255));
          const hh = 3.15 * r.int(4, 6); m.walls(a, 0, -12, a + 16, hh, 0, 3.15, 12, r.int(0, 3), 'b', 0.6);
          m.set(ZINC, MAT.roof); m.quad([a, hh, 0], [a + 16, hh, 0], [a + 16, hh + 3, -1.3], [a, hh + 3, -1.3]); m.top(a, -12, a + 16, -1.3, hh + 3);
        }
        m.pop();
        if (det) for (let q = 0; q < 4; q++) { if (q < 3) impostor(m, K, 'tree' + (q % 3), s < 0 ? z.x0 - 3.5 : z.x1 + 3.5, z.y1, -30 - q * 11, 0.9, [160, 162, 160], q % 2); out.glows.push([s < 0 ? z.x0 - 1.5 : z.x1 + 1.5, z.y1 + 4, -16 - q * 11, 1.6, 1, 0.6, 0.3, 0.6]); }
      }
      // a footbridge far down the canal
      m.set('#3a403e', MAT.iron); m.box(z.x0 - 1, z.y1, -46, z.x1 + 1, z.y1 + 0.6, -43); m.box(z.x0, z.y1 + 1.5, -43.1, z.x1, z.y1 + 1.6, -43);
      m.tube([[z.x0, wy + 1, -43], [(z.x0 + z.x1) / 2, z.y1, -43], [z.x1, wy + 1, -43]], 0.25, 0.25, 5);
    }
  }

  // ---- backdrop. Terraces alternate with open embankment so the folding bank shows.
  let x = X0, i = 0;
  const open = [], solid = [];
  const special = q => q.k === 'canal' || q.k === 'river' || q.k === 'depot' || q.k === 'arcade';
  while (x < X1 + 40) {
    const z = zoneAt(x + 0.5), kind = z?.k;
    const fb = floors.find(b => x + 0.5 >= b.x0 && x + 0.5 < b.x1);
    const g = fb ? fb.y1 : ground(x + 6) ?? 0;
    if (kind === 'canal' || kind === 'river') { open.push([x, z.x1]); x = z.x1; i++; continue; }
    if (kind === 'depot') break;
    if (kind === 'arcade') { x = z.x1; continue; }
    const street = fb && isStreet(fb);
    const cr = cross.find(c => x >= c[0] - 0.01 && x < c[1]);
    if (cr) { x = cr[1]; continue; }
    let e = x + r.range(12, 18);
    for (const c of cross) if (c[0] > x && c[0] < e + 5) { e = c[0]; break; }
    for (const q of L.zones) if (special(q) && q.x0 > x && q.x0 < e) e = q.x0;
    for (const run of runs) for (const edge of [run[0], run[1]]) if (edge > x + 0.1 && edge < e) e = edge;
    if (kind === 'plaza' && z.x1 < e) e = z.x1;
    for (const q of L.zones) if (q.k === 'plaza' && q.x0 > x + 0.1 && q.x0 < e) e = q.x0;
    const m = C.at((x + e) / 2);
    const run = runs.find(q => x >= q[0] - 0.1 && x < q[1]);
    // keep one opening per street so the skyline shows through
    const wantOpen = kind === 'quay' || kind === 'roofs' || kind === 'gap' || (street && run && run[1] - run[0] > 28 && x > run[0] + 8 && e < run[1] - 4 && !open.some(o => o[0] >= run[0])) || (!fb && !kind);
    if (wantOpen) {
      open.push([x, e]);
      if (g < 1 && kind !== 'gap' && fb) {
        const pz = street ? FRONT - 3 : -9, py = street ? g + 0.15 : g;
        m.set('#8a8378', MAT.stone); m.box(x, py, pz - 0.5, e, py + 0.95, pz + 0.1, 'dlr'); m.box(x, -8, pz - 0.5, e, py, pz, 'tfd');
        m.set('#a09a8e', MAT.trim); m.bevel(x, py + 0.95, pz - 0.6, e, py + 1.1, pz + 0.2, 0.03);
        for (let t = x + 3 + r() * 3; t < e - 2; t += r.range(8, 12)) if (r() < 0.75) {
          tree(m, K, r, t, py, pz + 1.4, r.range(0.95, 1.2), det);
          m.set('#1e2022', MAT.iron); m.top(t - 0.7, pz + 0.7, t + 0.7, pz + 2.1, py + 0.01);
        }
        if (det && !street) for (let t = x + 1; t < e - 3; t += 3.2) if (r() < 0.5) { // bouquiniste boxes
          m.set('#2c4636', MAT.lacquer); m.bevel(t, py + 1.1, pz - 0.6, t + 2.4, py + 1.65, pz + 0.2, 0.03);
          m.set('#3a5a46', MAT.lacquer); m.box(t - 0.03, py + 1.65, pz - 0.63, t + 2.43, py + 1.72, pz + 0.23);
        }
        if (!street && det) for (let t = x + 2; t < e; t += 4) bollard(m, t, g, -3.05);
      }
    } else if (e - x >= 4) {
      solid.push([x, e]);
      const nearL = cross.some(c => Math.abs(c[1] - x) < 0.1), nearR = cross.some(c => Math.abs(c[0] - e) < 0.1);
      const bx0 = x + (nearL ? 2.5 : 0), bx1 = e - (nearR ? 2.5 : 0);
      if (kind === 'plaza') block(m, K, r, x, e, g, 17.6, -6.2, 14, det, out, { sink: 10 });
      else {
        const front = street ? FRONT - r() * 0.8 : -9 - r() * 1.5, base = street ? g + 0.15 : g;
        if (!street && front < -9) { m.set('#62605e', MAT.cobble); m.top(x, front - 1, e, -9, base); }
        if (street && r() < 0.3 && bx1 - bx0 > 10) office(m, K, r, bx0, bx1, base, r.range(20, 32), front - 0.5, 14, det, out);
        else block(m, K, r, bx0, bx1, base, r.range(14.3, 20.9), front, 14, det, out, { sink: 10 });
      }
    } else if (!street) { m.set('#8a8478', MAT.stone); m.box(x, g - 5, -24, e, g + 12, street ? FRONT : -9, 'bd'); }
    x = e; i++;
  }

  // ---- street life: parked cars, traffic, pedestrians, furniture
  const fleet = [];
  if (det) for (let k = 0; k < 5; k++) {
    const M = new Mesh(3000), kind = k === 4 ? 'van' : CAR_KINDS[k];
    vehicle(M, kind, k === 1 ? '#a8842c' : k === 4 ? '#a9acae' : CAR_COLS[[0, 0, 1, 2][k]], { det: det > 1 ? 2 : 1, lit: 1, taxi: k === 1 });
    fleet.push(M);
  }
  for (const [a0, b0, y, live] of runs) {
    const a = live ? a0 + 8 : a0, b = live ? b0 - 8 : b0, len = b - a;
    for (let px = a + 4; px < b - 4; px += r.range(6, 12)) if (r() < 0.55) park(C.at(px), r, px, y, CURB + 1.3, det, out);
    if (live) { const v = r.range(6, 8), n = Math.max(1, Math.round((b0 - a0) / 28)); for (let k = 0; k < n; k++) out.traffic.push({ mesh: fleet[r.int(0, 4)], x0: a0 + 4, x1: b0 - 4, y, z: -5.0, v, ph: k / n + 0.2 }); }
    if (det && len > 6) for (let k = 0; k < Math.round(len / 8); k++) out.crowd.push({ x0: a + 0.5, x1: b - 0.5, y: y + 0.15, z: CURB - r.range(1.2, 3.2), v: r.range(1.0, 1.5) * (r() < 0.5 ? 1 : -1), ph: r(), k: r.int(0, 5) });
    // zebra crossing and signals
    const cx = a + len * r.range(0.3, 0.6), m = C.at(cx);
    m.set('#8a8a84', MAT.marking); for (let q = CURB + 0.8; q < 8; q += 1.1) m.top(cx - 1.6, q, cx + 1.6, q + 0.5, y + 0.007);
    trafficLight(m, cx + 2.4, y + 0.15, CURB - 0.5, out);
    // kerbside furniture
    for (let px = a + 3; px < b - 2; px += r.range(5, 10)) {
      const mm = C.at(px), py = y + 0.15, t = r();
      if (t < 0.18) K.put(mm, 'hydrant', px, py, CURB - 0.6, { ry: r() * 6 });
      else if (t < 0.36) { K.put(mm, 'bin', px, py, CURB - 0.7, { ry: r() * 6 }); if (r() < 0.6) K.put(mm, 'bag', px + 0.7, py, CURB - 0.8, { ry: r() * 6 }); }
      else if (t < 0.5) K.put(mm, 'utility', px, py, CURB - 0.7);
      else if (t < 0.68) K.put(mm, 'bench', px, py, CURB - 0.8, { s: 1.3, ry: Math.PI });
      else if (t < 0.85 && det) { tree(mm, K, r, px, py, CURB - 0.9, r.range(0.8, 1.0), det); mm.set('#1e2022', MAT.iron); mm.top(px - 0.6, CURB - 1.5, px + 0.6, CURB - 0.3, py + 0.01); }
    }
    out.steam.push([a + len * r.range(0.2, 0.8), y, -2.2]);
    for (let px = a; px < b; px += 30) out.mist.push([px + 15, y + 1.5, -8, 22, 3, 0.07]);
  }

  // ---- props placed by the level
  for (const d of L.decor) {
    const m = C.at(d.x), fb = floors.find(b => d.x >= b.x0 && d.x <= b.x1), street = fb && isStreet(fb);
    if (d.k === 'lamp') { const cr = cross.find(c => d.x > c[0] - 0.5 && d.x < c[1] + 0.5); lamp(m, K, cr ? (d.x - cr[0] < 3.5 && cr[0] > fb.x0 + 1 ? cr[0] - 0.6 : cr[1] + 0.6) : d.x, d.y + (street ? 0.15 : 0), street ? CURB - 0.45 : -3.6, out); }
    else if (d.k === 'bench') { K.put(m, 'bench', d.x, d.y, -6.5, { s: 1.4 }); K.put(m, 'bin', d.x + 1.8, d.y, -6.6); }
    else if (d.k === 'chimney') {
      chimney(m, d.x - 1.3, d.y, -6.2, 2.8, det, 2.6);
      m.set('#7e786e', MAT.ashlar); m.box(d.x - 6.6, d.y, -8.2, d.x - 3.8, d.y + 2.7, -5.5, 'bd', 0.7);
      m.set('#59616b', MAT.roof); m.prism([[d.x - 6.8, d.y + 2.7], [d.x - 3.6, d.y + 2.7], [d.x - 3.6, d.y + 2.85], [d.x - 5.2, d.y + 3.5], [d.x - 6.8, d.y + 2.85]], -8.4, -5.3);
      m.set('#3c4448', MAT.lacquer); m.box(d.x - 5.7, d.y, -5.5, d.x - 4.7, d.y + 2.05, -5.45, 'bd');
      m.set('#888', MAT.chrome); m.box(d.x - 4.9, d.y + 1.0, -5.45, d.x - 4.8, d.y + 1.05, -5.4);
      m.set('#ffcf8a', MAT.glow, 3); m.box(d.x - 5.3, d.y + 2.15, -5.5, d.x - 5.1, d.y + 2.3, -5.35);
      out.lights.push([d.x - 5.2, d.y + 2.6, -3.8, 7, 1.0, 0.65, 0.32]); out.glows.push([d.x - 5.2, d.y + 2.2, -5.2, 1.2, 1, 0.6, 0.3, 0.4]);
    } else if (d.k === 'cafe') {
      for (let k = 0; k < 4; k++) {
        const cx = d.x - 6 + k * 2.6 + r() * 0.6;
        if (ground(cx) !== d.y || inCross(cx) || !solid.some(s => cx > s[0] + 1 && cx < s[1] - 1)) continue;
        K.put(m, 'cafe', cx, d.y + 0.15, FRONT + 1.0 + r() * 0.4, { ry: (r() - 0.5) * 0.5, s: 1.1 });
      }
    } else if (d.k === 'fountain') {
      const fz = -3.6;
      m.set('#9a9284', MAT.trim); m.lathe(d.x, d.y, fz, [[2.3, 0], [2.3, 0.15], [2.15, 0.2], [2.2, 0.6], [2.35, 0.65], [2.35, 0.75], [2.05, 0.75], [2.05, 0.5]], 24);
      m.set('#27404a', MAT.water); m.cyl(d.x, d.y + 0.6, fz, 2.06, 2.06, 0.02, 24);
      m.set('#4a6658', MAT.metal); m.lathe(d.x, d.y + 0.6, fz, [[0.6, 0], [0.5, 0.3], [0.28, 0.6], [0.22, 1.6], [0.4, 1.8], [1.1, 2.0], [1.15, 2.15], [0.2, 2.2], [0.15, 3], [0.55, 3.3], [0.5, 3.4], [0.1, 3.45], [0.05, 4.0]], 16);
      out.lights.push([d.x, d.y + 3, fz + 2.5, 8, 0.8, 0.65, 0.5]);
    }
  }
  for (const z of L.zones) if (z.k === 'plaza') {
    for (const px of [z.x0 + 2, z.x1 - 2]) lamp(C.at(px), K, px, z.y0, -3.8, out);
    if (det) for (let k = 0; k < 3; k++) out.crowd.push({ x0: z.x0 + 1, x1: z.x0 + 28, y: z.y0, z: -3.2 - k * 0.8, v: r.range(1, 1.4) * (k % 2 ? 1 : -1), ph: r(), k: r.int(0, 5) });
    morris(C.at(z.x0 + 10), K, r, z.x0 + 10.5, z.y0, -4.6);
  } else if (z.k === 'quay') {
    kiosk(C.at(z.x0 + 14), K, r, z.x0 + 26 - 9, z.y0, -6.2, out);
    if (det) for (let k = 0; k < 3; k++) out.crowd.push({ x0: z.x0 + 1, x1: z.x1 - 1, y: z.y0, z: -4.2 - k * 1.1, v: r.range(1, 1.4) * (k % 2 ? 1 : -1), ph: r(), k: r.int(0, 5) });
    out.mist.push([(z.x0 + z.x1) / 2, z.y0 + 1, -20, 30, 5, 0.14]);
  }
  // occasional foreground silhouettes for depth
  if (det > 1) for (let px = X0 + 30; px < X1 - 50; px += r.range(35, 60)) {
    const fb = floors.find(b => px > b.x0 + 3 && px < b.x1 - 3); if (!fb || fb.m !== 'ground' || isDepot(fb)) continue;
    const m = C.at(px, 2); m.noref = true;
    if (!isStreet(fb)) for (let k = 0; k < 3; k++) bollard(m, px + k * 3, fb.y1, 5.5);
  }

  // ---- the river behind the embankment
  const far = new Mesh(4096);
  far.set('#141c22', MAT.water); far.top(X0 - 1500, -2500, X1 + 1500, -9.4, -4.05);
  out.backdrop = [far];

  // middle distance behind the rooftops: more terraces and mansards
  const roofZ = L.zones.filter(z => z.k === 'roofs' || z.k === 'gap');
  if (roofZ.length) {
    const mid = new Mesh(8192);
    for (const z of roofZ) for (let row = 0; row < 3; row++) for (let px = z.x0 - 2; px < z.x1; px += r.range(12, 18)) {
      const w = r.range(11, 16), h = Math.max(3, z.y0 - 3.15 * r.int(0, 2) + row * 1.5);
      farBlock(mid, r, px, px + w, -24 - row * 22 - r() * 4, 14, h + 6, scalec(NEUTRAL, r.range(0.75, 1)), det > 0 && row < 2, -6);
    }
    out.backdrop.push(mid);
  }

  // The far city is a ribbon of tiles. Ahead of the crew it bends up off the
  // ground and back overhead, the way a dream folds a capital in half.
  out.fold = { tiles: [], len: 120, depth: det > 1 ? 820 : 600 };
  const kinds = det ? 3 : 2;
  for (let k = 0; k < kinds; k++) { const t = foldTile(r, K, out.fold.len, out.fold.depth, k, det); out.fold.tiles.push(t); }
  // a fixed near shore across the water hides the ribbon's footing
  const shore = new Mesh(8192);
  for (let sx = X0 - 500; sx < X1 + 700;) {
    const w = r.range(14, 24);
    farBlock(shore, r, sx, sx + w, -100 - r() * 6, 16, 3.15 * r.int(4, 6), scalec(NEUTRAL, r.range(0.7, 0.95)), det > 0, -1);
    if (det) { impostor(shore, K, 'tree' + r.int(0, 2), sx + r() * w, -1, -94, r.range(1, 1.4), [150, 152, 150], r() < 0.5); shore.set('#ffc080', MAT.glow, 4); shore.box(sx, 3.5, -92, sx + 0.4, 3.9, -91.6); }
    sx += w + (r() < 0.2 ? r.range(8, 20) : 0.3);
  }
  shore.set('#5a5650', MAT.stone); shore.box(X0 - 500, -6, -130, X1 + 700, -1, -90, 'db');
  out.backdrop.push(shore);
  // downtown towers standing in the haze off to the left
  const sky = new Mesh(4096);
  for (let k = 0; k < (det ? 34 : 16); k++) {
    const tx = X0 - 900 + r() * 700, tz = -380 - r() * 300;
    farTower(sky, r, tx, tz, r.range(25, 45), 30, r.range(70, 200) * (1 - Math.max(0, (tx - X0) / 300)), -10);
  }
  out.backdrop.push(sky);
  // an iron tower, the landmark
  {
    const T = new Mesh(4096);
    T.set('#4e463e', MAT.iron);
    const lv = [[17, 0], [13, 10], [10, 22], [7.6, 33], [6, 45], [4.2, 60], [3, 75], [1.8, 92], [1, 105], [0.4, 116]];
    for (let k = 0; k < lv.length - 1; k++) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [a, ya] = lv[k], [b, yb] = lv[k + 1], th = Math.max(0.6, 3.2 - k * 0.35);
      T.beam([sx * a, ya, sz * a], [sx * b, yb, sz * b], th);
      T.beam([sx * a, ya, sz * a], [-sx * b, yb, sz * b], 0.45); T.beam([sx * a, ya, sz * a], [sx * b, yb, -sz * b], 0.45);
    }
    for (const [a, y] of [lv[2], lv[4], lv[8]]) { T.box(-a - 1.8, y - 1.8, -a - 1.8, a + 1.8, y + 1.8, a + 1.8); T.set('#ffc880', MAT.glow, 2.5); T.box(-a - 1.9, y + 1.8, -a - 1.9, a + 1.9, y + 2.3, a + 1.9); T.set('#4e463e', MAT.iron); }
    T.cyl(0, 116, 0, 0.5, 0.1, 10, 6);
    T.set('#ffd9a0', MAT.glow, 5); T.ball(0, 126, 0, 1.2);
    out.tower = { mesh: T };
  }

  // ---- folding pieces
  for (const g of L.groups) {
    const bs = L.boxes.filter(b => b.grp === g.id);
    if (g.kind === 'fold') out.dyn.push(foldPiece(g, bs, r, det, { K }));
    else out.dyn.push(plainGroup(g, bs));
  }
  // which plane mirrors the scene
  const wet = [...floors.map(b => [b.x0, b.x1, b.y1]), ...L.zones.filter(z => z.k === 'canal' || z.k === 'river').map(z => [z.x0, z.x1, z.k === 'river' ? -4 : z.y1 - 3.5])];
  out.floorAt = (x, y) => {
    let best = null, bd = 1e9;
    for (const [a, b, fy] of wet) { const d = (x < a ? a - x : x > b ? x - b : 0) * 2 + Math.abs(fy - y) * 0.5; if (d < bd) { bd = d; best = fy; } }
    return best;
  };
  out.extraMeshes = fleet;
  return out;
}

function warehouse(m, K, r, b, L, out, det) {
  const z = L.zones.find(q => q.k === 'depot'), y = z.y0, zb = -11;
  // brick shell above
  m.set('#7a5446', MAT.brick); m.box(b.x0, b.y0, zb - 1, b.x1 + 20, b.y0 + 14, 3, 'b');
  m.set('#5a5a5a', MAT.concrete); m.bevel(b.x0 - 0.3, b.y0 - 0.3, zb - 1, b.x1 + 20, b.y0 + 0.9, 3.3, 0.05);
  K.card(m, 'depot', b.x0 + 6, b.y0 + 1.4, b.x0 + 18, b.y0 + 2.9, 3.03);
  for (let x = b.x0 + 2; x < b.x1 + 10; x += 5) {
    const lit = r() < 0.3; m.set(lit ? '#ffc080' : '#808080', MAT.pane, lit ? 1 : 0, r.int(0, 190)); m.paneF(x, b.y0 + 4, x + 3, b.y0 + 8.5, 3.02);
    m.set('#26282a', MAT.iron); for (let k = 0; k <= 4; k++) m.rect(x + k * 0.75 - 0.03, b.y0 + 4, x + k * 0.75 + 0.03, b.y0 + 8.5, 3.05); for (let k = 0; k <= 6; k++) m.rect(x, b.y0 + 4 + k * 0.75 - 0.03, x + 3, b.y0 + 4 + k * 0.75 + 0.03, 3.05);
    m.set('#6a6a68', MAT.concrete); m.box(x - 0.2, b.y0 + 3.8, 3, x + 3.2, b.y0 + 4, 3.2); m.box(x - 0.2, b.y0 + 8.5, 3, x + 3.2, b.y0 + 8.9, 3.1);
  }
  // interior
  m.ao = 0.45; m.set('#6a4c40', MAT.brick); m.grid(b.x0, y, z.x1, b.y0, zb, 3);
  m.set('#3c3c3e', MAT.concrete); m.quad([b.x0, b.y0 - 0.32, zb], [z.x1, b.y0 - 0.32, zb], [z.x1, b.y0 - 0.32, 3], [b.x0, b.y0 - 0.32, 3], [0, -1, 0]); m.ao = 1;
  m.set('#5c5c5e', MAT.cfloor); m.top(b.x0, zb, z.x1, 3.3, y + 0.01);
  m.set('#5a4038', MAT.brick); m.box(z.x1, y, zb, z.x1 + 6, b.y0, 3);
  m.box(b.x0, y, zb, b.x0 + 1, b.y0, -3.5);
  m.set('#7a6a30', MAT.marking); m.top(b.x0 + 1, -2.6, z.x1, -2.45, y + 0.015);
  for (let x = b.x0 + 4; x < z.x1; x += 8) {
    m.set('#34383c', MAT.iron); m.box(x - 0.2, y, zb, x + 0.2, b.y0, zb + 0.4); m.box(x - 0.2, y, -4, x + 0.2, b.y0, -3.6);
    m.box(x - 0.12, b.y0 - 1.0, zb, x + 0.12, b.y0 - 0.3, 3);
    // truss
    for (let q = zb; q < 2; q += 2) m.beam([x, b.y0 - 1.0, q], [x, b.y0 - 1.8, q + 1], 0.08);
    m.box(x - 0.08, b.y0 - 1.9, zb, x + 0.08, b.y0 - 1.75, 3);
    // high windows
    m.set('#a8b8d0', MAT.glow, 0.28); m.rect(x + 1.5, y + 5, x + 6.5, y + 7.5, zb + 0.02);
    m.set('#26282a', MAT.iron); for (let k = 0; k <= 5; k++) m.rect(x + 1.5 + k - 0.04, y + 5, x + 1.5 + k + 0.04, y + 7.5, zb + 0.05); m.rect(x + 1.5, y + 6.2, x + 6.5, y + 6.28, zb + 0.05);
    if (x + 6 < z.x1) {
      m.set('#2a2c2e', MAT.iron); m.cyl(x + 4, b.y0 - 2.6, -1.5, 0.02, 0.02, 2.3, 4); m.lathe(x + 4, b.y0 - 3.0, -1.5, [[0.6, 0], [0.5, 0.15], [0.15, 0.45]], 12);
      m.set('#ffe8c8', MAT.glow, 3); m.cyl(x + 4, b.y0 - 3.02, -1.5, 0.5, 0.5, 0.02, 12, 2);
      out.lights.push([x + 4, b.y0 - 3.6, -0.5, 13, 2.2, 1.9, 1.5]);
      out.glows.push([x + 4, b.y0 - 3.1, -1.5, 2.0, 1, 0.85, 0.65, 0.35]);
      out.cones.push([x + 4, y + 3, -1.5, 3.5, 3, 1, 0.85, 0.65, 0.10]);
    }
    if (r() < 0.5) for (let k = 0; k < 3; k++) K.put(m, 'shutter', x + 2.2 + k * 1.8, y, zb + 0.15, { sx: 1.8 / 1.08, sy: 1.5, tint: [140, 142, 145] });
    else { // pallet racking
      m.set('#3a4a5c', MAT.iron); for (const q of [1, 4, 7]) m.box(x + q, y, zb + 0.2, x + q + 0.1, y + 4.2, zb + 1.4);
      m.set('#8a5a2a', MAT.iron); for (const q of [0.2, 1.6, 3.0]) m.box(x + 1, y + q, zb + 1.3, x + 7, y + q + 0.12, zb + 1.4);
      for (const q of [0.32, 1.72, 3.12]) for (let c = 1.6; c < 6.8; c += 1.1) if (r() < 0.7) K.put(m, 'crate', x + c, y + q, zb + 0.8, { s: 1.2, sy: 1.6 + r() });
    }
  }
  for (let i = 0; i < 7; i++) K.put(m, 'barrel', b.x0 + 1.8 + (i % 4) * 0.7 + (i > 3 ? 0.3 : 0), y, -6 - (i > 3 ? 0.7 : 0), { ry: r() * 6 });
  K.put(m, 'covered', b.x0 + 10, y, -7.5, { ry: 0.3 });
  out.blobs.push([b.x0 + 10, y + 0.03, -7.5, 3, 1.6, 0.6]);
  const d = L.objs[L.drop];
  car(m, d.x + 1, y, -4.2, '#8d9096', 1, 'van', { det, lit: 0.8, windows: true });
  out.blobs.push([d.x + 1, y + 0.03, -4.2, 3.6, 1.7, 0.7]);
  out.lights.push([d.x + 6, y + 1, -4, 9, 1.6, 1.5, 1.2]);
  out.glows.push([d.x + 3.8, y + 0.9, -3.6, 1.2, 1, 0.95, 0.85, 0.5]);
}

// Hinged architecture. Each returns {g, parts:[{mesh, pose(t) -> mat4}]}
export function foldPiece(g, bs, r, det, pal = {}) {
  const stone = pal.stone || '#a89c86', trim = pal.trim || '#b8ad98', glow = pal.glow || '#ffc56a', sm = pal.mat ?? MAT.ashlar, K = pal.K;
  const parts = [];
  if (g.style === 'bridge' || g.style === 'grand') {
    const n = g.style === 'grand' ? 6 : 3, seg = g.len / n;
    // the grand bridge unfolds as one hinged chain, each span swinging out from the last
    const chain = []; let chainT = -1;
    const unfold = t => {
      if (t === chainT) return chain;
      chainT = t; let x = g.hx, y = g.hy, a = 0;
      for (let i = 0; i < n; i++) {
        const k = Math.min(1, Math.max(0, t * 3 - i * 0.4));
        const e = 1 - (1 - k) ** 3;
        a += (1 - e) * (i === 0 ? 0.75 : 0.62);
        chain[i] = [x, y, a]; x += Math.cos(a) * seg; y += Math.sin(a) * seg;
      }
      return chain;
    };
    for (let i = 0; i < n; i++) {
      const m = new Mesh(512);
      // built in its folded (flat) pose, origin at the segment's left hinge
      m.set(stone, sm); m.bevel(0.03, -0.9, -2.6, seg - 0.03, -0.08, 2.2, 0.05);
      m.set(pal.deck || '#66625e', MAT.cobble); m.top(0.03, -2.6, seg - 0.03, 2.2, 0); m.set(trim, MAT.trim); m.box(0.03, -0.14, -2.7, seg - 0.03, 0, 2.32, 't');
      m.set(glow, MAT.glow, 1.2); m.box(0.1, -0.5, 2.2, seg - 0.1, -0.46, 2.23);
      // balustrade on the far side; on the grand bridge, whole facades ride along underneath
      if (K && g.style !== 'grand') { K.rail(m, 'rail', 0, -2.45, seg, -2.45, 0, 1.0); m.set(trim, MAT.trim); m.bevel(0, 0, -2.65, 0.4, 1.15, -2.25, 0.04); }
      else {
        m.set(trim, sm); m.bevel(0, 0.9, -2.65, seg, 1.08, -2.3, 0.03); m.box(0, 0, -2.6, seg, 0.15, -2.35);
        for (let x = 0.25; x < seg; x += det ? 0.4 : 1.2) m.lathe(x, 0.15, -2.47, [[0.1, 0], [0.12, 0.2], [0.06, 0.5], [0.09, 0.75]], 6);
      }
      if (g.style === 'grand') {
        const d = 3.6 + (i % 3) * 1.0;
        m.set(NEUTRAL, i % 2 ? MAT.far : MAT.facade, 0, i * 9); m.walls(0.4, -d, -2.4, seg - 0.4, -0.9, 1.8, 3.15, 12, i);
        m.set(ZINC, MAT.roof); m.prism([[0.5, -d], [seg / 2, -d - 2.2], [seg - 0.5, -d]], -2.2, 1.6);
        if (i % 2 === 0) { if (!K?.put(m, 'lamp', seg / 2, 0, -2.47, { glow: 5 })) { m.set(IRON, MAT.iron); m.cyl(seg / 2, 0, -2.45, 0.07, 0.05, 3.6, 6); } m.set('#ffcf8a', MAT.glow, 4); m.ball(seg / 2, 3.26, -2.47, 0.16); }
      } else {
        m.set(scalec(stone, 0.85), sm);
        const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([seg * u, -2.2 + Math.sin(u * Math.PI) * 1.1]); }
        for (let k = 0; k < 8; k++) m.prism([pts[k], pts[k + 1], [pts[k + 1][0], -0.85], [pts[k][0], -0.85]], -2.3, 1.9);
      }
      const M = new Float32Array(16);
      parts.push({ mesh: m, pose: t => {
        // segments unfold one after another like a carpenter's rule, swinging down from upright
        if (g.style === 'grand') {
          if (t <= 0) return null;
          const [x, y, a] = unfold(t)[i], rise = Math.min(1, t * 8), s = 0.3 + 0.7 * (1 - (1 - rise) ** 3);
          return mat(g.hx + (x - g.hx) * s, g.hy + (y - g.hy) * s - (1 - s) * 6, 0, a, 0, 0, s, s, s, M);
        }
        const k = Math.min(1, Math.max(0, t * (1 + n * 0.35) - i * 0.35));
        if (k <= 0) return null;
        const e = 1 - (1 - k) ** 3;
        return mat(g.hx + i * seg * (0.15 + 0.85 * e), g.hy, 0, (1 - e) * (Math.PI / 2) * (i % 2 ? 0.8 : 1), 0, 0, 0.3 + 0.7 * e, 1, 1, M);
      } });
    }
    return { g: g.id, parts, dur: g.style === 'grand' ? 2.0 : 1.0 };
  }
  // stairs: each tread swings up out of the ground or wall
  bs.forEach((b, i) => {
    const m = new Mesh(256), w = b.x1 - b.x0, h = b.one !== undefined ? 0.35 : b.y1 - b.y0;
    if (b.one !== undefined) {
      m.set(pal.iron || '#3a3f45', MAT.plate); m.box(0, -0.08, -1.6, w, 0, 1.2);
      m.set(pal.iron || '#2b3036', MAT.iron); m.box(0, -h, 1.1, w, 0, 1.22); m.box(0, -h, -1.62, w, 0, -1.5);
      for (let x = 0; x <= w; x += w / 4) m.box(x - 0.04, -h + 0.05, -1.6, x + 0.04, -0.08, 1.2);
      m.set(glow, MAT.glow, 1.2); m.box(0.05, -0.2, 1.22, w - 0.05, -0.16, 1.24);
      if (K) K.rail(m, 'rail2', 0, -1.58, w, -1.58, 0, 1);
      else { m.set('#2b3036', MAT.iron); for (let x = 0; x <= w; x += w / 6) m.box(x, 0, -1.6, x + 0.04, 1, -1.56); m.box(0, 1, -1.62, w, 1.05, -1.54); }
    } else {
      // a solid landing at the collision height, with a shallow flight cut into its leading edge
      const steps = 3, rise = 0.22, run = 0.35;
      m.set(stone, sm);
      m.box(0, -h, -2.4, w, -rise * steps, 1.8, 'd', 0.6);
      for (let s = 1; s <= steps; s++) m.bevel(run * s, -rise * (steps + 1 - s), -2.4, w, -rise * (steps - s), 1.8, 0.03, 'd');
      m.set(trim, pal.mat ?? MAT.trim); m.bevel(run * steps, -0.18, 1.75, w, 0.005, 1.92, 0.03);
      if (h > 2.5 && pal.plain) { m.set(scalec(stone, 0.8), sm); for (let y = -1.6; y > -h + 0.5; y -= 1.5) m.box(0, y, 1.8, w, y + 0.12, 1.86, 'b'); }
      else if (h > 2.5) {
        m.set(scalec(stone, 0.72), pal.mat ?? MAT.stone); m.rect(0.45, -h + 0.5, w - 0.45, -1.3, 1.81);
        m.set(trim, pal.mat ?? MAT.trim); m.box(0.35, -1.3, 1.8, w - 0.35, -1.2, 1.88, 'b'); m.box(0.35, -h + 0.4, 1.8, w - 0.35, -h + 0.5, 1.88, 'b');
        m.box(0.35, -h + 0.5, 1.8, 0.45, -1.3, 1.88, 'b'); m.box(w - 0.45, -h + 0.5, 1.8, w - 0.35, -1.3, 1.88, 'b');
      }
      m.set(glow, MAT.glow, 1.2); m.box(0.1, -0.95, 1.8, w - 0.1, -0.91, 1.83);
      if (K && det) K.rail(m, 'rail', run * steps, -2.3, w, -2.3, 0, 0.95);
    }
    const M = new Float32Array(16);
    parts.push({ mesh: m, pose: t => {
      const k = Math.min(1, Math.max(0, t * 1.6 - (i / bs.length) * 0.6)); if (k <= 0) return null;
      const e = 1 - (1 - k) ** 3;
      return b.one !== undefined ? mat(b.x0, b.y1, 0, 0, 0, -(1 - e) * 1.57, 1, 1, 1, M) : mat(b.x0, b.y1 - (1 - e) * (h + 0.5), 0, 0, 0, 0, 1, 1, 1, M);
    } });
  });
  return { g: g.id, parts, dur: 0.9 };
}

export function plainGroup(g, bs, pal = {}) {
  const m = new Mesh(256);
  for (const b of bs) {
    if (b.m === 'veil') { m.set(pal.veil || '#a89c86', pal.veilMat ?? MAT.stone); m.box(b.x0, b.y0, -4, b.x1, b.y1, 3); m.set('#e8c070', MAT.dream, 0.5); for (let y = b.y0 + 0.4; y < b.y1 - 0.3; y += 0.9) m.box(b.x0 - 0.03, y, 2.9, b.x0 + 0.25, y + 0.45, 3.03); m.box(b.x0 - 0.02, b.y0, -1, b.x0, b.y1, -0.9); }
    else if (b.m === 'lucid') { m.set('#8fd8ff', MAT.dream, 0.9); m.bevel(b.x0, b.y0, -1.2, b.x1, b.y1, 1.2, 0.04); }
    else { m.set(pal.col || '#777777', pal.mat ?? MAT.concrete); m.box(b.x0, b.y0, pal.z0 ?? -3, b.x1, b.y1, pal.z1 ?? 2); }
  }
  return { g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true };
}
const I4 = mat(0, 0, 0);
