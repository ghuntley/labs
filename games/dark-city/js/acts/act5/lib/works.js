// Heavier building for back ways and works: walls laid along any line, deep openings, vaults, buttresses,
// pipework, iron stairs and the lamps that hang in such places. Wall pieces are drawn in a wall frame
// (x along, y up, z out), as in arch.js.
import { frame } from './plan.js';
import { archPts } from './geo.js';
import { rng, clamp } from '../../../core/util.js';
import { has, put, lit } from './kit.js';

const PI = Math.PI, TAU = PI * 2, H = PI / 2;

// The frame of a wall running from a to b ([x, z]), seen from the side on which a lies to the left.
export function edge(a, b, y = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], w = Math.hypot(dx, dz);
  return Object.assign(frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(-dz, dx), y), { w, a, b });
}
// Collision behind such a wall.
export const behind = (k, f, thick = 1.5, h = 30, o = {}) => f.box(k, 0, -f.y, -thick / 2, f.w + (o.lap ?? 0.3), h, thick, { cam: true, ...o });

// Broad, slow variation in the tone of masonry, with damp at the foot and soot above.
export function mottle(o = {}) {
  const amp = o.amp ?? 0.22, foot = o.foot ?? 0.7, top = o.top ?? 9, ph = o.seed || 0;
  return (x, y, z, nx, ny) => {
    const n = Math.sin(x * 0.61 + z * 0.43 + y * 0.37 + ph) * 0.5 + Math.sin(x * 1.37 - z * 1.11 + y * 0.93 + ph * 2) * 0.3 + Math.sin(z * 2.9 + x * 2.3 - y * 1.7) * 0.2;
    let k = 1 + n * amp;
    if (ny < 0.7) { k *= foot + (1 - foot) * clamp(y / 1.4, 0, 1); k *= 1 - 0.35 * clamp((y - top * 0.6) / (top * 0.5), 0, 1); }
    if (ny < -0.5) k *= 0.75;
    return k;
  };
}

// A flat face cut into cells so that shading can vary across it. `lean` tips the top outward per metre.
export function face(m, x0, x1, y0, y1, z = 0, o = {}) {
  if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return;
  const c = m.lo ? 4 : 1.1, nu = Math.max(1, Math.round((x1 - x0) / c)), nv = Math.max(1, Math.round((y1 - y0) / c)), lean = o.lean || 0, ou = o.ou || 0;
  const st = m.cur.n, l = Math.hypot(1, lean);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = x0 + (x1 - x0) * i / nu, y = y0 + (y1 - y0) * j / nv;
    m.v(x, y, z + lean * y, 0, -lean / l, 1 / l, x + ou, y, 1000, 1000, 1000, 1000, 0.12, 0, o.k ? o.k(x, y) : 1);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = st + j * (nu + 1) + i; m.q(a, a + 1, a + nu + 2, a + nu + 1); }
}
// A wall with openings [[cx, w, y0, y1, kind]], kind 0 round, 1 pointed, 2 segmental, 3 square (default).
export function wall(m, x0, x1, y0, y1, holes = [], depth = 0.4, o = {}) {
  const ys = [...new Set([y0, y1, ...holes.flatMap(h => [h[2], h[3]]).filter(v => v > y0 && v < y1)])].sort((a, b) => a - b), z = o.z || 0;
  for (let i = 0; i < ys.length - 1; i++) {
    const c = ys[i], d = ys[i + 1]; let a = x0;
    for (const [cx, w] of holes.filter(h => h[2] < d - 1e-4 && h[3] > c + 1e-4).sort((p, q) => p[0] - q[0])) { face(m, a, cx - w / 2, c, d, z, o); a = cx + w / 2; }
    face(m, a, x1, c, d, z, o);
  }
  if (depth > 0) for (const h of holes) opening(m, h, z, depth);
}
export const springOf = ([, w, , y1, kind = 3]) => (kind === 0 ? y1 - w / 2 : kind === 1 ? y1 - Math.sqrt((w * 0.85) ** 2 - (w * 0.35) ** 2) : kind === 2 ? y1 - w * 0.18 : y1);
// The reveals of an opening and, for arches, the masonry over the curve.
export function opening(m, h, z = 0, depth = 0.4) {
  const [cx, w, y0, y1, kind = 3] = h, a = cx - w / 2, b = cx + w / 2, e = z - depth, s = springOf(h);
  m.quad([a, y0, z], [a, y0, e], [a, s, e], [a, s, z], { k: [1, 0.62, 0.62, 1] });
  m.quad([b, y0, e], [b, y0, z], [b, s, z], [b, s, e], { k: [0.62, 1, 1, 0.62] });
  if (y0 > 0.01) m.quad([a, y0, e], [b, y0, e], [b, y0, z], [a, y0, z], { k: [0.7, 0.7, 1, 1] });
  if (kind === 3) { m.quad([a, y1, z], [b, y1, z], [b, y1, e], [a, y1, e], { k: [0.8, 0.8, 0.5, 0.5] }); return; }
  const pts = archPts(cx, y0, w, s, kind, m.n(14, 6)).slice(2); // right to left
  m.ext([[a, s], ...pts.slice().reverse(), [b, y1], [a, y1]], depth, e, { back: false });
}
// Voussoirs following any arch.
export function ring(m, h, t = 0.3, d = 0.06, o = {}) {
  const [cx, w, y0, , kind = 0] = h; if (kind === 3) return;
  const s = springOf(h), n = o.n || (m.lo ? 8 : 14), pts = archPts(cx, y0, w, s, kind, n).slice(2);
  const cy = kind === 2 ? y0 + (s - y0) - ((w / 2) ** 2 + (w * 0.18) ** 2) / (w * 0.36) + w * 0.18 : s;
  const out = (p, k) => { const ox = kind === 1 ? (p[0] > cx ? cx + w / 2 - w * 0.85 : cx - w / 2 + w * 0.85) : cx, dx = p[0] - ox, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * k, p[1] + dy / l * k]; };
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], g = m.lo ? 0 : 0.06, P = [p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g], Q = [q[0] + (p[0] - q[0]) * g, q[1] + (p[1] - q[1]) * g];
    const key = i === (pts.length - 1) >> 1, tt = t * (key ? 1.25 : 1);
    m.ext([P, out(P, tt), out(Q, tt), Q], d * (key ? 1.6 : 1), o.z || 0, { back: false });
  }
}
// The inside of a vault running back from z = 0 by `len`.
export function vault(m, h, len, o = {}) {
  const [cx, w, y0, , kind = 0] = h, s = springOf(h), pts = archPts(cx, y0, w, s, kind, m.n(16, 8)).slice(2), n = pts.length - 1, z0 = o.z || 0;
  const at = u => { const f = u * n, i = Math.min(n - 1, Math.floor(f)), t = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; };
  m.grid(n, Math.max(1, Math.round(len / 2)), (u, v) => { const p = at(u); return [p[0], p[1], z0 - v * len]; }, { size: [w * 1.5, len], k: (u, v) => 0.85 - 0.25 * Math.sin(v * PI) });
  for (const r of o.ribs || []) { const R = pts.map(p => [cx + (p[0] - cx) * 0.97, s + (p[1] - s) * 0.97, z0 - r]); m.tube([[R[0][0], y0, z0 - r], ...R, [R[n][0], y0, z0 - r]], o.rib || 0.12, { smooth: false, fixed: 6 }); }
}

// A pier standing out from the wall, its foot splayed and its corners chamfered.
export function pier(m, x, w, h, d, o = {}) {
  const c = Math.min(0.08, w * 0.15), hw = w / 2;
  const plan = (e = 0) => [[x - hw - e, 0], [x - hw - e, d + e - c], [x - hw - e + c, d + e], [x + hw + e - c, d + e], [x + hw + e, d + e - c], [x + hw + e, 0]];
  m.prism(plan(), o.y || 0, h - (o.y || 0), { back: false });
  if (o.foot !== false) { m.prism(plan(0.06), 0, o.foot || 0.6, { back: false }); }
  if (o.cap) m.prism(plan(0.07), o.cap, 0.22);
}
// A buttress stepping back as it rises. steps: [[height, depth], ...]
export function buttress(m, x, w, steps) {
  const prof = [[0, 0]]; let y = 0;
  steps.forEach(([hh, d], i) => { if (!i) prof.push([d, 0]); prof.push([d, hh]); const nx = steps[i + 1]?.[1] ?? 0; prof.push([nx, hh + (d - nx) * 0.9]); y = hh; });
  m.at(x + w / 2, 0, 0, -H, () => m.ext(prof, w, 0));
  return y;
}
// Courses of dressed stone along the foot of a wall, each block its own.
export function courses(m, x0, x1, y0, rows, o = {}) {
  const r = rng(o.seed || Math.round(x0 * 7 + x1 * 13)), ch = o.ch || 0.4, d = o.d ?? 0.06, L = o.len || 1.1, col = m.col;
  for (let j = 0; j < rows; j++) {
    let x = x0 - (j % 2) * L * 0.5;
    while (x < x1 - 0.05) {
      const l = L * r.range(0.7, 1.3), a = Math.max(x0, x), b = Math.min(x1, x + l); x += l;
      if (b - a < 0.08) continue;
      if (o.skip?.some(([s0, s1]) => b > s0 && a < s1)) continue;
      const k = r.range(0.82, 1.12); m.col = [col[0] * k, col[1] * k, col[2] * k];
      m.on((a + b) / 2, y0 + j * ch + 0.006, b - a - 0.012, ch - 0.012, d * r.range(0.85, 1.15), { bev: m.hi ? 0.018 : 0, z: o.z || 0 });
    }
  }
  m.col = col;
}
// Corbelled brick under a ledge.
export function corbelled(m, x0, x1, y, n = 3, s = 0.06) {
  for (let i = 0; i < n; i++) m.on((x0 + x1) / 2, y + i * 0.09, x1 - x0, 0.09, s * (i + 1), { bev: 0 });
  if (m.hi) for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.3) m.on(x, y - 0.09, 0.12, 0.09, s, { bev: 0 });
}

// ---------------------------------------------------------------- pipework
// A pipe through corner points with rounded bends and a flange at each joint.
export function pipe(m, pts, r = 0.08, o = {}) {
  const bend = o.bend ?? r * 2.2, path = [pts[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(v[0], v[1], v[2]);
  const go = (a, v, t) => [a[0] + v[0] * t, a[1] + v[1] * t, a[2] + v[2] * t];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = sub(pts[i - 1], pts[i]), B = sub(pts[i + 1], pts[i]), la = len(A), lb = len(B), k = Math.min(bend, la * 0.45, lb * 0.45);
    const p = go(pts[i], A, k / la), q = go(pts[i], B, k / lb), n = m.lo ? 2 : 5;
    for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t; path.push([0, 1, 2].map(c => s * s * p[c] + 2 * s * t * pts[i][c] + t * t * q[c])); }
  }
  path.push(pts[pts.length - 1]);
  m.tube(path, r, { smooth: false, n: r > 0.15 ? 16 : r > 0.06 ? 10 : 6 });
  if (m.bare || o.plain) return;
  for (let i = 0; i < pts.length - 1; i++) {
    const v = sub(pts[i + 1], pts[i]), L = len(v), n = Math.floor(L / (o.every || 2.4));
    for (let j = 0; j <= n; j++) {
      const t = n ? 0.12 + 0.76 * j / n : 0.5; if (L < 1) break;
      const c = go(pts[i], v, t), e = (o.flange || 0.03 + r * 0.3) / L;
      if (r > 0.2 && has(m, 'collar')) { m.along(c, go(c, v, 1)); put(m, 'collar', 0, 0, 0, 0, {}, { s: [r * 0.9, r, r * 0.9], uvk: r, hero: o.hero && j === 0 }); m.pop(); continue; }
      m.rod(go(c, v, -e), go(c, v, e), r * 1.28, { cap: true, n: r > 0.15 ? 16 : 10 });
    }
  }
}
// A hand wheel on a stem, facing +z.
export function valve(m, x, y, z, R = 0.16) {
  if (put(m, 'valve', x, y, z, 0, { iron: 'iron' }, { s: R / 0.16 })) return;
  m.rod([x, y, z - 0.15], [x, y, z], 0.02); m.hoop(x, y, z, R, 0.018, { n: 16, m: 4 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; m.rod([x, y, z], [x + Math.cos(a) * R, y + Math.sin(a) * R, z], 0.01, { fixed: 4 }); }
}
// A standpipe rising from the ground and turning into the wall.
export function standpipe(m, x, h, out = 0.3, r = 0.09) {
  if (put(m, 'standpipe', x, 0, 0, 0, { iron: 'iron', brass: 'brass' }, { s: [r / 0.085, h / 1.25, out / 0.3], hero: true })) return;
  pipe(m, [[x, -0.05, out], [x, h, out], [x, h, -0.05]], r, { bend: r * 1.8, plain: true });
  m.cyl(x, h - r * 2.6, out, r * 1.35, r * 0.7, { n: 14 }); m.cyl(x, 0, out, r * 1.3, 0.06, { n: 14 });
  m.cyl(x, h, 0.03, r * 1.5, 0.06, { axis: 'z', n: 14 });
}
// A bundle of conduits along a wall.
export function conduits(m, x0, x1, y, n = 3, o = {}) {
  if (m.bare) return;
  for (let i = 0; i < n; i++) m.rod([x0, y + i * 0.07, 0.05], [x1, y + i * 0.07, 0.05], 0.018 + (i % 2) * 0.008, { fixed: 5 });
  for (let x = x0 + 0.4; x < x1; x += 1.6) m.on(x, y - 0.05, 0.04, n * 0.07 + 0.04, 0.09, { bev: 0 });
  if (o.drop !== undefined) { m.rod([o.drop, y, 0.05], [o.drop, 1.6, 0.05], 0.02, { fixed: 5 }); if (fusebox(m, o.drop, 1.4)) return; m.on(o.drop, 1.15, 0.4, 0.5, 0.16); m.on(o.drop, 1.2, 0.32, 0.4, 0.02, { z: 0.16 }); m.on(o.drop + 0.12, 1.36, 0.03, 0.08, 0.03, { z: 0.18, bev: 0 }); }
}
export const fusebox = (m, x, y, tint = 0x4a4c44) => put(m, 'fusebox', x, y, 0, 0, { main: ['paint', tint], iron: 'iron', dark: 'dark', brass: 'brass' });
// A louvred vent.
export function vent(m, x, y, w, h) {
  m.on(x, y, w, h, 0.08); const n = Math.round(h / 0.1);
  for (let i = 0; i < n; i++) m.box(x, y + 0.05 + i * (h - 0.1) / n, 0.1, w - 0.1, 0.015, 0.1, { rx: 0.6, bev: 0 });
}

// ---------------------------------------------------------------- ironwork
// An open iron stair climbing along the wall from (x0, y0) to (x1, y1).
export function stair(m, x0, y0, x1, y1, w = 0.9, z = 0.05) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.2)), zc = z + w / 2;
  for (const q of [z, z + w]) m.beam([x0, y0 - 0.05, q], [x1, y1 - 0.05, q], 0.04, 0.22, { bev: 0 });
  const run = (x1 - x0) / n;
  for (let i = 1; i <= n; i++) m.box(x0 + run * (i - 0.5), y0 + (y1 - y0) * i / n - 0.03, zc, Math.abs(run) + 0.03, 0.03, w, { bev: 0 });
  const zo = z + w;
  m.rod([x0, y0 + 0.95, zo], [x1, y1 + 0.95, zo], 0.022); m.rod([x0, y0 + 0.5, zo], [x1, y1 + 0.5, zo], 0.012);
  for (let i = 0; i <= n; i += m.lo ? 6 : 3) { const t = i / n; m.rod([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, zo], [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 0.95, zo], 0.016); }
}
// A slatted landing on brackets.
export function landing(m, x0, x1, y, d = 1.1, o = {}) {
  const c = (x0 + x1) / 2, w = x1 - x0;
  m.box(c, y - 0.12, d, w, 0.12, 0.05, { bev: 0 }); m.box(c, y - 0.12, 0.03, w, 0.12, 0.05, { bev: 0 });
  for (const x of [x0, x1]) m.box(x, y - 0.12, d / 2, 0.05, 0.12, d, { bev: 0 });
  const st = m.lo ? 0.3 : 0.09;
  for (let x = x0 + st / 2; x < x1; x += st) m.box(x, y - 0.03, d / 2, m.lo ? 0.2 : 0.04, 0.03, d, { bev: 0 });
  for (let x = x0 + 0.2; x <= x1; x += Math.max(1, (w - 0.4) / Math.max(1, Math.round(w / 1.8)))) m.beam([x, y - 0.9, 0.02], [x, y - 0.1, d - 0.1], 0.05, 0.05, { bev: 0 });
  if (o.rail === false) return;
  const rail = (a, b) => {
    m.rod([a[0], y + 1, a[1]], [b[0], y + 1, b[1]], 0.022); m.rod([a[0], y + 0.5, a[1]], [b[0], y + 0.5, b[1]], 0.012);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (m.lo ? 0.6 : 0.16)));
    for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; m.box(x, y, z, 0.018, 1, 0.018, { bev: 0, skip: 'tb' }); }
  };
  rail([x0, d], [x1, d]); if (o.ends !== 'r') rail([x0, 0], [x0, d]); if (o.ends !== 'l') rail([x1, 0], [x1, d]);
}
// Bars across an opening.
export function bars(m, cx, w, y0, y1, z = -0.08, gap = 0.14) {
  const n = Math.max(2, Math.round(w / (m.lo ? gap * 2 : gap)));
  for (let i = 1; i < n; i++) m.box(cx - w / 2 + i * w / n, y0, z, 0.022, y1 - y0, 0.022, { bev: 0, skip: 'tb' });
  for (const t of [0.15, 0.85]) m.box(cx, y0 + (y1 - y0) * t, z, w, 0.04, 0.015, { bev: 0 });
}
// A grating let into the ground.
export function grate(m, x, z, w = 0.6, d = 0.9, yaw = 0) {
  m.at(x, 0, z, yaw, () => {
    m.use('dark').flat(0, 0.012, 0, w, d); m.use('iron');
    for (const s of [-1, 1]) { m.box(s * w / 2, 0, 0, 0.05, 0.025, d + 0.05, { bev: 0 }); m.box(0, 0, s * d / 2, w, 0.025, 0.05, { bev: 0 }); }
    for (let q = -d / 2 + 0.08; q < d / 2 - 0.04; q += m.lo ? 0.16 : 0.08) m.box(0, 0, q, w, 0.02, 0.025, { bev: 0, skip: 'b' });
  });
}

// ---------------------------------------------------------------- lamps
// An enamelled factory shade with its rim at (x, y, z). The inside glows.
export function shade(m, x, y, z, R = 0.3, o = {}) {
  if (has(m, 'shade')) {
    const c = o.color ?? 0xffe8b0, k = o.k ?? 1.6, s = R / 0.3;
    put(m, 'shade', x, y, z, 0, { main: [o.mat || 'glaze', o.tint ?? 0x1e2a22], iron: 'iron', brass: 'brass', glow: lit(c, k * 0.75, o.glow), bulb: lit(c, k * 2.6, o.glow) }, { s, hero: o.hero });
    return [x, y + 0.29 * s, z];
  }
  const h = R * 0.62, prof = [[R, 0], [R * 0.97, h * 0.1], [R * 0.72, h * 0.42], [R * 0.42, h * 0.72], [R * 0.24, h * 0.95], [R * 0.2, h * 1.25], [0, h * 1.3]];
  m.m(o.mat || 'glaze', o.tint ?? 0x1e2a22).lathe(x, y, z, prof, { n: 20 });
  m.glow(o.color ?? 0xffe8b0, o.k ?? 1.6, o.glow || 'glow').lathe(x, y, z, prof.slice(0, 5).map(([r, yy]) => [r * 0.97, yy + 0.004]).reverse(), { n: 20, k: i => 0.55 + 0.45 * (1 - i / 4) });
  m.glow(o.color ?? 0xffe8b0, (o.k ?? 1.6) * 2.2, o.glow || 'glow').ball(x, y + h * 0.25, z, R * 0.2, { rows: 4, sy: 1.2 });
  return [x, y + h * 1.3, z];
}
// The modelled arm alone, for a shade of radius R whose rim is at y.
export const neckArm = (m, x, y, out, R, o = {}) => put(m, 'neck', x, y, 0, 0, { iron: 'iron' }, { s: [R / 0.3, R / 0.3, out / 0.7], hero: o.hero });
// The same on a swan neck from a wall. Returns where its light is, in the world.
export function neck(m, x, y, out = 0.6, R = 0.24, o = {}) {
  if (neckArm(m, x, y, out, R, o)) { shade(m, x, y, out, R, o); return m.world(x, y - 0.05, out); }
  m.use('iron').on(x, y + 0.05, 0.14, 0.3, 0.03);
  m.tube([[x, y + 0.2, 0], [x, y + 0.42, out * 0.25], [x, y + 0.5, out * 0.7], [x, y + R * 0.8 + 0.06, out]], 0.018, { cuts: 10 });
  shade(m, x, y, out, R, o);
  return m.world(x, y - 0.05, out);
}
// Hung from a point above.
export function hung(m, x, y, z, top, R = 0.3, o = {}) {
  const t = shade(m, x, y, z, R, o); m.use('iron').rod(t, [x, top, z], 0.012, { fixed: 5 }); m.cyl(x, top - 0.05, z, 0.07, 0.05, { n: 8 });
  return m.world(x, y - 0.05, z);
}
// A caged bulkhead lamp.
export function bulkhead(m, x, y, o = {}) {
  if (put(m, 'bulkhead', x, y, 0, 0, { iron: 'iron', glow: lit(o.color ?? 0xffd890, (o.k ?? 2.2) * 0.8) })) return m.world(x, y, 0.25);
  m.use('iron').on(x, y - 0.16, 0.2, 0.32, 0.05);
  m.glow(o.color ?? 0xffd890, o.k ?? 2.2).at(x, y, 0.08, 0, () => m.ball(0, 0, 0, 0.08, { rows: 4, sy: 1.5 }));
  m.use('iron'); for (const q of [-0.07, 0, 0.07]) m.torus(x, y + q, 0.08, 0.095, 0.008, { n: 10, m: 3 });
  return m.world(x, y, 0.25);
}

// ---------------------------------------------------------------- odds
// A heap of coal or spoil.
export function heap(m, x, z, R, h, seed = 1) {
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6], n = m.n(18, 8);
  const H_ = (u, v) => { const a = u * TAU, e = 1 + 0.18 * Math.sin(a * 3 + ph[0]) + 0.1 * Math.sin(a * 5 + ph[1]); const rr = R * e * (1 - v); return [x + Math.cos(a) * rr, h * Math.pow(Math.sin(v * H), 1.3) * (1 + 0.12 * Math.sin(a * 7 + v * 9 + ph[2])) - 0.03, z + Math.sin(a) * rr]; };
  m.grid(n, m.n(7, 4), (u, v) => H_(1 - u, v), { size: [R * 5, R] });
  if (m.bare) return;
  for (let i = 0; i < (m.lo ? 8 : 26); i++) { const p = H_(r(), r() * 0.8), s = r.range(0.05, 0.13); m.cbox(p[0], p[1], p[2], s * 1.3, s, s, { yaw: r() * 6, rx: r(), rz: r(), bev: 0 }); }
}
// A sagging tarpaulin thrown over a heap w by d.
export function tarp(m, x, z, w, d, h, seed = 1) {
  if (put(m, 'tarp', x, 0, z, seed, {}, { s: [w / 1.5, h / 1.12, d / 1.7], dark: 0.6 })) return;
  const r = rng(seed), p = r() * 6;
  m.grid(m.n(12, 6), m.n(12, 6), (u, v) => {
    const a = u * 2 - 1, b = 1 - v * 2, e = Math.max(Math.abs(a), Math.abs(b)), t = clamp((e - 0.55) / 0.45, 0, 1);
    const fold = Math.sin(a * 9 + b * 5 + p) * 0.04 * (0.3 + t);
    return [x + a * w * 0.62 * (1 - t * 0.12) + fold, Math.max(0.02, h * (1 - t * t * 0.95) + fold + 0.05 * Math.sin(a * 3 + p)), z + b * d * 0.62 * (1 - t * 0.12) + fold];
  }, { size: [w * 1.4, d * 1.4] });
}
// A hewn timber from a to b, w by d in section.
export function baulk(m, a, b, w, d = w, hero = false) {
  if ((m.level >= 3 || (hero && m.level >= 2)) && has(m, 'baulk')) {
    const L = m.along(a, b), n = Math.max(1, Math.round(L / 2.5));
    for (let i = 0; i < n; i++) put(m, 'baulk', 0, i * L / n, 0, (i + Math.round(a[0] * 3 + a[2])) % 4 * H, {}, { s: [w / 0.2, L / n / 2, d / 0.2], light: false, uvk: [w / 0.2, L / n / 2], off: [a[0] + i * 0.3, a[2] + a[1]] });
    m.pop(); return;
  }
  m.beam(a, b, w, d, { bev: 0.015 });
}
// A bill pasted to a wall, one corner curling away.
export function bill(m, [mat, uv], x, y, w, h, o = {}) {
  const z = o.z ?? 0.012, c = o.curl ?? 0.05, s = o.flip ? -1 : 1;
  m.use(mat); if (o.k) m.grey(o.k);
  m.at(x, y, z, 0, () => m.grid(m.lo ? 1 : 5, m.lo ? 1 : 6, (u, v) => {
    const q = clamp(((s > 0 ? u : 1 - u) + (1 - v) - 1.35) / 0.65, 0, 1);
    return [(u - 0.5) * w - s * q * q * c * 0.6, (v - 0.5) * h + q * q * c * 0.4, q * q * c + Math.sin(u * 8 + v * 5) * 0.002];
  }, { uv }), 0, o.rz || 0);
}
// Washing pegged on a line.
export function washing(m, a, b, n, r, cols = [0x8a8474, 0x5a5048, 0x6a3a30, 0x4a5460, 0x9a9484]) {
  const sag = 0.35, P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  m.use('dark').cable(a, b, 0.008, sag);
  const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const t = 0.14 + 0.72 * (i + r() * 0.5) / n, p = P(t), w = r.range(0.35, 0.8), h = r.range(0.45, 1.1), ph = r() * 6;
    m.m('cloth', r.pick(cols), 0.8).at(p[0], p[1], p[2], yaw, () => m.grid(m.n(6, 3), m.n(5, 3), (u, v) => [(u - 0.5) * w * (1 - v * 0.08), -v * h - Math.sin(u * PI) * 0.04, Math.sin(u * 10 + ph) * 0.035 * (0.3 + v) + v * v * 0.08], { size: [w, h] }));
  }
}
// A packing case: boarded sides framed with battens and braced across.
export function crate(m, x, y, z, w, h, d, yaw = 0, o = {}) {
  const mat = o.mat || 'wood', k = o.k ?? 1, b = 0.07, t = 0.02;
  if (put(m, Math.abs(x * 7.3 + y * 3.1 + z) % 2 > 1 ? 'case2' : 'case', x, y, z, yaw, { wood: [o.boards || mat, null, k], dark: 'dark', iron: 'iron' }, { s: [w / 0.8, h / 0.7, d / 0.62], hero: o.hero, dark: 0.35, off: [x * 0.37, z * 0.61 + y] })) return;
  m.at(x, y, z, yaw, () => {
    m.use(mat).grey(k * 0.8).box(0, 0, 0, w - t * 2, h - t, d - t * 2, { bev: 0, skip: 'b' });
    if (m.bare) return;
    m.grey(k * 1.1);
    for (const [a, W, D] of [[0, w, d], [H, d, w], [PI, w, d], [-H, d, w]]) m.at(0, 0, 0, a, () => {
      const zz = D / 2 - t;
      for (const s of [-1, 1]) m.on(s * (W / 2 - b / 2), 0, b, h, t, { z: zz, bev: 0 });
      m.on(0, 0, W - b * 2, b, t, { z: zz, bev: 0 }).on(0, h - b, W - b * 2, b, t, { z: zz, bev: 0 });
      if (m.hi) m.beam([-W / 2 + b, b, zz + t / 2], [W / 2 - b, h - b, zz + t / 2], b * 0.9, t, { bev: 0 });
    });
    for (const s of [-1, 1]) m.box(s * (w / 2 - b), h - t, 0, b, t, d - 0.04, { bev: 0, skip: 'b' });
  });
}
