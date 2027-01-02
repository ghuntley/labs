// Joinery and architecture: mouldings, walls with openings, doors, windows, lamps and fittings.
// Everything here draws in the builder's current frame, where a wall lies in z = 0 and faces +Z.
import { arc, circle, rrect, rect, archway, chamfer } from './geo.js';
import { ART } from './art.js';
import { N, S, E, W } from './set.js';

const Q = Math.PI / 2;
// ---------------------------------------------------------------- profiles [out, up]
const sc = (P, a, b = a) => P.map(p => [p[0] * a, p[1] * b]);
export const PR = {
  skirt: (h = 0.18, d = 0.022) => sc([[1, 0], [1, 0.72], [0.8, 0.78], [0.8, 0.86], [0.55, 0.9], [0.45, 0.97], [0, 1]], d, h),
  crown: (h = 0.2, d = 0.16) => sc([[0, 0], [0.12, 0], [0.12, 0.1], [0.2, 0.14], [0.24, 0.3], [0.36, 0.48], [0.55, 0.62], [0.75, 0.7], [0.8, 0.8], [1, 0.82], [1, 1], [0, 1]], d, h).map(p => [p[0], p[1] - h]),
  cove: (h = 0.25, d = 0.25) => [[0, -h], [0.02, -h], ...arc(d, 0, d - 0.02, Math.PI, Q, 6, h - 0.02).slice(1), [d, 0]],
  rail: (h = 0.06, d = 0.035) => sc([[0, 0], [0.5, 0.05], [0.7, 0.3], [1, 0.45], [1, 0.7], [0.8, 0.9], [0.6, 1], [0, 1]], d, h),
  cap: (h = 0.05, d = 0.05) => sc([[0, 0], [0.6, 0.2], [1, 0.5], [1, 0.85], [0.9, 1], [0, 1]], d, h),
  // casings run outward from the opening
  casing: (w = 0.1, d = 0.03) => sc([[0, 0], [0.5, 0], [0.6, 0.1], [0.55, 0.2], [0.65, 0.7], [1, 0.82], [1, 0.95], [0.8, 1], [0, 1]], d, w),
  gilt: (w = 0.06, d = 0.04) => sc([[0, 0], [0.4, 0], [0.5, 0.15], [0.9, 0.4], [1, 0.6], [0.85, 0.8], [0.5, 1], [0, 1]], d, w),
  plain: (w = 0.08, d = 0.02) => [[0, 0], [d, 0], [d, w * 0.92], [d * 0.8, w], [0, w]],
  bead: (w = 0.03, d = 0.015) => [[0, 0], ...arc(0, w / 2, d, -Q, Q, 4, w / 2).slice(1)],
  step: (h = 0.3, d = 0.2) => sc([[0, 0], [0.3, 0], [0.3, 0.33], [0.65, 0.33], [0.65, 0.66], [1, 0.66], [1, 1], [0, 1]], d, h).map(p => [p[0], p[1] - h]),
  deco: (w = 0.15, d = 0.05) => sc([[0, 0], [0.4, 0], [0.4, 0.3], [0.7, 0.3], [0.7, 0.6], [1, 0.6], [1, 1], [0, 1]], d, w),
};

// ---------------------------------------------------------------- walls
// Rectangles [x0, x1, y0, y1] of a wall left after cutting holes [{ x, w, y, h }].
export function cut(x0, x1, y0, y1, holes = []) {
  const H = holes.filter(o => o.y < y1 && o.y + o.h > y0 && o.x + o.w / 2 > x0 && o.x - o.w / 2 < x1).sort((a, b) => a.x - b.x), out = [];
  let at = x0;
  for (const o of H) {
    const a = Math.max(at, o.x - o.w / 2), b = Math.min(x1, o.x + o.w / 2);
    if (b <= a) continue;
    if (a > at + 1e-3) out.push([at, a, y0, y1]);
    if (o.y > y0 + 1e-3) out.push([a, b, y0, o.y]);
    if (o.y + o.h < y1 - 1e-3) out.push([a, b, o.y + o.h, y1]);
    at = b;
  }
  if (x1 > at + 1e-3) out.push([at, x1, y0, y1]);
  return out;
}
// Runs [a, b] along a wall that are free at height y.
export function runs(x0, x1, y, holes = [], pad = 0) {
  const out = []; let at = x0;
  for (const o of holes.filter(o => o.y - 0.01 <= y && o.y + o.h >= y).sort((a, b) => a.x - b.x)) {
    const a = o.x - o.w / 2 - (o.pad ?? pad), b = o.x + o.w / 2 + (o.pad ?? pad);
    if (a > at + 0.02) out.push([at, Math.min(a, x1)]); at = Math.max(at, b);
  }
  if (x1 > at + 0.02) out.push([at, x1]);
  return out;
}

// A room. (x0, z0, x1, z1) bound the inside faces.
// o: h, y, wall, floor, ceil, dado: { h, mat, panels, rail }, skirt, crown, trim, picture (rail height),
//    gaps: { n: [{ at, w, h, y, pass }], ... } where `at` is the world coordinate along that wall,
//    skip: 'nsew' sides left open, th.
export function room(s, x0, z0, x1, z1, o = {}) {
  const k = s.k, h = o.h ?? 3.2, y = o.y ?? 0, th = o.th ?? 0.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const R = { x0, z0, x1, z1, h, y, cx, cz, o, sides: {} };
  const def = { n: [cx, z0, S, x1 - x0, 1, cx], s: [cx, z1, N, x1 - x0, -1, cx], w: [x0, cz, E, z1 - z0, -1, cz], e: [x1, cz, W, z1 - z0, 1, cz] };
  for (const side in def) {
    const [x, z, yaw, len, sg, mid] = def[side], nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const holes = (o.gaps?.[side] || []).map(g => ({ y: 0, h: 2.2, w: 1.1, ...g, x: (g.at - mid) * sg }));
    const W_ = R.sides[side] = {
      side, x, z, yaw, len, nx, nz, holes, h, room: R, open: (o.skip || '').includes(side),
      // world point for a place on this wall: `a` is the world coordinate along it
      p: (a, yy = 0, d = 0) => { const l = (a - mid) * sg; return [x + nz * l + nx * d, y + yy, z - nx * l + nz * d]; },
      l: a => (a - mid) * sg,
      // draw in the wall's frame; fn(b, wall). With `a`, the origin moves to that place.
      on: (a, fn, min = 0) => { s.g((b, c) => { b.push(x, y, z, yaw); if (a !== null) b.push((a - mid) * sg, 0, 0); fn(b, W_, c); if (a !== null) b.pop(); b.pop(); }, min); return W_; },
      prop: (id, a, yy, d = 0, q = {}) => { const p = W_.p(a, yy, d); return s.prop(id, p[0], p[2], yaw + (q.turn || 0), { y: p[1], ...q }); },
      decal: (kind, a, yy, size = 1, q = {}) => { const p = W_.p(a, yy, q.d ?? 0.004); return k.decal(kind, p[0], p[1], p[2], size, { n: [nx, 0, nz], ...q }); },
      light: (a, yy, d, i, col, range, q) => { const p = W_.p(a, yy, d); return s.light(p[0], p[1], p[2], i, col, range, q); },
      // light from outside through a place on the wall; `slant` leans it sideways, `drop` downward
      beam: (a, yy, size, gobo, i, col, q = {}) => { const sl = q.slant || 0, dr = q.drop ?? 0.6; const { slant, drop, ...rest } = q; return s.through(W_.p(a, yy, 0), [nx + nz * sl, -dr, nz - nx * sl], size, gobo, i, col, rest); },
    };
    if (W_.open) continue;
    if (o.solid !== false) {
      const ax = x - nz * len / 2 - nx * th / 2, az = z + nx * len / 2 - nz * th / 2;
      s.barrier(ax, az, ax + nz * len, az - nx * len, h, holes.filter(g => g.pass).map(g => [g.x + len / 2, g.w, g.h, g.y]), y, th);
    }
    W_.on(null, b => drawWall(b, W_, { ...o, ...(o[side] || {}) }));
  }
  k.ceil = h;
  if (o.floor !== null) { s.slab(x0 - th, z0 - th, x1 + th, z1 + th, y); s.g(b => { b.use(o.floor || 'floorboards'); floorFace(b, x0, z0, x1, z1, y, o.floorTile); }); }
  if (o.ceil !== null) { s.lid(x0 - th, z0 - th, x1 + th, z1 + th, y + h); s.g(b => { b.use(o.ceil || 'plaster'); b.flat(cx, y + h, cz, x1 - x0, z1 - z0, { down: true, k: o.ceilK ?? 1 }); }); }
  k.grow(x0, y, z0, x1, y + h, z1);
  return Object.assign(R, R.sides);
}
export function floorFace(b, x0, z0, x1, z1, y = 0, tile) {
  const uv = tile ? [x0 / tile, -z1 / tile, x1 / tile, -z0 / tile] : undefined;
  b.flat((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, z1 - z0, { uv, lim: 0.05 });
}
// One wall face with a gentle darkening toward floor and ceiling.
export function wallFace(b, a, c, y0, y1, H, o = {}) {
  const z = o.z || 0, t = o.tile, u0 = o.u0 || 0;
  const tu = Array.isArray(t) ? t[0] : t, tv = Array.isArray(t) ? t[1] : t, v0 = o.v0 || 0;
  const U = (x, y) => (t ? [(x + u0) / tu, (y - v0) / tv] : [x + u0, y]);
  const sh = o.shade ?? 0.25;
  const K = y => 1 - sh * Math.max(0, 1 - y / 0.7) - sh * 0.8 * Math.max(0, 1 - (H - y) / 0.6);
  const ys = [y0]; if (b.level && sh) for (const m of [0.7, H - 0.6]) if (m > y0 + 0.05 && m < y1 - 0.05) ys.push(m); ys.push(y1);
  for (let i = 0; i < ys.length - 1; i++) {
    const p = ys[i], q = ys[i + 1], A = U(a, p), B = U(c, q);
    b.face((a + c) / 2, (p + q) / 2, z, c - a, q - p, { uv: [A[0], A[1], B[0], B[1]], kb: K(p), k: K(q), lim: 0.05 });
  }
}
function drawWall(b, w, o) {
  const L = w.len / 2, H = w.h, holes = w.holes, trim = o.trim || 'woodDark', d = o.dado, u0 = w.x * 1.3 + w.z * 0.7;
  const skin = holes.filter(g => !g.blind);
  const top = d ? d.h : 0;
  if (o.wall !== null) {
    if (typeof o.wall === 'function') o.wall(b); else b.use(o.wall || 'plaster');
    for (const [a, c, p, q] of cut(-L, L, top, H, skin)) wallFace(b, a, c, p, q, H, { tile: o.tile, u0, shade: o.shade });
  }
  if (d) {
    if (typeof d.mat === 'function') d.mat(b); else b.use(d.mat || 'paneling');
    for (const [a, c, p, q] of cut(-L, L, 0, top, skin)) wallFace(b, a, c, p, q, H, { tile: d.tile, v0: d.v0, u0, shade: o.shade ?? 0.3 });
    if (d.panels && b.level) { b.use(d.frame || trim); for (const [a, c] of runs(-L, L, top * 0.5, holes, 0.1)) panels(b, a, c, d.y0 ?? 0.2, top - 0.04, d.panels); }
    if (d.boards && b.level) { b.use(d.frame || d.mat); for (const [a, c] of runs(-L, L, top * 0.5, holes, 0.1)) for (let x = a + d.boards / 2; x < c; x += d.boards) b.box(x, 0, 0.008, 0.03, top, 0.016, { bev: 0, skip: 'btd' }); }
    if (d.rail !== false) { b.use(d.railMat || trim); for (const [a, c] of runs(-L, L, top, holes, 0.1)) b.mould(d.prof || PR.rail(d.rh || 0.06, d.rd || 0.035), a, c, top - 0.03); }
  }
  b.use(trim);
  if (o.skirt !== false) for (const [a, c] of runs(-L, L, 0.05, holes, 0.1)) b.mould(PR.skirt(o.skirtH || 0.18, o.skirtD || 0.022), a, c, 0);
  if (o.picture) for (const [a, c] of runs(-L, L, o.picture, holes, 0.1)) b.mould(PR.rail(0.04, 0.025), a, c, o.picture);
  if (o.crown !== false) { b.use(o.crownMat || (typeof o.ceil === 'string' || Array.isArray(o.ceil) ? o.ceil : 'plaster')); b.mould(o.crownProf || PR.crown(o.crownH || 0.18, o.crownD || 0.14), -L, L, H, 0, { m0: 1, m1: 1 }); }
  // reveals of openings
  for (const g of skin) {
    if (g.bare) continue;
    const dep = g.depth ?? o.th ?? 0.2; b.use(g.reveal || (g.pass ? trim : o.revealMat || (typeof o.wall === 'function' ? 'plaster' : o.wall) || 'plaster'));
    reveal(b, g.x, g.y, g.w, g.h, dep, g.y > 0.01);
    if (g.casing !== false && g.pass) { b.use(g.casing || trim); b.frame(PR.casing(g.cw || 0.11, 0.03), g.x, g.y + g.h / 2, 0, g.w, g.h, { open: true }); for (const sg of [-1, 1]) b.box(g.x + sg * (g.w / 2 + (g.cw || 0.11) / 2), 0, 0.02, (g.cw || 0.11) + 0.01, 0.24, 0.045, { skip: 'bd' }); }
  }
}
export function reveal(b, x, y, w, h, d, sill = true) {
  b.at(x - w / 2, y, -d / 2, Q, () => b.face(0, h / 2, 0, d, h, { k: 0.8 }));
  b.at(x + w / 2, y, -d / 2, -Q, () => b.face(0, h / 2, 0, d, h, { k: 0.8 }));
  b.flat(x, y + h, -d / 2, w, d, { down: true, k: 0.7 });
  if (sill) b.flat(x, y, -d / 2, w, d);
}
// Raised or sunk panels across a run.
export function panels(b, a, c, y0, y1, pitch = 0.7, o = {}) {
  const n = Math.max(1, Math.round((c - a) / pitch)), w = (c - a) / n, st = o.stile || 0.07, rows = o.rows || 1, h = (y1 - y0) / rows;
  if (w < 0.25) return;
  for (let i = 0; i <= n; i++) b.box(Math.min(c - st / 2, Math.max(a + st / 2, a + i * w)), y0, 0.012, st, y1 - y0, 0.024, { skip: 'btd', grain: true, bev: b.level > 1 ? 0.004 : 0 });
  for (let j = 0; j <= rows; j++) b.box((a + c) / 2, Math.min(y1 - st, Math.max(y0, y0 + j * h - st / 2)), 0.011, c - a, st, 0.022, { skip: 'blr', grain: true, bev: b.level > 1 ? 0.004 : 0 });
  if (b.level > 1 && o.inner !== false) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) b.box(a + (i + 0.5) * w, y0 + j * h + st + 0.03, 0.008, w - st * 2 - 0.06, h - st * 2 - 0.06, 0.016, { bev: 0.012, skip: 'b' });
}

// ---------------------------------------------------------------- doors
// A panelled leaf standing on y = 0, centred on x, its faces at z = ±t/2.
export function leaf(b, w = 0.95, h = 2.15, o = {}) {
  const t = o.t || 0.045, st = 0.12, mat = o.mat || 'woodDark', rows = o.rows || [[0.22, 0.95], [1.12, h - 0.14]];
  b.use(mat);
  b.box(0, 0, 0, w, h, t * 0.5, { bev: 0 });
  for (const sg of [1, -1]) {
    if (sg < 0 && o.one) continue;
    b.at(0, 0, 0, sg > 0 ? 0 : Math.PI, () => {
      const z = t * 0.25 + t * 0.125;
      for (const q of [-1, 1]) b.box(q * (w / 2 - st / 2), 0, z, st, h, t * 0.25, { skip: 'b', grain: true });
      let y = 0;
      for (const [p, q] of [...rows, [h, h]]) {
        b.box(0, y, z, w - st * 2, p - y, t * 0.25, { skip: 'blr', grain: true }); y = q;
        if (q > p) {
          const cols = o.cols || (w > 0.7 ? 2 : 1), cw = (w - st * 2 - (cols - 1) * 0.09) / cols;
          for (let i = 0; i < cols; i++) {
            const x = -w / 2 + st + cw / 2 + i * (cw + 0.09);
            if (i) b.box(x - cw / 2 - 0.045, p, z, 0.09, q - p, t * 0.25, { skip: 'btd' });
            if (b.level) b.box(x, p + 0.04, t * 0.25 + 0.006, cw - 0.08, q - p - 0.08, 0.012, { bev: 0.01, skip: 'b' });
          }
        }
      }
      b.with(o.metal || 'brass', () => { const hx = sg * (o.hand || 1) * (w / 2 - 0.07); b.box(hx, 0.9, t / 2 + 0.004, 0.05, 0.2, 0.008); b.turn(hx, 1.02, t / 2, [[0.012, 0], [0.012, 0.03], [0.03, 0.045], [0.028, 0.065], [0, 0.072]], { seg: 10 }); });
    });
  }
}
// A closed door on a wall, with casing and perhaps a lit transom above.
export function door(b, o = {}) {
  const w = o.w || 0.95, h = o.h || 2.15, mat = o.mat || 'woodDark', trim = o.trim || mat, tr = o.transom || 0;
  b.at(0, 0, 0.03, 0, () => leaf(b, w, h, { ...o, one: true, mat }));
  b.use(trim);
  const H = h + (tr ? tr + 0.06 : 0);
  b.frame(PR.casing(o.cw || 0.12, 0.07), 0, H / 2, 0, w, H, { open: true });
  for (const sg of [-1, 1]) b.box(sg * (w / 2 + 0.06), 0, 0.04, 0.13, 0.25, 0.085, { skip: 'bd' });
  if (o.head !== false) { b.box(0, H + 0.12, 0.04, w + 0.3, 0.1, 0.08, { skip: 'b' }); b.mould(PR.cap(0.06, 0.12), -w / 2 - 0.18, w / 2 + 0.18, H + 0.22); }
  if (tr) {
    b.box(0, h, 0.03, w, 0.06, 0.06);
    b.with(['glassFrosted', { emit: o.glow || 0xffc880, emitK: o.k ?? 0.5, color: 0x8a8068 }], () => b.face(0, h + 0.06 + tr / 2, 0.02, w, tr));
    if (o.bars !== false) for (let i = 1; i < (o.bars || 3); i++) b.box(-w / 2 + w * i / (o.bars || 3), h + 0.06, 0.03, 0.025, tr, 0.03, { bev: 0 });
  }
  if (o.num) b.card(o.num, 0, 1.68, 0.03 + 0.03, o.numW || 0.2, o.numH || 0.09);
}

// ---------------------------------------------------------------- windows
// A sash window filling an opening whose sill is at y. The glass sits `d` behind the wall face.
export function windowIn(b, w, h, y, o = {}) {
  const d = o.d ?? 0.14, mat = o.mat || 'woodPainted', f = 0.06, cols = o.cols || 2, rows = o.rows || 2;
  b.use(mat);
  b.frame(PR.casing(o.cw || 0.1, 0.025), 0, y + h / 2, 0, w, h, { open: true });
  b.box(0, y - 0.035, 0.03 - d / 2, w + 0.28, 0.04, d + 0.1); b.box(0, y - 0.16, 0.012, w + 0.16, 0.13, 0.024, { skip: 'b' });
  const z = -d;
  for (const sg of [-1, 1]) b.box(sg * (w / 2 - f / 2), y, z, f, h, 0.07, { bev: 0.005 });
  b.box(0, y, z, w, f, 0.07); b.box(0, y + h - f, z, w, f, 0.07); b.box(0, y + h / 2 - 0.025, z, w, 0.05, 0.08);
  for (let i = 1; i < cols; i++) b.box(-w / 2 + w * i / cols, y, z, 0.025, h, 0.04, { bev: 0 });
  for (let j = 1; j < rows * 2; j++) if (j !== rows) b.box(0, y + h * j / (rows * 2), z, w, 0.025, 0.04, { bev: 0 });
  if (o.glass !== false && b.level) b.with('glass', () => b.face(0, y + h / 2, z, w - f, h - f));
  if (o.view) backdrop(b, 0, y + h / 2, w, h, o);
  if (o.blinds) blinds(b, w - 0.04, h * o.blinds, y + h - 0.02, z + 0.08, o);
  if (o.shade) b.with(['fabric', { color: o.shadeCol || 0x8a7a58, trans: 0.6 }], () => { b.face(0, y + h - h * o.shade / 2, z + 0.07, w - 0.06, h * o.shade, { two: true }); b.box(0, y + h - h * o.shade - 0.02, z + 0.07, w - 0.06, 0.025, 0.015); });
  if (o.curtain) curtains(b, w, h, y, o);
}
// The view beyond an opening, on a card set back inside a dark box.
export function backdrop(b, x, y, w, h, o = {}) {
  const back = o.back ?? 1.2, m = (o.margin ?? 0.5) + back * 0.6, W2 = w + m * 2, H2 = h + m * 1.6, z0 = -(o.th ?? 0.2);
  b.keep(() => {
    let uv;
    if (o.img) { b.img(o.img); uv = o.uv || [0, 0, 1, 1]; } else uv = b.pic(o.view, o.sheet || 'lit');
    b.face(x, y, z0 - back, W2, H2, { uv, k: o.vk ?? 1 });
    b.use(['plaster', { color: 0x101214 }]);
    b.at(x, 0, z0, 0, () => { reveal(b, 0, y - H2 / 2, W2, H2, back); });
  });
}
export function blinds(b, w, drop, top, z, o = {}) {
  b.with(o.blindMat || ['woodPainted', { color: 0x9a9078, pom: false }], () => {
    b.box(0, top - 0.05, z, w, 0.05, 0.06);
    const step = b.level > 1 ? 0.05 : 0.09, n = Math.floor(drop / step);
    for (let i = 0; i < n; i++) { const sag = (o.crooked || 0) * (i / n); b.box(0, top - 0.08 - i * step, z, w - 0.02, 0.006, 0.05, { rx: o.tilt ?? 0.55, rz: sag, bev: 0, c: true }); }
    b.box(0, top - 0.1 - n * step, z, w - 0.02, 0.02, 0.05, { rz: o.crooked || 0, c: true });
    if (b.level > 1) for (const q of [-0.3, 0.3]) b.box(q * w, top - drop - 0.08, z + 0.028, 0.012, drop, 0.004, { bev: 0 });
  });
}
export function curtains(b, w, h, y, o = {}) {
  const top = y + h + 0.25, bot = o.short ? y - 0.1 : 0.04, cw = o.curW || Math.max(0.4, w * 0.32), z = 0.14;
  b.with('brass', () => { b.rod([-w / 2 - 0.4, top, z], [w / 2 + 0.4, top, z], 0.014); for (const sg of [-1, 1]) b.ball(sg * (w / 2 + 0.42), top, z, 0.03); });
  b.with(o.curtain === true ? 'velvet' : ['velvet', { color: o.curtain, trans: 0.3 }], () => {
    for (const sg of [-1, 1]) b.drape(sg * (w / 2 + 0.3 - cw / 2), bot, z, cw, top - bot, { side: sg, tie: o.tie, depth: 0.05, two: true });
    if (o.valance) b.drape(0, top - 0.3, z + 0.06, w + 0.7, 0.36, { depth: 0.03, nv: 1, hem: u => 0.08 * Math.abs(Math.sin(u * Math.PI * 3)) });
  });
}
// A round window in a square hole of side 2r.
export function porthole(b, r, y, o = {}) {
  const d = o.d ?? 0.25, n = b.seg(32, 14);
  b.use(o.wall || 'plaster');
  b.extrude(rect(r * 2 + 0.02, r * 2 + 0.02, 0, y), 0.001, 0, 0, -0.001, { holes: [circle(r, n, 0, y)], noback: true });
  b.push(0, y, 0, 0, Q); b.cyl(0, -d, 0, r, d, { open: true, inside: true, seg: n, k: 0.8 }); b.pop();
  b.use(o.mat || 'iron');
  b.turn(0, y, -0.02, [[r + 0.1, 0], [r + 0.1, 0.04], [r + 0.07, 0.07], [r + 0.01, 0.07], [r - 0.02, 0.04], [r - 0.02, -0.05]], { seg: n });
  if (b.level) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; b.ball(Math.cos(a) * (r + 0.045), y + Math.sin(a) * (r + 0.045), 0.055, 0.014, { seg: 6 }); }
  b.turn(0, y, -d * 0.6, [[r, 0], [r - 0.04, 0.01], [r - 0.04, 0.04], [r, 0.05]], { seg: n });
  for (let i = 0; i < (o.spokes ?? 0); i++) { const a = i / o.spokes * Math.PI; b.box(0, y, -d * 0.6 + 0.02, r * 2, 0.025, 0.03, { rz: a, c: true, bev: 0 }); }
  if (o.pane) b.with(o.pane, () => b.disc(0, y, -d * 0.6, r, { seg: n }));
}

// ---------------------------------------------------------------- fittings
export function framed(b, name, x, y, w, h, o = {}) {
  b.push(x, y, o.z || 0, 0, o.rx || 0, o.rz || 0);
  b.use(o.mat || ['woodDark', {}]);
  const fw = o.fw || 0.05;
  if (o.fw !== 0) b.frame((o.gilt ? PR.gilt : PR.casing)(fw, o.fd || 0.035), 0, 0, 0, w, h);
  if (o.img) { b.img(o.img); b.face(0, 0, 0.012, w, h, { uv: o.uv || [0, 0, 1, 1] }); } else b.card(name, 0, 0, 0.012, w, h);
  b.pop();
}
export function radiator(b, x, w = 0.9, h = 0.65, o = {}) {
  const n = Math.round(w / 0.065), z = o.z ?? 0.14;
  b.with(o.mat || ['painted', { color: 0x6e6a58, wear: 1.5 }], () => {
    for (let i = 0; i < n; i++) { const px = x - w / 2 + (i + 0.5) * w / n; if (b.level > 1) { for (const q of [-0.045, 0.045]) b.cyl(px, 0.1, z + q, 0.024, h - 0.14, { seg: 8, open: true }); b.box(px, h - 0.08, z, 0.05, 0.07, 0.14, { bev: 0.02 }); b.box(px, 0.08, z, 0.05, 0.07, 0.14, { bev: 0.02 }); } else b.box(px, 0.08, z, 0.045, h - 0.08, 0.14, { bev: 0 }); }
    for (const sg of [-1, 1]) b.box(x + sg * (w / 2 - 0.04), 0, z, 0.05, 0.1, 0.12);
  });
  b.with('brass', () => { b.pipe([[x + w / 2, 0.12, z], [x + w / 2 + 0.1, 0.12, z], [x + w / 2 + 0.1, 0, z]], 0.018); b.cyl(x + w / 2 + 0.1, 0.14, z, 0.012, 0.1); b.cyl(x + w / 2 + 0.1, 0.24, z, 0.035, 0.015); });
}
export function vent(b, x, y, w = 0.4, h = 0.25, mat = 'iron') {
  b.with(mat, () => { b.frame(PR.plain(0.03, 0.015), x, y, 0, w, h); for (let i = 0; i < 6; i++) b.box(x, y - h / 2 + (i + 0.5) * h / 6, 0.008, w, 0.008, 0.03, { rx: 0.6, c: true, bev: 0 }); });
  b.with(['rubber', {}], () => b.face(x, y, 0.002, w, h));
}
export function lightSwitch(b, x, y = 1.25) { b.with(['porcelain', { color: 0x9a9078 }], () => b.box(x, y, 0.008, 0.07, 0.11, 0.016)); b.with('brass', () => b.ball(x, y + 0.055, 0.02, 0.012, { seg: 6 })); }
export function rose(b, x, y, z, r = 0.35, mat = 'plaster') { b.with(mat, () => b.lathe(x, y, z, [[0, -0.06], [r * 0.2, -0.06], [r * 0.3, -0.03], [r * 0.5, -0.04], [r * 0.6, -0.02], [r * 0.85, -0.025], [r, 0]], { seg: b.seg(24, 10) })); }
// Beams across a ceiling.
export function beams(b, x0, z0, x1, z1, y, pitch = 1.5, o = {}) {
  const alongX = o.alongX ?? (x1 - x0 < z1 - z0), L = alongX ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(L / pitch)), w = o.w || 0.16, d = o.d || 0.2;
  b.with(o.mat || 'woodDark', () => { for (let i = o.edge ? 0 : 1; i < n + (o.edge ? 1 : 0); i++) { const t = i / n; if (alongX) b.box((x0 + x1) / 2, y - d, z0 + L * t, x1 - x0, d, w, { skip: 'tlr', grain: true }); else b.box(x0 + L * t, y - d, (z0 + z1) / 2, w, d, z1 - z0, { skip: 'tfb', grain: true }); } });
}
// A square or round column.
export function column(b, x, z, h, r = 0.25, o = {}) {
  b.use(o.mat || 'plaster');
  if (o.square) {
    b.box(x, 0, z, r * 2, h, r * 2, { skip: 'td' });
    for (let i = 0; i < 4; i++) b.at(x, 0, z, i * Q, () => { b.push(0, 0, r); b.mould(PR.skirt(0.3, 0.06), -r, r, 0, 0, { m0: -1, m1: -1 }); b.mould(PR.crown(0.3, 0.15), -r, r, h, 0, { m0: -1, m1: -1 }); if (b.level && o.flute !== false) for (let j = -1; j <= 1; j++) b.box(j * r * 0.55, 0.5, 0.01, r * 0.25, h - 1.1, 0.02, { skip: 'b' }); b.pop(); });
  } else b.lathe(x, 0, z, [[r * 1.4, 0], [r * 1.4, 0.2], [r * 1.25, 0.25], [r * 1.3, 0.32], [r, 0.42], [r * 0.92, h - 0.5], [r * 1.05, h - 0.46], [r, h - 0.4], [r * 1.15, h - 0.25], [r * 1.45, h - 0.12], [r * 1.45, h]], { seg: b.seg(20, 8) });
}
// Balustrade from a to b on the floor plane.
export function railing(b, a, c, h = 1, o = {}) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(1, Math.round(L / (o.pitch || 0.14))), P = (t, y) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + y, a[2] + (c[2] - a[2]) * t];
  b.with(o.mat || 'iron', () => {
    for (let i = 0; i <= n; i++) { const post = i % (o.every || 8) === 0 || i === n; if (!post && !b.level && i % 3) continue; b.rod(P(i / n, 0), P(i / n, h), post ? 0.025 : 0.009, { seg: post ? 8 : 4, open: !post }); }
    b.rod(P(0, 0.1), P(1, 0.1), 0.012, { seg: 5 });
  });
  b.with(o.top || o.mat || 'woodDark', () => b.rod(P(0, h), P(1, h), o.r || 0.028, { seg: 8 }));
}

// ---------------------------------------------------------------- lamps
// Enamel pendant hanging from y. Returns nothing; the bulb sits near y - drop - 0.12.
export function pendant(b, x, y, z, drop = 0.6, o = {}) {
  const r = o.r || 0.22, yy = y - drop;
  b.with('rubber', () => b.cyl(x, yy, z, 0.007, drop, { seg: 4, open: true }));
  b.with(o.mat || ['enamel', { color: o.color || 0x2c4034 }], () => {
    b.cyl(x, y - 0.03, z, 0.05, 0.03, { seg: 10 });
    b.lathe(x, yy - 0.16, z, [[r, 0], [r * 0.96, 0.015], [r * 0.6, 0.07], [r * 0.28, 0.13], [0.035, 0.16], [0.03, 0.2], [0, 0.2]], { seg: b.seg(20, 8) });
  });
  b.keep(() => { b.glow(o.glow || 0xffd9a0, (o.k ?? 3) * 0.35); b.lathe(x, yy - 0.16, z, [[0.03, 0.15], [r * 0.27, 0.125], [r * 0.58, 0.065], [r * 0.97, 0.002]], { seg: b.seg(20, 8) }); b.glow(o.glow || 0xffd9a0, (o.k ?? 3) * 1.6); b.ball(x, yy - 0.13, z, 0.04, { seg: 8 }); });
}
// Opal globe or schoolhouse shade.
export function globe(b, x, y, z, drop = 0.5, o = {}) {
  const r = o.r || 0.16, yy = y - drop;
  b.with(o.metal || 'brass', () => { b.cyl(x, yy, z, 0.01, drop, { seg: 5, open: true }); b.cyl(x, y - 0.03, z, 0.07, 0.03, { seg: 10 }); b.lathe(x, yy - 0.08, z, [[r * 0.55, 0], [r * 0.5, 0.05], [0.02, 0.09]], { seg: 12 }); });
  b.keep(() => {
    b.glow(o.glow || 0xffd8a0, o.k ?? 2.2);
    if (o.school) b.lathe(x, yy - 0.08 - r * 1.7, z, [[0, 0], [r * 0.5, r * 0.15], [r * 0.75, r * 0.5], [r * 1.15, r * 0.75], [r * 1.2, r * 1.05], [r * 0.9, r * 1.4], [r * 0.5, r * 1.7]], { seg: b.seg(18, 8) });
    else b.ball(x, yy - 0.06 - r * 0.9, z, r, { seg: b.seg(16, 8), sy: o.sy || 1 });
  });
}
// Wall light at (x, y) on the current wall.
export function sconce(b, x, y, o = {}) {
  const kind = o.kind || 'tulip', c = o.glow || 0xffc888, k = o.k ?? 2.4;
  b.with(o.metal || 'brass', () => {
    b.turn(x, y, 0, [[0.06, 0], [0.06, 0.015], [0.03, 0.03], [0, 0.035]], { seg: 10 });
    if (kind === 'tulip' || kind === 'down') b.tube([[x, y, 0.02], [x, y + (kind === 'down' ? 0.12 : -0.04), 0.12], [x, y + (kind === 'down' ? 0.1 : 0.04), 0.2]], 0.01, { n: 6, seg: 5 });
    if (kind === 'half') { b.box(x, y - 0.02, 0.06, 0.26, 0.02, 0.12); }
  });
  b.keep(() => {
    b.glow(c, k);
    if (kind === 'tulip') b.lathe(x, y + 0.03, 0.2, [[0.02, 0], [0.05, 0.05], [0.075, 0.14], [0.07, 0.15], [0.045, 0.06], [0.01, 0.02]], { seg: 10 });
    else if (kind === 'down') b.lathe(x, y - 0.08, 0.2, [[0, 0], [0.05, 0.04], [0.06, 0.1], [0.03, 0.18], [0, 0.19]], { seg: 10 });
    else if (kind === 'half') b.lathe(x, y, 0.01, [[0.03, 0], [0.1, 0.06], [0.13, 0.16], [0.12, 0.16], [0.02, 0.02]], { seg: 10, arc: Math.PI, a0: Math.PI });
    else if (kind === 'tube') { b.cyl(x, y - 0.15, 0.08, 0.04, 0.3, { seg: 8 }); }
    else b.ball(x, y, 0.1, 0.08, { seg: 10 });
  });
  if (kind === 'tube') b.with(o.metal || 'brass', () => { b.cyl(x, y - 0.19, 0.08, 0.045, 0.04, { seg: 8 }); b.cyl(x, y + 0.15, 0.08, 0.045, 0.04, { seg: 8 }); });
}
// A small shaded table lamp standing at (x, y, z).
export function tableLamp(b, x, y, z, o = {}) {
  const s = o.s || 1, c = o.glow || 0xffb060;
  b.push(x, y, z, 0, 0, 0, s);
  b.with(o.metal || 'brass', () => b.lathe(0, 0, 0, [[0.07, 0], [0.07, 0.015], [0.02, 0.04], [0.012, 0.2], [0.02, 0.22]], { seg: 10 }));
  b.keep(() => {
    b.glow(c, o.k ?? 1.6);
    const n = b.level > 1 ? 24 : 10;
    b.grid(n, 2, (u, v) => { const a = u * 6.2832, r = (0.11 - v * 0.05) * (1 + (n > 10 ? 0.04 * Math.cos(a * 12) : 0)); return [Math.cos(a) * r, 0.17 + v * 0.13, -Math.sin(a) * r, (0.75 + 0.35 * Math.sin(v * 3.1)) * (Math.round(u * n) % 2 ? 0.85 : 1)]; });
    b.cyl(0, 0.17, 0, 0.108, 0.13, { r2: 0.058, open: true, inside: true, seg: 10 });
  });
  b.pop();
}
// Fluorescent batten along X.
export function batten(b, x, y, z, len = 1.2, o = {}) {
  b.at(x, y, z, o.yaw || 0, () => {
    const drop = o.drop || 0;
    b.with(o.mat || ['painted', { color: 0x8a8a80 }], () => { b.box(0, -drop - 0.06, 0, len + 0.06, 0.06, 0.14); if (drop) for (const q of [-0.35, 0.35]) b.cyl(q * len, -drop, 0, 0.006, drop, { seg: 4, open: true }); });
    b.keep(() => { if (o.dead) b.use(['porcelain', { color: 0x777770 }]); else b.glow(o.glow || 0xd8f0e0, o.k ?? 3); for (const q of [-0.035, 0.035]) b.rod([-len / 2, -drop - 0.085, q], [len / 2, -drop - 0.085, q], 0.016, { seg: 6 }); });
  });
}

// ---------------------------------------------------------------- small things, drawn with shared tintable materials
export const C = {
  cloth: (b, c) => b.paint('fabric', c),
  matte: (b, c) => b.paint('matte', c),
  gloss: (b, c) => b.paint('enamel', c, { grime: 0.5 }),
  paint: (b, c) => b.paint('painted', c, { seam: false }),
  metal: (b, c) => b.paint('metal', c, { seam: false }),
  paper: (b, c) => b.paint('paper', c),
  wood: (b, c) => b.paint('wood', c),
  leather: (b, c) => b.paint('leather', c),
  wax: (b, c) => b.paint('wax', c),
};
const SPINES = [0x5a1e1a, 0x1e3a2c, 0x24304a, 0x6a5028, 0x3a2a20, 0x7a6a50, 0x40203a, 0x2a2a2a, 0x8a3a20];
// A row of books standing along X from x0 to x1.
export function books(b, x0, x1, y, z, o = {}) {
  const r = b.r, d = o.d || 0.2, hmax = o.h || 0.26;
  b.keep(() => {
    let x = x0;
    while (x < x1 - 0.03) {
      const t = Math.min(x1 - x, (b.level < 2 ? 0.06 : 0.025) + r() * 0.04), h = o.even ? hmax : hmax * (0.7 + r() * 0.3), dd = d * (o.even ? 1 : 0.8 + r() * 0.2);
      if (!o.even && r() < (o.gaps ?? 0.06)) { x += 0.08; continue; }
      C.matte(b, r.pick(o.cols || SPINES)); b.shade(0.7 + r() * 0.5);
      b.box(x + t / 2, y, z - (d - dd) / 2, t - 0.003, h, dd, { bev: 0, skip: 'bd' });
      if (b.level > 1 && r() < 0.6) { C.metal(b, 0xb09050); b.face(x + t / 2, y + h * 0.8, z - (d - dd) / 2 + dd / 2 + 0.001, t * 0.7, 0.012); }
      x += t;
    }
  });
}
export function stack(b, x, y, z, n = 5, o = {}) {
  const r = b.r; let yy = y;
  b.keep(() => { for (let i = 0; i < n; i++) { const h = (o.th || 0.03) * (0.6 + r() * 0.8), w = (o.w || 0.22) * (0.9 + r() * 0.2), d = (o.d || 0.3) * (0.9 + r() * 0.2), j = o.neat ? 0 : 1; if (o.cols) C.matte(b, r.pick(o.cols)); else C.paper(b, r.pick([0xcfc4a8, 0xbfae88, 0xd8d0bc, 0xb09a70])); b.box(x + (r() - 0.5) * 0.04 * j, yy, z + (r() - 0.5) * 0.04 * j, w, h, d, { yaw: (o.yaw || 0) + (r() - 0.5) * 0.5 * j + 1e-4, bev: 0, skip: 'd' }); yy += h; } });
  return yy;
}
export function bottle(b, x, y, z, c = 0x2a4a2a, s = 1, kind = 0) {
  b.keep(() => { C.gloss(b, c); const P = kind === 1 ? [[0.04, 0], [0.04, 0.16], [0.015, 0.2], [0.015, 0.26], [0, 0.26]] : kind === 2 ? [[0.03, 0], [0.05, 0.06], [0.045, 0.12], [0.014, 0.18], [0.014, 0.24], [0, 0.24]] : [[0.036, 0], [0.036, 0.19], [0.013, 0.24], [0.013, 0.31], [0, 0.31]]; b.lathe(x, y, z, P.map(p => [p[0] * s, p[1] * s]), { seg: b.level > 1 ? 8 : 5 }); if (b.level > 1 && kind !== 2) { C.paper(b, 0xc8b890); b.cyl(x, y + 0.05 * s, z, (kind ? 0.041 : 0.037) * s, 0.08 * s, { seg: 8, open: true }); } });
}
export function tumbler(b, x, y, z, c = 0x8a5a20) { b.keep(() => { C.gloss(b, 0x9aa0a0); b.cyl(x, y, z, 0.03, 0.09, { r2: 0.036, seg: 8 }); C.gloss(b, c); b.disc(x, y + 0.091, z, 0.03, { up: true, seg: 8 }); }); }
export function cup(b, x, y, z, c = 0xd8d0c0) { b.keep(() => { C.gloss(b, c); b.cyl(x, y, z, 0.07, 0.01, { seg: 10 }); b.lathe(x, y + 0.01, z, [[0.025, 0], [0.04, 0.03], [0.043, 0.065], [0.038, 0.065], [0.03, 0.05]], { seg: 10 }); C.matte(b, 0x1a0e08); b.disc(x, y + 0.062, z, 0.034, { up: true, seg: 8 }); }); }
export function plate(b, x, y, z, r = 0.12, c = 0xd8d2c4) { b.keep(() => { C.gloss(b, c); b.lathe(x, y, z, [[r * 0.6, 0], [r, 0.018], [r * 0.98, 0.022], [r * 0.65, 0.008], [0, 0.008]], { seg: b.level > 1 ? 14 : 8 }); }); }
export function candle(b, x, y, z, h = 0.12) { b.keep(() => { C.wax(b, 0xd8ccb0); b.cyl(x, y, z, 0.014, h, { seg: 6 }); b.glow(0xffa040, 5); b.ball(x, y + h + 0.018, z, 0.009, { sy: 2, seg: 6 }); }); }
// A towel or garment hanging over a rail along X.
export function towel(b, x, y, z, w = 0.4, len = 0.5, c = 0xa8a090) { b.keep(() => { C.cloth(b, c); b.drape(x, y - len, z + 0.02, w, len, { folds: 3, depth: 0.015, two: true, nv: 2 }); b.drape(x, y - len * 0.7, z - 0.02, w, len * 0.7, { folds: 3, depth: 0.012, two: true, nv: 1 }); b.box(x, y - 0.01, z, w, 0.025, 0.05, { bev: 0 }); }); }
// A coat on a hook, hanging against the wall.
export function coat(b, x, y, z, c = 0x4a4034, len = 1.0) {
  b.keep(() => {
    C.cloth(b, c);
    b.grid(b.level > 1 ? 14 : 8, b.level > 1 ? 6 : 3, (u, v) => { const a = (u - 0.5) * Math.PI * 1.9, t = 1 - v, wd = 0.05 + 0.2 * Math.min(1, t * 5) + 0.05 * t, f = Math.sin(u * 28) * 0.015 * t; return [x + Math.sin(a) * (wd + f), y - t * len, z + 0.07 + Math.cos(a) * (0.06 + f) * Math.min(1, t * 4 + 0.3), 0.7 + 0.3 * Math.sin(u * 28)]; }, { two: true });
  });
}
export function hat(b, x, y, z, c = 0x2a2622, s = 1) { b.keep(() => { C.cloth(b, c); b.lathe(x, y, z, [[0.08, 0.01], [0.17, 0], [0.175, 0.012], [0.1, 0.02], [0.095, 0.1], [0.07, 0.13], [0, 0.115]].map(p => [p[0] * s, p[1] * s]), { seg: 14, sz: 1.15 }); C.matte(b, 0x111111); b.lathe(x, y, z, [[0.101 * s, 0.02 * s], [0.099 * s, 0.05 * s]], { seg: 14, sz: 1.15 }); }); }
export function crate(b, x, y, z, w = 0.6, h = 0.5, d = 0.5, yaw = 0, mat = 'wood') {
  b.at(x, y, z, yaw, () => b.with(mat, () => {
    b.box(0, 0.01, 0, w - 0.03, h - 0.02, d - 0.03, { k: 0.8, bev: 0 });
    if (!b.level) return;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.06, h, 0.06, { bev: 0 });
    for (const yy of [0, h - 0.06]) { for (const sz of [-1, 1]) b.box(0, yy, sz * (d / 2 - 0.02), w, 0.06, 0.045, { bev: 0 }); for (const sx of [-1, 1]) b.box(sx * (w / 2 - 0.02), yy, 0, 0.045, 0.06, d, { bev: 0 }); }
  }));
}
// Loose sheets over an area.
export function litter(b, x0, z0, x1, z1, n, y = 0, names) {
  const r = b.r; n = b.n(n);
  b.keep(() => { for (let i = 0; i < n; i++) { const x = r.range(x0, x1), z = r.range(z0, z1), a = r() * 6.28, w = 0.21 * r.range(0.7, 1.1); if (names) b.lie(r.pick(names), x, y + 0.004 + i * 0.0004, z, w, w * 1.35, a, { k: r.range(0.7, 1) }); else { C.paper(b, 0xc8bea4); b.flat(x, y + 0.004 + i * 0.0004, z, w, w * 1.35, { yaw: a, k: r.range(0.6, 1) }); } } });
}
// Fills the corners between a rectangular hole and the shaped opening inside it.
export function spandrel(b, x, y, w, h, shape, d = 0.1, z = 0) { b.extrude(rect(w, h, x, y), d, 0, 0, z - d, { holes: [shape] }); }
export { arc, circle, rrect, rect, archway, chamfer, ART };

// A glazed office partition along X from x0 to x1, centred on z = 0. gaps: [[centre, width]].
export function partition(b, x0, x1, H, gaps = [], o = {}) {
  const wood = o.mat || ['woodDark', { color: 0x3a261a }], sill = o.sill ?? 1.05, head = o.head ?? 2.6, dh = o.dh ?? 2.25, t = 0.1;
  const holes = gaps.map(([x, w]) => ({ x, w, y: 0, h: dh }));
  b.use(o.top || ['plaster', { color: 0x6a6e60 }]); b.span(x0, head, -t / 2, x1, H, t / 2, { bev: 0 });
  for (const [a, c] of runs(x0, x1, 0.5, holes)) {
    b.use(wood); b.span(a, 0, -t / 2, c, sill, t / 2, { bev: 0 }); b.span(a - 0.01, sill, -0.08, c + 0.01, sill + 0.04, 0.08);
    b.span(a, dh, -t / 2, c, head, t / 2);
    for (const sg of [1, -1]) b.at(0, 0, sg * t / 2, sg > 0 ? 0 : Math.PI, () => { const [p, q] = sg > 0 ? [a, c] : [-c, -a]; b.use(wood); panels(b, p, q, 0.15, sill - 0.05, 0.9); b.mould(PR.skirt(0.14, 0.015), p, q); });
    const n = Math.max(1, Math.round((c - a) / (o.pitch || 1.1))), w = (c - a) / n;
    b.use(wood); for (let i = 0; i <= n; i++) b.box(Math.min(c - 0.04, Math.max(a + 0.04, a + i * w)), sill, 0, 0.08, dh - sill, 0.08);
    for (let i = 0; i < n; i++) {
      const x = a + (i + 0.5) * w, y = (sill + dh) / 2 + 0.02, h = dh - sill - 0.04;
      if (o.pane) { for (const sg of [1, -1]) b.card(o.pane, x, y, sg * 0.004, w - 0.08, h, { yaw: sg > 0 ? 1e-4 : Math.PI, k: o.k ?? 1 }); }
      else if (b.level) b.with('glass', () => b.face(x, y, 0, w - 0.08, h));
    }
  }
  b.use(wood);
  for (const [x, w] of gaps) {
    b.span(x - w / 2, dh, -t / 2, x + w / 2, head, t / 2);
    for (const sg of [1, -1]) b.at(sg * x, 0, sg * t / 2, sg > 0 ? 0 : Math.PI, () => b.frame(PR.casing(0.09, 0.025), 0, dh / 2, 0, w, dh, { open: true }));
  }
  for (const sg of [1, -1]) b.at(0, 0, sg * t / 2, sg > 0 ? 0 : Math.PI, () => b.mould(PR.cap(0.06, 0.05), sg > 0 ? x0 : -x1, sg > 0 ? x1 : -x0, head));
}
// An office door with a pane, centred on x.
export function glassDoor(b, w = 1.0, h = 2.22, o = {}) {
  const wood = o.mat || ['woodDark', { color: 0x3a261a }], pw = w - 0.26, ph = 1.05, py = 1.58;
  b.use(wood); b.extrude(rect(w, h, 0, h / 2), 0.045, 0, 0, -0.022, { holes: [rect(pw, ph, 0, py)] });
  for (const sg of [1, -1]) b.at(0, 0, 0, sg > 0 ? 0 : Math.PI, () => {
    b.use(wood); b.box(0, 0.2, 0.026, pw - 0.04, 0.7, 0.012, { bev: 0.01 }); b.frame(PR.bead(0.03, 0.015), 0, py, 0.02, pw, ph);
    b.use('brass'); b.turn(sg * (o.hand || 1) * (w / 2 - 0.07), 1.0, 0.02, [[0.012, 0], [0.012, 0.03], [0.03, 0.045], [0.028, 0.065], [0, 0.072]], { seg: 8 });
    if (o.pane) b.card(sg > 0 ? o.pane : o.back || o.pane, 0, py, 0.003, pw, ph);
  });
  if (!o.pane) b.with('glass', () => b.face(0, py, 0, pw, ph));
}
// A door leaf that swings on its hinge as the thing's v rises. (x, z) is the hinge; the leaf runs along local +X.
export function swingDoor(s, name, x, z, yaw, draw, o = {}) {
  const w = o.w || 1.0;
  return s.k.thing(name, { at: [x, o.y || 0, z], yaw, v: o.v || 0, size: 0.8, lift: 1.2 }, t => t.draw(s.piece(b => b.at(w / 2, 0, 0, 0, () => draw(b, w)), { then: g => ({ set: v => { g.rotation.y = (o.dir ?? -1) * v * (o.swing || 1.6); } }) })));
}
