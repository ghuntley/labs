// Every place on the ground and indoors: what stands where, and where each person stands.
import { Layout } from './world.js';
import { lookFor } from './looks.js';
import { road } from './courses.js';
import { SPACE_SETS } from './skies.js';
import * as AREA from './areas/index.js';
import { fbm, ridge, smooth, lerp, clamp } from './util.js';

const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const to = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const CIV = ['civ1', 'civ2', 'civ3'];

// ---------------------------------------------------------------- fittings
function win(L, x, z, ry, y = 0.95, dress = 'curtains', o = {}) {
  const s = o.s || 1;
  L.put('window', x, z, { y, ry, s });
  if (dress) L.put(dress, x, z, { y, ry, s, tint: o.tint || [0.8, 0.78, 0.74] });
  if (o.shaft) { const fx = Math.sin(ry), fz = Math.cos(ry); L.shaft(x, y + 1, z, x + fx * 3.2, 0, z + fz * 3.2, 0.7 * s, o.shaft, 0.07); }
}
const lamp = (L, x, z, h = 2.9, i = 10, c = 0xffc080) => { L.put('pendant', x, z, { y: h - 1 }); L.light(x, h - 1.15, z, c, i, 11); };
const stand = (L, x, z, i = 6) => { L.put('floorlamp', x, z); L.light(x, 1.5, z, 0xffb870, i, 8); };
function panel(L, x, z, h, o = {}) {
  const w = o.w || 1.4, d = o.d || 0.5;
  L.box('metal', x, h - 0.06, z, w + 0.12, 0.06, d + 0.12, { tint: 0x606870 });
  L.box('glow', x, h - 0.075, z, w, 0.02, d, { tint: o.glow || [0.5, 0.56, 0.62] });
  if (o.i !== 0) L.light(x, h - 0.5, z, o.c || 0xd8e8ff, o.i || 8, o.r || 10);
}
// A plain table with a clear top.
function table(L, x, z, w = 1.4, d = 0.8, h = 0.76, mat = 'wood', tint = 0x9a7a5a) {
  L.box(mat, x, h - 0.05, z, w, 0.05, d, { tint, cast: true, tile: 1.5 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) L.box(mat, x + a * (w / 2 - 0.06), 0, z + b * (d / 2 - 0.06), 0.06, h - 0.05, 0.06, { tint, cast: true });
  L.solid(x, z, [w / 2, d / 2]);
  return h;
}
function bay(L, w, d, h, o = {}) {
  L.room(w, d, h, { wall: 'hull', tint: 0xb8c0c8, tile: 2.2, floor: 'deck', ftint: 0xa0a8b0, ftile: 2.4, ceil: 'hull', ctint: 0x808890, tech: 0x6a727c, strip: [0.12, 0.3, 0.45], surface: 'metal', cam: 3.2, speed: 0.8, reach: 2, ...o });
  L.amb = 'hum';
  if (o.beams !== false) for (let z = -d / 2 + 2; z < d / 2 - 1; z += 3) L.box('metal', 0, h - 0.22, z, w, 0.22, 0.25, { tint: o.tech || 0x6a727c });
  return { x: w / 2 - 0.11, z: d / 2 - 0.11 };
}
// A broad window in the north wall.
function viewport(L, w, z, h, o = {}) {
  const y0 = o.y0 ?? 0.8, y1 = h - (o.top ?? 0.6), t = { tint: o.frame || 0x5a626c }, wall = { tint: o.tint || 0x9098a0, tile: 3 }, m = o.mat || 'hull';
  L.box(m, 0, 0, z, w, y0, 0.4, { ...wall, solid: true, cam: true });
  L.box(m, 0, y1, z, w, h - y1, 0.4, wall);
  L.box('metal', 0, y0 - 0.05, z + 0.1, w, 0.1, 0.5, t); L.box('metal', 0, y1 - 0.05, z + 0.05, w, 0.1, 0.5, t);
  const n = Math.max(2, Math.round(w / (o.gap || 3.5)));
  for (let i = 0; i <= n; i++) L.box('metal', -w / 2 + 0.15 + i * (w - 0.3) / n, y0, z, o.post || 0.3, y1 - y0, 0.45, t);
  L.extra('pane', { x: 0, y: (y0 + y1) / 2, z, w, h: y1 - y0, ry: 0 });
}
const GREEN = { a: 'grass', b: 'soil', tintA: [0.55, 1.2, 0.7], tintB: [1.1, 1.1, 1.1], forest: 0.7 };
const MEADOW = { color: 0x3a6a28, tip: 0xa8b858, tall: 0.3 };
const SAND = { a: 'sand', b: 'cracked', rock: 'cragrock', far: 'aerialrock', tintA: [1.15, 1.0, 0.85], tintB: [1.1, 0.95, 0.8], tintR: [0.8, 0.65, 0.5] };
const SNOW = { a: 'snow', b: 'snow', rock: 'cragrock', tintA: [1, 1, 1.05], tintB: [0.85, 0.9, 1.0], tintR: [0.5, 0.5, 0.55] };
const woods = (L, near, far, n, area, skip, o = {}) => {
  L.scatter(near, n, area, { skip, pad: 4, ...o });
  const [x0, x1, z0, z1] = area;
  L.scatter(far, n * 2.5, [x0 - 200, x1 + 200, z0 - 220, z1 + 150], { skip: (x, z) => (x > x0 && x < x1 && z > z0 && z < z1) || skip(x, z), s0: 1, s1: 1.7, shadow: false, ghost: true });
};
const peaks = (x, z, from, h, sd = 3) => { const d = Math.max(0, Math.hypot(x, z) - from); return d > 0 ? Math.min(h, d * 1.1) * (0.3 + ridge(x * 0.0025, z * 0.0025, sd, 5) * 1.5) : 0; };
function skyline(L, n, r0, r1, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = lerp(o.a0 ?? 0, o.a1 ?? 6.283, (i + L.r()) / n), d = L.r.range(r0, r1), s = L.r.range(0.6, 1.2);
    L.put('tower', Math.sin(a) * d, -Math.cos(a) * d, { y: o.y ?? -2, ry: a, sv: [s, s * L.r.range(0.5, 1.6) * (o.k || 1), s], many: true, shadow: false, solid: false });
  }
}
const post = (L, x, z, ry, on = true, c = 0xffc080) => { L.put('streetlamp', x, z, { ry }); if (on) L.light(x + Math.sin(ry) * 1.2, 4.6, z + Math.cos(ry) * 1.2, c, 30, 18); };
const slab = (L, mat, x, z, w, d, o = {}) => L.box(mat, x, (o.y ?? 0) - 0.4, z, w, 0.4, d, { tint: o.tint, tile: o.tile || 4, flat: true });
function crowd(L, n, [x0, x1, z0, z1], face, o = {}) {
  const r = L.r; let k = 0;
  for (let i = 0; i < n * 4 && k < n; i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1); if (o.skip?.(x, z) || L.near(x, z, 1.5)) continue;
    const tint = o.tints ? r.pick(o.tints) : r.pick([0x6a5a50, 0x4a5a6a, 0x7a4a40, 0x505a48, 0x8a8070, 0x3a3a44]);
    L.put(o.m || 'figure', x, z, { ry: to(x, z, face[0], face[1]) + r.range(-0.3, 0.3), s: r.range(0.92, 1.06), many: true, tint, solid: false, y: o.y, tag: o.tag, keep: true }); k++;
  }
}
const folk = (L, list, o = {}) => list.forEach(([x, z, yaw, pose], i) => L.person((o.who || CIV)[i % (o.who || CIV).length], x, z, yaw, { pose, talk: i % 2 === 0, ...o.each }));
const has = (o, p) => !!o.props?.includes(p);
const pair = (L, x, z, a = 'a', gap = 0.9, ang = 0) => { const dx = Math.cos(ang) * gap, dz = Math.sin(ang) * gap; L.spot('hero', x - dx, z - dz, [x + dx, z + dz]); L.spot(a, x + dx, z + dz, [x - dx, z - dz]); };

// ---------------------------------------------------------------- roads
function drive(L, o, b) {
  const alt = L.id === 'desertroad' && o.time === 'sunset', C = L.road = road(L.id, b.tasks.length || 3, alt), r = L.r;
  L.flight = { len: C.len }; L.area(-300, 300, -C.len, 50); L.height = C.height; L.surface = 'stone'; L.amb = 'road';
  const T = { cx: 0, cz: -C.len / 2, inner: 260, innerZ: C.len / 2 + 150, size: 2600, n: 300, scale: 1.6, farAt: 2 };
  const off = (x, z) => Math.abs(x - C.x(-z));
  const along = (step, fn, d0 = -60, d1 = C.len + 100) => { for (let d = d0; d < d1; d += step) fn(d, C.x(d), C.y(d)); };
  const side = (models, n, a, c, opt = {}) => {
    for (let i = 0; i < n; i++) {
      const d = r.range(opt.d0 ?? -80, opt.d1 ?? C.len + 150), s = r() < 0.5 ? -1 : 1, x = C.x(d) + s * r.range(a, c), v = r.range(0.85, 1.15);
      L.put(r.pick(models), x, -d, { s: r.range(opt.s0 ?? 0.8, opt.s1 ?? 1.3), ry: r() * 6.28, dy: -0.1, many: true, solid: false, shadow: opt.shadow ?? a < 40, tint: opt.tint || [v, v, v] });
    }
  };
  const surf = { convoy: ['asphalt', 0xffffff], snowroad: ['asphalt', [1.6, 1.6, 1.7]], forestroad: ['soil', [1.3, 1.2, 1.1]], desertroad: ['asphalt', [1.8, 1.6, 1.4]] }[L.id];
  if (surf) L.extra('road', { C, mat: surf[0], tint: surf[1], lines: L.id === 'convoy' || L.id === 'snowroad' });
  if (L.id === 'convoy') {
    L.terrain = { ...T, a: 'drygrass', b: 'soil', rock: 'cragrock', tintA: [0.8, 0.85, 0.7], tintR: [0.6, 0.58, 0.55], forest: 0.5 };
    along(8, (d, x, y) => { if (d > 20 && d < C.len - 200) for (const s of [-1, 1]) L.put('guardrail', x + s * (C.w + 1.2), -d, { y, ry: PI / 2 + C.heading(d), sv: [2, 1, 1], many: true, solid: false, keep: true }); }, 20);
    along(60, (d, x, y) => { L.put('streetlamp', x - C.w - 2, -d, { y, ry: E, s: 1.5, many: true, solid: false }); L.light(x - C.w, y + 7, -d, 0xffb060, 120, 40); }, 30);
    const c1 = C.stops[0], c2 = C.stops[1];
    for (const s of [-1, 1]) { L.put('booth', C.x(c1) + s * (C.w + 3), -c1, { solid: false }); L.put('barrier', C.x(c1) + s * (C.w + 1), -c1 - 3, { ry: s > 0 ? PI : 0, rz: 1.3, solid: false }); L.put('jersey', C.x(c1) + s * (C.w + 1), -c1 + 8, { ry: E, solid: false }); }
    L.light(C.x(c1), C.y(c1) + 6, -c1, 0xffe0b0, 150, 40);
    L.put('overpass', C.x(c2), -c2, { y: C.y(c2), ry: C.heading(c2), solid: false });
    L.put('overpass', C.x(250), -250, { y: C.y(250), ry: C.heading(250), solid: false });
    along(300, (d, x, y) => L.put('sign', x + C.w + 3, -d, { y, solid: false }), 120, C.len - 200);
    const ex = C.x(C.len), ey = C.y(C.len);
    L.box('asphalt', ex, ey - 0.5, -C.len - 40, 60, 0.55, 200, { flat: true, tile: 6 });
    L.put('airliner', ex + 14, -C.len - 60, { y: ey, ry: 2.4, solid: false });
    L.put('floodlight', ex - 25, -C.len - 30, { y: ey, ry: E, solid: false }); L.light(ex - 10, ey + 12, -C.len - 45, 0xffe8c8, 400, 80);
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) L.box('glow', ex + s * 28, ey, -C.len + 50 - i * 16, 0.4, 0.3, 0.4, { tint: [0.3, 0.5, 1] });
    side(['pine', 'greytree', 'pine2'], 260, 14, 90, { d1: C.len - 150 }); side(['pinefar', 'oakfar'], 500, 90, 400);
  } else if (L.id === 'snowroad') {
    L.terrain = { ...T, ...SNOW, b: 'drygrass', tintB: [1.2, 1.2, 1.3], mask: (x, z) => (fbm(x * 0.02, z * 0.02, 4, 2) > 0.62 ? 0.8 : 0) };
    along(45, (d, x, y) => L.put('pole', x + C.w + 5, -d, { y, ry: -C.heading(d), many: true, solid: false }));
    side(['greytree', 'greytree', 'pine2'], 200, 10, 80); side(['pinefar'], 500, 80, 400, { tint: [0.8, 0.9, 1] });
    side(['boxhouse'], 14, 30, 90, { s0: 0.8, s1: 1 }); side(['haybale'], 40, 12, 60, { s0: 1.5, s1: 2, d0: 400, d1: 950 });
    side(['drytuft', 'rock3'], 300, 6, 20, { shadow: false });
    for (let i = 0; i < 16; i++) L.put('tower', r.range(-300, 300), r.range(150, 400), { y: -5, sv: [1, r.range(0.5, 1.3), 1], many: true, shadow: false, solid: false });
    L.put('sign', C.x(C.stops[0]) + 9, -C.stops[0], { solid: false });
  } else if (L.id === 'forestroad') {
    L.terrain = { ...T, ...GREEN, rock: 'cragrock', tintR: [0.55, 0.55, 0.58], snow: 95, slope: 0.82, mask: (x, z) => clamp(1.3 - (off(x, z) - C.w) / 2, 0, 1) };
    L.grass = { ...MEADOW, cx: 0, cz: -C.len * 0.4, span: 300, spanZ: C.len * 0.85, mask: (x, z) => (off(x, z) < C.w + 1 ? 0 : 1) };
    side(['pine', 'pine2', 'birch', 'oak'], 520, 8, 70, { d1: 560, s0: 1, s1: 1.5 }); side(['fern', 'bush'], 200, 6, 20, { d1: 560, shadow: false });
    side(['pinefar', 'oakfar'], 600, 70, 400, { d1: 700 }); side(['flowers', 'bush'], 160, 7, 40, { d0: 560, d1: 1000, shadow: false });
    side(['pine2'], 80, 30, 150, { d0: 560, d1: 1200 }); side(['rock1', 'rock2', 'rock4'], 120, 8, 80, { d0: 950, s0: 1, s1: 3 });
    for (let d = 50; d < 500; d += 90) L.emit('mist', C.x(d), C.y(d) + 2, -d, 3, 0xc0c8d0);
    L.extra('drift', { m: 'flycar2', n: 1, y: C.y(800) + 70, rise: 5, z: -820, depth: 20, span: 300, v: 18, s: 1.2 });
  } else if (L.id === 'desertroad') {
    L.terrain = { ...T, ...SAND, mask: (x, z) => clamp((fbm(x * 0.01, z * 0.01, 9, 3) - 0.45) * 3, 0, 1) };
    side(['ruin'], alt ? 6 : 26, 40, 260, { d1: alt ? 400 : 800, s0: 0.8, s1: 1.8, shadow: false });
    side(['rock1', 'rock2', 'rock5', 'drytuft'], 220, 9, 60, { s0: 0.8, s1: 2 });
    along(70, (d, x, y) => L.put('pole', x - C.w - 6, -d, { y, ry: -C.heading(d), rz: r.range(-0.15, 0.15), many: true, solid: false }));
    const ex = C.x(C.len), ey = C.y(C.len);
    if (!alt) {
      for (let i = 0; i < 9; i++) L.put('prefab', ex + (i % 2 ? 1 : -1) * r.range(18, 50), -C.len + 40 - i * 16, { ry: i % 2 ? W : E, solid: false });
      L.put('watertower', ex + 30, -C.len - 90, { solid: false }); L.put('greenhouse', ex - 30, -C.len - 110, { solid: false }); L.put('greenhouse', ex - 40, -C.len - 110, { solid: false });
      L.put('ruin', 60, 60, { s: 1.5, solid: false });
    } else { side(['greytree'], 40, 12, 60, { d0: 500, d1: 1100 }); L.put('monolith', ex - 120, -C.len - 200, { s: 2, solid: false, tint: [1, 0.85, 0.7] }); L.put('arch', ex + 60, -C.len - 260, { s: 3, y: ey - 10, solid: false, tint: [1, 0.85, 0.7] }); }
  } else if (L.id === 'lake') {
    L.amb = 'sea';
    L.terrain = { ...T, ...GREEN, inner: 400, rock: 'cragrock', tintR: [0.55, 0.55, 0.6], snow: 180, slope: 0.85, scale: 2.5, forest: 0.8 };
    L.water = { y: 0, x: 0, z: -C.len / 2, w: 1400, d: C.len + 1200, color: 0x0a2a48, shallow: 0x2a6a90, wave: 0.15, chop: 0.3 };
    L.scatter(['pine', 'pine2', 'birch'], 260, [-420, 420, -C.len - 300, 250], { skip: (x, z) => C.height(x, z) < 1.5 || C.height(x, z) > 60, s0: 1.2, s1: 1.8, ghost: true });
    L.scatter(['pinefar'], 700, [-700, 700, -C.len - 600, 500], { skip: (x, z) => { const h = C.height(x, z); return h < 20 || h > 220; }, s0: 2, s1: 3, shadow: false, ghost: true });
    L.put('lodge', 30, 110, { ry: N, solid: false, dy: -0.3 }); L.put('pier', 10, 84, { y: 0.6, solid: false });
    L.extra('clouds', { n: 30, ring: [900, 2200], y: 500, rise: 200, s0: 150, s1: 300, a: 0.8 });
  }
  L.start(C.x(0), 0, [C.x(10), -10]);
}

// ---------------------------------------------------------------- the sets
const SETS = {
  convoy: drive, snowroad: drive, lake: drive, forestroad: drive, desertroad: drive,

  graveyard(L, o, b) {
    const fut = has(o, 'future'), path = z => Math.sin(z * 0.08) * 2;
    L.area(-22, 22, -26, 22); L.amb = o.time === 'rain' ? 'rain' : 'dusk'; L.reach = 2.8;
    const dune = (x, z) => (fut ? smooth((-x - 6 + Math.sin(z * 0.1) * 4) / 14) : 0);
    L.land({ amp: 6, rim: 60, rimAt: 180, flat: 30, bumps: 0.25, fn: (x, z, h) => h + dune(x, z) * (1.2 + fbm(x * 0.05, z * 0.05, 2, 2) * 2),
      tex: fut ? { a: 'mud', b: 'sand', rock: 'cragrock', far: 'aerialrock', tintA: [0.9, 0.85, 0.8], tintB: [1.1, 0.95, 0.8], mask: (x, z) => clamp(dune(x, z) * 2 + (fbm(x * 0.1, z * 0.1, 5, 2) - 0.5), 0, 1) }
        : { ...GREEN, tintA: [0.6, 1.0, 0.6], mask: (x, z) => clamp(1.4 - Math.abs(x - path(z)) / 1.2, 0, 1) },
      grass: fut ? null : { ...MEADOW, tall: 0.22, mask: (x, z) => (Math.abs(x - path(z)) < 1.4 ? 0 : 1) } });
    // Yang Dong's black stone
    const gx = 6, gz = -8;
    L.put('grave1', gx, gz, { s: 1.15 }); L.grave = { x: gx, y: L.height(gx, gz), z: gz };
    if (fut) L.put('grave3', gx + 1.8, gz, { s: 1.2 }); else L.put('bouquet', gx + 0.1, gz + 0.7, { y: L.height(gx, gz) + 0.1, ry: 2.6 });
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 4; j++) {
      const x = i * 3.6 + 0.6, z = j * 4.4 + 0.8;
      if (Math.abs(x - path(z)) < 2.6 || Math.hypot(x - gx - 1, z - gz) < 5.5 || L.r() < 0.15) continue;
      if (fut && (Math.hypot(x + 8, z - 6) < 4)) continue;
      L.put(L.r() < 0.55 ? 'grave2' : 'grave3', x + L.r.range(-0.2, 0.2), z, { ry: L.r.range(-0.06, 0.06), many: true, keep: true, dy: fut ? -0.2 - dune(x, z) * 0.5 : 0, rz: fut ? L.r.range(-0.15, 0.15) : 0, s: L.r.range(0.9, 1.1) });
      L.solid(x, z, [0.5, 0.25]);
    }
    for (let z = -24; z <= 20; z += 11) for (const s of [-1, 1]) if (!(fut && (L.r() < 0.5 || z < 0))) L.put(fut ? 'greytree' : 'cypress', path(z) + s * 2.6 + (s > 0 && Math.abs(z + 8) < 6 ? 8 : 0), z + 2, { s: 0.8, tint: fut ? undefined : [0.8, 1.1, 0.8] });
    const out = (x, z) => Math.abs(x) < 25 && z > -29 && z < 25;
    if (fut) { L.scatter(['greytree', 'rock1', 'rock2'], 40, [-90, 90, -90, 80], { skip: (x, z) => out(x, z) || (z < -25 && Math.abs(x - 6) < 50), ghost: true }); for (let i = 0; i < 6; i++) L.put('ruin', -200 + i * 80, -260 - (i % 2) * 80, { s: 1.5, ry: i, solid: false, shadow: false }); }
    else woods(L, ['pine', 'oak', 'maple', 'pine2'], ['pinefar', 'oakfar'], 70, [-90, 90, -90, 80], out, { ghost: true });
    for (let x = -24; x <= 24; x += 4) if (Math.abs(x) > 3) L.put('stonewall', x, 24, { solid: false });
    L.litter(fut ? ['stones', 'rubble'] : ['stones', 'twigs'], 80, [-22, 22, -26, 22], { decals: fut ? ['cracks', 'prints'] : ['prints', 'moss'] });
    L.focus = { x: gx, y: 2, z: gz - 40 };
    if (!fut) {
      L.start(gx - 0.6, gz + 3.2, [path(8), 8]);
      L.goal('web', gx + 1.6, gz + 0.6, { h: 0.5 });
      L.spot('ye', path(10), 10, [gx, gz], { stay: true });
      L.eye = [gx - 1, 1.65, gz + 5];
      L.spot('ye2', gx - 2.8, gz + 2.6, [gx - 1.5, gz - 10]);
      L.at('points', -30, 45, -80, { star: 0xc8d8ff }); L.at('axioms', 35, 55, -70, { star: 0xffd8b0, twin: true }); L.at('riddle', gx - 2.6, 1.45, gz + 3.4, { who: 'ye' });
    } else {
      L.start(path(20), 20, [0, 0]);
      L.goal('search', -8, 6, { h: 0.6 }); L.put('grave3', -9.5, 5, { ry: 0.8, rz: 0.2 }); L.put('grave2', -7, 4.2, { ry: -0.3, rz: -0.15 });
      L.goal('grave', gx + 0.9, gz + 2.4, { h: 1, gaze: [gx + 0.9, 1, gz] });
      L.goal('dig', gx - 2.6, gz + 1.2, { h: 0.4, work: 2.5, pose: 'work' });
      const dug = b.mode !== 'walk';
      L.put('dig', gx - 3.2, gz + 0.8, { tag: dug ? undefined : 'dig', solid: false, y: L.height(gx - 3.2, gz + 0.8) + 0.03 });
      L.spot('hero', gx - 0.8, gz + 3.6, [gx, gz - 20]);
      L.eye = [gx - 0.8, 1.65, gz + 5];
      const sph = [[gx - 24, 18, gz - 44], [gx + 2, 26, gz - 60], [gx + 28, 17, gz - 42]];
      if (has(o, 'sophon')) { L.extra('mirror', { x: gx + 1.2, y: 2.3, z: gz + 1.6, r: 0.45, id: 'voice' }); L.spot('hero', gx - 0.6, gz + 3.4, [gx + 1.2, gz + 1.6]); L.voice = { x: gx + 1.2, y: 2.3, z: gz + 1.6 }; }
      else sph.forEach(([x, y, z], i) => { L.extra('mirror', { x, y, z, r: 9, id: 't' + (i + 1), tag: b.mode === 'rig' ? 'sophons' : undefined }); L.at('t' + (i + 1), x, y, z); });
      L.cam('rig', [gx + 2.5, 1.3, gz + 8.5], [gx - 0.5, 5, gz - 8], 60);
      if (b.mode === 'walk') L.torch = true;
    }
  },

  deck(L, o, b) {
    L.put('tanker', 0, 0, { y: 0, solid: false }); L.surface = 'metal'; L.amb = 'sea'; L.reach = 3.2;
    L.water = { y: -9, color: 0x040c14, shallow: 0x0c2434, wave: 1.3, chop: 1.4, flow: [0, 3] };
    L.area(-11, 11, -43, 42);
    const half = z => (z > 30 ? 10.5 : z > -25 ? 11.3 : z > -38 ? lerp(11.3, 7.4, (-25 - z) / 13) : lerp(7.4, 0.6, (-38 - z) / 6));
    L.path = { z0: -43, z1: 42, x: () => 0, w: half };
    L.solid(0, -5, [1.5, 25]); L.solid(0, 30, [9, 6]).cam = true; L.solid(0, -36, 0.7);
    for (const z of [-20, -5, 10]) for (const s of [-1, 1]) L.solid(s * 6, z, 1.05);
    for (const s of [-1, 1]) L.solid(s * 4, -33, [1.2, 0.7]);
    for (const z of [-30, -12, 6, 22]) L.light(0, 4, z, 0xffc890, 16, 16);
    L.light(0, 6, 40, 0xffc890, 14, 14); L.light(0, 13, -36, 0xc0d0ff, 20, 30);
    for (let i = 0; i < 26; i++) L.decal(L.r.pick(['grime', 'scuffs', 'scorch', 'hazard']), L.r.range(-10, 10), 0.01, L.r.range(-30, 22), L.r.range(1.5, 4), null, { a: 0.5 });
    L.put('drum', 8.5, 16); L.put('drum', 9.2, 16.6); L.put('cargo', -8.5, 18, 0.2); L.put('cablecoil', 4, -28, { solid: false }); L.put('crate', 9, -12, 0.3);
    L.focus = { x: 0, y: 5, z: -200 };
    if (b.tasks.some(t => t.id === 'fish')) L.start(8, -22, [8, 0]); else L.start(4, 18, [4, -30]);
    L.goal('bow', 0, -41, { gaze: [0, 10, -200] }); L.goal('sea', -10.5, -10, { gaze: [-100, -5, -30] }); L.goal('rail', 10.5, -22, { gaze: [100, 10, -60] });
    L.goal('fish', 10.5, -8, { gaze: [40, -6, -12] }); L.extra('fish', { x: 34, y: -9, z: -12 });
    L.goal('stern', 0, 40.5, { gaze: [0, 5, 200] });
    L.spot('hero', 10.3, -22, [60, -40]); L.cam('rig', [5, 3.5, -14], [14, 1, -30], 55);
  },

  shipyard(L, o) {
    slab(L, 'concrete', 0, 0, 300, 400, { tint: 0x8a8884, tile: 6 }); L.area(-14, 14, -30, 30); L.surface = 'stone'; L.amb = 'yard'; L.reach = 3.5; L.camDist = 5;
    L.put('carrier', -38, -20, { solid: false, y: -2 }); L.put('crane', -38, -60, { solid: false }); L.put('crane', -38, 50, { solid: false, ry: PI });
    for (let z = -40; z < 40; z += 3) L.put('railings', -15, z, { ry: E, many: true, keep: true, solid: false });
    for (let z = -30; z <= 30; z += 12) L.decal('hazard', -13.5, 0.01, z, [3, 1.5], null, { spin: E, a: 0.7 });
    for (let i = 0; i < 30; i++) L.decal(L.r.pick(['grime', 'cracks', 'scorch', 'scuffs']), L.r.range(-14, 20), 0.01, L.r.range(-35, 35), L.r.range(2, 6), null, { a: 0.5 });
    [[-21, 8, -18], [-21, 14, 6], [-21, 6, -34], [-21, 18, 22], [-21, 12, -4]].forEach(([x, y, z], i) => { L.emit('weld', x, y, z, 1.5); if (i < 3) L.light(x + 3, y, z, 0x90b0ff, 60, 30, true); });
    for (const [x, z, c] of [[18, -20, 0x8a3a2a], [18, -13, 0x2a4a6a], [21, -16, 0x6a6a3a], [19, 14, 0x3a5a4a], [22, 20, 0x8a5a2a]]) L.put('container', x, z, { tint: c, solid: [1.2, 3] });
    L.put('container', 18, -20, { y: 2.6, tint: 0x4a5a6a });
    L.put('floodlight', 15, -2, { ry: W }); L.light(10, 11, -2, 0xffe0b0, 120, 45); L.put('floodlight', 15, 28, { ry: W }); L.light(10, 11, 26, 0xffe0b0, 100, 40);
    for (const [m, x, z] of [['pallet', 11, -8], ['pallet', 12, -9.6], ['drum', 12, 4], ['drum', 12.7, 4.5], ['drum', 12.2, 5.2], ['crate', -11, 20], ['cargo', 10, 22], ['cablecoil', -10, -24]]) L.put(m, x, z, L.r() * 3);
    L.litter(['debris', 'rubble'], 60, [-14, 14, -30, 30]);
    L.put('jeep', 8, -24, { ry: 0.5, tint: 0x606860 });
    skyline(L, 14, 250, 400, { a0: 0.5, a1: 2.6, k: 0.6 });
    L.start(2, 24, [-10, 0]); L.focus = { x: -38, y: 20, z: -20 };
    L.goal('hull', -12, 8, { gaze: [-38, 18, 0] }); L.goal('sparks', -12, -16, { gaze: [-21, 8, -18] });
    L.spot('wu', -6, -4, [-30, -4]); L.goal('car', 6, -21, { h: 1.4 });
    pair(L, -8, 0, 'wu', 0.9, PI / 2);
    folk(L, [[12, -26, 2], [-10, 26, -1.5, 'work'], [13, 10, 1]], { who: ['civ3', 'civ1'] });
  },

  command(L, o, b) {
    const h = 5, B = bay(L, 16, 13, h, { tint: 0x707a88, ftint: 0x707880, tech: 0x40464e, strip: [0.08, 0.2, 0.4] });
    L.put('wallscreen', 0, -B.z + 0.05, { y: 2.6, s: 2 }); L.light(0, 2.6, -5, 0x5080c0, 14, 10);
    for (const s of [-1, 1]) {
      L.put('wallscreen', s * 5.4, -B.z + 0.05, { y: 2.4, s: 1.1 });
      for (let i = 0; i < 3; i++) L.put('console', s * (B.x - 0.7), -3 + i * 2.6, { ry: s < 0 ? E : W });
      L.put('terminal', s * 4.5, -4.6); L.put('chair2', s * 4.5, -3.7, N);
      L.person(s < 0 ? 'crew' : 'officer2', s * 4.5, -3.7, N, { pose: 'sit', seat: 0.45 });
      L.decal('fleet', s * (B.x - 0.02), 3.2, 4.5, 1.4, s < 0 ? E : W, { a: 0.8 });
    }
    L.put('hatch', 0, B.z, N);
    for (const x of [-4, 0, 4]) for (const z of [-2, 2.5]) panel(L, x, z, h, { i: 7, c: 0xa0c0ff, glow: [0.25, 0.32, 0.45], w: 2.4, d: 0.3 });
    L.focus = { x: 0, y: 2.4, z: -6 };
    if (b.mode === 'rig') { L.put('holotable', 0, -1); L.extra('holo', { x: 0, y: 1.9, z: -1, r: 0.8, color: 0x50c0a0 }); L.cam('rig', [3, 2.2, 4], [0, 2.3, -4], 55); L.noHero = true; }
    else {
      L.extra('picture', { kind: 'insignia', x: 0, y: 2.6, z: -B.z + 0.32, w: 3.2, h: 3.2, ry: 0, glow: 1.1 }); L.light(0, 3.5, -0.5, 0xc0d0ff, 10, 10);
      L.spot('chang', 0, -2.6, S); L.spot('hero', -0.9, 0.4, [0, -2.6]); L.spot('wu', 0.9, 0.5, [0, -2.6]); L.spot('a', 0.9, 0.5, [0, -2.6]);
      L.spot('officer1', -2.5, 0.5, [0, -3.6]); L.spot('officer2', 2.6, 0.6, [0, -3.6]);
      for (let i = 0; i < 6; i++) L.person(['officer1', 'officer2', 'crew'][i % 3], -3.6 + i * 1.45, 2.4 + (i % 2) * 1.1, N, { keep: i % 2 === 0 });
      L.wide = [3.5, 2.2, -5.2];
    }
    L.dress('works', 0.5);
  },

  courtyard(L, o) {
    const hut = has(o, 'hutong'), lit = o.time === 'dusk';
    slab(L, 'paving', 0, 0, 120, 120, { tint: 0x9a968e, tile: 3 }); L.area(-12, 12, -10, 11); L.surface = 'stone'; L.amb = 'town';
    L.put('hutong', 0, -13.5); L.put('hutong', -15.5, -1, E); L.put('hutong', 15.5, -1, W);
    L.put('moongate', 0, 12, { ry: N, solid: false }); L.solid(-2.1, 12, [0.9, 0.3]); L.solid(2.1, 12, [0.9, 0.3]);
    for (const s of [-1, 1]) { L.put('hutongwall', s * 7, 12); L.put('hutongwall', s * 15, 12); L.put('hutongwall', s * 9, -11); L.put('hutongwall', s * 13, 8, E); L.put('hutongwall', s * 13, -8, E); }
    for (let i = 0; i < 8; i++) L.put('hutong', -40 + i * 11, i % 2 ? 24 : -28, { ry: i % 2 ? N : S, many: true, solid: false });
    skyline(L, 12, 260, 420, { k: 0.6 });
    L.put(hut ? 'greytree' : 'maple', -7, -6, { s: 0.7 }); L.put('appletree', 8, 7, { s: 0.9 });
    if (lit) for (const [x, z] of [[0, -8.5], [-10.5, -1], [10.5, -1], [0, 10]]) L.light(x, 3, z, 0xff9050, 30, 16);
    L.put('cycle', -10.5, 5, 0.3); L.put('cycle', -10, 6.6, 0.1); L.put('stonebench', -5, -8.5, { s: 0.8 });
    for (const [x, z] of [[-4, -9.6], [4, -9.6], [11.5, 3], [-11.5, -5]]) L.put('plantpot', x, z, { solid: false });
    L.put('basket', 10.5, -7, { solid: false }); L.put('broom', 6, -9.8, { solid: false }); L.put('boxes', -11, 9, 0.4);
    for (let i = 0; i < 14; i++) L.decal(L.r.pick(['grime', 'cracks', 'moss']), L.r.range(-11, 11), 0.01, L.r.range(-10, 11), L.r.range(1.5, 3.5), null, { a: 0.45 });
    L.decal('poster', -6, 1.6, 11.75, 1.3, N, { a: 0.9 });
    L.start(0, 8, [0, -10]); L.focus = { x: 0, y: 3, z: -13 };
    if (hut) {
      L.put('meteorites', 3, -8.6); L.put('oldchair', 4.6, -8.8, -0.5); L.put('jars', -3, -9.9, { y: 0.6, solid: false }); L.put('trunk', 1, -9.3);
      L.spot('collector', 1.6, -8.2, [1, 0]); L.goal('stones', 3, -8.6, { h: 1.1 }); L.light(3, 2.2, -7.5, 0xffc080, 8, 8);
    } else {
      L.put('tv', -11.4, 1.5, E); L.put('stool', -9.6, 1, E); L.put('stool', -9.8, 2.4, E);
      const t = table(L, 7, -3, 1.2, 1.2, 0.75); L.put('kchair', 7, -4.1); L.put('kchair', 8.1, -3, W); L.put('bottles', 7, -3, { y: t, solid: false, s: 0.6 });
      L.spot('yang', -10, -2.5, [0, 0]); L.goal('tv', -11.4, 1.5, { h: 1.1 }); L.spot('miao', 9.5, -1, [0, 0]);
      L.goal('balcony', 2, 3, { gaze: [60, 60, -200] }); L.spot('xiaoming', 3, -4, [0, 8]); L.goal('gate', 0, 10.3, { gaze: [0, 2, 30] });
    }
  },

  flat(L, o) {
    const fut = has(o, 'future'), h = 2.9;
    L.room(8, 7, h, { wall: 'oldplaster', tint: fut ? 0xb8b0a0 : 0xd8d0b8, floor: fut ? 'concrete' : 'floor', ftint: 0xa89888, trim: 0x5a4030, dado: fut ? undefined : 'wood', dadoTint: 0x8a7a60 }); L.amb = 'room';
    win(L, -1.5, -3.39, S, 1, 'curtains', { s: 1.2, tint: [0.7, 0.5, 0.4] }); L.put('radiator', -1.5, -3.25, { solid: false });
    L.put('door', 2.5, 3.39, N); lamp(L, 0, 0, h, 9);
    if (fut) {
      L.put('bed', -3.2, 1.5); const t = table(L, 1.5, -2.6, 1.8, 0.8, 0.78, 'metal', 0x707070); L.put('laptop', 1.5, -2.6, { y: t }); L.put('bottles', 2.1, -2.6, { y: t, s: 0.7, solid: false });
      L.extra('panel', { x: 0.5, y: 1.7, z: -2.2, w: 1.8, h: 1, ry: 0.3, color: 0x60b0ff, kind: 1 }); L.light(0.5, 1.7, -1.6, 0x60a0ff, 6, 6);
      L.put('boxes', 3.3, 1.5, 0.3); L.put('papers', 0.5, 1.5, { solid: false }); L.put('steelchair', 2.6, -1.2, -2);
      pair(L, -0.3, 0.3, 'hines', 1, 0.3); L.dress('old', 0.6);
    } else {
      L.put('ktable', 0, 0); L.seat('hero', 'kchair', 0, 0.95, N); L.seat('yang', 'kchair', -1.25, 0, E); L.seat('miao', 'kchair', 1.25, 0, W);
      L.put('tv', 2.4, -3.1); L.put('hutch', -3.5, -1.5, E); L.put('fridge', 3.5, -1.6, W); L.put('sofa', -1.5, 2.9, N); L.put('wallclock', 0.8, -3.39, { y: 2.2 }); L.put('painting3', 3.89, 1, { y: 1.7, ry: W });
      L.put('sideboard', 3.55, 1, W); L.dress('home', 0.8);
    }
  },

  basement(L, o) {
    const den = has(o, 'den'), h = 2.8;
    if (den) {
      L.room(8, 7, h, { wall: 'darkwood', tint: 0xc0a080, floor: 'carpet', ftint: 0x6a3028, ceil: 'darkwood', ctint: 0x806050, crown: 0x4a3020 }); L.amb = 'room';
      L.put('bigdesk', 0, -2); L.put('greychair', 0, -2.9); L.put('rug', 0, 0.5, { s: 1.4 });
      for (const x of [-2.6, 2.6]) L.put('oldshelf', x, -3.15); L.put('armchair', 2.8, 1, W); stand(L, 3.2, -1.2, 7); L.put('globe', -3, -1);
      L.box('velvet', -3.85, 0, 1, 0.1, 2.6, 2.4, { tint: 0x5a1a18 }); lamp(L, 0, 0.5, h, 6);
      pair(L, 0, 0.6, 'mozi', 1); L.dress('home', 0.5); return;
    }
    L.room(8, 7, h, { wall: 'brick', tint: 0xa09890, floor: 'concrete', ftint: 0x707070, ceil: 'concrete', ctint: 0x606060, surface: 'stone' }); L.amb = 'cellar';
    for (let x = -3; x <= 3; x += 1.5) L.put('beam', x, 0, { y: h - 0.13, sv: [1, 1, 1.2] });
    L.box('glow', 0, 2.0, -3.4, 1.6, 0.5, 0.02, { tint: [0.12, 0.16, 0.3] }); L.shaft(0, 2.3, -3.3, 0.6, 0, -0.5, 0.8, 0x7090ff, 0.1); L.light(0.4, 1.8, -1.5, 0x7090ff, 8, 9);
    L.put('fishbowl', -2.8, -1.5); L.goal('bowl', -2.8, -1.5, { h: 1.2 }); L.light(-2.4, 1.8, -1.2, 0x80a0ff, 3, 5);
    L.put('oldshelf', 2.4, -3.15); L.goal('shelf', 2.4, -3, { h: 1.3 }); L.light(2.2, 2, -2.2, 0xffb070, 3, 5);
    const t = table(L, 3.2, 1, 0.8, 1.4, 0.76, 'planks', 0x8a7a68); L.put('laptop', 3.2, 1, { y: t, ry: W }); L.put('steelchair', 2.4, 1.2, E + 0.3); L.light(2.8, 1.3, 1, 0x80b0ff, 4, 5);
    L.goal('laptop', 3.2, 1, { h: 1, work: 1.5 });
    L.put('cot', -3.2, 2); L.put('crate', -1.5, -3, 0.2); L.put('barrel', -3.4, -2.9); L.put('pipes', -3.88, 0, { y: 2.4, ry: E }); L.put('candles', 3.3, 1.5, { y: t, solid: false, s: 0.6 });
    L.start(0, 2.6, [0, -3]); L.dress('old', 1.2);
  },

  wasteland(L, o) {
    const stable = o.time === 'stable';
    L.area(-24, 24, -26, 24); L.amb = 'wind'; L.surface = 'sand'; L.reach = 3.5; L.camDist = 5;
    L.land({ amp: 14, rim: 120, rimAt: 250, flat: 40, bumps: 0.4, tex: { a: 'cracked', b: 'regolith', rock: 'cragrock', far: 'aerialrock', tintA: stable ? [1.1, 0.95, 0.8] : [0.9, 0.8, 0.85], tintB: [0.9, 0.8, 0.75], tintR: [0.6, 0.5, 0.45] } });
    L.put('pyramid', 30, -260, { s: 1.6, solid: false, shadow: false, dy: -2 });
    L.scatter(['monolith'], 12, [-300, 300, -300, 100], { skip: (x, z) => Math.hypot(x, z) < 70, s0: 0.6, s1: 1.6, ghost: true, tint: [0.8, 0.7, 0.65] });
    L.scatter(['rock1', 'rock2', 'rock4', 'stalag'], 30, [-50, 50, -50, 40], { skip: (x, z) => Math.abs(x) < 14 && z > -24 });
    L.scatter(['greytree'], 10, [-50, 50, -50, 40], { skip: (x, z) => Math.abs(x) < 16 });
    L.litter(['stones', 'rubble'], 120, [-24, 24, -26, 24], { decals: ['cracks', 'scorch'] });
    L.start(0, 20, [0, -20]); L.focus = { x: 0, y: 10, z: -100 };
    if (stable) {
      L.put('dais', 0, -22); L.spot('emperor', 0, -21.6, S, { y: L.height(0, -22) + 2.5, stay: true });
      for (const s of [-1, 1]) { L.fire(s * 6, 2.7, -19, 0.7, 30); L.fire(s * 6, 2.7, -25, 0.7, 10); for (let i = 0; i < 4; i++) { L.put('pillar', s * 12, -14 + i * 9, { s: 0.8, tint: 0xa89880 }); } }
      L.spot('newton', -6, 4, [0, 10], { stay: true }); L.spot('mozi', 6, -3, [0, 6], { stay: true }); L.spot('aristotle', -5, -11, [0, -4], { stay: true });
      crowd(L, 60, [-22, 22, -16, 16], [0, -22], { skip: x => Math.abs(x) < 13.5, tints: [0x3a3030, 0x4a4038, 0x2a2a30] });
      L.focus = { x: 0, y: 5, z: -22 };
    } else {
      L.goal('suns', 2, 4, { gaze: [-40, 50, -150] }); L.spot('newton', -8, -16, [0, 0], { stay: true });
      L.put('arch', -30, -110, { s: 1.4, solid: false, tint: [0.7, 0.6, 0.6] });
    }
  },

  street(L) {
    slab(L, 'asphalt', 0, -8, 300, 14, { tile: 5 }); L.box('paving', 0, -0.3, 6, 300, 0.42, 14, { tint: 0xa8a49c, tile: 3, flat: true }); L.box('paving', 0, -0.3, -22, 300, 0.42, 14, { tint: 0xa8a49c, tile: 3, flat: true });
    L.height = (x, z) => (z > -1 || z < -15 ? 0.12 : 0); L.area(-18, 18, 0, 11); L.surface = 'stone'; L.amb = 'town';
    for (let x = -100; x < 100; x += 8) L.box('plain', x, 0, -8, 4, 0.01, 0.15, { tint: 0xd8d0b0, flat: true });
    // the hotel front
    L.box('facade', 0, 0, 20, 40, 30, 16, { tint: 0xc8b8a0, tile: 6 }); L.box('glass', 0, 0.1, 11.95, 16, 3.6, 0.1, { tint: 0x303840 });
    L.box('metal', 0, 3.8, 10, 10, 0.4, 4, { tint: 0x6a5a40 }); L.box('glow', 0, 3.78, 10, 9, 0.02, 3, { tint: [0.8, 0.6, 0.35] });
    for (const s of [-1, 1]) { L.cyl('marble', s * 4.6, 0, 8.4, 0.3, 3.8, { solid: true, tint: 0xd8d0c0 }); L.put('planter', s * 7, 10.8); L.box('windows', s * 36, 0, 22, 30, 40 + s * 8, 20, { tile: 12 }); }
    for (let i = -4; i <= 4; i++) {
      const h = 18 + ((i * 7 + 30) % 5) * 7, t = [0xc0b8b0, 0xa8b0b8, 0xc8b0a0][(i + 6) % 3];
      L.box('windows', i * 26, 5, -40, 24, h, 20, { tile: 12, tint: t }); L.box('brick', i * 26, 0, -40, 24.4, 5, 20.4, { tile: 4, tint: t });
      L.box('concrete', i * 26, 5 + h, -40, 25, 1, 21, { tint: t });
      for (let k = -1; k <= 1; k++) { L.box('glass', i * 26 + k * 7.5, 0.5, -29.75, 5.5, 3, 0.1, { tint: 0x40505a }); L.box('velvet', i * 26 + k * 7.5, 3.7, -29, 6, 0.3, 1.6, { tint: [0x8a3030, 0x306050, 0x305080][(i + k + 6) % 3] }); }
    }
    skyline(L, 16, 120, 260);
    for (const x of [-14, 14]) { post(L, x, -0.3, N, false); L.put('maple', x * 0.75, 1.2, { s: 0.7 }); L.put('maple2', x * 1.3, -16.5, { s: 0.8 }); }
    L.put('hydrant', 7, 0.4); L.put('litterbin', -6, 0.3); L.put('streetbench', -13, 6, N);
    for (let x = -16; x <= 16; x += 4) if (Math.abs(x - 8) > 4) L.put('bollard', x, -0.5);
    L.put('car', -10, -2.6, { ry: E }); L.put('car', 15, -2.6, { ry: E }); L.put('bus', -24, -13, { ry: W });
    L.extra('drift', { m: 'car', n: 4, y: 0, rise: 0, z: -10, depth: 0, span: 140, v: 11, even: true });
    for (let i = 0; i < 12; i++) L.decal(L.r.pick(['grime', 'cracks']), L.r.range(-18, 18), 0.13, L.r.range(0, 11), L.r.range(1.5, 3), null, { a: 0.4 });
    L.start(-2, 8, [0, 0]); L.spot('date', -0.5, 5.5, [-2, 8]); L.goal('curb', 8.5, 0.8, { gaze: [8, 1, -10] });
    folk(L, [[-12, 9, 1], [-11, 9.6, -2], [13, 9, 3], [5, -17, 1.5]]);
    L.focus = { x: 0, y: 4, z: 12 };
  },

  bunker(L, o) {
    const mod = has(o, 'modern'), h = 3.2;
    L.room(9, 8, h, { wall: 'concrete', tint: mod ? 0xb0b0a8 : 0x8a8c80, floor: mod ? 'greytiles' : 'concrete', ftint: 0x808080, ceil: 'concrete', ctint: 0x707068, surface: 'stone', dado: mod ? undefined : 'oldplaster', dadoTint: 0x5a6a58 }); L.amb = 'hum';
    L.put('celldoor', -2.5, 3.89, N); L.put('pipes', 0, -3.88, { y: 2.8 }); L.put('pipes', 4.38, 1, { y: 2.8, ry: W });
    L.put('fan', -4.36, -1.5, { y: 2.1, ry: E }); L.goal('fan', -4.2, -1.5, { h: 1.6 });
    L.decal('number', 2.5, 2, 3.88, 1, N, { a: 0.6 });
    if (mod) {
      L.put('sunlamp', -3.6, -3, 0.7); L.put('sunlamp', 3.6, -3, -0.7); L.light(-3, 2.2, -2.4, 0xfff0d8, 12, 10); L.light(3, 2.2, -2.4, 0xfff0d8, 12, 10); L.goal('lamp', -3.6, -3, { h: 2 });
      L.put('wallscreen', 0, -3.86, { y: 1.7, s: 1.2 }); L.light(0, 1.8, -3, 0x80a0e0, 6, 7);
      const t = table(L, 0, -0.6, 2.4, 1.1, 0.78, 'metal', 0x808890); L.put('laptop', 0.5, -0.6, { y: t }); L.put('papers', -0.6, -0.6, { y: t + 0.01, s: 0.6, solid: false });
      L.put('computer', 3.9, 1.5, W); L.put('cabinet', -4, 1.5, E); L.put('cabinet', -4, 2, E); L.put('chair2', -0.8, 0.4, N);
      panel(L, 0, 1.5, h, { i: 8, c: 0xfff0e0 });
      L.start(-2, 2.8, [0, -2]); L.spot('ringier', 1.8, -1.8, [-1, 2]);
      L.spot('hero', -0.9, 1.2, [0.6, 0]); L.spot('kent', 1.1, 0.9, [-0.9, 1.2]); L.focus = { x: 0, y: 1.7, z: -4 };
      L.dress('office', 0.6);
    } else {
      const t = table(L, 0.5, -0.5, 1.6, 0.9, 0.76, 'metal', 0x6a7068); L.put('steelchair', 0.5, 0.4, N); L.put('steelchair', 0.5, -1.4); L.solid(0.5, 0.4, 0.2); L.solid(0.5, -1.4, 0.2);
      const t2 = table(L, 3.6, -3.2, 1, 0.6, 0.8, 'wood', 0x6a5040); L.put('redphone', 3.6, -3.2, { y: t2, s: 1.3 }); L.goal('phone', 3.6, -3.2, { h: 1 });
      L.put('bunk', -3.8, 1.2, E); L.put('cot', 3.6, 1.5); L.put('suitcase', 3.6, 1.5, { y: 0.5, ry: W }); L.goal('case', 3.6, 1.5, { h: 0.9 });
      L.put('locker', 0.5, -3.6); lamp(L, 0.5, -0.5, h, 12, 0xffd8a0); L.light(-2.5, 2.4, 2.5, 0xc0d0b0, 4, 7);
      L.start(-1.5, 2.5, [0, -2]); L.spot('shi', 2.0, 0.6, [-1, 2]); L.dress('works', 0.8);
    }
  },

  hospital(L, o) {
    const h = 3.1, cast = o.cast || [];
    L.room(7, 6.4, h, { wall: 'plaster', tint: 0xd0dcd4, floor: 'tiles', ftint: 0xb0b8b4, ceil: 'plaster', ctint: 0xe0e8e8, dado: 'tiles', dadoTint: 0x90b0a8, surface: 'stone' }); L.amb = 'room';
    win(L, -3.39, -0.5, E, 1.0, 'curtains', { s: 1.3, shaft: o.time === 'sunset' ? 0xffa050 : 0xd0e0ff, tint: [0.7, 0.85, 0.85] });
    L.put('bed', -0.8, -1.9, { tint: 0xd0e0e8 }); L.put('medrig', -1.9, -2.4, { ry: 0.4 }); L.put('nightstand', 0.3, -2.8); L.put('medcab', 2.3, -2.75);
    L.put('door', 2, 3.09, N); L.put('wallclock', 3.39, 0, { y: 2.3, ry: W }); panel(L, 0, 0.5, h, { i: 6, c: 0xf0f8ff });
    L.light(-2.5, 1.8, -0.5, o.time === 'sunset' ? 0xff9040 : 0xd0e0ff, 6, 7);
    if (cast.includes('father')) { L.spot('father', -0.8, -1.7, S, { pose: 'lie', seat: 0.55, stay: true }); L.seat('hero', 'chair2', 0.5, -1.5, W); }
    else if (cast.includes('assassin')) { L.spot('hero', -0.8, -1.6, S, { pose: 'sit', seat: 0.55, stay: true }); L.spot('assassin', 0.9, -0.9, [-0.8, -1.6]); L.spot('shi', 1.7, 0.1, [-0.8, -1.6]); }
    else { L.spot('subject', -0.8, -1.6, S, { pose: 'sit', seat: 0.55, stay: true }); L.spot('hero', 0.8, -1.0, [-0.8, -1.6]); L.spot('keiko', 1.3, 0.4, [-0.8, -1.6]); }
    L.put('chair2', 2.8, 1.2, W); L.dress('clean', 0.6);
  },

  plane(L) {
    const h = 2.4; L.room(3.6, 12, h, { wall: 'shell', tint: 0xb0a898, floor: 'carpet', ftint: 0x404858, ceil: 'shell', ctint: 0xb8b4ac, surface: 'wood' }); L.amb = 'jet';
    for (const s of [-1, 1]) {
      L.box('shell', s * 1.45, 1.85, 0, 0.7, 0.5, 12, { tint: 0xa8a094, rz: s * 0.5 });
      L.box('glow', s * 1.0, h - 0.03, 0, 0.06, 0.02, 11, { tint: [0.5, 0.4, 0.3] });
      for (let z = -5; z <= 5; z += 1.25) { // rounded windows on the night
        for (const [mat, x, r, hh, tint] of [['shell', 1.69, 0.19, 0.2, 0x8a8478], ['glow', 1.675, 0.13, 0.16, [0.012, 0.02, 0.05]]]) {
          L.box(mat, s * x, 1.25 - hh / 2, z, 0.03, hh, r * 2, { tint, bevel: 0 });
          for (const y of [-1, 1]) L.cyl(mat, s * x, 1.25 + y * hh / 2 - 0.015, z, r, 0.03, { rz: Math.PI / 2, tint, n: 24 });
        }
      }
      L.box('darkwood', s * 1.69, 0.78, 0, 0.04, 0.06, 12, { tint: 0xc0a080 }); L.box('shell', s * 1.69, 0, 0, 0.03, 0.78, 12, { tint: 0x6a645c });
      for (const z of [-4.5, -3, 3, 4.5]) L.put('cabinseat', s * 1.0, z, { ry: N, solid: false });
    }
    L.seat('shi', 'cabinseat', -0.9, -0.9, S, { seat: 0.55 }); L.seat('hero', 'cabinseat', -0.9, 0.9, N, { seat: 0.55 });
    L.box('darkwood', -1.1, 0.72, 0, 1.15, 0.04, 0.6, { tint: 0xc0a080 }); L.cyl('chrome', -1.3, 0, 0, 0.04, 0.72, { tint: 0x909090 }); L.put('cabinseat', 1.0, -0.9, { solid: false }); L.put('cabinseat', 1.0, 0.9, { ry: N, solid: false });
    L.light(-0.5, 2.1, 0, 0xffd0a0, 6, 6); L.light(0, 2.1, -4, 0xffd0a0, 4, 6); L.light(0, 2.1, 4, 0xffd0a0, 4, 6);
  },

  snowfield(L, o) {
    const mem = has(o, 'memory');
    L.area(-16, 16, -22, 16); L.amb = 'wind'; L.surface = 'snow';
    L.land({ amp: 10, rim: 140, rimAt: 150, flat: 30, bumps: 0.4, tex: { ...SNOW } });
    const out = (x, z) => Math.abs(x) < 18 && z > -25 && z < 18;
    woods(L, ['pine', 'pine2', 'greytree'], ['pinefar'], 60, [-80, 80, -80, 70], out, { ghost: true });
    L.scatter(['drytuft', 'rock3'], 60, [-30, 30, -30, 30], { shadow: false, skip: (x, z) => Math.abs(x) < 6 });
    L.litter(['twigs', 'branch'], 30, [-16, 16, -22, 16], { decals: ['prints'] });
    L.start(0, 12, [0, -10]);
    if (mem) {
      // a library and a hearth standing in open snow
      for (let i = 0; i < 5; i++) { L.put('shelf', -9 + (i % 2) * 0.1, -2 - i * 1.75, { ry: E, y: -0.05 }); L.put('oldshelf', -4.5, -3 - i * 1.5, { ry: W, y: -0.05 }); }
      L.box('parquet', -6.8, -0.3, -5.5, 6, 0.36, 10, { flat: true }); L.put('books', -7.5, -4, { y: 0.06, solid: false }); L.put('globe', -7.8, -9);
      L.light(-6.8, 2.6, -5.5, 0xffd8a0, 12, 10); L.goal('shelf', -6.8, -5, { h: 1.3 });
      L.box('floor', 6, -0.3, -15, 7, 0.36, 7, { flat: true }); L.box('fieldstone', 6, 0, -18.6, 7, 3.6, 0.4, { solid: true, tint: 0xb0a090 });
      L.put('hearth', 6, -18.1, { y: 0.05 }); L.fire(6, 0.25, -17.9, 0.7, 22, 'fire'); L.put('rug', 6, -15.5, { y: 0.07, s: 1.3 });
      L.put('armchair', 3.8, -15.5, { ry: 2.2, y: 0.05 }); L.put('armchair', 8.2, -15.5, { ry: -2.2, y: 0.05 });
      const t = table(L, 6, -14.6, 0.8, 0.6, 0.6); L.put('wine', 6, -14.6, { y: t }); L.put('candles', 7.6, -17.8, { y: 0.06, solid: false });
      L.light(6, 2.5, -14, 0xffb080, 6, 9); L.goal('hearth', 6, -16.5, { h: 1, reach: 3.2 });
      L.spot('dream', -6.6, -7.5, [-6.8, 0], { follow: true });
      for (let i = 0; i < 6; i++) L.put('pillar', (i % 2 ? 1 : -1) * 13, 8 - i * 5, { s: 0.6, solid: 0.8, tint: 0xc0c0d0, ry: i });
    } else {
      L.put('car', -7, 6, { ry: 0.6 }); L.put('campfire', 2, -6, { s: 1.3 }); L.fire(2, 0.2, -6, 1.1, 30, 'fire'); L.emit('embers', 2, 0.3, -6, 0.4);
      L.put('log', 4.6, -6.5, { ry: 1.4, s: 0.6 }); L.put('firewood', 0, -8.5, 0.4);
      for (let i = 0; i < 14; i++) L.put('drytuft', 9 + L.r.range(-1.5, 1.5), 4 + L.r.range(-1.5, 1.5), { s: 1.8, ry: i, many: true });
      L.goal('stalks', 9, 4, { h: 0.8, work: 1.2, pose: 'pickup' }); L.goal('fire', 2, -6, { h: 0.8, work: 1 }); L.goal('call', -5, 4.5, { h: 1.3 });
      L.spot('dream', 1, -4, [2, -6], { stay: true });
    }
  },

  plaza(L, o, b) {
    const faith = has(o, 'faith'), night = o.time === 'night';
    slab(L, 'paving', 0, 0, 400, 400, { tint: 0xa8a8a4, tile: 4 }); L.area(-24, 24, -24, 26); L.surface = 'stone'; L.amb = 'town'; L.reach = 3.4; L.camDist = 5;
    skyline(L, 30, 160, 380, { k: 1.4 });
    const lawn = (x, z, w, d) => { L.box('granite', x, 0, z, w + 0.4, 0.15, d + 0.4, { tint: 0x909090 }); L.box('grass', x, 0, z, w, 0.17, d, { tint: [0.55, 1.2, 0.7], tile: 4, flat: true }); L.pad(x, z, 0.17, [w / 2, d / 2]); };
    for (let i = 0; i < 16; i++) L.decal(L.r.pick(['grime', 'cracks', 'scuffs']), L.r.range(-22, 22), 0.01, L.r.range(-22, 24), L.r.range(2, 5), null, { a: 0.35 });
    if (faith) {
      L.put('faithcenter', 0, -34, { solid: false }); L.put('monument', -9, 2, { ry: 0.4 });
      lawn(14, 0, 12, 30); for (let z = -12; z <= 12; z += 8) L.put('cypress', 16, z);
      for (let z = -16; z <= 16; z += 8) L.put('flagpole', -20, z, { tint: 0x4060a0 });
      L.start(0, 22, [0, -20]); L.focus = { x: 0, y: 5, z: -30 };
      L.goal('monument', -8, 4.5, { h: 2.5, gaze: [-9, 3, 2] }); L.put('papers', 6, 12, { solid: false, s: 1.2 }); L.goal('wilson', 6, 12, { h: 0.3 });
      L.spot('wu', 5, -4, [0, 5], { stay: true }); L.spot('keiko', 1.5, 20, [0, -20], { follow: true });
      L.goal('officers', 0, -18, { h: 1.6, gaze: [0, 1.6, -23] });
      folk(L, [[-2, -23, 0], [-0.7, -23.4, 0], [0.7, -23.4, 0], [2, -23, 0]], { who: ['officer1', 'officer2'] });
      L.light(0, 4, -24, 0x80a0ff, 30, 20, { tag: 'seal' });
      return;
    }
    L.put('assembly', 0, -54, { solid: false }); L.put('secretariat', 75, -90, { solid: false, ry: -0.5 });
    const cols = [0xc03030, 0x3050b0, 0xe0c040, 0x308050, 0xe0e0e0, 0xe08030, 0x40a0d0];
    for (let i = 0; i < 14; i++) L.put('flagpole', -22, 22 - i * 3.4, { tint: cols[i % 7], ry: 0.3 });
    lawn(15, -6, 14, 26); L.put('statue', 15, -8, { y: 0.17, ry: -0.6, solid: [1, 0.8] });
    for (const [x, z] of [[20, 4], [20, -16], [10, -17]]) L.put('maple', x, z, { s: 0.8 });
    L.put('knotgun', -8, 10, { ry: 0.5 }); L.put('fountain', -10, -10);
    for (const z of [-16, 0, 16]) for (const s of [-1, 1]) post(L, s * 6.5, z, s > 0 ? W : E, night);
    if (night) { L.light(0, 6, -24, 0xffc080, 80, 30); L.light(13, 3, -5, 0xffe0c0, 20, 12); L.light(-7, 4, 12, 0xffe0c0, 16, 10); }
    for (const z of [-8, 8]) L.put('streetbench', 7.2, z, W);
    L.put('car', 12, 22, { ry: W, tint: 0x303034 });
    L.focus = { x: 0, y: 10, z: -40 };
    const ids = b.tasks.map(t => t.id);
    if (ids.includes('statue')) { L.start(0, -20, [10, -8]); L.goal('statue', 13.5, -5.5, { h: 2.5, reach: 4 }); }
    else if (ids.includes('sun')) { L.start(0, -20, [0, 10]); L.goal('sun', 2, -6, { gaze: [60, 110, 150] }); L.goal('home', 0, 20, { gaze: [0, 2, 40] }); crowd(L, 90, [-30, 30, 40, 60], [0, 0]); folk(L, [[-4, 27, 3], [3, 28, 3.2], [6, 27.5, 3], [-7, 28, 3]]); }
    else { L.start(4, 22, [-4, 0]); L.goal('knot', -7, 12, { h: 2.4 }); L.spot('kent', -3, 0, [2, 15]); L.spot('shi', 5.5, 20.5, [0, 0], { follow: true }); L.goal('flags', -18, -4, { gaze: [-22, 9, -12] }); L.goal('door', 0, -22, { gaze: [0, 5, -40] }); }
  },

  hall(L, o, b) {
    const fut = has(o, 'future'), empty = has(o, 'empty'), h = 16;
    L.room(36, 40, h, { wall: 'wood', tint: fut ? 0x8090a8 : 0xb89a70, floor: 'carpet', ftint: fut ? 0x303848 : 0x3a5048, ceil: 'plaster', ctint: 0x504840, cam: 5, speed: 1, tile: 4 }); L.amb = 'hall';
    // the leaning golden wall and the starry dome
    L.box('marble', 0, 0, -18.5, 16, 17, 1, { tint: fut ? [0.5, 0.6, 0.8] : [1.3, 0.95, 0.45], rx: 0.12, tile: 3 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) L.box('wood', s * (9 + i * 1.5), 0, -19 + i * 0.5, 1.2, h, 1, { tint: fut ? 0x60708a : 0xa08058, ry: -s * 0.4 });
    L.extra('picture', { kind: fut ? 'insignia' : 'emblem', x: 0, y: 9, z: -17.2, w: 6, h: 6, ry: 0, glow: 1.2 });
    L.extra('dome', { x: 0, y: h - 0.05, z: 0, r: 9 });
    L.box('marble', 0, 0, -14, 14, 1.0, 5, { tint: 0x5a7a6a }); L.box('marble', 0, 1.0, -15, 8, 1.1, 1, { tint: 0x4a6a5a });
    const gilt = fut ? 0xa0b0c8 : 0xc8a050;
    L.box('chrome', 0, 0.92, -11.49, 14.04, 0.08, 0.06, { tint: gilt }); L.box('darkwood', 0, 2.1, -15, 8.2, 0.08, 1.2, { tint: 0xc0a080 }); L.box('chrome', 0, 1.95, -14.49, 8, 0.05, 0.04, { tint: gilt });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) L.box('marble', s * (7.9 - k * 0.25), 0, -12.5, 1.8 - k * 0.5, 0.2 * (k + 1), 2, { tint: 0x5a7a6a });
    L.box('carpet', 0, 0, 3, 2.6, 0.012, 28, { tint: fut ? 0x40507a : 0x7a3028, flat: true });
    L.put('lectern', 0, -12.2, { y: 1.0 }); L.pad(0, -14, 1.0, [7, 2.5]);
    for (let j = 0; j < 7; j++) for (const s of [-1, 1]) for (let k = 0; k < 1; k++) {
      const z = -5 + j * 3, x = s * (6.5 + j * 0.5); L.put('seats', x, z, { ry: s * 0.25, many: true, keep: true, tint: fut ? [0.6, 0.7, 0.9] : [0.75, 0.68, 0.62] });
      if (!empty) for (let i = 0; i < 6; i++) if (L.r() < 0.85) { const a = (i - 2.5) * 0.12, lx = Math.sin(a) * 12.8, lz = Math.cos(a) * 12.8 - 12, c = Math.cos(s * 0.25), sn = Math.sin(s * 0.25);
        const inner = s > 0 ? i : 5 - i;
        if (j < 4 && inner < 3) { L.person((fut ? ['crew', 'officer2', 'officer3', 'civ1'] : ['delegate', 'civ2', 'civ1', 'civ3'])[(i + j + (s > 0 ? 1 : 0)) % 4], x + lx * c + lz * sn, z - lx * sn + lz * c, N + s * 0.25 + a, { pose: 'sit', seat: 0.5, y: 0, keep: j < 2 && inner < 2 }); continue; }
        L.put('figure', x + lx * c + lz * sn, z - lx * sn + lz * c, { y: -0.45, ry: N + s * 0.25 + a, many: true, keep: true, solid: false, tint: fut ? L.r.pick([0x34445e, 0x4a3a34, 0x2e4a44]) : L.r.pick([0x2a2c34, 0x3a3a40, 0x4a4048, 0x303848]) }); }
    }
    for (const x of [-10, 0, 10]) for (const z of [-8, 4, 14]) L.light(x, 9, z, fut ? 0xc0d8ff : 0xffe0b8, 90, 30);
    L.shaft(0, h, -8, 0, 1, -12.5, 1.5, fut ? 0xa0c0ff : 0xffe0b0, 0.06); L.light(0, 5, -9, 0xfff0d8, 40, 14);
    for (const s of [-1, 1]) for (let z = -12; z <= 16; z += 7) { L.box('glow', s * 17.8, 3, z, 0.05, 9, 0.3, { tint: fut ? [0.2, 0.4, 0.8] : [0.6, 0.45, 0.25] }); L.box('wood', s * 17.7, 0, z + 3.5, 0.5, h, 1.2, { tint: fut ? 0x60708a : 0x90704c }); }
    L.focus = { x: 0, y: 4, z: -14 };
    L.spot('say', 0, -12.8, S, { y: 1.0, stay: true });
    if (b.mode === 'scan') {
      L.eye = [0, 2.6, 4]; L.fov = 50;
      [['tyler', -5, -8.5], ['diaz', 5.5, -9], ['hines', -1.2, -3]].forEach(([id, x, z]) => { L.spot(id, x, z, [0, -13], { stay: true, turn: true }); L.at(id, x, 1.6, z, { who: id, zoom: 22 }); });
    } else if (empty) { L.spot('say', 0.8, -9.5, [-0.8, -9], { y: 0 }); L.spot('hero', -0.8, -9, [0.8, -9.5]); }
    else { pair(L, 0, -8.5, 'a', 1.1, 0.2); L.spot('b', 2.6, -7, [0, -8.5]); L.cam('rig', [4.5, 2.4, -3.5], [0, 2.2, -10], 50); }
  },

  office(L, o) {
    const h = 3.4;
    L.room(10, 8, h, { wall: 'plaster', tint: 0xd8d0c0, floor: 'parquet', ftint: 0xc0a890, dado: 'darkwood', dadoTint: 0xc0a080, trim: 0x4a3020, crown: 0xe8e0d0 }); L.amb = 'room';
    for (const x of [-3, 0, 3]) win(L, x, -3.89, S, 0.9, 'curtains', { s: 1.4, shaft: x ? null : 0xfff0d8 });
    L.put('bigdesk', 0, -2); L.put('greychair', 0, -2.9); L.put('flagpole', -4.2, -3.2, { s: 0.28, tint: 0x5090d0, solid: 0.5 }); L.put('flagpole', 4.2, -3.2, { s: 0.28, tint: 0xe0e0e0, solid: 0.5 });
    L.put('shelf', -4.7, 0.5, E); L.put('shelf', -4.7, 2.2, E); L.put('sofa', 4.4, 1, W); L.put('coffeetable', 3.2, 1, W); L.put('globe', 3.8, -1.6); L.put('rug', 0, 0.8, { s: 1.6 });
    L.put('painting', 4.89, 1, { y: 2, ry: W, s: 1.5 }); L.put('door', 0, 3.89, N);
    lamp(L, 0, 0.5, h, 8); L.light(0, 2.5, -2.5, 0xfff0e0, 6, 8);
    pair(L, 0, 0.6, 'a', 1, 0.15); L.focus = { x: 0, y: 1.5, z: -4 };
    if (o.kind) { L.put('papers', 0, -2, { y: 0.83, solid: false }); }
    L.dress('grand', 1);
  },

  lab(L, o, b) {
    const h = 4.2, B = bay(L, 14, 12, h, { wall: 'shell', tint: 0xb8c0c8, floor: 'terrazzo', ftint: 0xa0a8b0, tech: 0x8090a0, surface: 'stone' });
    if (b.mode === 'rig') {
      L.put('scanner', 0, -2.5); L.light(0, 1.6, -1.5, 0x60a0ff, 14, 10); L.extra('holo', { x: 0, y: 1.4, z: -2.5, r: 0.5, color: 0x60a0ff });
      for (const s of [-1, 1]) { L.put('console', s * 4, -4.5, -s * 0.4); L.put('rack', s * (B.x - 0.5), -2, s < 0 ? E : W); L.put('rack', s * (B.x - 0.5), -1, s < 0 ? E : W); L.put('medcab', s * (B.x - 0.4), 2.5, s < 0 ? E : W); }
      L.cam('rig', [2.6, 1.8, 2.5], [0, 1.4, -2.5], 50); L.noHero = true;
    } else {
      for (let i = 0; i < 6; i++) L.put('rack', -5 + i * 1.0, -B.z + 0.5);
      L.put('mainframe', 3.5, -B.z + 0.6, { s: 0.6 });
      L.put('holotable', -2.5, -1); L.extra('holo', { x: -2.5, y: 1.8, z: -1, r: 0.7, color: 0xff9040, color2: 0xffd080 }); L.light(-2.5, 2.2, -1, 0xff9040, 10, 8);
      L.goal('sim', -2.5, -1, { h: 1.6, reach: 3 }); L.burst = { x: -2.5, y: 1.8, z: -1 };
      L.put('labbench', 4.5, 2.5, W); L.put('labbench2', -5.8, 2.5, E); L.put('computer', 5.8, -1.5, W); L.put('wallscreen', B.x, -1.5, { y: 2.6, ry: W, s: 0.9 });
      L.start(0, 5, [0, -3]); L.spot('allen', 2.5, -2.5, [0, 3]);
      L.person('civ2', 5, -1.5, E, { pose: 'work' });
    }
    for (const x of [-3.5, 3.5]) for (const z of [-2.5, 2.5]) panel(L, x, z, h, { i: 9 });
    L.put('hatch', 4, B.z, N); L.dress('clean', 1);
  },

  bamboo(L) {
    const px = z => Math.sin(z * 0.12) * 3;
    L.area(-14, 14, -24, 18); L.amb = 'night'; L.path = { z0: -23, z1: 17, x: px, w: z => 3 + 4 * smooth(1 - Math.abs(z + 14) / 8) };
    L.land({ amp: 6, rim: 50, rimAt: 80, flat: 20, bumps: 0.2, tex: { a: 'leaves', b: 'paving', tintA: [0.7, 0.9, 0.6], tintB: [0.8, 0.8, 0.8], mask: (x, z) => clamp(1.5 - Math.abs(x - px(z)), 0, 1) } });
    L.scatter(['bamboo'], 150, [-22, 22, -36, 28], { skip: (x, z) => Math.abs(x - px(z)) < L.path.w(clamp(z, -23, 17)) + 0.8 && z > -28 && z < 22, s0: 0.9, s1: 1.3, ghost: true });
    L.scatter(['bamboo'], 160, [-45, 45, -55, 40], { skip: (x, z) => Math.abs(x - px(z)) < L.path.w(clamp(z, -23, 17)) + 1 && z > -28 && z < 22, s0: 0.9, s1: 1.3, ghost: true });
    L.scatter(['bush'], 50, [-25, 25, -36, 28], { skip: (x, z) => Math.abs(x - px(z)) < L.path.w(clamp(z, -23, 17)) + 1.5, shadow: false, ghost: true, s0: 0.6, s1: 1.1 });
    L.scatter(['fern', 'rock3'], 80, [-20, 20, -30, 24], { skip: (x, z) => Math.abs(x - px(z)) < 2, shadow: false, ghost: true });
    for (let z = 12; z > -20; z -= 8) { const s = (z / 8) % 2 ? 1 : -1, x = px(z) + s * 2.2; L.put('stonelantern', x, z); L.light(x, 1.5, z, 0xffa050, 8, 9, true); }
    L.light(px(-14), 6, -14, 0x90a8ff, 20, 16);
    L.litter(['twigs', 'stones'], 60, [-10, 10, -24, 18], { decals: ['moss'] });
    L.start(px(15), 15, [px(5), 5]); L.spot('hines', px(-13) + 1, -13, [px(-13), -30]);
    L.goal('moon', px(-17) - 1.5, -17, { gaze: [px(-17), 70, -80] });
  },

  desert(L, o) {
    const valley = has(o, 'valley'), mob = has(o, 'crowd');
    L.area(-26, 26, -30, 24); L.amb = 'wind'; L.surface = 'sand'; L.reach = 3.5; L.camDist = 5;
    L.land({ amp: 8, rim: valley ? 160 : 90, rimAt: valley ? 60 : 250, flat: 30, bumps: 0.3, tex: { ...SAND, mask: (x, z) => clamp((fbm(x * 0.04, z * 0.04, 3, 3) - 0.4) * 3, 0, 1) } });
    L.scatter(['drytuft', 'sumac'], 70, [-50, 50, -50, 40], { skip: (x, z) => Math.abs(x) < 5, s0: 0.5, s1: 1, tint: [1.1, 0.95, 0.7] });
    L.scatter(['rock1', 'rock2', 'rock4'], valley ? 30 : 14, [-60, 60, -60, 40], { skip: (x, z) => Math.hypot(x, z) < 14, s0: 1, s1: 2.5 });
    L.litter(['stones'], 100, [-26, 26, -30, 24], { decals: ['prints', 'cracks'] });
    L.start(0, 18, [0, -20]); L.focus = { x: 0, y: 8, z: -200 };
    if (has(o, 'obelisk')) {
      L.put('obelisk', 0, -4); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; if (Math.abs(Math.sin(a)) > 0.3 || Math.cos(a) < 0) L.put('fence', Math.sin(a) * 6, -4 + Math.cos(a) * 6, { ry: a }); }
      L.put('jeep', -10, 14, { ry: 2.6, tint: 0xc0b090 });
      L.goal('obelisk', 0, -1.5, { h: 2, gaze: [0, 2, -4] }); L.goal('sunrise', 8, -14, { gaze: [8, 12, -300] }); L.spot('allen', 1.8, 16, [0, -10], { follow: true });
    } else if (valley) {
      L.put('car', -5, 4, { ry: 2.8 }); L.eye = [0, 1.7, 0]; L.fov = 60;
      L.at('past', 6, 0, -8); L.extra('pools', { x: 6, y: L.height(6, -8), z: -8 });
      L.at('light', -160, 260, -400, { move: [[-160, 260, -400], [60, 200, -420]], star: 0xa0d0ff, big: 3 });
      L.at('halt', 60, 200, -420, { move: [[60, 200, -420], [0, 40, -500]], star: 0xa0d0ff, big: 3 });
    } else if (mob) {
      L.put('car', 4, 20, { ry: 3 });
      L.spot('hines', -2, 4, [0, 18], { stay: true }); L.spot('jonathan', 3, -6, [0, 10], { stay: true }); L.spot('shi', -1.5, 16.5, [0, 0], { follow: true });
      L.goal('crowd', 0, -14, { h: 1.5, gaze: [0, 1, -40] });
      crowd(L, 420, [-60, 60, -70, 10], [0, -8], { m: 'kneeler', skip: (x, z) => Math.abs(x) < 6 && z > -18, tints: [0x80c0ff, 0xffc080, 0xa0ffa0, 0xff90c0, 0xc0a0ff, 0xffffff] });
      for (const [x, z, c] of [[-12, -10, 0x80c0ff], [12, -12, 0xffc080], [0, -26, 0xc0a0ff], [-14, 4, 0xa0ffa0], [14, 2, 0xff90c0]]) L.light(x, 3, z, c, 60, 26);
      folk(L, [[-7, -2, 1.6, 'kneel'], [7, 0, -1.6, 'kneel'], [-7.5, -12, 1.2, 'kneel'], [7.5, -14, -1.4, 'kneel']]);
    }
  },

  eden(L, o, b) {
    const winter = o.time === 'winter', shore = x => Math.sin(x * 0.06) * 2.5;
    const lakeD = (x, z) => Math.hypot(x / 1.4, z + 160) - 160 + shore(x) * 0.5;
    L.area(-22, 22, winter ? -40 : -12, 26); L.amb = winter ? 'wind' : 'meadow'; L.reach = 3.2; L.surface = winter ? 'snow' : 'grass';
    L.land({ amp: 8, flat: 30, bumps: 0.25, margin: 8,
      fn: (x, z, h) => { const d = lakeD(x, z); if (d < 0) return Math.max(-8, d * 0.25); return (Math.max(0, h) * 0.5 + smooth(d / 60) * 4) * smooth(d / 8) + 0.1 + peaks(x, z + 120, 330, 650); },
      tex: { ...(winter ? SNOW : GREEN), rock: 'cragrock', tintR: [0.55, 0.55, 0.6], snow: winter ? 0 : 160, cx: 0, cz: -40, inner: 140, innerZ: 200, n: 240, size: 2200, slope: 0.85, mask: (x, z) => clamp(Math.max(1 - lakeD(x, z) / 3, 1.2 - Math.abs(x - Math.sin(z * 0.15) * 1.5) / 1.3), 0, 1) },
      grass: winter ? null : { ...MEADOW, tall: 0.25, cx: 0, cz: 14, span: 140, spanZ: 80, mask: (x, z) => (lakeD(x, z) < 2 || Math.abs(x - Math.sin(z * 0.15) * 1.5) < 1.2 ? 0 : 1) } });
    if (winter) {
      L.extra('ice', { x: 0, y: -0.3, z: -160, w: 700, d: 500 });
      const g0 = L.height; L.floor = (x, z) => Math.max(-0.3, g0(x, z)); L.iceZ = 0;
    } else {
      L.water = { y: -0.5, x: 0, z: -160, w: 700, d: 500, color: 0x0a2a48, shallow: 0x2a6a90, wave: 0, chop: 0.15 };
      L.shape = p => { if (Math.abs(p.x) < 1.1 && p.z < 3 && p.z > -10.5) return; if (p.z < 2.5 && Math.abs(p.x) < 2.2) { p.x = clamp(p.x, -0.9, 0.9); p.z = Math.max(p.z, -10); } else { p.x = clamp(p.x, -21.5, 21.5); p.z = clamp(p.z, 2.8, 25.7); } };
    }
    if (!winter) { L.put('pier', 0, 1.5, { y: 0.3, solid: false, sv: [1, 1, 1.2] }); L.pad(0, -4.4, 0.3, [1.2, 6.2]); }
    L.put('lodge', 0, 34, { ry: N, solid: false, dy: -0.3 });
    if (!winter) L.put('sailboat', 5, -9, { y: -0.5, ry: 0.3, solid: false });
    const off = (x, z) => lakeD(x, z) < 5 || (Math.abs(x) < 24 && z < 48);
    L.scatter(winter ? ['pine', 'pine2', 'greytree'] : ['pine', 'pine2', 'birch', 'oak'], 120, [-120, 120, -60, 110], { skip: off, ghost: true });
    L.scatter(winter ? ['pinefar'] : ['pinefar', 'oakfar'], 600, [-500, 500, -520, 250], { skip: (x, z) => off(x, z) || (Math.abs(x) < 120 && z > -60 && z < 110) || L.height(x, z) > 200, s0: 1.4, s1: 2.4, shadow: false, ghost: true });
    if (!winter) L.scatter(['bush', 'flowers'], 50, [-30, 30, 4, 28], { skip: (x, z) => Math.abs(x) < 14 && z < 24, s0: 0.7, s1: 1.1, ghost: true });
    L.scatter(winter ? ['rock3'] : ['tufts', 'rock3'], winter ? 20 : 60, [-50, 50, -6, 8], { skip: (x, z) => Math.abs(lakeD(x, z)) > 3 || Math.abs(x) < 3, shadow: false, ghost: true });
    L.litter(['stones', 'twigs'], 60, [-22, 22, 4, 26], { decals: ['prints'] });
    L.focus = { x: 0, y: 60, z: -500 };
    L.goal('pier', 0, -9, { gaze: [0, 40, -400] });
    if (winter) {
      L.start(-14, 14, [-10, 0]); L.goal('shore', -14, 4, { gaze: [-60, 30, -300] }); L.goal('ice', 12, -30, { auto: true, reach: 4 });
      if (b.mode === 'rig') { L.spot('hero', 12, -30.0, [12, 0], { pose: 'haul' }); L.extra('hole', { x: 12, y: -0.28, z: -31, r: 1.8 }); L.cam('rig', [15.5, 1.3, -26.5], [12, 0.1, -30], 50); }
    } else if ((o.cast || []).includes('tyler')) {
      L.start(0, 22, [0, 0]);
      L.spot('xia', -10, 14, [0, 20], { run: [-14, 8] }); L.put('stonebench', 10, 7, { ry: N }); L.seat('tyler', null, 10, 7, N, { seat: 0.5 }); L.marks['@tyler'].leave = true;
      L.spot('yan', -4, 22, [0, 10], { stay: true });
    } else {
      L.start(6, 20, [0, 0]); L.spot('kent', 7.5, 18.5, [0, 0], { follow: true });
      L.goal('hearth', 0, 25, { h: 1.6, gaze: [0, 3, 32] });
      L.put('cask', -9, 12, 0.4); L.put('crate', -10.2, 12.6, 0.2); L.put('oldtable', -7, 13.5); L.goal('cask', -9, 12, { h: 0.9 });
    }
  },

  villa(L, o) {
    const empty = has(o, 'empty'), rain = o.time === 'rain', h = 4.2;
    L.room(14, 11, h, { wall: 'planks', tint: 0xc8a888, floor: 'floor', ftint: 0xc0a080, ceil: 'planks', ctint: 0x907860, cam: 3.6, speed: 0.85, reach: 2.2 }); L.amb = rain ? 'rainin' : 'room';
    for (let x = -6; x <= 6; x += 2.4) L.put('beam', x, 0, { y: h - 0.15, sv: [1.3, 1.3, 1.85] });
    L.box('fieldstone', 0, 0, -5.3, 4, h, 0.3, { tint: 0xb0a898, solid: true }); L.put('hearth', 0, -4.95, { s: 1.2 });
    if (empty) { L.emit('embers', 0, 0.3, -4.7, 0.4); L.light(0, 0.6, -4.3, 0xff5020, 5, 7, true); }
    else if (rain) L.fire(0, 0.2, -4.75, 0.8, 26, 'fire');
    L.goal('hearth', 0, -4.4, { h: 0.9, reach: 2.8 });
    for (const s of [-1, 1]) { win(L, s * 4.3, -5.39, S, 1, 'curtains', { s: 1.5, tint: [0.6, 0.3, 0.25], shaft: rain ? null : 0xfff0d8 }); L.put('shelf', -6.7, -2 + s * 0.9 - 0.5, E); }
    L.put('rug', 0, -2, { s: 1.7 }); L.put('sofa', -2.8, -1.8, E); L.put('armchair', 2.8, -2.4, W - 0.3);
    const t = table(L, 0, -1.8, 1.1, 0.7, 0.5, 'darkwood', 0xc0a080); if (!empty) L.put('wine', 0, -1.8, { y: t, s: 1.3 }); L.goal('wine', 0, -1.8, { h: 0.9 });
    stand(L, -3.2, -3.6, 6); L.put('firewood', 2.6, -4.9); L.put('piano', 6.2, -3, W);
    L.put('door', 0, 5.39, N); L.put('coatrack', 1.6, 5.2, N); L.goal('door', 0, 4.6, { h: 1.4 });
    // the nursery corner
    if (empty) L.box('planks', 3.6, 0, 4.4, 0.15, 2.2, 2.0, { tint: 0xc8a888, solid: true, cam: true });
    if (empty) { L.put('crib', 5.4, 3.6, { ry: 0.2 }); L.goal('nursery', 5.4, 3.6, { h: 1 }); L.put('dresser', 6.5, 1.2, W); L.light(5.4, 2.2, 3.4, 0x90a8e0, 4, 6); win(L, 6.89, 3.6, W, 1.2, null); }
    else { L.put('ktable', 5, 3); L.put('kchair', 5, 2.1); L.put('kchair', 5, 3.9, N); }
    win(L, -6.89, 2.5, E, 1, 'curtains', { s: 1.3, tint: [0.6, 0.3, 0.25] }); L.put('desk', -6.5, 2.5, E); L.put('clock', -4, 5.15, N);
    lamp(L, 0, 1.5, h, empty ? 3 : 8, empty ? 0xa0b0d0 : 0xffc080); lamp(L, 5, 2.5, h, 4);
    L.focus = { x: 0, y: 1.2, z: -5 };
    if (empty) { L.start(-4.5, 3, [0, -3]); pair(L, -0.5, 1.2, 'say', 1.1, 0.2); L.light(-0.5, 3, 2, 0xffd0a0, 10, 10); }
    else { L.start(-1, 1.5, [0, 5]); L.spot('yan', 0.3, 4.3, [0, 0], { hidden: 'door', follow: true }); }
    if (o.kind) { L.seat('hero', null, -2.7, -1.8, E, { seat: 0.45 }); L.seat('shi', null, 2.7, -2.4, W - 0.3, { seat: 0.45 }); L.cam('rig', [-0.6, 1.5, 0.2], [2.4, 1.0, -2.4], 50); }
    L.dress('home', 0.8);
  },

  snowline(L) {
    L.area(-12, 12, -12, 12); L.amb = 'wind'; L.surface = 'snow';
    L.land({ amp: 4, flat: 20, bumps: 0.3, fn: (x, z, h) => h - Math.max(0, -z - 14) * 0.5 * (1 - smooth((-z - 300) / 200)) + Math.max(0, z - 15) * 0.5 + peaks(x, z, 400, 600, 8),
      tex: { ...SNOW, b: 'drygrass', snow: 0, mask: (x, z) => clamp((-z - 20) / 60 + (fbm(x * 0.05, z * 0.05, 1, 2) - 0.6), 0, 1), size: 2200, n: 200 } });
    L.put('jeep', -6, 5, { ry: 2.5 }); L.put('sign', 6, -6, { ry: -0.4, tint: 0xff8060 });
    L.scatter(['rock1', 'rock2', 'rock4', 'rock5'], 30, [-40, 40, -30, 40], { skip: (x, z) => Math.hypot(x, z) < 8, s0: 0.8, s1: 2.5 });
    L.scatter(['pinefar'], 300, [-500, 500, -500, -80], { s0: 1.5, s1: 2.5, shadow: false, ghost: true });
    pair(L, 0, -4, 'yan', 0.8, 0.2); L.focus = { x: 0, y: 40, z: -500 };
  },

  gallery(L) {
    const h = 7; L.room(12, 40, h, { wall: 'plaster', tint: 0x8a4a40, floor: 'parquet', ftint: 0xc8a888, ftile: 3, ceil: 'plaster', ctint: 0xc8b898, dado: 'marble', dadoTint: 0x8a8078, crown: 0xc8a860, trim: 0x3a2a20, cam: 3.8, speed: 0.9, reach: 2.8, tile: 4 }); L.amb = 'hall';
    for (let z = -16; z <= 16; z += 8) {
      L.box('plaster', 0, h - 0.8, z + 4, 12, 0.8, 0.8, { tint: 0xc8b898 });
      L.box('glow', 0, h - 0.02, z, 4, 0.02, 5, { tint: [0.05, 0.07, 0.14] });
      for (const s of [-1, 1]) L.box('marble', s * 5.75, 0, z + 4, 0.4, h, 0.9, { tint: 0xb0a898 });
    }
    const kinds = ['land', 'portrait', 'sea', 'still', 'land2', 'portrait2'];
    let k = 0;
    for (const z of [16, 8, 0, -8]) for (const s of [-1, 1]) {
      if (z === 0 || (z === -8 && s > 0)) continue;
      L.extra('picture', { kind: kinds[k++ % 6], x: s * 5.86, y: 2.8, z, w: 3.6, h: 2.6, ry: -s * E, frame: true });
      L.light(s * 3.8, 4.5, z, 0xffd8a8, 16, 9);
    }
    L.goal('masters', -4.5, 8, { h: 2.2, gaze: [-6, 2.8, 8] });
    L.put('vitrine', -3.5, -1); L.put('vitrine', -3.5, 1.5); L.put('bust', -5, 0.2, E); L.extra('picture', { kind: 'mural', x: -5.86, y: 3.4, z: 0, w: 5, h: 2.4, ry: E, frame: true });
    L.light(-3, 4, 0, 0xffd8a8, 16, 9); L.goal('relics', -3.5, 0.2, { h: 1.6, reach: 3 });
    L.put('goldmask', 4, 0, W); L.light(3, 3.5, 0, 0xffe0a0, 14, 7); L.goal('mask', 4, 0, { h: 1.6 });
    for (const s of [-1, 1]) { L.put('bust', s * 4.8, -12, -s * E); L.put('bust', s * 4.8, 12, -s * E); }
    L.put('stonebench', 0, 6, { ry: E, s: 0.9 }); L.put('stonebench', 1.5, -8, { ry: E, s: 0.9 });
    // the small portrait alone on its own wall
    L.box('plaster', 0, 0, -17, 5, 4.5, 0.5, { tint: 0x6a6458, solid: true, cam: true });
    L.extra('picture', { kind: 'mona', x: 0, y: 1.9, z: -16.72, w: 0.8, h: 1.15, ry: 0, frame: true }); L.light(0, 3.6, -15, 0xffe0b8, 12, 8);
    L.shaft(0, h, -14, 0, 1.5, -16.6, 0.8, 0xffe0b8, 0.05);
    L.goal('mona', 0, -15, { h: 1.8, gaze: [0, 1.9, -16.7] });
    L.start(0, 18, [0, 0]); L.spot('yan', 1.2, 17, [0, 0], { follow: true });
    L.spot('hero', -0.9, -14.0, [0.7, -14.6]); L.spot('a', 0.8, -14.7, [-0.9, -14.0]); L.marks['@yan2'] = L.marks['@a'];
    L.cam('rig', [-1.9, 1.6, -12.9], [0.5, 1.45, -14.8], 40); L.light(0.5, 3, -13, 0xffe0b8, 8, 7);
    L.focus = { x: 0, y: 2, z: -17 };
  },

  study(L) {
    const h = 3.6;
    L.room(9, 8, h, { wall: 'wallpaper', tint: 0x6a7a68, floor: 'parquet', dado: 'darkwood', dadoTint: 0xc0a080, crown: 0xd8d0c0, trim: 0x3a2a20 }); L.amb = 'room';
    win(L, 0, -3.89, S, 1, 'curtains', { s: 1.5, shaft: 0xffd8a8, tint: [0.3, 0.4, 0.3] });
    for (const x of [-3, 3]) { L.put('shelf', x, -3.7); L.put('shelf', x * 0.8, 3.7, N); }
    L.put('bigdesk', 0, -2.2); L.put('greychair', 0, -3.1); L.put('hearth', -4.1, 0.5, E); L.fire(-3.95, 0.2, 0.5, 0.5, 12);
    L.put('armchair', -2.4, 2.2, 2.6); L.put('globe', 3.6, -2.4); L.put('clock', 4.2, 0, W); L.put('rug', 0, 0.8, { s: 1.5 }); L.put('painting2', 4.39, 2, { y: 2, ry: W, s: 1.4 });
    L.put('door', 0, 3.89, N); lamp(L, 0, 0.5, h, 8); stand(L, -3.8, 3, 5);
    pair(L, 0.5, 0.6, 'breaker', 1.1, 0.3); L.focus = { x: 0, y: 1.5, z: -4 }; L.dress('home', 0.5);
  },

  launch(L, o) {
    const fare = has(o, 'farewell');
    L.area(-20, 20, -20, 20); L.surface = 'stone'; L.amb = 'wind';
    L.land({ amp: 2, flat: 100, bumps: 0, tex: { a: 'drygrass', b: 'sand', tintA: [0.7, 0.8, 0.6], inner: 200 } });
    slab(L, 'concrete', 0, fare ? 0 : -150, fare ? 200 : 120, fare ? 200 : 120, { y: 0.05, tint: 0x8a8a88, tile: 8 });
    if (fare) {
      L.height = () => 0.05;
      L.put('gantry', -60, -160, { solid: false }); L.put('rocket', -60, -160, { solid: false });
      L.put('spaceplane', 30, -40, { y: 2.1, ry: -2.2, solid: false });
      for (let i = 0; i < 8; i++) L.box('plain', -40 + i * 12, 0.05, -20, 6, 0.01, 0.4, { tint: 0xd0b040, flat: true });
      for (let i = 0; i < 12; i++) L.put('figure', 14 + (i % 6) * 1.1, -22 - Math.floor(i / 6) * 1.4, { ry: -0.6, tint: 0x222a3a, many: true, keep: true, solid: false });
      L.put('floodlight', -18, -14, { ry: 0.8 }); L.put('jeep', -12, 6, 1); L.put('cargo', 10, -12, 0.3);
      for (let i = 0; i < 12; i++) L.decal(L.r.pick(['grime', 'cracks', 'scorch']), L.r.range(-15, 15), 0.06, L.r.range(-15, 15), 4, null, { a: 0.4 });
      pair(L, 0, 0, 'chang', 0.9, -0.5); L.focus = { x: 30, y: 6, z: -40 };
    } else {
      L.put('gantry', 0, -150, { solid: false, y: 0 }); L.extra('rocket', { x: 0, y: 0, z: -150 });
      for (const s of [-1, 1]) { L.put('floodlight', s * 45, -120, { ry: s * -2.4, s: 1.5, solid: false }); L.shaft(s * 45, 18, -120, 0, 35, -150, 5, 0xfff0d8, 0.015); }
      L.light(20, 45, -100, 0xfff0e0, 500, 150); L.put('watertower', 70, -170, { s: 2, solid: false });
      L.water = { y: -0.2, x: 0, z: -900, w: 3000, d: 1200, color: 0x040c14, shallow: 0x0c2434, wave: 0, chop: 0.6 };
      L.cam('rig', [40, 12, 20], [0, 32, -150], 45); L.noHero = true;
    }
  },

  fusion(L) {
    L.area(-22, 22, -22, 26); L.amb = 'meadow'; L.reach = 3.2;
    const melt = (x, z) => smooth((Math.hypot(x, z + 40) - 58 + fbm(x * 0.05, z * 0.05, 2, 2) * 10) / 10);
    L.land({ amp: 8, rim: 120, rimAt: 200, flat: 40, bumps: 0.2, tex: { a: 'grass', b: 'snow', rock: 'cragrock', tintA: [0.55, 1.2, 0.7], tintB: [1, 1, 1.05], mask: melt, inner: 120 }, grass: { ...MEADOW, tall: 0.2, mask: (x, z) => (melt(x, z) > 0.3 || Math.abs(x) < 2 ? 0 : 1) } });
    L.put('reactor', 0, -62, { solid: false }); L.emit('smoke', -28, 22, -62, 3, 0xd0d0d0);
    for (let x = -24; x <= 24; x += 3) if (Math.abs(x) > 3) L.put('fence', x, -23, { many: true, keep: true, solid: false });
    L.box('paving', 0, -0.3, 0, 3.5, 0.36, 60, { tint: 0xa0a0a0, flat: true });
    L.goal('road', 0, 24, { gaze: [0, 5, 100] }); L.spot('ding', 5, -12, [0, 0], { stay: true });
    L.scatter(['blossom', 'blossom', 'appletree'], 34, [-40, 40, -36, 20], { skip: (x, z) => Math.abs(x) < 4 || melt(x, z) > 0.3, pad: 5 });
    L.scatter(['flowers', 'bush'], 50, [-30, 30, -30, 18], { skip: (x, z) => Math.abs(x) < 3, shadow: false });
    L.scatter(['pine', 'greytree'], 60, [-120, 120, -100, 140], { skip: (x, z) => melt(x, z) < 0.8, ghost: true });
    L.scatter(['pinefar'], 300, [-400, 400, -400, 300], { skip: (x, z) => Math.hypot(x, z) < 130, s0: 1.3, s1: 2, shadow: false, ghost: true });
    L.put('car', 6, 30, { ry: 3, tint: 0x404850 }); L.litter(['stones'], 40, [-20, 20, -20, 26]);
    L.start(0, 14, [0, -20]); L.focus = { x: 0, y: 15, z: -60 };
  },

  balcony(L) {
    L.surface = 'stone'; L.area(-8, 8, -4, 4); L.amb = 'night';
    slab(L, 'granite', 0, 2, 18, 12, { tint: 0x808088 });
    for (let x = -7.5; x <= 7.5; x += 3) L.put('railings', x, -4, { solid: false });
    L.box('windows', 0, -60, 14, 30, 80, 12, { tile: 12 }); L.box('concrete', 0, -60, 2, 18, 59.6, 12, { tint: 0x606068 });
    L.box('glow', 0, 0.2, 7.95, 10, 2.6, 0.05, { tint: [0.35, 0.26, 0.15] }); L.light(0, 2.5, 5, 0xffc890, 12, 12); L.light(-3, 4, -3, 0x90a8ff, 8, 12);
    L.put('planter', -7, 2); L.put('planter', 7, 2); L.put('cafetable', 5, 1);
    skyline(L, 60, 80, 500, { y: -70, k: 1.1 });
    L.extra('flares', { n: 7 });
    pair(L, 0, -2.6, 'chang', 0.9, 0); L.focus = { x: 0, y: 30, z: -300 };
  },

  ward(L, o) {
    const home = has(o, 'home'), hear = has(o, 'hearing'), h = 3.6;
    L.room(11, 9, h, { wall: 'shell', tint: home ? 0xc8b8a4 : 0xc8d0d8, floor: home ? 'parquet' : 'terrazzo', ftint: home ? 0xd0b8a0 : 0xd0d8e0, ceil: 'shell', ctint: 0xd0d4d8, surface: 'stone', gaps: { n: null }, cam: 3.4 }); L.amb = 'hum';
    viewport(L, 11, -4.5, h, { y0: 0.5, top: 0.4, mat: 'shell', tint: home ? 0xc8b8a4 : 0xc8d0d8, frame: 0xc0c8d0, post: 0.12, gap: 5.5 });
    L.extra('backdrop', { kind: 'city', z: -5 });
    for (const s of [-1, 1]) { L.box('glow', s * 5.38, 0.1, 0, 0.03, 0.04, 8.6, { tint: home ? [0.6, 0.4, 0.2] : [0.2, 0.45, 0.7] }); L.box('glow', s * 3, h - 0.02, 0, 0.3, 0.02, 7, { tint: [0.5, 0.5, 0.5] }); }
    L.light(-2.5, 3, 0, home ? 0xffd8b0 : 0xe0f0ff, 10, 10); L.light(2.5, 3, 0, home ? 0xffd8b0 : 0xe0f0ff, 10, 10);
    L.put('planter', 4.7, 3.7); L.put('planter', -4.7, -3.7);
    if (home) {
      L.put('lounge', 0, 1.5, N); L.put('glasstable', 0, -0.4); L.put('cup', 1.8, 1.2); L.put('rug', 0, 0, { s: 1.8, tint: 0xa0a8b0 });
      L.extra('panel', { x: -5.3, y: 1.8, z: 0, w: 3, h: 1.6, ry: E, color: 0xffb070, kind: 2 });
      L.put('robot', 4, -1, { ry: W });
      if (o.kind) { L.spot('hero', 0, 1.4, N, { pose: 'sit', seat: 0.5 }); L.extraCast = ['shi']; L.spot('shi', -1.9, 0.6, [0, 1.4]); L.cam('rig', [2.4, 1.6, -2.2], [-0.5, 1, 1.2], 50); }
      else { L.spot('hero', -1.2, -2, [1, -2.2]); L.spot('guo', 1, -2.4, [-1.2, -2]); L.spot('shi', -0.4, -3.2, [1, -2.4]); }
    } else if (hear) {
      for (let i = -2; i <= 2; i++) L.extra('panel', { x: i * 1.7, y: 1.8, z: -3 + Math.abs(i) * 0.5, w: 1.4, h: 1.1, ry: -i * 0.3, color: 0x60b0ff, kind: i + 2 });
      L.spot('hines', 1.8, -2.2, -0.5, { ghost: 0.7 });
      L.spot('hero', -0.8, 0.6, [0.8, -0.4]); L.spot('jonathan', 0.8, -0.4, [-0.8, 0.6]);
      L.spot('shi', 3.5, 2.5, [0, 0], { late: true }); L.extraCast = ['shi', 'hines'];
    } else {
      L.put('medbed', -3, -1.5); L.put('medbed', 0.5, -1.5); L.put('medbed', 3.8, -1.5);
      L.spot('xiong', 0.5, -1.2, -0.6, { pose: 'sit', seat: 0.72, stay: true });
      L.put('cup', -1.6, -2.4); L.goal('cup', -1.6, -2.4, { h: 1 });
      L.extra('panel', { x: 5.36, y: 1.8, z: 1.5, w: 2.4, h: 1.4, ry: W, color: 0x60e0c0, kind: 0 });
      L.start(-3.5, 3, [0, -2]); L.spot('nurse', 2.6, 1.2, [-3, 2], { stay: true });
    }
    L.focus = { x: 0, y: 1.5, z: -5 };
  },

  city(L, o, b) {
    const chaos = o.time === 'chaos', r = L.r;
    L.amb = chaos ? 'riot' : 'city'; L.surface = 'stone'; L.reach = 3.5; L.camDist = 5.5;
    const len = chaos ? 70 : 130;
    L.area(-16, 16, -len, 12);
    L.land({ amp: 3, flat: 80, bumps: 0, tex: { ...GREEN, b: 'paving', tintB: [1.1, 1.1, 1.15], forest: 0.4, inner: 80, innerZ: 120, mask: (x, z) => clamp(Math.max(1.5 - (Math.abs(x) - 6) / 2, 1.5 - (Math.hypot(x, z + 60) - 16) / 2, chaos ? 1.5 - (Math.hypot(x, z + 40) - 16) / 2 : 0), 0, 1) },
      grass: { ...MEADOW, tall: 0.2, mask: (x, z) => (Math.abs(x) < 7.5 || Math.hypot(x, z + 60) < 17 || (chaos && Math.hypot(x, z + 40) < 17) ? 0 : 1) } });
    for (const [x, z] of b.mode === 'scan' ? [[-150, -150], [170, -200], [-60, -250], [90, -330], [-250, -300], [260, -80], [-220, -40]] : [[-75, -20], [80, -60], [-80, -120], [75, -170], [-70, 60], [80, 40], [0, -260]]) L.put('citytree', x, z, { ry: x, solid: false, s: r.range(0.9, 1.2) });
    L.scatter(['citytree2'], 50, [-900, 900, -1000, 500], { skip: (x, z) => Math.hypot(x, z + 60) < 300, s0: 0.9, s1: 1.5, shadow: false, ghost: true });
    L.scatter(['maple', 'birch', 'blossom'], 40, [-45, 45, -len - 20, 30], { skip: x => Math.abs(x) < 19, ghost: true });
    L.scatter(['flowers', 'bush'], 80, [-30, 30, -len, 20], { skip: x => Math.abs(x) < 9, shadow: false, ghost: true });
    for (let z = 8; z > -len; z -= 14) for (const s of [-1, 1]) { L.cyl('gloss', s * 7.5, 0, z, 0.08, 3.5, { n: 8, tint: 0xe0e4e8, solid: true }); L.ball('glow', s * 7.5, 3.6, z, 0.2, { tint: chaos ? [0.8, 0.2, 0.1] : [0.4, 0.7, 1] }); }
    if (!chaos) for (let i = 0; i < 4; i++) L.extra('drift', { m: 'flycar2', n: 26, y: 40 + i * 28, rise: 6, z: -60 - i * 70, depth: 14, span: 500, v: (i % 2 ? -1 : 1) * (30 + i * 6), s: 1.3, tints: [0xff8060, 0x80c0ff, 0xffe080, 0xa0ffa0, 0xffffff] });
    L.start(0, 8, [0, -20]); L.focus = { x: 0, y: 80, z: -260 };
    if (b.mode === 'scan') {
      L.eye = [0, 70, 20]; L.fov = 65;
      L.at('traffic', 40, 100, -200); L.at('sky', 0, 400, -250);
      L.at('trees', -60, 120, -250);
      return;
    }
    L.spot('shi', 1.8, 7, [0, -20], { follow: true });
    if (chaos) {
      for (const [x, z] of [[-10, -10], [11, -28], [-12, -50], [9, -62]]) { L.put('flycar', x, z, { y: 0.5, ry: x, rz: 0.3, tint: 0x404040, solid: 2 }); L.fire(x, 1, z, 1.6, 40); L.emit('smoke', x, 3, z, 2); L.decal('scorch', x, 0.02, z, 8, null, { a: 0.8 }); }
      L.litter(['debris', 'rubble'], 160, [-16, 16, -len, 10], { s0: 1, s1: 2.5, decals: ['cracks', 'scorch'] });
      crowd(L, 140, [-40, 40, -110, -78], [0, -160], { tints: [0x806060, 0x607080, 0x808070] });
      for (const [x, z] of [[-40, -90], [45, -120], [-20, -150], [30, -60]]) L.emit('smoke', x, 5, z, 5);
      L.extra('lasers', { x: 0, z: -110 });
      L.goal('dodge1', 0, -14, { hazard: 'debris' }); L.goal('lift', 0, -42, { auto: true, reach: 4 }); L.spot('mayor', 2, -64, [0, -40], { stay: true });
      folk(L, [[-6, -38, 2, 'cheer'], [6, -45, -2, 'call'], [-5, -58, 1], [6, -66, -1, 'fold']]);
      return;
    }
    L.put('billboard', -8, -12, { ry: 1.2 }); L.goal('bank', -6.5, -11.5, { h: 2.5, gaze: [-8, 3.2, -12] });
    L.put('flycar', 10, -20, { y: 1.2, ry: -0.5, tag: 'sway1', solid: 1.8 }); L.goal('power', 8, -20, { h: 1.4 });
    L.goal('dodge1', 0, -34, { hazard: 'car' });
    L.put('memorial', -9, -60); L.goal('memorial', -2.5, -58, { h: 2, reach: 4, gaze: [-9, 2.5, -60] });
    L.goal('dodge2', 2, -82, { hazard: 'pit' });
    L.put('kiosk', 9, -106); L.goal('cafe', 4.5, -105, { h: 1.4 });
    for (const [x, z] of [[-6, -100], [-9, -108], [-4, -112]]) { L.put('glasstable', x, z, { s: 0.7 }); L.put('barstool', x + 1, z); }
    L.goal('dodge3', -2, -122, { hazard: 'robot' });
    L.put('fountain', 11, -62);
    folk(L, [[-5, -4, 1], [-4.2, -4.8, -2], [6, -48, 3], [5, -70, -1], [-7, -101, 1.5], [12, -100, 3], [-8, -70, 0.5]]);
    folk(L, [[-11, -30, 1], [10, -40, -1], [-13, -90, 2], [12, -80, 0], [-10, -125, 1], [8, -128, 3]]);
  },

  fleetcmd(L) {
    const h = 6; bay(L, 16, 12, h, { wall: 'shell', tint: 0x8090a0, floor: 'deck', ftint: 0x606870, gaps: { n: null }, beams: false, tech: 0x40485a });
    viewport(L, 16, -6, h, { y0: 0.4, top: 0.5, gap: 5.3, post: 0.2 });
    L.extra('planet', { tex: 'jupiter', x: -500, y: -250, z: -1600, r: 750, halo: 0xd8a070, gain: 0.8 });
    L.put('warship1', 160, -420, { y: 40, s: 2, ry: -1.9, solid: false, shadow: false }); L.put('far2', -120, -500, { y: 90, s: 2, ry: -1.7, solid: false, shadow: false }); L.put('far3', 300, -600, { y: -20, s: 2, ry: -2, solid: false, shadow: false });
    L.put('holotable', 4.5, 0); L.extra('holo', { x: 4.5, y: 1.8, z: 0, r: 0.7, color: 0xffb060 });
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) L.put('console', s * 7.2, 1 + i * 2.6 - (s > 0 ? -1 : 3), { ry: s < 0 ? E : W });
    L.extra('panel', { x: -4.5, y: 2, z: -2, w: 2.4, h: 1.4, ry: 0.6, color: 0x60b0ff, kind: 1 });
    L.light(0, 4, -4, 0xffb070, 30, 16); L.light(0, 5, 3, 0x90b0ff, 14, 14); L.decal('fleet', 0, 0.01, 1, 3, null, { a: 0.6, spin: 0 });
    pair(L, 0, -2.5, 'commander', 1.1, 0); L.focus = { x: 0, y: 3, z: -20 }; L.dress('station', 0.5);
  },

  village(L, o) {
    const fest = has(o, 'festive'), rain = o.time === 'rain', lit = fest || rain;
    L.area(-24, 24, -30, 24); L.amb = rain ? 'rain' : fest ? 'fest' : 'wind'; L.surface = 'sand'; L.reach = 3.2; L.camDist = 4.8;
    L.land({ amp: 8, rim: 100, rimAt: 250, flat: 40, bumps: 0.15, tex: { ...SAND, b: rain ? 'mud' : 'soil', tintB: rain ? [1, 1, 1] : [1.3, 1.15, 1.0], mask: (x, z) => clamp(1.3 - Math.abs(x) / 4 + (fbm(x * 0.08, z * 0.08, 4, 2) - 0.5), 0, 1) } });
    const H = [[-13, 12, E], [13, 10, W], [-13, -4, E], [13, -6, W], [-13, -20, E], [14, -22, W]];
    H.forEach(([x, z, ry], i) => { L.put('prefab', x, z, { ry, tint: [0xffffff, 0xd8c8b0, 0xc0c8c8][i % 3] }); if (lit) L.light(x * 0.62, 2.6, z, 0xffb870, 14, 12); });
    for (let i = 0; i < 10; i++) L.put('prefab', (i % 2 ? 1 : -1) * L.r.range(32, 60), -50 + i * 10, { ry: i, many: true, solid: false });
    L.put('greenhouse', -30, 30, { ry: E }); L.put('greenhouse', 30, -40); L.put('watertower', 26, 26);
    for (let i = 0; i < 4; i++) L.put('vegrow', 20 + i * 1.6, 2, { solid: false });
    for (let i = 0; i < 5; i++) L.put('ruin', -250 + i * 110, -320 - (i % 2) * 60, { s: 2, ry: i, solid: false, shadow: false });
    L.put('drum', 8, 15); L.put('drum', 8.6, 15.6); L.put('pallet', -8, 4); L.put('crate', -8.5, -12, 0.3); L.put('haybale', 8.5, -14, 0.4); L.put('sack', -8, 17, { solid: false });
    for (const z of [18, 0, -18]) L.put('pole', 6.5 * (z ? 1 : -1), z + 3);
    L.litter(['stones', 'debris'], 70, [-24, 24, -30, 24], { decals: ['prints', 'cracks'] });
    L.scatter(['drytuft', 'rock3'], 60, [-50, 50, -60, 40], { skip: (x, z) => Math.abs(x) < 20 && z > -30 && z < 26, shadow: false });
    L.start(0, 21, [0, -20]); L.focus = { x: 0, y: 4, z: -60 };
    L.spot('zyan', -7, 10, [0, 14], { stay: true }); L.goal('walls', 9.6, 11, { h: 1.5 });
    L.spot('xiaoming', 6, -6, [0, 0], { stay: true }); L.goal('edge', 0, -28, { gaze: [0, 10, -300] });
    if (rain) {
      L.box('asphalt', 0, -0.3, -40, 400, 0.36, 10, { flat: true, tile: 5 }); L.area(-24, 24, -36, 24);
      L.spot('director', 2, 17, [0, 21], { stay: true }); L.put('backpack2', -7.5, 13, { s: 1.3, ry: 1 }); L.goal('bag', -7.5, 13, { h: 0.8 });
      L.goal('road', 0, -34, { gaze: [50, 2, -40] }); L.put('bus', 14, -39, { ry: W, solid: false }); L.goal('bus', 12, -35, { h: 2, reach: 4 }); L.light(10, 3, -37, 0xffd8a0, 20, 14);
      L.extra('panel', { x: -9.9, y: 1.8, z: 10, w: 2.2, h: 1.4, ry: E, color: 0x60b0ff, kind: 1 });
      return;
    }
    if (fest) {
      for (const z of [12, 4, -6, -16]) { L.put('bunting', 0, z, { y: 4.6, sv: [1.7, 1.2, 1.2], solid: false, tint: [0.5, 0.5, 0.5] }); for (const s of [-1, 1]) L.cyl('wood', s * 8.5, L.height(s * 8.5, z) - 0.2, z, 0.07, 4.9, { n: 8, tint: 0x6a5040, solid: true }); L.light(0, 4, z, [0xff8060, 0xffc060, 0x60c0ff, 0x90ff80][Math.abs(z) % 4], 16, 14); }
      L.put('tomatoes', -4, 2, { s: 2, solid: false }); L.goal('tomatoes', -4, 2, { h: 0.4 });
      L.spot('xiaoming', 4, 8, [0, 16], { stay: true }); L.spot('shi', -6, -10, [0, -4], { stay: true }); L.spot('hines', 5, -24, [0, -10], { stay: true });
      L.put('pubtable', 6, 2); L.put('pubtable', -6, -2); L.put('campfire', 0, -14); L.fire(0, 0.2, -14, 1, 24);
      crowd(L, 60, [-30, 30, -60, -34], [0, -14]);
      folk(L, [[-3, -12, 2, 'cheer'], [3, -15, -1.5, 'dance'], [-5, 6, 1, 'cheer'], [3, -2, 0, 'dance'], [6.5, 0, -1.5, 'call'], [-6, 12, 1.5, 'cheer'], [2.5, -19, 0, 'cheer'], [-3, -19, 0.5, 'dance'], [7, -16, -1, 'cheer'], [-7, -16, 1, 'dance']]);
      L.extra('fireworks', {});
    } else if (o.time === 'overcast') {
      L.spot('xiaoming', -4, 10, [0, 18], { stay: true }); L.spot('shi', 2, -6, [0, 4], { stay: true }); L.spot('hines', -6, -22, [0, -10], { stay: true });
      L.put('pallet', 5, -9); L.put('crate', 5.5, -10.5); L.put('sack', 4, -10, { solid: false });
      folk(L, [[-2, -4, 2.4], [5, -3, -2.4], [-1, -1, 2.8], [5.5, -6, -1.5], [-2.5, -7, 1.6], [4.5, -9, -0.6], [-1, -9, 0.8], [6.5, -1, -2.5]]);
    } else L.spot('shi', 1.6, 19.5, [0, 0], { follow: true });
  },

  forest(L, o, b) {
    if (b.mode === 'forest') return hunt(L);
    L.area(-20, 20, -34, 16); L.amb = 'wind'; L.surface = 'sand'; L.reach = 3.2;
    L.land({ amp: 6, rim: 80, rimAt: 200, flat: 30, bumps: 0.3, fn: (x, z, h) => h * smooth((Math.abs(z - 6) - 5) / 4), tex: { ...SAND, tintA: [0.9, 0.9, 1] } });
    L.box('asphalt', 0, -0.3, 6, 600, 0.33, 9, { flat: true, tile: 5, tint: 0x808080 });
    for (let x = -100; x < 100; x += 9) L.box('plain', x, 0.03, 6, 4, 0.01, 0.15, { tint: 0xc0b080, flat: true });
    L.put('car', -8, 12.5, { ry: E });
    L.scatter(['rock1', 'rock2', 'drytuft', 'drytuft'], 40, [-50, 50, -60, 30], { skip: (x, z) => Math.abs(z - 6) < 8 || Math.abs(x) < 8 });
    L.start(0, 14, [0, -20]); L.spot('shi', 1.6, 13, [0, -20], { follow: true });
    L.goal('a1', 0, -3, { auto: true }); L.goal('a2', -3, -16, { h: 0.6 }); L.goal('a3', 4, -28, { gaze: [20, 60, -150] });
    L.light(0, 5, -16, 0x8098e0, 10, 20);
  },

  meadow(L, o) {
    L.area(-24, 24, -34, 20); L.amb = 'meadow'; L.reach = 3.2; L.camDist = 5;
    const oasis = (x, z) => smooth((Math.hypot(x, z + 10) - 90 + fbm(x * 0.02, z * 0.02, 1, 2) * 30) / 30);
    L.land({ amp: 6, rim: 60, rimAt: 300, flat: 60, bumps: 0.3, tex: { a: 'grass', b: 'sand', rock: 'cragrock', tintA: [0.55, 1.2, 0.7], tintB: [1.15, 1, 0.85], mask: oasis, inner: 140 }, grass: { ...MEADOW, tall: 0.35 } });
    L.extra('mirror', { shape: 'cyl', x: 0, y: 60, z: -130, r: 20, len: 1200, id: 'antenna', yaw: 0.35 });
    L.extra('clouds', { n: 26, ring: [500, 1600], y: 260, rise: 150, s0: 120, s1: 260, a: 0.85 });
    L.scatter(['flowers'], 260, [-40, 40, -50, 30], { shadow: false, s0: 0.5, s1: 0.9 });
    L.scatter(['oak', 'birch', 'blossom'], 30, [-110, 110, -100, 80], { skip: (x, z) => Math.hypot(x, z + 10) < 45 || (Math.abs(x) < 40 && z < 0), ghost: true });
    L.start(0, 16, [0, -20]); L.focus = { x: 0, y: 70, z: -150 };
    L.spot('xia', 3, 6, [0, -20], { run: [-6, -12] }); L.goal('under', 0, -30, { gaze: [40, 70, -150] }); L.spot('yan', 8, -22, [0, -20], { stay: true });
    if (has(o, 'sophon')) {
      L.spot('hero', -0.9, -20, [0.6, -22]); L.spot('yan', 0.7, -19.8, [0.6, -22]); L.spot('xia', 1.8, -20.6, [0.6, -22]);
      L.extra('mirror', { x: 0.4, y: 2.2, z: -22.6, r: 0.4, id: 'voice', tag: 'sophon' }); L.voice = { x: 0.4, y: 2.2, z: -22.6 };
    }
  },
};

// The imagined forest of hunters.
function hunt(L) {
  L.area(-30, 30, -90, 10); L.amb = 'night'; L.surface = 'grass'; L.camDist = 5;
  L.land({ amp: 8, rim: 60, rimAt: 100, flat: 30, bumps: 0.4, tex: { a: 'needles', b: 'leaves', tintA: [0.8, 0.9, 1], tintB: [0.7, 0.8, 0.9], forest: 0.8 } });
  L.start(0, 6, [0, -20]);
  L.goal('hide', -6, -30, { auto: true, reach: 4 }); L.goal('fire', 8, -52, { reach: 4 }); L.goal('mark', -4, -80, { reach: 3.5 });
  L.camp = { x: 16, z: -64 }; L.prey = { x: -14, z: -84 };
  L.posts = [[-14, -12, 1.3], [12, -20, -1.6], [-16, -40, 1.5], [14, -38, -1.4], [-12, -62, 1.7], [10, -74, -1.8]]; // where the hunters stand
  // keep an open view from each watching place to what is watched
  const sight = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), -0.4, 1); return Math.hypot(x - ax - dx * u, z - az - dz * u) < 5; };
  const clear = (x, z) => L.near(x, z, 5) || Math.hypot(x - 16, z + 64) < 7 || Math.hypot(x + 14, z + 84) < 6 || Math.hypot(x, z - 6) < 5 || sight(x, z, 8, -52, 16, -64) || sight(x, z, -4, -80, -14, -84) || L.posts.some(([a, b]) => Math.hypot(x - a, z - b) < 4.5);
  L.cover = [];
  for (let i = 0; i < 400 && L.cover.length < 70; i++) {
    const x = L.r.range(-30, 30), z = L.r.range(-90, 8);
    if (clear(x, z) || L.cover.some(c => Math.hypot(c.x - x, c.z - z) < 6)) continue;
    L.put(L.r.pick(['pine', 'pine2', 'pine', 'greytree']), x, z, { s: L.r.range(1, 1.4), ry: i, many: true, keep: true, solid: 0.6 }); L.cover.push({ x, z });
  }
  L.scatter(['pine', 'pine2'], 160, [-80, 80, -140, 50], { skip: (x, z) => Math.abs(x) < 32 && z > -92 && z < 12, ghost: true, s0: 1.1, s1: 1.6 });
  L.scatter(['fern', 'fern', 'rock1'], 160, [-35, 35, -95, 12], { shadow: false, ghost: true, s0: 0.6, s1: 1.1, skip: clear, tint: [0.6, 0.7, 0.7] });
  L.litter(['twigs', 'stones', 'branch'], 100, [-30, 30, -90, 10]);
  for (let z = 0; z > -90; z -= 18) L.emit('mist', L.r.range(-15, 15), 1, z, 2, 0x607090);
  L.put('campfire', 16, -64, { s: 1.4 }); L.fire(16, L.height(16, -64) + 0.2, -64, 1.3, 40, 'camp');
}

const HELPERS = { PI, N, S, E, W, to, CIV, win, lamp, stand, panel, table, bay, viewport, GREEN, MEADOW, SAND, SNOW, woods, peaks, skyline, post, slab, crowd, folk, has, pair, Layout, road };

export const SET_NAMES = [...Object.keys(SETS), ...Object.keys(SPACE_SETS)];

// Which lighting a scene takes.
export function lookName(b) {
  const o = b.o || {}, p = o.props || [];
  for (const k of ['future', 'modern', 'den', 'home', 'stars', 'dim', 'assembly']) if (p.includes(k) && (b.set !== 'graveyard' && b.set !== 'flat')) return k;
  if (o.look === 'insight') return 'insight';
  if (b.mode === 'forest') return 'hunt';
  if (b.set === 'fleet' && (b.ch?.n >= 24 || b.ci < 0)) return 'battle';
  return o.time || '';
}

export function buildLayout(b) {
  const o = b.o || {}, look = lookName(b), L = new Layout(b.set, look);
  const make = SETS[b.set] || SPACE_SETS[b.set];
  if (!make) throw new Error('Unknown set ' + b.set);
  const over = AREA.SETS[b.set];
  if (over) over(L, o, b, () => make(L, o, b), HELPERS); else make(L, o, b);
  AREA.after(L, o, b, HELPERS);
  if (L.floor) L.ground = (x, z) => { let y = L.floor(x, z); for (const p of L.pads || []) if (Math.abs(x - p.x) < p.hw && Math.abs(z - p.z) < p.hd) y = Math.max(y, p.y); return y; };
  L.env = lookFor(b.set, look);
  L.spawn ||= { x: 0, z: 0, face: [0, -1] };
  // marks placed after the litter was strewn stay clear too
  L.items = L.items.filter(i => !i.clutter || i.y > L.height(i.x, i.z) + 0.3 || !L.near(i.x, i.z, 0.6));
  return L;
}
