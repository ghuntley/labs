// Pieces shared between sets.
import * as THREE from '../gfx/three.js';
import { tree, pine, deadTree, bush, tuft, fern, rock, rockGeo, terrain, fbm2, palm, broadleaf, card } from '../gfx/nature.js';
import { Fleet, model } from '../gfx/models.js';
import { U, TEX, FOG_GLSL, patch } from '../gfx/mats.js';
import { COMMON } from '../gfx/glsl.js';
import { smooth, rng, clamp, damp } from '../util.js';
import * as O from '../orbit.js';
import { windowOn } from './interiors_kit.js';
import { plant } from '../gfx/exteriors_flora.js';
import { defer } from '../gfx/exteriors_assets.js';
import { Path, range } from '../gfx/exteriors_land.js';

export { THREE, tree, pine, deadTree, bush, tuft, fern, rock, rockGeo, terrain, fbm2, palm, broadleaf, card, Fleet, model, smooth, rng, clamp, damp, U, TEX, O };
export const PI = Math.PI, N = PI, S_ = 0, E = PI / 2, W = -PI / 2;
export const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export const win = (at, w = 2, y0 = 0.9, y1 = 2.5, o) => ({ at, w, y0, y1, ...o });
export const gap = (at, w = 1.4, y1 = 2.4) => ({ at, w, y0: 0, y1 });
export const row = (n, from, step, w, y0, y1, o) => Array.from({ length: n }, (_, i) => win(from + i * step, w, y0, y1, o));

// Things that rise into view.
export const rise = (depth = 60) => ({ anim: (v, g) => { g.position.y = -(1 - v * v * (3 - 2 * v)) * depth; }, rate: 0.5 });

// Trees strewn over a rectangle. `kind` is 'tree', 'pine', 'mixed', 'dead', 'palm', a species name or a list of them.
export function woods(S, n, x0, z0, x1, z1, { avoid, kind = 'mixed', s = 1, ground = () => 0, tint, solid = true, seed = 3, far = 60, cx = 0, cz = 0, near = 28, turn, budget = 40, vary = 0.25 } = {}) {
  const R = rng(seed), k = S.k, m = Math.round(n * (S.dry ? 1 : Math.max(0.6, S.dens))), list = [];
  for (let i = 0; i < n; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), sc = s * R.range(1.05 - vary, 1.05 + vary), pick = R();
    if (avoid?.(x, z)) continue;
    const inside = S.L.zoneAt(x, z, 1);
    if (inside && solid) S.solid(x, z, 0.6 * sc, 0.6 * sc);
    if (S.dry || (i >= m && !inside)) continue;
    list.push({ x, z, sc, pick, d: Math.hypot(x - cx, z - cz), i });
  }
  if (S.dry) return;
  const grow = () => {
    list.sort((a, b) => a.d - b.d);
    const cap = k.lo ? budget * 0.4 : budget;
    list.forEach(({ x, z, sc, pick, d, i }, j) => {
      const T = rng(seed * 7919 + i), y = ground(x, z);
      k.lod = d > far || far === 0 ? 3 : d < near && j < cap ? 0 : j < cap * 4 ? 1 : 2;
      if (far > 0 && k.lod === 2 && j > cap * 8) k.lod = 3;
      const kd = Array.isArray(kind) ? kind[Math.floor(pick * kind.length)] : kind === 'mixed' ? (pick < 0.55 ? 'pine' : 'tree') : kind;
      if (kd === 'pine') pine(k, T, x, z, sc, y, tint);
      else if (kd === 'dead') deadTree(k, T, x, z, sc, y);
      else if (kd === 'palm') palm(k, T, x, z, sc, y);
      else if (kd === 'tree') tree(k, T, x, z, sc * 1.3, y, tint);
      else plant(k, kd, x, y - 0.1 * sc, z, { s: sc, R: T, tint, lod: k.lod, turn: typeof turn === 'function' ? turn(T, kd, x, z) : turn });
    });
    k.lod = undefined;
  };
  if (S.land?.o.shape) defer(k, grow, 1); else grow();
}
export function undergrowth(S, n, x0, z0, x1, z1, { avoid, ground = () => 0, kinds = ['tuft', 'fern', 'bush'], tint, seed = 9, s = 1 } = {}) {
  if (S.dry) return;
  const R = rng(seed), k = S.k;
  for (let i = 0; i < n * S.dens; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), kd = R.pick(kinds), sc = s * R.range(0.7, 1.4);
    if (avoid?.(x, z)) continue;
    const y = ground(x, z);
    if (kd === 'tuft') tuft(k, R, x, z, sc, y, tint); else if (kd === 'fern') fern(k, R, x, z, sc, y, tint); else if (kd === 'broad') broadleaf(k, R, x, z, sc, y);
    else if (kd === 'rock') rock(k, R, x, y, z, sc * 0.5); else bush(k, R, x, z, sc, y, tint);
  }
}
// Flat play area with hills rising around it.
export const basin = (r0, r1, amp, f = 0.01, cx = 0, cz = 0) => (x, z) => { const d = Math.hypot(x - cx, z - cz); return smooth(r0, r1, d) * amp * (0.3 + fbm2(x * f, z * f)); };

// A strip of road or path following the ground.
export function ribbon(S, mat, c, pts, w, ground = () => 0, lift = 0.03) {
  if (S.dry) return;
  const L = S.k.adopted?.[0];
  if (L && !S.barren && ['path', 'gravel', 'dirt'].includes(mat)) { L.paths.push({ mat, path: new Path(pts, w), plain: () => strip(S, mat, c, pts, w, ground, lift) }); return; }
  strip(S, mat, c, pts, w, ground, lift);
}
function strip(S, mat, c, pts, w, ground, lift) {
  const k = S.k, curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), len = curve.getLength(), n = Math.ceil(len / 3);
  const was = k.ground; k.ground = true;
  const b = k.begin(mat, pts[0][0], pts[0][1], c), base = b.k;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
    for (const s of [-1, 1]) { const x = p.x - t.z * w / 2 * s, z = p.z + t.x * w / 2 * s; k.vert(b, x, ground(x, z) + lift, z, 0, 1, 0, (s + 1) / 2 * w / 4, i * 3 / 4, k._c); }
    if (i) { const q = base + i * 2; b.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
  }
  k.ground = was;
}

// Concrete office or industrial block.
export function block(S, x, z, w, d, h, { a = 0, style = 0, c = 0x9a9890, y = 0, solid = true, mat } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return;
  const k = S.k;
  k.at(x, y, z, a, () => {
    k.box(mat || 'fac' + style, c, 0, 0, 0, w, h, d, { top: 'concrete', topC: 0x555555 });
    k.box('concrete', 0x888888, 0, h, 0, w + 0.3, 0.5, d + 0.3);
    k.box('concrete', 0x777777, 0, 0, 0, w + 0.2, 0.6, d + 0.2);
    if (h > 6) { k.box('steel', 0x888888, w * 0.2, h + 0.5, 0, 3, 1.8, 2.5); k.box('steel', 0x777777, -w * 0.25, h + 0.5, d * 0.2, 2, 1.2, 2); }
    if (!k.lo && h > 4 && S.L.scale === 1) {
      // plant on the roof and bands on the walls break the outline
      const D = rng(Math.round(x * 7 + z * 13 + h) + 99), top = h + 0.5;
      for (let i = 0, n = D.int(2, 5); i < n; i++) {
        const px = D.range(-w * 0.4, w * 0.4), pz = D.range(-d * 0.4, d * 0.4), q = D();
        if (q < 0.35) { const r = D.range(0.2, 0.5), t = D.range(1, 3); k.cyl('steel', 0x808080, px, top, pz, r, t); k.cyl('metal', 0x666666, px, top + t + 0.1, pz, r * 1.5, r, { r2: 0.05 }); }
        else if (q < 0.6) { k.box('concrete', 0x808080, px, top, pz, D.range(2, 4), D.range(0.6, 1.4), D.range(1.5, 3)); }
        else if (q < 0.8) { k.rod('metal', 0x666666, [px, top, pz], [px, top + D.range(4, 9), pz], 0.06, 5); }
        else { k.cyl('steel', 0x8a8478, px, top + 1.5, pz, 1.3, 2.4, { n: 14 }); k.cyl('steel', 0x6a665e, px, top + 3.9, pz, 1.4, 0.8, { r2: 0.1, n: 14 }); for (const [i2, j2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.rod('metal', 0x444444, [px + i2, top, pz + j2], [px + i2 * 0.9, top + 1.6, pz + j2 * 0.9], 0.07, 4); }
      }
      if (!mat) for (let y = 3.6 * (style === 2 ? 0.89 : 1); y < h - 1; y += style === 2 ? 6.4 : 7.2) k.box('concrete', 0x8a8884, 0, y, 0, w + 0.24, 0.22, d + 0.24, { skip: '' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('concrete', 0x84827e, sx * w / 2, 0.6, sz * d / 2, 0.4, h - 0.6, 0.4, { skip: 'bt' });
    }
  });
}
// Plant and openings on the face of an industrial block that looks toward the road.
export function works(S, x, z, d, h, a, seed, lit = 0.4) {
  if (S.dry) return;
  const R = rng(seed), k = S.k, n = Math.max(2, Math.round(d / 6)), bay = d / n;
  k.at(x, 0, z, a, () => {
    for (let i = 0; i <= n; i++) k.box('concrete', 0x6e6e6c, -d / 2 + i * bay, 0, 0.25, 0.7, h, 0.5, { skip: 'bk' });
    k.box('concrete', 0x777775, 0, 5.2, 0.2, d, 0.5, 0.4, { skip: 'k' });
    for (let i = 0; i < n; i++) {
      const u = -d / 2 + (i + 0.5) * bay, r = R();
      if (r < 0.4) { k.panel('corrugated', 0x5a6068, u, 0, 0.05, bay * 0.7, 4.4); k.box('satin', 0x333333, u, 4.4, 0.2, bay * 0.76, 0.5, 0.4, { skip: 'k' }); k.box(3, 0xffc890, u, 4.95, 0.3, 0.8, 0.15, 0.2, { skip: 'k' }); }
      else if (r < 0.65) { k.panel('satin', 0x3a4048, u - 1, 0, 0.05, 1.2, 2.3); k.box('concrete', 0x777777, u - 1, 2.6, 0.6, 2.2, 0.15, 1.2, { skip: 'k' }); k.box(2, 0x60ff90, u - 1, 2.35, 0.08, 0.5, 0.18, 0.06, { skip: 'k' }); }
      else { k.box('steel', 0x808488, u, 0, 0.7, bay * 0.6, 2.4, 1.3, { skip: 'bk' }); for (let j = 0; j < 4; j++) k.panel('matte', 0x1a1a1a, u, 0.5 + j * 0.4, 1.36, bay * 0.5, 0.2); }
      for (let y = 7; y < h - 2.5; y += 4.5) {
        const on = R() < lit; k.box('satin', 0x2a2c30, u, y - 0.1, 0.08, bay * 0.72, 1.5, 0.16, { skip: 'k' });
        k.panel(on ? 1.4 : 'glass', on ? R.pick([0xffd8a0, 0xc8e0ff, 0xffe8c8]) : 0x303840, u, y, 0.17, bay * 0.66, 1.3);
        for (const o of [-1, 0, 1]) k.panel('matte', 0x1c1c1e, u + o * bay * 0.17, y, 0.19, 0.1, 1.3);
      }
    }
    const px = -d / 2 + bay * (1 + R.int(0, n - 2)) + 0.9;
    k.rod('steel', 0x8a8a88, [px, 0, 0.7], [px, h + 1, 0.7], 0.35, 8); k.rod('rust', 0x8a6a5a, [px + 0.8, 0, 0.6], [px + 0.8, h * 0.7, 0.6], 0.22, 6);
    k.rod('steel', 0x7a7e80, [-d / 2, 6.2, 0.8], [d / 2, 6.2, 0.8], 0.25, 6);
    if (h > 14) { k.cyl('steel', 0x666666, d * 0.3, h, -4, 0.2, 12, { r2: 0.08 }); k.box(6, 0xff2010, d * 0.3, h + 12, -4, 0.5, 0.5, 0.5, { skip: '' }); }
  });
}
export function skyline(S, cx, cz, r0, r1, n, { y = 0, h0 = 15, h1 = 80, arc = [-PI, PI], seed = 5 } = {}) {
  if (S.dry) return; const R = rng(seed);
  for (let i = 0; i < n; i++) { const a = R.range(...arc), r = R.range(r0, r1), w = R.range(14, 34); const m = 'fac' + R.int(0, 2), c = R.pick([0x9a948a, 0x7a8088, 0xb0a898, 0x60666e, 0x8a7a6a]), h = R.range(h0, h1), d = w * R.range(0.7, 1.3), ry = R() * 0.3, X = cx + Math.sin(a) * r, Z = cz + Math.cos(a) * r;
    S.k.box(m, c, X, y, Z, w, h, d, { ry });
    if (S.k.lo) continue;
    const q = (i * 0.618) % 1; // setbacks, crowns and masts
    if (q < 0.4) S.k.box(m, c, X, y + h, Z, w * 0.6, h * 0.18, d * 0.6, { ry });
    else if (q < 0.6) { S.k.box('concrete', 0x555555, X, y + h, Z, w * 0.4, h * 0.08, d * 0.4, { ry, raw: true }); S.k.cyl('concrete', 0x555555, X, y + h, Z, w * 0.03, h * 0.35, { r2: 0.1, n: 5 }); }
    else if (q < 0.8) S.k.box('concrete', 0x666666, X, y + h, Z, w + 1.5, 1.5, d + 1.5, { ry, raw: true }); }
}
export function fenceRun(S, x0, z0, x1, z1, solid = true) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4)), a = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; S.prop('fence', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, a, undefined, { solid: false }); }
  if (solid) S.solid((x0 + x1) / 2, (z0 + z1) / 2, len, 0.3, a);
}
export function streetlamp(S, x, z, a, on = true, c = 0xffb070) {
  S.prop('lamp', x, z, a, undefined, { solid: false, glow: on ? 1.5 : 0 }); S.solid(x, z, 0.3, 0.3);
  if (on) S.light(x + Math.sin(a) * 1.5, 5.8, z + Math.cos(a) * 1.5, c, 13, 1.3, { p: 45 });
}
// Shaft of light.
export function shaft(S, a, b, w, c = 0xfff0d0, gain = 0.08) { S.tick((dt, t, cam, fx) => fx?.beam(a[0], a[1], a[2], b[0], b[1], b[2], w, c, gain, 2)); }
export function motes(S, x0, y0, z0, x1, y1, z1, c = 0xffe8c0, rate = 6, size = 0.012) {
  const R = rng(21);
  S.tick((dt, t, cam, fx) => { if (fx && R() < dt * rate * fx.k) fx.emit({ x: R.range(x0, x1), y: R.range(y0, y1), z: R.range(z0, z1), vx: R.range(-0.05, 0.05), vy: R.range(-0.03, 0.05), vz: R.range(-0.05, 0.05), life: 6, size, col: c, gain: 1.5, a: 0.6, fadeIn: 0.3 }); });
}
export function smoke(S, x, y, z, { size = 0.4, rate = 3, col = 0x888888, a = 0.25, life = 4, up = 0.8 } = {}) {
  const R = rng(8); let first = true;
  const one = (fx, age) => {
    const p = fx.emit({ add: false, kind: 1, x: x + R.range(-0.2, 0.2) * size, y, z: z + R.range(-0.2, 0.2) * size, vx: R.range(-0.1, 0.3) * Math.max(1, size * 0.5), vy: up * R.range(0.85, 1.15), vz: R.range(-0.1, 0.1), life: life * R.range(0.85, 1.15), size: size * R.range(0.85, 1.2), grow: 4, col, a: Math.min(1, a * 1.2), fadeIn: 0.15, wind: 0.6 });
    if (p && age) { p.t = age * p.life; p.x += (p.vx + 0.3) * p.t; p.y += p.vy * p.t; }
  };
  S.tick((dt, t, cam, fx) => {
    if (!fx) return;
    if (first) { first = false; const n = Math.min(24, rate * life); for (let i = 0; i < n; i++) one(fx, (i + 0.5) / n); }
    for (let n = dt * rate + R(); n > 1; n--) one(fx, 0);
  });
}

// ---------------------------------------------------------------- rooms
// A framed window laid on a wall, showing a view chosen to suit the colour of its light.
export function pane(S, x, y, z, w, h, a, c, gain = 1, blinds = 0) {
  if (S.dry) return;
  S.windows.push({ x, y, z, w, h, a, c, fake: true, floor: 0 });
  const R = (c >> 16) & 255, B = c & 255, dim = Math.max(R, B) < 0xd0 && B > R;
  const name = S.viewName || (S.id.startsWith('rc') ? (dim ? 'peak' : 'ridges') : dim ? 'citynight' : R > B + 60 ? 'ridges' : 'compound');
  windowOn(S, x, y, z, w, h, a, name, { gain: Math.min(1.6, 0.6 + gain), blinds, style: 'wood' });
}
export function wallPane(S, r, s, at, y, w, h, c, gain = 1, blinds = 0, light = 1) {
  const [x, z, a] = S.side(r, s, at); pane(S, x, y, z, w, h, a, c, gain, blinds);
  if (light) { const [X, Z] = S.side(r, s, at, 1.2); S.light(X, y + h / 2, Z, c, 7, light, { p: 7 * light }); }
}
// A doorway people come and go by.
export function entry(S, r, s, at, { c, label, name = 'door', to = 2.2, side = 0 } = {}) {
  const d = S.door(r, s, at, c, label);
  S.mark(name, d.x, d.z, d.a, { to: to ? name + 'In' : undefined });
  if (to) { const [x, z] = S.side(r, s, at + side, to); S.mark(name + 'In', x, z); }
  if (!S.L.spots.exitFor) S.mark('exitFor', d.x, d.z, d.a + PI);
  return d;
}
// A spot on a wall, with a picture.
export function hung(S, r, s, at, y, kind, w, name, o = { frame: 0x2a2420 }) {
  S.wallPic(r, s, at, y, kind, w, o);
  if (name) { const [x, z] = S.side(r, s, at, 0.15); return S.spot(name, x, z, y, { r: o.r }); }
}
// Something to examine lying on a surface.
export function item(S, name, what, x, y, z, a = 0, c, o = {}) { if (what) S.on(what, x, y, z, a, c, o); return S.spot(name, x, z, y - S.L.ground(x, z) + 0.1, o.r ? { r: o.r } : {}); }
// The plane on which a chain of reasoning or an experiment is drawn.
export function frame(S, name, x, y, z, w = 1.6, h = 1, a = PI, o = {}) { return S.spot(name, x, z, y - S.L.ground(x, z), { frame: [x, y, z, w, h, a], ...o }); }
export function beams(S, r, every = 2, c = 0x8a6a50, mat = 'wood') {
  if (S.dry) return; const alongZ = r.d >= r.w, L = alongZ ? r.d : r.w;
  for (let t = every / 2; t < L; t += every) S.k.box(mat, c, alongZ ? r.cx : r.x0 + t, r.y + r.h - 0.22, alongZ ? r.z0 + t : r.cz, alongZ ? r.w : 0.18, 0.22, alongZ ? 0.18 : r.d, { skip: 't' });
}
export function fire(S, x, y, z, s = 1, { r = 9, p = 14, c = 0xff8a40, when, far = 90, ...look } = {}) {
  const L = S.light(x, y + 0.6 * s, z, c, r, 1.3, { p, fl: 1 });
  S.tick((dt, t, cam, fx, g) => { if (!fx || (when && !when(g))) return; if (Math.abs(cam.position.x - x) + Math.abs(cam.position.z - z) < far) { fx.fire(x, y, z, s, dt, look); fx.sprite(x, y + 0.5 * s, z, 1.6 * s, c, 0.16 + Math.sin(t * 11 + x) * 0.03 + Math.sin(t * 6.3 + z) * 0.03); } });
  return L;
}
export function brazier(S, x, z, o = {}) { S.prop('brazier', x, z, 0, undefined, { y: o.y || 0 }); return fire(S, x, (o.y || 0) + 1.2, z, 0.8, o); }
export function glowAt(S, x, y, z, size, c, gain = 1, when) { S.tick((dt, t, cam, fx, g) => { const k = when ? +when(g, t) : 1; if (fx && k > 0.01) fx.sprite(x, y, z, size, c, gain * k); }); }
export function outside(S, { y = -0.3, avoid, n = 80, r = 70, mat = 'grass', c = 0x9aa890, kind = 'mixed' } = {}) {
  if (S.dry) return;
  S.k.floor(mat, c, 0, y, 0, 800, 800);
  if (n) woods(S, n, -r, -r, r, r, { avoid, ground: () => y, solid: false, far: 50, kind });
}
export function cityView(S, y = -18, o = {}) { if (S.dry) return; S.k.floor('asphalt', 0x777777, 0, y, 0, 1600, 1600); skyline(S, 0, 0, 60, 450, 70, { y, h0: 15, h1: 70, ...o }); }

// ---------------------------------------------------------------- people in the background
export const CIV = ['civm', 'civf', 'civm2', 'civf2'];
// A few fully animated figures near the action and many lighter copies of the same people beyond.
// `kind` fills the distance with a plain model instead.
export function crowd(S, n, x0, z0, x1, z1, { at = [0, 0], bodies = CIV, real = 6, cols = [0x4a4a50], avoid, clips = ['idle', 'idle2', 'listen', 'crossed'], seed = 5, kind, cheer = 0, layer, y = 0, a, near, stances, raised = ['cheer'], dye, gap = 0.7 } = {}) {
  const R = rng(seed), pts = [];
  for (let i = 0; i < n * 4 && pts.length < n; i++) { const x = R.range(x0, x1), z = R.range(z0, z1); if (avoid?.(x, z) || pts.some(p => Math.abs(p[0] - x) < gap && Math.abs(p[1] - z) < gap)) continue; pts.push([x, z]); }
  const ref = near ? { x: near[0], z: near[1] } : S.L.spots.start || { x: at[0], z: at[1] };
  pts.sort((p, q) => Math.hypot(p[0] - ref.x, p[1] - ref.z) - Math.hypot(q[0] - ref.x, q[1] - ref.z));
  let C = null;
  if (!kind) {
    S.L.crowd = [...new Set([...(S.L.crowd || []), ...bodies])];
    if (!S.dry) (S.crowds ||= []).push(C = { people: [], bodies, stances, raised, dye, inside: S.inside, shadow: !S.inside });
  }
  pts.forEach(([x, z], i) => {
    const f = (a ?? face(x, z, at[0], at[1])) + R.range(-0.25, 0.25), up = R() < cheer, c = R.pick(cols), s = R.range(0.95, 1.04), b = R.pick(bodies), clip = R.pick(clips);
    const Y = typeof y === 'function' ? y(x, z) : y;
    if (i < real) S.extra(b, x, z, f, up ? 'idle' : clip, { y: Y, layer, keep: false, raise: up ? raised[i % raised.length] : undefined });
    else if (C) C.people.push({ x, y: Y, z, a: f, s, up });
    else if (!S.dry && (i % 3 === 0 || S.dens > 0.5 || i % 2)) S.prop(kind, x, z, f, c, { y: Y, s, solid: false, shadow: i < 60 });
  });
  return pts;
}

// ---------------------------------------------------------------- architecture
// A swept roof with upturned eaves.
export function eave(S, x, y, z, w, d, h, { c = 0x6a6e70, mat = 'roof', a = 0, lift = 0.5, ridge = 0.5, trim = 0x3a3a3a } = {}) {
  if (S.dry) return; const k = S.k, n = k.lo ? 4 : 8, m = k.lo ? 4 : 10;
  const rw = Math.max(0.1, w / 2 - d / 2 * (1 - ridge * 0.6));
  k.at(x, y, z, a, () => {
    const P = (u, v, side) => { // u -1..1 along the eave, v 0 eave .. 1 ridge
      const hw = w / 2 + (rw - w / 2) * v, hd = d / 2 * (1 - v);
      const yy = h * (v ** 1.6) + lift * Math.abs(u) ** 3 * (1 - v) ** 2;
      return side === 0 ? [u * hw, yy, hd] : side === 1 ? [-u * hw, yy, -hd] : side === 2 ? [hw, yy, -u * hd] : [-hw, yy, u * hd];
    };
    for (let s = 0; s < 4; s++) for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const u0 = i / m * 2 - 1, u1 = (i + 1) / m * 2 - 1, v0 = j / n, v1 = Math.min(0.995, (j + 1) / n), L = (s < 2 ? w : d) / 4;
      k.quiet = true; k.quad(mat, c, P(u0, v0, s), P(u1, v0, s), P(u1, v1, s), P(u0, v1, s), [u0 * L / 2, -v0 * d / 6, u1 * L / 2, -v0 * d / 6, u1 * L / 2, -v1 * d / 6, u0 * L / 2, -v1 * d / 6]); k.quiet = false;
      if (j === 0) { const A = P(u0, 0, s), B = P(u1, 0, s); k.quad('matte', 0x2a1a14, [A[0], A[1] - 0.12, A[2]], [B[0], B[1] - 0.12, B[2]], B, A); k.quad('matte', 0x2a1a14, [B[0], B[1] - 0.12, B[2]], [A[0], A[1] - 0.12, A[2]], [A[0] * 0.8, 0.1, A[2] * 0.8], [B[0] * 0.8, 0.1, B[2] * 0.8]); }
    }
    k.box('satin', trim, 0, h - 0.1, 0, rw * 2 + 0.3, 0.35 * Math.max(1, h / 3), 0.3 * Math.max(1, h / 3), { skip: '' });
    for (const s of [-1, 1]) k.box('satin', trim, s * rw, h, 0, 0.3 * Math.max(1, h / 3), 0.7 * Math.max(1, h / 3), 0.35 * Math.max(1, h / 3), { rz: -s * 0.3 });
    if (!k.lo) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let j = 0; j < n; j++) { const A = P(1, j / n, 0), B = P(1, (j + 1) / n, 0); k.rod('satin', trim, [A[0] * sx, A[1] + 0.06, A[2] * sz], [B[0] * sx, B[1] + 0.06, B[2] * sz], 0.08 * Math.max(1, h / 3), 4); }
  });
}
// A hall on a stone terrace with red columns.
export function hall(S, x, z, a, { w = 16, d = 9, h = 5, y = 0, base = 1, wall = 0x8a2a20, col = 0x8a1c14, roof = 0x6a6e70, trim = 0x3a3a3a, tiers = 1, solid = true, lit = false, open = false } = {}) {
  if (solid) S.solid(x, z, w + 2, d + 2, a);
  if (S.dry) return; const k = S.k;
  k.at(x, y, z, a, () => {
    k.box('block', 0xb0aca4, 0, -1, 0, w + 3, base + 1, d + 3);
    for (let i = 0; i < 5; i++) k.box('block', 0xa8a49c, 0, -0.2, d / 2 + 1.5 + (5 - i) * 0.3, w * 0.3, 0.2 + base * (i + 1) / 6, 0.3);
    k.box('plaster', wall, 0, base, -0.6, w - 1, h, d - 2);
    const n = Math.max(3, Math.round(w / 3.4) | 1);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const px = -w / 2 + i * w / n; k.cyl('satin', col, px, base, s * d / 2, 0.26, h, { n: 12 }); k.cyl('concrete', 0xaaaaaa, px, base, s * d / 2, 0.36, 0.25, { n: 10 }); }
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + (i + 0.5) * w / n, bw = w / n - 0.7;
      if (Math.abs(i - (n - 1) / 2) < 1.6 || open) { k.panel(lit ? 1.1 : 'satin', lit ? 0xc88a40 : 0x5a1a12, px, base, d / 2 - 1.58, bw, h * 0.8); for (let j = 0; j <= 4; j++) k.box('satin', 0x4a140e, px - bw / 2 + j * bw / 4, base, d / 2 - 1.55, 0.08, h * 0.8, 0.06); for (let j = 1; j < 6; j++) k.box('satin', 0x4a140e, px, base + h * (0.3 + j * 0.09), d / 2 - 1.55, bw, 0.06, 0.06, { skip: '' }); }
      else k.panel('satin', 0x5a1a12, px, base + h * 0.35, d / 2 - 1.58, bw, h * 0.4);
    }
    k.box('satin', 0x1c4a50, 0, base + h - 0.7, 0, w + 0.5, 0.7, d + 0.5, { skip: '' }); k.box('satin', 0xb08a30, 0, base + h - 0.45, 0, w + 0.54, 0.1, d + 0.54, { skip: 'tb' });
    if (!k.lo) for (let i = 0; i < w / 0.8; i++) for (const s of [-1, 1]) k.box('satin', i % 2 ? 0x2a6a5a : 0x1c3a6a, -w / 2 + i * 0.8 + 0.4, base + h, s * (d / 2 + 0.3), 0.4, 0.4, 0.6, { skip: 't' });
  });
  const top = y + base + h + 0.35;
  if (tiers > 1) {
    eave(S, x, top, z, w + 4, d + 4, d * 0.3, { c: roof, a, trim, lift: 0.8 });
    k.box('plaster', wall, x, top, z, w * 0.75, d * 0.36, d * 0.6, { ry: a }); k.box('satin', 0x1c4a50, x, top + d * 0.3, z, w * 0.77, d * 0.07, d * 0.63, { ry: a });
    eave(S, x, top + d * 0.36, z, w * 0.75 + 3.5, d * 0.6 + 3.5, d * 0.36, { c: roof, a, trim, lift: 0.8 });
  } else eave(S, x, top, z, w + 3.5, d + 3.5, d * 0.42, { c: roof, a, trim, lift: 0.7 });
}
// A plain country or compound house.
export function hut(S, x, z, a, { w = 8, d = 5, h = 3, wall = 'brick', wc = 0xaaaaaa, roof = 'roof', rc = 0x777777, y = 0, lit = 0, solid = true, door = 0x5a2a20, rh = 1.8, logs = false } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return; const k = S.k, R = rng(Math.round(x * 13 + z * 7) + 1000);
  k.at(x, y, z, a, () => {
    k.box(wall, wc, 0, -0.6, 0, w, h + 0.6, d, { skip: 'bt' });
    k.box('block', 0x888480, 0, -0.6, 0, w + 0.1, 1.1, d + 0.1);
    if (logs && !k.lo) for (let i = 0; i < h / 0.3; i++) for (const s of [-1, 1]) { k.rod('bark', 0x998877, [-w / 2 - 0.25, 0.15 + i * 0.3, s * d / 2], [w / 2 + 0.25, 0.15 + i * 0.3, s * d / 2], 0.16, 6); k.rod('bark', 0x998877, [s * w / 2, 0.3 + i * 0.3, -d / 2 - 0.25], [s * w / 2, 0.3 + i * 0.3, d / 2 + 0.25], 0.16, 6); }
    const o = 0.5, x0 = -w / 2 - o, x1 = w / 2 + o, z1 = d / 2 + o;
    k.quad(roof, rc, [x0, h - 0.15, z1], [x1, h - 0.15, z1], [x1, h + rh, 0], [x0, h + rh, 0]); k.quad(roof, rc, [x1, h - 0.15, -z1], [x0, h - 0.15, -z1], [x0, h + rh, 0], [x1, h + rh, 0]);
    k.quad('matte', 0x2a2420, [x0, h - 0.2, -z1], [x1, h - 0.2, -z1], [x1, h - 0.2, z1], [x0, h - 0.2, z1]);
    k.box(roof, rc, 0, h + rh - 0.1, 0, w + 1.1, 0.25, 0.35);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(wall, wc, s * (w / 2 - 0.1), h - 0.2 + i * rh / 6, 0, 0.2, rh / 6 + 0.01, d * (1 - i / 6), { skip: 'b' });
    k.box('satin', door, 0, 0, d / 2 + (logs ? 0.14 : 0.02), 1.2, 2.1, 0.1); k.box('concrete', 0x999999, 0, -0.3, d / 2 + 0.5, 2, 0.42, 1);
    for (const s of [-1, 1]) {
      const wx = s * w * 0.3, on = R() < lit, zz = d / 2 + (logs ? 0.17 : 0.03);
      k.box('satin', 0x4a3020, wx, 1.0, zz, 1.5, 1.3, 0.08); k.panel(on ? 1.3 : 'glass', on ? 0xffb060 : 0x40484c, wx, 1.08, zz + 0.05, 1.34, 1.14);
      for (const q of [-0.22, 0.22]) k.box('satin', 0x4a3020, wx + q, 1.08, zz + 0.06, 0.04, 1.14, 0.03); k.box('satin', 0x4a3020, wx, 1.62, zz + 0.06, 1.34, 0.04, 0.03);
    }
    if (R() < 0.6) k.box('brick', 0x999999, w * 0.32, h, -1, 0.6, rh + 0.6, 0.6);
  });
}
// A mid-century institutional building with regular windows.
export function institute(S, x, z, a, w, d, floors, { wall = 'brick', wc = 0xc8b8b0, lit = 0, y = 0, solid = true, roof = true, fh = 3.6, trim = 0xb8b0a0 } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return; const k = S.k, R = rng(Math.round(x * 7 + z * 3) + 500), h = floors * fh + 0.6;
  k.at(x, y, z, a, () => {
    k.box(wall, wc, 0, 0, 0, w, h, d); k.box('concrete', trim, 0, 0, 0, w + 0.2, 0.8, d + 0.2); k.box('concrete', trim, 0, h - 0.3, 0, w + 0.5, 0.5, d + 0.5);
    const n = Math.floor(w / 3.4);
    for (let f = 0; f < floors; f++) {
      if (f) k.box('concrete', trim, 0, f * fh + 0.5, 0, w + 0.12, 0.15, d + 0.12, { skip: '' });
      for (let i = 0; i < n; i++) {
        const px = (i - (n - 1) / 2) * 3.4, py = f * fh + 1.5, on = R() < lit;
        if (!f && Math.abs(px) < 2) continue;
        k.panel(on ? 1.2 : 'glass', on ? 0xffc880 : 0x3a444c, px, py, d / 2 + 0.02, 1.6, 1.9);
        k.box('concrete', trim, px, py - 0.12, d / 2 + 0.08, 1.9, 0.12, 0.2, { skip: 'k' });
        if (!k.lo) { k.box('concrete', trim, px, py + 1.9, d / 2 + 0.05, 1.9, 0.18, 0.12, { skip: 'k' }); k.box('satin', 0x3a3a34, px, py, d / 2 + 0.04, 0.06, 1.9, 0.04, { skip: 'k' }); k.box('satin', 0x3a3a34, px, py + 1.3, d / 2 + 0.04, 1.6, 0.06, 0.04, { skip: 'k' }); }
      }
    }
    k.box('concrete', trim, 0, 0, d / 2 + 1, 6, 0.6, 2); k.box('satin', 0x3a2a20, 0, 0.6, d / 2 + 0.03, 3, 2.8, 0.1); k.box('concrete', trim, 0, 3.7, d / 2 + 1.2, 6.4, 0.35, 2.6, { skip: '' });
    for (const s of [-1, 1]) k.cyl('concrete', trim, s * 2.7, 0.6, d / 2 + 2.1, 0.25, 3.1);
  });
  if (roof) eave(S, x, y + h + 0.2, z, w + 2, d + 2, d * 0.3, { a, lift: 0.5 });
}
export function pyramid(S, x, y, z, w, h, { c = 0xb0a088, mat = 'block', steps = 0, top = 0, a = 0 } = {}) {
  if (S.dry) return; const k = S.k;
  if (steps) for (let i = 0; i < steps; i++) { const s0 = w + (top - w) * i / steps, s1 = w + (top - w) * (i + 1) / steps; k.box(mat, c, x, y + i * h / steps, z, s0, h / steps, s0, { taper: (s0 - s1) / 2 * 0.8, ry: a, skip: 'b' }); }
  else k.box(mat, c, x, y, z, w, h, w, { taper: (w - Math.max(top, 0.1)) / 2, ry: a, skip: top ? 'b' : 'bt' });
}
export function column(S, x, z, h, r = 0.5, { c = 0x8a1c14, mat = 'satin', y = 0, solid = true, cap = 0xb08a30 } = {}) {
  if (solid) S.solid(x, z, r * 2, r * 2);
  S.k.cyl(mat, c, x, y, z, r, h, { n: 16 }); S.k.cyl('concrete', 0x8a8478, x, y, z, r * 1.35, 0.4, { r2: r * 1.15, n: 16 }); S.k.cyl('metal', cap, x, y + h - 0.8, z, r * 1.06, 0.3, { n: 16 }); S.k.box('satin', 0x1c3a40, x, y + h - 0.4, z, r * 3, 0.4, r * 3, { skip: '' });
}
export function rail(S, x0, z0, x1, z1, y = 0, { c = 0x777777, mat = 'metal', h = 1, every = 2 } = {}) {
  if (S.dry) return; const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / every));
  for (let i = 0; i <= n; i++) S.k.box(mat, c, x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, 0.06, h, 0.06);
  for (const f of [0.5, 1]) S.k.rod(mat, c, [x0, y + h * f, z0], [x1, y + h * f, z1], 0.03, 5);
}
export function boulder(S, x, z, s, { y = 0, sy = 1, c = 0xaaaaaa, mat = 'rock', solid = true, seed = 1 } = {}) {
  if (solid && S.L.zoneAt(x, z, s)) S.solid(x, z, s * 1.5, s * 1.5);
  if (!S.dry) S.k.geo(mat, c, rockGeo(1 + seed % 4, S.k.lo ? 2 : 4), x, y + s * 0.2 * sy, z, { sx: s, sy: s * sy, sz: s, ry: seed * 1.7, uvk: s * 1.6, round: s * 0.85 });
}
// A ring of distant peaks.
export function peaks(S, r, n, h, { c = 0x8a8078, mat = 'rock', y = -10, seed = 4, arc = [-PI, PI], cx = 0, cz = 0 } = {}) {
  if (S.dry) return; const R = rng(seed);
  if (!S.barren && mat === 'rock') { const full = arc[1] - arc[0] > 6.2; range(S, { r0: r * 0.7, r1: r * 1.7, h: h * 1.1, y, cx, cz, seed, scale: h * 12, kind: 'hills', arc: full ? null : [arc[0] - 0.3, arc[1] + 0.3], layers: [{ n: 'aerial', c }, { n: 'scree', c }, 'scree', 'scree', { n: 'rock', c: new THREE.Color(c).multiplyScalar(1.8) }], canopy: 0.4, canopyC: 0x30382c }); return; }
  for (let i = 0; i < n; i++) { const a = R.range(...arc), d = r * R.range(0.9, 1.3), s = h * R.range(0.5, 1.2); S.k.geo(mat, c, rockGeo(1 + i % 4, 3), cx + Math.sin(a) * d, y, cz + Math.cos(a) * d, { sx: s * 1.6, sy: s * 1.3, sz: s * 1.4, ry: R() * 6, uvk: s * 0.6 }); }
}

// ---------------------------------------------------------------- effects built for one set
const fxMesh = (g, m, order = 3) => { const o = new THREE.Mesh(g, m); o.name = 'fx'; o.renderOrder = order; o.frustumCulled = false; return o; };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const VS = 'varying vec2 vU; varying vec3 vW; varying vec3 vN; varying vec3 vL; void main(){ vU = uv; vL = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
export function shader(S, frag, u = {}, o = {}) {
  const M = S.R?.mood || S.M;
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + FOG_GLSL + 'uniform float uTime; uniform sampler2D tN, tC; uniform vec3 uSunDir; varying vec2 vU; varying vec3 vW; varying vec3 vN; varying vec3 vL;\n' + frag,
    uniforms: { uTime: U.uTime, tN: U.tNoise, tC: U.tCloud, uSunDir: U.uSunDir, uFogC: { value: S.R?.scene.fog.color || new THREE.Color() }, uFog: { value: new THREE.Vector2(M.fog, M.fall) }, ...u }, ...o });
}
const FOG = 'uniform vec3 uFogC; uniform vec2 uFog; vec3 fogged(vec3 c){ return mix(c, uFogC, min(.985, fogAmt(vW - cameraPosition, uFog.x, uFog.y))); }\n';
export { fxMesh, ADD, FOG };
// A sea of cloud.
export function cloudSea(S, y, { lit = 0xfff0e0, dark = 0x6a7890, size = 6000, speed = 0.004, scale = 0.0012, cover = 0.3, follow = false } = {}) {
  S.after(() => {
    const m = shader(S, FOG + `uniform vec3 uLit, uDark; uniform vec3 uK;
      float f(vec2 p){ return texture2D(tC, p).r * .6 + texture2D(tC, p * 3.3 + .2).g * .28 + texture2D(tN, p * 9.).r * .12; }
      void main(){ vec2 p = vW.xz * uK.x + uTime * uK.y * vec2(1., .3); float n = f(p), n2 = f(p + uSunDir.xz * .02);
        float l = sat(.55 + (n - n2) * 6. + (n - .5) * 1.5); vec3 c = mix(uDark, uLit, l);
        float a = smoothstep(uK.z, uK.z + .25, n); gl_FragColor = vec4(fogged(c), a); }`,
    { uLit: { value: new THREE.Color(lit) }, uDark: { value: new THREE.Color(dark) }, uK: { value: new THREE.Vector3(scale, speed, cover) } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const o = S.add(fxMesh(new THREE.PlaneGeometry(size, size).rotateX(-PI / 2), m, 1)); o.position.y = y;
    if (follow) S.ticks.push((dt, t, cam) => { o.position.x = cam.position.x; o.position.z = cam.position.z; });
  });
}
// A planet or star seen from space. kind: 0 earth, 1 banded giant, 2 rocky, 3 sun.
export function globe(S, x, y, z, r, { kind = 2, c = 0xaa8866, c2 = 0x553322, air = 0x6688ff, parent, spin = 0.01 } = {}) {
  const h = { x, y, z, r };
  S.after(() => {
    const m = shader(S, `uniform vec3 uA, uB, uAir; uniform float uKind; uniform sampler2D tE;
      float n3(vec3 p){ return texture2D(tN, p.xy + p.z * .37).r * .5 + texture2D(tN, p.yz * 2.3 + p.x * .2).g * .3 + texture2D(tC, p.zx * 4.1).r * .2; }
      void main(){ vec3 n = normalize(vN), p = normalize(vL), V = normalize(cameraPosition - vW); float l = dot(n, uSunDir), rim = pow(1. - sat(dot(n, V)), 3.); vec3 c;
        if (uKind > 2.5) { float g = n3(p * 1.5 + uTime * .01); c = mix(uB, uA, smoothstep(.3, .7, g)) * (.6 + 1.8 * sat(dot(n, V))); }
        else {
          if (uKind < .5) { c = texture2D(tE, vec2(vU.x, 1. - vU.y)).rgb * 1.3; c = mix(c, vec3(1.), smoothstep(.52, .75, n3(p * .8 + vec3(uTime * .002, 0., 0.))) * .85); }
          else if (uKind < 1.5) { float w = n3(p * vec3(.6, 2., .6)) ; c = mix(uA, uB, .5 + .5 * sin(p.y * 18. + w * 5.)); c *= .8 + .4 * n3(p * vec3(1., 6., 1.)); }
          else c = mix(uB, uA, smoothstep(.35, .65, n3(p * 1.2)));
          c = c * (smoothstep(-.1, .6, l) * 1.6 + .01) + uAir * rim * smoothstep(-.3, .5, l) * 1.5;
        }
        gl_FragColor = vec4(c, 1.); }`, { uA: { value: new THREE.Color(c) }, uB: { value: new THREE.Color(c2) }, uAir: { value: new THREE.Color(air) }, uKind: { value: kind }, tE: { value: TEX.earth || null } });
    h.obj = fxMesh(new THREE.SphereGeometry(1, 48, 32), m, 0); h.obj.scale.setScalar(r); h.obj.position.set(x, y, z); (parent ? S.layers[parent].group : S.group).add(h.obj);
    S.ticks.push(dt => { h.obj.rotation.y += dt * spin; });
  });
  return h;
}
// Points of light scattered through a volume.
export function starfield(S, n, place, { size = 2, gain = 1.5, parent } = {}) {
  S.after(() => {
    const R = rng(42), N_ = Math.round(n * Math.max(0.35, S.dens)), pos = new Float32Array(N_ * 3), col = new Float32Array(N_ * 3), c = new THREE.Color(), p = [0, 0, 0];
    for (let i = 0; i < N_; i++) { place(R, p, c, i); pos.set(p, i * 3); col.set([c.r, c.g, c.b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ ...ADD, vertexColors: true, uniforms: { uS: { value: (S.R.h || 720) * size }, uT: U.uTime, uG: { value: gain } },
      vertexShader: 'uniform float uS, uT; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uS / -mv.z, 1.5, 40.); vC = color * (.7 + .3 * sin(uT * 2. + position.x)); }',
      fragmentShader: 'uniform float uG; varying vec3 vC; void main(){ float r = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vC * r * r * uG, 1.); }' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.name = 'fx'; (parent ? S.layers[parent].group : S.group).add(o);
  });
}
// Many small things whirling about a point: birds, locusts, embers.
export function swarm(S, n, { c = 0x111111, size = 0.05, spread = [20, 6, 20], at = [0, 0, 0], speed = 1, layer, glow = 0, follow = false, clear = 0, bands = 0 } = {}) {
  S.after(() => {
    const N_ = Math.round(n * Math.max(0.3, S.dens)), R = rng(7), seed = new Float32Array(N_ * 4);
    for (let i = 0; i < N_ * 4; i++) seed[i] = R();
    // a slim body between two swept wings; x runs along the flight
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.9, 0, 0, 0.1, 0.14, 0.13, 0.1, 0.14, -0.13, -1, 0, 0, 0.3, 0.1, 0, -0.7, 0.2, 0.8, -0.3, 0.1, 0, 0.3, 0.1, 0, -0.7, 0.2, -0.8, -0.3, 0.1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 7, 9, 8]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = N_;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: U.uTime, uAt: { value: new THREE.Vector3(...at) }, uSp: { value: new THREE.Vector3(...spread) }, uC: { value: new THREE.Color(c).multiplyScalar(glow || 1) }, uK: { value: new THREE.Vector3(size, speed, 1) }, uF: { value: new THREE.Vector2(clear, bands) } },
      vertexShader: `attribute vec4 aS; uniform float uT; uniform vec3 uAt, uSp, uK; uniform vec2 uF; varying float vS;
        void main(){ float t = uT * uK.y * (.5 + aS.w); vec3 q = fract(aS.xyz + vec3(t * .03, sin(t + aS.x * 40.) * .02, t * .012));
          vec3 p = (q - .5) * 2. * uSp + vec3(sin(t * 1.3 + aS.y * 30.), sin(t * 1.7 + aS.z * 30.) * .5, cos(t * 1.1 + aS.x * 30.)) * uSp * .08;
          // gather into drifting ribbons
          float rib = sin(p.x * .025 + uT * .15) * .5 + sin(p.x * .06 - uT * .2 + aS.z * 3.) * .25;
          p.y = mix(p.y, p.y * .35 + rib * uSp.y, uF.y);
          vec3 w = uAt + p; float k = uK.x * (.6 + aS.w * .8) * step(aS.w, uK.z);
          if (uF.x > 0.) k *= smoothstep(uF.x, uF.x * 2., distance(w, cameraPosition));
          vec3 v = position * k; v.y += abs(position.z) * sin(uT * 50. + aS.x * 90.) * k * .8;
          float an = (aS.y - .5) * 1.6 + sin(t + aS.z * 20.) * .4, cs = cos(an), sn = sin(an); v.xz = mat2(cs, sn, -sn, cs) * v.xz;
          vS = (.6 + .5 * aS.y) * (abs(position.z) > .5 ? 2.2 : 1.); gl_Position = projectionMatrix * viewMatrix * vec4(w + v, 1.); }`,
      fragmentShader: 'uniform vec3 uC; varying float vS; void main(){ gl_FragColor = vec4(uC * vS, 1.); }' });
    const o = fxMesh(g, m); (layer ? S.layers[layer].group : S.group).add(o);
    S.ticks.push((dt, t, cam) => { if (layer) m.uniforms.uK.value.z = S.lv(layer); if (follow) m.uniforms.uAt.value.set(cam.position.x, at[1], cam.position.z); });
  });
}
// Three silver spheres dancing over a plinth.
export function orrery(S, x, z, { s = 1, layer = 'orrery', y = 0 } = {}) {
  S.prop('orrery', x, z, 0, undefined, { s, y });
  const orbs = [0, 1, 2].map(i => ({ i }));
  S.layer(layer, () => { for (const o of orbs) o.p = S.live('orb' + o.i, 'orb', x, y + 2.2 * s, z, 0, undefined, s); }, { on: true });
  S.light(x, y + 2.6 * s, z, 0xffc890, 8, 1, { p: 10 });
  let sys = O.randomTrio(12);
  S.tick((dt, t, cam, fx) => {
    O.advance(sys, dt * 0.5, 0); if (O.spread(sys) > 1.6 || sys.t > 30) sys = O.randomTrio(12);
    const v = S.lv(layer); if (v <= 0) return;
    orbs.forEach((o, i) => { const b = sys.b[i], q = o.p.obj.position; q.set(x + b.x * 1.3 * s, y + (2.3 + b.y * 0.9) * s, z + Math.sin(t * 0.4 + i * 2) * 0.4 * s); o.p.obj.scale.setScalar(s * v); fx?.sprite(q.x, q.y, q.z, 0.5 * s, 0xffc890, 0.25 * v); });
  });
}
// A flock crossing the sky.
export function flock(S, n, x, y, z, { r = 30, s = 2, speed = 0.15, fall } = {}) {
  S.need.add('bird');
  S.after(() => {
    const f = new Fleet('bird', n, { shadow: false }), R = rng(n), P = Array.from({ length: n }, () => [R() * 6.28, R.range(0.6, 1.2), R.range(-0.2, 0.2), R()]);
    S.fleets.push(f); S.group.add(f.mesh);
    S.ticks.push((dt, t, cam, fx, g) => { f.begin(); for (const [a, k, h, q] of P) { const A = a + t * speed * (0.8 + q * 0.4), d = fall ? fall(q, t) : 0; f.add(x + Math.cos(A) * r * k, y + h * r + Math.sin(t * 2 + a) * s - d, z + Math.sin(A) * r * k, -A, 0x808080, s, d > 0 ? 1.2 : 0, Math.sin(t * 12 + a * 9) * 0.5); } f.end(); });
  });
}

// ---------------------------------------------------------------- cloth
// A hanging curtain in folds, facing +z from (x, y, z) at the middle of its hem.
export function curtain(S, x, y, z, w, h, c, { a = 0, fold = 0.4, depth = 0.08, mat = 'fabric' } = {}) {
  if (S.dry) return;
  const n = Math.max(8, Math.round(w / fold * (S.k.lo ? 3 : 6))), g = new THREE.PlaneGeometry(w, h, n, 4), P = g.attributes.position, T = g.attributes.uv, col = [];
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i), v = P.getY(i) / h + 0.5, ph = u / fold * PI * 2 + Math.sin(u * 1.7) * 1.5, f = Math.sin(ph);
    P.setZ(i, f * depth * (1.2 - v * 0.5)); T.setXY(i, u, v * h); const s = 0.72 + 0.28 * (f * 0.5 + 0.5); col.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  S.k.geo(mat, c, g, x, y + h / 2, z, { ry: a });
}
// Flags stirring in the wind. list: [[x, y, z, height, colour], ...]; every flag streams toward `wind`.
export function flags(S, list, { wind = 0.3, pole = 0x6a5a48, droop = 0.25 } = {}) {
  if (S.dry) return;
  const pos = [], fl = [], col = [], idx = [], nx = S.k.lo ? 6 : 12, ny = S.k.lo ? 3 : 6, C = new THREE.Color();
  list.forEach(([x, y, z, h, c], i) => {
    S.k.cyl('satin', pole, x, y, z, 0.012 * h * 0.7 + 0.01, h, { n: 6, r2: 0.006 * h + 0.008 });
    S.k.ball('metal', 0xa08850, x, y + h, z, 0.012 * h + 0.02);
    const w = h * 0.36, t = h * 0.24, base = pos.length / 3, a = wind + Math.sin(i * 2.4) * 0.2; C.set(c);
    for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++) {
      const u = k / nx, v = j / ny, d = u * w * (1 - droop * 0.3);
      pos.push(x + Math.cos(a) * d, y + h * 0.985 - v * t - u * u * droop * w, z - Math.sin(a) * d);
      fl.push(u, v, i * 1.7, w); col.push(C.r, C.g, C.b);
      if (j < ny && k < nx) { const q = base + j * (nx + 1) + k; idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
    }
  });
  S.after(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFl', new THREE.Float32BufferAttribute(fl, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const pars = 'attribute vec4 aFl; uniform float uTime; varying float vFold;\nfloat wave(vec4 f){ return sin(f.x * 7.0 - uTime * 5.0 + f.z + f.y * 1.5) * 0.7 + sin(f.x * 13.0 - uTime * 8.3 + f.z * 2.0 + f.y * 3.0) * 0.3; }\n';
    const move = 'transformed += normal * wave(aFl) * aFl.x * aFl.w * 0.11; transformed.y += sin(uTime * 2.3 + aFl.z + aFl.x * 3.0) * aFl.x * aFl.w * 0.04;';
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 'actor', {
      key: 'flag', vpars: pars, fpars: 'varying float vFold;\n',
      vmain: `${move} vFold = wave(aFl + vec4(0.12, 0.0, 0.0, 0.0)) * aFl.x;`,
      frag: [['#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.8 + 0.3 * vFold;'],
        ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.25 * pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 3.0));']],
    });
    const o = new THREE.Mesh(g, m); o.name = 'flags'; o.receiveShadow = true; S.group.add(o);
  });
}
