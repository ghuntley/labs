// Shores: a cove between headlands, the shallows of the Purelake, and the bleak coasts of Akinah and the Frostlands.
import { DRESS } from '../core/dress.js';
import { fb, gn, vn, ss, clamp, lerp, tint, curve, rng, template } from './out-kit.js';
import { layLand, upland, crag, escarp } from './out-land.js';
import { wareMats } from './out-mats.js';
import * as P from './out-props.js';
import * as F from './out-flora.js';
import * as M from './out-marks.js';
import { cottage, house, STYLES } from './out-build.js';
import { sea } from './out-water.js';
import { sailMats, skiff, fisher, vessel, pier, nets, driftT, coil } from './out-ship.js';
import { TAU, face, polar, ready, country, paintFor, around, clusters, gravel, buds, boulders, looseStones, strew, grey, stacks, outcrops } from './out-field.js';
import { meadow, woods, undergrowth, replant, plant } from './out-wild.js';

const G = (nu, nv, f) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv, i, j)));

/** A Purelake dwelling on stilts: round, with a steep thatch. Floor at y = 0. */
function stiltHut(g, R, { r = 3, lo = false, drop = 3 } = {}) {
  const seg = lo ? 8 : 14, th = R.pick(['#8a7a58', '#7e7050', '#94845e']), wd = '#7a6450';
  g.cyl('planks', r + 1.3, r + 1.3, 0.2, 0, -0.2, 0, '#9a8468', seg);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.rod('wood', [Math.cos(a) * (r + 1.1), -drop, Math.sin(a) * (r + 1.1)], [Math.cos(a) * (r + 1), i % 2 ? 1 : 0, Math.sin(a) * (r + 1)], 0.13, '#6a5440', 5); }
  g.cyl('wood', r, r * 0.97, 2.4, 0, 0, 0, R.pick(['#a08a6c', '#94806a', '#a89478']), seg, false);
  g.lathe('plain', [[r + 0.9, 2.0], [r + 0.7, 2.3], [r * 0.55, 2.4 + r * 0.7], [0.25, 2.4 + r * 1.25], [0, 2.5 + r * 1.3]], 0, 0, 0, th, seg, { c: i => tint(th, [0.6, 0.85, 1, 0.9, 0.9][i]) });
  if (!lo) for (let k = 1; k < 4; k++) { const t = k / 4, rr = lerp(r + 0.75, 0.3, t) + 0.05, y = lerp(2.3, 2.4 + r * 1.25, t); g.lathe('plain', [[rr + 0.12, y - 0.15], [rr - 0.1, y + 0.25]], 0, 0, 0, tint(th, 0.8), seg); }
  g.rod('wood', [0, 2 + r * 1.2, 0], [0, 3.6 + r * 1.3, 0], 0.06, wd, 4);
  g.quad('plain', [-0.55, 0, r + 0.03], [0.55, 0, r + 0.03], [0.55, 1.9, r + 0.03], [-0.55, 1.9, r + 0.03], '#1a140e');
  for (const a of [-1.1, 1.1]) g.in(0, 0, 0, a, g => P.pane(g, 0, 1.1, r + 0.03, 0.7, 0.7, R() < 0.7 ? '#e09040' : null));
  P.lampGlass(g, 0.9, 2.0, r + 0.4, '#ffb060', 1.3);
  if (!lo) { g.tube('wood', Array.from({ length: 13 }, (_, i) => { const a = 2 + (i / 12) * 5.4; return [Math.cos(a) * (r + 1.2), 0.95, Math.sin(a) * (r + 1.2)]; }), 0.04, wd, 4); for (let i = 0; i < 3; i++) P.jar(g, -1.2 - i * 0.4, 0, r + 0.5 - i * 0.2, 1.1, '#9a6a48'); }
  // ladder down to the water
  for (const s of [-0.3, 0.3]) g.rod('wood', [s, -drop * 0.7, r + 1.9], [s, 0.1, r + 1.3], 0.04, wd, 4);
  for (let i = 0; i < 5; i++) { const t = i / 5; g.rod('wood', [-0.3, lerp(-drop * 0.7, 0.1, t), lerp(r + 1.9, r + 1.3, t)], [0.3, lerp(-drop * 0.7, 0.1, t), lerp(r + 1.9, r + 1.3, t)], 0.03, wd, 3); }
}
/** Reeds standing in the shallows. */
const reedT = k => template('reed' + k, g => { const R = rng(k + 800); for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R() * 1.2, b = R() * 3, h = R.range(1.3, 2.2); F.card(g, 'flora', F.TALL, [Math.cos(a) * d, -0.3, Math.sin(a) * d], [Math.cos(b) * 0.7, 0, Math.sin(b) * 0.7], [R.range(-0.3, 0.3), h, R.range(-0.3, 0.3)], [0.7, 0.75, 0.6], { c1: [1.1, 1.1, 0.85] }); } });
/** Shells and wrack left by the tide. */
const wrackT = k => template('wrack' + k, g => { const R = rng(k + 900);
  for (let i = 0; i < 6; i++) { const x = R.range(-1, 1), z = R.range(-0.5, 0.5), r = R.range(0.04, 0.1); g.lathe('hide', [[r, 0], [r * 0.7, r * 0.4], [0, r * 0.55]], x, 0, z, R.pick(['#c8b8a0', '#b89880', '#a89080', '#d0c8b8']), 6, { sz: 0.8 }); }
  for (let i = 0; i < 4; i++) { const x = R.range(-1, 1), z = R.range(-0.4, 0.4), L = R.range(0.6, 1.4); g.grid('hide', G(1, 5, (u, v) => [x + v * L, 0.03 + Math.sin(v * 9 + i) * 0.02, z + Math.sin(v * 5 + i) * 0.15 + (u - 0.5) * 0.12 * Math.sin(v * 3.1 + 0.05)]), R.pick(['#3e4024', '#4a3a24', '#34402a']), { uv: () => [0.4, 0] }); } });

/** A beacon tower on the headland. */
function beacon(g, lo) {
  M.drum(g, 'facade', 0, -6, 0, 6, 4, 34, '#a89c88', { seg: lo ? 10 : 16 });
  M.turn(g, 'facade', [[4, 28], [5.6, 29], [5.6, 30], [3.4, 30]], 0, 0, 0, '#b8ac98', 16);
  g.cyl('pane', 3, 3, 4, 0, 30, 0, '#ffc070', 10); const b = g.buf('pane'); for (let i = b.n - 22; i < b.n; i++) { b.uv[i * 2] = 0.3; b.uv[i * 2 + 1] = 1; }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.box('iron', 0.3, 4, 0.3, Math.cos(a) * 3.2, 30, Math.sin(a) * 3.2, '#ffffff', { bev: 0 }); }
  M.turn(g, 'facade', [[4, 34], [2.5, 36.5], [0, 40]], 0, 0, 0, '#6a3a30', 12);
}

export async function shore(O) {
  const { W, L, R } = O, kind = O.kind, lake = kind === 'lake', akinah = kind === 'akinah', frost = kind === 'barren', bare = akinah || frost, lo = !O.hi;
  W.style = { fog: lake ? 0.8 : 0.7 }; W.sunAz = Math.PI / 2 + 0.5;
  const rockC = frost ? '#74767a' : akinah ? '#8a8074' : '#85786a';
  await Promise.all([ready(O, { cr: rockC, top: bare ? [0.16, 0.15, 0.14] : [0.07, 0.09, 0.03], topK: bare ? 0.3 : 0.65, rtile: 10, big: true }), F.grow(O), sailMats(O), M.markMats(O)]);
  wareMats(O);
  const Y = -1.2, s0 = O.seed;
  // the waterline: just beyond the arena, curving out into headlands on either side
  const coast = x => { const ax = Math.abs(x); return -L.hz - 8 - clamp(fb(x * 0.03 + s0, 1.7, 3) * 6, -3, 6) - (lake ? ss(60, 260, ax) * 160 : ss(90, 320, ax) * 200) + fb(x * 0.006 + s0, 5.5, 3) * 60 * ss(60, 200, ax); };
  const inland = (x, z) => z - coast(x);
  const isles = lake ? [] : Array.from({ length: 5 }, (_, i) => [R.range(-500, 500), R.range(-900, -380) - (i % 2) * 200, R.range(50, 130), R.range(25, 90)]);
  const base = country(O, { flat: 4, rise: 50, amp: lake ? 6 : 12, far: 300, mount: lake ? 120 : 240, f: 0.012 });
  const h = (x, z) => {
    const d = inland(x, z), e = O.out(x, z);
    let y = base(x, z);
    // headlands stand up as cliffs; the cove itself shelves gently
    const head = lake ? 0 : ss(100, 200, Math.abs(x));
    if (d > 0) {
            const cliff = head * ss(0, 14, d) * (14 + 22 * (0.5 + fb(x * 0.01, z * 0.01, 3)));
      y = Y + 1.2 * ss(0, 7, d) + Math.max(0, y) * ss(4, 40, d) + cliff;
      if (e < 0) y = gn(x * 0.12 + s0, z * 0.12) * 0.05;
      else y = Math.max(y, -0.05 - e * 0.4);
    } else {
      const o = -d;
      y = lake ? Y - 1.3 * ss(0, 25, o) - 0.5 * (fb(x * 0.03, z * 0.03, 3) + 0.3) * ss(0, 20, o) - ss(300, 900, o) * 6 : Y - 3 * ss(0, 22, o) - 14 * ss(15, 120, o) - head * ss(0, 10, o) * 4;
      if (e < 10) y = Math.max(y, -0.05 - Math.max(0, e) * 0.4);
      for (const [ix, iz, r, hh] of isles) { const q = Math.hypot(x - ix, z - iz) / r + fb(x * 0.015, z * 0.015, 2) * 0.35; if (q < 1.3) y = Math.max(y, -18 + ss(1.25, 0.6, q) * (24 + hh * (0.35 + upland(x * 0.01, z * 0.01, 2, 3)))); }
      if (lake) { const far = ss(700, 1300, -z); y += far * (20 + 200 * upland(x * 0.002, z * 0.002, s0, 4)); }
    }
    return y;
  };
  // where the sand gives way to growth
  const cover = (x, z) => { const d = inland(x, z), n = fb(x * 0.06 + s0, z * 0.06, 4); return clamp(ss(lake ? 40 : 46, lake ? 58 : 64, d + n * 18) * 1.1 + (bare ? 0.25 * ss(0, 0.3, n) * ss(15, 30, d) : ss(0.1, 0.4, n) * 0.9 * ss(0, 10, O.out(x, z)) * ss(20, 32, d)), 0, 1); };
  const sandC = frost ? [0.55, 0.58, 0.64] : akinah ? [0.72, 0.72, 0.74] : [0.82, 0.8, 0.8];
  // shingle gathers in the swash zone and in drifts across the beach
  const stones = (x, z) => { const d = inland(x, z), n = fb(x * 0.07 + s0 + 20, z * 0.16, 4); return clamp((1 - ss(2, 9, d + n * 8)) * 0.9 + ss(0.12, 0.4, n + 0.1 * Math.sin(d * 0.5)) * (bare ? 1 : 0.85) + (bare ? cover(x, z) : 0), 0, 1); };
  const paint = paintFor(O, (x, z, o) => {
    const d = inland(x, z), n = fb(x * 0.15, z * 0.15, 2);
    o[0] = stones(x, z);
    // tide lines left by successive ebbs
    o[1] = (1 - ss(0.4, 1.6, Math.abs(d - 9 + n * 3))) * 0.7 + (1 - ss(0.3, 1.2, Math.abs(d - 17 + n * 4))) * 0.45 + ss(0.2, 0.6, fb(x * 0.08 + 9, z * 0.08, 3)) * 0.35 + (bare ? 0 : cover(x, z) * 0.6);
    o[2] = (1 - ss(0, 8 + n * 3, d)) * 0.42;
  });
  for (let i = 0; i < 7; i++) { const x = R.range(-40, 40), z = coast(x) + R.range(5, 13); paint.blot(2, x, z, R.range(1.2, 2.6), 0.85, { sx: 1.8, rough: 0.5 }); }
  paint.track(1, curve([[2, 0, 60], [-3, 0, 30], [4, 0, 5], [12, 0, -20]], 10).map(p => [p[0], p[2]]), 1.4, 0.45);
  // runnels draining the beach, and the furrows of keels dragged up it
  for (let i = 0; i < 5; i++) { const x0 = R.range(-30, 30), pts = Array.from({ length: 12 }, (_, j) => { const x = x0 + gn(j * 0.3, i * 7) * 5; return [x, coast(x) + 30 - j * 2.6]; }); paint.track(1, pts, 0.5, 0.6); paint.track(2, pts.slice(5), 0.5, 0.45); }
  if (!akinah) for (let i = 0; i < 3; i++) { const x0 = R.range(-22, 22); paint.track(1, [[x0, coast(x0) + 3], [x0 + 1, coast(x0) + 12], [x0 + 1.5, coast(x0) + 20]], 0.4, 0.7); }
  for (const s of L.solids) { paint.blot(0, s.x, s.z, s.r + 2.2, 0.9); paint.blot(1, s.x - s.r, s.z, s.r + 1, 0.4, { sx: 2 }); }
  await layLand(O, { h, paint, floor: { a: 'beach', b: 'shingle', ca: sandC, cb: frost ? [0.8, 0.85, 0.95] : [0.95, 0.92, 0.9], stain: [0.7, 0.66, 0.62], tile: 4 },
    land: { b: bare ? 'ground' : 'sward', cb: bare ? [0.8, 0.8, 0.82] : [1, 1, 1], cr: rockC, fog: 0.6, haze: [0, 120, 0.35], snow: frost ? [60, 0.9] : [260, 0.8], rtile: 16 },
    coverOut: true, cover: (x, z, y) => (y < 0 ? 0 : clamp(cover(x, z) - ss(90, 200, y) * 0.7, 0, 1)), rock: (x, z, y) => (lake ? 0 : ss(100, 170, Math.abs(x)) * (1 - ss(10, 30, inland(x, z))) * 0.9 + (z < -300 ? 0.5 : 0)),
    tint: (c, x, z, y) => c.multiplyScalar(0.62 + 0.38 * ss(Y - 0.2, Y + 0.9, y)) });
  sea(O, Y, lake ? { deep: [0.03, 0.12, 0.13], shallow: [0.16, 0.3, 0.26], amp: 0.2, chop: 0.45, foam: 0.05, clarity: 2.2, bed: h, span: 700, cz: -250, geo: false }
    : { deep: frost ? [0.015, 0.04, 0.055] : [0.01, 0.06, 0.085], shallow: frost ? [0.08, 0.16, 0.17] : [0.08, 0.3, 0.28], amp: 0.5, chop: 1, foam: 0.6, clarity: 3.5, bed: h, span: 900, cz: -330 });
  W.dressAs = { ...DRESS.shore, floor: ['steps', 'litter', 'steps'], n: 14 };

  boulders(O, [1.15, 1.1, 1.05]); looseStones(O);
  if (bare) { for (const t of O.take('tree')) P.deadTree(O.g.at(t.x, 0, t.z, t.ry), R, 5); O.take('grass', 'frillbloom', 'shalebark'); for (const d of O.decor('frillbloom', 'shalebark')) strew(O, `budfalse${lo}`, q => P.budT(q, false, lo), 4, d.x, d.z, d.s * 0.8, { keep: true, sy: 0.8 }); }
  else replant(O, ['spread', 'stump'], { s: 0.8 });
  for (const s of O.take('skiff')) { g0(O, s.x, s.z, s.ry, 0.25, 0.12); skiff(O.g, { stripe: R.pick(['#6a3a30', '#3a5a60']) }); O.foot(s.x, s.z, 0.8, 2.2, s.ry, 0.5, true); }
  O.g.at(0, 0, 0);

  // shingle banked along the upper beach and around the boulders
  for (let i = 0; i < 500 * O.k; i++) { const x = R.range(-50, 50), z = coast(x) + 11 + fb(x * 0.1, 4.4, 2) * 4 + R.range(-1.5, 2.5) * R(); if (vn(x * 0.12, 8) < 0.4) continue; strew(O, 'chip', P.chipT, 3, x, z, R.range(0.05, 0.14), { c: grey(R, 0.8, 1.3), sink: 0.15, sy: 0.7 }); }
  if (!bare) for (const s of L.solids) if (s.model === 'boulder2') for (let i = 0; i < 6 * O.k; i++) { const [dx, dz] = polar(R() * TAU, s.r + R.range(0, 1.2)); strew(O, i % 2 ? 'ros' : 'tubes', i % 2 ? F.rosetteT : F.tubesT, 3, s.x + dx, s.z + dz, R.range(0.5, 0.9), { sink: 0 }); }
  // tide wrack and driftwood
  for (let i = 0; i < 90 * O.k; i++) { const x = R.range(-55, 55), z = coast(x) + 9 + R.range(-2, 3); strew(O, 'wrack', wrackT, 3, x, z, R.range(0.8, 1.5), { sink: 0, ry: R.range(-0.4, 0.4) }); }
  for (let i = 0; i < 60 * O.k; i++) { const x = R.range(-45, 45), z = coast(x) + 17 + R.range(-1.5, 2); if (vn(x * 0.1, 2) > 0.4) strew(O, 'wrack', wrackT, 3, x, z, R.range(0.7, 1.2), { sink: 0, ry: R.range(-0.4, 0.4) }); }
  for (let i = 0; i < 50 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(4, 30)); if (O.open(x, z)) strew(O, 'wrack', wrackT, 3, x, z, R.range(0.6, 1), { sink: 0 }); }
  // low shelves of wave-worn rock breaking through the sand, flush enough to walk over
  clusters(O, Math.round(6 * Math.max(0.6, O.k)), 5, 2, () => polar(R() * TAU, R.range(8, 30)), (x, z) => { if (!O.open(x, z, 0.5)) return; const s = R.range(0.3, 0.8); strew(O, 'shelf', P.slabT, 3, x, z, s, { sy: 0.35, sink: 0.06, c: grey(R, 0.95, 1.25) }); paint.blot(0, x, z, s * 1.8, 0.8); });
  for (let i = 0; i < 700 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(2, 40)); if (stones(x, z) > 0.5) strew(O, 'chip', P.chipT, 3, x, z, R.range(0.04, 0.12), { c: grey(R, 0.8, 1.3), sink: 0.2, sy: 0.7 }); }
  if (!akinah) for (let i = 0; i < 5; i++) { // nets and floats spread to dry, flat on the sand
    const [x, z] = polar(R() * TAU, R.range(10, 24)); if (!O.open(x, z, 2.5) || !O.claim(x, z, 3)) continue; const g = O.low.at(x, O.h(x, z), z, R() * 3);
    // the mesh of the net, cord by cord
    const N = (u, v) => [(u - 0.5) * 4 + gn(u * 3, v * 3 + i) * 0.5, 0.08 + Math.abs(gn(u * 5 + i, v * 5)) * 0.06, (v - 0.5) * 3 + gn(u * 3 + 9, v * 3 + i) * 0.4], m = lo ? 8 : 14;
    for (let k = 0; k <= m; k++) for (const sw of [0, 1]) for (let j = 0; j < 4; j++) { const f = t => (sw ? N(k / m, t) : N(t, k / m)), p = f(j / 4), q = f((j + 1) / 4), w = sw ? [0.012, 0] : [0, 0.012]; const Q = [[p[0] - w[0], p[1], p[2] - w[1]], [p[0] + w[0], p[1], p[2] + w[1]], [q[0] + w[0], q[1], q[2] + w[1]], [q[0] - w[0], q[1], q[2] - w[1]]]; g.quad('plain', ...(sw ? Q.reverse() : Q), '#5a5040'); }
    for (let k = 0; k < 7; k++) g.ball('plain', 0.07, -1.8 + k * 0.6, 0.12, 1.45, '#a88860', [1.3, 0.8, 0.8], 5); coil(g, 2.5, 0.04, 0.5, 0.4);
  }
  for (let i = 0; i < 26 * Math.max(0.5, O.k); i++) { const x = R.range(-70, 70), z = coast(x) + R.range(8, 22); if (O.out(x, z) > 1) strew(O, 'drift', driftT, 3, x, z, R.range(0.8, 1.8), { shadow: true, sink: 0.03 }); else if (O.open(x, z, 1) && i % 3 === 0) strew(O, 'driftS', driftT, 3, x, z, 0.5, { sink: 0.05 }); }

  const px = 14, pz = coast(px) + 6;
  if (!akinah) {
    pier(O.g.at(px, 0, pz), R, { len: lake ? 26 : 30, y: 0.35, lo, drop: 6 }); O.taken.push([px, pz, 5]);
    O.lamp(px + 1.2, 3, pz - (lake ? 25 : 29), '#ffb060', 20, 16);
    for (let i = 0; i < 3; i++) skiff(O.g.at(px + (i % 2 ? 3.4 : -3.4), Y + 0.15, pz - 14 - i * 5, R.range(-0.2, 0.2)), { stripe: R.pick(['#6a3a30', '#3a5a60', '#8a7040']) });
    P.stores(O.g.at(px - 1.5, 0.35, pz - (lake ? 27 : 31)), R, 4); coil(O.g.at(0, 0, 0), px + 2, 0.35, pz - (lake ? 27.5 : 31.5), 0.5);
    // the landing: boats drawn up, nets, a fire
    const spots = [[-36, -12], [-40, -2], [37, -10], [-30, -22], [31, -21], [42, 2]];
    spots.forEach(([x, z], i) => {
      if (O.out(x, z) < 3 || inland(x, z) < 3) return; O.taken.push([x, z, 3.5]);
      if (i % 3 === 0) { O.g.at(x, O.h(x, z) + 0.2, z, R.range(-0.5, 0.5), 1.2, 0.05, 0.15); skiff(O.g, { stripe: '#3a5a60' }); O.g.at(x + 2.6, O.h(x + 2.6, z + 1) + 0.75, z + 1, 0.2, 1, 0, Math.PI - 0.1); skiff(O.g, { oars: false }); }
      else if (i % 3 === 1) { nets(O.at(x, z, face(x, z) + 0.4), R, 5); P.stores(O.at(x + 1, z + 3, 0.5), R, 3); }
      else { P.cookfire(O.at(x, z), R); O.fire(x, O.h(x, z) + 0.15, z, 1.0); for (let k = 0; k < 3; k++) { const [dx, dz] = polar(k * 2.1, 2.2); P.bench(O.at(x + dx, z + dz, face(dx, dz)), 1.6); } }
      O.foot(x, z, 2, 2, 0, 0.4, true);
    });
  }

  if (lake) {
    // a village standing out over the water, joined by walkways
    const huts = [[-48, -62], [-30, -74], [-12, -66], [-38, -96], [-18, -104], [4, -88], [40, -78], [56, -96], [-70, -84]];
    huts.forEach(([x, z], i) => { const r = R.range(2.6, 3.8); stiltHut((i < 3 ? O.g : O.far).at(x, 0.6, z, face(x, z) + R.range(-0.5, 0.5)), R, { r, lo: lo || i > 5 }); if (i < 6) O.lamp(x, 3, z + 4, '#ffb060', 16, 14); });
    for (const [a, b] of [[0, 1], [1, 2], [1, 3], [3, 4], [2, 5], [4, 5], [6, 7], [0, 8]]) { const [ax, az] = huts[a], [bx, bz] = huts[b], l = Math.hypot(bx - ax, bz - az); pier(O.far.at(ax, 0, az, Math.atan2(ax - bx, az - bz)), R, { len: l, w: 1.6, y: 0.55, drop: 3, lo: true, head: false }); }
    pier(O.g.at(-30, 0, coast(-30) + 4, Math.atan2(18, 62 + coast(-30) + 4)), R, { len: Math.hypot(18, 62 + coast(-30) + 4), w: 1.8, y: 0.5, drop: 3, lo: true, head: false });
    for (let i = 0; i < 12 * Math.max(0.5, O.k); i++) { const c = i % 3, x = [-160, 90, 220][c] + R.range(-25, 25), z = [-170, -230, -150][c] + R.range(-20, 20); stiltHut(O.far.at(x, 0.6, z, R() * 6, 1.2), R, { r: 3.2, lo: true }); }
    for (let i = 0; i < 10; i++) { const x = R.range(-150, 150), z = R.range(-220, -50); if (huts.some(([a, b]) => Math.hypot(a - x, b - z) < 12)) continue; i % 3 ? skiff(O.far.at(x, Y + 0.15, z, R() * 6, 1.3), { lo: true }) : fisher(O.far.at(x, Y, z, R() * 6), R, { lo: true, sail: R.pick(['#b8a888', '#a87858', '#c0b498']) }); }
    // reed beds and growth showing through the clear water
    clusters(O, Math.round(40 * O.k), 6, 3, () => { const x = R.range(-90, 90); return Math.abs(x - px) < 6 ? null : [x, coast(x) + R.range(-6, 3)]; }, (x, z) => { if (O.out(x, z) > 1 && vn(x * 0.08, 3) > 0.35) strew(O, 'reed', reedT, 3, x, z, R.range(0.7, 1.2), { sink: 0, keep: true, c: grey(R, 0.85, 1.1) }); });
    clusters(O, Math.round(25 * O.k), 5, 3, () => [R.range(-50, 50), R.range(-70, -36)], (x, z) => strew(O, 'shale' + true, k => P.shaleT(k, true), 3, x, z, R.range(0.8, 1.6)));
    for (let i = 0; i < 8; i++) { const x = R.range(-250, 250), z = R.range(-400, -150); crag(O.far.at(x, Y - 2, z, R() * 3), { r: R.range(6, 14), h: R.range(3, 7), sx: 1.8, top: 0.8, seed: i + 40, seg: 14, rings: 6 }); for (let k = 0; k < 3; k++) plant(O, 'palm', x + R.range(-5, 5), z + R.range(-3, 3), 1.5, { y: Y + 1.5 }); }
  } else {
    // sea stacks off the headlands
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = s * (130 + i * 50 + R.range(0, 25)), z = coast(x) - R.range(25, 80), r = R.range(7, 14);
      crag(O.far.at(x, -6, z, R() * 3), { r, h: R.range(12, 34) * (0.6 + r / 13), top: R.range(0.2, 0.6), pow: 1.6, skirt: 0.6, seed: R.int(1, 999), seg: lo ? 12 : 20, rings: lo ? 10 : 18, beds: 3.5, sink: 10, sx: R.range(0.8, 1.5), rough: 0.35 });
      for (let k = 0; k < 3; k++) { const [dx, dz] = polar(R() * TAU, r * 1.8); strew(O, 'stoneB', q => P.stoneT(q + 4), 3, x + dx, z + dz, R.range(2, 4), { y: Y - 1, tag: 'f' }); }
    }
    // rocks breaking the surf at either end of the cove
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { const x = s * (48 + (i % 2) * 22 + R.range(-6, 6)), z = coast(x) + R.range(-10, 5); if (O.out(x, z) < 4) continue; strew(O, 'searock', P.rockT, 3, x, z, R.range(0.5, 1.8), { y: Math.max(O.h(x, z), Y - 1.2), sink: 0.3, shadow: true, sy: 0.8, c: grey(R, 0.7, 0.95) }); }
    for (const [ix, iz, r] of isles) crag(O.far.at(ix + r * 1.3, -8, iz + r * 0.4, R() * 3), { r: r * 0.2, h: r * 0.6, top: 0.4, seed: ix | 0, seg: 12, rings: 12, beds: 8, sink: 6 });
    if (akinah) {
      for (let i = 0; i < 12; i++) { const x = R.range(-350, 350), z = R.range(-420, -110); if (inland(x, z) > -10) continue; crag(O.far.at(x, -8, z, R() * 3), { r: R.range(8, 16), h: R.range(30, 75), top: R.range(0.25, 0.5), rough: 0.4, sx: 1.3, seed: i + 70, seg: 12, rings: 16, beds: 6, sink: 8, lean: [R.range(-0.08, 0.08), 0] }); }
      around(O, 12, 6, 60, (x, z) => { if (inland(x, z) < 15) return false; R() < 0.6 ? P.ruinWall(O.at(x, z, R() * 3, 1, -0.5), R, { len: R.range(8, 14), h: R.range(4, 8), d: 1.5, lod: 1, arch: R() < 0.5 }) : P.brokenColumn(O.at(x, z, R() * 3, 1.6, -0.3), R, { h: R.range(2, 5) }); }, { r: 7 });
      // a wreck on the bar
      O.far.at(-45, Y - 1.5, -95, 1.1, 1.1, 0.12, 0.35); vessel(O.far, R, { furl: true, masts: 2, sail: '#7a7060' });
    } else {
      vessel(O.far.at(-40, Y - 0.2, -120, 1.1, 1.15), R, { lo, flag: '#2e6a66', band: '#3a5a60' });
      vessel(O.far.at(70, Y - 0.2, -260, 2.2, 1.3), R, { lo: true, band: '#8a4a3a' });
      vessel(O.far.at(-160, Y - 0.2, -480, -1.2, 1.6), R, { lo: true, masts: 2 });
      if (!frost) {
        for (let i = 0; i < 5; i++) { const x = R.range(-90, 110), z = R.range(-200, -75); if (Math.hypot(x + 50, z + 115) > 30 && inland(x, z) < -15) fisher(O.far.at(x, Y, z, R() * 6, 1.2), R, { lo: true, sail: R.pick(['#b8a888', '#a87050', '#c0b498']) }); }
        const bx = 210, bz = coast(bx) + 30; beacon(O.far.at(bx, O.h(bx, bz), bz), lo);
      }
    }
  }
  if (!bare && !lake) {
    // fishers' houses above the beach
    let n = 0;
    around(O, 12, 14, 55, (x, z) => { const d = inland(x, z); if (d < 22 || d > 75 || Math.abs(x) < 30) return false; const near = Math.hypot(x, z) < 60 && !lo;
      if (n++ % 4 === 0) house(O.at(x, z + 3, Math.PI + R.range(-0.3, 0.3), 1, -0.3), R, STYLES.village, { w: 7, d: 7, floors: 2, top: 'slope', lod: near ? 0 : 1, shop: 0 }); else cottage(O.at(x, z, Math.PI + R.range(-0.5, 0.5), 1, -0.3), R, { w: R.range(5.5, 7.5), d: 7, h: 3.8, lod: near ? 0 : 1 });
      if (n < 5) O.lamp(x, O.h(x, z) + 3, z - 5, '#ffb060', 16, 14); }, { r: 6, tries: 20 });
  }
  // a shelf of rock behind the beach
  for (const s of [-1, 1]) { const path = Array.from({ length: 18 }, (_, j) => polar((s > 0 ? 0.25 : 1.95) + j * 0.05, 62 + gn(j * 0.2, s) * 6)); escarp(O.far.at(0, 0, 0), path, { h: lake ? 5 : 9, d: 8, seed: s + s0, base: (x, z) => O.h(x, z), beds: 1.8, rows: lo ? 6 : 9, topRock: bare ? 0.7 : 0 }); for (const [x, z] of path) O.taken.push([x * 1.06, z * 1.06, 6]); }

  const dry = (x, z) => inland(x, z) > 12;
  if (!bare) {
    woods(O, lake ? ['palm', 'spread', 'stump', 'spread'] : ['stump', 'spread', 'scrub'], lake ? 130 : 110, 8, 240, { skip: (x, z) => inland(x, z) < (lake ? 16 : 30), gap: 0.4 });
    meadow(O, (x, z) => (dry(x, z) ? ss(0.3, 0.7, cover(x, z)) : 0), { n: 7000, h: 0.36, r: 62, c: [1.05, 1.02, 0.9], tall: 0.4, bloom: 0.03, arid: 0.25 });
    // dune grass in clumps across the upper beach
    clusters(O, Math.round(28 * O.q.grass), 6, 2.2, () => { const x = R.range(-45, 45); return [x, coast(x) + R.range(22, 50)]; }, (x, z) => { if (O.open(x, z, 0.2) && stones(x, z) < 0.5) O.put('dune', F.coverT(0, F.STRAW, 5, 0.3, 0.6), x, O.h(x, z), z, R() * TAU, R.range(0.8, 1.4) * (O.out(x, z) < 0 ? 0.85 : 1.3), [0.95, 1.0, 0.9]); });
    for (const s of L.solids) if (s.model === 'tree') for (let i = 0; i < 14 * O.q.grass; i++) { const [dx, dz] = polar(R() * TAU, R.range(0.6, 3)); O.put('dune', F.coverT(0, F.STRAW, 5, 0.3, 0.6), s.x + dx, O.h(s.x + dx, s.z + dz), s.z + dz, R() * TAU, R.range(0.8, 1.2)); }
    undergrowth(O, { bush: 70, ros: 50, shale: 30, frill: lake ? 80 : 40, fern: lake ? 60 : 10, e0: 1, mask: (x, z) => (inland(x, z) > 20 ? 1 : inland(x, z) > 6 ? 0.25 : 0) });
  } else { buds(O, { n: 25, per: 5, r0: 12, r1: 60, vines: false, mask: (x, z) => (dry(x, z) ? 1 : 0) }); undergrowth(O, { bush: 0, shale: 25, mask: (x, z) => (dry(x, z) ? 1 : 0) }); }
  gravel(O, { n: bare ? 700 : 350, r: 45, mask: (x, z) => (inland(x, z) < 16 ? 1 : 0.4) });
  outcrops(O, bare ? 30 : 14, 5, 80, { skip: (x, z) => !dry(x, z) });
  stacks(O, bare ? 14 : 5, 90, 260, { h: [12, 30], r: [8, 14], skip: (x, z) => inland(x, z) < 40 });
}
function g0(O, x, z, ry, y, tilt) { O.g.at(x, y, z, ry, 1, 0, tilt); }
