import { setup, done, placeAll, show, Geo } from '../art/stage.js';
import { terrain, water, sky, range } from '../art/land.js';
import { plant, scatter, leaves, hedge, woodland } from '../art/flora.js';
import { halos, standIn, jets, Decals } from '../art/dress.js';
import { HEDGES, FOUNTAIN } from './palace-front.js';
import { fbm, smooth } from '../../../core/math.js';
import { rectOut } from '../lib/geo.js';

export async function build(ctx) {
  const S = await setup(ctx, 'palace-front'), v = S.variant || 'day';
  const dusk = v === 'gala', night = v === 'night', storm = v === 'storm', lit = dusk || night || storm;
  placeAll(S.kit, S.root, n => ['static', 'carpet', 'paving', 'outer'].includes(n));
  if (v === 'day' || dusk) show(S, 'festive');
  S.lamps(storm ? 0.6 : lit ? 1 : 0, 1.5); S.paneGain = 1.4;
  await sky(S);

  // land beyond the walls
  // The palace crowns a hill: wooded slopes fall away to the south and climb to a ridge behind.
  const H = (x, z) => { const o = rectOut(x, z, -90, -110, 90, 110), n = fbm(x / 220 + 4, z / 220, 3, 5), south = smooth((z - 60) / 120); return -0.3 + smooth(o / 200) * (5 + 70 * n) * (1.1 - south) - south * smooth(o / 160) * 30; };
  await terrain(S, { bounds: [-700, -700, 700, 600], focus: [-150, -160, 150, 160], cell: 8, height: H, layers: [{ set: 'grass', color: '#56783c', scale: 8 }, { set: 'rock', color: '#8a8478', scale: 12 }], splat: (x, z, y, ny) => [smooth((0.8 - ny) * 4), 0, 0.7 + 0.4 * fbm(x / 40, z / 40, 2, 3)], hole: (x, z) => Math.abs(x) < 60 && z > -30 && z < 95 });
  range(S, { r: 1100, depth: 400, h: 260, y: -20, color: '#56708c', base: '#4a6468', seed: 4, sharp: 1.2, freq: 2.5 });
  range(S, { r: 750, depth: 300, h: 130, y: -20, color: '#3e5e58', base: '#34503e', seed: 9, sharp: 1.0, freq: 3.5 });
  await plant(S, 'oak', scatter(S, 50, [-220, -220, 220, 220], (x, z) => rectOut(x, z, -95, -110, 95, 110) > 5 && !(Math.abs(x) < 12 && z > 100), { height: H, s: [1.5, 2.6] }), { lo: true, shadow: false });
  const wood = [], NW = [300, 700, 1500, 2200, 3000][S.level] ?? 1500;
  for (let i = 0; i < NW * 3 && wood.length < NW; i++) {
    const a = S.rand() * 6.283, d = 100 + S.rand() ** 1.3 * 480, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (rectOut(x, z, -100, -115, 100, 115) < 5 || (Math.abs(x) < 14 && z > 100)) continue;
    if (fbm(x / 80, z / 80, 2, 8) < 0.38) continue;
    wood.push([x, H(x, z), z, S.rand.range(16, 28) * (S.level < 2 ? 1.4 : 1), S.rand() < 0.3]);
  }
  woodland(S, wood);

  // fountain
  const [fx, fz] = FOUNTAIN, W = S.kit.extras.water;
  for (const [r, y] of W) await water(S, { kind: 'fountain', pos: [fx, y, fz], radius: r, depth: 0.5 });
  await jets(S, fx, fz, [{ r0: 0.1, y0: W[2][1] + 2, r1: 1.0, y1: W[2][1], h: 1.4, n: 6, w: 0.06 }, { r0: W[2][0], y0: W[2][1], r1: W[1][0] * 0.85, y1: W[1][1], h: 0.2, n: 10, w: 0.07 },
    { r0: W[1][0], y0: W[1][1], r1: 3.6, y1: W[0][1], h: 0.3, n: 14, w: 0.08 }, { r0: 4.3, y0: W[0][1], r1: 2.6, y1: W[0][1], h: 2.2, n: 8, w: 0.07, a0: 0.3 }]);

  // gardens
  const G = new Geo(); G.m('leaf', '#3e6a2c');
  for (const [x, z, w, d] of HEDGES) G.box(x, 0, z, w * 0.9, 1.05, d * 0.97);
  S.add(await G.build());
  await leaves(S, F => { for (const [x, z, w, d] of HEDGES) hedge(F, x, 0, z, w, 1.1, d, '#4a7a30', [0.2, 0.4, 0.6, 0.8, 1][S.level] ?? 0.6); }, { shadow: false });
  const cyp = [], top = [], beds = [];
  for (const f of [-1, 1]) {
    for (const x of [17, 23, 29, 44, 50]) cyp.push([f * x, 0, x > 38 ? -36.5 : -32.6, [1, 0.85 + ((x * 7) % 3) * 0.12, 1]]);
    for (let z = -20; z <= 70; z += 9) cyp.push([f * 62, 0, z, [1.2, 1.2 + S.rand() * 0.4, 1.2]]);
    for (let x = 26; x < 62; x += 7) cyp.push([f * x, 0, 88, [1.2, 1.1 + S.rand() * 0.4, 1.2]]);
    for (const z of [-18, -4, 18, 34]) for (const x of [36.5, 58]) top.push([f * x, 0, z, 1.3]);
    for (const [x, z] of [[41, -2], [41, 16], [50, -15], [41, -15], [50, 30], [41, 33]]) beds.push([f * x - 2.5, z - 2.5, f * x + 2.5, z + 2.5]);
  }
  await plant(S, 'cypress', cyp, { variants: 2 });
  await plant(S, 'topiary', top, { variants: 1 });
  for (const f of [-1, 1]) {
    const mine = beds.filter(b => Math.sign(b[0]) === f);
    S.cover('tulips', [Math.min(f * 38, f * 53), -18, Math.max(f * 38, f * 53), 36], { mask: mine.map(rect => ({ rect, soft: 0.3 })), height: 0, count: 6000, clump: 0, max: 500 });
  }
  await plant(S, 'oak', [[-58, 0, -26, 1.2], [58, 0, -26, 1.2], [-56, 0, 50, 1.4], [56, 0, 52, 1.3], [-50, 0, 75, 1.5], [52, 0, 78, 1.4]]);

  if (lit) {
    const L = S.kit.extras.lamps;
    halos(S, L.map(([x, y, z]) => [x, y, z, 3]), { k: 0.4, flicker: 0.05 });
    for (const [x, y, z] of L) S.light([x, y, z], '#ffc078', 60, 26);
    S.light([0, 8, -29], '#ffb868', 80, 30);
    S.light([0, 4, 50], dusk ? '#ff90d0' : '#90b0ff', 50, 20);
    if (dusk) for (const f of [-1, 1]) { S.light([f * 12, 10, 0], '#ffd0a0', 120, 40, { haze: 0.3 }); S.volume({ kind: 'cone', pos: [f * 30, 0, -28], to: [f * 10, 90, -60], radius: 0.8, radius2: 8, color: f > 0 ? '#ff90d0' : '#90b0ff', density: 0.4, intensity: 0.5 }); }
  }
  // warm light spilling from the hall
  if (S.level > 0) S.light([0, 8, -39], '#ffb870', lit ? 60 : 30, 14, { haze: 0.2, always: true });
  await standIn(S);
  const D = new Decals();
  D.add('shadow', [fx, 0.01, fz], 14, 14, 'up', 0, 0.4);
  for (let i = 0; i < 10; i++) D.add(i % 2 ? 'crack' : 'stain', [S.rand.range(-28, 28), 0.01, S.rand.range(-15, 70)], S.rand.range(2, 4), undefined, 'up', i, 0.3);
  if (dusk || v === 'day') for (let i = 0; i < 8; i++) D.add('petals', [S.rand.range(-8, 8), 0.02, S.rand.range(-14, 22)], 2.5, 2.5, 'up', i, 0.8);
  await D.build(S);
  return done(S, { cache: true });
}
