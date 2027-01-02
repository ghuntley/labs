// Architectural joinery and masonry for hero fronts. Everything is drawn in a wall frame:
// x along the wall, y up, z out toward the street, the wall face at z = 0.
import { rect, archPts, circle, gearPts } from './geo.js';
import { has, put, lit, pic } from './kit.js';

export const TAU = Math.PI * 2, PI = Math.PI, H = Math.PI / 2;

// Moulding sections [[out, up], ...], scaled by s.
const sc = (p, s) => p.map(([a, b]) => [a * s, b * s]);
export const SEC = {
  cornice: s => sc([[0, 0], [0.06, 0], [0.06, 0.08], [0.12, 0.12], [0.14, 0.2], [0.42, 0.26], [0.44, 0.4], [0.5, 0.44], [0.56, 0.56], [0.6, 0.58], [0.6, 0.66], [0, 0.7]], s),
  band: s => sc([[0, 0], [0.08, 0.04], [0.1, 0.08], [0.1, 0.2], [0.14, 0.22], [0.14, 0.28], [0, 0.32]], s),
  plinth: s => sc([[0.12, 0], [0.12, 0.5], [0.08, 0.56], [0.04, 0.58], [0, 0.64]], s),
  sill: s => sc([[0, 0], [0.1, 0.03], [0.14, 0.05], [0.14, 0.12], [0, 0.15]], s),
  cap: s => sc([[0, 0], [0.05, 0.02], [0.08, 0.08], [0.12, 0.1], [0.12, 0.16], [0, 0.18]], s),
  ogee: s => sc([[0, 0], [0.04, 0.01], [0.06, 0.05], [0.1, 0.08], [0.16, 0.1], [0.2, 0.16], [0.22, 0.24], [0.26, 0.26], [0.26, 0.3], [0, 0.3]], s),
};

// A wall face with rectangular openings [[cx, w, y0, y1], ...], reveals `depth` deep.
export function pierced(m, x0, x1, y0, y1, holes = [], depth = 0.2, o = {}) {
  const ys = [...new Set([y0, y1, ...holes.flatMap(h => [h[2], h[3]]).filter(v => v > y0 && v < y1)])].sort((a, b) => a - b);
  const z = o.z || 0;
  const F = (a, b, c, d) => { if (b - a > 1e-4 && d - c > 1e-4) m.quad([a, c, z], [b, c, z], [b, d, z], [a, d, z], { uv: [a, c, b, d] }); };
  for (let i = 0; i < ys.length - 1; i++) {
    const c = ys[i], d = ys[i + 1]; let a = x0;
    for (const [cx, w, h0, h1] of holes.filter(h => h[2] < d - 1e-4 && h[3] > c + 1e-4).sort((p, q) => p[0] - q[0])) { F(a, cx - w / 2, c, d); a = cx + w / 2; }
    F(a, x1, c, d);
  }
  if (depth > 0) for (const [cx, w, h0, h1] of holes) reveal(m, cx - w / 2, cx + w / 2, h0, h1, z, depth);
}
export function reveal(m, a, b, c, d, z, depth) {
  const k = [1, 0.6, 0.6, 1], e = z - depth;
  m.quad([a, c, z], [a, c, e], [a, d, e], [a, d, z], { k });
  m.quad([b, c, e], [b, c, z], [b, d, z], [b, d, e], { k: [0.6, 1, 1, 0.6] });
  m.quad([a, d, z], [b, d, z], [b, d, e], [a, d, e], { k: [0.8, 0.8, 0.5, 0.5] });
  if (c > 0.01) m.quad([a, c, e], [b, c, e], [b, c, z], [a, c, z], { k: [0.7, 0.7, 1, 1] });
}

// A sash window filling an opening. o: frame, tint, view [mat, uv], cols, rows, depth, trim, head ('flat'|'ped'|'arch'|'key'|'hood'), sill.
export function window_(m, cx, y0, w, h, o = {}) {
  const d = o.depth ?? 0.2, z = -d, f = o.fw || 0.07, y1 = y0 + h;
  if (o.piece && put(m, o.piece, cx, y0, z - 0.02, 0, { main: [o.frame || 'paint', o.tint], glass: pic(o.view, o.k ?? 1) }, { s: [w / o.size[0], h / o.size[1], 1], hero: true })) { /* modelled */ }
  else {
    if (o.view) { m.use(o.view[0]); if (o.k) m.grey(o.k); m.card(cx, y0 + h / 2, z - 0.03, w, h, o.view[1]); }
    m.m(o.frame || 'paint', o.tint);
    const bar = (x, y, bw, bh, t = 0.06, dz = 0) => m.box(x, y, z + dz, bw, bh, t, { bev: 0, skip: 'k' });
    bar(cx - w / 2 + f / 2, y0, f, h, 0.09); bar(cx + w / 2 - f / 2, y0, f, h, 0.09); bar(cx, y0, w, f, 0.09); bar(cx, y1 - f, w, f, 0.09);
    const cols = o.cols || 2, rows = o.rows || 4;
    if (!m.bare && o.sash && rows % 2 === 0) {
      // two sashes, the upper one running in front of the lower
      const mid = y0 + h / 2, s = 0.045;
      for (const [a, b, dz] of [[y0 + f, mid + 0.025, -0.012], [mid - 0.025, y1 - f, 0.022]]) {
        bar(cx - w / 2 + f + s / 2, a, s, b - a, 0.035, dz); bar(cx + w / 2 - f - s / 2, a, s, b - a, 0.035, dz);
        bar(cx, a, w - 2 * f, a < mid - 0.1 ? 0.07 : 0.05, 0.035, dz); bar(cx, b - 0.05, w - 2 * f, 0.05, 0.035, dz);
        for (let i = 1; i < cols; i++) bar(cx - w / 2 + i * w / cols, a, 0.026, b - a, 0.025, dz);
        for (let j = 1; j < rows / 2; j++) bar(cx, a + j * (b - a) / (rows / 2) - 0.013, w - 2 * f, 0.026, 0.025, dz);
      }
    } else if (!m.bare) {
      for (let i = 1; i < cols; i++) bar(cx - w / 2 + i * w / cols, y0, 0.03, h, 0.04);
      for (let j = 1; j < rows; j++) bar(cx, y0 + j * h / rows - (j * 2 === rows ? 0.03 : 0.015), w, j * 2 === rows ? 0.06 : 0.03, j * 2 === rows ? 0.07 : 0.04);
    }
  }
  if (!o.trim) return;
  m.m(o.trim, o.trimTint);
  if (o.sill !== false) m.mould(SEC.sill(1.1), cx - w / 2 - 0.12, cx + w / 2 + 0.12, y0 - 0.15, 0);
  const sw = o.sw || 0.14;
  if (o.surround !== false) { for (const s of [-1, 1]) m.on(cx + s * (w / 2 + sw / 2), y0, sw, h, 0.05); m.on(cx, y1, w + sw * 2, sw, 0.05); }
  const top = y1 + (o.surround !== false ? sw : 0), hw = w / 2 + sw + 0.08;
  if (o.head === 'ped') { m.mould(SEC.cap(1.3), cx - hw, cx + hw, top, 0); m.ext([[cx - hw, top + 0.22], [cx + hw, top + 0.22], [cx, top + 0.22 + hw * 0.45]], 0.14, 0, { back: false }); for (const s of [-1, 1]) m.beam([cx + s * (hw + 0.05), top + 0.24, 0.1], [cx, top + 0.27 + hw * 0.45, 0.1], 0.08, 0.24); }
  else if (o.head === 'hood') { m.mould(SEC.ogee(0.9), cx - hw, cx + hw, top + 0.08, 0); m.on(cx, top, w + sw * 2, 0.1, 0.06); if (m.hi) for (const s of [-1, 1]) corbel(m, cx + s * (w / 2 + sw + 0.06), top - 0.3, 0.1, 0.38, 0.2); }
  else if (o.head === 'key') { m.ext([[cx - hw, top - sw], [cx + hw, top - sw], [cx + hw + 0.1, top + 0.22], [cx - hw - 0.1, top + 0.22]], 0.06, 0, { back: false }); m.ext([[cx - 0.1, top - sw - 0.04], [cx + 0.1, top - sw - 0.04], [cx + 0.15, top + 0.3], [cx - 0.15, top + 0.3]], 0.12, 0, { back: false }); }
  else if (o.head === 'arch') { archRing(m, cx, y1, w / 2, 0.18, 0.08); }
}
// A scrolled bracket under a ledge.
export function corbel(m, x, y, w, h, d, hero = false) {
  if (put(m, 'corbel', x, y, 0, 0, {}, { s: [w / 0.2, h / 0.5, d / 0.4], hero, light: hero ? undefined : true })) return;
  m.at(x + w / 2, y, 0, -H, () => m.ext([[0, 0], [d * 0.25, 0], [d * 0.35, h * 0.3], [d * 0.6, h * 0.6], [d, h * 0.75], [d, h], [0, h]], w, 0));
}
// Voussoirs round a semicircular head.
export function archRing(m, cx, cy, r, t, d, o = {}) {
  const n = o.n || (m.lo ? 7 : 11), gap = m.lo ? 0 : 0.012;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * PI + gap, a1 = (i + 1) / n * PI - gap, key = i === (n >> 1), R = r + t * (key ? 1.3 : 1);
    m.ext([[cx + Math.cos(a0) * r, cy + Math.sin(a0) * r], [cx + Math.cos(a0) * R, cy + Math.sin(a0) * R], [cx + Math.cos(a1) * R, cy + Math.sin(a1) * R], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r]], d * (key ? 1.5 : 1), o.z || 0, { back: false });
  }
}
// The spandrels filling a rectangle above an arched opening.
export function spandrel(m, cx, spring, w, top, depth = 0.2, o = {}) {
  const r = w / 2, n = m.n(12, 6), pts = archPts(cx, spring, w, spring, o.kind || 0, n).slice(2);
  const out = [[cx - r, spring], ...pts.slice().reverse(), [cx + r, top], [cx - r, top]];
  m.ext(out, depth, (o.z || 0) - depth, { back: false });
}

// A panelled door in its opening.
export function door(m, cx, y0, w, h, o = {}) {
  const z = -(o.depth ?? 0.15), leaves = o.double ? 2 : 1, lw = w / leaves;
  for (let i = 0; i < leaves; i++) {
    const x = cx - w / 2 + lw * (i + 0.5);
    if (!o.glass && has(m, 'leaf')) {
      const big = lw > 1.25 && h > 2.9, [pw, ph] = big ? [1.5, 3.4] : [1.0, 2.4], flip = i || o.left ? -1 : 1;
      put(m, big ? 'gate' : 'leaf', x, y0, z + 0.01, 0, { main: [o.mat || 'paint', o.tint], brass: o.brass || 'brass', dark: 'dark' }, { s: [flip * (lw - 0.01) / pw, h / ph, o.deep || 1], hero: o.hero, dark: o.dark ?? 0.5 });
      continue;
    }
    m.m(o.mat || 'paint', o.tint); m.box(x, y0, z - 0.03, lw - 0.01, h, 0.06, { skip: 'k' });
    const rows = o.glass ? [[0.08, 0.36]] : [[0.08, 0.4], [0.48, 0.92]], cols = lw > 0.8 ? 2 : 1;
    for (const [a, b] of rows) for (let c = 0; c < cols; c++) { const pw = (lw - 0.12) / cols; m.box(x - lw / 2 + 0.06 + pw * (c + 0.5), y0 + a * h, z + 0.005, pw - 0.1, (b - a) * h, 0.03, { skip: 'k', bev: 0.012 }); }
    if (o.glass) { m.use(o.glass[0]); m.card(x, y0 + h * 0.68, z + 0.005, lw - 0.26, h * 0.46, o.glass[1]); }
    m.use('brass'); const hx = leaves === 2 ? cx + (i ? 0.1 : -0.1) : x + lw / 2 - 0.1;
    m.ball(hx, y0 + 1.0, z + 0.06, 0.035, { rows: 3 }); m.box(hx, y0 + 0.9, z, 0.06, 0.2, 0.02, { bev: 0 });
    if (m.hi && !o.glass) m.box(x, y0 + h * 0.43, z, 0.28, 0.06, 0.02, { bev: 0 });
  }
}

// Classical column standing at (x, y, z).
export function column(m, x, y, z, r, h, o = {}) {
  if (o.ionic && put(m, 'column', x, y, z, 0, {}, { s: [r / 0.24, h / 3.33, r / 0.24], hero: o.hero })) return;
  const n = o.n || 16;
  m.box(x, y, z, r * 2.7, r * 0.6, r * 2.7);
  m.lathe(x, y, z, [[r * 1.3, r * 0.6], [r * 1.32, r * 0.8], [r * 1.12, r * 1.0], [r * 1.15, r * 1.15], [r, r * 1.35], [r * 0.98, h * 0.4], [r * 0.86, h - r * 1.6], [r * 0.98, h - r * 1.5], [r * 0.9, h - r * 1.4], [r * 1.05, h - r * 0.9], [r * 1.35, h - r * 0.5]], { n });
  m.box(x, y + h - r * 0.5, z, r * 2.8, r * 0.5, r * 2.8);
  if (o.ionic && m.hi) for (const s of [-1, 1]) m.cyl(x + s * r * 1.15, y + h - r * 0.85, z, r * 0.38, r * 2.2, { axis: 'z', n: 10 });
}
// Flat pilaster on the wall.
export function pilaster(m, x, y, w, h, d = 0.12) {
  m.on(x, y, w * 1.25, 0.35, d + 0.05); m.on(x, y + 0.35, w, h - 0.7, d); m.on(x, y + h - 0.35, w * 1.1, 0.12, d + 0.03); m.on(x, y + h - 0.23, w * 1.3, 0.23, d + 0.08);
  if (m.hi) for (let i = -1; i <= 1; i++) m.on(x + i * w * 0.26, y + 0.6, w * 0.08, h - 1.2, 0.015, { z: d, bev: 0 });
}
// Stone balustrade from x0 to x1.
export function balustrade(m, x0, x1, y, z = 0, h = 0.9, o = {}) {
  const L = x1 - x0, c = (x0 + x1) / 2;
  m.box(c, y, z, L, 0.14, 0.3); m.box(c, y + h - 0.14, z, L + 0.06, 0.14, 0.34);
  const n = Math.max(1, Math.round(L / (m.lo ? 0.45 : 0.28))), b = h - 0.28;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * L / n;
    if (m.lo) m.box(x, y + 0.14, z, 0.12, b, 0.12, { bev: 0, skip: 'tb' });
    else if (put(m, 'baluster', x, y + 0.14, z, 0, {}, { s: [1, b / 0.64, 1], light: true })) continue;
    else m.lathe(x, y + 0.14, z, [[0.08, 0], [0.08, b * 0.08], [0.05, b * 0.14], [0.1, b * 0.35], [0.08, b * 0.55], [0.04, b * 0.8], [0.07, b * 0.9], [0.07, b]], { fixed: 8 });
  }
  for (const x of o.posts || [x0, x1]) { m.box(x, y, z, 0.36, h + 0.04, 0.36); m.box(x, y + h + 0.04, z, 0.44, 0.08, 0.44); }
}
export function urn(m, x, y, z, s = 1, hero = false) {
  if (put(m, 'urn', x, y, z, 0, {}, { s, hero, light: hero ? undefined : true })) return;
  m.box(x, y, z, 0.3 * s, 0.1 * s, 0.3 * s);
  m.lathe(x, y + 0.1 * s, z, sc([[0.12, 0], [0.06, 0.08], [0.07, 0.14], [0.2, 0.28], [0.22, 0.42], [0.16, 0.52], [0.2, 0.56], [0.2, 0.6], [0.12, 0.62], [0.05, 0.72], [0.06, 0.78], [0, 0.84]], s), { n: 14 });
}
export function quoins(m, x, y0, y1, side = 1, o = {}) {
  const c = o.c || 0.4; let i = 0;
  for (let y = y0; y < y1 - 0.1; y += c, i++) { const w = i % 2 ? 0.4 : 0.65; m.on(x - side * w / 2, y + 0.02, w, Math.min(c, y1 - y) - 0.04, 0.05, { bev: m.hi ? 0.015 : 0 }); }
}
export function dentils(m, x0, x1, y, s = 0.1) { if (m.lo) return; for (let x = x0 + s; x < x1 - s * 0.5; x += s * 2) m.on(x, y, s, s * 1.3, s, { bev: 0 }); }
// Rusticated courses across a span, skipping openings.
// o.len breaks each course into blocks of about that length, each a little its own.
export function rusticate(m, x0, x1, y0, y1, holes = [], c = 0.45, o = {}) {
  if (m.bare) return;
  const col = m.col, gap = o.gap ?? 0.025, bev = m.hi ? o.bev ?? 0.02 : 0;
  let row = 0;
  for (let y = y0; y < y1 - 0.05; y += c, row++) {
    let a = x0; const b1 = Math.min(y1, y + c);
    const cut = holes.filter(h => h[2] < b1 && h[3] > y).sort((p, q) => p[0] - q[0]);
    const one = (p, q) => m.on((p + q) / 2, y + gap, q - p, b1 - y - gap * 2, o.d ?? 0.04, { bev });
    const run = (p, q) => {
      if (q - p <= 0.05) return;
      if (!o.len || m.lo) { one(p, q); return; }
      const n = Math.max(1, Math.round((q - p) / o.len)), L = (q - p) / n, off = row % 2 && n > 1 ? 0.5 : 0;
      for (let i = off ? -1 : 0; i < n; i++) {
        const s = Math.max(p, p + (i + off) * L), e = Math.min(q, p + (i + 1 + off) * L); if (e - s < 0.05) continue;
        const k = 0.9 + 0.16 * (Math.abs(Math.sin(s * 12.9898 + y * 78.233) * 43758.5453) % 1);
        m.col = [col[0] * k, col[1] * k, col[2] * k]; one(s + (s > p ? 0.006 : 0), e - (e < q ? 0.006 : 0));
      }
      m.col = col;
    };
    for (const [cx, w] of cut) { run(a, cx - w / 2); a = cx + w / 2; }
    run(a, x1);
  }
}
// Steps descending toward +z from a landing whose front edge is at z and top at y.
export function steps(m, cx, y, z, w, n, tread = 0.32, o = {}) {
  const rise = (y - (o.floor || 0)) / n;
  if (has(m, 'tread')) {
    for (let i = 0; i < n; i++) {
      const top = y - i * rise, W = w + (o.flare || 0) * i, z0 = z + i * tread, under = top - rise - (o.floor || 0);
      if (under > 0.005) m.box(cx, o.floor || 0, z0 + tread / 2, W, under + 0.002, tread, { skip: 'bkt', bev: 0 });
      put(m, 'tread', cx, top - rise, z0, 0, {}, { s: [W, rise / 0.18, tread / 0.3], hero: true, uvk: [W, 1], off: [i * 0.37, i * 0.21] });
    }
    return z + n * tread;
  }
  for (let i = 0; i < n; i++) { const top = y - i * rise; m.box(cx, o.floor || 0, z + (i + 0.5) * tread, w + (o.flare || 0) * i, top - (o.floor || 0), tread + 0.02, { skip: 'bk' }); }
  return z + n * tread;
}
// Wrought-iron railing along a line of points [[x, y, z], ...].
export function railing(m, pts, h = 1, o = {}) {
  const gap = o.gap || (m.lo ? 0.3 : 0.14);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / gap));
    const up = (p, k) => [p[0], p[1] + k, p[2]];
    m.beam(up(a, h), up(b, h), 0.05, 0.05, { bev: 0 }); m.beam(up(a, 0.12), up(b, 0.12), 0.03, 0.03, { bev: 0 });
    if (o.mid !== false) m.beam(up(a, h - 0.15), up(b, h - 0.15), 0.025, 0.025, { bev: 0 });
    for (let j = 0; j <= n; j++) {
      if (j === n && i < pts.length - 2) continue;
      const t = j / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, post = j === 0 || j === n;
      if (post && o.knob && put(m, 'newel', x, y, z, 0, {}, { s: [1, h / 1.0, 1] })) continue;
      m.box(x, y, z, post ? 0.06 : 0.022, h + (o.spear ? 0.08 : 0), post ? 0.06 : 0.022, { bev: 0, skip: 'b' });
      if (o.spear && m.hi && put(m, 'finial', x, y + h + 0.05, z, 0.78, {}, { s: 0.85 })) continue;
      if (o.spear && m.hi) m.cyl(x, y + h + 0.08, z, 0.03, 0.1, { top: 0, fixed: 4, facet: true });
      if (post && o.knob) m.ball(x, y + h + 0.06, z, 0.05, { rows: 3 });
    }
  }
}
// A lantern on a post or bracket. Returns the light position in world space.
export function lantern(m, x, y, z, s = 1, o = {}) {
  if (put(m, 'lantern', x, y, z, 0, { iron: o.mat || 'iron', glow: lit(o.color || 0xffc070, (o.k ?? 2.5) * 0.9, o.glow) }, { s, hero: o.hero })) { m.use(o.mat || 'iron'); return m.world(x, y + 0.35 * s, z); }
  m.use(o.mat || 'iron');
  m.lathe(x, y, z, sc([[0.03, 0], [0.08, 0.06], [0.14, 0.12], [0.14, 0.15]], s), { fixed: 6, facet: true });
  m.lathe(x, y, z, sc([[0.24, 0.55], [0.22, 0.6], [0.1, 0.72], [0.04, 0.78], [0.05, 0.84], [0, 0.95]], s), { fixed: 6, facet: true });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.rod([x + Math.sin(a) * 0.14 * s, y + 0.14 * s, z + Math.cos(a) * 0.14 * s], [x + Math.sin(a) * 0.2 * s, y + 0.56 * s, z + Math.cos(a) * 0.2 * s], 0.012 * s, { fixed: 4 }); }
  m.glow(o.color || 0xffc070, o.k ?? 2.5, o.glow || 'glow'); m.cyl(x, y + 0.15 * s, z, 0.13 * s, 0.4 * s, { top: 0.19 * s, fixed: 6, open: true });
  m.use(o.mat || 'iron');
  return m.world(x, y + 0.35 * s, z);
}
// A downpipe with brackets and a hopper.
export function downpipe(m, x, y0, y1, o = {}) {
  const r = o.r || 0.05, z = 0.1;
  m.cyl(x, y0 + 0.2, z, r, y1 - y0 - 0.2, { open: true, n: 8 });
  m.tube([[x, y0 + 0.25, z], [x, y0 + 0.1, z + 0.05], [x, y0 + 0.05, z + 0.2]], r, { cuts: 4, n: 8 });
  m.cyl(x, y1 - 0.3, z, r * 1.1, 0.3, { top: r * 2.4, fixed: 4, facet: true, a0: PI / 4 });
  if (m.hi) for (let y = y0 + 1; y < y1 - 0.5; y += 1.8) { m.cyl(x, y, z, r * 1.25, 0.05, { fixed: 8 }); m.on(x, y, 0.2, 0.05, z, { bev: 0 }); }
}
// Striped awning.
export function awning(m, cx, y, w, d = 1.2, drop = 0.7, a = 0x6a1c18, b = 0xb8ac90, mat = 'cloth') {
  const n = Math.max(2, Math.round(w / 0.3));
  for (let i = 0; i < n; i++) {
    const x0 = cx - w / 2 + i * w / n, x1 = x0 + w / n; m.m(mat, i % 2 ? b : a);
    m.quad([x0, y - drop, d], [x1, y - drop, d], [x1, y, 0], [x0, y, 0]);
    m.quad([x0, y - drop - 0.22, d], [x1, y - drop - 0.22, d], [x1, y - drop, d], [x0, y - drop, d]);
  }
  m.m(mat, a); m.tri([cx - w / 2, y, 0], [cx - w / 2, y - drop, 0], [cx - w / 2, y - drop, d]); m.tri([cx + w / 2, y, 0], [cx + w / 2, y - drop, d], [cx + w / 2, y - drop, 0]);
  m.use('iron'); m.rod([cx - w / 2, y - drop, d], [cx + w / 2, y - drop, d], 0.015);
}
// A toothed wheel in XY.
export function gear(m, x, y, z, r, t = 0.1, o = {}) {
  const teeth = o.teeth || Math.max(10, Math.round(r * 24)), holes = [];
  const sp = o.spokes ?? 5;
  if (sp && r > 0.2) for (let i = 0; i < sp; i++) { const a0 = i / sp * TAU + 0.18, a1 = (i + 1) / sp * TAU - 0.18, p = []; for (let j = 0; j <= 5; j++) { const a = a0 + (a1 - a0) * j / 5; p.push([Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72]); } for (let j = 3; j >= 0; j--) { const a = a0 + 0.15 + (a1 - a0 - 0.3) * j / 3; p.push([Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28]); } holes.push(p); }
  m.at(x, y, z, 0, () => { m.ext(gearPts(r, m.lo ? Math.ceil(teeth * 0.7) : teeth, r * 0.1), t, -t / 2, { holes, crease: 0.3 }); m.cyl(0, 0, 0, r * 0.16, t * 1.8, { axis: 'z', n: 12 }); }, o.rx || 0, o.rz || 0);
}
// A heap of broken masonry.
export function rubble(m, r, x, y, z, R, n, s = 0.3) {
  for (let i = 0; i < (m.lo ? n / 2 : n); i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, k = s * (0.4 + r()); m.cbox(x + Math.cos(a) * d, y + k * 0.3 + (1 - d / R) * s * 0.8, z + Math.sin(a) * d, k * 1.4, k * 0.7, k, { yaw: r() * 6, rx: r() - 0.5, rz: r() - 0.5, bev: 0 }); }
}
// An I-section girder along x.
export function girder(m, x, y, z, L, h = 0.4, w = 0.25) { m.box(x, y, z, L, 0.03, w, { bev: 0 }); m.box(x, y + h - 0.03, z, L, 0.03, w, { bev: 0 }); m.box(x, y, z, L, h, 0.03, { bev: 0, skip: 'tb' }); }
export { rect, archPts, circle };
