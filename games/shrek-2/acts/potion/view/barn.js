// Inside the old barn.
import { stage } from './kit.js';
import { ground, cover, Scatter, lodTree, FAR, BUSH, PLANT, hills } from './land.js';
import { fbm, smooth } from '../../../core/math.js';

export async function build(ctx) {
  const storm = ctx.variant === 'storm';
  const S = await stage(ctx, { kit: 'barn', glow: storm ? 1.6 : 0.6, lamp: storm ? 1.5 : 0.6, wind: storm ? 1.5 : 0.8, skip: n => n === 'far' && !storm });
  const nature = await S.kit('nature');
  const H = (x, z) => { const o = Math.max(Math.abs(x) - 26, z - 40, -z - 14, 0); return -0.02 + smooth(o / 60) * (4 + 14 * fbm(x / 50, z / 50, 3, 12)) * (storm ? 0.3 + 0.7 * smooth((Math.abs(x + z * 0.12) - 15) / 40) : 1); };
  const dirt = (x, z) => Math.max(1 - smooth((Math.hypot(x * 1.2, z - 15) - 6 - 4 * fbm(x / 5, z / 5, 2, 6)) / 3), Math.abs(x) < 8 && z < 12 && z > -10 ? 1 : 0, (1 - smooth((Math.abs(x - 3 * Math.sin(z / 15)) - 1.5) / 1.5)) * (z > 18 ? 0.8 : 0));
  ground(S, { bounds: [-50, -30, 50, 80], height: H, extend: 300, cell: 1.5,
    layers: [{ material: 'grass', tint: '#5f7e28' }, { material: 'grass_dry', tint: '#8a8a40', mask: (x, z) => smooth((fbm(x / 12, z / 12, 3, 21) - 0.5) * 5) * 0.6 }, { material: 'dirt', tint: '#8e7454', pom: 0.015, mask: dirt }] });
  hills(S, { r0: 300, r1: 800, h: 110, y: 5, color: '#3a5428', color2: '#56684a', mask: storm ? (a, x, z) => 0.4 + 0.6 * smooth((Math.abs(x + 40) - 60) / 100) : undefined });

  const F = new Scatter(S, nature, 3181), r = F.r;
  const L1 = lodTree(S, 'oak_lo', 55);
  F.spread(220, [-110, -80, 110, 160], (x, z) => {
    const o = Math.max(Math.abs(x) - 24, z - 40, -z - 14);
    if (o < 2 || (!storm && z > 30 && z < 60 && Math.abs(x) < 5) || (storm && z > 30 && Math.abs(x + z * 0.12) < 30)) return;
    const close = o < 25; F.add(close ? 'oak' + r.int(0, 2) : r.pick(['oak_lo', 'oak_lo2', 'fir_lo']), x, H(x, z), z, r.range(0.9, 1.5), { ...(close ? L1 : FAR), c: F.tint() });
  });
  F.spread(90, [-40, -20, 40, 60], (x, z) => { if (Math.max(Math.abs(x) - 21, z - 35, -z - 10) > 0.5 && dirt(x, z) < 0.2) F.add(r.pick(['bush0', 'bush1', 'bush3']), x, H(x, z) - 0.1, z, r.range(0.8, 1.6), BUSH); });
  F.spread(120, [-20, 9, 20, 34], (x, z) => { if (dirt(x, z) < 0.1) F.add(r.pick(['grass0', 'fern1', 'daisy']), x, 0, z, r.range(0.7, 1.1), PLANT); });
  await F.flush();
  cover(S, { kind: 'grass', area: [-30, 8, 30, 50], mask: (x, z) => (dirt(x, z) < 0.2 ? 0.8 : 0), density: 0.8, scale: [0.6, 1.1] });

  if (storm) {
    for (const v of S.vols) v.set({ color: '#70a4c4', intensity: 0.25 });
    S.light({ pos: [0, 3, 9], color: '#80b0cc', intensity: 30, range: 16, kind: 'moon', priority: 3 });
    S.light({ pos: [0, 4, -2], color: '#6098b8', intensity: 12, range: 14, kind: 'moon' });
  } else {
    S.light({ pos: [0, 3.5, 6], color: '#ffd8a0', intensity: 22, range: 16, kind: 'window', priority: 2 });
    S.light({ pos: [2, 3.5, -3], color: '#ffc890', intensity: 10, range: 12, kind: 'window' });
  }
  return S.done({ cache: true });
}
