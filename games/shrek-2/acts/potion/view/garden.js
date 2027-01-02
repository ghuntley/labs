// The palace garden terrace.
import { stage } from './kit.js';
import { Scatter, TREE as T0, FAR, BUSH as B0, hills } from './land.js';

// The garden is small enough for one batch per model.
const TREE = { ...T0, cell: 0 }, BUSH = { ...B0, cell: 0 };

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'garden', glow: 0.5, lamp: 0.7 });
  const nature = await S.kit('nature');
  const F = new Scatter(S, nature, 2313), r = F.r;
  // Clipped standards and cypresses along the edges.
  for (let x = -26; x <= 24; x += 7) F.add(Math.round(x / 7) % 2 ? 'cypress' : 'standard', x, 0, 34.5, r.range(1, 1.25), { ...TREE, c: F.tint() });
  for (let z = -26; z <= 30; z += 6) F.add((z / 6 | 0) % 2 ? 'standard' : 'cypress', -34, 0, z, r.range(1, 1.3), { ...TREE, c: F.tint() });
  for (const s of [-1, 1]) for (const x of [19, 25]) if (s < 0 || x < 25) F.add('standard', s * x, 0, -27.5, 0.8, TREE);
  for (const x of [-10, 10, -14, 14]) F.add('cypress', x, 2.4, -28.8, 0.45, TREE);
  F.spread(50, [-110, -28, -38, 120], (x, z) => { if (x > -56 || z > 24) F.add(x > -50 && z < 45 ? r.pick(['oak0', 'oak1', 'oak2', 'cypress']) : r.pick(['oak_lo', 'oak_lo2', 'cypress']), x, 0, z, r.range(0.9, 1.4), { ...(x > -50 && z < 45 ? TREE : FAR), c: F.tint() }); });
  F.spread(50, [-38, 40, 24, 130], (x, z) => F.add(z < 52 ? r.pick(['oak0', 'oak1', 'cypress']) : r.pick(['oak_lo', 'cypress']), x, 0, z, r.range(0.9, 1.4), { ...(z < 52 ? TREE : FAR), c: F.tint() }));
  F.spread(40, [-40, 33, 26, 40], (x, z) => F.add(r.pick(['bush0', 'bush2', 'bush1']), x, 0, z, r.range(0.8, 1.4), BUSH));
  for (const [x, z] of [[-27, -27], [-27, -12], [-27, 18], [-27, 26], [24, 26.5]]) F.add('bush2', x, 0, z, 1.1, BUSH);
  F.spread(220, [40, -300, 400, 300], (x, z) => F.add(r.chance(0.3) ? 'fir_lo' : 'oak_lo', x, -30, z, r.range(1, 2), { ...FAR, c: F.tint() }));
  await F.flush();
  hills(S, { r0: 380, r1: 1000, h: 160, y: -30, color: '#4a6a48', color2: '#68807a', rock: '#8090a0' });
  return S.done({ cache: true });
}
