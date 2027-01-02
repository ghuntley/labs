// The redwood forest.
import { stage } from './kit.js';
import { ground, cover, Scatter, lodTree, FAR, GRASS, PLANT, BUSH, SMALL, hills, sunShafts, canopy } from './land.js';
import { TREES, OAK, BOULDERS, terrain as H, trailDist, roadDist, brookX } from '../stages/forest.js';
import { fbm, smooth, clamp } from '../../../core/math.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'forest' });
  const nature = await S.kit('nature');
  const far = (x, z) => { const o = Math.max(Math.abs(x - 5) - 75, Math.abs(z) - 110, 0); return H(x, z) + smooth(o / 120) * (10 + 30 * fbm(x / 80, z / 80, 3, 8)); };
  const brook = (x, z) => (Math.abs(z) < 40 ? Math.abs(x - brookX(z)) : 99);
  const near = new Map(); for (const t of [...TREES, [OAK[0], OAK[1], 3]]) { const k = Math.floor(t[0] / 8) + ',' + Math.floor(t[1] / 8); (near.get(k) || near.set(k, []).get(k)).push(t); }
  const trunkD = (x, z) => { let d = 9; const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of near.get(i + a + ',' + (j + b)) || []) d = Math.min(d, Math.hypot(t[0] - x, t[1] - z) - t[2]); return d; };
  const pathW = (x, z) => 1.0 + 0.8 * fbm(x / 5, z / 5, 2, 3) - 0.7 * (1 - smooth((Math.hypot(x, z) - 4) / 8));
  const onPath = (x, z) => Math.max(1 - smooth((trailDist(x, z) - pathW(x, z)) / 0.9 + 0.5), 1 - smooth((roadDist(x, z) - 3.2 - 0.6 * fbm(x / 6, z / 6, 2, 4)) / 1.2 + 0.5));

  ground(S, {
    bounds: [-45, -100, 55, 100], height: far, extend: 250, cell: 1,
    layers: [
      { material: 'grass', tint: '#5e7a26' },
      { material: 'moss', tint: '#5a7020', mask: (x, z) => clamp(smooth((fbm(x / 9, z / 9, 3, 21) - 0.42) * 5) * 0.9 + (1 - smooth(trunkD(x, z) / 3)) * 0.5) },
      { material: 'forest_floor', tint: '#6a5a34', mask: (x, z) => clamp((1 - smooth((trunkD(x, z) - 0.3) / 3.5)) * 0.8 + smooth((fbm(x / 14, z / 14, 2, 5) - 0.52) * 4) * smooth((Math.hypot(x, z) - 10) / 10) * 0.7) },
      { material: 'dirt', tint: '#8e7454', mask: (x, z) => Math.max(onPath(x, z), (1 - smooth((brook(x, z) - 1.2) / 1.2)) * 0.9) },
    ],
    colorAt: (x, z) => 0.6 + 0.4 * smooth(trunkD(x, z) / 3.5),
  });
  hills(S, { r0: 280, r1: 700, h: 130, y: 20, color: '#2e4424', color2: '#44582c' });
  const pts = []; for (let z = -39; z <= 39; z += 3) pts.push([brookX(z), z]);
  S.water({ kind: 'river', pos: [0, -0.12, 0], path: pts, width: t => 0.2 + 3.6 * smooth((0.5 - Math.abs(t - 0.5)) * 78 / 8), flow: 0.8, foam: 0.4, clarity: 0.8 });

  const F = new Scatter(S, nature, 1959), r = F.r;
  const OAKL = lodTree(S, 'oak_lo', 45), REDL = lodTree(S, 'redwood_lo', 50), FIRL = lodTree(S, 'fir_lo', 40);
  for (const [x, z, rad, k] of TREES) {
    const d = Math.min(trailDist(x, z), roadDist(x, z) + 4), y = H(x, z);
    const roadside = roadDist(x, z) < 16;
    if (roadside || (k === 2 && d > 8)) F.add('oak' + k, x, y, z, 0.75 + rad * 0.45, { ...OAKL, c: F.tint() });
    else F.add('redwood' + (k % 2), x, y, z, [rad / 1.1, 0.7 + rad * 0.3, rad / 1.1], { ...REDL, c: F.tint(0xffffff, 0.1) });
  }
  const clearOf = (x, z, m) => trailDist(x, z) > m && roadDist(x, z) > m + 3 && brook(x, z) > 3 && Math.hypot(x, z) > 13 + m * 0.3 && Math.hypot(x - OAK[0], z - OAK[1]) > 6;
  F.spread(140, [-70, -105, 75, 105], (x, z) => { if (clearOf(x, z, 10) && trunkD(x, z) > 2.5 && Math.hypot(x + 14, z - 10) > 6) F.add(r.chance(0.5) ? 'fir0' : 'fir1', x, H(x, z), z, r.range(0.5, 1.1), { ...FIRL, c: F.tint() }); });
  F.spread(300, [-220, -260, 220, 260], (x, z) => { if (Math.abs(x - 5) > 72 || Math.abs(z) > 108) F.add(r.chance(0.6) ? 'redwood_lo' : 'fir_lo', x, far(x, z) - 1, z, r.range(1, 1.8), FAR); });

  const box = [-36, -64, 48, 64];
  const free = (x, z) => onPath(x, z) < 0.1 && brook(x, z) > 2.2;
  F.spread(300, box, (x, z) => { if (clearOf(x, z, 5) && fbm(x / 10, z / 10, 2, 9) > 0.45) F.add(r.pick(['bush0', 'bush1', 'bush3', 'bush3']), x, H(x, z) - 0.1, z, r.range(0.7, 1.6), { ...BUSH, c: F.tint() }); });
  for (const [x, z, rad] of BOULDERS) for (let i = 0; i < 5; i++) { const a = r() * 6.28, px = x + Math.cos(a) * (rad + 0.6), pz = z + Math.sin(a) * (rad + 0.6); if (free(px, pz)) F.add(r.pick(['fern0', 'fern1', 'bush1', 'broad']), px, H(px, pz), pz, r.range(0.8, 1.3), PLANT); }
  F.spread(1100, box, (x, z) => {
    if (!free(x, z) || Math.hypot(x, z) < 10) return; const n = fbm(x / 8, z / 8, 2, 31); if (n < 0.45) return;
    F.add(n > 0.6 ? 'fern0' : r.pick(['fern1', 'fern0', 'broad']), x, H(x, z), z, r.range(0.7, 1.5), { ...PLANT, c: F.tint() });
  });
  const grassy = (x, z) => { if (!free(x, z)) return 0; const edge = Math.min(trailDist(x, z), roadDist(x, z) - 2), c = Math.hypot(x, z); if (edge > 14 && c > 16) return 0; return smooth((fbm(x / 6, z / 6, 2, 41) - 0.45) * 6) * 0.9 + (edge < 3.5 ? 0.3 : 0.08); };
  cover(S, { kind: 'grass', area: [-30, -58, 46, 58], mask: grassy, density: 1.2, scale: [0.6, 1.1] });
  cover(S, { kind: 'flowers', area: [-30, -58, 46, 58], mask: (x, z) => (free(x, z) && Math.hypot(x, z) > 7 ? 1 : 0), colors: ['#6a7ae8', '#8a90f0', '#f4f0e0'], density: 0.6 });
  F.spread(600, box, (x, z) => {
    if (!free(x, z) || Math.hypot(x, z) < 8) return; const n = fbm(x / 7, z / 7, 2, 51); if (n < 0.6) return;
    F.add(roadDist(x, z) < 14 || n > 0.64 ? 'lupin' : 'daisy', x, H(x, z), z, r.range(0.7, 1.2), GRASS);
  });
  for (let z = -36; z < 36; z += 1.2) if (Math.abs(z - 2) > 4 && r() < 0.5 * F.density + 0.2) { const x = brookX(z) + (r.chance(0.5) ? 1 : -1) * r.range(1.8, 2.8); F.add(r.pick(['reeds', 'fern1', 'broad', 'grass0']), x, H(x, z), z, r.range(0.6, 1), PLANT); }
  F.spread(60, box, (x, z) => { if (clearOf(x, z, 6) && trunkD(x, z) > 3) F.add(r.pick(['log', 'stump', 'rock3', 'stump']), x, H(x, z) - 0.1, z, r.range(0.6, 1.2), { group: 'r' }); });
  F.spread(40, box, (x, z) => { if (free(x, z) && trunkD(x, z) < 2.5) F.add(r.pick(['shrooms', 'shrooms2']), x, H(x, z), z, r.range(1, 1.8), SMALL); });
  F.spread(200, box, (x, z) => { const d = trailDist(x, z); if (d > 1.6 && d < 3) F.add('pebble', x, H(x, z), z, r.range(0.3, 0.9), SMALL); });
  await F.flush();
  await canopy(S, { box: [-60, -90, 60, 90], n: 500, y: 30, size: 7, k: 0.7, kinds: ['pine', 'beech', 'small'], height: (x, z) => H(x, z) + 6 * (1 - smooth(roadDist(x, z) / 14)),
    holes: (x, z) => Math.max(0.8 * (1 - smooth((Math.hypot(x + 4, z + 3) - 6) / 8)), 0.9 * (1 - smooth((roadDist(x, z) - 4) / 8)), fbm(x / 12, z / 12, 2, 77) > 0.58 ? 0.8 : 0) });

  const dec = []; for (let i = 0; i < 40; i++) { const z = r.range(-50, 50), x = r.range(-3, 3); if (trailDist(x, z) < 1.5) dec.push({ kind: i % 3 ? 'leaves' : 'moss', pos: [x, H(x, z), z], size: r.range(1.5, 3), opacity: 0.8 }); }
  S.decals(dec);

  if (!/storm|night/.test(ctx.g.lighting)) {
    const sp = [[-3, 0, 2, 3.5], [3, 0, -4, 2.5], [-6, 0, -6, 3], [1, 0, 9, 2.5]];
    for (let z = -45; z < 50; z += 18) if (Math.abs(z) > 12) sp.push([r.range(-4, 4), 0, z, r.range(2.5, 4)]);
    sunShafts(S, sp, { len: 28, density: ctx.g.lighting === 'golden' ? 0.12 : 0.22 });
  }
  if (ctx.g.lighting === 'forest_dark') S.volume({ kind: 'fog', pos: [0, 0, 0], size: [60, 3, 100], density: 0.6 });
  return S.done({ cache: true });
}
