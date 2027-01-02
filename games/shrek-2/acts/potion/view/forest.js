// The redwood forest.
import { stage } from './kit.js';
import { ground, cover, Scatter, lodTree, FAR, GRASS, PLANT, LITTER, near, hills, sunShafts, canopy, resurface, hummocks, trodden } from './land.js';
import { TREES, OAK, BOULDERS, LANDMARKS, terrain as H, trailDist, roadDist, brookX } from '../stages/forest.js';
import { fbm, smooth, clamp } from '../../../core/math.js';

// Warm sun on the moss, cool air between the trunks.
const MOODS = {
  forest: {
    sun: { color: '#ffdca0', intensity: 3.6, soft: 2.2 }, ambient: { color: '#98aab8', intensity: 0.4, ground: '#5a5424', hdriMix: 0.6 },
    fog: { color: '#5e6c74', density: 0.01, falloff: 0.05, start: 10, sun: 0.7, max: 0.85 },
    sky: { horizon: '#a8b8c0' }, bounce: { color: '#b0a060', intensity: 0.22 }, rim: { color: '#ffd890', intensity: 0.8 },
    vol: 1.0, dapple: 0.55, gaps: 0.6, shape: 0.28, grade: { exposure: 0.95, contrast: 1.14, vignette: 0.34 },
  },
  golden: {
    sun: { color: '#ffd49c', intensity: 3.5, soft: 2.2 }, ambient: { color: '#a0acb8', intensity: 0.42, ground: '#6a5a2c' },
    fog: { color: '#646c70', density: 0.01, falloff: 0.05, start: 10, sun: 0.6, max: 0.85 },
    vol: 0.5, dapple: 0.5, gaps: 0.62, shape: 0.3, grade: { exposure: 0.88, contrast: 1.15, saturation: 0.98, vignette: 0.36 },
  },
};

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'forest', moods: MOODS });
  const nature = await S.kit('nature');
  const brook = (x, z) => (Math.abs(z) < 40 ? Math.abs(x - brookX(z)) : 99);
  const grid = new Map(); for (const t of [...TREES, [OAK[0], OAK[1], 3]]) { const k = Math.floor(t[0] / 8) + ',' + Math.floor(t[1] / 8); (grid.get(k) || grid.set(k, []).get(k)).push(t); }
  const trunkD = (x, z) => { let d = 9; const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of grid.get(i + a + ',' + (j + b)) || []) d = Math.min(d, Math.hypot(t[0] - x, t[1] - z) - t[2]); return d; };
  const pathW = (x, z) => 1.0 + 0.9 * fbm(x / 5, z / 5, 2, 3) - 0.6 * (1 - smooth((Math.hypot(x, z) - 4) / 8));
  const onPath = (x, z) => Math.max(1 - smooth((trailDist(x, z) - pathW(x, z)) / 1.1 + 0.5), 1 - smooth((roadDist(x, z) - 3.2 - 0.6 * fbm(x / 6, z / 6, 2, 4)) / 1.2 + 0.5));
  const trod = trodden('forest');
  // Distance from anywhere people walk.
  const open = (x, z) => Math.min(trod(x, z), trailDist(x, z) - 1.5, roadDist(x, z) - 4.5, Math.hypot(x, z) - 7.5);

  const marks = [...BOULDERS.map(b => [b[0], b[1], b[2]]), ...LANDMARKS.map(l => [l[1], l[2], l[0] === 'rock' ? 1.3 * l[3] : 0.8 * l[3]])];
  const markD = (x, z) => { let d = 99; for (const m of marks) d = Math.min(d, Math.hypot(m[0] - x, m[1] - z) - m[2]); return d; };

  // The floor swells into mossy banks away from where anyone walks. Purely visual.
  const swellAt = (x, z) => {
    const o = open(x, z); if (o <= 1) return 0;
    const k = smooth((o - 1.5) / 9) * smooth((brook(x, z) - 2.5) / 4) * (0.25 + 0.75 * smooth(markD(x, z) / 5)) * smooth((Math.hypot(x - OAK[0], z - OAK[1]) - 4) / 6);
    return k * (0.15 + 1.9 * smooth((fbm(x / 13, z / 13, 3, 61) - 0.3) * 2.4));
  };
  const SW = 160, SD = 240, sw = new Float32Array((SW + 1) * (SD + 1));
  for (let j = 0; j <= SD; j++) for (let i = 0; i <= SW; i++) sw[j * (SW + 1) + i] = swellAt(i - 75, j - 120);
  const swell = (x, z) => {
    const fx = clamp(x + 75, 0, SW - 0.001), fz = clamp(z + 120, 0, SD - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (SW + 1) + i;
    return (sw[k] * (1 - u) + sw[k + 1] * u) * (1 - v) + (sw[k + SW + 1] * (1 - u) + sw[k + SW + 2] * u) * v;
  };
  const G = (x, z) => H(x, z) + swell(x, z);
  const far = (x, z) => { const o = Math.max(Math.abs(x - 5) - 75, Math.abs(z) - 110, 0); return G(x, z) + smooth(o / 120) * (10 + 30 * fbm(x / 80, z / 80, 3, 8)); };

  const T = ground(S, {
    bounds: [-45, -100, 55, 100], height: far, extend: 250, res: S.level >= 2 ? [110, 220] : undefined, cell: 1.5,
    layers: [
      { material: 'moss', tint: '#5c6a1e' },
      { material: 'grass', tint: '#5a6c22', scale: 1.2, mask: (x, z) => clamp(smooth((fbm(x / 9, z / 9, 3, 21) - 0.5) * 4) * 0.8 + smooth((14 - roadDist(x, z)) / 8) * 0.6) },
      { material: 'forest_floor', tint: '#6a5230', mask: (x, z) => clamp((1 - smooth((trunkD(x, z) - 0.2) / 3)) * 0.85 + smooth((fbm(x / 11, z / 11, 2, 5) - 0.55) * 4) * smooth((Math.hypot(x, z) - 8) / 10) * 0.75) },
      { material: 'dirt', tint: '#7e6446', mask: (x, z) => Math.max(onPath(x, z), (1 - smooth((brook(x, z) - 1.2) / 1.2)) * 0.9) },
    ],
    colorAt: (x, z) => (0.55 + 0.45 * smooth(trunkD(x, z) / 3.5)) * (1 - 0.3 * smooth((open(x, z) - 4) / 14)),
  });
  await resurface(S, T, { 0: { tex: 'mossfloor', size: 2.6, tint: '#5c6e1c', pom: 0.025, rough: 0.95, normal: 0.7 }, 2: { tex: 'needles', size: 3.5, tint: '#66523a', keep: 0.8 } });
  await hummocks(S, T, { k: 0.7, size: 11, layers: [1, 0.8, 0.6, 0.1], drift: 0.8 });
  hills(S, { r0: 280, r1: 700, h: 130, y: 20, color: '#2e4424', color2: '#44582c' });
  const pts = []; for (let z = -39; z <= 39; z += 3) pts.push([brookX(z), z]);
  S.water({ kind: 'river', pos: [0, -0.12, 0], path: pts, width: t => 0.2 + 3.6 * smooth((0.5 - Math.abs(t - 0.5)) * 78 / 8), flow: 0.8, foam: 0.4, clarity: 0.8 });

  const F = new Scatter(S, nature, 1959), r = F.r;
  const OAKL = lodTree(S, 'oak_lo', 40), OAKL2 = lodTree(S, 'oak_lo2', 40), REDL = lodTree(S, 'redwood_lo', 44), FIRL = lodTree(S, 'fir_lo', 36);
  TREES.forEach(([x, z, rad, k], i) => {
    const d = Math.min(trailDist(x, z), roadDist(x, z) + 4), y = G(x, z) - 0.2;
    const roadside = roadDist(x, z) < 16;
    if (roadside || (k === 2 && d > 8)) F.add('oak' + k, x, y, z, 0.75 + rad * 0.45, { ...(k === 2 ? OAKL2 : OAKL), c: F.tint() });
    else F.add('redwood' + (i % 3), x, y, z, [rad / 1.1, 0.7 + rad * 0.3, rad / 1.1], { ...REDL, c: F.tint(0xffffff, 0.12) });
  });
  const clearOf = (x, z, m) => trailDist(x, z) > m && roadDist(x, z) > m + 3 && brook(x, z) > 3 && Math.hypot(x, z) > 13 + m * 0.3 && Math.hypot(x - OAK[0], z - OAK[1]) > 6;
  F.spread(160, [-70, -105, 75, 105], (x, z) => { if (clearOf(x, z, 9) && trunkD(x, z) > 2.5 && trod(x, z) > 6 && Math.hypot(x + 14, z - 10) > 6) F.add(r.chance(0.5) ? 'fir0' : 'fir1', x, G(x, z) - 0.2, z, r.range(0.5, 1.1), { ...FIRL, c: F.tint() }); });
  F.spread(300, [-220, -260, 220, 260], (x, z) => { if (Math.abs(x - 5) > 72 || Math.abs(z) > 108) F.add(r.chance(0.6) ? 'redwood_lo' : 'fir_lo', x, far(x, z) - 1, z, r.range(1, 1.8), FAR); });

  const box = [-36, -64, 48, 64];
  const free = (x, z) => onPath(x, z) < 0.1 && brook(x, z) > 2.2;
  const wild = (x, z, m = 2) => free(x, z) && open(x, z) > m && trunkD(x, z) > 0.3 && markD(x, z) > 0.2;
  const lvl = S.level;
  const SHRUB = near(70, { shadow: lvl > 1, sway: 0.05, swayH: 1.6 }), HERB = near(42, { sway: 0.07, swayH: 1.2 }), LOW = near(36, { sway: 0.02, swayH: 0.4 }), SOLID = near(60, { shadow: lvl > 1 }), BIT = near(40);
  const bushes = ['bush0', 'bush1', 'bush3', 'bush4'];

  // Understorey: saplings and thickets between the trunks.
  F.spread(110, box, (x, z) => { if (wild(x, z, 6) && trunkD(x, z) > 2 && markD(x, z) > 2 && Math.hypot(x - OAK[0], z - OAK[1]) > 9) F.add(r.chance(0.5) ? 'sapling0' : 'sapling1', x, G(x, z) - 0.1, z, r.range(0.7, 1.4), { ...near(65, { shadow: lvl > 1 }), c: F.tint() }); });
  F.clusters(170, 3, box, 2.2, (x, z) => wild(x, z, 3) && fbm(x / 10, z / 10, 2, 9) > 0.4, (x, z, r, e) => { if (wild(x, z, 2.2)) F.add(r.pick(bushes), x, G(x, z) - 0.15, z, r.range(0.8, 1.7) * (1.1 - e * 0.3), { ...SHRUB, c: F.tint() }); });

  // Ferns and broad leaves gather at the foot of stones, stumps and trunks.
  const skirt = (x, z, rad, n, kinds = ['fern0', 'fern1', 'fern2', 'fern0', 'broad', 'dock']) => {
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = rad + r.range(0.2, 1.3), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (free(px, pz) && trod(px, pz) > 1.2) F.add(r.pick(kinds), px, G(px, pz) - 0.05, pz, r.range(0.7, 1.25), { ...HERB, c: F.tint() }); }
  };
  for (const [x, z, rad] of marks) { skirt(x, z, rad, Math.round(4 + 5 * F.density)); if (r() < 0.6) skirt(x, z, rad, 1, ['stones']); }
  for (const [x, z, rad] of TREES) if (Math.abs(x - 5) < 42 && Math.abs(z) < 64 && open(x, z) < 12) {
    skirt(x, z, rad + 0.5, Math.round(2 + 4 * F.density));
    if (r() < 0.35) skirt(x, z, rad + 0.3, 1, ['shrooms']);
  }
  F.clusters(340, 5, box, 2.6, (x, z) => wild(x, z, 1) && fbm(x / 8, z / 8, 2, 31) > 0.38, (x, z, r, e) => {
    if (!wild(x, z, 0.6)) return; const n = fbm(x / 12, z / 12, 2, 33), o = open(x, z);
    const kind = n > 0.56 ? r.pick(['fern0', 'fern1', o < 5 ? 'fern2' : 'fern0']) : n < 0.44 ? r.pick(['broad', 'dock', 'nettle', 'fern1', 'fern0']) : r.pick(['fern1', 'fern0', 'broad', 'nettle']);
    F.add(kind, x, G(x, z) - 0.05, z, r.range(0.7, 1.4) * (1.15 - e * 0.35), { ...HERB, c: F.tint() });
  });
  F.spread(500, [-50, -80, 60, 80], (x, z) => { if (open(x, z) > 10 && free(x, z)) F.add('fern_lo', x, G(x, z) - 0.1, z, r.range(0.9, 1.6), { ...near(90, { sway: 0.05, swayH: 1.5 }), c: F.tint(0xffffff, 0.2) }); });
  F.clusters(120, 4, box, 2.5, (x, z) => wild(x, z, 0.5), (x, z) => { if (free(x, z) && trod(x, z) > 0.8) F.add('sorrel', x, G(x, z) - 0.03, z, r.range(0.8, 1.5), { ...LOW, c: F.tint() }); });

  // A loose rim of growth closes in the clearing wherever nobody walks.
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * 6.283 + r.range(-0.05, 0.05), d = r.range(9.5, 13.5), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z) || trod(x, z) < 1.8 || trailDist(x, z) < 2.6 || markD(x, z) < 0.5 || trunkD(x, z) < 0.8) continue;
    const pick = r();
    if (pick < 0.25 && Math.hypot(x + 6, z - 12) > 4) F.add('stones', x, G(x, z) - 0.05, z, r.range(0.8, 1.3), BIT);
    else if (pick < 0.4 && trod(x, z) > 3) F.add(r.pick(bushes), x, G(x, z) - 0.15, z, r.range(0.8, 1.2), { ...SHRUB, c: F.tint() });
    for (let k = 0; k < 2 + 3 * F.density; k++) { const px = x + r.range(-1.3, 1.3), pz = z + r.range(-1.3, 1.3); if (free(px, pz) && trod(px, pz) > 1.2) F.add(r.pick(['fern0', 'fern1', 'fern2', 'broad', 'fern1']), px, G(px, pz) - 0.05, pz, r.range(0.7, 1.2), { ...HERB, c: F.tint() }); }
  }

  // Moss cushions, fallen leaves and flat stones.
  F.spread(160, box, (x, z) => { if (wild(x, z, 3) && trunkD(x, z) > 1) F.add(r.chance(0.5) ? 'mound0' : 'mound1', x, G(x, z) - 0.08, z, r.range(0.7, 1.5), { ...near(60), c: F.tint(0xffffff, 0.12) }); });
  F.spread(700, [-30, -50, 44, 56], (x, z) => { if (brook(x, z) > 2.5 && fbm(x / 6, z / 6, 2, 71) > 0.45) F.add('litter', x, G(x, z) + 0.005, z, r.range(0.7, 1.1), { ...LITTER, c: F.tint(0xffffff, 0.25) }); });
  F.spread(120, box, (x, z) => { if (wild(x, z, 1.5)) F.add('stones', x, G(x, z) - 0.04, z, r.range(0.6, 1.4), BIT); });
  F.clusters(40, 4, [-16, -16, 16, 16], 1.5, (x, z) => free(x, z) && Math.hypot(x, z) > 4, (x, z) => { if (free(x, z) && trod(x, z) > 0.5) F.add('pebble', x, G(x, z) - 0.05, z, [r.range(0.6, 1.3), 0.35, r.range(0.6, 1.2)], BIT); });
  F.spread(260, box, (x, z) => { const d = trailDist(x, z); if (d > 1.4 && d < 3.2) F.add('pebble', x, G(x, z) - 0.03, z, [r.range(0.4, 1), 0.45, r.range(0.4, 1)], BIT); });

  // Deadwood.
  F.spread(90, box, (x, z) => { if (wild(x, z, 5) && trunkD(x, z) > 2.5 && markD(x, z) > 3) F.add(r.pick(['log', 'log2', 'stump', 'stump2', 'rock3', 'rock0', 'rock2']), x, G(x, z) - 0.12, z, r.range(0.7, 1.3), SOLID); });
  F.spread(70, box, (x, z) => { if (wild(x, z, 1.5)) F.add('twigs', x, G(x, z), z, r.range(0.8, 1.4), BIT); });
  F.spread(14, [-50, -80, 60, 80], (x, z) => { if (wild(x, z, 9) && trunkD(x, z) > 3) F.add('snag', x, G(x, z) - 0.2, z, r.range(0.8, 1.3), near(70, { shadow: lvl > 1 })); }, true);

  // Short grass in the sunnier patches; flowers only along the road.
  const grassy = (x, z) => { if (!free(x, z)) return 0; const edge = Math.min(trailDist(x, z), roadDist(x, z) - 2); if (edge > 14 && Math.hypot(x, z) > 16) return 0; if (roadDist(x, z) < 13) return 0.5 + 0.5 * smooth((fbm(x / 6, z / 6, 2, 41) - 0.4) * 5); return smooth((fbm(x / 6, z / 6, 2, 41) - 0.48) * 6) * 0.8 * smooth(trod(x, z) / 3) + 0.08; };
  cover(S, { kind: 'grass', area: [-30, -58, 46, 58], mask: grassy, height: G, density: 1.2, scale: [0.6, 1.0], colors: ['#6a8428', '#7a8a2c', '#58782a'] });
  cover(S, { kind: 'flowers', area: [20, -58, 48, 58], mask: (x, z) => (free(x, z) && roadDist(x, z) < 12 ? 0.7 : 0), height: G, colors: ['#f4f0e0', '#e8d070', '#a8a0e0'], density: 0.4, scale: [0.6, 0.9] });
  F.spread(300, [20, -60, 48, 60], (x, z) => {
    if (!free(x, z) || roadDist(x, z) > 12 || trod(x, z) < 1.5) return; const n = fbm(x / 7, z / 7, 2, 51); if (n < 0.6) return;
    F.add(n > 0.66 ? 'lupin' : 'daisy', x, G(x, z), z, r.range(0.6, 1.0), GRASS);
  });
  for (let z = -36; z < 36; z += 0.9) if (Math.abs(z - 2) > 4 && r() < 0.5 * F.density + 0.2) { const x = brookX(z) + (r.chance(0.5) ? 1 : -1) * r.range(1.8, 3); F.add(r.pick(['reeds', 'fern1', 'broad', 'dock', 'fern0']), x, G(x, z), z, r.range(0.6, 1), PLANT); }
  await F.flush();
  await canopy(S, { box: [-60, -90, 60, 90], n: 520, y: 30, size: 7, k: 0.65, atlas2: true, kinds: ['firmass', 'bough', 'beechmass'], height: (x, z) => H(x, z) + 6 * (1 - smooth(roadDist(x, z) / 14)),
    holes: (x, z) => Math.max(0.8 * (1 - smooth((Math.hypot(x + 4, z + 3) - 6) / 8)), 0.9 * (1 - smooth((roadDist(x, z) - 4) / 8)), fbm(x / 12, z / 12, 2, 77) > 0.58 ? 0.8 : 0) });

  const dec = []; for (let i = 0; i < 40; i++) { const z = r.range(-50, 50), x = r.range(-3, 3); if (trailDist(x, z) < 1.5) dec.push({ kind: i % 3 ? 'leaves' : 'moss', pos: [x, H(x, z), z], size: r.range(1.5, 3), opacity: 0.5 }); }
  S.decals(dec);

  if (!/storm|night/.test(ctx.g.lighting)) {
    const sp = [[-3, 0, 2, 3.5], [3, 0, -4, 2.5], [-6, 0, -6, 3], [1, 0, 9, 2.5]];
    for (let z = -45; z < 50; z += 18) if (Math.abs(z) > 12) sp.push([r.range(-4, 4), 0, z, r.range(2.5, 4)]);
    sunShafts(S, sp, { len: 28, density: ctx.g.lighting === 'golden' ? 0.07 : 0.12 });
  }
  if (ctx.g.lighting === 'forest_dark') S.volume({ kind: 'fog', pos: [0, 0, 0], size: [60, 3, 100], density: 0.6 });
  return S.done({ cache: true });
}
