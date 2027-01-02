// Fittings and furnishings shared by the interiors.
import * as THREE from '../../../vendor/three.js';
import { bytes } from '../../../core/assets.js';
import { imageFor, imageCanvas, pictureCanvas } from '../../../view/art.js';
import { rng, clamp } from '../../../core/util.js';
import { SEC, run, panel, casing, sash, blinds, drape, framed, wallFrame, wallPt, onWall, freeRuns, q3, c3, bar, pipe, archway, arc2, circle, rect, TAU, PI } from './parts.js';
import { sheet, fill, lin, rad, disc, ring, blotches, nightView, vignette } from './paint.js';

// ---------------------------------------------------------------- pictures
const decoded = new Map();
export function image(src) {
  if (!decoded.has(src)) decoded.set(src, bytes(src).then(async b => { const i = new Image(), url = URL.createObjectURL(new Blob([b], { type: 'image/webp' })); i.src = url; try { await i.decode(); } finally { URL.revokeObjectURL(url); } return i; }).catch(() => null));
  return decoded.get(src);
}
// A painter for a sheet cell that shows one of the shared pictures ('painting#2', 'couple', or a file under assets/).
export async function photo(S, kind, o = {}) {
  const file = kind.includes('/') ? { src: kind } : imageFor(kind, o.seed || 0, o.aspect || 1);
  const img = file && S.lv ? await image(file.src) : null;
  return (x, w, h) => {
    const px = Math.max(w, h);
    const c = img ? imageCanvas(img, w / h, o.seed || 1, px, file.over, o.fit || file.fit) : pictureCanvas(kind.includes('/') ? 'painting' : kind, w / h, o.seed || 1, px);
    if (o.filter) x.filter = o.filter;
    x.drawImage(c, 0, 0, w, h); x.filter = 'none';
    o.over?.(x, w, h);
  };
}
// A sheet whose cells may be pictures: { key: [w, h, draw | 'kind' | ['kind', opts]] }.
// Defines material `name` (default 'pics').
export async function gallery(S, defs, o = {}) {
  const out = {};
  await Promise.all(Object.entries(defs).map(async ([k, [w, h, d]]) => {
    if (typeof d === 'function') out[k] = [w, h, d];
    else { const [kind, p = {}] = Array.isArray(d) ? d : [d]; out[k] = [w, h, await photo(S, kind, { aspect: w / h, ...p })]; }
  }));
  const sorted = Object.fromEntries(Object.keys(defs).map(k => [k, out[k]]));
  const A = sheet(S, sorted, o);
  A.mat = o.name || 'pics';
  A.m = S.def(A.mat, S.paint(A.tex, { rough: o.rough ?? 0.55, lit: o.lit, kind: 'paper', ...(o.mat || {}) }));
  return A;
}
// Hangs a picture from a gallery on the wall in the current frame.
export function hang(b, A, key, x, y, w, o = {}) {
  const h = o.h || w / A.aspect(key);
  b.push(x, y, o.z || 0, 0, o.tilt || 0, o.roll || 0);
  if (o.gilt) gilt(b, A.mat, A.uv(key), w, h, o); else framed(b, A.mat, A.uv(key), 0, 0, 0, w, h, { frame: 'woodDark', ...o });
  b.pop();
  return h;
}
// A heavy moulded frame.
export function gilt(b, mat, uv, w, h, o = {}) {
  const t = o.t || Math.max(0.05, Math.min(0.14, w * 0.09)), keep = b.mat;
  b.use(o.frame || 'brass');
  const W = w / 2 + t / 2, H = h / 2 + t / 2;
  const sec = [[-t / 2, 0], [-t / 2, t * 0.25], [-t * 0.3, t * 0.35], [-t * 0.1, t * 0.3], [t * 0.15, t * 0.6], [t * 0.35, t * 0.65], [t / 2, t * 0.4], [t / 2, 0]];
  // travelling clockwise seen from the front puts +across outward
  b.sweep([[0, -H, 0], [-W, -H, 0], [-W, H, 0], [W, H, 0], [W, -H, 0], [0, -H, 0]], sec.reverse(), { up: [0, 0, 1], mitre: true, crease: 0.6 });
  if (b.level > 1 && t > 0.07) for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.ball(sx * W, sy * H, t * 0.5, t * 0.3, { rows: 3, n: 6 });
  b.use(mat); b.face(0, 0, t * 0.15, w, h, { uv }); b.use(keep);
}

// ---------------------------------------------------------------- surfaces
// A knotted rug lying on the floor.
export async function rugMat(S, name = 'rug', color = 0xffffff) {
  if (S.mats.has(name)) return name;
  const A = await S.load({ c: 'rug_c', n: ['rug_n', { linear: 1 }] });
  S.def(name, A.c ? S.paint(A.c, { normal: A.n, rough: 0.95, color, kind: 'cloth', finish: { sheen: 0.4 } }) : S.R.material('carpet'));
  return name;
}
export function rug(b, x, z, w, d, yaw = 0, o = {}) {
  b.at(x, (o.y || 0) + 0.012, z, yaw, () => {
    b.use(o.mat || 'rug'); b.flat(0, 0, 0, w, d, { uv: [0, 0, 1, 1] });
    b.use(o.edge || 'fabric'); b.tint(0x3a1410);
    b.box(0, -0.012, 0, w, 0.011, d, { bev: 0, skip: 'tb' });
    if (b.level > 1 && o.fringe !== false) { b.tint(0xb8a888); for (const s of [-1, 1]) for (let i = 0; i < d / 0.03; i++) b.flat(s * (w / 2 + 0.03), -0.008, -d / 2 + i * 0.03 + 0.015, 0.06, 0.012); }
  });
}
// Soft darkening toward the corners and edges of a room, for b.shade.
export function roomShade(R, h, k = 0.35, reach = 0.8, y0 = 0) {
  const [x0, z0, x1, z1] = R;
  return (x, y, z, nx, ny, nz) => {
    let d = 9;
    if (Math.abs(nx) < 0.7) d = Math.min(d, x - x0, x1 - x);
    if (Math.abs(nz) < 0.7) d = Math.min(d, z - z0, z1 - z);
    if (Math.abs(ny) < 0.7) d = Math.min(d, y - y0, y0 + h - y);
    const t = clamp(d / reach, 0, 1);
    return [1 - k * 0.5 * (1 - t) ** 2, k * (1 - t) ** 2];
  };
}
// A subdivided quad so that per-vertex shading shows.
export function patch(b, p0, p1, p3, step = 0.6, o = {}) {
  const U = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], V = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]], W = Math.hypot(...U), H = Math.hypot(...V);
  const nu = b.level < 1 ? 1 : clamp(Math.round(W / step), 1, 24), nv = b.level < 1 ? 1 : clamp(Math.round(H / step), 1, 24);
  const e = t => 0.5 - 0.5 * Math.cos(t * PI); // closer together at the edges
  b.grid(nu, nv, (a, c) => { const s = e(a), t = e(c); return [p0[0] + U[0] * s + V[0] * t, p0[1] + U[1] * s + V[1] * t, p0[2] + U[2] * s + V[2] * t, 1, (o.u || 0) + s * W, (o.v || 0) + t * H]; });
}
export const floorPatch = (b, R, y = 0, step) => patch(b, [R[0], y, R[3]], [R[2], y, R[3]], [R[0], y, R[1]], step, { u: R[0], v: -R[3] });
export const ceilPatch = (b, R, y, step) => patch(b, [R[0], y, R[1]], [R[2], y, R[1]], [R[0], y, R[3]], step, { u: R[0], v: R[1] });

// ---------------------------------------------------------------- windows and doors
// The night outside, shared by every window of a set.
export async function outside(S, o = {}) {
  if (S.mats.has('outside')) return 'outside';
  const draw = o.paint ? (x, w, h, r) => nightView(x, w, h, r, o.paint) : await photo(S, o.kind || 'pictures/window2.webp', { over: o.over });
  const t = S.tex(768, 512, draw);
  S.def('outside', S.glowMat(o.color ?? 0xffffff, o.k ?? 0.8, { map: t, vertexColors: true }));
  return 'outside';
}
// A window filling a hole in the current wall frame. Returns the world centre and inward normal.
export function windowIn(b, cx, w, y0, y1, o = {}) {
  const d = o.depth ?? 0.16, h = y1 - y0, keep = b.mat;
  b.use(o.frame || 'woodDark');
  sash(b, cx, w, y0, y1, -d, { nx: o.nx ?? 2, ny: o.ny ?? 2, t: o.t });
  if (o.view !== false) {
    const m = o.view || 'outside', back = o.back ?? 0.5, g = back * 0.8, f = ((cx * 0.37) % 0.4 + 0.4) % 0.4;
    b.use(m); b.grey(o.k ?? 1);
    b.face(cx, (y0 + y1) / 2, -d - back, w + g * 2, h + g * 2, { uv: o.uv || [f, 0.05, f + 0.6, 0.95] });
    b.grey(1);
    if (back > 0.05) { b.use('void'); voidBox(b, cx, w, y0, y1, -d, -d - back, g); }
  }
  if (o.glass && b.level > 1) { b.use('glass'); b.face(cx, (y0 + y1) / 2, -d, w, h); }
  if (o.blinds) { b.use(o.blindMat || 'blind'); blinds(b, cx, w - 0.02, y1, h * o.blinds - 0.1, -0.04, o.tilt ?? 0.6); }
  if (o.shade) { b.use(o.shadeMat || 'fabric'); b.box(cx, y1 - h * o.shade, -0.05, w - 0.04, h * o.shade, 0.01, { bev: 0 }); b.rod([cx - w / 2, y1 - 0.03, -0.05], [cx + w / 2, y1 - 0.03, -0.05], 0.025); }
  if (o.drapes) curtains(b, cx, w, y0, y1, o);
  b.use(keep);
  return { at: b.world(cx, (y0 + y1) / 2, 0), n: normalOf(b), w, h };
}
function voidBox(b, cx, w, y0, y1, z0, z1, g) {
  const a = cx - w / 2 - g, c = cx + w / 2 + g, lo = y0 - g, hi = y1 + g;
  b.quad([a, lo, z0], [a, lo, z1], [a, hi, z1], [a, hi, z0]); b.quad([c, lo, z1], [c, lo, z0], [c, hi, z0], [c, hi, z1]);
  b.quad([a, hi, z0], [a, hi, z1], [c, hi, z1], [c, hi, z0]); b.quad([a, lo, z1], [a, lo, z0], [c, lo, z0], [c, lo, z1]);
}
export function normalOf(b) { const p = b.world(0, 0, 0), q = b.world(0, 0, 1); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; }
// A pair of curtains on a pole.
export function curtains(b, cx, w, y0, y1, o = {}) {
  const top = o.top ?? y1 + 0.2, bot = o.bot ?? Math.max(0.02, y0 - 0.5), cw = o.cw || Math.max(0.35, w * 0.35), z = o.cz || 0.12, open = o.open ?? 0.75;
  b.use(o.pole || 'brass'); b.rod([cx - w / 2 - cw, top + 0.03, z], [cx + w / 2 + cw, top + 0.03, z], 0.018, { n: 6 });
  for (const s of [-1, 1]) b.ball(cx + s * (w / 2 + cw), top + 0.03, z, 0.035, { rows: 3, n: 6 });
  b.use(o.drapes === true ? 'drape' : o.drapes);
  for (const s of [-1, 1]) drape(b, cx + s * (w / 2 * open + cw * 0.3), bot, z, cw, top - bot, { tie: o.tie ?? 0.35, side: s, amp: o.amp ?? 0.045 });
  if (o.valance) drape(b, cx, top - 0.3, z + 0.06, w + cw * 1.6, 0.38, { amp: 0.03, folds: Math.round(w / 0.1) });
}
// Light from outside through a window made by windowIn.
export function windowLight(S, W, o = {}) {
  const n = W.n, side = o.side || 0, drop = o.drop ?? 0.55;
  const dir = [n[0] - n[2] * side, -drop, n[2] + n[0] * side];
  const { side: _, drop: __, ...p } = o;
  return S.through(W.at[0], W.at[1], W.at[2], dir, { size: [W.w, W.h], color: 0x9fc0c8, intensity: 160, beam: 0.25, ...p });
}
// A panelled door leaf in the current frame, hinged at x = -w/2, standing on y = 0.
export function leaf(b, w, h, o = {}) {
  const t = o.t || 0.045, st = 0.12;
  b.use(o.mat || 'woodDark');
  if (o.glass) {
    const g0 = o.glass === true ? h * 0.45 : o.glass;
    b.box(0, 0, 0, w, g0, t); b.box(0, h - st, 0, w, st, t); for (const s of [-1, 1]) b.box(s * (w / 2 - st / 2), g0, 0, st, h - st - g0, t);
    b.box(0, (g0 + h) / 2, 0, 0.03, h - g0 - st, 0.03, { bev: 0 });
    for (const s of [1, -1]) b.at(0, 0, 0, s > 0 ? 0 : PI, () => panel(b, 0, 0.2, t / 2, w - st * 2, g0 - 0.32));
    b.use(o.pane || 'glassFrosted'); b.box(0, g0, 0, w - st * 2, h - st - g0, 0.01, { bev: 0 });
  } else {
    b.box(0, 0, 0, w, h, t);
    const rows = o.rows || [[0.22, h * 0.42], [h * 0.5, h - 0.14]], cols = o.cols || 2, cw = (w - st * (cols + 1)) / cols;
    for (const s of o.both === false ? [1] : [1, -1]) b.at(0, 0, 0, s > 0 ? 0 : PI, () => { for (const [a, c] of rows) for (let i = 0; i < cols; i++) panel(b, -w / 2 + st + cw / 2 + i * (cw + st), a, t / 2, cw, c - a, 0.015); });
  }
  b.use(o.knob || 'brass');
  for (const s of [1, -1]) { b.box(w / 2 - 0.08, 0.92, s * (t / 2 + 0.004), 0.05, 0.2, 0.008); b.rod([w / 2 - 0.08, 1.02, s * t / 2], [w / 2 - 0.08, 1.02, s * (t / 2 + 0.05)], 0.01, { n: 6 }); b.ball(w / 2 - 0.08, 1.02, s * (t / 2 + 0.06), 0.03, { rows: 4, n: 8 }); }
}
// A shut door set into the wall in the current frame.
export function shutDoor(b, cx, w = 0.95, h = 2.15, o = {}) {
  b.use(o.trim || o.mat || 'woodDark'); casing(b, cx, w, 0, h, { depth: 0, t: o.ct || 0.11 });
  b.at(cx, 0, 0.02, 0, () => leaf(b, w, h, { both: false, ...o }));
}
// A working door for a thing made with k.door or swingDoor().
export function swing(S, name, w, h, o = {}) {
  const th = S.thing(name); if (!th) return null;
  const piv = S.group([-w / 2, 0, 0], S.node(name));
  S.part(b => b.at(w / 2, 0, 0, 0, () => leaf(b, w, h, o)), { parent: piv });
  S.bind(name, v => { piv.rotation.y = v * (o.angle ?? -1.7); });
  return piv;
}

// ---------------------------------------------------------------- fittings
export function radiator(b, x, z = 0.14, w = 0.9, h = 0.65, mat = 'iron') {
  b.use(mat); const n = Math.round(w / 0.06);
  if (b.level < 1) { b.box(x, 0.1, z, w, h - 0.1, 0.16); return; }
  for (let i = 0; i < n; i++) { const px = x - w / 2 + (i + 0.5) * w / n; b.box(px, 0.1, z, 0.04, h - 0.1, 0.16, { bev: 0.015 }); if (i === 0 || i === n - 1) b.box(px, 0, z, 0.04, 0.12, 0.14, { bev: 0 }); }
  for (const y of [0.15, h - 0.05]) b.rod([x - w / 2, y, z], [x + w / 2, y, z], 0.03, { n: 6, bottom: true });
  pipe(b, [[x + w / 2, 0.15, z], [x + w / 2 + 0.08, 0.15, z], [x + w / 2 + 0.08, 0, z]], 0.015, { every: 0 });
}
// A wall light. Returns the world position of its glow.
export function sconce(b, x, y, o = {}) {
  const keep = b.mat, col = b.col;
  b.use(o.mat || 'brass');
  b.push(x, y, 0, 0, PI / 2); b.lathe(0, 0, 0, [[0.06, 0], [0.06, 0.015], [0.03, 0.03], [0, 0.035]], { n: 10 }); b.pop();
  b.tube(q3([x, y, 0.02], [x, y - 0.08, 0.18], [x, y + 0.06, 0.18], 6), 0.01);
  if (o.glow === false) b.use('porcelain'); else b.glow(o.glow || 0xffc888, o.k || 2.2);
  if (o.globe) b.ball(x, y + 0.14, 0.18, 0.08, { rows: 6 });
  else { b.lathe(x, y + 0.05, 0.18, [[0.04, 0], [0.09, 0.14]], { n: 10 }); b.lathe(x, y + 0.05, 0.18, [[0.09, 0.14], [0.04, 0]], { n: 10 }); }
  b.use(keep); b.col = col;
  return b.world(x, y + 0.14, 0.25);
}
// A shaded table lamp. Returns the world position of its glow.
export function tableLamp(b, x, y, z, o = {}) {
  const s = o.s || 1, keep = b.mat, col = b.col;
  b.use(o.mat || 'brass'); b.lathe(x, y, z, [[0.09 * s, 0], [0.09 * s, 0.02 * s], [0.03 * s, 0.06 * s], [0.06 * s, 0.16 * s], [0.02 * s, 0.28 * s], [0.012 * s, 0.36 * s]], { n: 12 });
  if (o.glow === false) b.use('fabric'); else b.glow(o.glow || 0xffb870, o.k || 1.6);
  b.lathe(x, y + 0.3 * s, z, [[0.17 * s, 0], [0.1 * s, 0.2 * s]], { n: 16 }); b.lathe(x, y + 0.3 * s, z, [[0.1 * s, 0.2 * s], [0.17 * s, 0]], { n: 16 });
  b.use(keep); b.col = col;
  return b.world(x, y + 0.4 * s, z);
}
// A ceiling rose and a hanging bowl light.
export function bowlLight(b, x, top, z, o = {}) {
  const r = o.r || 0.25, y = top - (o.drop ?? 0.4), keep = b.mat, col = b.col;
  b.use(o.mat || 'brass'); b.cyl(x, y + 0.05, z, 0.012, top - y - 0.05, { n: 6 }); b.lathe(x, top - 0.06, z, [[0.02, 0], [0.1, 0.04], [0.12, 0.06]], { n: 12 });
  b.torus(x, y + 0.06, z, r, 0.015, { n: 20, m: 4 });
  b.glow(o.glow || 0xffd0a0, o.k || 2); b.ball(x, y + 0.06, z, r, { from: -1, to: 0, sy: 0.55, rows: 5, n: 20 });
  b.use(keep); b.col = col;
  return b.world(x, y - 0.1, z);
}
export function rose(b, x, y, z, r = 0.4) { b.lathe(x, y, z, [[0, -r * 0.12], [r * 0.15, -r * 0.1], [r * 0.25, -r * 0.04], [r * 0.5, -r * 0.06], [r * 0.6, -r * 0.02], [r * 0.85, -r * 0.05], [r, 0]], { n: 32 }); }
// A vent grille on the wall.
export function vent(b, x, y, w = 0.4, h = 0.25, mat = 'iron') {
  b.use('void'); b.face(x, y, 0.005, w, h);
  b.use(mat); framed(b, 'void', null, x, y, 0, w, h, { t: 0.03, d: 0.02 });
  for (let i = 1; i < h / 0.03; i++) b.box(x, y - h / 2 + i * 0.03, 0.012, w, 0.012, 0.02, { bev: 0 });
}
export function lightSwitch(b, x, y = 1.3) { b.use('porcelain'); b.box(x, y, 0.006, 0.08, 0.12, 0.012); b.use('void'); b.box(x, y + 0.05, 0.016, 0.012, 0.025, 0.015, { bev: 0 }); }

// ---------------------------------------------------------------- furniture drawn by hand
// A plain table with turned or square legs.
export function table(b, w, d, h = 0.76, o = {}) {
  const t = o.t || 0.04, l = o.leg || 0.06;
  b.use(o.mat || 'wood'); b.box(0, h - t, 0, w, t, d);
  b.box(0, h - t - 0.1, 0, w - 0.1, 0.1, d - 0.1, { skip: 't' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.08), z = sz * (d / 2 - 0.08);
    if (o.turned && b.level > 0) b.lathe(x, 0, z, [[l * 0.35, 0], [l * 0.5, 0.05], [l * 0.35, 0.12], [l * 0.6, h * 0.55], [l * 0.35, h * 0.7], [l * 0.55, h - 0.16], [l * 0.55, h - t]], { n: 8 });
    else b.box(x, 0, z, l, h - t, l, { skip: 'tb' });
  }
}
// A cloth thrown over a table top.
export function cloth(b, w, d, h, drop = 0.3, o = {}) {
  const y = h + 0.006, n = b.level > 1 ? 1 : 0.5;
  b.flat(0, y, 0, w, d, { uv: [0, 0, w, d] });
  const side = (L, ox, oz, yaw, ph) => b.at(ox, 0, oz, yaw, () => b.grid(Math.max(4, Math.round(L * 14 * n)), 3, (u, v) => {
    const f = Math.sin(u * L * 22 + ph) * 0.5 + Math.sin(u * L * 9 + ph * 2) * 0.5, k = 1 - v, edge = Math.min(u, 1 - u) * L;
    const corner = Math.max(0, 1 - edge / 0.25);
    return [(u - 0.5) * (L + k * 0.04), y - k * (drop + corner * drop * 0.4), 0.004 + k * (0.02 + f * 0.015), 0.85 + 0.15 * f * k + 0.15 * v, u * L, v * drop];
  }));
  if (o.sides !== 'z') { side(w, 0, d / 2, 0, 0); side(w, 0, -d / 2, PI, 2); }
  if (o.sides !== 'x') { if (o.only !== -1) side(d, w / 2, 0, PI / 2, 4); if (o.only !== 1) side(d, -w / 2, 0, -PI / 2, 6); }
}
// Open shelving against a wall; calls fill(x, y, z, w, gap, i) for each shelf.
export function shelves(b, x, w, h, d, n, fillFn, o = {}) {
  const m = o.mat || 'wood', y0 = o.y || 0;
  b.use(m);
  for (const s of [-1, 1]) b.box(x + s * w / 2, y0, d / 2, 0.03, h, d);
  if (o.back !== false) b.box(x, y0, 0.01, w, h, 0.02, { bev: 0 });
  for (let i = 0; i <= n; i++) {
    const y = y0 + (o.base ?? 0.08) + i * (h - (o.base ?? 0.08) - 0.03) / n;
    b.use(m); b.box(x, y, d / 2, w, 0.03, d);
    if (i < n && fillFn) fillFn(x, y + 0.03, d / 2, w - 0.06, (h - 0.1) / n - 0.04, i);
  }
}
export function crate(b, x, y, z, s = 0.6, yaw = 0, mat = 'wood') {
  b.at(x, y, z, yaw, () => {
    b.use(mat); b.box(0, 0.01, 0, s * 0.96, s * 0.96, s * 0.96, { bev: 0 });
    if (b.level < 1) return;
    for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * PI / 2, () => { for (const e of [-1, 1]) b.box(e * s * 0.44, 0, s * 0.49, s * 0.12, s, 0.025, { bev: 0 }); for (const e of [0, s * 0.88]) b.box(0, e, s * 0.49, s * 0.76, s * 0.12, 0.025, { bev: 0 }); b.beam([-s * 0.38, s * 0.12, s * 0.49], [s * 0.38, s * 0.88, s * 0.49], s * 0.1, 0.02, { bev: 0 }); });
  });
}
// Moulded rectangular frames on a wall (boiserie).
export function boiserie(b, x, y, w, h, o = {}) {
  const t = o.t || 0.04, d = o.d || 0.02, z = o.z || 0;
  const sec = [[t / 2, 0], [t * 0.2, d], [-t * 0.2, d], [-t / 2, 0]];
  const W = w / 2, c = o.cut || 0;
  const P = c ? [[x - W + c, y], [x - W + c, y + c], [x - W, y + c], [x - W, y + h - c], [x - W + c, y + h - c], [x - W + c, y + h], [x + W - c, y + h], [x + W - c, y + h - c], [x + W, y + h - c], [x + W, y + c], [x + W - c, y + c], [x + W - c, y]] : [[x - W, y], [x - W, y + h], [x + W, y + h], [x + W, y]];
  if (b.level < 1) { for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; b.beam([p[0], p[1], z + d / 2], [q[0], q[1], z + d / 2], t, d, { bev: 0 }); } return; }
  const mid = [(P[0][0] + P[P.length - 1][0]) / 2, P[0][1]];
  b.sweep([mid, ...P, mid].map(p => [p[0], p[1], z]), sec, { up: [0, 0, 1], mitre: true });
}
// A fluted pilaster on the wall in the current frame.
export function pilaster(b, x, w, h, o = {}) {
  const d = o.d || 0.08, base = o.base ?? 0.5, cap = o.cap ?? w * 0.7;
  b.box(x, 0, d * 0.7, w * 1.2, base, d * 1.4, { skip: 'kb' }); b.box(x, base, d * 0.6, w * 1.1, 0.08, d * 1.2, { skip: 'k' });
  const y0 = base + 0.08, y1 = h - cap;
  b.box(x, y0, d * 0.4, w, y1 - y0, d * 0.8, { skip: 'ktb', bev: 0 });
  if (b.level > 0) { const n = o.flutes || 5; for (let i = 0; i <= n; i++) b.box(x - w / 2 + 0.015 + i * (w - 0.03) / n, y0 + 0.1, d * 0.9, (w / n) * 0.4, y1 - y0 - 0.2, d * 0.25, { bev: 0.006, skip: 'k' }); }
  b.box(x, y1, d * 0.55, w * 1.08, 0.06, d * 1.1, { skip: 'k' });
  b.quad([x - w / 2, y1 + 0.06, d], [x + w / 2, y1 + 0.06, d], [x + w * 0.62, h - 0.1, d * 1.6], [x - w * 0.62, h - 0.1, d * 1.6]);
  for (const s of [-1, 1]) { b.quad([x + s * w / 2, y1 + 0.06, d], [x + s * w / 2, y1 + 0.06, 0], [x + s * w * 0.62, h - 0.1, 0], [x + s * w * 0.62, h - 0.1, d * 1.6], { n: [s, -0.2, 0] }); b.ball(x + s * w * 0.5, h - 0.16, d * 1.5, w * 0.14, { rows: 3, n: 8 }); }
  b.box(x, h - 0.1, d * 0.9, w * 1.35, 0.1, d * 1.8, { skip: 'k' });
}
// Dentils under a cornice.
export function dentils(b, L, y, s = 0.06) { if (b.level < 2) return; for (let x = -L / 2 + s; x < L / 2; x += s * 2) b.box(x, y, s / 2, s, s * 1.3, s, { bev: 0, skip: 'kt' }); }

// Common materials for rooms. `more` adds or overrides.
export function roomPalette(S, more = {}) {
  S.palette({
    wood: 'wood', woodDark: 'woodDark', brass: ['brass', { grime: 0.5 }], iron: ['iron', 0x3a3a38], chrome: 'chrome', porcelain: 'porcelain', rubber: 'rubber',
    fabric: ['fabric', 0x8a8070], paper: 'paper', glass: 'glass', glassFrosted: 'glassFrosted', void: ['matte', 0x050505], blind: ['matte', 0xb8ae94],
    drape: ['fabric', 0x6a2a22, { side: 'double', sheen: 0.8, trans: 0.3 }], ...more,
  });
}
// Scattered wear on a floor and its walls.
export function wearRoom(S, R, h, o = {}) {
  const r = S.r, [x0, z0, x1, z1] = R, y = o.y || 0;
  for (let i = 0; i < (o.floor ?? 6); i++) S.decal(r.pick(o.kinds || ['stain', 'grime', 'scuff']), r.range(x0 + 0.4, x1 - 0.4), y + 0.004, r.range(z0 + 0.4, z1 - 0.4), r.range(0.6, 1.6), { opacity: o.a ?? 0.7 });
  for (let i = 0; i < (o.walls ?? 6); i++) {
    const s = r.pick(o.sides || ['n', 's', 'e', 'w']), [, , yaw, L] = wallFrame(R, s), kind = r.pick(o.wallKinds || ['stain', 'crack', 'leak', 'grime']);
    const p = wallPt(R, s, r.range(-L / 2 + 0.5, L / 2 - 0.5), y + (kind === 'leak' ? h - 0.8 : r.range(0.5, h - 0.6)), 0.004);
    S.decal(kind, p[0], p[1], p[2], r.range(0.7, 1.5), { n: [Math.sin(yaw), 0, Math.cos(yaw)], opacity: o.a ?? 0.7 });
  }
}
// Props gathered for one set: list of [id, x, y, z, yaw, opts].
export function furnish(S, list, base = {}) { return list.map(([id, x, y, z, yaw = 0, o = {}]) => S.prop(id, x, y, z, yaw, { ...base, ...o })); }
export { onWall, wallPt, wallFrame };
