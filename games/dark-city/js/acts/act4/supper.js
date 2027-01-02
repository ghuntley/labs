// A dinner remembered: candlelight, white linen and velvet, until the evening is torn open
// and the machinery behind the walls shows through.
import { rng, smooth } from '../../core/util.js';
import { model, part, THREE, TAU, PI, H, glow, dimmer, light, many, stag, ratchet, motion } from './build.js';
import * as A from './arch.js';
import { N, S, E, W, hull, collide, lampAt, spot, deco, pic, thingOf, dial } from './kit.js';

const X = 6, Z = 6, RH = 4.2;
const TABLES = [[-3.4, -2.6], [3.4, -2.6], [-3.4, 2.2], [3.4, 2.2], [0, -0.5]];
const WOOD = ['woodDark', { color: 0x4a2a1c }], GILT = ['brass', { color: 0xb08a48 }], LINEN = ['fabric', { color: 0xc8c0b0, side: 'double' }], VELVET = ['velvet', { color: 0x6a1420, side: 'double' }];
const DAMASK = ['damask', { color: 0x6a3a2e }], CHINA = ['porcelain', 0xf0ece4];

function table(m) {
  m.grid(LINEN, m.lo ? 16 : 48, 5, (u, v) => { const a = u * TAU, drop = Math.max(0, v - 0.4) / 0.6, R = v < 0.4 ? v / 0.4 * 0.52 : 0.52 + drop * 0.04 + Math.sin(a * 12) * 0.02 * drop; return [Math.cos(a) * R, 0.77 - drop * (0.3 + Math.cos(a * 4) * 0.06), Math.sin(a) * R]; }, { su: 3, sv: 1 });
  m.cyl(WOOD, 0.06, 0.7, 0, 0.05, 0, { seg: 10 }); m.cyl(WOOD, 0.3, 0.05, 0, 0, 0, { seg: 16, r2: 0.2 });
}
function chair(m) {
  m.b(WOOD, 0.44, 0.05, 0.44, 0, 0.4, 0); m.b(VELVET, 0.42, 0.06, 0.42, 0, 0.44, 0, { bevel: 0.02 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.cyl(WOOD, 0.018, 0.42, a * 0.19, 0, b * 0.19, { seg: 6, r2: 0.024 });
  for (const a of [-1, 1]) m.cyl(WOOD, 0.02, 0.55, a * 0.19, 0.42, -0.2, { seg: 6 });
  m.box(VELVET, 0.34, 0.36, 0.05, 0, 0.75, -0.2, { bevel: 0.02 }); m.box(WOOD, 0.44, 0.06, 0.05, 0, 0.97, -0.2);
}
const plate = (m, x, y, z) => m.lathe(CHINA, [[0, 0], [0.08, 0], [0.13, 0.018], [0.125, 0.02], [0.08, 0.006], [0, 0.006]], x, y, z, { seg: 18 });
const glass = (m, x, y, z) => { m.lathe(['chrome', { color: 0xb0a8a0, rough: 0.15 }], [[0.035, 0], [0.005, 0.01], [0.005, 0.09], [0.02, 0.1]], x, y, z, { seg: 8 }); m.lathe(['porcelain', { color: 0x5a0a14, rough: 0.1 }], [[0.01, 0.095], [0.04, 0.13], [0.036, 0.19], [0, 0.18]], x, y, z, { seg: 10 }); };
function candle(m, x, y, z, flame) { m.lathe(GILT, [[0.05, 0], [0.02, 0.03], [0.015, 0.12], [0.03, 0.14]], x, y, z, { seg: 10 }); m.cyl(0xf0e8d0, 0.012, 0.18, x, y + 0.14, z, { seg: 6 }); m.noShadow(() => m.ball(flame, 0.014, x, y + 0.345, z, { seg: 6, s: [1, 2, 1] })); }

export default function supper(k) {
  k.vary({ look: 'warm', mats: ['woodDark', 'damask', 'velvet', 'fabric', 'carpet', 'brass', 'parquet'],
    lookOpts: { amb: [0.11, 0.09, 0.07], gnd: [0.07, 0.05, 0.035], lampCast: 0.4, lampCol: [1, 0.78, 0.5], olive: 0.3, tame: 0.2, sat: 1.05, meter: 0.016, haze: 0.5, shadow: [1.0, 1.0, 0.95], mid: [1.06, 1.0, 0.92], fill: [0.07, 0.06, 0.05] },
    env: { probe: [0, 1.6, 1] } });
  hull(k, -X, -Z, X, Z, RH);
  const T = thingOf(k, model);
  dial(k, 'tear', 0); dial(k, 'chill', 0);
  model(k, room, { seed: 9 });

  TABLES.forEach(([x, z], i) => {
    collide(k, x, 0, z, 0.95, 0.78, 0.95, { cam: false });
    for (let j = 0; j < 2; j++) { const a = E + j * PI, px = x + Math.sin(a) * 0.85, pz = z + Math.cos(a) * 0.85; k.mark(`d${i}_${j}`, px, pz, a + PI); }
    if (i < 4) { deco(k, 'vase', x, z + 0.15, i, { y: 0.77, s: 0.7 }); deco(k, 'bottle', x + 0.1, z - 0.25, 0, { y: 0.77, variant: 'wine' }); }
    lampAt(k, x, 1.5, z, i === 4 ? 5 : 3.5, { range: 5, color: 0xffa860, flicker: 'candle', haze: 0.3 });
  });
  // the setting at John's table, first to leave it
  for (let i = 0; i < 6; i++) T('cupF' + i, { at: [Math.sin(i * 1.05) * 0.32, 0.775, -0.5 + Math.cos(i * 1.05) * 0.32] }, (m, c) => {
    const g = part(m, p => { if (i % 3 === 0) plate(p, 0, 0, 0); else if (i % 3 === 1) glass(p, 0, 0, 0); else candle(p, 0, 0, 0, glow(0xffb050, 6)); });
    return { update(dt, t) { const v = smooth(c.thing.v), a = i * 1.05 + t * 1.5 * v, R = v * (1.2 + (i % 2) * 0.6); g.position.set(Math.sin(a) * R, v * (0.8 + (i % 3) * 0.4) + Math.sin(t * 2 + i) * 0.1 * v, Math.cos(a) * R); g.rotation.set(v * (1 + i), v * t * 3, v * 0.6); } };
  });

  k.prop('piano', -4.6, -4.9, 0.7, { variant: 'grand' });
  k.prop('sideboard', -X + 0.3, 0, E, { variant: 'grand' }); deco(k, 'vase', -X + 0.3, -0.4, 0, { y: 0.95 }); deco(k, 'lampTable', -X + 0.3, 0.4, 0, { y: 0.95, variant: 'grand' });
  pic(k, 'painting#1', -X, 2.2, 0, E, 1.6, 1.1, { out: 0.05 }); pic(k, 'painting#3', -3.5, 2.2, Z, N, 1.3, 1.0, { out: 0.05 }); pic(k, 'portrait#6', 3.5, 2.2, Z, N, 0.9, 1.15, { out: 0.05 });
  for (const [x, z] of [[5.4, 5.4], [-5.4, 5.4], [5.4, -5.4]]) deco(k, 'plant', x, z, x, { s: 1.3 });
  for (const z of [-3, 3]) k.prop('sconce', -X + 0.02, z, E, { y: 2.0 });
  for (const x of [-1.8, 1.8]) k.prop('sconce', x, Z - 0.02, N, { y: 2.0 });
  lampAt(k, -5.3, 2.2, -3, 5, { range: 7 }); lampAt(k, -5.3, 2.2, 3, 5, { range: 7 }); lampAt(k, 0, 2.4, 5.2, 6, { range: 7 });
  spot(k, [1.5, 3.8, 2.5], [0.3, 1.2, -0.3], 16, { range: 9, angle: 0.6, color: 0xffd8b0, shadow: true, priority: 2, haze: 0.2 });

  k.mark('start', 1.3, 1.0, N + 0.3); k.mark('waiter', 0.9, -1.9, -0.2); k.mark('doorIn', 0, 5.3, N); k.mark('arrive', 0.2, 1.1, 2.2);
  k.shot('main', [5, 2.8, 5], [0, 1, -1], { fov: 55 });
}

function room(m, c) {
  const flame = glow(0xffb050, 6), r = rng(4);
  // floor, ceiling and the three walls that hold
  m.span(['parquet', { color: 0x6a4430 }], -X - 0.3, -0.2, -Z - 0.3, X + 0.3, 0, Z + 0.3, { bevel: 0 });
  m.span(['carpet', { color: 0x4a1c1c, scale: 2 }], -4.8, 0, -4.2, 4.8, 0.012, 4.2, { bevel: 0 });
  m.span(['plaster', 0xb8a888], -X - 0.3, RH, -Z - 0.3, X + 0.3, RH + 0.2, Z + 0.3, { bevel: 0 });
  A.coffers(m, ['plaster', 0xc8b898], -X, -Z, X, Z, RH, 4, 4, 0.3, 0.25);
  const dress = (L, gaps = []) => {
    for (const [a, b] of A.runs(L, gaps)) { m.mould(WOOD, A.PROF.skirt(0.22, 0.05), a, b, 0, 0, { caps: false }); m.span(WOOD, a, 0, 0, b, 1.1, 0.02, { bevel: 0 }); if (!m.min) A.panels(m, WOOD, a, b, 0.25, 1.0, 0.9); m.mould(WOOD, A.PROF.rail(0.08, 0.06), a, b, 1.08, 0.01, { caps: false }); }
    m.mould(['plaster', 0xc8b898], A.PROF.cornice(0.35, 0.3), -L / 2, L / 2, RH, 0, { caps: false });
    m.mould(GILT, A.PROF.rail(0.04, 0.03), -L / 2, L / 2, 3.4, 0, { caps: false });
  };
  m.wall(0, Z, PI, () => { A.slab(m, DAMASK, 12, RH, 0.2, [], { ext: 0.2, bevel: 0 }); dress(12, [[0, 2.2]]);
    m.at(0, 0, 0.04, 0, () => { for (const s of [-1, 1]) m.at(s * 0.5, 0, 0, 0, () => A.doorLeaf(m, WOOD, 1, 2.6, { glass: glow(0xffc880, 0.25) })); A.casing(m, WOOD, 2, 2.6, { t: 0.14, d: 0.08, grand: true }); });
    A.frameOn(m, GILT, 3.5, 2.2, 1.3, 1.0, 0.08); A.frameOn(m, GILT, -3.5, 2.2, 0.9, 1.15, 0.08); });
  m.wall(-X, 0, H, () => { A.slab(m, DAMASK, 12, RH, 0.2, [], { bevel: 0 }); dress(12); A.frameOn(m, GILT, 0, 2.2, 1.6, 1.1, 0.08); for (const x of [-4.5, -1.6, 1.6, 4.5]) A.pilaster(m, WOOD, x, 0.35, 3.8, 0.08, { trim: GILT }); });
  m.wall(X, 0, -H, () => { A.slab(m, DAMASK, 12, RH, 0.2, [], { bevel: 0 }); dress(12);
    for (const x of [-4, -1.35, 1.35, 4]) {
      m.noShadow(() => m.ext(glow(0x30486a, 0.5), A.archPts(1.4, 2.6), 0.02, x, 0.8, 0.03));
      m.at(x, 0.8, 0.06, 0, () => { A.archRing(m, GILT, 1.4, 2.6, 0.08, 0.08); m.b(WOOD, 0.05, 2.6, 0.05, 0, 0, 0); for (const y of [0.7, 1.4, 1.9]) m.box(WOOD, 1.4, 0.04, 0.05, 0, y, 0); });
      for (const s of [-1, 1]) A.drape(m, VELVET, 0.6, 3.5, x + s * 0.85, 0.1, 0.18, { gather: 0.6, amp: 0.06 });
      A.drape(m, VELVET, 2.4, 0.45, x, 3.3, 0.22, { amp: 0.04 });
    } });

  // the north wall is made of bays that can draw apart; behind them, the works
  const cold = dimmer(c, 0x60a0ff, 3);
  m.span(['alienStone', 0x2a3036], -X - 1, -1, -Z - 5, X + 1, RH + 3, -Z - 4.6, { bevel: 0 });
  m.span(['alienStone', 0x2a3036], -X - 1, -0.4, -Z - 5, X + 1, -0.2, -Z, { bevel: 0 }); m.span(['alienStone', 0x2a3036], -X - 1, RH + 2.5, -Z - 5, X + 1, RH + 3, -Z, { bevel: 0 });
  for (const s of [-1, 1]) m.span(['alienStone', 0x2a3036], s * X, -1, -Z - 5, s * (X + 3), RH + 3, -Z - 0.25, { bevel: 0 });
  m.noShadow(() => { for (let i = -5; i <= 5; i++) m.box(cold, 0.08, 6, 0.05, i * 1.1, 3, -Z - 4.55); });
  const gears = [[-3.5, 2, 1.6], [-1, 3.2, 1.2], [1.2, 1.6, 1.8], [3.8, 3, 1.3], [0.2, 5, 1]].map(([x, y, R], i) => part(m, p => A.gear(p, i % 2 ? GILT : ['alienMetal', 0x4a5058], R, 0, 0, 0, { teeth: 18 }), x, y, -Z - 2.5 - (i % 2)));
  const bays = [];
  for (let i = 0; i < 6; i++) {
    const x = -5 + i * 2;
    bays.push({ x, i, g: part(m, p => { p.span(DAMASK, -1, 0, -0.2, 1, RH, 0, { bevel: 0 }); dress(2); A.pilaster(p, WOOD, -0.85, 0.3, 3.8, 0.08, { trim: GILT });
      if (i % 2) { p.quad(['mirror', 0x8a8070], 1.1, 1.7, 0.1, 2.25, 0.02); A.frameOn(p, GILT, 0.1, 2.25, 1.1, 1.7, 0.08); } else { p.ext(GILT, A.archPts(1.0, 1.6), 0.03, 0.1, 1.4, 0.02); p.ext(VELVET, A.archPts(0.86, 1.46), 0.03, 0.1, 1.47, 0.04); } }, x, 0, -Z) });
  }
  bays.forEach(b => { b.g.userData.dynamic = true; });

  // chandeliers
  const chand = [[0, -0.5, 1.2], [-3.4, 0, 0.8], [3.4, 0, 0.8]].map(([x, z, s]) => part(m, p => p.at(0, 0, 0, 0, () => {
    p.cyl(GILT, 0.015, 0.6, 0, -0.6, 0, { seg: 6 }); p.lathe(GILT, [[0, -1.3], [0.08, -1.2], [0.12, -1.0], [0.05, -0.85], [0.07, -0.7], [0.02, -0.6]], 0, 0, 0, { seg: 12 });
    for (const [R, y, n] of [[0.6, -1.05, 8], [0.35, -0.8, 6]]) { p.ring(GILT, R, 0.015, 0, y, 0, { flat: true, seg: 24 }); for (let i = 0; i < n; i++) { const a = i / n * TAU, cx = Math.cos(a) * R, cz = Math.sin(a) * R; p.rod(GILT, [0, y - 0.1, 0], [cx, y, cz], 0.01); p.cyl(0xf0e8d0, 0.015, 0.12, cx, y, cz, { seg: 6 }); p.noShadow(() => { p.ball(flame, 0.022, cx, y + 0.16, cz, { seg: 6, s: [1, 1.6, 1] }); if (!p.lo) p.ball(glow(0xffe0b0, 0.8), 0.018, cx, y - 0.12, cz, { seg: 4, s: [1, 2, 1] }); }); } }
  }, 0, 0, s), x, RH, z));
  const CL = chand.map((g, i) => light(c, { pos: [g.position.x, RH - 1.6, g.position.z], color: 0xffc890, intensity: i ? 8 : 14, range: 11, haze: 0.3 }));
  const blue = light(c, { type: 'spot', pos: [0, 3, -Z - 3.5], target: [0, 0.5, 2], color: 0x6098ff, intensity: 0, range: 20, angle: 0.9, cast: false, vol: 1.2, priority: 3 });

  const dread = light(c, { pos: [-1, 3.2, -3], color: 0x6098ff, intensity: 0, range: 10, cast: false, haze: 0.3 });

  // furniture that will not stay down
  const loose = [];
  TABLES.forEach(([x, z], i) => {
    const t = part(m, p => { table(p); if (i < 4) { for (const s of [-1, 1]) { plate(p, s * 0.3, 0.775, 0); glass(p, s * 0.25, 0.775, 0.22); p.box('chrome', 0.02, 0.005, 0.18, s * 0.3, 0.778, -0.17, { bevel: 0 }); } candle(p, -0.1, 0.775, -0.1, flame); } }, x, 0, z);
    loose.push({ g: t, x, z, h: i === 4 ? 1.4 : r.range(0.8, 1.6), d: 0.2 + i * 0.08, s: r.range(-1, 1), mid: i === 4 });
    for (let j = 0; j < 2; j++) { const a = E + j * PI, cx = x + Math.sin(a) * 0.9, cz = z + Math.cos(a) * 0.9, g = part(m, chair, cx, 0, cz); g.rotation.y = a + PI; loose.push({ g, x: cx, z: cz, yaw: a + PI, h: r.range(1, 2.2), d: i === 4 ? 0.4 : r() * 0.5, s: r.range(-1.5, 1.5), mid: i === 4 }); }
  });
  loose.forEach(l => { l.g.userData.dynamic = true; });
  const n = m.n_(60), china = many(c, new THREE.CylinderGeometry(0.12, 0.08, 0.02, 14), CHINA, n, { shadow: false });
  const C = Array.from({ length: n }, (_, i) => ({ o: TABLES[i % 5], a: r() * 6, R: r.range(2.2, 4.8), h: r.range(1.5, 3.6), s: r.range(0.5, 1.5) }));

  const T = c.game.things; let last = -1;
  return { update(dt, t) {
    const v = T.tear.v, ch = Math.max(T.chill.v, v);
    if (v > 0 || last !== 0) {
      last = v;
      bays.forEach(b => { const order = [5, 3, 1, 0, 2, 4][b.i], q = ratchet(stag(v, order, 6, 0.5), 3), s = b.x < 0 ? -1 : 1; b.g.position.set(b.x + s * q * (6.2 - Math.abs(b.x)) * 0.9 + (q > 0 && q < 1 ? Math.sin(t * 50) * 0.02 * motion(c) : 0), q * (b.i % 2 ? 1.5 : -0.5) * 0.6, -Z - q * (0.4 + (2.5 - Math.abs(b.i - 2.5)) * 0.5)); b.g.rotation.y = s * q * 0.5; });
      loose.forEach((l, i) => { const q = smooth((v - l.d * 0.6) / 0.6); l.g.position.set(l.x * (1 + 0.3 * q) + Math.sin(t + i) * 0.2 * q, l.h * q + Math.sin(t * 1.3 + i) * 0.1 * q, l.z - (l.mid ? 2.5 * q : 0)); l.g.rotation.set(q * l.s * 0.4, (l.yaw || 0) + q * t * l.s * 0.5, q * l.s * 0.3); });
    }
    gears.forEach((g, i) => { g.visible = v > 0.01; g.rotation.z += dt * (i % 2 ? 1 : -1) * (0.5 + v * 2); });
    china.mesh.visible = v > 0.02;
    if (china.mesh.visible) { C.forEach((p, i) => { const q = smooth(stag(v, i % 10, 10, 0.6)), a = p.a + t * p.s; china.put(i, p.o[0] * (1 - q) + Math.cos(a) * p.R * q, 0.8 + (p.h - 0.8) * q, p.o[1] * (1 - q) + Math.sin(a) * p.R * q, t * 2 * q + i, a, q * i); }); china.done(); }
    chand.forEach((g, i) => { g.rotation.z = Math.sin(t * 2 + i) * 0.25 * ch * motion(c); g.rotation.x = Math.cos(t * 1.7 + i) * 0.15 * ch * motion(c); });
    const fl = ch > 0 ? 1 - 0.5 * ch * (0.5 + 0.5 * Math.sin(t * 17)) * motion(c) : 1;
    CL.forEach((l, i) => l.set({ intensity: (i ? 8 : 14) * fl * (1 - v * 0.6) }));
    blue.set({ intensity: 70 * smooth(v * 2) }); dread.set({ intensity: 10 * ch });
  } };
}
